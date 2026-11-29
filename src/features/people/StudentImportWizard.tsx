import { useMemo, useState } from 'react';
import type { ImportResultRow } from '@shared/types';
import { Button } from '../../components/ui/Button';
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

  return (
    <Modal
      open={open}
      title={
        step === 1
          ? 'Import Students · 1. Upload CSV'
          : step === 2
            ? 'Import Students · 2. Map Columns'
            : step === 3
              ? 'Import Students · 3. Preview & Validate'
              : step === 4
                ? 'Import Students · 4. Importing in Batches'
                : 'Import Students · 5. Credentials Sheet'
      }
      onClose={isImporting ? () => {} : onClose}
    >
      <div className="space-y-4 max-h-[75vh] overflow-y-auto px-1">
        {/* Step 1: Upload */}
        {step === 1 && (
          <div className="space-y-4 py-2">
            <p className="text-sm text-ink">
              Upload a comma-separated CSV file containing student records. You can download our
              standard template to see the expected columns.
            </p>
            <div className="flex gap-3">
              <Button variant="secondary" size="sm" onClick={downloadSampleTemplate}>
                Download Sample CSV Template
              </Button>
            </div>
            <div className="rounded-lg border-2 border-dashed border-border p-8 text-center bg-surface-page">
              <label className="cursor-pointer">
                <span className="inline-flex items-center rounded-md bg-primary px-4 py-2 text-sm font-medium text-white hover:opacity-90">
                  Select CSV File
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
            <p className="text-sm text-ink">
              Match the CSV columns to Cambridge School portal fields.
            </p>
            <div className="grid grid-cols-2 gap-3 text-sm">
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
                <div key={field}>
                  <label
                    htmlFor={`map-field-${field}`}
                    className="mb-1 block text-xs font-medium text-ink-muted"
                  >
                    {label}
                  </label>
                  <select
                    id={`map-field-${field}`}
                    value={columnMap[field] || ''}
                    onChange={(e) => setColumnMap((prev) => ({ ...prev, [field]: e.target.value }))}
                    className="block w-full rounded-md border border-border bg-surface px-3 py-1.5 text-xs text-ink"
                  >
                    <option value="">(Select column)</option>
                    {rawHeaders.map((h) => (
                      <option key={h} value={h}>
                        {h}
                      </option>
                    ))}
                  </select>
                </div>
              ))}
            </div>

            <div className="flex justify-end gap-2 pt-2 border-t border-border">
              <Button variant="secondary" onClick={() => setStep(1)}>
                Back
              </Button>
              <Button
                disabled={!columnMap.admissionNo || !columnMap.fullName}
                onClick={applyMappingAndPreview}
              >
                Next: Preview Rows →
              </Button>
            </div>
          </div>
        )}

        {/* Step 3: Validate & Preview */}
        {step === 3 && (
          <div className="space-y-4">
            <div className="flex items-center justify-between text-xs">
              <span className="text-status-success font-medium">
                ✓ {validCount} valid rows ready
              </span>
              {errorCount > 0 && (
                <span className="text-status-danger font-medium">
                  ⚠ {errorCount} rows have validation errors
                </span>
              )}
            </div>

            <div className="max-h-60 overflow-y-auto rounded-lg border border-border bg-surface">
              <table className="min-w-full divide-y divide-border text-xs">
                <thead className="bg-surface-page uppercase text-ink-muted font-medium">
                  <tr>
                    <th className="px-3 py-2 text-left">No.</th>
                    <th className="px-3 py-2 text-left">Admission</th>
                    <th className="px-3 py-2 text-left">Name</th>
                    <th className="px-3 py-2 text-left">Guardian</th>
                    <th className="px-3 py-2 text-left">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {parsedRows.map((r, i) => (
                    <tr key={i} className={r.error ? 'bg-red-50/50' : ''}>
                      <td className="px-3 py-2 text-ink-muted">{i + 1}</td>
                      <td className="px-3 py-2 font-mono">{r.admissionNo || '—'}</td>
                      <td className="px-3 py-2 font-medium">{r.fullName || '—'}</td>
                      <td className="px-3 py-2">{r.guardianName || '—'}</td>
                      <td className="px-3 py-2">
                        {r.error ? (
                          <span className="text-status-danger">{r.error}</span>
                        ) : (
                          <span className="text-status-success">Ready</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="flex justify-end gap-2 pt-2 border-t border-border">
              <Button variant="secondary" onClick={() => setStep(2)}>
                Back
              </Button>
              <Button disabled={validCount === 0} onClick={runBatchImport}>
                Import {validCount} Valid Students →
              </Button>
            </div>
          </div>
        )}

        {/* Step 4: Batch Import in Progress */}
        {step === 4 && (
          <div className="py-8 text-center space-y-4">
            <div className="mx-auto h-8 w-8 animate-spin rounded-full border-2 border-primary border-t-transparent" />
            <p className="text-base font-semibold text-ink">
              Importing batch {currentBatchIdx} of {totalBatches}...
            </p>
            <p className="text-xs text-ink-muted">
              Creating Auth accounts, setting security claims, and saving student records.
            </p>
          </div>
        )}

        {/* Step 5: Credentials Sheet */}
        {step === 5 && (
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm font-semibold text-ink">
                  Import Complete: {importResults.filter((r) => r.ok).length} accounts created
                </p>
                <p className="text-xs text-ink-muted">
                  Print or copy these one-time passwords to distribute to families.
                </p>
              </div>
              <Button size="sm" onClick={() => window.print()}>
                Print Credential Sheet
              </Button>
            </div>

            <div className="max-h-72 overflow-y-auto rounded-lg border border-border bg-surface printable-area">
              <table className="min-w-full divide-y divide-border text-xs">
                <thead className="bg-surface-page uppercase text-ink-muted font-medium">
                  <tr>
                    <th className="px-3 py-2 text-left">Admission</th>
                    <th className="px-3 py-2 text-left">Student Name</th>
                    <th className="px-3 py-2 text-left">Login Email / ID</th>
                    <th className="px-3 py-2 text-left">One-Time Temp Password</th>
                    <th className="px-3 py-2 text-left">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {importResults.map((r, i) => (
                    <tr key={i} className={r.ok ? '' : 'bg-red-50/50'}>
                      <td className="px-3 py-2 font-mono font-medium">{r.admissionNo}</td>
                      <td className="px-3 py-2">{r.fullName}</td>
                      <td className="px-3 py-2 font-mono">{r.loginEmail || '—'}</td>
                      <td className="px-3 py-2 font-mono font-bold text-primary select-all">
                        {r.temporaryPassword || '—'}
                      </td>
                      <td className="px-3 py-2">
                        {r.ok ? (
                          <span className="text-status-success font-medium">Created</span>
                        ) : (
                          <span className="text-status-danger">{r.error}</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="flex justify-end pt-2 border-t border-border">
              <Button onClick={onClose}>Close & Finish</Button>
            </div>
          </div>
        )}
      </div>
    </Modal>
  );
}
