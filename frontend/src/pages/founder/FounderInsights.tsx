import { useCallback, useEffect, useMemo, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import axios from "axios";
import toast from "react-hot-toast";
import FeeCardView from "../../components/fees/FeeCardView";
import { Trash2 } from "lucide-react";
import { getFullUrl } from "../../utils/url";
import { useAcademicYear } from "../../context/AcademicYearContext";

/**
 * Founder insights — one page, four views: /founder/admissions · /founder/finance · /founder/goals · /founder/feedback
 * Real data only (GET /api/founder/*). Tenant and academic year are enforced by the server.
 */
const TABS = [
  { id: "admissions", label: "Admissions" },
  { id: "finance", label: "Finance" },
  { id: "goals", label: "Goals" },
  { id: "feedback", label: "Parent feedback" },
  { id: "class", label: "Class status" },
];
const auth = () => ({ Authorization: `Bearer ${localStorage.getItem("token")}` });
const cr = (x: any) => (typeof x !== "number" ? "—" : Math.abs(x) >= 1e7 ? `₹${(x / 1e7).toFixed(2)} Cr` : Math.abs(x) >= 1e5 ? `₹${(x / 1e5).toFixed(1)} L` : `₹${Math.round(x).toLocaleString("en-IN")}`);
const card = "rounded-xl border border-gray-200 bg-white p-3 shadow-sm";
const input = "w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900";
const btn = "px-4 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold disabled:opacity-50";

function Stat({ label, value, sub, tone }: { label: string; value: any; sub?: string; tone?: "red" | "green" }) {
  return (
    <div className={card}>
      <p className="text-xs font-semibold text-gray-500">{label}</p>
      <p className={`text-2xl font-bold ${tone === "red" ? "text-red-600" : tone === "green" ? "text-green-700" : "text-gray-900"}`}>{value}</p>
      {sub && <p className="text-xs text-gray-500">{sub}</p>}
    </div>
  );
}
function Bars({ rows, color = "#6366f1", fmt = (n: number) => String(n) }: { rows: { label: string; value: number }[]; color?: string; fmt?: (n: number) => string }) {
  const max = Math.max(1, ...rows.map((r) => r.value));
  return (
    <div className="flex items-end gap-1.5 h-32">
      {rows.map((r, i) => (
        <div key={i} className="flex-1 min-w-0 h-full flex flex-col items-center justify-end" title={`${r.label}: ${fmt(r.value)}`}>
          <span className="text-[10px] text-gray-500">{r.value ? fmt(r.value) : ""}</span>
          <div className="w-full rounded-t" style={{ height: `${Math.max(2, (r.value / max) * 100)}%`, background: color }} />
          <span className="text-[10px] text-gray-500 mt-0.5">{r.label}</span>
        </div>
      ))}
    </div>
  );
}
function Rules({ rules }: { rules: Record<string, string> }) {
  const [open, setOpen] = useState(false);
  return (
    <div>
      <button type="button" onClick={() => setOpen((v) => !v)} className="text-xs font-semibold text-indigo-700 hover:underline">{open ? "Hide" : "How are these calculated?"}</button>
      {open && <ul className="mt-1 space-y-1 text-xs text-gray-500 list-disc pl-4">{Object.values(rules).map((t, i) => <li key={i}>{t}</li>)}</ul>}
    </div>
  );
}

const lvl = (v?: string) => (
  <span className={`px-2 py-0.5 rounded-full text-xs font-semibold whitespace-nowrap ${v === "Weak" || v === "Needs improvement" ? "bg-red-50 text-red-700" : v === "Excellent" || v === "Smart" ? "bg-green-50 text-green-700" : v ? "bg-indigo-50 text-indigo-700" : "bg-gray-100 text-gray-400"}`}>{v || "—"}</span>
);

export default function FounderInsights() {
  const { tab = "admissions" } = useParams();
  const navigate = useNavigate();
  const { selectedAcademicYearId } = useAcademicYear() as any;
  const role = useMemo(() => { try { return String(JSON.parse(localStorage.getItem("user") || "{}")?.role || "").toUpperCase(); } catch { return ""; } }, []);
  const canEdit = role === "FOUNDER" || role === "ADMIN";
  const [rawData, setData] = useState<any>(null);
  const [dataTab, setDataTab] = useState("");
  const data = dataTab === tab ? rawData : null; // another tab's data is never read
  const [err, setErr] = useState("");
  const [sectionId, setSectionId] = useState("");
  const [openId, setOpenId] = useState("");
  const [showFeeCardFor, setShowFeeCardFor] = useState("");
  const params: any = selectedAcademicYearId ? { academicYearId: selectedAcademicYearId } : {};

  const load = useCallback(async () => {
    setData(null); setDataTab(""); setErr("");
    try {
      const r = await axios.get(getFullUrl(`/api/founder/${tab}`), { headers: auth(), params: tab === "class" && sectionId ? { ...params, sectionId } : params, timeout: 30000 });
      setData(r.data?.data || null); setDataTab(tab);
    } catch (e: any) { setErr(e?.response?.data?.message || "Could not load"); }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tab, selectedAcademicYearId, sectionId]);
  useEffect(() => { if (TABS.some((t) => t.id === tab)) load(); }, [load, tab]);

  // forms
  const [ex, setEx] = useState({ date: new Date().toISOString().slice(0, 10), category: "", amount: "", note: "" });
  const [budget, setBudget] = useState<Record<string, string>>({});
  const [goal, setGoal] = useState({ students: "", revenue: "", expenses: "" });
  const [busy, setBusy] = useState(false);
  useEffect(() => { if (tab === "finance" && data?.budgets) setBudget(Object.fromEntries(Object.entries(data.budgets).map(([k, v]) => [k, String(v)]))); }, [tab, data]);
  useEffect(() => { if (tab === "goals" && data?.goals) setGoal({ students: String(data.goals.students || ""), revenue: String(data.goals.revenue || ""), expenses: String(data.goals.expenses || "") }); }, [tab, data]);

  const call = async (fn: () => Promise<any>, ok: string) => {
    setBusy(true);
    try { await fn(); toast.success(ok); await load(); } catch (e: any) { toast.error(e?.response?.data?.message || "Could not save"); } finally { setBusy(false); }
  };

  if (!TABS.some((t) => t.id === tab)) { navigate("/founder/admissions", { replace: true }); return null; }

  return (
    <div className="space-y-4 max-w-5xl">
      <div className="flex gap-1 overflow-x-auto border-b border-gray-200 touch-pan-x">
        {TABS.map((t) => (
          <button key={t.id} onClick={() => navigate(`/founder/${t.id}`)} className={`px-3 py-2 text-sm font-semibold whitespace-nowrap border-b-2 -mb-px ${tab === t.id ? "border-indigo-600 text-indigo-700" : "border-transparent text-gray-500"}`}>{t.label}</button>
        ))}
      </div>
      {err && <p className="text-sm text-red-600">{err} <button className="underline" onClick={load}>Try again</button></p>}
      {!data && !err && <p className="text-sm text-gray-500">Loading…</p>}

      {data && tab === "admissions" && (<>
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <Stat label="Active students" value={data.activeStudents.toLocaleString("en-IN")} sub="This academic year" />
          <Stat label="New admissions" value={data.newAdmissions.toLocaleString("en-IN")} sub="Created this year" tone="green" />
          <Stat label="Withdrawals" value={data.withdrawals.toLocaleString("en-IN")} sub={data.withdrawalPercent === null ? "" : `${data.withdrawalPercent}% of all enrollments`} tone={data.withdrawals ? "red" : undefined} />
        </div>
        <div className={card}><p className="text-sm font-bold text-gray-800 mb-2">Admissions per month</p><Bars rows={data.months.map((m: any) => ({ label: m.label, value: m.admissions }))} /></div>
        <div className={card}>
          <p className="text-sm font-bold text-gray-800 mb-2">Class-wise strength</p>
          {data.classes.length === 0 ? <p className="text-sm text-gray-500">No active enrollments.</p> : (
            <div className="divide-y divide-gray-100">{data.classes.map((c: any) => (
              <button key={c.classId} onClick={() => navigate("/students")} className="w-full flex justify-between py-1.5 text-sm text-left hover:bg-gray-50"><span className="text-gray-700">{c.name}</span><b>{c.students}</b></button>
            ))}</div>
          )}
        </div>
        <Rules rules={data.rules} />
      </>)}

      {data && tab === "finance" && (<>
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <Stat label="Income (fees received)" value={cr(data.income)} tone="green" />
          <Stat label="Expenses recorded" value={cr(data.expenses)} tone={data.expenses ? "red" : undefined} />
          <Stat label="Net surplus" value={cr(data.surplus)} tone={data.surplus < 0 ? "red" : "green"} />
          <Stat label="Budget used" value={data.budgetUsedPercent === null ? "—" : `${data.budgetUsedPercent}%`} sub={data.budgetTotal ? `of ${cr(data.budgetTotal)}` : "No budget set"} />
        </div>
        <div className={card}><p className="text-sm font-bold text-gray-800 mb-2">Income per month</p><Bars rows={data.months.map((m: any) => ({ label: m.label, value: m.income }))} color="#10b981" fmt={cr} /></div>
        <div className={card}><p className="text-sm font-bold text-gray-800 mb-2">Expenses per month</p><Bars rows={data.months.map((m: any) => ({ label: m.label, value: m.expense }))} color="#f97316" fmt={cr} /></div>
        <div className={card}>
          <p className="text-sm font-bold text-gray-800 mb-2">Budget vs actual</p>
          <div className="space-y-2">
            {data.byCategory.map((c: any) => (
              <div key={c.category}>
                <div className="flex justify-between text-sm"><span className="text-gray-700">{c.category}</span><span className={c.budget && c.spent > c.budget ? "text-red-600 font-semibold" : "text-gray-700"}>{cr(c.spent)}{c.budget ? ` / ${cr(c.budget)}` : ""}</span></div>
                {c.budget > 0 && <div className="h-1.5 rounded-full bg-gray-100 overflow-hidden"><div className={`h-full ${c.spent > c.budget ? "bg-red-500" : "bg-indigo-500"}`} style={{ width: `${Math.min(100, (c.spent / c.budget) * 100)}%` }} /></div>}
              </div>
            ))}
          </div>
          {canEdit && (
            <div className="mt-3 border-t border-gray-100 pt-3">
              <p className="text-xs font-bold uppercase text-gray-500 mb-1">Set yearly budget</p>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {data.categories.map((c: string) => (<label key={c} className="text-xs text-gray-600">{c}<input type="number" min={0} className={input} value={budget[c] || ""} onChange={(e) => setBudget({ ...budget, [c]: e.target.value })} /></label>))}
              </div>
              <button disabled={busy} className={`${btn} mt-2`} onClick={() => call(() => axios.put(getFullUrl("/api/founder/budget"), { budgets: budget }, { headers: auth(), params }), "Budget saved")}>Save budget</button>
            </div>
          )}
        </div>
        {canEdit && (
          <div className={card}>
            <p className="text-sm font-bold text-gray-800 mb-2">Add expense</p>
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
              <input type="date" className={input} value={ex.date} onChange={(e) => setEx({ ...ex, date: e.target.value })} />
              <select className={input} value={ex.category} onChange={(e) => setEx({ ...ex, category: e.target.value })}><option value="">Category…</option>{data.categories.map((c: string) => <option key={c}>{c}</option>)}</select>
              <input type="number" min={0} className={input} placeholder="Amount ₹" value={ex.amount} onChange={(e) => setEx({ ...ex, amount: e.target.value })} />
              <input className={`${input} col-span-2`} placeholder="Note (optional)" value={ex.note} onChange={(e) => setEx({ ...ex, note: e.target.value })} />
            </div>
            <button disabled={busy || !ex.category || !Number(ex.amount)} className={`${btn} mt-2`} onClick={() => call(async () => { await axios.post(getFullUrl("/api/founder/expenses"), ex, { headers: auth() }); setEx({ ...ex, amount: "", note: "" }); }, "Expense added")}>Add expense</button>
          </div>
        )}
        <div className={card}>
          <p className="text-sm font-bold text-gray-800 mb-1">Recent expenses</p>
          {data.recent.length === 0 ? <p className="text-sm text-gray-500">No expenses recorded yet.</p> : (
            <div className="divide-y divide-gray-100">{data.recent.map((e: any) => (
              <div key={e.id} className="py-1.5 flex items-center justify-between gap-2 text-sm">
                <span className="min-w-0"><b className="text-gray-800">{e.category}</b> <span className="text-gray-500">• {new Date(e.date).toLocaleDateString("en-IN")}{e.note ? ` • ${e.note}` : ""}</span></span>
                <span className="flex items-center gap-2 flex-none"><b>{cr(e.amount)}</b>{canEdit && <button title="Delete" onClick={() => window.confirm("Delete this expense?") && call(() => axios.delete(getFullUrl(`/api/founder/expenses/${e.id}`), { headers: auth() }), "Deleted")} className="text-red-500"><Trash2 size={14} /></button>}</span>
              </div>
            ))}</div>
          )}
        </div>
        <Rules rules={data.rules} />
      </>)}

      {data && tab === "goals" && (<>
        <div className="grid sm:grid-cols-3 gap-3">
          {[
            { k: "students", label: "Student target", a: data.actual.students, g: data.goals.students, p: data.progress.students, f: (n: number) => n.toLocaleString("en-IN") },
            { k: "revenue", label: "Revenue target", a: data.actual.revenue, g: data.goals.revenue, p: data.progress.revenue, f: cr },
            { k: "expenses", label: "Expense limit", a: data.actual.expenses, g: data.goals.expenses, p: data.progress.expenses, f: cr },
          ].map((x) => (
            <div key={x.k} className={card}>
              <p className="text-xs font-semibold text-gray-500">{x.label}</p>
              <p className="text-2xl font-bold text-gray-900">{x.g ? `${x.p}%` : "Not set"}</p>
              <p className="text-xs text-gray-500">{x.f(x.a)}{x.g ? ` of ${x.f(x.g)}` : ""}</p>
              {x.g > 0 && <div className="h-1.5 mt-1 rounded-full bg-gray-100 overflow-hidden"><div className={`h-full ${x.k === "expenses" && (x.p || 0) > 100 ? "bg-red-500" : "bg-indigo-500"}`} style={{ width: `${Math.min(100, x.p || 0)}%` }} /></div>}
            </div>
          ))}
        </div>
        {canEdit && (
          <div className={card}>
            <p className="text-sm font-bold text-gray-800 mb-2">Set goals for this academic year</p>
            <div className="grid sm:grid-cols-3 gap-2">
              <label className="text-xs text-gray-600">Students<input type="number" min={0} className={input} value={goal.students} onChange={(e) => setGoal({ ...goal, students: e.target.value })} /></label>
              <label className="text-xs text-gray-600">Revenue ₹<input type="number" min={0} className={input} value={goal.revenue} onChange={(e) => setGoal({ ...goal, revenue: e.target.value })} /></label>
              <label className="text-xs text-gray-600">Expense limit ₹<input type="number" min={0} className={input} value={goal.expenses} onChange={(e) => setGoal({ ...goal, expenses: e.target.value })} /></label>
            </div>
            <button disabled={busy} className={`${btn} mt-2`} onClick={() => call(() => axios.put(getFullUrl("/api/founder/goals"), goal, { headers: auth(), params }), "Goals saved")}>Save goals</button>
          </div>
        )}
        <Rules rules={data.rules} />
      </>)}


      {data && tab === "class" && (!data.selected ? <p className="text-sm text-gray-500">No classes found for this academic year.</p> : (<>
        <select className={input} value={data.selected.id} onChange={(e) => { setOpenId(""); setSectionId(e.target.value); }}>
          {data.sections.map((s: any) => <option key={s.id} value={s.id}>{s.label}</option>)}
        </select>
        <p className="text-xs text-gray-500">Class teacher: <b className="text-gray-800">{data.selected.classTeacher || "Not assigned"}</b></p>
        <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
          <Stat label="Students" value={data.summary.students} />
          <Stat label="Class attendance" value={data.summary.classAttendance === null ? "—" : `${data.summary.classAttendance}%`} tone={data.summary.classAttendance !== null && data.summary.classAttendance < 75 ? "red" : undefined} />
          <Stat label="Class average marks" value={data.summary.classAverage === null ? "—" : `${data.summary.classAverage}%`} sub={`${data.summary.publishedExams} published exams`} tone={data.summary.classAverage !== null && data.summary.classAverage < 40 ? "red" : undefined} />
          <Stat label="Need attention" value={data.summary.needAttention} tone={data.summary.needAttention ? "red" : "green"} />
          <Stat label="Teacher updated" value={`${data.perf.entered} / ${data.summary.students}`} sub="performance cards" />
        </div>
        <div className="grid lg:grid-cols-2 gap-3">
          <div className={card}>
            <p className="text-sm font-bold text-gray-800 mb-1">Attendance and marks concerns ({data.needsAttentionTotal})</p>
            {data.needsAttention.length === 0 ? <p className="text-sm text-green-700">No student needs attention.</p> : data.needsAttention.map((s: any) => (
              <div key={s.id} className="py-1.5 border-b border-gray-100 last:border-0"><p className="text-sm font-semibold text-gray-900">{s.name} <span className="text-[11px] font-normal text-gray-400">Roll {s.roll || "—"}</span></p><p className="text-xs text-red-700">{s.why.join(" • ")}</p></div>
            ))}
          </div>
          <div className={card}>
            <p className="text-sm font-bold text-gray-800 mb-1">Top 5 by marks</p>
            {data.smart.length === 0 ? <p className="text-sm text-gray-500">No published results yet.</p> : data.smart.map((s: any, i: number) => (
              <div key={s.id} className="flex justify-between py-1.5 text-sm border-b border-gray-100 last:border-0"><span className="text-gray-800">{i + 1}. {s.name}</span><b>{s.avgPercent}%</b></div>
            ))}
          </div>
        </div>
        <div className="grid lg:grid-cols-2 gap-3">
          <div className={card}>
            <p className="text-sm font-bold text-gray-800 mb-1">Who is weak in what (class teacher's update)</p>
            {data.perf.entered === 0 ? <p className="text-sm text-gray-500">The class teacher has not filled any student performance yet.</p>
              : data.perf.weakBy.length === 0 ? <p className="text-sm text-green-700">No student is marked weak.</p>
              : data.perf.weakBy.map((w: any) => (
                <div key={w.label} className="py-1.5 border-b border-gray-100 last:border-0"><p className="text-sm font-semibold text-gray-900">{w.label} <span className="text-xs font-normal text-red-600">({w.count} weak)</span></p><p className="text-xs text-gray-600">{w.students.join(", ")}</p></div>
              ))}
          </div>
          <div className={card}>
            <p className="text-sm font-bold text-gray-800 mb-1">Discipline concerns</p>
            {data.perf.disciplineConcerns.length === 0 ? <p className="text-sm text-gray-500">{data.perf.entered === 0 ? "Not filled yet." : "None."}</p> : data.perf.disciplineConcerns.map((d: any) => (
              <div key={d.name} className="py-1.5 border-b border-gray-100 last:border-0"><p className="text-sm font-semibold text-gray-900">{d.name}</p><p className="text-xs text-red-700">{d.fields.join(", ")} need improvement</p></div>
            ))}
            <p className="text-sm font-bold text-gray-800 mt-3 mb-1">Overall and improvement</p>
            <p className="text-sm text-gray-700">Smart <b className="text-green-700">{data.perf.overall.smart}</b> • Average <b>{data.perf.overall.average}</b> • Weak <b className="text-red-600">{data.perf.overall.weak}</b> • Not entered <b className="text-gray-500">{data.perf.overall.notEntered}</b></p>
            <p className="text-sm mt-1"><span className="text-green-700 font-semibold">{data.perf.improved} improved</span> • <span className="text-red-600 font-semibold">{data.perf.declined} declined</span> • {data.perf.same} same <span className="text-xs text-gray-400">(since the teacher's previous update)</span></p>
          </div>
        </div>
        <div className={`${card} overflow-x-auto`}>
          <p className="text-sm font-bold text-gray-800 mb-2">All students — tap a student for the full card</p>
          <table className="w-full min-w-[560px] text-sm">
            <thead><tr className="text-left text-xs text-gray-500 border-b border-gray-100"><th className="py-1.5 pr-2">Roll</th><th className="pr-2">Student</th><th className="pr-2 text-right">Attendance</th><th className="pr-2 text-right">Avg marks</th><th className="pr-2">Overall</th><th>Weak in</th></tr></thead>
            <tbody className="divide-y divide-gray-100">{data.students.map((s: any) => {
              const card2 = data.perf.cards[s.id]; const v = card2?.values;
              const weak: string[] = [];
              if (v) { data.perf.subjects.forEach((sb: any) => { if (v.subjects?.[sb.id] === "Weak") weak.push(sb.name); }); data.perf.skills.forEach((k: string) => { if (v.skills?.[k] === "Weak") weak.push(k); }); }
              return (
                <tr key={s.id} onClick={() => setOpenId(openId === s.id ? "" : s.id)} className={`cursor-pointer hover:bg-gray-50 ${openId === s.id ? "bg-indigo-50" : ""}`}>
                  <td className="py-1.5 pr-2 text-gray-500">{s.roll || "—"}</td><td className="pr-2 font-medium text-gray-900">{s.name}</td>
                  <td className={`pr-2 text-right ${s.attendancePercent !== null && s.attendancePercent < 75 ? "text-red-600 font-semibold" : ""}`}>{s.attendancePercent === null ? "—" : `${s.attendancePercent}%`}</td>
                  <td className={`pr-2 text-right ${s.avgPercent !== null && s.avgPercent < 40 ? "text-red-600 font-semibold" : ""}`}>{s.avgPercent === null ? "—" : `${s.avgPercent}%`}</td>
                  <td className="pr-2">{lvl(v?.overall)}</td><td className="text-xs text-red-700">{weak.join(", ") || (v ? "—" : "Not filled")}</td>
                </tr>
              );
            })}</tbody>
          </table>
        </div>
        {openId && (() => {
          const s = data.students.find((x: any) => x.id === openId); const c2 = data.perf.cards[openId]; const v = c2?.values;
          if (!s) return null;
          return (
            <div className={`${card} space-y-3`}>
              <div className="flex items-start justify-between gap-2">
                <div><p className="text-base font-bold text-gray-900">{s.name}</p><p className="text-xs text-gray-500">Roll {s.roll || "—"} • SR {s.admissionNo || "—"} • Attendance {s.attendancePercent === null ? "—" : `${s.attendancePercent}%`} • Marks {s.avgPercent === null ? "—" : `${s.avgPercent}%`}</p></div>
                <div className="flex items-center gap-3">
                  <button className="text-xs text-emerald-600 font-semibold" onClick={() => setShowFeeCardFor(showFeeCardFor === s.id ? "" : s.id)}>💰 {showFeeCardFor === s.id ? "Hide" : "View"} Fee Card</button>
                  <button className="text-xs text-gray-500 underline" onClick={() => setOpenId("")}>Close</button>
                </div>
              </div>
              {showFeeCardFor === s.id && <FeeCardView enrollmentId={s.id} />}
              {!v ? <p className="text-sm text-gray-500">The class teacher has not filled this student's performance card yet.</p> : (<>
                <p className="text-xs text-gray-400">Updated {c2.updatedAt ? new Date(c2.updatedAt).toLocaleString("en-IN") : "—"}</p>
                <div className="flex items-center gap-2 text-sm"><span className="text-gray-600">Overall</span>{lvl(v.overall)}</div>
                <div><p className="text-xs font-bold uppercase text-gray-500 mb-1">Subjects</p><div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5">{data.perf.subjects.map((sb: any) => <div key={sb.id} className="flex items-center justify-between gap-2 text-sm"><span className="text-gray-700 truncate">{sb.name}</span>{lvl(v.subjects?.[sb.id])}</div>)}</div></div>
                <div><p className="text-xs font-bold uppercase text-gray-500 mb-1">Skills</p><div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5">{data.perf.skills.map((k: string) => <div key={k} className="flex items-center justify-between gap-2 text-sm"><span className="text-gray-700">{k}</span>{lvl(v.skills?.[k])}</div>)}</div></div>
                <div><p className="text-xs font-bold uppercase text-gray-500 mb-1">Discipline</p><div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">{data.perf.discipline.map((k: string) => <div key={k} className="flex items-center justify-between gap-2 text-sm"><span className="text-gray-700">{k}</span>{lvl(v.discipline?.[k])}</div>)}</div></div>
                {v.remark && <div><p className="text-xs font-bold uppercase text-gray-500 mb-1">Teacher's remark</p><p className="text-sm text-gray-800 whitespace-pre-wrap">{v.remark}</p></div>}
                {c2.change && c2.change.changes.length > 0 && <div><p className="text-xs font-bold uppercase text-gray-500 mb-1">Change since previous update</p><ul className="space-y-0.5">{c2.change.changes.map((c: any, i: number) => <li key={i} className={`text-xs ${c.better ? "text-green-700" : "text-red-600"}`}>{c.better ? "▲" : "▼"} {c.field}: {c.from} → {c.to}</li>)}</ul></div>}
              </>)}
            </div>
          );
        })()}
        <Rules rules={data.rules} />
      </>))}

      {data && tab === "feedback" && (<>
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <Stat label="All complaints" value={data.total} sub="This academic year" />
          <Stat label="Open" value={data.open + data.inProgress} sub={`${data.inProgress} in progress`} tone={data.open + data.inProgress ? "red" : "green"} />
          <Stat label="Resolved" value={data.resolved} tone="green" />
          <Stat label="Resolution rate" value={data.resolutionPercent === null ? "—" : `${data.resolutionPercent}%`} />
        </div>
        <div className={card}>
          <p className="text-sm font-bold text-gray-800 mb-1">Oldest unresolved</p>
          {data.oldestOpen.length === 0 ? <p className="text-sm text-green-700">Nothing pending.</p> : (
            <div className="divide-y divide-gray-100">{data.oldestOpen.map((c: any) => (
              <div key={c.id} className="py-1.5 flex justify-between gap-2 text-sm"><span className="text-gray-800 truncate">{c.title}</span><span className="text-xs text-gray-500 whitespace-nowrap">{c.days} d • {c.status.replace("_", " ").toLowerCase()}</span></div>
            ))}</div>
          )}
        </div>
        <Rules rules={data.rules} />
      </>)}
    </div>
  );
}
