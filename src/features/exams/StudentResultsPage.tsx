import { useMemo, useState } from 'react';
import type { PublishedResult } from '@shared/types';
import { Printer } from 'lucide-react';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { Card, CardBody, PageHeader } from '../../components/ui/Card';
import { TableWrapper, TBody, TD, TH, THead, TR } from '../../components/ui/DataTable';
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
      <PageHeader
        title="Exam results"
        description="Official results published by the school administration."
      />

      {results.length === 0 ? (
        <EmptyState
          title="No results published yet"
          description="Your report cards will appear here once the school publishes exam results."
        />
      ) : (
        <div className="space-y-5">
          {results.map((res) => (
            <Card key={res.id}>
              <CardBody className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-4 border-b border-border pb-4">
                  <div className="flex items-center gap-3.5">
                    <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-primary-50 font-display text-lg font-bold text-primary">
                      {res.grade}
                    </div>
                    <div>
                      <h2 className="text-base font-semibold text-ink">{res.examName}</h2>
                      <p className="mt-0.5 text-xs text-ink-muted tabular-nums">
                        {res.sectionName} · Session {res.sessionId} · Position #{res.position}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-4">
                    <div className="text-right">
                      <p className="text-xs text-ink-muted">Overall score</p>
                      <p className="font-mono text-lg font-bold tabular-nums text-ink">
                        {res.percentage}%{' '}
                        <span className="text-xs font-normal text-ink-muted">
                          ({res.obtainedTotal}/{res.maxTotal})
                        </span>
                      </p>
                    </div>
                    <Button size="sm" variant="secondary" onClick={() => setPrintingResult(res)}>
                      <Printer className="h-3.5 w-3.5" />
                      View report card
                    </Button>
                  </div>
                </div>

                <TableWrapper>
                  <THead>
                    <tr>
                      <TH>Subject</TH>
                      <TH align="right">Max</TH>
                      <TH align="right">Obtained</TH>
                      <TH align="center">Grade</TH>
                    </tr>
                  </THead>
                  <TBody>
                    {res.subjects.map((sub) => (
                      <TR key={sub.subjectId}>
                        <TD className="font-medium text-ink">{sub.name}</TD>
                        <TD align="right" numeric className="text-ink-muted">
                          {sub.max}
                        </TD>
                        <TD align="right" numeric className="text-ink">
                          {sub.absent ? <Badge variant="danger">AB</Badge> : sub.obtained}
                        </TD>
                        <TD align="center">
                          <Badge variant="brand">{sub.grade}</Badge>
                        </TD>
                      </TR>
                    ))}
                  </TBody>
                </TableWrapper>
              </CardBody>
            </Card>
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
