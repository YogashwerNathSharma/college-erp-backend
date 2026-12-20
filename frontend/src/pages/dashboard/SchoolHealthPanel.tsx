import { useEffect, useState } from "react";
import axios from "axios";
import { useNavigate } from "react-router-dom";
import { API_BASE_URL } from "../../config/api";

/**
 * School Health Overview — body of the optional "p_health" dashboard panel.
 * Lazy-loaded by TodayDashboard, so it costs nothing unless the widget is selected.
 * Uses the same Tailwind classes / dark: variants as the existing panels (no new styles).
 * Data: GET /api/dashboard/health (tenant + academic-year scoped on the server).
 */
const API = `${API_BASE_URL}/api`;
const inr = (n: number) => `₹${Math.round(n || 0).toLocaleString("en-IN")}`;
const compact = (n: number) => (n >= 1e7 ? `₹${(n / 1e7).toFixed(2)} Cr` : n >= 1e5 ? `₹${(n / 1e5).toFixed(1)} L` : inr(n));
const show = (v: number | null | undefined, suffix = "") => (v === null || v === undefined ? "—" : `${v}${suffix}`);

const Section = ({ title }: { title: string }) => (
  <p className="pt-2 pb-1 px-1 text-[13px] font-bold uppercase tracking-wide text-gray-500 dark:text-gray-400">{title}</p>
);

