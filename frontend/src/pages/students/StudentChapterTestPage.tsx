import { useEffect, useState } from "react";
import axios from "axios";
import { ArrowLeft, Loader2 } from "lucide-react";
import { getFullUrl } from "../../utils/url";

//////////////////////////////////////////////////////
// Student mobile "Chapter Test" view — read-only, subject-wise.
// New, additive page. Uses the new, already-working
// GET /api/student-portal/chapter-tests endpoint.
//////////////////////////////////////////////////////

interface TestRow {
  id: string;
  chapterName: string;
  testDate: string;
  marksObtained: number | null;
  maxMarks: number;
  isAbsent: boolean;
  remarks: string | null;
}

interface SubjectGroup {
  subjectId: string;
  subjectName: string;
  tests: TestRow[];
}

export default function StudentChapterTestPage() {
  const [groups, setGroups] = useState<SubjectGroup[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await axios.get(getFullUrl("/api/student-portal/chapter-tests"));
        if (!cancelled) setGroups(res.data?.data || []);
      } catch (err: any) {
        if (!cancelled) setError(err?.response?.data?.message || "Could not load chapter tests");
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
        <h1 className="text-xl font-bold">Chapter Test</h1>
      </div>

      <div className="px-4 pt-6 pb-8 space-y-4">
        {loading ? (
          <div className="flex justify-center py-16">
            <Loader2 className="w-7 h-7 animate-spin text-gray-400" />
          </div>
        ) : error ? (
          <p className="text-center text-sm text-red-600">{error}</p>
        ) : groups.length === 0 ? (
          <p className="text-center text-sm text-gray-500 dark:text-slate-400">No chapter tests recorded yet.</p>
        ) : (
          groups.map((g) => (
            <div key={g.subjectId} className="rounded-2xl bg-white dark:bg-slate-800 shadow-sm border border-gray-100 dark:border-slate-700 overflow-hidden">
              <div className="px-4 py-3 bg-indigo-50 dark:bg-indigo-950/40 border-b border-indigo-100 dark:border-indigo-900/60">
                <h3 className="text-sm font-bold text-indigo-700 dark:text-indigo-300">{g.subjectName}</h3>
              </div>
              <div className="divide-y divide-gray-50 dark:divide-slate-700">
                {g.tests.map((t) => (
                  <div key={t.id} className="px-4 py-3 flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-gray-800 dark:text-white truncate">{t.chapterName}</p>
                      <p className="text-xs text-gray-400 dark:text-slate-500">
                        {new Date(t.testDate).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" })}
                      </p>
                      {t.remarks && (
                        <p className="text-xs text-gray-500 dark:text-slate-400 mt-0.5">{t.remarks}</p>
                      )}
                    </div>
                    {t.isAbsent ? (
                      <span className="shrink-0 text-xs font-semibold px-2.5 py-1 rounded-full bg-red-100 text-red-700">
                        Absent
                      </span>
                    ) : (
                      <span className="shrink-0 text-sm font-bold text-gray-800 dark:text-white">
                        {t.marksObtained ?? "-"} / {t.maxMarks}
                      </span>
                    )}
                  </div>
                ))}
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
}
