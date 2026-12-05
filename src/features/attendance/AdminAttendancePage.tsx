import { useMemo, useState } from 'react';
import { Pencil } from 'lucide-react';
import { useClasses, useSections, useSessions } from '../setup/useSetupQueries';
import { useAttendanceSheet, useCorrectAttendance, useSectionRoster } from './useAttendanceQueries';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { Avatar, Card, CardBody, PageHeader } from '../../components/ui/Card';
import { TD, TH, THead, TR, TBody, TableWrapper } from '../../components/ui/DataTable';
import { Select, Textarea } from '../../components/ui/FormControls';
import { Modal } from '../../components/ui/Modal';
import { SkeletonRows } from '../../components/ui/Skeleton';
import { EmptyState, ErrorState } from '../../components/ui/States';
import type { AttendanceStatus } from '@shared/types';

const STATUS_LABELS: Record<AttendanceStatus, string> = {
  P: 'Present',
  A: 'Absent',
  L: 'Late',
  LV: 'Leave',
};

const STATUS_BADGE: Record<AttendanceStatus, 'success' | 'danger' | 'warning' | 'info'> = {
  P: 'success',
  A: 'danger',
  L: 'warning',
  LV: 'info',
};

const STATUS_ACTIVE: Record<AttendanceStatus, string> = {
  P: 'border-status-success bg-status-success text-white',
  A: 'border-status-danger bg-status-danger text-white',
  L: 'border-status-warning bg-status-warning text-white',
  LV: 'border-status-info bg-status-info text-white',
};

function todayISO() {
  return new Date().toISOString().slice(0, 10);
}

