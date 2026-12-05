import { useEffect, useState } from 'react';
import type { PublishedResult, SchoolSettings } from '@shared/types';
import { Button } from '../../components/ui/Button';
import { getDownloadUrl } from '../people/peopleApi';

function triggerPrint() {
  document.body.classList.add('printing-fee-doc');
  const cleanup = () => {
    document.body.classList.remove('printing-fee-doc');
    window.removeEventListener('afterprint', cleanup);
  };
  window.addEventListener('afterprint', cleanup);
  window.print();
  setTimeout(cleanup, 1500);
}

function useLogoUrl(logoKey: string | null | undefined) {
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    if (!logoKey) {
      setUrl(null);
      return;
    }
    let active = true;
    getDownloadUrl(logoKey)
      .then((res) => {
        if (active) setUrl(res);
      })
      .catch(() => {
        if (active) setUrl(null);
      });
    return () => {
      active = false;
    };
  }, [logoKey]);
  return url;
}

export function ReportCardPrintModal({
  result,
  school,
  onClose,
}: {
  result: PublishedResult;
  school: SchoolSettings;
  onClose: () => void;
}) {
  const logoUrl = useLogoUrl(school.logoKey);

  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-black/50 p-4">
      <div
        id="report-card-print-area"
        className="w-full max-w-2xl rounded-lg border border-border bg-white p-6 shadow-xl"
      >
        <div className="no-print mb-4 flex items-center justify-between border-b border-border pb-3">
          <h2 className="text-base font-semibold text-ink">Report Card · {result.studentName}</h2>
          <div className="flex gap-2">
            <Button variant="secondary" size="sm" onClick={onClose}>
              Close
            </Button>
            <Button size="sm" onClick={triggerPrint}>
              Print Report Card
            </Button>
          </div>
        </div>

        <div className="rounded border border-slate-300 bg-white p-6 text-slate-900">
          {/* School header */}
          <div className="flex items-center justify-between border-b-2 border-slate-800 pb-4">
            <div className="flex items-center gap-3">
              {logoUrl && (
                <img src={logoUrl} alt={school.name} className="h-14 w-14 object-contain" />
              )}
              <div>
                <h1 className="text-xl font-bold tracking-tight">{school.name}</h1>
                {school.address && <p className="text-xs text-slate-600">{school.address}</p>}
                {school.phone && <p className="text-xs text-slate-600">Tel: {school.phone}</p>}
              </div>
            </div>
            <div className="text-right">
              <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                Academic Report Card
              </p>
              <p className="text-base font-bold">{result.examName}</p>
              <p className="text-xs text-slate-600">Session {result.sessionId}</p>
            </div>
          </div>

          {/* Student info */}
          <div className="mt-4 grid grid-cols-2 gap-3 rounded bg-slate-50 p-3 text-sm sm:grid-cols-4">
            <div>
              <p className="text-[11px] uppercase text-slate-500">Student Name</p>
              <p className="font-semibold">{result.studentName}</p>
            </div>
            <div>
              <p className="text-[11px] uppercase text-slate-500">Admission No.</p>
              <p className="font-mono font-medium">{result.admissionNo}</p>
            </div>
            <div>
              <p className="text-[11px] uppercase text-slate-500">Class / Section</p>
              <p className="font-medium">{result.sectionName}</p>
            </div>
            <div>
              <p className="text-[11px] uppercase text-slate-500">Roll No.</p>
              <p className="font-medium">{result.rollNo ?? '—'}</p>
            </div>
          </div>

          {/* Subject marks table */}
          <table className="mt-5 w-full border-collapse text-sm">
            <thead>
              <tr className="border-y border-slate-300 bg-slate-100 text-left text-xs uppercase">
                <th className="px-3 py-2 font-semibold">Subject</th>
                <th className="px-3 py-2 text-right font-semibold">Max Marks</th>
                <th className="px-3 py-2 text-right font-semibold">Obtained</th>
                <th className="px-3 py-2 text-center font-semibold">Grade</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {result.subjects.map((sub) => (
                <tr key={sub.subjectId}>
                  <td className="px-3 py-2 font-medium">{sub.name}</td>
                  <td className="px-3 py-2 text-right font-mono tabular-nums">{sub.max}</td>
                  <td className="px-3 py-2 text-right font-mono tabular-nums">
                    {sub.absent ? (
                      <span className="font-semibold text-red-700">AB</span>
                    ) : (
                      sub.obtained
                    )}
                  </td>
                  <td className="px-3 py-2 text-center font-semibold">{sub.grade}</td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr className="border-t-2 border-slate-800 bg-slate-50 font-bold">
                <td className="px-3 py-2.5">Grand Total</td>
                <td className="px-3 py-2.5 text-right font-mono tabular-nums">{result.maxTotal}</td>
                <td className="px-3 py-2.5 text-right font-mono tabular-nums">
                  {result.obtainedTotal}
                </td>
                <td className="px-3 py-2.5 text-center">{result.grade}</td>
              </tr>
            </tfoot>
          </table>

          {/* Summary KPI strip */}
          <div className="mt-5 grid grid-cols-3 gap-3 text-center">
            <div className="rounded border border-slate-300 p-3">
              <p className="text-[11px] uppercase text-slate-500">Percentage</p>
              <p className="text-lg font-bold tabular-nums">{result.percentage}%</p>
            </div>
            <div className="rounded border border-slate-300 p-3">
              <p className="text-[11px] uppercase text-slate-500">Overall Grade</p>
              <p className="text-lg font-bold">{result.grade}</p>
            </div>
            <div className="rounded border border-slate-300 p-3">
              <p className="text-[11px] uppercase text-slate-500">Class Position</p>
              <p className="text-lg font-bold">#{result.position}</p>
            </div>
          </div>

          {/* Remarks & signatures */}
          <div className="mt-6 space-y-6 border-t border-slate-200 pt-4 text-xs text-slate-600">
            <div>
              <span className="font-semibold">Class Teacher Remarks:</span>{' '}
              _____________________________________________________________
            </div>
            <div className="flex justify-between pt-4">
              <span>Class Teacher: _____________________</span>
              <span>Principal: _____________________</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
