import { useEffect, useState } from "react";
import axios from "axios";
import { ArrowLeft, Loader2 } from "lucide-react";
import { getFullUrl } from "../../utils/url";

//////////////////////////////////////////////////////
// Student mobile "Attendance" view — read-only.
// New, additive page. Uses the existing, already-working
// GET /api/student-portal/attendance/summary endpoint.
//////////////////////////////////////////////////////

interface AttendanceSummary {
  totalDays: number;
  presentDays: number;
  absentDays: number;
  percentage: number;
  monthlyBreakdown: Array<{
    month: string;
    present: number;
    absent: number;
    total: number;
    percentage: number;
  }>;
}

function barColor(pct: number) {
  if (pct >= 90) return "bg-emerald-500";
  if (pct >= 75) return "bg-blue-500";
  if (pct >= 60) return "bg-amber-500";
  return "bg-red-500";
}

export default function StudentAttendanceMobilePage() {
  const [summary, setSummary] = useState<AttendanceSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await axios.get(getFullUrl("/api/student-portal/attendance/summary"));
        if (!cancelled) setSummary(res.data?.data || null);
      } catch (err: any) {
        if (!cancelled) setError(err?.response?.data?.message || "Could not load attendance");
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <div className="min-h-screen bg-gray-50 dark:bg-slate-900">
      <div className="bg-gradient-to-br from-indigo-600 to-purple-600 dark:from-indigo-800 dark:to-purple-900 text-white px-5 pt-8 pb-6 rounded-b-3xl flex items-center gap-3">
        <a href="/student-portal/home" className="p-2 rounded-full bg-white/20" aria-label="Back">
          <ArrowLeft className="w-5 h-5" />
        </a>
        <h1 className="text-xl font-bold">Attendance</h1>
      </div>

      <div className="px-4 pt-6 pb-8 space-y-4">
        {loading ? (
          <div className="flex justify-center py-16">
            <Loader2 className="w-7 h-7 animate-spin text-gray-400" />
          </div>
        ) : error ? (
          <p className="text-center text-sm text-red-600">{error}</p>
        ) : !summary ? (
          <p className="text-center text-sm text-gray-500 dark:text-slate-400">No attendance records found.</p>
        ) : (
          <>
            <div className="grid grid-cols-3 gap-3">
              <div className="rounded-2xl bg-white dark:bg-slate-800 shadow-sm border border-gray-100 dark:border-slate-700 p-4 text-center">
                <p className="text-2xl font-bold text-indigo-600 dark:text-indigo-400">{summary.percentage}%</p>
                <p className="text-xs text-gray-500 dark:text-slate-400 mt-1">Overall</p>
              </div>
              <div className="rounded-2xl bg-white dark:bg-slate-800 shadow-sm border border-gray-100 dark:border-slate-700 p-4 text-center">
                <p className="text-2xl font-bold text-emerald-600 dark:text-emerald-400">{summary.presentDays}</p>
                <p className="text-xs text-gray-500 dark:text-slate-400 mt-1">Present</p>
              </div>
              <div className="rounded-2xl bg-white dark:bg-slate-800 shadow-sm border border-gray-100 dark:border-slate-700 p-4 text-center">
                <p className="text-2xl font-bold text-red-500">{summary.absentDays}</p>
                <p className="text-xs text-gray-500 dark:text-slate-400 mt-1">Absent</p>
              </div>
            </div>

            <div className="rounded-2xl bg-white dark:bg-slate-800 shadow-sm border border-gray-100 dark:border-slate-700 p-5">
              <h3 className="text-sm font-semibold text-gray-700 dark:text-slate-200 mb-3">Monthly Breakdown</h3>
              <div className="space-y-3">
                {summary.monthlyBreakdown.map((m) => (
                  <div key={m.month} className="flex items-center gap-3">
                    <span className="text-xs text-gray-600 dark:text-slate-300 w-16 shrink-0">{m.month}</span>
                    <div className="flex-1 h-5 bg-gray-100 dark:bg-slate-700 rounded-full overflow-hidden relative">
                      <div
                        className={`h-full rounded-full ${barColor(m.percentage)} transition-all duration-500`}
                        style={{ width: `${m.percentage}%` }}
                      />
                      <span className="absolute inset-0 flex items-center justify-center text-[10px] font-semibold text-gray-700 dark:text-slate-100">
                        {m.present}/{m.total} ({m.percentage}%)
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
