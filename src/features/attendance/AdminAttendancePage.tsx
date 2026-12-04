/**
 * Admin Attendance Page
 * Allows admin to:
 * - Pick a session, section, and date to view the submitted attendance sheet
 * - Open a "Correct" modal to adjust individual student statuses with a reason
 */
import { useMemo, useState } from 'react';
import { useClasses, useSections, useSessions } from '../setup/useSetupQueries';
import { useAttendanceSheet, useCorrectAttendance, useSectionRoster } from './useAttendanceQueries';
import { SkeletonRows } from '../../components/ui/Skeleton';
import { EmptyState, ErrorState } from '../../components/ui/States';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { Input } from '../../components/ui/Input';
import { Modal } from '../../components/ui/Modal';
import type { AttendanceStatus } from '@shared/types';

const STATUS_LABELS: Record<AttendanceStatus, string> = {
  P: 'Present',
  A: 'Absent',
  L: 'Late',
  LV: 'Leave',
};

const STATUS_STYLES: Record<AttendanceStatus, string> = {
  P: 'bg-green-600 text-white',
  A: 'bg-red-600 text-white',
  L: 'bg-yellow-500 text-white',
  LV: 'bg-blue-500 text-white',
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

  // Correct modal state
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
      {/* Header */}
      <div>
        <h1 className="text-xl font-semibold text-ink">Attendance</h1>
        <p className="mt-1 text-sm text-ink-muted">View and correct class attendance sheets.</p>
      </div>

      {/* Filters */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <div>
          <label className="mb-1 block text-xs font-medium text-ink-muted">Session</label>
          <select
            value={selectedSessionId || effectiveSessionId}
            onChange={(e) => {
              setSelectedSessionId(e.target.value);
              setSelectedSectionId('');
            }}
            className="w-full rounded border border-border bg-surface px-3 py-2 text-sm text-ink focus:outline-none focus:ring-2 focus:ring-primary"
          >
            {sessions.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name} {s.isCurrent ? '(current)' : ''}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="mb-1 block text-xs font-medium text-ink-muted">Section</label>
          <select
            value={selectedSectionId}
            onChange={(e) => setSelectedSectionId(e.target.value)}
            className="w-full rounded border border-border bg-surface px-3 py-2 text-sm text-ink focus:outline-none focus:ring-2 focus:ring-primary"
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
          </select>
        </div>

        <div>
          <label className="mb-1 block text-xs font-medium text-ink-muted">Date</label>
          <input
            type="date"
            value={selectedDate}
            onChange={(e) => setSelectedDate(e.target.value)}
            className="w-full rounded border border-border bg-surface px-3 py-2 text-sm text-ink focus:outline-none focus:ring-2 focus:ring-primary"
          />
        </div>
      </div>

      {/* No section selected */}
      {!selectedSectionId && (
        <EmptyState
          title="Select a section and date"
          description="Choose a section and date above to view or correct the attendance sheet."
        />
      )}

      {/* Loading */}
      {selectedSectionId && (sheetQuery.isLoading || rosterQuery.isLoading) && (
        <SkeletonRows rows={8} />
      )}

      {/* Error */}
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

      {/* Sheet not yet submitted */}
      {selectedSectionId && !sheetQuery.isLoading && !sheet && (
        <EmptyState
          title="No attendance submitted"
          description={`No attendance sheet has been submitted for this section on ${selectedDate}.`}
        />
      )}

      {/* Sheet loaded */}
      {selectedSectionId && sheet && (
        <div className="space-y-4">
          {/* Summary card */}
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-border bg-surface px-4 py-3">
            <div className="flex flex-wrap gap-3">
              {(['P', 'A', 'L', 'LV'] as AttendanceStatus[]).map((s) => (
                <div key={s} className="flex items-center gap-1.5">
                  <span
                    className={`inline-flex h-5 min-w-5 items-center justify-center rounded px-1 text-xs font-bold ${STATUS_STYLES[s]}`}
                  >
                    {s}
                  </span>
                  <span className="text-sm font-medium text-ink">{sheet.counts[s]}</span>
                </div>
              ))}
              <span className="text-sm text-ink-muted">/ {roster.length} students</span>
              {sheet.corrected && <Badge variant="warning">Corrected</Badge>}
            </div>

            <Button size="sm" variant="secondary" onClick={openCorrect}>
              Correct Attendance
            </Button>
          </div>

          {sheet.corrected && sheet.correctionReason && (
            <div className="rounded border border-yellow-200 bg-yellow-50 px-3 py-2 text-xs text-yellow-800">
              <span className="font-semibold">Correction note:</span> {sheet.correctionReason}
            </div>
          )}

          {/* Roster table */}
          <div className="overflow-x-auto rounded-lg border border-border bg-surface">
            <table className="min-w-full divide-y divide-border text-sm">
              <thead className="bg-surface-page text-left text-xs font-medium uppercase text-ink-muted">
                <tr>
                  <th className="px-4 py-3">#</th>
                  <th className="px-4 py-3">Student</th>
                  <th className="px-4 py-3">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {roster.map((enrollment, idx) => {
                  const status: AttendanceStatus =
                    (sheet.records[enrollment.studentId] as AttendanceStatus) ?? 'P';
                  return (
                    <tr key={enrollment.studentId} className="hover:bg-surface-page/50">
                      <td className="px-4 py-3 text-xs text-ink-muted">
                        {enrollment.rollNo ?? idx + 1}
                      </td>
                      <td className="px-4 py-3 font-medium text-ink">{enrollment.studentName}</td>
                      <td className="px-4 py-3">
                        <span
                          className={`inline-flex items-center rounded px-2 py-0.5 text-xs font-bold ${STATUS_STYLES[status]}`}
                        >
                          {status} — {STATUS_LABELS[status]}
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Correct modal */}
      <Modal open={correctOpen} title="Correct Attendance" onClose={() => setCorrectOpen(false)}>
        <div className="space-y-4">
          <p className="text-sm text-ink-muted">
            Adjust individual student statuses below. Only changed students will be updated.
          </p>

          <div className="max-h-96 overflow-y-auto space-y-2 rounded-lg border border-border p-2">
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
                  className={`flex items-center gap-3 rounded-md px-3 py-2 ${isChanged ? 'bg-yellow-50' : ''}`}
                >
                  <span className="w-6 text-center text-xs text-ink-muted">
                    {enrollment.rollNo ?? idx + 1}
                  </span>
                  <span className="flex-1 text-sm font-medium text-ink">
                    {enrollment.studentName}
                  </span>
                  <div className="flex gap-1">
                    {(['P', 'A', 'L', 'LV'] as AttendanceStatus[]).map((s) => (
                      <button
                        key={s}
                        type="button"
                        onClick={() => {
                          if (s === original) {
                            // revert — remove from changes
                            const next = { ...changes };
                            delete next[enrollment.studentId];
                            setChanges(next);
                          } else {
                            setChanges((prev) => ({ ...prev, [enrollment.studentId]: s }));
                          }
                        }}
                        className={`min-w-[2.75rem] rounded px-2 py-1 text-xs font-bold transition-colors ${
                          current === s
                            ? STATUS_STYLES[s]
                            : 'border border-border bg-surface-page text-ink-muted hover:bg-border/40'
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

          <div>
            <label className="mb-1 block text-xs font-medium text-ink-muted">
              Reason for correction <span className="text-status-danger">*</span>
            </label>
            <Input
              label=""
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="e.g. Teacher reported wrong status for Ayesha Khan"
            />
          </div>

          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setCorrectOpen(false)}>
              Cancel
            </Button>
            <Button
              disabled={
                Object.keys(changes).length === 0 ||
                reason.trim().length < 5 ||
                correctMut.isPending
              }
              onClick={handleCorrect}
            >
              {correctMut.isPending ? 'Saving…' : `Save ${Object.keys(changes).length} change(s)`}
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
