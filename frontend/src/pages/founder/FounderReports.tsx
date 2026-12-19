import { useCallback, useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import axios from "axios";
import { BarChart3, IndianRupee, GraduationCap, Users, ClipboardCheck, ChevronRight, ArrowRight } from "lucide-react";
import { getFullUrl } from "../../utils/url";
import { useAcademicYear } from "../../context/AcademicYearContext";

/**
 * Founder Reports — a plain-language summary built from the school's real data
 * (reuses GET /api/dashboard/health, already used by the admin dashboard's School Health panel).
 * Each card explains itself and links to the detailed page for that topic. The full operational
 * Reports Center (every raw report: ID cards, TC, admit cards...) stays one click away at the bottom
 * for when the Founder needs an exact document, not a summary.
 */
const auth = () => ({ Authorization: `Bearer ${localStorage.getItem("token")}` });
const cr = (x: any) => (typeof x !== "number" ? "—" : Math.abs(x) >= 1e7 ? `₹${(x / 1e7).toFixed(2)} Cr` : Math.abs(x) >= 1e5 ? `₹${(x / 1e5).toFixed(1)} L` : `₹${Math.round(x).toLocaleString("en-IN")}`);
const pctStr = (v: number | null | undefined) => (v === null || v === undefined ? "—" : `${v}%`);
const card = "rounded-xl border border-gray-200 bg-white p-4 shadow-sm";

function Section({ icon: Icon, tone, title, to, navigate, children }: { icon: any; tone: string; title: string; to: string; navigate: (p: string) => void; children: React.ReactNode }) {
  return (
    <div className={card}>
      <div className="flex items-center justify-between gap-2 mb-3">
        <p className="flex items-center gap-2 text-sm font-bold text-gray-900"><Icon size={16} className={tone} /> {title}</p>
        <button type="button" onClick={() => navigate(to)} className="flex items-center gap-0.5 text-xs font-semibold text-indigo-700 hover:underline whitespace-nowrap">Full details <ChevronRight size={13} /></button>
      </div>
      {children}
    </div>
  );
}
function Row({ label, value, sub, bad }: { label: string; value: any; sub?: string; bad?: boolean }) {
  return (
    <div className="flex items-center justify-between py-1.5 border-b border-gray-50 last:border-0 gap-2">
      <span className="text-sm text-gray-600">{label}</span>
      <span className="text-right">
        <span className={`block text-sm font-bold ${bad ? "text-red-600" : "text-gray-900"}`}>{value}</span>
        {sub && <span className="block text-[11px] text-gray-400">{sub}</span>}
      </span>
    </div>
  );
}

export default function FounderReports() {
  const navigate = useNavigate();
  const { selectedAcademicYearId } = useAcademicYear() as any;
  const [data, setData] = useState<any>(null);
  const [err, setErr] = useState("");
  const [showRules, setShowRules] = useState(false);

  const load = useCallback(async () => {
    setData(null); setErr("");
    try {
      const params = selectedAcademicYearId ? { academicYearId: selectedAcademicYearId } : {};
      const r = await axios.get(getFullUrl("/api/dashboard/health"), { headers: auth(), params, timeout: 30000 });
      setData(r.data?.data || null);
    } catch (e: any) { setErr(e?.response?.data?.message || "Could not load reports"); }
  }, [selectedAcademicYearId]);
  useEffect(() => { load(); }, [load]);

  if (!data && !err) return <p className="text-sm text-gray-500">Loading…</p>;
  if (err) return <p className="text-sm text-red-600">{err} <button className="underline" onClick={load}>Try again</button></p>;

  const f = data.financial, a = data.academic, s = data.staff, o = data.operations;

  return (
    <div className="space-y-4 max-w-4xl">
      <div>
        <h1 className="text-lg font-bold text-gray-900 flex items-center gap-2"><BarChart3 size={18} /> Reports — plain-language summary</h1>
        <p className="text-sm text-gray-500">What's happening in the school right now, in one place. Every number here is explained below; click "Full details" to go deeper into any topic.</p>
      </div>

      <Section icon={IndianRupee} tone="text-green-600" title="Money" to="/founder/finance" navigate={navigate}>
        <Row label="Total fee billed" value={cr(f.demand)} />
        <Row label="Collected so far" value={cr(f.collected)} sub={`${pctStr(f.collectionPercent)} of billed`} />
        <Row label="Still owed by parents" value={cr(f.outstanding)} bad={f.outstanding > 0} />
        <Row label="This month vs same days last month" value={f.changePercent === null ? "—" : `${f.changePercent >= 0 ? "▲" : "▼"} ${Math.abs(f.changePercent)}%`} bad={f.changePercent !== null && f.changePercent < 0} />
        <p className="text-xs text-gray-400 mt-2">In plain words: the school has billed {cr(f.demand)} in fees this year, received {cr(f.collected)}, and {cr(f.outstanding)} is still due from parents.</p>
      </Section>

      <Section icon={GraduationCap} tone="text-purple-600" title="Academics" to="/founder/class" navigate={navigate}>
        <Row label="Student attendance (last 7 days)" value={pctStr(a.attendance.weekPercent)} bad={a.attendance.weekPercent !== null && a.attendance.weekPercent < 75} />
        <Row label="Exam results published" value={`${a.exams.published} of ${a.exams.total}`} sub={pctStr(a.exams.completionPercent)} />
        <Row label="Exams ended but not published" value={a.exams.endedNotPublished} bad={a.exams.endedNotPublished > 0} />
        {a.classes.length > 0 && (
          <div className="mt-2">
            <p className="text-xs font-semibold text-gray-500 mb-1">Class averages (weakest first)</p>
            {[...a.classes].sort((x: any, y: any) => (x.avgPercentage ?? 101) - (y.avgPercentage ?? 101)).slice(0, 3).map((c: any) => (
              <Row key={c.classId} label={c.name} value={pctStr(c.avgPercentage)} sub={`Pass ${pctStr(c.passPercent)}`} bad={c.avgPercentage !== null && c.avgPercentage < 40} />
            ))}
          </div>
        )}
        <p className="text-xs text-gray-400 mt-2">In plain words: {pctStr(a.attendance.weekPercent)} of students came to school on average this week. {a.exams.published} of {a.exams.total} exams have their results out.</p>
      </Section>

      <Section icon={Users} tone="text-sky-600" title="Staff" to="/hr/staff" navigate={navigate}>
        <Row label="Active staff" value={s.total} />
        <Row label="Present today" value={s.present} sub={pctStr(s.presentPercent)} bad={s.presentPercent !== null && s.presentPercent < 80} />
        <Row label="Not marked today" value={s.notMarked} bad={s.notMarked > 0} />
        <Row label="On approved leave" value={s.approvedLeaveToday} />
        <Row label="Pending leave requests" value={s.pendingLeaves} bad={s.pendingLeaves > 0} />
        <p className="text-xs text-gray-400 mt-2">In plain words: out of {s.total} staff, {s.present} are present today ({pctStr(s.presentPercent)}), and {s.pendingLeaves} leave request{s.pendingLeaves === 1 ? "" : "s"} need{s.pendingLeaves === 1 ? "s" : ""} a decision.</p>
      </Section>

      <Section icon={ClipboardCheck} tone="text-amber-600" title="Pending work" to="/approvals" navigate={navigate}>
        <Row label="Approvals waiting" value={o.pendingApprovals} bad={o.pendingApprovals > 0} />
        <Row label="Sections with no attendance marked today" value={o.unmarkedSections} bad={o.unmarkedSections > 0} />
        {o.alerts.length === 0 ? <p className="text-sm text-green-700 mt-1">Nothing else needs attention.</p> : (
          <div className="mt-2 space-y-1">
            {o.alerts.map((al: any) => (
              <button key={al.key} type="button" onClick={() => navigate(al.link)} className={`w-full text-left text-xs rounded-lg px-2 py-1.5 ${al.tone === "danger" ? "bg-red-50 text-red-700" : al.tone === "warning" ? "bg-amber-50 text-amber-700" : "bg-sky-50 text-sky-700"}`}>{al.title}</button>
            ))}
          </div>
        )}
      </Section>

      <div className={card}>
        <button type="button" onClick={() => setShowRules((v) => !v)} className="text-xs font-semibold text-indigo-700 hover:underline">{showRules ? "Hide" : "How is every number calculated?"}</button>
        {showRules && <ul className="mt-2 space-y-1 text-xs text-gray-500 list-disc pl-4">{Object.values(data.rules || {}).map((t: any, i) => <li key={i}>{t}</li>)}</ul>}
      </div>

      <div className={`${card} flex items-center justify-between gap-2`}>
        <div>
          <p className="text-sm font-bold text-gray-900">Need an exact document?</p>
          <p className="text-xs text-gray-500">ID cards, TC, admit cards, detailed registers and every other printable report are here.</p>
        </div>
        <button type="button" onClick={() => navigate("/reports")} className="flex items-center gap-1 px-3 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold whitespace-nowrap">Open Reports Center <ArrowRight size={14} /></button>
      </div>
    </div>
  );
}
