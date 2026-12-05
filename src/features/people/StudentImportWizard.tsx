import { useMemo, useState } from 'react';
import type { ImportResultRow } from '@shared/types';
import { AlertTriangle, Check, CheckCircle2, Download, Printer, Upload } from 'lucide-react';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { ProgressBar, StatCard } from '../../components/ui/Card';
import { TableWrapper, TBody, TD, TH, THead, TR } from '../../components/ui/DataTable';
import { Select } from '../../components/ui/FormControls';
import { Modal } from '../../components/ui/Modal';
import { useImportStudentsBatch } from './usePeopleQueries';

interface ParsedRow {
  admissionNo: string;
  fullName: string;
  gender: 'M' | 'F' | 'O';
  dob?: string;
  guardianName: string;
  guardianPhone: string;
  address?: string;
  familyId?: string;
  classId?: string;
  sectionName?: string;
  rollNo?: number;
  error?: string;
}

export function StudentImportWizard({
  open,
  sessionId,
  onClose,
}: {
  open: boolean;
  sessionId?: string;
  onClose: () => void;
}) {
  const [step, setStep] = useState<1 | 2 | 3 | 4 | 5>(1);
  const [rawHeaders, setRawHeaders] = useState<string[]>([]);
  const [rawRows, setRawRows] = useState<string[][]>([]);

  // Column mapping: targetField -> sourceHeader
  const [columnMap, setColumnMap] = useState<Record<string, string>>({
    admissionNo: '',
    fullName: '',
    gender: '',
    dob: '',
    guardianName: '',
    guardianPhone: '',
    address: '',
    familyId: '',
    classId: '',
    sectionName: '',
    rollNo: '',
  });

  const [parsedRows, setParsedRows] = useState<ParsedRow[]>([]);
  const [importResults, setImportResults] = useState<ImportResultRow[]>([]);
  const [currentBatchIdx, setCurrentBatchIdx] = useState(0);
  const [totalBatches, setTotalBatches] = useState(0);
  const [isImporting, setIsImporting] = useState(false);

  const importBatchMut = useImportStudentsBatch();

  // Helper to generate and download sample CSV template
  function downloadSampleTemplate() {
    const csvContent =
      'AdmissionNo,FullName,Gender,DOB,GuardianName,GuardianPhone,Address,FamilyID,Class,Section,RollNo\n' +
      'P-101,Muhammad Ali,Male,2017-05-14,Tariq Ali,0300-1112233,Gulberg Lahore,fam-ali,grade-5,A,1\n' +
      'P-102,Fatima Zahra,Female,2017-09-20,Zahra Ahmed,0321-4455667,DHA Phase 5,fam-zahra,grade-5,A,2\n' +
      'P-103,Hamza Khan,Male,2018-01-10,Imran Khan,0333-7788990,Cantt Lahore,fam-khan,grade-4,B,1\n';

    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', 'sample-students-template.csv');
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  }

  // Parse CSV text simply into headers and string rows
  function handleCsvFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (event) => {
      const text = (event.target?.result as string) || '';
      const lines = text
        .split(/\r?\n/)
        .map((l) => l.trim())
        .filter((l) => l.length > 0);

      if (lines.length < 2) return;

      const headers = lines[0].split(',').map((h) => h.trim());
      const rows = lines.slice(1).map((l) => l.split(',').map((c) => c.trim()));

      setRawHeaders(headers);
      setRawRows(rows);

      // Auto-map matching headers
      const autoMap: Record<string, string> = { ...columnMap };
      for (const h of headers) {
        const lower = h.toLowerCase().replace(/[^a-z0-9]/g, '');
        if (lower.includes('admission') || lower === 'id') autoMap.admissionNo = h;
        else if (lower.includes('fullname') || lower.includes('name') || lower.includes('student'))
          autoMap.fullName = h;
        else if (lower.includes('gender') || lower === 'sex') autoMap.gender = h;
        else if (lower.includes('dob') || lower.includes('birth')) autoMap.dob = h;
        else if (lower.includes('guardian') && !lower.includes('phone')) autoMap.guardianName = h;
        else if (lower.includes('phone') || lower.includes('contact') || lower.includes('mobile'))
          autoMap.guardianPhone = h;
        else if (lower.includes('address')) autoMap.address = h;
        else if (lower.includes('family')) autoMap.familyId = h;
        else if (lower.includes('class')) autoMap.classId = h;
        else if (lower.includes('section')) autoMap.sectionName = h;
        else if (lower.includes('roll')) autoMap.rollNo = h;
      }
      setColumnMap(autoMap);
      setStep(2);
    };
    reader.readAsText(file);
  }

  // Build parsed rows from column map and validate
  function applyMappingAndPreview() {
    const colIndices: Record<string, number> = {};
    for (const [field, header] of Object.entries(columnMap)) {
      colIndices[field] = rawHeaders.indexOf(header);
    }

    const parsed: ParsedRow[] = rawRows.map((row) => {
      const admissionNo = (row[colIndices.admissionNo] || '').trim();
      const fullName = (row[colIndices.fullName] || '').trim();
      const genderRaw = (row[colIndices.gender] || '').trim();
      const dob = (row[colIndices.dob] || '').trim();
      const guardianName = (row[colIndices.guardianName] || '').trim();
      const guardianPhone = (row[colIndices.guardianPhone] || '').trim();
      const address = (row[colIndices.address] || '').trim();
      const familyId = (row[colIndices.familyId] || '').trim();
      const classId = (row[colIndices.classId] || '').trim();
      const sectionName = (row[colIndices.sectionName] || '').trim();
      const rollNoRaw = row[colIndices.rollNo] ? Number(row[colIndices.rollNo]) : undefined;

      let error: string | undefined;
      if (!admissionNo) error = 'Missing Admission No';
      else if (!fullName) error = 'Missing Full Name';
      else if (!guardianName) error = 'Missing Guardian Name';
      else if (!guardianPhone) error = 'Missing Guardian Phone';

      const genderClean = genderRaw.toUpperCase().startsWith('F')
        ? ('F' as const)
        : genderRaw.toUpperCase().startsWith('O')
          ? ('O' as const)
          : ('M' as const);

      return {
        admissionNo,
        fullName,
        gender: genderClean,
        dob,
        guardianName,
        guardianPhone,
        address,
        familyId,
        classId,
        sectionName,
        rollNo: isNaN(rollNoRaw as number) ? undefined : rollNoRaw,
        error,
      };
    });

    setParsedRows(parsed);
    setStep(3);
  }

  // Execute batch import in chunks of 25
  async function runBatchImport() {
    const validRows = parsedRows.filter((r) => !r.error);
    if (validRows.length === 0) return;

    setIsImporting(true);
    setStep(4);

    const chunkSize = 25;
    const chunks: ParsedRow[][] = [];
    for (let i = 0; i < validRows.length; i += chunkSize) {
      chunks.push(validRows.slice(i, i + chunkSize));
    }

    setTotalBatches(chunks.length);
    const accumulatedResults: ImportResultRow[] = [];

    for (let idx = 0; idx < chunks.length; idx++) {
      setCurrentBatchIdx(idx + 1);
      const batchRows = chunks[idx];
      try {
        const res = await importBatchMut.mutateAsync({
          sessionId,
          rows: batchRows.map((r) => ({
            admissionNo: r.admissionNo,
            fullName: r.fullName,
            gender: r.gender,
            dob: r.dob,
            guardianName: r.guardianName,
            guardianPhone: r.guardianPhone,
            address: r.address || '',
            familyId: r.familyId || '',
            classId: r.classId,
            sectionName: r.sectionName,
            rollNo: r.rollNo,
          })),
        });
        accumulatedResults.push(...res.results);
      } catch (err) {
        // Collect batch failure for each row in this chunk
        const errMsg = err instanceof Error ? err.message : 'Batch failed';
        for (let rIdx = 0; rIdx < batchRows.length; rIdx++) {
          accumulatedResults.push({
            rowNumber: idx * chunkSize + rIdx + 1,
            admissionNo: batchRows[rIdx].admissionNo,
            fullName: batchRows[rIdx].fullName,
            ok: false,
            error: errMsg,
          });
        }
      }
    }

    setImportResults(accumulatedResults);
    setIsImporting(false);
    setStep(5);
  }

  const validCount = useMemo(() => parsedRows.filter((r) => !r.error).length, [parsedRows]);
  const errorCount = useMemo(() => parsedRows.filter((r) => r.error).length, [parsedRows]);
  const wizardStage = step === 1 ? 1 : step === 2 || step === 3 ? 2 : 3;
  const succeededCount = importResults.filter((r) => r.ok).length;
  const failedCount = importResults.length - succeededCount;

  return (
    <Modal
      open={open}
      size="xl"
      title={
        step === 1
          ? 'Import students · Upload CSV'
          : step === 2
            ? 'Import students · Map columns'
            : step === 3
              ? 'Import students · Preview & validate'
              : step === 4
                ? 'Import students · Importing in batches'
                : 'Import students · Credentials sheet'
      }
      onClose={isImporting ? () => {} : onClose}
    >
      <div className="space-y-5 max-h-[75vh] overflow-y-auto px-1">
        {/* Horizontal numbered 3-step stepper */}
        <ol className="grid grid-cols-3 gap-2 rounded-xl border border-border bg-surface-page p-3">
          {[
            { num: 1, label: 'Upload CSV' },
            { num: 2, label: 'Map & review' },
            { num: 3, label: 'Import & credentials' },
          ].map((item) => {
            const done = wizardStage > item.num || (item.num === 3 && step === 5);
            const current = wizardStage === item.num && !(item.num === 3 && step === 5);
            return (
              <li key={item.num} className="flex items-center gap-2.5">
                <span
                  className={[
                    'flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-xs font-bold tabular-nums transition-colors',
                    done
                      ? 'bg-status-success text-white'
                      : current
                        ? 'bg-primary text-white ring-2 ring-accent-500 ring-offset-2 ring-offset-surface-page'
                        : 'border border-border bg-surface text-ink-muted',
                  ].join(' ')}
                >
                  {done ? <Check className="h-3.5 w-3.5" /> : item.num}
                </span>
                <span
                  className={`text-xs font-medium ${
                    current || done ? 'text-ink' : 'text-ink-muted'
                  }`}
                >
                  {item.label}
                </span>
              </li>
            );
          })}
        </ol>

        {/* Step 1: Upload */}
        {step === 1 && (
          <div className="space-y-4 py-1">
            <p className="text-sm text-ink-muted">
              Upload a comma-separated CSV file containing student records. You can download our
              standard template to see the expected columns.
            </p>
            <div>
              <Button variant="secondary" size="sm" onClick={downloadSampleTemplate}>
                <Download className="h-4 w-4" />
                Download sample CSV template
              </Button>
            </div>
            <div className="rounded-xl border-2 border-dashed border-border bg-surface-page p-8 text-center">
              <Upload className="mx-auto mb-3 h-7 w-7 text-ink-muted" />
              <label className="cursor-pointer">
                <span className="inline-flex h-10 items-center gap-2 rounded-lg bg-primary px-4 text-sm font-medium text-white shadow-xs transition-colors hover:bg-primary-700">
                  Select CSV file
                </span>
                <input
                  type="file"
                  accept=".csv,text/csv"
                  className="hidden"
                  onChange={handleCsvFile}
                />
              </label>
              <p className="mt-2 text-xs text-ink-muted">Accepts .csv files</p>
            </div>
          </div>
        )}

        {/* Step 2: Map Columns */}
        {step === 2 && (
          <div className="space-y-4">
            <p className="text-sm text-ink-muted">
              Match the CSV columns to Cambridge School portal fields.
            </p>
            <div className="grid grid-cols-1 gap-3 text-sm sm:grid-cols-2">
              {[
                { field: 'admissionNo', label: 'Admission Number *' },
                { field: 'fullName', label: 'Full Name *' },
                { field: 'gender', label: 'Gender' },
                { field: 'dob', label: 'Date of Birth' },
                { field: 'guardianName', label: 'Guardian Name *' },
                { field: 'guardianPhone', label: 'Guardian Phone *' },
                { field: 'address', label: 'Address' },
                { field: 'familyId', label: 'Family ID' },
                { field: 'classId', label: 'Class Slug (e.g. grade-5)' },
                { field: 'sectionName', label: 'Section (e.g. A)' },
                { field: 'rollNo', label: 'Roll Number' },
              ].map(({ field, label }) => (
                <Select
                  key={field}
                  id={`map-field-${field}`}
                  label={label}
                  compact
                  value={columnMap[field] || ''}
                  onChange={(e) => setColumnMap((prev) => ({ ...prev, [field]: e.target.value }))}
                >
                  <option value="">(Select column)</option>
                  {rawHeaders.map((h) => (
                    <option key={h} value={h}>
                      {h}
                    </option>
                  ))}
                </Select>
              ))}
            </div>

            <div className="flex justify-end gap-2 border-t border-border pt-3">
              <Button variant="secondary" onClick={() => setStep(1)}>
                Back
              </Button>
              <Button
                disabled={!columnMap.admissionNo || !columnMap.fullName}
                onClick={applyMappingAndPreview}
              >
                Next: Preview rows
              </Button>
            </div>
          </div>
        )}

        {/* Step 3: Validate & Preview */}
        {step === 3 && (
          <div className="space-y-4">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="flex items-center gap-2 rounded-lg border border-status-success/30 bg-status-success-soft px-3 py-2 text-xs font-medium text-status-success">
                <CheckCircle2 className="h-4 w-4 shrink-0" />
                <span>{validCount} valid row(s) ready to import</span>
              </div>
              {errorCount > 0 && (
                <div className="flex items-center gap-2 rounded-lg border border-status-danger/30 bg-status-danger-soft px-3 py-2 text-xs font-medium text-status-danger">
                  <AlertTriangle className="h-4 w-4 shrink-0" />
                  <span>{errorCount} row(s) have validation errors and will be skipped</span>
                </div>
              )}
            </div>

            <TableWrapper maxHeight>
              <THead>
                <tr>
                  <TH>No.</TH>
                  <TH>Admission</TH>
                  <TH>Name</TH>
                  <TH>Guardian</TH>
                  <TH>Status</TH>
                </tr>
              </THead>
              <TBody>
                {parsedRows.map((r, i) => (
                  <TR key={i} tone={r.error ? 'warning' : 'default'}>
                    <TD className="tabular-nums text-ink-muted">{i + 1}</TD>
                    <TD className="font-mono text-xs">{r.admissionNo || '—'}</TD>
                    <TD className="font-medium">{r.fullName || '—'}</TD>
                    <TD>{r.guardianName || '—'}</TD>
                    <TD>
                      {r.error ? (
                        <Badge variant="danger">{r.error}</Badge>
                      ) : (
                        <Badge variant="success">Ready</Badge>
                      )}
                    </TD>
                  </TR>
                ))}
              </TBody>
            </TableWrapper>

            <div className="flex justify-end gap-2 border-t border-border pt-3">
              <Button variant="secondary" onClick={() => setStep(2)}>
                Back
              </Button>
              <Button disabled={validCount === 0} onClick={runBatchImport}>
                Import {validCount} valid student(s)
              </Button>
            </div>
          </div>
        )}

        {/* Step 4: Batch Import in Progress */}
        {step === 4 && (
          <div className="space-y-4 py-8 text-center">
            <div className="mx-auto h-8 w-8 animate-spin rounded-full border-2 border-primary border-t-transparent" />
            <p className="text-base font-semibold text-ink tabular-nums">
              Importing batch {currentBatchIdx} of {totalBatches}...
            </p>
            <div className="mx-auto max-w-xs">
              <ProgressBar
                value={totalBatches > 0 ? Math.round((currentBatchIdx / totalBatches) * 100) : 0}
                tone="brand"
              />
            </div>
            <p className="text-xs text-ink-muted">
              Creating Auth accounts, setting security claims, and saving student records.
            </p>
          </div>
        )}

        {/* Step 5: Credentials Sheet */}
        {step === 5 && (
          <div className="space-y-4">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <StatCard
                label="Accounts created"
                value={succeededCount}
                icon={<CheckCircle2 className="h-5 w-5" />}
                tone="success"
              />
              <StatCard
                label="Failed rows"
                value={failedCount}
                icon={<AlertTriangle className="h-5 w-5" />}
                tone={failedCount > 0 ? 'danger' : 'brand'}
              />
            </div>

            <div className="flex items-center justify-between gap-2">
              <p className="text-xs text-ink-muted">
                Print or copy these one-time passwords to distribute to families.
              </p>
              <Button size="sm" variant="secondary" onClick={() => window.print()}>
                <Printer className="h-4 w-4" />
                Print credential sheet
              </Button>
            </div>

            <div className="printable-area">
              <TableWrapper maxHeight>
                <THead>
                  <tr>
                    <TH>Admission</TH>
                    <TH>Student name</TH>
                    <TH>Login email / ID</TH>
                    <TH>One-time temp password</TH>
                    <TH>Status</TH>
                  </tr>
                </THead>
                <TBody>
                  {importResults.map((r, i) => (
                    <TR key={i} tone={r.ok ? 'default' : 'warning'}>
                      <TD className="font-mono text-xs font-medium">{r.admissionNo}</TD>
                      <TD>{r.fullName}</TD>
                      <TD className="font-mono text-xs">{r.loginEmail || '—'}</TD>
                      <TD className="select-all font-mono font-bold text-primary">
                        {r.temporaryPassword || '—'}
                      </TD>
                      <TD>
                        {r.ok ? (
                          <Badge variant="success">Created</Badge>
                        ) : (
                          <Badge variant="danger">{r.error || 'Failed'}</Badge>
                        )}
                      </TD>
                    </TR>
                  ))}
                </TBody>
              </TableWrapper>
            </div>

            <div className="flex justify-end border-t border-border pt-3">
              <Button onClick={onClose}>Close & finish</Button>
            </div>
          </div>
        )}
      </div>
    </Modal>
  );
}
