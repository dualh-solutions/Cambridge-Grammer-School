import { useMemo, useState } from 'react';
import { Download } from 'lucide-react';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { Money, PageHeader } from '../../components/ui/Card';
import {
  SegmentedControl,
  TableWrapper,
  TBody,
  TD,
  TH,
  THead,
  TR,
} from '../../components/ui/DataTable';
import { Select } from '../../components/ui/FormControls';
import { TableSkeleton } from '../../components/ui/Skeleton';
import { EmptyState } from '../../components/ui/States';
import { useSessionAttendance } from '../attendance/useAttendanceQueries';
import { useExamPublishedResults, useExams } from '../exams/useExamsQueries';
import { useSessionInvoices, useSessionPayments } from '../fees/useFeesQueries';
import { useStudents } from '../people/usePeopleQueries';
import { useSchoolSettings, useSections, useSessions } from '../setup/useSetupQueries';

type ReportTab = 'enrollment' | 'attendance' | 'fees' | 'results';

function downloadCsv(filename: string, header: string[], rows: Array<Array<string | number>>) {
  const esc = (v: string | number) => {
    const s = String(v);
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const csv = [header.map(esc).join(','), ...rows.map((r) => r.map(esc).join(','))].join('\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

export function ReportsPage() {
  const [tab, setTab] = useState<ReportTab>('enrollment');
  const [selectedSessionId, setSelectedSessionId] = useState('');
  const [selectedExamId, setSelectedExamId] = useState('');

  const schoolQuery = useSchoolSettings();
  const sessionsQuery = useSessions();
  const sessions = useMemo(() => sessionsQuery.data ?? [], [sessionsQuery.data]);
  const currentSession = sessions.find((s) => s.isCurrent) ?? sessions[0];
  const sessionId =
    selectedSessionId || schoolQuery.data?.currentSessionId || currentSession?.id || '';

  const studentsQuery = useStudents({ status: 'active' });
  const sectionsQuery = useSections(sessionId);
  const attendanceQuery = useSessionAttendance(sessionId);
  const invoicesQuery = useSessionInvoices(sessionId);
  const paymentsQuery = useSessionPayments(sessionId);
  const examsQuery = useExams(sessionId);

  const publishedExams = (examsQuery.data ?? []).filter((e) => e.status === 'published');
  const effectiveExamId = selectedExamId || publishedExams[0]?.id || '';
  const resultsQuery = useExamPublishedResults(effectiveExamId, Boolean(effectiveExamId));

  const sections = useMemo(() => sectionsQuery.data ?? [], [sectionsQuery.data]);
  const sectionMap = useMemo(() => new Map(sections.map((s) => [s.id, s])), [sections]);
  const activeStudents = useMemo(() => studentsQuery.data ?? [], [studentsQuery.data]);

  // 1. Enrollment summary by section
  const enrollmentRows = useMemo(() => {
    const counts = new Map<string, number>();
    for (const st of activeStudents) {
      if (st.currentSessionId !== sessionId) continue;
      const key = st.currentSectionId || 'unassigned';
      counts.set(key, (counts.get(key) ?? 0) + 1);
    }
    return sections.map((sec) => ({
      sectionId: sec.id,
      displayName: sec.displayName,
      capacity: sec.capacity,
      enrolled: counts.get(sec.id) ?? 0,
    }));
  }, [activeStudents, sections, sessionId]);

  // 2. Attendance summary by section
  const attendanceRows = useMemo(() => {
    const agg = new Map<string, { days: number; P: number; A: number; L: number; LV: number }>();
    for (const sheet of attendanceQuery.data ?? []) {
      const cur = agg.get(sheet.sectionId) ?? { days: 0, P: 0, A: 0, L: 0, LV: 0 };
      cur.days++;
      cur.P += sheet.counts.P ?? 0;
      cur.A += sheet.counts.A ?? 0;
      cur.L += sheet.counts.L ?? 0;
      cur.LV += sheet.counts.LV ?? 0;
      agg.set(sheet.sectionId, cur);
    }
    return Array.from(agg.entries()).map(([sectionId, s]) => {
      const total = s.P + s.A + s.L + s.LV;
      return {
        sectionId,
        sectionName: sectionMap.get(sectionId)?.displayName ?? sectionId,
        ...s,
        pct: total > 0 ? Math.round((s.P / total) * 100) : 0,
      };
    });
  }, [attendanceQuery.data, sectionMap]);

  // 3. Fee summary by month
  const feeMonthRows = useMemo(() => {
    const byMonth = new Map<
      string,
      { billed: number; paid: number; balance: number; count: number }
    >();
    for (const inv of invoicesQuery.data ?? []) {
      if (inv.status === 'void') continue;
      const cur = byMonth.get(inv.month) ?? { billed: 0, paid: 0, balance: 0, count: 0 };
      cur.billed += inv.total;
      cur.paid += inv.paidTotal;
      cur.balance += inv.balance;
      cur.count++;
      byMonth.set(inv.month, cur);
    }
    return Array.from(byMonth.entries())
      .sort((a, b) => b[0].localeCompare(a[0]))
      .map(([month, stats]) => ({ month, ...stats }));
  }, [invoicesQuery.data]);

  const totalPaymentsLedger = (paymentsQuery.data ?? []).reduce((s, p) => s + p.amount, 0);

  if (schoolQuery.isLoading || sessionsQuery.isLoading) {
    return <TableSkeleton rows={6} />;
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Reports"
        description={`Operational summaries and CSV exports for session ${sessionId}.`}
        actions={
          <div className="w-full sm:w-52">
            <Select
              aria-label="Academic session"
              compact
              value={sessionId}
              onChange={(e) => setSelectedSessionId(e.target.value)}
            >
              {sessions.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </Select>
          </div>
        }
      />

      <SegmentedControl
        value={tab}
        onChange={setTab}
        options={[
          { id: 'enrollment', label: 'Enrollment' },
          { id: 'attendance', label: 'Attendance' },
          { id: 'fees', label: 'Fee collection' },
          { id: 'results', label: 'Exam results' },
        ]}
      />

      {tab === 'enrollment' && (
        <div className="space-y-3">
          <div className="flex justify-end">
            <Button
              size="sm"
              variant="secondary"
              disabled={enrollmentRows.length === 0}
              onClick={() =>
                downloadCsv(
                  `enrollment-${sessionId}.csv`,
                  ['Section', 'Enrolled', 'Capacity'],
                  enrollmentRows.map((r) => [r.displayName, r.enrolled, r.capacity]),
                )
              }
            >
              <Download className="h-4 w-4" />
              Export CSV
            </Button>
          </div>
          {enrollmentRows.length === 0 ? (
            <EmptyState title="No sections" description="Create sections in Classes & Sessions." />
          ) : (
            <TableWrapper>
              <THead>
                <tr>
                  <TH>Section</TH>
                  <TH align="right">Enrolled</TH>
                  <TH align="right">Capacity</TH>
                </tr>
              </THead>
              <TBody>
                {enrollmentRows.map((r) => (
                  <TR key={r.sectionId}>
                    <TD className="font-medium text-ink">{r.displayName}</TD>
                    <TD align="right" numeric>
                      {r.enrolled}
                    </TD>
                    <TD align="right" numeric className="text-ink-muted">
                      {r.capacity}
                    </TD>
                  </TR>
                ))}
              </TBody>
            </TableWrapper>
          )}
        </div>
      )}

      {tab === 'attendance' && (
        <div className="space-y-3">
          <div className="flex justify-end">
            <Button
              size="sm"
              variant="secondary"
              disabled={attendanceRows.length === 0}
              onClick={() =>
                downloadCsv(
                  `attendance-${sessionId}.csv`,
                  ['Section', 'DaysSubmitted', 'Present', 'Absent', 'Late', 'Leave', 'Attendance%'],
                  attendanceRows.map((r) => [
                    r.sectionName,
                    r.days,
                    r.P,
                    r.A,
                    r.L,
                    r.LV,
                    `${r.pct}%`,
                  ]),
                )
              }
            >
              <Download className="h-4 w-4" />
              Export CSV
            </Button>
          </div>
          {attendanceRows.length === 0 ? (
            <EmptyState
              title="No attendance data"
              description="No attendance sheets submitted yet."
            />
          ) : (
            <TableWrapper>
              <THead>
                <tr>
                  <TH>Section</TH>
                  <TH align="right">Days</TH>
                  <TH align="right">P</TH>
                  <TH align="right">A</TH>
                  <TH align="right">L</TH>
                  <TH align="right">LV</TH>
                  <TH align="right">Present %</TH>
                </tr>
              </THead>
              <TBody>
                {attendanceRows.map((r) => (
                  <TR key={r.sectionId}>
                    <TD className="font-medium text-ink">{r.sectionName}</TD>
                    <TD align="right" numeric>
                      {r.days}
                    </TD>
                    <TD align="right" numeric>
                      {r.P}
                    </TD>
                    <TD align="right" numeric>
                      {r.A}
                    </TD>
                    <TD align="right" numeric>
                      {r.L}
                    </TD>
                    <TD align="right" numeric>
                      {r.LV}
                    </TD>
                    <TD align="right" numeric className="font-semibold">
                      {r.pct}%
                    </TD>
                  </TR>
                ))}
              </TBody>
            </TableWrapper>
          )}
        </div>
      )}

      {tab === 'fees' && (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-sm text-ink-muted">
              Net payment ledger total:{' '}
              <strong className="text-ink">
                <Money value={totalPaymentsLedger} />
              </strong>
            </p>
            <Button
              size="sm"
              variant="secondary"
              disabled={feeMonthRows.length === 0}
              onClick={() =>
                downloadCsv(
                  `fees-${sessionId}.csv`,
                  ['Month', 'Vouchers', 'Billed', 'Collected', 'Outstanding'],
                  feeMonthRows.map((r) => [r.month, r.count, r.billed, r.paid, r.balance]),
                )
              }
            >
              <Download className="h-4 w-4" />
              Export CSV
            </Button>
          </div>
          {feeMonthRows.length === 0 ? (
            <EmptyState
              title="No vouchers"
              description="Generate monthly vouchers in Fees first."
            />
          ) : (
            <TableWrapper>
              <THead>
                <tr>
                  <TH>Month</TH>
                  <TH align="right">Vouchers</TH>
                  <TH align="right">Billed</TH>
                  <TH align="right">Collected</TH>
                  <TH align="right">Outstanding</TH>
                </tr>
              </THead>
              <TBody>
                {feeMonthRows.map((r) => (
                  <TR key={r.month}>
                    <TD className="font-medium tabular-nums text-ink">{r.month}</TD>
                    <TD align="right" numeric>
                      {r.count}
                    </TD>
                    <TD align="right" numeric>
                      <Money value={r.billed} />
                    </TD>
                    <TD align="right" numeric className="text-status-success">
                      <Money value={r.paid} />
                    </TD>
                    <TD align="right" numeric className="text-status-danger">
                      <Money value={r.balance} />
                    </TD>
                  </TR>
                ))}
              </TBody>
            </TableWrapper>
          )}
        </div>
      )}

      {tab === 'results' && (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="w-full sm:w-64">
              <Select
                aria-label="Published exam"
                compact
                value={effectiveExamId}
                onChange={(e) => setSelectedExamId(e.target.value)}
              >
                {publishedExams.length === 0 ? (
                  <option value="">No published exams</option>
                ) : (
                  publishedExams.map((e) => (
                    <option key={e.id} value={e.id}>
                      {e.name}
                    </option>
                  ))
                )}
              </Select>
            </div>

            <Button
              size="sm"
              variant="secondary"
              disabled={(resultsQuery.data ?? []).length === 0}
              onClick={() =>
                downloadCsv(
                  `results-${effectiveExamId}.csv`,
                  [
                    'Position',
                    'AdmissionNo',
                    'Student',
                    'Section',
                    'Obtained',
                    'Max',
                    'Percent',
                    'Grade',
                  ],
                  (resultsQuery.data ?? []).map((r) => [
                    r.position,
                    r.admissionNo,
                    r.studentName,
                    r.sectionName,
                    r.obtainedTotal,
                    r.maxTotal,
                    `${r.percentage}%`,
                    r.grade,
                  ]),
                )
              }
            >
              <Download className="h-4 w-4" />
              Export CSV
            </Button>
          </div>

          {(resultsQuery.data ?? []).length === 0 ? (
            <EmptyState
              title="No published exam results"
              description="Publish an exam in Exams & Results to view and export its results."
            />
          ) : (
            <TableWrapper>
              <THead>
                <tr>
                  <TH>Pos</TH>
                  <TH>Student</TH>
                  <TH>Section</TH>
                  <TH align="right">Marks</TH>
                  <TH align="right">%</TH>
                  <TH>Grade</TH>
                </tr>
              </THead>
              <TBody>
                {(resultsQuery.data ?? []).map((r) => (
                  <TR key={r.id}>
                    <TD className="font-mono font-bold tabular-nums text-primary">#{r.position}</TD>
                    <TD className="font-medium text-ink">
                      {r.studentName}{' '}
                      <span className="font-mono text-xs font-normal text-ink-muted">
                        ({r.admissionNo})
                      </span>
                    </TD>
                    <TD className="text-ink-muted">{r.sectionName}</TD>
                    <TD align="right" numeric>
                      {r.obtainedTotal} / {r.maxTotal}
                    </TD>
                    <TD align="right" numeric>
                      {r.percentage}%
                    </TD>
                    <TD>
                      <Badge variant="brand">{r.grade}</Badge>
                    </TD>
                  </TR>
                ))}
              </TBody>
            </TableWrapper>
          )}
        </div>
      )}
    </div>
  );
}
