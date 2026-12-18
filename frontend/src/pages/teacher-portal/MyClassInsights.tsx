import { useCallback, useEffect, useMemo, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import axios from "axios";
import toast from "react-hot-toast";
import { Trash2, ExternalLink } from "lucide-react";
import { getFullUrl } from "../../utils/url";
import { useAcademicYear } from "../../context/AcademicYearContext";

/**
 * Class Insights — for the CLASS TEACHER. Tabs: Progress · Analytics · Alerts · Lesson plan · Resources.
 * Real data only (GET /api/teacher-insights/*). The server serves only the class this teacher owns,
 * in the selected academic year of the logged-in school.
 */
const TABS = [
  { id: "myday", label: "My day" },
  { id: "workload", label: "Workload" },
  { id: "progress", label: "Student progress" },
  { id: "analytics", label: "Class analytics" },
  { id: "alerts", label: "Alerts" },
  { id: "performance", label: "Student performance" },
  { id: "lessons", label: "Lesson plan" },
  { id: "resources", label: "Resources" },
];
const auth = () => ({ Authorization: `Bearer ${localStorage.getItem("token")}` });
const card = "rounded-xl border border-gray-200 bg-white p-3 shadow-sm";
const input = "w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900";
const btn = "px-4 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold disabled:opacity-50";
const val = (v: number | null | undefined, s = "%") => (v === null || v === undefined ? "—" : `${v}${s}`);
const tone = (v: number | null | undefined, bad: number) => (v === null || v === undefined ? "text-gray-500" : v < bad ? "text-red-600 font-semibold" : "text-gray-900");

function Stat({ label, value, sub, bad }: { label: string; value: any; sub?: string; bad?: boolean }) {
  return (
    <div className={card}>
      <p className="text-xs font-semibold text-gray-500">{label}</p>
      <p className={`text-2xl font-bold ${bad ? "text-red-600" : "text-gray-900"}`}>{value}</p>
      {sub && <p className="text-xs text-gray-500">{sub}</p>}
    </div>
  );
}
function Bars({ rows }: { rows: { label: string; value: number | null }[] }) {
  return (
    <div className="flex items-end gap-1.5 h-32">
      {rows.map((r, i) => (
        <div key={i} className="flex-1 min-w-0 h-full flex flex-col items-center justify-end" title={`${r.label}: ${val(r.value)}`}>
          <span className="text-[10px] text-gray-500">{r.value === null ? "" : `${r.value}%`}</span>
          <div className="w-full rounded-t bg-indigo-500" style={{ height: `${Math.max(2, r.value || 0)}%` }} />
          <span className="text-[10px] text-gray-500 mt-0.5 truncate w-full text-center">{r.label}</span>
        </div>
      ))}
    </div>
  );
}
function Rules({ rules }: { rules?: Record<string, string> }) {
  const [open, setOpen] = useState(false);
  if (!rules) return null;
  return (
    <div>
      <button type="button" onClick={() => setOpen((v) => !v)} className="text-xs font-semibold text-indigo-700 hover:underline">{open ? "Hide" : "How are these calculated?"}</button>
      {open && <ul className="mt-1 space-y-1 text-xs text-gray-500 list-disc pl-4">{Object.values(rules).map((t, i) => <li key={i}>{t}</li>)}</ul>}
    </div>
  );
}

export default function MyClassInsights() {
  const { tab = "myday" } = useParams();
  const navigate = useNavigate();
  const { selectedAcademicYearId } = useAcademicYear() as any;
  const [sections, setSections] = useState<any[] | null>(null);
  const [sectionsErr, setSectionsErr] = useState("");
  const [sectionId, setSectionId] = useState("");
  const [rawData, setData] = useState<any>(null);
  const [dataTab, setDataTab] = useState("");
  const data = dataTab === tab ? rawData : null; // data of another tab is never used
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const yearParams = useMemo(() => (selectedAcademicYearId ? { academicYearId: selectedAcademicYearId } : {}), [selectedAcademicYearId]);
  const classTabs = ["progress", "analytics", "alerts", "performance"];

  useEffect(() => {
    setSections(null); setSectionsErr("");
    axios.get(getFullUrl("/api/teacher-insights/classes"), { headers: auth(), params: yearParams })
      .then((r) => { const s = r.data?.data?.sections || []; setSections(s); setSectionId(s[0]?.id || ""); })
      .catch((e) => { setSectionsErr(e?.response ? (e.response.data?.message || "Could not load your class") : "Cannot reach the server. Make sure the backend is running, then try again."); setSections([]); });
  }, [yearParams]);

  const load = useCallback(async () => {
    setData(null); setDataTab(""); setErr("");
    if (classTabs.includes(tab) && !sectionId) return;
    try {
      const r = await axios.get(getFullUrl(`/api/teacher-insights/${tab}`), { headers: auth(), params: { ...yearParams, ...(classTabs.includes(tab) ? { sectionId } : {}) }, timeout: 30000 });
      setData(r.data?.data || null); setDataTab(tab);
    } catch (e: any) { setErr(e?.response?.data?.message || "Could not load"); }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tab, sectionId, yearParams]);
  useEffect(() => { if (TABS.some((t) => t.id === tab) && sections !== null) load(); }, [load, tab, sections]);

  // ── lesson plan / resources editing (full list is saved) ──
  const [lForm, setLForm] = useState({ subject: "", topic: "", plannedDate: "" });
  const [rForm, setRForm] = useState({ kind: "link", title: "", subject: "", url: "", note: "" });
  const [filterSubject, setFilterSubject] = useState("");
  const [pStudent, setPStudent] = useState("");
  const [pForm, setPForm] = useState<any>({ overall: "", subjects: {}, skills: {}, discipline: {}, remark: "" });
  // load the chosen student's saved card into the form
  useEffect(() => { if (data && tab === "performance") { const v = data.students.find((x: any) => x.id === pStudent)?.values; setPForm({ overall: v?.overall || "", subjects: { ...(v?.subjects || {}) }, skills: { ...(v?.skills || {}) }, discipline: { ...(v?.discipline || {}) }, remark: v?.remark || "" }); } }, [data, tab, pStudent]);
  useEffect(() => { setPStudent(""); }, [sectionId]);
  const saveItems = async (path: string, items: any[], ok: string) => {
    setBusy(true);
    try { await axios.put(getFullUrl(`/api/teacher-insights/${path}`), { items }, { headers: auth(), params: yearParams }); toast.success(ok); await load(); }
    catch (e: any) { toast.error(e?.response?.data?.message || "Could not save"); } finally { setBusy(false); }
  };

  if (!TABS.some((t) => t.id === tab)) { navigate("/teacher/my-class/progress", { replace: true }); return null; }
  const needsClass = classTabs.includes(tab);

  return (
    <div className="space-y-4 max-w-5xl">
      <div className="flex gap-1 overflow-x-auto border-b border-gray-200 touch-pan-x">
        {TABS.map((t) => (
          <button key={t.id} onClick={() => navigate(`/teacher/my-class/${t.id}`)} className={`px-3 py-2 text-sm font-semibold whitespace-nowrap border-b-2 -mb-px ${tab === t.id ? "border-indigo-600 text-indigo-700" : "border-transparent text-gray-500"}`}>{t.label}</button>
        ))}
      </div>

      {sections === null && <p className="text-sm text-gray-500">Loading…</p>}
      {sectionsErr && <p className="text-sm text-red-600">{sectionsErr} <button className="underline" onClick={() => window.location.reload()}>Try again</button></p>}
      {sections !== null && !sectionsErr && needsClass && sections.length === 0 && (
        <div className={card}><p className="text-sm text-gray-700">You are not set as the class teacher of any section in this academic year. Ask your school admin to assign you as class teacher.</p></div>
      )}
      {sections !== null && needsClass && sections.length > 1 && (
        <select className={input} value={sectionId} onChange={(e) => setSectionId(e.target.value)}>
          {sections.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}
        </select>
      )}
      {err && <p className="text-sm text-red-600">{err} <button className="underline" onClick={load}>Try again</button></p>}
      {sections !== null && (!needsClass || sections.length > 0) && !data && !err && <p className="text-sm text-gray-500">Loading…</p>}


      {/* 6. MY DAY */}
      {data && tab === "myday" && (<>
        <p className="text-sm font-bold text-gray-800">{data.day} • {new Date(data.date).toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" })}</p>
        <div className={card}>
          <p className="text-sm font-bold text-gray-800 mb-1">Today's periods</p>
          {data.periods.length === 0 ? <p className="text-sm text-gray-500">No periods in your timetable today.</p> : (
            <div className="divide-y divide-gray-100">{data.periods.map((p: any, i: number) => (
              <button key={i} type="button" onClick={() => navigate("/teacher/timetable")} className="w-full flex items-center gap-3 py-2 text-left hover:bg-gray-50">
                <span className="w-9 h-9 rounded-lg bg-indigo-50 text-indigo-700 font-bold flex items-center justify-center flex-none">{p.period}</span>
                <span className="min-w-0"><span className="block text-sm font-semibold text-gray-900 truncate">{p.subject}</span><span className="block text-xs text-gray-500 truncate">{p.className}</span></span>
              </button>
            ))}</div>
          )}
        </div>
        <div className={card}>
          <p className="text-sm font-bold text-gray-800 mb-1">Pending work</p>
          {(() => {
            const pd = data.pending, rows: { t: string; to: string }[] = [];
            pd.attendanceNotMarked.forEach((a: any) => rows.push({ t: `Attendance not marked: ${a.label}`, to: "/teacher/attendance" }));
            if (pd.lessonsBehind) rows.push({ t: `${pd.lessonsBehind} lesson topic${pd.lessonsBehind > 1 ? "s" : ""} behind schedule`, to: "/teacher/my-class/lessons" });
            pd.lessonsDueToday.forEach((l: any) => rows.push({ t: `Due today: ${l.subject} – ${l.topic}`, to: "/teacher/my-class/lessons" }));
            if (pd.openComplaints) rows.push({ t: `${pd.openComplaints} open complaint${pd.openComplaints > 1 ? "s" : ""}`, to: "/teacher/complaints" });
            return rows.length === 0 ? <p className="text-sm text-green-700">Nothing pending.</p> : (
              <div className="divide-y divide-gray-100">{rows.map((r, i) => (<button key={i} type="button" onClick={() => navigate(r.to)} className="w-full py-2 text-left text-sm text-amber-700 hover:bg-gray-50">{r.t}</button>))}</div>
            );
          })()}
        </div>
        <Rules rules={data.rules} />
      </>)}

      {/* 7. WORKLOAD */}
      {data && tab === "workload" && (<>
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <Stat label="Periods per week" value={data.weeklyPeriods} />
          <Stat label="Classes you teach" value={data.byClass.length} />
          <Stat label="Subjects" value={data.bySubject.length} />
          <Stat label="Lesson topics pending" value={data.lessons.pending} sub={`${data.lessons.done} done`} />
        </div>
        <div className={card}><p className="text-sm font-bold text-gray-800 mb-2">Periods per day</p>
          <div className="flex items-end gap-2 h-28">{data.byDay.map((d: any) => { const max = Math.max(1, ...data.byDay.map((x: any) => x.periods)); return (
            <div key={d.day} className="flex-1 h-full flex flex-col items-center justify-end"><span className="text-[11px] text-gray-500">{d.periods}</span><div className="w-full rounded-t bg-indigo-500" style={{ height: `${Math.max(2, (d.periods / max) * 100)}%` }} /><span className="text-[10px] text-gray-500 mt-0.5">{d.day}</span></div>); })}</div>
        </div>
        <div className="grid lg:grid-cols-2 gap-3">
          <div className={card}><p className="text-sm font-bold text-gray-800 mb-1">By subject</p>{data.bySubject.map((x: any) => <div key={x.name} className="flex justify-between py-1 text-sm"><span className="text-gray-700">{x.name}</span><b>{x.periods}</b></div>)}{data.bySubject.length === 0 && <p className="text-sm text-gray-500">No periods assigned.</p>}</div>
          <div className={card}><p className="text-sm font-bold text-gray-800 mb-1">By class</p>{data.byClass.map((x: any) => <div key={x.name} className="flex justify-between py-1 text-sm"><span className="text-gray-700">{x.name}</span><b>{x.periods}</b></div>)}{data.classTeacherOf.length > 0 && <p className="text-xs text-gray-500 mt-2">Class teacher of: {data.classTeacherOf.join(", ")}</p>}</div>
        </div>
        <Rules rules={data.rules} />
      </>)}


      {/* 8. STUDENT PERFORMANCE (entry, one student at a time) */}
      {data && tab === "performance" && (() => {
        const sel = data.students.find((s: any) => s.id === pStudent);
        const idx = data.students.findIndex((s: any) => s.id === pStudent);
        const nextId = idx >= 0 && idx < data.students.length - 1 ? data.students[idx + 1].id : "";
        const pick = (group: string, key: string, value: string) => setPForm((f: any) => (group ? { ...f, [group]: { ...(f[group] || {}), [key]: value } } : { ...f, [key]: value }));
        const Field = ({ label, group, k, options }: { label: string; group: string; k: string; options: string[] }) => (
          <label className="text-xs text-gray-600 block">{label}
            <select className={`${input} mt-0.5`} value={(group ? pForm[group]?.[k] : pForm[k]) || ""} onChange={(e) => pick(group, k, e.target.value)}>
              <option value="">Select…</option>
              {options.map((o) => <option key={o} value={o}>{o}</option>)}
            </select>
          </label>
        );
        const save = async (goNext: boolean) => {
          setBusy(true);
          try {
            await axios.put(getFullUrl("/api/teacher-insights/performance"), { studentId: pStudent, values: pForm }, { headers: auth(), params: { ...yearParams, sectionId } });
            toast.success("Saved. The Founder can now see it.");
            await load();
            if (goNext && nextId) setPStudent(nextId);
          } catch (e: any) { toast.error(e?.response?.data?.message || "Could not save"); } finally { setBusy(false); }
        };
        return (<>
          <p className="text-sm font-bold text-gray-800">Class {data.section.label} • {data.filled} of {data.students.length} students updated</p>
          <select className={input} value={pStudent} onChange={(e) => setPStudent(e.target.value)}>
            <option value="">Select a student…</option>
            {data.students.map((s: any) => <option key={s.id} value={s.id}>{s.roll ? `${s.roll}. ` : ""}{s.name}{s.filled ? "  ✓" : ""}</option>)}
          </select>
          {!sel && <p className="text-sm text-gray-500">Choose a student to fill or update the performance card.</p>}
          {sel && (
            <div className={`${card} space-y-4`}>
              <div>
                <p className="text-base font-bold text-gray-900">{sel.name}</p>
                <p className="text-xs text-gray-500">Roll {sel.roll || "—"} • SR {sel.admissionNo || "—"}{sel.updatedAt ? ` • last saved ${new Date(sel.updatedAt).toLocaleString("en-IN")}` : " • not filled yet"}</p>
                {sel.change && sel.change.changes.length > 0 && (
                  <ul className="mt-1 space-y-0.5">{sel.change.changes.map((c: any, i: number) => <li key={i} className={`text-xs ${c.better ? "text-green-700" : "text-red-600"}`}>{c.better ? "▲" : "▼"} {c.field}: {c.from} → {c.to}</li>)}</ul>
                )}
              </div>
              <Field label="Overall" group="" k="overall" options={data.overallLevels} />
              <div>
                <p className="text-xs font-bold uppercase text-gray-500 mb-1">Subjects of this class</p>
                {data.subjects.length === 0 ? <p className="text-sm text-amber-700">No subjects are set for this class in this academic year. Ask the school admin to add them in Academic Setup.</p> : (
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">{data.subjects.map((sb: any) => <Field key={sb.id} label={sb.name} group="subjects" k={sb.id} options={data.levels} />)}</div>
                )}
              </div>
              <div>
                <p className="text-xs font-bold uppercase text-gray-500 mb-1">Skills</p>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">{data.skills.map((k: string) => <Field key={k} label={k} group="skills" k={k} options={data.levels} />)}</div>
              </div>
              <div>
                <p className="text-xs font-bold uppercase text-gray-500 mb-1">Discipline</p>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">{data.discipline.map((k: string) => <Field key={k} label={k} group="discipline" k={k} options={data.disciplineLevels} />)}</div>
              </div>
              <label className="text-xs text-gray-600 block">Remark (optional)
                <textarea className={`${input} mt-0.5`} rows={3} maxLength={300} value={pForm.remark || ""} onChange={(e) => setPForm((f: any) => ({ ...f, remark: e.target.value }))} placeholder="e.g. Handwriting is not clear; needs reading practice" />
              </label>
              <div className="flex flex-wrap gap-2">
                <button disabled={busy} className={btn} onClick={() => save(false)}>Save</button>
                {nextId && <button disabled={busy} className={`${btn} bg-emerald-600 hover:bg-emerald-700`} onClick={() => save(true)}>Save & next student</button>}
              </div>
            </div>
          )}
          <Rules rules={data.rules} />
        </>);
      })()}

      {/* 1. PROGRESS */}
      {data && tab === "progress" && (<>
        <p className="text-sm font-bold text-gray-800">Class {data.section.label} • {data.students.length} students</p>
        <div className={`${card} overflow-x-auto`}>
          <table className="w-full min-w-[520px] text-sm">
            <thead><tr className="text-left text-xs text-gray-500 border-b border-gray-100"><th className="py-1.5 pr-2">Roll</th><th className="pr-2">Student</th><th className="pr-2 text-right">Attendance</th><th className="pr-2 text-right">Avg marks</th><th className="text-right">Failed</th></tr></thead>
            <tbody className="divide-y divide-gray-100">
              {data.students.map((s: any) => (
                <tr key={s.id}>
                  <td className="py-1.5 pr-2 text-gray-500">{s.roll || "—"}</td>
                  <td className="pr-2"><span className="font-medium text-gray-900">{s.name}</span><span className="block text-[11px] text-gray-400">SR {s.admissionNo || "—"}</span></td>
                  <td className={`pr-2 text-right ${tone(s.attendancePercent, 75)}`}>{val(s.attendancePercent)}<span className="block text-[11px] text-gray-400 font-normal">{s.daysMarked} days</span></td>
                  <td className={`pr-2 text-right ${tone(s.avgPercent, 40)}`}>{val(s.avgPercent)}<span className="block text-[11px] text-gray-400 font-normal">{s.exams} exams</span></td>
                  <td className={`text-right ${s.failedExams ? "text-red-600 font-semibold" : "text-gray-500"}`}>{s.failedExams}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {data.students.length === 0 && <p className="text-sm text-gray-500 py-2">No active students in this class.</p>}
        </div>
        <Rules rules={data.rules} />
      </>)}

      {/* 2. ANALYTICS */}
      {data && tab === "analytics" && (<>
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <Stat label="Class average" value={val(data.classAverage)} sub={`${data.publishedExams} published exams`} bad={data.classAverage !== null && data.classAverage < 40} />
          <Stat label="Class attendance" value={val(data.classAttendance)} sub="This year" bad={data.classAttendance !== null && data.classAttendance < 75} />
          <Stat label="Students" value={data.students} />
          <Stat label="Weakest subject" value={data.weakSubjects[0]?.name || "—"} sub={data.weakSubjects[0] ? val(data.weakSubjects[0].avgPercent) : ""} />
        </div>
        <div className={card}><p className="text-sm font-bold text-gray-800 mb-2">Average % per exam</p>{data.trend.length ? <Bars rows={data.trend.map((t: any) => ({ label: t.name, value: t.avgPercent }))} /> : <p className="text-sm text-gray-500">No published results yet.</p>}</div>
        <div className="grid lg:grid-cols-2 gap-3">
          <div className={card}>
            <p className="text-sm font-bold text-gray-800 mb-1">Subjects (weakest first)</p>
            {data.subjects.length === 0 ? <p className="text-sm text-gray-500">No marks yet.</p> : data.subjects.map((s: any) => (
              <div key={s.subjectId} className="py-1"><div className="flex justify-between text-sm"><span className="text-gray-700">{s.name}</span><span className={tone(s.avgPercent, 40)}>{val(s.avgPercent)}</span></div>
                <div className="h-1.5 rounded-full bg-gray-100 overflow-hidden"><div className={`h-full ${(s.avgPercent ?? 0) < 40 ? "bg-red-500" : "bg-indigo-500"}`} style={{ width: `${Math.min(100, s.avgPercent || 0)}%` }} /></div></div>
            ))}
          </div>
          <div className={card}>
            <p className="text-sm font-bold text-gray-800 mb-1">Toppers</p>
            {data.toppers.length === 0 ? <p className="text-sm text-gray-500">No results yet.</p> : data.toppers.map((t: any, i: number) => (
              <div key={t.id} className="flex justify-between py-1 text-sm"><span className="text-gray-700">{i + 1}. {t.name}</span><b>{val(t.avgPercent)}</b></div>
            ))}
          </div>
        </div>
        <Rules rules={data.rules} />
      </>)}

      {/* 3. ALERTS */}
      {data && tab === "alerts" && (<>
        <div className={card}><p className="text-sm text-gray-800"><b>{data.total}</b> student{data.total === 1 ? "" : "s"} need attention in {data.section.label}</p></div>
        {data.students.length === 0 ? <p className="text-sm text-green-700">No student needs attention right now.</p> : (
          <div className="rounded-xl border border-gray-200 bg-white divide-y divide-gray-100">
            {data.students.map((s: any) => (
              <div key={s.id} className="px-3 py-2.5">
                <p className="text-sm font-semibold text-gray-900">{s.name} <span className="text-xs font-normal text-gray-400">Roll {s.roll || "—"} • SR {s.admissionNo || "—"}</span></p>
                <ul className="mt-0.5 space-y-0.5">{s.reasons.map((r: any) => <li key={r.code} className="text-xs text-red-700">• {r.text}</li>)}</ul>
              </div>
            ))}
          </div>
        )}
        <Rules rules={data.rules} />
      </>)}

      {/* 4. LESSON PLAN */}
      {data && tab === "lessons" && (<>
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <Stat label="Completed" value={val(data.summary.donePercent)} sub={`${data.summary.done} of ${data.summary.total} topics`} />
          <Stat label="Planned by today" value={val(data.summary.duePercent)} sub={`${data.summary.due} topics`} />
          <Stat label="Behind schedule" value={data.summary.behind} sub="Date passed, not done" bad={data.summary.behind > 0} />
        </div>
        <div className={card}>
          <p className="text-sm font-bold text-gray-800 mb-2">Add topic</p>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            <input className={input} placeholder="Subject" value={lForm.subject} onChange={(e) => setLForm({ ...lForm, subject: e.target.value })} />
            <input className={`${input} col-span-2`} placeholder="Chapter / topic" value={lForm.topic} onChange={(e) => setLForm({ ...lForm, topic: e.target.value })} />
            <input type="date" className={input} value={lForm.plannedDate} onChange={(e) => setLForm({ ...lForm, plannedDate: e.target.value })} />
          </div>
          <button disabled={busy || !lForm.subject.trim() || !lForm.topic.trim()} className={`${btn} mt-2`} onClick={async () => { await saveItems("lessons", [...data.items, { ...lForm, done: false }], "Topic added"); setLForm({ ...lForm, topic: "" }); }}>Add topic</button>
        </div>
        <div className={card}>
          {data.items.length === 0 ? <p className="text-sm text-gray-500">No topics yet. Add your chapters with a planned date to track syllabus progress.</p> : (
            <>
              <select className={`${input} mb-2 max-w-xs`} value={filterSubject} onChange={(e) => setFilterSubject(e.target.value)}>
                <option value="">All subjects</option>
                {Array.from(new Set<string>(data.items.map((i: any) => i.subject))).map((s) => <option key={s}>{s}</option>)}
              </select>
              <div className="divide-y divide-gray-100">
                {data.items.filter((i: any) => !filterSubject || i.subject === filterSubject).map((i: any) => {
                  const late = !i.done && i.plannedDate && i.plannedDate < new Date().toISOString().slice(0, 10);
                  return (
                    <div key={i.id} className="py-1.5 flex items-center gap-2 text-sm">
                      <input type="checkbox" checked={i.done} disabled={busy} onChange={() => saveItems("lessons", data.items.map((x: any) => (x.id === i.id ? { ...x, done: !x.done, doneAt: !x.done ? new Date().toISOString() : null } : x)), i.done ? "Marked pending" : "Marked done")} />
                      <span className="min-w-0 flex-1"><span className={i.done ? "line-through text-gray-400" : "text-gray-900"}>{i.topic}</span><span className="block text-[11px] text-gray-500">{i.subject}{i.plannedDate ? ` • planned ${new Date(i.plannedDate).toLocaleDateString("en-IN")}` : ""}{late ? " • behind" : ""}</span></span>
                      <button title="Delete" disabled={busy} onClick={() => window.confirm("Delete this topic?") && saveItems("lessons", data.items.filter((x: any) => x.id !== i.id), "Deleted")} className="text-red-500"><Trash2 size={14} /></button>
                    </div>
                  );
                })}
              </div>
            </>
          )}
        </div>
        <Rules rules={data.rules} />
      </>)}

      {/* 5. RESOURCES */}
      {data && tab === "resources" && (<>
        <div className={card}>
          <p className="text-sm font-bold text-gray-800 mb-2">Add teaching material</p>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            <select className={input} value={rForm.kind} onChange={(e) => setRForm({ ...rForm, kind: e.target.value })}><option value="link">Web link (Drive, PDF, video)</option><option value="note">Note</option></select>
            <input className={`${input} sm:col-span-2`} placeholder="Title" value={rForm.title} onChange={(e) => setRForm({ ...rForm, title: e.target.value })} />
            <input className={input} placeholder="Subject" value={rForm.subject} onChange={(e) => setRForm({ ...rForm, subject: e.target.value })} />
            {rForm.kind === "link"
              ? <input className={`${input} col-span-2 sm:col-span-4`} placeholder="https://…" value={rForm.url} onChange={(e) => setRForm({ ...rForm, url: e.target.value })} />
              : <textarea className={`${input} col-span-2 sm:col-span-4`} rows={3} placeholder="Write your note" value={rForm.note} onChange={(e) => setRForm({ ...rForm, note: e.target.value })} />}
          </div>
          <button disabled={busy || !rForm.title.trim() || (rForm.kind === "link" ? !/^https?:\/\//i.test(rForm.url.trim()) : !rForm.note.trim())} className={`${btn} mt-2`}
            onClick={async () => { await saveItems("resources", [{ ...rForm, createdAt: new Date().toISOString() }, ...data.items], "Saved"); setRForm({ ...rForm, title: "", url: "", note: "" }); }}>Save</button>
        </div>
        <div className="rounded-xl border border-gray-200 bg-white divide-y divide-gray-100">
          {data.items.length === 0 && <p className="p-3 text-sm text-gray-500">Nothing saved yet.</p>}
          {data.items.map((i: any) => (
            <div key={i.id} className="px-3 py-2 flex items-start justify-between gap-2">
              <div className="min-w-0">
                <p className="text-sm font-semibold text-gray-900 truncate">{i.title}</p>
                <p className="text-[11px] text-gray-500">{i.subject || "General"} • {i.kind === "link" ? "Link" : "Note"}</p>
                {i.kind === "note" && <p className="text-xs text-gray-700 mt-0.5 whitespace-pre-wrap">{i.note}</p>}
              </div>
              <div className="flex items-center gap-2 flex-none">
                {i.kind === "link" && <a href={i.url} target="_blank" rel="noopener noreferrer" className="text-indigo-700" title="Open"><ExternalLink size={15} /></a>}
                <button title="Delete" disabled={busy} onClick={() => window.confirm("Delete this item?") && saveItems("resources", data.items.filter((x: any) => x.id !== i.id), "Deleted")} className="text-red-500"><Trash2 size={14} /></button>
              </div>
            </div>
          ))}
        </div>
        <p className="text-xs text-gray-500">Only web links and notes are saved. Files are not uploaded here; keep them in Drive/YouTube and paste the link.</p>
      </>)}
    </div>
  );
}