export function AdminAttendancePage() {
  const sessionsQuery = useSessions();
  const classesQuery = useClasses();

  const sessions = sessionsQuery.data ?? [];

  const currentSession = sessions.find((s) => s.isCurrent) ?? sessions[0];
  const [selectedSessionId, setSelectedSessionId] = useState<string>('');
  const [selectedSectionId, setSelectedSectionId] = useState<string>('');
  const [selectedDate, setSelectedDate] = useState<string>(todayISO());

  const effectiveSessionId = selectedSessionId || currentSession?.id || '';
  const sectionsQuery = useSections(effectiveSessionId);
  const sections = sectionsQuery.data ?? [];

  const rosterQuery = useSectionRoster(selectedSectionId, effectiveSessionId);
  const sheetQuery = useAttendanceSheet(selectedSectionId, selectedDate);
  const correctMut = useCorrectAttendance();

  const roster = useMemo(() => rosterQuery.data ?? [], [rosterQuery.data]);
  const sheet = sheetQuery.data;

  const [correctOpen, setCorrectOpen] = useState(false);
  const [changes, setChanges] = useState<Record<string, AttendanceStatus>>({});
  const [reason, setReason] = useState('');

  function openCorrect() {
    setChanges({});
    setReason('');
    setCorrectOpen(true);
  }

  async function handleCorrect() {
    if (!selectedSectionId || !selectedDate || !reason.trim()) return;
    await correctMut.mutateAsync({
      sectionId: selectedSectionId,
      date: selectedDate,
      changes,
      reason,
    });
    setCorrectOpen(false);
  }

  const classMap = useMemo(
    () => new Map((classesQuery.data ?? []).map((c) => [c.id, c])),
    [classesQuery.data],
  );

  if (sessionsQuery.isLoading || classesQuery.isLoading) {
    return <SkeletonRows rows={6} />;
  }

  if (sessionsQuery.isError || classesQuery.isError) {
    const err = sessionsQuery.error ?? classesQuery.error;
    return (
      <ErrorState
        message="Could not load sessions or classes."
        code={err instanceof Error ? err.message : undefined}
        onRetry={() => {
          void sessionsQuery.refetch();
          void classesQuery.refetch();
        }}
      />
    );
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Attendance"
        description="View submitted class attendance sheets and apply audited corrections."
      />

      {/* Filter bar */}
      <Card variant="flat">
        <CardBody className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <Select
            label="Session"
            value={selectedSessionId || effectiveSessionId}
            onChange={(e) => {
              setSelectedSessionId(e.target.value);
              setSelectedSectionId('');
            }}
          >
            {sessions.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name} {s.isCurrent ? '(current)' : ''}
              </option>
            ))}
          </Select>

          <Select
            label="Section"
            value={selectedSectionId}
            onChange={(e) => setSelectedSectionId(e.target.value)}
          >
            <option value="">— Select section —</option>
            {sections.map((sec) => {
              const cls = classMap.get(sec.classId);
              return (
                <option key={sec.id} value={sec.id}>
                  {cls ? `${cls.name} - ${sec.name}` : sec.displayName}
                </option>
              );
            })}
          </Select>

          <div>
            <label
              htmlFor="admin-att-date"
              className="mb-1.5 block text-small font-semibold text-ink"
            >
              Date
            </label>
            <input
              id="admin-att-date"
              type="date"
              value={selectedDate}
              onChange={(e) => setSelectedDate(e.target.value)}
              className="h-10 w-full rounded-md border border-border-strong bg-white px-3 text-body text-ink shadow-xs focus:border-primary-500 focus:outline-none focus:ring-4 focus:ring-primary-100"
            />
          </div>
        </CardBody>
      </Card>

      {!selectedSectionId && (
        <EmptyState
          title="Select a section and date"
          description="Choose a section and date above to view or correct the attendance sheet."
        />
      )}

      {selectedSectionId && (sheetQuery.isLoading || rosterQuery.isLoading) && (
        <SkeletonRows rows={8} />
      )}

      {selectedSectionId && (sheetQuery.isError || rosterQuery.isError) && (
        <ErrorState
          message="Could not load attendance sheet."
          code={
            (sheetQuery.error ?? rosterQuery.error) instanceof Error
              ? (sheetQuery.error ?? rosterQuery.error)!.message
              : undefined
          }
          onRetry={() => {
            void sheetQuery.refetch();
            void rosterQuery.refetch();
          }}
        />
      )}

      {selectedSectionId && !sheetQuery.isLoading && !sheet && (
        <EmptyState
          title="No attendance submitted"
          description={`No attendance sheet has been submitted for this section on ${selectedDate}.`}
        />
      )}

      {selectedSectionId && sheet && (
        <div className="space-y-4">
          <Card variant="flat">
            <CardBody className="flex flex-wrap items-center justify-between gap-3 py-3">
              <div className="flex flex-wrap items-center gap-2">
                {(['P', 'A', 'L', 'LV'] as AttendanceStatus[]).map((s) => (
                  <Badge key={s} variant={STATUS_BADGE[s]}>
                    <span className="font-bold">{s}</span>
                    <span className="tabular-nums">{sheet.counts[s]}</span>
                    <span className="hidden sm:inline">{STATUS_LABELS[s]}</span>
                  </Badge>
                ))}
                <span className="text-small tabular-nums text-ink-muted">
                  / {roster.length} students
                </span>
                {sheet.corrected && <Badge variant="warning">Corrected</Badge>}
              </div>

              <Button size="sm" variant="secondary" onClick={openCorrect}>
                <Pencil size={15} aria-hidden="true" />
                Correct attendance
              </Button>
            </CardBody>
          </Card>

          {sheet.corrected && sheet.correctionReason && (
            <div className="rounded-lg border border-status-warning-line bg-status-warning-soft px-4 py-2.5 text-small text-status-warning">
              <strong>Correction note:</strong> {sheet.correctionReason}
            </div>
          )}

          <TableWrapper>
            <THead>
              <tr>
                <TH className="w-16">#</TH>
                <TH>Student</TH>
                <TH>Status</TH>
              </tr>
            </THead>
            <TBody>
              {roster.map((enrollment, idx) => {
                const status: AttendanceStatus =
                  (sheet.records[enrollment.studentId] as AttendanceStatus) ?? 'P';
                return (
                  <TR key={enrollment.studentId}>
                    <TD numeric className="text-small text-ink-muted">
                      {enrollment.rollNo ?? idx + 1}
                    </TD>
                    <TD>
                      <div className="flex items-center gap-3">
                        <Avatar name={enrollment.studentName} size={32} />
                        <span className="font-semibold text-ink">{enrollment.studentName}</span>
                      </div>
                    </TD>
                    <TD>
                      <Badge variant={STATUS_BADGE[status]} dot>
                        {status} — {STATUS_LABELS[status]}
                      </Badge>
                    </TD>
                  </TR>
                );
              })}
            </TBody>
          </TableWrapper>
        </div>
      )}

      <Modal
        open={correctOpen}
        title="Correct attendance"
        size="lg"
        onClose={() => setCorrectOpen(false)}
        footer={
          <>
            <Button variant="secondary" onClick={() => setCorrectOpen(false)}>
              Cancel
            </Button>
            <Button
              disabled={
                Object.keys(changes).length === 0 ||
                reason.trim().length < 5 ||
                correctMut.isPending
              }
              loading={correctMut.isPending}
              onClick={handleCorrect}
            >
              Save {Object.keys(changes).length} correction(s)
            </Button>
          </>
        }
      >
        <div className="space-y-4">
          <p className="text-small text-ink-muted">
            Adjust individual student statuses below. Only changed students will be updated.
          </p>

          <div className="scroll-thin max-h-96 space-y-2 overflow-y-auto rounded-lg border border-border bg-surface-sunken/40 p-2.5">
            {roster.map((enrollment, idx) => {
              const original: AttendanceStatus =
                (sheet?.records[enrollment.studentId] as AttendanceStatus) ?? 'P';
              const current: AttendanceStatus = changes[enrollment.studentId] ?? original;
              const isChanged =
                changes[enrollment.studentId] !== undefined &&
                changes[enrollment.studentId] !== original;

              return (
                <div
                  key={enrollment.studentId}
                  className={`flex flex-wrap items-center justify-between gap-2 rounded-md border px-3 py-2 ${
                    isChanged
                      ? 'border-status-warning-line bg-status-warning-soft/50'
                      : 'border-border bg-white'
                  }`}
                >
                  <div className="flex items-center gap-2.5">
                    <span className="w-6 text-center text-caption tabular-nums text-ink-muted">
                      {enrollment.rollNo ?? idx + 1}
                    </span>
                    <span className="text-body font-semibold text-ink">
                      {enrollment.studentName}
                    </span>
                  </div>
                  <div className="flex gap-1">
                    {(['P', 'A', 'L', 'LV'] as AttendanceStatus[]).map((s) => (
                      <button
                        key={s}
                        type="button"
                        aria-pressed={current === s}
                        onClick={() => {
                          if (s === original) {
                            const next = { ...changes };
                            delete next[enrollment.studentId];
                            setChanges(next);
                          } else {
                            setChanges((prev) => ({ ...prev, [enrollment.studentId]: s }));
                          }
                        }}
                        className={`h-9 min-w-[2.5rem] rounded-md border px-2 text-caption font-bold transition-colors ${
                          current === s
                            ? STATUS_ACTIVE[s]
                            : 'border-border-strong bg-white text-ink-muted hover:bg-surface-sunken'
                        }`}
                      >
                        {s}
                      </button>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>

          <Textarea
            label="Reason for correction"
            required
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            placeholder="e.g. Teacher reported wrong status for Ayesha Khan"
          />
        </div>
      </Modal>
    </div>
  );
}
