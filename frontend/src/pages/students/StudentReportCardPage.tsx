import { useEffect, useState } from "react";
import axios from "axios";
import { ArrowLeft, Loader2 } from "lucide-react";
import { getFullUrl } from "../../utils/url";

//////////////////////////////////////////////////////
// Student mobile "Report Card" view — read-only.
// New, additive page. Uses the existing, already-working
// GET /api/student-portal/marks endpoint (exam-wise marks,
// grade, percentage, rank — already resolved by backend).
//////////////////////////////////////////////////////

interface MarksData {
  examId: string;
  examName: string;
  examType: string;
  examDate: string;
  marks: Array<{ subject: string; marksObtained: number; isAbsent: boolean }>;
  summary: {
    totalMarks: number;
    totalMaxMarks: number;
    percentage: number;
    grade: string;
    rank: number;
    division: string;
    status: string;
  } | null;
}

export default function StudentReportCardPage() {
  const [marks, setMarks] = useState<MarksData[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await axios.get(getFullUrl("/api/student-portal/marks"));
        if (!cancelled) setMarks(res.data?.data || []);
      } catch (err: any) {
        if (!cancelled) setError(err?.response?.data?.message || "Could not load report card");
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <div className="min-h-screen bg-gray-50">
      <div className="bg-gradient-to-br from-indigo-600 to-purple-600 text-white px-5 pt-8 pb-6 rounded-b-3xl flex items-center gap-3">
        <a href="/student-portal/home" className="p-2 rounded-full bg-white/20" aria-label="Back">
          <ArrowLeft className="w-5 h-5" />
        </a>
        <h1 className="text-xl font-bold">Report Card</h1>
      </div>

      <div className="px-4 pt-6 pb-8 space-y-4">
        {loading ? (
          <div className="flex justify-center py-16">
            <Loader2 className="w-7 h-7 animate-spin text-gray-400" />
          </div>
        ) : error ? (
          <p className="text-center text-sm text-red-600">{error}</p>
        ) : marks.length === 0 ? (
          <p className="text-center text-sm text-gray-500">No exam results published yet.</p>
        ) : (
          marks.map((m) => (
            <div key={m.examId} className="rounded-2xl bg-white shadow-sm border border-gray-100 p-5">
              <div className="flex items-center justify-between mb-3">
                <div>
                  <p className="text-base font-bold text-gray-800">{m.examName}</p>
                  <p className="text-xs text-gray-500">
                    {m.examType} {m.examDate ? `· ${new Date(m.examDate).toLocaleDateString("en-IN")}` : ""}
                  </p>
                </div>
                {m.summary && (
                  <span className="text-sm font-bold text-indigo-700 bg-indigo-50 px-3 py-1 rounded-full">
                    {m.summary.grade}
                  </span>
                )}
              </div>

              <div className="divide-y divide-gray-100">
                {m.marks.map((row, i) => (
                  <div key={i} className="flex justify-between py-2 text-sm">
                    <span className="text-gray-600">{row.subject}</span>
                    <span className="font-medium text-gray-800">
                      {row.isAbsent ? "Absent" : row.marksObtained}
                    </span>
                  </div>
                ))}
              </div>

              {m.summary && (
                <div className="mt-3 pt-3 border-t border-gray-100 grid grid-cols-2 gap-2 text-sm">
                  <div>
                    <p className="text-gray-500 text-xs">Total</p>
                    <p className="font-semibold text-gray-800">
                      {m.summary.totalMarks} / {m.summary.totalMaxMarks}
                    </p>
                  </div>
                  <div>
                    <p className="text-gray-500 text-xs">Percentage</p>
                    <p className="font-semibold text-gray-800">{m.summary.percentage}%</p>
                  </div>
                  <div>
                    <p className="text-gray-500 text-xs">Rank</p>
                    <p className="font-semibold text-gray-800">{m.summary.rank || "-"}</p>
                  </div>
                  <div>
                    <p className="text-gray-500 text-xs">Division</p>
                    <p className="font-semibold text-gray-800">{m.summary.division || "-"}</p>
                  </div>
                </div>
              )}
            </div>
          ))
        )}
      </div>
    </div>
  );
}
