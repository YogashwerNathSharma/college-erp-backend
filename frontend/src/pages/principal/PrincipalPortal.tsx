//////////////////////////////////////////////////////
// PRINCIPAL PORTAL
// The menu is built from the permissions the school ADMIN gives this
// principal on Settings -> Roles & Permissions (GET /api/permissions/my).
// Data comes from /api/principal/*, which checks the same permissions
// on the server, so hiding a menu here is never the only protection.
//////////////////////////////////////////////////////
import React, { useEffect, useMemo, useState } from "react";
import axios from "axios";
import toast from "react-hot-toast";
import {
  FiHome, FiUsers, FiUserCheck, FiCheckSquare, FiDollarSign, FiInbox,
  FiLogOut, FiMenu, FiX, FiLock, FiSearch, FiRefreshCw, FiAward, FiSun, FiMoon,
} from "react-icons/fi";
import { getFullUrl } from "../../utils/url";
import { useAcademicYear } from "../../context/AcademicYearContext";
import { useThemeContext } from "../../context/ThemeContext";

type Perms = Record<string, any>;
type TabId = "dashboard" | "students" | "teachers" | "attendance" | "results" | "fees" | "leaves";

const TABS: { id: TabId; label: string; icon: React.ElementType; perm?: string }[] = [
  { id: "dashboard", label: "Dashboard", icon: FiHome },
  { id: "students", label: "Students", icon: FiUsers, perm: "canViewStudents" },
  { id: "teachers", label: "Teachers", icon: FiUserCheck },
  { id: "attendance", label: "Attendance", icon: FiCheckSquare, perm: "canViewAttendance" },
  { id: "results", label: "Results", icon: FiAward, perm: "canViewResults" },
  { id: "fees", label: "Fees", icon: FiDollarSign, perm: "canViewFees" },
  { id: "leaves", label: "Leave Requests", icon: FiInbox, perm: "canViewLeave" },
];

const POWER_LABELS: [string, string][] = [
  ["canViewStudents", "View students"], ["canEditStudents", "Edit students"],
  ["canViewAttendance", "View attendance"], ["canMarkAttendance", "Mark attendance"],
  ["canViewResults", "View results"], ["canEnterMarks", "Enter marks"],
  ["canViewFees", "View fees"], ["canCollectFees", "Collect fees"],
  ["canViewTimetable", "Timetable"], ["canManageTimetable", "Manage timetable"],
  ["canViewLeave", "View leave"], ["canApproveLeave", "Approve leave"],
  ["canViewReports", "Reports"], ["canManageLibrary", "Library"], ["canViewSalary", "Salary"],
];