export default function SchoolHealthPanel({ academicYearId }: { academicYearId?: string }) {
  const navigate = useNavigate();
  const [d, setD] = useState<any>(null);
  const [err, setErr] = useState(false);
  const [showRules, setShowRules] = useState(false);

  useEffect(() => {
    let dead = false;
    setD(null); // never show another year's numbers while the new year loads
    setErr(false);
    const go = async () => {
      try {
        const r = await axios.get(`${API}/dashboard/health`, { params: academicYearId ? { academicYearId } : {}, timeout: 30000 });
        if (!dead) { setD(r.data?.data || null); setErr(false); }
      } catch { if (!dead) setErr(true); }
    };
    // Stagger initial fetch so TodayDashboard gets the DB pool first (prevents 40+ query stampede).
    const first = setTimeout(go, 800);
    const t = setInterval(() => { if (document.visibilityState === "visible") go(); }, 120000);
    return () => { dead = true; clearTimeout(first); clearInterval(t); };
  }, [academicYearId]);

  const kv = (label: string, value: React.ReactNode, cls = "", to?: string) => (
    <button type="button" onClick={() => to && navigate(to)} disabled={!to} title={to ? "Click to open" : undefined}
      className={`w-full flex items-center justify-between gap-2 py-1.5 px-1 rounded text-[15px] text-left ${to ? "cursor-pointer hover:bg-indigo-50 dark:hover:bg-slate-700" : "cursor-default"}`}>
      <span className="text-gray-600 dark:text-gray-300 truncate">{label}</span>
      <span className={`font-bold text-gray-900 dark:text-white whitespace-nowrap ${cls} ${to ? "underline decoration-dotted underline-offset-2" : ""}`}>{value}</span>
    </button>
  );

  if (!d) {
    return <div className="p-3 flex-1 min-h-0 text-[15px] text-gray-500 dark:text-gray-400">{err ? "Could not load — it will retry" : "Loading…"}</div>;
  }
  const f = d.financial, a = d.academic, s = d.staff, o = d.operations;
  const maxMonth = Math.max(1, ...f.months.map((m: any) => m.amount));
  const ch = f.changePercent;

  return (
    <div className="p-3 flex-1 min-h-0 overflow-auto divide-y divide-gray-100 dark:divide-slate-700">
      <div>
        <Section title="Financial health" />
        {kv("Total fee demand", compact(f.demand), "", "/fees/reports")}
        {kv("Collected", compact(f.collected), "text-green-700 dark:text-green-400", "/fees/reports")}
        {kv("Outstanding", compact(f.outstanding), "text-red-600 dark:text-red-400", "/fees/due")}
        {f.demand > 0 && (
          <div className="mt-1 h-2.5 rounded-full bg-gray-200 dark:bg-slate-700 overflow-hidden">
            <div className="h-full rounded-full bg-green-500" style={{ width: `${Math.min(100, f.collectionPercent || 0)}%` }} />
          </div>
        )}
        {kv("Collection rate", show(f.collectionPercent, "%"))}
        {kv("This month vs same days last month", ch === null ? "—" : `${ch > 0 ? "▲" : ch < 0 ? "▼" : ""} ${Math.abs(ch)}%`, ch === null ? "" : ch >= 0 ? "text-green-700 dark:text-green-400" : "text-red-600 dark:text-red-400", "/fees/reports")}
        <div className="flex items-end gap-1.5 h-16 mt-2" title="Collection per month (last 6)">
          {f.months.map((m: any, i: number) => (
            <button key={i} type="button" onClick={() => navigate("/fees/reports")} className="flex-1 flex flex-col items-center justify-end h-full min-w-0" title={`${m.label}: ${inr(m.amount)}${m.partial ? " (so far)" : ""}`}>
              <div className={`w-full rounded-t ${m.partial ? "bg-indigo-300 dark:bg-indigo-500/50" : "bg-indigo-500"}`} style={{ height: `${Math.max(2, (m.amount / maxMonth) * 100)}%` }} />
              <span className="text-[11px] text-gray-500 dark:text-gray-400">{m.label}</span>
            </button>
          ))}
        </div>
      </div>

      <div>
        <Section title="Academic health" />
        {kv("Student attendance (7 days)", show(a.attendance.weekPercent, "%"), "", "/attendance-dashboard")}
        <div className="flex items-end gap-1.5 h-12" title="Daily attendance %">
          {a.attendance.days.map((x: any) => (
            <button key={x.date} type="button" onClick={() => navigate("/attendance-dashboard")} className="flex-1 flex flex-col items-center justify-end h-full min-w-0" title={`${x.label}: ${x.percent === null ? "not marked" : x.percent + "%"}`}>
              <div className="w-full rounded-t bg-emerald-500" style={{ height: `${x.percent === null ? 2 : Math.max(2, x.percent)}%`, opacity: x.percent === null ? 0.25 : 1 }} />
              <span className="text-[11px] text-gray-500 dark:text-gray-400">{x.label}</span>
            </button>
          ))}
        </div>
        {kv("Exams published", `${a.exams.published} / ${a.exams.total}${a.exams.completionPercent !== null ? ` (${a.exams.completionPercent}%)` : ""}`, "", "/exam-reports")}
        {a.exams.endedNotPublished > 0 && kv("Ended, results not published", a.exams.endedNotPublished, "text-amber-600 dark:text-amber-400", "/exam-reports")}
        {a.classes.length === 0 ? (
          <p className="py-1.5 px-1 text-[14px] text-gray-500 dark:text-gray-400">No results recorded for this year yet</p>
        ) : a.classes.map((c: any) => (
          <div key={c.classId}>{kv(`${c.name} — avg / pass`, `${show(c.avgPercentage, "%")} / ${show(c.passPercent, "%")}`, "", "/exam-reports")}</div>
        ))}
      </div>

      <div>
        <Section title="Staff health (today)" />
        {kv("Active staff", s.total, "", "/hr/staff")}
        {kv("Present", `${s.present}${s.presentPercent !== null ? ` (${s.presentPercent}%)` : ""}`, "text-green-700 dark:text-green-400", "/hr/attendance")}
        {kv("Absent", s.absent, s.absent ? "text-red-600 dark:text-red-400" : "", "/hr/attendance")}
        {kv("Attendance not marked", s.notMarked, s.notMarked ? "text-amber-600 dark:text-amber-400" : "", "/hr/attendance")}
        {kv("On approved leave today", s.approvedLeaveToday, "", "/hr/leave")}
        {kv("Pending leave requests", s.pendingLeaves, s.pendingLeaves ? "text-amber-600 dark:text-amber-400" : "", "/hr/leave")}
      </div>

      <div>
        <Section title="Operational health" />
        {kv("Pending approvals", o.pendingApprovals, o.pendingApprovals ? "text-amber-600 dark:text-amber-400" : "", "/approvals")}
        {Object.entries(o.approvalByType || {}).map(([k, v]) => <div key={k}>{kv(`  ${k.replace(/_/g, " ").toLowerCase()}`, v as number, "", "/approvals")}</div>)}
        {kv("Sections without attendance today", o.unmarkedSections, o.unmarkedSections ? "text-amber-600 dark:text-amber-400" : "", "/attendance")}
        {o.alerts.length === 0 ? (
          <p className="py-1.5 px-1 text-[14px] text-green-700 dark:text-green-400">No operational alerts</p>
        ) : o.alerts.map((al: any) => (
          <div key={al.key}>{kv(al.title, "Open", al.tone === "danger" ? "text-red-600 dark:text-red-400" : al.tone === "warning" ? "text-amber-600 dark:text-amber-400" : "text-blue-600 dark:text-blue-400", al.link)}</div>
        ))}
      </div>

      <div className="pt-2">
        <button type="button" onClick={() => setShowRules((v) => !v)} className="text-[13px] font-semibold text-blue-600 dark:text-blue-400 hover:underline">
          {showRules ? "Hide" : "How are these calculated?"}
        </button>
        {showRules && (
          <ul className="mt-1 space-y-1 text-[13px] text-gray-500 dark:text-gray-400 list-disc pl-4">
            {Object.values(d.rules || {}).map((t: any, i) => <li key={i}>{t}</li>)}
          </ul>
        )}
        {d.warnings?.length > 0 && <p className="mt-1 text-[13px] text-amber-600 dark:text-amber-400">Some data could not be loaded: {d.warnings.join(", ")}</p>}
      </div>
    </div>
  );
}
