import { useMemo, useState } from 'react';
import { Button } from '../../components/ui/Button';
import { SkeletonRows } from '../../components/ui/Skeleton';
import { EmptyState } from '../../components/ui/States';
import { useSessionAttendance } from '../attendance/useAttendanceQueries';
import { useExamPublishedResults, useExams } from '../exams/useExamsQueries';
import { formatPKR } from '../fees/feesApi';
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
    return <SkeletonRows rows={6} />;
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold text-ink">Reports</h1>
          <p className="mt-1 text-sm text-ink-muted">
            Operational summaries and CSV exports for session {sessionId}.
          </p>
        </div>

        <select
          value={sessionId}
          onChange={(e) => setSelectedSessionId(e.target.value)}
          className="rounded-md border border-border bg-surface px-3 py-1.5 text-sm text-ink"
        >
          {sessions.map((s) => (
            <option key={s.id} value={s.id}>
              {s.name}
            </option>
          ))}
        </select>
      </div>

      {/* Tabs */}
      <div className="border-b border-border">
        <nav className="-mb-px flex gap-4 overflow-x-auto">
          {(
            [
              ['enrollment', 'Enrollment'],
              ['attendance', 'Attendance'],
              ['fees', 'Fee Collection'],
              ['results', 'Exam Results'],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => setTab(id)}
              className={`whitespace-nowrap border-b-2 px-1 py-2.5 text-sm font-medium ${
                tab === id
                  ? 'border-primary text-primary'
                  : 'border-transparent text-ink-muted hover:text-ink'
              }`}
            >
              {label}
            </button>
          ))}
        </nav>
      </div>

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
              Export CSV
            </Button>
          </div>
          {enrollmentRows.length === 0 ? (
            <EmptyState title="No sections" description="Create sections in Classes & Sessions." />
          ) : (
            <div className="overflow-x-auto rounded-lg border border-border bg-surface">
              <table className="min-w-full divide-y divide-border text-sm">
                <thead className="bg-surface-page text-left text-xs font-medium uppercase text-ink-muted">
                  <tr>
                    <th className="px-4 py-3">Section</th>
                    <th className="px-4 py-3 text-right">Enrolled</th>
                    <th className="px-4 py-3 text-right">Capacity</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {enrollmentRows.map((r) => (
                    <tr key={r.sectionId}>
                      <td className="px-4 py-2.5 font-medium text-ink">{r.displayName}</td>
                      <td className="px-4 py-2.5 text-right font-mono">{r.enrolled}</td>
                      <td className="px-4 py-2.5 text-right font-mono text-ink-muted">
                        {r.capacity}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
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
              Export CSV
            </Button>
          </div>
          {attendanceRows.length === 0 ? (
            <EmptyState
              title="No attendance data"
              description="No attendance sheets submitted yet."
            />
          ) : (
            <div className="overflow-x-auto rounded-lg border border-border bg-surface">
              <table className="min-w-full divide-y divide-border text-sm">
                <thead className="bg-surface-page text-left text-xs font-medium uppercase text-ink-muted">
                  <tr>
                    <th className="px-4 py-3">Section</th>
                    <th className="px-4 py-3 text-right">Days</th>
                    <th className="px-4 py-3 text-right">P</th>
                    <th className="px-4 py-3 text-right">A</th>
                    <th className="px-4 py-3 text-right">L</th>
                    <th className="px-4 py-3 text-right">LV</th>
                    <th className="px-4 py-3 text-right">Present %</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {attendanceRows.map((r) => (
                    <tr key={r.sectionId}>
                      <td className="px-4 py-2.5 font-medium text-ink">{r.sectionName}</td>
                      <td className="px-4 py-2.5 text-right font-mono">{r.days}</td>
                      <td className="px-4 py-2.5 text-right font-mono">{r.P}</td>
                      <td className="px-4 py-2.5 text-right font-mono">{r.A}</td>
                      <td className="px-4 py-2.5 text-right font-mono">{r.L}</td>
                      <td className="px-4 py-2.5 text-right font-mono">{r.LV}</td>
                      <td className="px-4 py-2.5 text-right font-mono font-semibold">{r.pct}%</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {tab === 'fees' && (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-sm text-ink-muted">
              Net Payment Ledger Total:{' '}
              <strong className="text-ink">{formatPKR(totalPaymentsLedger)}</strong>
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
              Export CSV
            </Button>
          </div>
          {feeMonthRows.length === 0 ? (
            <EmptyState
              title="No vouchers"
              description="Generate monthly vouchers in Fees first."
            />
          ) : (
            <div className="overflow-x-auto rounded-lg border border-border bg-surface">
              <table className="min-w-full divide-y divide-border text-sm">
                <thead className="bg-surface-page text-left text-xs font-medium uppercase text-ink-muted">
                  <tr>
                    <th className="px-4 py-3">Month</th>
                    <th className="px-4 py-3 text-right">Vouchers</th>
                    <th className="px-4 py-3 text-right">Billed</th>
                    <th className="px-4 py-3 text-right">Collected</th>
                    <th className="px-4 py-3 text-right">Outstanding</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {feeMonthRows.map((r) => (
                    <tr key={r.month}>
                      <td className="px-4 py-2.5 font-medium text-ink">{r.month}</td>
                      <td className="px-4 py-2.5 text-right font-mono">{r.count}</td>
                      <td className="px-4 py-2.5 text-right font-mono">{formatPKR(r.billed)}</td>
                      <td className="px-4 py-2.5 text-right font-mono text-status-success">
                        {formatPKR(r.paid)}
                      </td>
                      <td className="px-4 py-2.5 text-right font-mono text-status-danger">
                        {formatPKR(r.balance)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {tab === 'results' && (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <select
              value={effectiveExamId}
              onChange={(e) => setSelectedExamId(e.target.value)}
              className="rounded-md border border-border bg-surface px-3 py-1.5 text-sm text-ink"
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
            </select>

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
              Export CSV
            </Button>
          </div>

          {(resultsQuery.data ?? []).length === 0 ? (
            <EmptyState
              title="No published exam results"
              description="Publish an exam in Exams & Results to view and export its results."
            />
          ) : (
            <div className="overflow-x-auto rounded-lg border border-border bg-surface">
              <table className="min-w-full divide-y divide-border text-sm">
                <thead className="bg-surface-page text-left text-xs font-medium uppercase text-ink-muted">
                  <tr>
                    <th className="px-4 py-3">Pos</th>
                    <th className="px-4 py-3">Student</th>
                    <th className="px-4 py-3">Section</th>
                    <th className="px-4 py-3 text-right">Marks</th>
                    <th className="px-4 py-3 text-right">%</th>
                    <th className="px-4 py-3">Grade</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {(resultsQuery.data ?? []).map((r) => (
                    <tr key={r.id}>
                      <td className="px-4 py-2.5 font-mono font-bold">#{r.position}</td>
                      <td className="px-4 py-2.5 font-medium text-ink">
                        {r.studentName} ({r.admissionNo})
                      </td>
                      <td className="px-4 py-2.5 text-ink-muted">{r.sectionName}</td>
                      <td className="px-4 py-2.5 text-right font-mono">
                        {r.obtainedTotal} / {r.maxTotal}
                      </td>
                      <td className="px-4 py-2.5 text-right font-mono">{r.percentage}%</td>
                      <td className="px-4 py-2.5 font-semibold">{r.grade}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