const money = (n: number) => `₹${Math.round(n || 0).toLocaleString("en-IN")}`;
const fmtDate = (d?: string) => (d ? new Date(d).toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" }) : "-");

function useApi() {
  const { selectedAcademicYearId } = useAcademicYear();
  return useMemo(() => {
    const cfg = (params?: any) => ({
      headers: {
        Authorization: `Bearer ${localStorage.getItem("token") || ""}`,
        ...(selectedAcademicYearId ? { "x-academic-year-id": selectedAcademicYearId } : {}),
      },
      params: { ...(selectedAcademicYearId ? { academicYearId: selectedAcademicYearId } : {}), ...(params || {}) },
    });
    return {
      yearId: selectedAcademicYearId,
      get: (url: string, params?: any) => axios.get(getFullUrl(url), cfg(params)).then((r) => r.data?.data),
      put: (url: string, body: any) => axios.put(getFullUrl(url), body, cfg()).then((r) => r.data?.data),
    };
  }, [selectedAcademicYearId]);
}

const Card = ({ children, className = "" }: { children: React.ReactNode; className?: string }) => (
  <div className={`bg-white rounded-xl border border-gray-200 ${className}`}>{children}</div>
);
const Loading = () => <div className="py-16 text-center text-gray-400 text-sm">Loading...</div>;
const Empty = ({ text }: { text: string }) => <div className="py-12 text-center text-gray-400 text-sm">{text}</div>;
const errMsg = (e: any) => e?.response?.data?.message || e?.message || "Failed to load";

// ───────────────────────── Dashboard
function DashboardTab({ perms, name }: { perms: Perms; name: string }) {
  const api = useApi();
  const [d, setD] = useState<any>(null);
  useEffect(() => { api.get("/api/principal/overview").then(setD).catch((e) => toast.error(errMsg(e))); }, [api]);
  const stats = d ? [
    { label: "Students", value: d.students, color: "bg-blue-500" },
    { label: "Teachers", value: d.teachers, color: "bg-green-500" },
    { label: "Classes / Sections", value: `${d.classes} / ${d.sections}`, color: "bg-purple-500" },
    { label: "Sections with Class Teacher", value: `${d.sectionsWithClassTeacher} / ${d.sections}`, color: "bg-indigo-500" },
    ...(perms.canViewAttendance ? [{ label: "Today Present / Absent", value: `${d.attendanceToday.present} / ${d.attendanceToday.absent}`, color: "bg-teal-500" }] : []),
    ...(perms.canViewLeave ? [{ label: "Pending Leave", value: d.pendingLeaves, color: "bg-amber-500" }] : []),
  ] : [];
  return (
    <div className="space-y-6">
      <div className="bg-gradient-to-r from-indigo-600 to-purple-600 rounded-2xl p-4 sm:p-6 text-white">
        <h2 className="text-xl sm:text-2xl font-bold">Welcome, {name || "Principal"} 👋</h2>
        <p className="mt-1 text-indigo-100">Your complete school overview in one place.</p>
      </div>
      {!d ? <Loading /> : (
        <div className="grid grid-cols-2 lg:grid-cols-3 gap-3 sm:gap-4">
          {stats.map((s) => (
            <Card key={s.label} className="p-3 sm:p-5 flex items-center gap-3 sm:gap-4">
              <div className={`w-3 h-12 rounded-full ${s.color}`} />
              <div className="min-w-0"><p className="text-lg sm:text-2xl font-bold text-gray-800">{s.value}</p><p className="text-xs sm:text-sm text-gray-500 leading-tight">{s.label}</p></div>
            </Card>
          ))}
        </div>
      )}
      <Card className="p-5">
        <h3 className="font-semibold text-gray-800 mb-3">Your permissions (granted by Admin)</h3>
        <div className="flex flex-wrap gap-2">
          {POWER_LABELS.map(([k, label]) => (
            <span key={k} className={`text-xs px-2.5 py-1 rounded-full border ${perms[k] ? "bg-green-50 border-green-200 text-green-700" : "bg-gray-50 border-gray-200 text-gray-400 line-through"}`}>{label}</span>
          ))}
        </div>
        <p className="text-xs text-gray-400 mt-3">Need more access? Ask the school admin to enable it in Settings → Roles & Permissions.</p>
      </Card>
    </div>
  );
}

// ───────────────────────── Students
function StudentsTab() {
  const api = useApi();
  const [meta, setMeta] = useState<any>({ classes: [], sections: [] });
  const [classId, setClassId] = useState(""); const [sectionId, setSectionId] = useState("");
  const [search, setSearch] = useState(""); const [page, setPage] = useState(1);
  const [data, setData] = useState<any>(null);
  useEffect(() => { api.get("/api/principal/classes").then(setMeta).catch(() => null); }, [api]);
  const load = () => { setData(null); api.get("/api/principal/students", { classId, sectionId, search, page, limit: 50 }).then(setData).catch((e) => { toast.error(errMsg(e)); setData({ rows: [], meta: { total: 0, totalPages: 1 } }); }); };
  useEffect(load, [api, classId, sectionId, page]);
  const secs = meta.sections.filter((s: any) => !classId || s.classId === classId);
  return (
    <Card>
      <div className="p-3 sm:p-4 grid grid-cols-2 sm:flex sm:flex-wrap gap-2 border-b border-gray-100">
        <select value={classId} onChange={(e) => { setClassId(e.target.value); setSectionId(""); setPage(1); }} className="border rounded-lg px-3 py-2 text-sm w-full sm:w-auto bg-white">
          <option value="">All classes</option>{meta.classes.map((c: any) => <option key={c.id} value={c.id}>{c.name}</option>)}
        </select>
        <select value={sectionId} onChange={(e) => { setSectionId(e.target.value); setPage(1); }} className="border rounded-lg px-3 py-2 text-sm w-full sm:w-auto bg-white">
          <option value="">All sections</option>{secs.map((s: any) => <option key={s.id} value={s.id}>{s.name}</option>)}
        </select>
        <form onSubmit={(e) => { e.preventDefault(); setPage(1); load(); }} className="col-span-2 flex gap-2 flex-1 sm:min-w-[220px]">
          <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Name / Admission No / Father" className="border rounded-lg px-3 py-2 text-sm flex-1" />
          <button className="px-3 py-2 bg-indigo-600 text-white rounded-lg text-sm"><FiSearch /></button>
        </form>
      </div>
      {!data ? <Loading /> : !data.rows.length ? <Empty text="No students found" /> : (
        <div>
          <div className="md:hidden divide-y divide-gray-100">{data.rows.map((r: any) => { const ph = r.student?.fatherPhone || r.student?.phone; return (
            <div key={r.id} className="p-3">
              <div className="flex justify-between gap-2"><p className="font-medium text-gray-800">{`${r.student?.firstName || ""} ${r.student?.lastName || ""}`.trim()}</p>
                <span className="text-xs px-2 py-0.5 rounded bg-indigo-50 text-indigo-700 whitespace-nowrap h-fit">{r.class?.name} - {r.section?.name}</span></div>
              <p className="text-xs text-gray-500 mt-1">Adm: {r.student?.admissionNo || "-"} · Roll: {r.rollNumber || "-"}</p>
              <p className="text-xs text-gray-500">Father: {r.student?.fatherName || "-"}</p>
              {ph && <a href={`tel:${ph}`} className="inline-block mt-1 text-xs text-indigo-600">📞 {ph}</a>}
            </div>); })}</div>
          <div className="hidden md:block overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-gray-50 text-gray-500 text-xs uppercase"><tr>
              <th className="px-3 py-2 text-left">#</th><th className="px-3 py-2 text-left">Adm No</th><th className="px-3 py-2 text-left">Name</th>
              <th className="px-3 py-2 text-left">Class</th><th className="px-3 py-2 text-left">Roll</th><th className="px-3 py-2 text-left">Father</th><th className="px-3 py-2 text-left">Phone</th>
            </tr></thead>
            <tbody>{data.rows.map((r: any, i: number) => (
              <tr key={r.id} className="border-t border-gray-100">
                <td className="px-3 py-2 text-gray-400">{(data.meta.page - 1) * data.meta.limit + i + 1}</td>
                <td className="px-3 py-2">{r.student?.admissionNo}</td>
                <td className="px-3 py-2 font-medium">{`${r.student?.firstName || ""} ${r.student?.lastName || ""}`.trim()}</td>
                <td className="px-3 py-2">{r.class?.name} - {r.section?.name}</td>
                <td className="px-3 py-2">{r.rollNumber || "-"}</td>
                <td className="px-3 py-2">{r.student?.fatherName || "-"}</td>
                <td className="px-3 py-2">{r.student?.fatherPhone || r.student?.phone || "-"}</td>
              </tr>))}</tbody>
          </table></div>
          <div className="p-3 flex flex-wrap gap-2 items-center justify-between text-sm text-gray-500 border-t border-gray-100">
            <span>Total: {data.meta.total}</span>
            <div className="flex gap-2 items-center">
              <button disabled={page <= 1} onClick={() => setPage(page - 1)} className="px-3 py-1.5 border rounded disabled:opacity-40">Prev</button>
              <span>{page} / {data.meta.totalPages || 1}</span>
              <button disabled={page >= (data.meta.totalPages || 1)} onClick={() => setPage(page + 1)} className="px-3 py-1.5 border rounded disabled:opacity-40">Next</button>
            </div>
          </div>
        </div>
      )}
    </Card>
  );
}

// ───────────────────────── Teachers
function TeachersTab() {
  const api = useApi();
  const [rows, setRows] = useState<any[] | null>(null); const [q, setQ] = useState("");
  useEffect(() => { api.get("/api/principal/teachers").then(setRows).catch((e) => { toast.error(errMsg(e)); setRows([]); }); }, [api]);
  const list = (rows || []).filter((t) => !q || `${t.name} ${t.email} ${t.employeeId}`.toLowerCase().includes(q.toLowerCase()));
  return (
    <Card>
      <div className="p-4 border-b border-gray-100"><input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search teacher" className="border rounded-lg px-3 py-2 text-sm w-full sm:w-72" /></div>
      {!rows ? <Loading /> : !list.length ? <Empty text="No teachers found" /> : (<>
        <div className="md:hidden divide-y divide-gray-100">{list.map((t) => (
          <div key={t.id} className="p-3">
            <div className="flex justify-between gap-2"><p className="font-medium text-gray-800">{t.name}</p>
              {t.classTeacherOf && <span className="text-xs px-2 py-0.5 rounded bg-indigo-50 text-indigo-700 whitespace-nowrap h-fit">CT: {t.classTeacherOf}</span>}</div>
            <p className="text-xs text-gray-500 break-all">{t.email}</p>
            <p className="text-xs text-gray-500">Classes: {t.classes.join(", ") || "-"}</p>
            {t.phone && <a href={`tel:${t.phone}`} className="inline-block mt-1 text-xs text-indigo-600">📞 {t.phone}</a>}
          </div>))}</div>
        <div className="hidden md:block overflow-x-auto"><table className="w-full text-sm">
          <thead className="bg-gray-50 text-gray-500 text-xs uppercase"><tr>
            <th className="px-3 py-2 text-left">#</th><th className="px-3 py-2 text-left">Name</th><th className="px-3 py-2 text-left">Login ID</th>
            <th className="px-3 py-2 text-left">Phone</th><th className="px-3 py-2 text-left">Classes</th><th className="px-3 py-2 text-left">Class Teacher of</th>
          </tr></thead>
          <tbody>{list.map((t, i) => (
            <tr key={t.id} className="border-t border-gray-100">
              <td className="px-3 py-2 text-gray-400">{i + 1}</td><td className="px-3 py-2 font-medium">{t.name}</td>
              <td className="px-3 py-2 text-gray-500">{t.email}</td><td className="px-3 py-2">{t.phone || "-"}</td>
              <td className="px-3 py-2">{t.classes.join(", ") || "-"}</td>
              <td className="px-3 py-2">{t.classTeacherOf ? <span className="px-2 py-0.5 rounded bg-indigo-50 text-indigo-700 text-xs">{t.classTeacherOf}</span> : "-"}</td>
            </tr>))}</tbody>
        </table></div></>
      )}
    </Card>
  );
}

// ───────────────────────── Attendance
function AttendanceTab() {
  const api = useApi();
  const [date, setDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [rows, setRows] = useState<any[] | null>(null);
  useEffect(() => { setRows(null); api.get("/api/principal/attendance", { date }).then(setRows).catch((e) => { toast.error(errMsg(e)); setRows([]); }); }, [api, date]);
  const tot = (rows || []).reduce((a, r) => ({ s: a.s + r.strength, p: a.p + r.present, ab: a.ab + r.absent, m: a.m + (r.marked ? 1 : 0) }), { s: 0, p: 0, ab: 0, m: 0 });
  return (
    <Card>
      <div className="p-4 flex flex-wrap items-center gap-3 border-b border-gray-100">
        <input type="date" value={date} onChange={(e) => setDate(e.target.value)} className="border rounded-lg px-3 py-2 text-sm w-full sm:w-auto bg-white" />
        {rows && <span className="text-xs sm:text-sm text-gray-600">Strength {tot.s} · Present {tot.p} · Absent {tot.ab} · Marked: {tot.m}/{rows.length} sections</span>}
      </div>
      {!rows ? <Loading /> : !rows.length ? <Empty text="No sections found" /> : (<>
        <div className="md:hidden p-3 grid grid-cols-1 gap-2">{rows.map((r) => (
          <div key={r.sectionId} className="rounded-lg border border-gray-200 p-3">
            <div className="flex justify-between items-center"><p className="font-medium text-gray-800">{r.label}</p>
              {r.marked ? <span className="text-xs text-green-700">Marked</span> : <span className="text-xs text-amber-600">Not marked</span>}</div>
            <div className="grid grid-cols-4 text-center mt-2 text-xs">
              <div><p className="font-semibold text-gray-800">{r.strength}</p><p className="text-gray-400">Total</p></div>
              <div><p className="font-semibold text-green-700">{r.present}</p><p className="text-gray-400">Present</p></div>
              <div><p className="font-semibold text-red-600">{r.absent}</p><p className="text-gray-400">Absent</p></div>
              <div><p className="font-semibold text-gray-700">{r.leave}</p><p className="text-gray-400">Leave</p></div>
            </div>
          </div>))}</div>
        <div className="hidden md:block overflow-x-auto"><table className="w-full text-sm">
          <thead className="bg-gray-50 text-gray-500 text-xs uppercase"><tr>
            <th className="px-3 py-2 text-left">Section</th><th className="px-3 py-2 text-right">Strength</th><th className="px-3 py-2 text-right">Present</th>
            <th className="px-3 py-2 text-right">Absent</th><th className="px-3 py-2 text-right">Leave</th><th className="px-3 py-2 text-left">Status</th>
          </tr></thead>
          <tbody>{rows.map((r) => (
            <tr key={r.sectionId} className="border-t border-gray-100">
              <td className="px-3 py-2 font-medium">{r.label}</td><td className="px-3 py-2 text-right">{r.strength}</td>
              <td className="px-3 py-2 text-right text-green-700">{r.present}</td><td className="px-3 py-2 text-right text-red-600">{r.absent}</td>
              <td className="px-3 py-2 text-right">{r.leave}</td>
              <td className="px-3 py-2">{r.marked ? <span className="text-xs text-green-700">Marked</span> : <span className="text-xs text-amber-600">Not marked</span>}</td>
            </tr>))}</tbody>
        </table></div></>
      )}
    </Card>
  );
}

// ───────────────────────── Results
function ResultsTab() {
  const api = useApi();
  const [meta, setMeta] = useState<any>({ classes: [], sections: [] });
  const [classId, setClassId] = useState(""); const [sectionId, setSectionId] = useState("");
  const [exams, setExams] = useState<any[]>([]); const [examId, setExamId] = useState("");
  const [d, setD] = useState<any>(null); const [loading, setLoading] = useState(false);
  const [view, setView] = useState<"students" | "subjects">("students");
  useEffect(() => { api.get("/api/principal/classes").then(setMeta).catch(() => null); }, [api]);
  useEffect(() => {
    setExamId(""); setD(null); setExams([]);
    if (!classId) return;
    api.get("/api/principal/exams", { classId }).then((x) => setExams(x || [])).catch((e) => toast.error(errMsg(e)));
  }, [api, classId]);
  useEffect(() => {
    if (!examId) { setD(null); return; }
    setLoading(true);
    api.get("/api/principal/results", { examId, sectionId }).then(setD).catch((e) => { toast.error(errMsg(e)); setD(null); }).finally(() => setLoading(false));
  }, [api, examId, sectionId]);
  const secs = meta.sections.filter((x: any) => x.classId === classId);
  const badge = (r: string) => r === "PASS" ? "bg-green-50 text-green-700" : r === "FAIL" ? "bg-red-50 text-red-600" : "bg-gray-100 text-gray-500";
  const label = (r: string) => r === "NOT_ENTERED" ? "Not entered" : r;
  return (
    <div className="space-y-4">
      <Card className="p-3 sm:p-4 grid grid-cols-2 sm:flex sm:flex-wrap gap-2">
        <select value={classId} onChange={(e) => { setClassId(e.target.value); setSectionId(""); }} className="border rounded-lg px-3 py-2 text-sm w-full sm:w-auto bg-white">
          <option value="">Select class</option>{meta.classes.map((c: any) => <option key={c.id} value={c.id}>{c.name}</option>)}
        </select>
        <select value={sectionId} onChange={(e) => setSectionId(e.target.value)} disabled={!classId} className="border rounded-lg px-3 py-2 text-sm w-full sm:w-auto bg-white">
          <option value="">All sections</option>{secs.map((x: any) => <option key={x.id} value={x.id}>{x.name}</option>)}
        </select>
        <select value={examId} onChange={(e) => setExamId(e.target.value)} disabled={!classId} className="col-span-2 border rounded-lg px-3 py-2 text-sm w-full sm:w-auto bg-white">
          <option value="">{classId ? (exams.length ? "Select exam" : "No exams for this class") : "Select a class first"}</option>
          {exams.map((x: any) => <option key={x.id} value={x.id}>{x.name}{x.isPublished ? "" : " (unpublished)"}</option>)}
        </select>
      </Card>
      {!examId ? <Card><Empty text="Select a class and exam" /></Card> : loading || !d ? <Card><Loading /></Card> : (<>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          {[["Appeared", `${d.summary.appeared} / ${d.summary.strength}`], ["Pass", `${d.summary.passed} (${d.summary.passPercent}%)`], ["Fail", d.summary.failed], ["Class Average", `${d.summary.average}%`]].map(([k, v]) => (
            <Card key={k as string} className="p-3 sm:p-4"><p className="text-xs text-gray-500">{k}</p><p className="text-lg sm:text-xl font-bold text-gray-800">{v}</p></Card>))}
        </div>
        {d.summary.notEntered > 0 && <p className="text-xs text-amber-600">{d.summary.notEntered} students have no marks entered yet.</p>}
        {d.toppers.length > 0 && (
          <Card className="p-4">
            <h3 className="font-semibold text-gray-800 mb-2">🏆 Toppers</h3>
            <div className="space-y-1.5">{d.toppers.map((t: any) => (
              <div key={t.studentId} className="flex items-center justify-between text-sm gap-2">
                <span className="truncate"><b className="text-indigo-600 mr-2">#{t.rank}</b>{t.name} <span className="text-gray-400 text-xs">({t.section})</span></span>
                <span className="font-semibold whitespace-nowrap">{t.percentage}%</span>
              </div>))}</div>
          </Card>
        )}
        <Card>
          <div className="p-3 flex gap-2 border-b border-gray-100">
            {(["students", "subjects"] as const).map((v) => (
              <button key={v} onClick={() => setView(v)} className={`px-3 py-1.5 rounded-lg text-sm border ${view === v ? "bg-indigo-600 text-white border-indigo-600" : "border-gray-200 text-gray-600"}`}>{v === "students" ? "Student-wise" : "Subject-wise"}</button>))}
          </div>
          {view === "students" ? (!d.students.length ? <Empty text="No students found" /> : (<>
            <div className="md:hidden divide-y divide-gray-100">{d.students.map((x: any) => (
              <div key={x.studentId} className="p-3">
                <div className="flex justify-between gap-2"><p className="font-medium text-gray-800">{x.rank ? <span className="text-indigo-600 mr-1">#{x.rank}</span> : null}{x.name}</p>
                  <span className={`text-xs px-2 py-0.5 rounded h-fit ${badge(x.result)}`}>{label(x.result)}</span></div>
                <p className="text-xs text-gray-500">Sec {x.section} · Adm {x.admissionNo || "-"} · Roll {x.rollNumber || "-"}</p>
                {x.appeared && <p className="text-sm mt-1">{x.total} / {x.max} · <b>{x.percentage}%</b></p>}
                {x.failedIn.length > 0 && <p className="text-xs text-red-600">Fail: {x.failedIn.join(", ")}</p>}
              </div>))}</div>
            <div className="hidden md:block overflow-x-auto"><table className="w-full text-sm">
              <thead className="bg-gray-50 text-gray-500 text-xs uppercase"><tr>
                <th className="px-3 py-2 text-left">Rank</th><th className="px-3 py-2 text-left">Name</th><th className="px-3 py-2 text-left">Sec</th><th className="px-3 py-2 text-left">Roll</th>
                <th className="px-3 py-2 text-right">Marks</th><th className="px-3 py-2 text-right">%</th><th className="px-3 py-2 text-left">Result</th><th className="px-3 py-2 text-left">Fail in</th>
              </tr></thead>
              <tbody>{d.students.map((x: any) => (
                <tr key={x.studentId} className="border-t border-gray-100">
                  <td className="px-3 py-2 text-indigo-600 font-semibold">{x.rank || "-"}</td><td className="px-3 py-2 font-medium">{x.name}</td>
                  <td className="px-3 py-2">{x.section}</td><td className="px-3 py-2">{x.rollNumber || "-"}</td>
                  <td className="px-3 py-2 text-right">{x.appeared ? `${x.total} / ${x.max}` : "-"}</td><td className="px-3 py-2 text-right">{x.appeared ? x.percentage : "-"}</td>
                  <td className="px-3 py-2"><span className={`text-xs px-2 py-0.5 rounded ${badge(x.result)}`}>{label(x.result)}</span></td>
                  <td className="px-3 py-2 text-xs text-red-600">{x.failedIn.join(", ")}</td>
                </tr>))}</tbody>
            </table></div></>)
          ) : (!d.subjectWise.length ? <Empty text="No marks entered yet" /> : (<>
            <div className="md:hidden divide-y divide-gray-100">{d.subjectWise.map((x: any) => (
              <div key={x.subjectId} className="p-3">
                <div className="flex justify-between"><p className="font-medium text-gray-800">{x.subject}</p><span className="text-sm font-semibold">{x.average}%</span></div>
                <p className="text-xs text-gray-500">Pass {x.passCount}/{x.appeared} ({x.passPercent}%) · Highest {x.highest}/{x.maxMarks} {x.topper ? `– ${x.topper}` : ""}</p>
              </div>))}</div>
            <div className="hidden md:block overflow-x-auto"><table className="w-full text-sm">
              <thead className="bg-gray-50 text-gray-500 text-xs uppercase"><tr>
                <th className="px-3 py-2 text-left">Subject</th><th className="px-3 py-2 text-right">Average %</th><th className="px-3 py-2 text-right">Pass</th>
                <th className="px-3 py-2 text-right">Pass %</th><th className="px-3 py-2 text-right">Highest</th><th className="px-3 py-2 text-left">Topper</th>
              </tr></thead>
              <tbody>{d.subjectWise.map((x: any) => (
                <tr key={x.subjectId} className="border-t border-gray-100">
                  <td className="px-3 py-2 font-medium">{x.subject}</td><td className="px-3 py-2 text-right">{x.average}</td>
                  <td className="px-3 py-2 text-right">{x.passCount} / {x.appeared}</td><td className="px-3 py-2 text-right">{x.passPercent}</td>
                  <td className="px-3 py-2 text-right">{x.highest} / {x.maxMarks}</td><td className="px-3 py-2">{x.topper || "-"}</td>
                </tr>))}</tbody>
            </table></div></>))}
        </Card>
      </>)}
    </div>
  );
}

// ───────────────────────── Fees
function FeesTab() {
  const api = useApi();
  const [d, setD] = useState<any>(null);
  useEffect(() => { api.get("/api/principal/fees").then(setD).catch((e) => toast.error(errMsg(e))); }, [api]);
  if (!d) return <Loading />;
  const items = [
    { label: "Today's collection", value: money(d.today.amount), sub: `${d.today.receipts} receipts` },
    { label: "This month", value: money(d.month.amount), sub: `${d.month.receipts} receipts` },
    { label: "Pending dues", value: money(d.pending.amount), sub: `${d.pending.count} fee entries` },
  ];
  return (
    <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
      {items.map((x) => <Card key={x.label} className="p-5"><p className="text-sm text-gray-500">{x.label}</p><p className="text-2xl font-bold text-gray-800 mt-1">{x.value}</p><p className="text-xs text-gray-400">{x.sub}</p></Card>)}
    </div>
  );
}

// ───────────────────────── Leaves
function LeavesTab({ canApprove }: { canApprove: boolean }) {
  const api = useApi();
  const [status, setStatus] = useState("PENDING"); const [rows, setRows] = useState<any[] | null>(null); const [busy, setBusy] = useState("");
  const load = () => { setRows(null); api.get("/api/principal/leaves", { status }).then(setRows).catch((e) => { toast.error(errMsg(e)); setRows([]); }); };
  useEffect(load, [api, status]);
  const act = async (id: string, s: "APPROVED" | "REJECTED") => {
    const remarks = s === "REJECTED" ? window.prompt("Reason for rejection (optional)") || "" : "";
    setBusy(id);
    try { await api.put(`/api/principal/leaves/${id}`, { status: s, remarks }); toast.success(s === "APPROVED" ? "Leave approved" : "Leave rejected"); load(); }
    catch (e) { toast.error(errMsg(e)); } finally { setBusy(""); }
  };
  return (
    <Card>
      <div className="p-3 sm:p-4 flex gap-2 border-b border-gray-100 overflow-x-auto">
        {["PENDING", "APPROVED", "REJECTED", "ALL"].map((s) => (
          <button key={s} onClick={() => setStatus(s)} className={`shrink-0 px-3 py-1.5 rounded-lg text-sm border ${status === s ? "bg-indigo-600 text-white border-indigo-600" : "border-gray-200 text-gray-600"}`}>{s}</button>
        ))}
        <button onClick={load} className="ml-auto p-2 text-gray-500"><FiRefreshCw /></button>
      </div>
      {!rows ? <Loading /> : !rows.length ? <Empty text="No leave requests" /> : (<>
        <div className="md:hidden divide-y divide-gray-100">{rows.map((l) => (
          <div key={l.id} className="p-3 space-y-1">
            <div className="flex justify-between gap-2"><div><p className="font-medium text-gray-800">{l.applicant}</p><p className="text-xs text-gray-400">{l.applicantType} · {l.leaveType}</p></div>
              <span className="text-xs text-gray-600 h-fit">{l.status}</span></div>
            <p className="text-xs text-gray-600">{fmtDate(l.startDate)} – {fmtDate(l.endDate)}{l.days ? ` (${l.days}d)` : ""}</p>
            <p className="text-sm text-gray-700">{l.reason}</p>
            {canApprove && l.status === "PENDING" && (<div className="flex gap-2 pt-1">
              <button disabled={busy === l.id} onClick={() => act(l.id, "APPROVED")} className="flex-1 py-2 rounded-lg bg-green-600 text-white text-sm disabled:opacity-40">Approve</button>
              <button disabled={busy === l.id} onClick={() => act(l.id, "REJECTED")} className="flex-1 py-2 rounded-lg bg-red-600 text-white text-sm disabled:opacity-40">Reject</button>
            </div>)}
          </div>))}</div>
        <div className="hidden md:block overflow-x-auto"><table className="w-full text-sm">
          <thead className="bg-gray-50 text-gray-500 text-xs uppercase"><tr>
            <th className="px-3 py-2 text-left">Applicant</th><th className="px-3 py-2 text-left">Type</th><th className="px-3 py-2 text-left">Dates</th>
            <th className="px-3 py-2 text-left">Reason</th><th className="px-3 py-2 text-left">Status</th>{canApprove && <th className="px-3 py-2" />}
          </tr></thead>
          <tbody>{rows.map((l) => (
            <tr key={l.id} className="border-t border-gray-100">
              <td className="px-3 py-2"><p className="font-medium">{l.applicant}</p><p className="text-xs text-gray-400">{l.applicantType}</p></td>
              <td className="px-3 py-2">{l.leaveType}</td>
              <td className="px-3 py-2 whitespace-nowrap">{fmtDate(l.startDate)} – {fmtDate(l.endDate)}{l.days ? ` (${l.days}d)` : ""}</td>
              <td className="px-3 py-2 max-w-xs">{l.reason}</td>
              <td className="px-3 py-2 text-xs">{l.status}</td>
              {canApprove && <td className="px-3 py-2 whitespace-nowrap">{l.status === "PENDING" && (<>
                <button disabled={busy === l.id} onClick={() => act(l.id, "APPROVED")} className="px-2.5 py-1 rounded bg-green-600 text-white text-xs mr-1 disabled:opacity-40">Approve</button>
                <button disabled={busy === l.id} onClick={() => act(l.id, "REJECTED")} className="px-2.5 py-1 rounded bg-red-600 text-white text-xs disabled:opacity-40">Reject</button>
              </>)}</td>}
            </tr>))}</tbody>
        </table></div></>
      )}
      {!canApprove && <p className="px-4 pb-4 text-xs text-gray-400">You do not have permission to approve or reject leave.</p>}
    </Card>
  );
}

// ───────────────────────── Page
export default function PrincipalPortal() {
  const user = useMemo(() => { try { return JSON.parse(localStorage.getItem("user") || "null"); } catch { return null; } }, []);
  const [perms, setPerms] = useState<Perms | null>(null);
  const [tab, setTab] = useState<TabId>("dashboard");
  const [open, setOpen] = useState(false);
  const { darkMode, toggleDarkMode } = useThemeContext();

  useEffect(() => {
    axios.get(getFullUrl("/api/permissions/my"), { headers: { Authorization: `Bearer ${localStorage.getItem("token") || ""}` } })
      .then((r) => {
        const d = r.data?.data || {};
        // ADMIN preview: permissions === null means full access
        if (d.isAdmin || d.permissions === null) { const all: Perms = {}; POWER_LABELS.forEach(([k]) => (all[k] = true)); setPerms(all); }
        else setPerms(d);
      })
      .catch(() => { toast.error("Failed to load permissions"); setPerms({}); });
  }, []);

  const allowed = (id: TabId) => { const t = TABS.find((x) => x.id === id)!; return !t.perm || !!perms?.[t.perm]; };
  const tabs = TABS.filter((t) => allowed(t.id));
  const logout = () => { localStorage.removeItem("token"); localStorage.removeItem("user"); localStorage.removeItem("tenant"); window.location.href = "/"; };

  const body = () => {
    if (!perms) return <Loading />;
    if (!allowed(tab)) return <Card className="p-10 text-center text-gray-500"><FiLock className="mx-auto text-2xl mb-2" />You do not have permission to view this section.</Card>;
    switch (tab) {
      case "students": return <StudentsTab />;
      case "teachers": return <TeachersTab />;
      case "attendance": return <AttendanceTab />;
      case "results": return <ResultsTab />;
      case "fees": return <FeesTab />;
      case "leaves": return <LeavesTab canApprove={!!perms.canApproveLeave} />;
      default: return <DashboardTab perms={perms} name={user?.name} />;
    }
  };

  return (
    <div className="flex h-[100dvh] bg-gray-50 overflow-hidden">
      {open && <div className="fixed inset-0 bg-black/30 z-40 lg:hidden" onClick={() => setOpen(false)} />}
      <aside className={`fixed lg:static z-50 inset-y-0 left-0 w-64 bg-white border-r border-gray-200 flex flex-col transform transition-transform ${open ? "translate-x-0" : "-translate-x-full lg:translate-x-0"}`}>
        <div className="px-5 py-4 border-b border-gray-200 flex items-center justify-between">
          <div><p className="font-bold text-gray-800">Principal Portal</p><p className="text-xs text-gray-500 truncate">{user?.name}</p></div>
          <button className="lg:hidden" onClick={() => setOpen(false)}><FiX /></button>
        </div>
        <nav className="flex-1 p-3 space-y-1 overflow-y-auto">
          {tabs.map((t) => { const Icon = t.icon; const on = tab === t.id; return (
            <button key={t.id} onClick={() => { setTab(t.id); setOpen(false); }}
              className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium ${on ? "bg-indigo-50 text-indigo-700" : "text-gray-600 hover:bg-gray-50"}`}>
              <Icon className={on ? "text-indigo-600" : "text-gray-400"} />{t.label}
            </button>); })}
        </nav>
        <div className="p-3 border-t border-gray-200">
          <button onClick={toggleDarkMode} className="w-full flex items-center gap-3 px-3 py-2.5 mb-1 rounded-lg text-sm font-medium text-gray-600 hover:bg-gray-50">
            {darkMode ? <FiSun className="text-amber-400" /> : <FiMoon />}{darkMode ? "Light theme" : "Dark theme"}
          </button>
          <button onClick={logout} className="w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium text-red-600 hover:bg-red-50"><FiLogOut />Logout</button>
        </div>
      </aside>
      <main className="flex-1 min-w-0 overflow-y-auto pb-20 lg:pb-0">
        <header className="sticky top-0 z-30 bg-white border-b border-gray-200 px-4 py-3 flex items-center gap-3">
          <button className="lg:hidden p-2" onClick={() => setOpen(true)}><FiMenu /></button>
          <h1 className="font-semibold text-gray-800 truncate flex-1">{TABS.find((t) => t.id === tab)?.label}</h1>
          <button onClick={toggleDarkMode} title={darkMode ? "Switch to light theme" : "Switch to dark theme"}
            className="flex items-center gap-2 px-3 py-1.5 rounded-lg border border-gray-200 text-sm text-gray-600 hover:bg-gray-50">
            {darkMode ? <FiSun className="text-amber-400" /> : <FiMoon />}
            <span className="hidden sm:inline">{darkMode ? "Light" : "Dark"}</span>
          </button>
        </header>
        <div className="p-3 sm:p-6">{body()}</div>
      </main>
      {/* Mobile bottom navigation */}
      <nav className="lg:hidden fixed bottom-0 inset-x-0 z-30 bg-white border-t border-gray-200 flex" style={{ paddingBottom: "env(safe-area-inset-bottom)" }}>
        {(tabs.length > 5 ? tabs.slice(0, 4) : tabs).map((t) => { const Icon = t.icon; const on = tab === t.id; return (
          <button key={t.id} onClick={() => setTab(t.id)} className={`flex-1 flex flex-col items-center gap-0.5 py-2 text-[11px] ${on ? "text-indigo-600" : "text-gray-500"}`}>
            <Icon className="text-lg" /><span className="truncate max-w-full px-1">{t.label.split(" ")[0]}</span>
          </button>); })}
        {tabs.length > 5 && (
          <button onClick={() => setOpen(true)} className="flex-1 flex flex-col items-center gap-0.5 py-2 text-[11px] text-gray-500"><FiMenu className="text-lg" /><span>More</span></button>
        )}
      </nav>
    </div>
  );
}
