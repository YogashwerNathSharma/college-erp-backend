import { useEffect, useState } from "react";
import axios from "axios";
import { useNavigate } from "react-router-dom";
import { API_BASE_URL } from "../../config/api";

/**
 * Academic Performance Analytics — body of the optional "p_academics" panel (lazy-loaded).
 * Same classes as the other dashboard panels. EVERY clickable row opens the same existing
 * page (EXAM_PAGE) so users are never sent to different screens for the same thing.
 */
const API = `${API_BASE_URL}/api`;
export const EXAM_PAGE = "/exam-reports";
const show = (v: number | null | undefined, s = "") => (v === null || v === undefined ? "—" : `${v}${s}`);

const Section = ({ title }: { title: string }) => (
  <p className="pt-2 pb-1 px-1 text-[13px] font-bold uppercase tracking-wide text-gray-500 dark:text-gray-400">{title}</p>
);

export default function AcademicsPanel({ academicYearId }: { academicYearId?: string }) {
  const navigate = useNavigate();
  const [d, setD] = useState<any>(null);
  const [err, setErr] = useState(false);
  const [showRules, setShowRules] = useState(false);

  useEffect(() => {
    let dead = false;
    setD(null); setErr(false);
    const go = async () => {
      try {
        const r = await axios.get(`${API}/dashboard/academics`, { params: academicYearId ? { academicYearId } : {}, timeout: 30000 });
        if (!dead) { setD(r.data?.data || null); setErr(false); }
      } catch { if (!dead) setErr(true); }
    };
    // Stagger initial fetch so TodayDashboard & Health don't fight 40+ queries at once.
    const first = setTimeout(go, 1600);
    const t = setInterval(() => { if (document.visibilityState === "visible") go(); }, 120000);
    return () => { dead = true; clearTimeout(first); clearInterval(t); };
  }, [academicYearId]);

  const kv = (label: string, value: React.ReactNode, cls = "", to: string = EXAM_PAGE) => (
    <button type="button" onClick={() => navigate(to)} title="Click to open"
      className="w-full flex items-center justify-between gap-2 py-1.5 px-1 rounded text-[15px] text-left cursor-pointer hover:bg-indigo-50 dark:hover:bg-slate-700">
      <span className="text-gray-600 dark:text-gray-300 truncate">{label}</span>
      <span className={`font-bold text-gray-900 dark:text-white whitespace-nowrap underline decoration-dotted underline-offset-2 ${cls}`}>{value}</span>
    </button>
  );

  if (!d) return <div className="p-3 flex-1 min-h-0 text-[15px] text-gray-500 dark:text-gray-400">{err ? "Could not load — it will retry" : "Loading…"}</div>;
  const ex = d.exams;
  const bad = (p: number | null) => (p !== null && p < 50 ? "text-red-600 dark:text-red-400" : "");

  return (
    <div className="p-3 flex-1 min-h-0 overflow-auto divide-y divide-gray-100 dark:divide-slate-700">
      <div>
        <Section title="Exam completion & results" />
        {kv("Results published", `${ex.published} / ${ex.total}${ex.completionPercent !== null ? ` (${ex.completionPercent}%)` : ""}`)}
        {ex.endedNotPublished > 0 && kv("Ended, not published", ex.endedNotPublished, "text-amber-600 dark:text-amber-400")}
        {ex.pending.map((e: any) => <div key={e.id}>{kv(`${e.name}${e.className ? ` (${e.className})` : ""}`, e.ended ? "Not published" : "Upcoming", e.ended ? "text-amber-600 dark:text-amber-400" : "", `/exams/${e.id}/results`)}</div>)}
      </div>
      <div>
        <Section title="Class-wise (avg / pass)" />
        {d.classes.length === 0 ? <p className="py-1.5 px-1 text-[14px] text-gray-500 dark:text-gray-400">No published results for this year yet</p>
          : d.classes.map((c: any) => <div key={c.classId}>{kv(c.name, `${show(c.avgPercentage, "%")} / ${show(c.passPercent, "%")}`, bad(c.passPercent))}</div>)}
      </div>
      <div>
        <Section title="Subject-wise (avg / pass) — weakest first" />
        {d.subjects.length === 0 ? <p className="py-1.5 px-1 text-[14px] text-gray-500 dark:text-gray-400">No subject marks yet</p>
          : d.subjects.slice(0, 10).map((s: any) => <div key={s.subjectId}>{kv(s.name, `${show(s.avgPercentage, "%")} / ${show(s.passPercent, "%")}`, bad(s.passPercent))}</div>)}
      </div>
      <div>
        <Section title={`Needs attention (${d.attention.total})`} />
        {d.attention.students.length === 0 ? <p className="py-1.5 px-1 text-[14px] text-green-700 dark:text-green-400">No students need attention</p>
          : d.attention.students.map((s: any) => <div key={s.studentId}>{kv(`${s.name}${s.className ? ` • ${s.className}` : ""}`, `${s.avgPercentage}%${s.failedExams ? ` • ${s.failedExams} fail` : ""}`, "text-red-600 dark:text-red-400")}</div>)}
        {d.attention.total > d.attention.students.length && <p className="px-1 text-[13px] text-gray-500 dark:text-gray-400">Showing lowest {d.attention.students.length} — open the report for the full list</p>}
      </div>
      <div className="pt-2">
        <button type="button" onClick={() => setShowRules((v) => !v)} className="text-[13px] font-semibold text-blue-600 dark:text-blue-400 hover:underline">{showRules ? "Hide" : "How are these calculated?"}</button>
        {showRules && <ul className="mt-1 space-y-1 text-[13px] text-gray-500 dark:text-gray-400 list-disc pl-4">{Object.values(d.rules || {}).map((t: any, i) => <li key={i}>{t}</li>)}</ul>}
        {d.warnings?.length > 0 && <p className="mt-1 text-[13px] text-amber-600 dark:text-amber-400">Some data could not be loaded: {d.warnings.join(", ")}</p>}
      </div>
    </div>
  );
}
