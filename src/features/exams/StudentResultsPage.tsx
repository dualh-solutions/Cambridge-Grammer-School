import { useMemo, useState } from 'react';
import type { PublishedResult } from '@shared/types';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { SkeletonRows } from '../../components/ui/Skeleton';
import { EmptyState, ErrorState } from '../../components/ui/States';
import { useAuth } from '../auth/useAuth';
import { useSchoolSettings } from '../setup/useSetupQueries';
import { ReportCardPrintModal } from './ReportCardPrint';
import { useStudentPublishedResults } from './useExamsQueries';

export function StudentResultsPage() {
  const { state } = useAuth();
  const studentId = state.status === 'authenticated' ? (state.user.entityId ?? '') : '';

  const schoolQuery = useSchoolSettings();
  const resultsQuery = useStudentPublishedResults(studentId);

  const [printingResult, setPrintingResult] = useState<PublishedResult | null>(null);
  const results = useMemo(() => resultsQuery.data ?? [], [resultsQuery.data]);

  if (schoolQuery.isLoading || resultsQuery.isLoading) {
    return <SkeletonRows rows={6} />;
  }

  if (schoolQuery.isError || resultsQuery.isError) {
    const err = schoolQuery.error ?? resultsQuery.error;
    return (
      <ErrorState
        message="Could not load published exam results."
        code={err instanceof Error ? err.message : undefined}
        onRetry={() => {
          void schoolQuery.refetch();
          void resultsQuery.refetch();
        }}
      />
    );
  }

  const school = schoolQuery.data!;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-semibold text-ink">Exam Results</h1>
        <p className="mt-1 text-sm text-ink-muted">
          Official results published by the school administration.
        </p>
      </div>

      {results.length === 0 ? (
        <EmptyState
          title="No results published yet"
          description="Your report cards will appear here once the school publishes exam results."
        />
      ) : (
        <div className="space-y-4">
          {results.map((res) => (
            <div key={res.id} className="rounded-lg border border-border bg-surface p-4 shadow-sm">
              <div className="flex flex-wrap items-start justify-between gap-3 border-b border-border pb-3">
                <div>
                  <div className="flex items-center gap-2">
                    <h2 className="text-base font-semibold text-ink">{res.examName}</h2>
                    <Badge variant="success">Grade {res.grade}</Badge>
                  </div>
                  <p className="mt-0.5 text-xs text-ink-muted">
                    {res.sectionName} · Session {res.sessionId} · Position #{res.position}
                  </p>
                </div>

                <div className="flex items-center gap-3">
                  <div className="text-right">
                    <p className="text-xs text-ink-muted">Total</p>
                    <p className="font-mono text-base font-bold tabular-nums text-ink">
                      {res.obtainedTotal} / {res.maxTotal} ({res.percentage}%)
                    </p>
                  </div>
                  <Button size="sm" variant="secondary" onClick={() => setPrintingResult(res)}>
                    Print Report Card
                  </Button>
                </div>
              </div>

              <div className="mt-3 overflow-x-auto">
                <table className="min-w-full divide-y divide-border text-sm">
                  <thead className="text-left text-xs uppercase text-ink-muted">
                    <tr>
                      <th className="py-2 pr-3">Subject</th>
                      <th className="py-2 px-3 text-right">Max</th>
                      <th className="py-2 px-3 text-right">Obtained</th>
                      <th className="py-2 pl-3 text-center">Grade</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {res.subjects.map((sub) => (
                      <tr key={sub.subjectId}>
                        <td className="py-2 pr-3 font-medium text-ink">{sub.name}</td>
                        <td className="py-2 px-3 text-right font-mono tabular-nums text-ink-muted">
                          {sub.max}
                        </td>
                        <td className="py-2 px-3 text-right font-mono tabular-nums text-ink">
                          {sub.absent ? (
                            <span className="font-semibold text-status-danger">AB</span>
                          ) : (
                            sub.obtained
                          )}
                        </td>
                        <td className="py-2 pl-3 text-center font-semibold text-ink">
                          {sub.grade}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          ))}
        </div>
      )}

      {printingResult && (
        <ReportCardPrintModal
          result={printingResult}
          school={school}
          onClose={() => setPrintingResult(null)}
        />
      )}
    </div>
  );
}
