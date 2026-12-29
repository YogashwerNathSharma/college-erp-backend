import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useNavigate } from "react-router-dom";
import axios from "axios";
import {
  Users, UserPlus, BookOpen, CalendarClock, ClipboardCheck, Clock, Wallet, Star, FolderOpen, BarChart3, IdCard,
  RefreshCw, ChevronRight, AlertCircle, CheckCircle2, Cake, MessageCircle, Phone, Camera, Building2, History,
  BellRing, UserX, Repeat, Lightbulb,
} from "lucide-react";
import { getFullUrl } from "../../utils/url";
import { DashRoot } from "../../components/dashboard-kit/DashboardKit";
import { getMenuIndex } from "../../utils/menuIndex";
import { useAcademicYear } from "../../context/AcademicYearContext";

//////////////////////////////////////////////////////
// TEACHER DASHBOARD — same look as Student / Today Dashboard
// Data: GET /api/teacher/admin-overview (tenant-wide, same list as "All Teachers")
// Every card / row is clickable and opens the page where the work is done.
//////////////////////////////////////////////////////

type Tone = "orange" | "green" | "blue" | "red" | "purple" | "amber" | "teal" | "pink" | "indigo" | "cyan";
const tone: Record<Tone, { icon: string; text: string; bar: string }> = {
  orange: { icon: "text-orange-600 dark:text-orange-400", text: "text-orange-700 dark:text-orange-300", bar: "bg-orange-500" },
  green: { icon: "text-green-600 dark:text-green-400", text: "text-green-700 dark:text-green-300", bar: "bg-green-600" },
  blue: { icon: "text-blue-600 dark:text-blue-400", text: "text-blue-700 dark:text-blue-300", bar: "bg-blue-600" },
  red: { icon: "text-red-600 dark:text-red-400", text: "text-red-700 dark:text-red-300", bar: "bg-red-600" },
  purple: { icon: "text-violet-600 dark:text-violet-400", text: "text-violet-700 dark:text-violet-300", bar: "bg-violet-600" },
  amber: { icon: "text-amber-600 dark:text-amber-400", text: "text-amber-700 dark:text-amber-300", bar: "bg-amber-500" },
  teal: { icon: "text-teal-600 dark:text-teal-400", text: "text-teal-700 dark:text-teal-300", bar: "bg-teal-600" },
  pink: { icon: "text-pink-600 dark:text-pink-400", text: "text-pink-700 dark:text-pink-300", bar: "bg-pink-600" },
  indigo: { icon: "text-indigo-600 dark:text-indigo-400", text: "text-indigo-700 dark:text-indigo-300", bar: "bg-indigo-600" },
  cyan: { icon: "text-cyan-600 dark:text-cyan-400", text: "text-cyan-700 dark:text-cyan-300", bar: "bg-cyan-600" },
};
const kpiTint: Record<Tone, string> = {
  orange: "from-orange-50 via-white to-white border-orange-200 hover:border-orange-300 dark:from-orange-500/10 dark:via-slate-800 dark:to-slate-800 dark:border-orange-500/30",
  green: "from-emerald-50 via-white to-white border-emerald-200 hover:border-emerald-300 dark:from-emerald-500/10 dark:via-slate-800 dark:to-slate-800 dark:border-emerald-500/30",
  blue: "from-sky-50 via-white to-white border-sky-200 hover:border-sky-300 dark:from-sky-500/10 dark:via-slate-800 dark:to-slate-800 dark:border-sky-500/30",
  red: "from-rose-50 via-white to-white border-rose-200 hover:border-rose-300 dark:from-rose-500/10 dark:via-slate-800 dark:to-slate-800 dark:border-rose-500/30",
  purple: "from-violet-50 via-white to-white border-violet-200 hover:border-violet-300 dark:from-violet-500/10 dark:via-slate-800 dark:to-slate-800 dark:border-violet-500/30",
  amber: "from-amber-50 via-white to-white border-amber-200 hover:border-amber-300 dark:from-amber-500/10 dark:via-slate-800 dark:to-slate-800 dark:border-amber-500/30",
  teal: "from-teal-50 via-white to-white border-teal-200 hover:border-teal-300 dark:from-teal-500/10 dark:via-slate-800 dark:to-slate-800 dark:border-teal-500/30",
  pink: "from-pink-50 via-white to-white border-pink-200 hover:border-pink-300 dark:from-pink-500/10 dark:via-slate-800 dark:to-slate-800 dark:border-pink-500/30",
  indigo: "from-indigo-50 via-white to-white border-indigo-200 hover:border-indigo-300 dark:from-indigo-500/10 dark:via-slate-800 dark:to-slate-800 dark:border-indigo-500/30",
  cyan: "from-cyan-50 via-white to-white border-cyan-200 hover:border-cyan-300 dark:from-cyan-500/10 dark:via-slate-800 dark:to-slate-800 dark:border-cyan-500/30",
};
const tileStyle: Record<Tone, { card: string; chip: string }> = {
  orange: { card: "bg-gradient-to-br from-orange-100 via-orange-50 to-amber-50 border-orange-200 hover:border-orange-400 dark:from-orange-500/25 dark:via-slate-800 dark:to-slate-800 dark:border-orange-500/40", chip: "bg-gradient-to-br from-orange-500 to-amber-500 shadow-orange-500/40" },
  green: { card: "bg-gradient-to-br from-emerald-100 via-emerald-50 to-lime-50 border-emerald-200 hover:border-emerald-400 dark:from-emerald-500/25 dark:via-slate-800 dark:to-slate-800 dark:border-emerald-500/40", chip: "bg-gradient-to-br from-emerald-500 to-green-600 shadow-emerald-500/40" },
  blue: { card: "bg-gradient-to-br from-sky-100 via-blue-50 to-indigo-50 border-blue-200 hover:border-blue-400 dark:from-blue-500/25 dark:via-slate-800 dark:to-slate-800 dark:border-blue-500/40", chip: "bg-gradient-to-br from-sky-500 to-blue-600 shadow-blue-500/40" },
  red: { card: "bg-gradient-to-br from-rose-100 via-red-50 to-orange-50 border-rose-200 hover:border-rose-400 dark:from-rose-500/25 dark:via-slate-800 dark:to-slate-800 dark:border-rose-500/40", chip: "bg-gradient-to-br from-rose-500 to-red-600 shadow-rose-500/40" },
  purple: { card: "bg-gradient-to-br from-violet-100 via-purple-50 to-fuchsia-50 border-violet-200 hover:border-violet-400 dark:from-violet-500/25 dark:via-slate-800 dark:to-slate-800 dark:border-violet-500/40", chip: "bg-gradient-to-br from-violet-500 to-purple-600 shadow-violet-500/40" },
  amber: { card: "bg-gradient-to-br from-amber-100 via-yellow-50 to-orange-50 border-amber-200 hover:border-amber-400 dark:from-amber-500/25 dark:via-slate-800 dark:to-slate-800 dark:border-amber-500/40", chip: "bg-gradient-to-br from-amber-400 to-orange-500 shadow-amber-500/40" },
  teal: { card: "bg-gradient-to-br from-teal-100 via-teal-50 to-cyan-50 border-teal-200 hover:border-teal-400 dark:from-teal-500/25 dark:via-slate-800 dark:to-slate-800 dark:border-teal-500/40", chip: "bg-gradient-to-br from-teal-500 to-emerald-600 shadow-teal-500/40" },
  pink: { card: "bg-gradient-to-br from-pink-100 via-pink-50 to-rose-50 border-pink-200 hover:border-pink-400 dark:from-pink-500/25 dark:via-slate-800 dark:to-slate-800 dark:border-pink-500/40", chip: "bg-gradient-to-br from-pink-500 to-fuchsia-600 shadow-pink-500/40" },
  indigo: { card: "bg-gradient-to-br from-indigo-100 via-indigo-50 to-violet-50 border-indigo-200 hover:border-indigo-400 dark:from-indigo-500/25 dark:via-slate-800 dark:to-slate-800 dark:border-indigo-500/40", chip: "bg-gradient-to-br from-indigo-500 to-violet-600 shadow-indigo-500/40" },
  cyan: { card: "bg-gradient-to-br from-cyan-100 via-cyan-50 to-sky-50 border-cyan-200 hover:border-cyan-400 dark:from-cyan-500/25 dark:via-slate-800 dark:to-slate-800 dark:border-cyan-500/40", chip: "bg-gradient-to-br from-cyan-500 to-sky-600 shadow-cyan-500/40" },
};

const panel = "bg-white dark:bg-slate-800 border border-gray-200 dark:border-slate-700 rounded-xl min-w-0 dash-panel";
const num = (n: any) => Number(n || 0).toLocaleString("en-IN");
const inr = (n: any) => "₹" + Math.round(Number(n || 0)).toLocaleString("en-IN");
const dShort = (d: any) => {
  if (!d) return "--";
  const x = new Date(d);
  return isNaN(x.getTime()) ? "--" : x.toLocaleDateString("en-IN", { day: "2-digit", month: "short" });
};
const waLink = (phone: string, text: string) => {
  const d = (phone || "").replace(/\D/g, "");
  return `https://wa.me/${d.length === 10 ? "91" + d : d}?text=${encodeURIComponent(text)}`;
};
const canOpen = (to: string) => {
  let role = "";
  try { role = String(JSON.parse(localStorage.getItem("user") || "{}")?.role || "").toUpperCase(); } catch {}
  if (role === "ADMIN" || role === "SUPER_ADMIN") return true;
  const menu = getMenuIndex().map((m: any) => m.path);
  if (!menu.length) return true;
  return menu.includes(to) || menu.some((m: string) => m.split("/")[1] === to.split("/")[1]);
};

const DAY_NAME: Record<string, string> = { MON: "Monday", TUE: "Tuesday", WED: "Wednesday", THU: "Thursday", FRI: "Friday", SAT: "Saturday", SUN: "Sunday" };

const WORK_TABS: { id: "pending" | "leave" | "sub"; label: string; hint: string; icon: any }[] = [
  { id: "pending", label: "Leave requests", hint: "Teachers asked for leave — open Leave page to Approve / Reject", icon: BellRing },
  { id: "leave", label: "On leave today", hint: "These teachers are not in school today", icon: UserX },
  { id: "sub", label: "Need substitute", hint: "On leave today but have classes in today's timetable — arrange another teacher", icon: Repeat },
];
const ISSUES: { id: string; label: string; hint: string; icon: any; action: string }[] = [
  { id: "subject", label: "No subject", hint: "No subject assigned — they will not appear in timetable / marks entry", icon: BookOpen, action: "Assign" },
  { id: "phone", label: "No phone", hint: "No valid mobile number — SMS / WhatsApp will not reach", icon: Phone, action: "Edit" },
  { id: "photo", label: "No photo", hint: "No photo — ID card will be blank", icon: Camera, action: "Edit" },
  { id: "department", label: "No department", hint: "Department not set — department reports will be wrong", icon: Building2, action: "Edit" },
];
const DEPT_COLORS = ["bg-indigo-500", "bg-emerald-500", "bg-amber-500", "bg-sky-500", "bg-pink-500", "bg-violet-500", "bg-teal-500", "bg-orange-500"];

function PanelHead({ title, count, action, onAction, icon: Icon, t }: { title: string; count?: number | string; action?: string; onAction?: () => void; icon: any; t: Tone }) {
  return (
    <div className="flex items-center justify-between gap-2 px-3 py-2 border-b border-gray-200 dark:border-slate-700 flex-none">
      <h2 className="flex items-center gap-2 text-[15px] font-bold text-gray-900 dark:text-white min-w-0">
        <Icon className={`w-4 h-4 flex-none ${tone[t].icon}`} />
        <span className="truncate">{title}</span>
        {count !== undefined && <span className="text-[13px] font-semibold px-1.5 rounded-full bg-gray-100 dark:bg-slate-700 text-gray-600 dark:text-gray-300">{count}</span>}
      </h2>
      {action && (
        <button onClick={onAction} className="flex items-center gap-0.5 text-[13px] font-semibold text-blue-600 dark:text-blue-400 hover:underline whitespace-nowrap">
          {action} <ChevronRight className="w-3.5 h-3.5" />
        </button>
      )}
    </div>
  );
}
function Empty({ text, ok, action, onAction }: { text: string; ok?: boolean; action?: string; onAction?: () => void }) {
  return (
    <div className="h-full min-h-[90px] flex flex-col items-center justify-center gap-1.5 text-[15px] text-gray-500 dark:text-gray-400 p-3 text-center">
      {ok && <CheckCircle2 className="w-6 h-6 text-green-500" />}
      {text}
      {action && <button onClick={onAction} className="mt-1 text-[13px] font-bold px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white">{action}</button>}
    </div>
  );
}
function Avatar({ name, photoUrl, t = "blue" }: { name: string; photoUrl?: string; t?: "blue" | "green" | "amber" | "red" }) {
  const [bad, setBad] = useState(false);
  const cls = { blue: "bg-blue-100 text-blue-700 dark:bg-blue-500/15 dark:text-blue-300", green: "bg-green-100 text-green-700 dark:bg-green-500/15 dark:text-green-300", amber: "bg-amber-100 text-amber-800 dark:bg-amber-500/15 dark:text-amber-300", red: "bg-rose-100 text-rose-700 dark:bg-rose-500/15 dark:text-rose-300" }[t];
  if (photoUrl && !bad) return <img src={getFullUrl(photoUrl)} alt="" onError={() => setBad(true)} className="w-8 h-8 flex-none rounded-full object-cover" />;
  return <span className={`w-8 h-8 flex-none rounded-full flex items-center justify-center text-[13px] font-bold ${cls}`}>{(name || "?")[0]?.toUpperCase()}</span>;
}

export default function TeacherDashboard() {
  const navigate = useNavigate();
  const { selectedAcademicYearId } = useAcademicYear() as any;
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [updatedAt, setUpdatedAt] = useState<Date | null>(null);
  const [workTab, setWorkTab] = useState<"pending" | "leave" | "sub">("pending");
  const [issueTab, setIssueTab] = useState("subject");
  const [navSlot, setNavSlot] = useState<HTMLElement | null>(null);
  useEffect(() => { setNavSlot(document.getElementById("navbar-page-actions")); }, []);

  const reqId = useRef(0);
  const load = useCallback(async (silent = false, fresh = false) => {
    const id = ++reqId.current;
    if (!silent) setLoading(true);
    try {
      const res = await axios.get(getFullUrl("/api/teacher/admin-overview"), {
        params: { ...(selectedAcademicYearId ? { academicYearId: selectedAcademicYearId } : {}), ...(fresh ? { fresh: 1 } : {}) },
        headers: { Authorization: `Bearer ${localStorage.getItem("token")}` },
        timeout: 30000,
      });
      if (id !== reqId.current) return;
      if (res.data?.success === false) throw { response: { data: res.data } };
      setData(res.data?.data || null);
      setError("");
      setUpdatedAt(new Date());
    } catch (e: any) {
      if (id !== reqId.current) return;
      setError(e?.response?.data?.message || (e?.code === "ECONNABORTED" ? "Server is taking too long" : e?.message) || "Could not load teacher dashboard");
    } finally {
      if (id === reqId.current) setLoading(false);
    }
  }, [selectedAcademicYearId]);
  useEffect(() => { setData(null); load(); }, [load]);
  useEffect(() => {
    const onVisible = () => { if (document.visibilityState === "visible") load(true); };
    document.addEventListener("visibilitychange", onVisible);
    return () => document.removeEventListener("visibilitychange", onVisible);
  }, [load]);

  const c = data?.counts || {};
  const pending: any[] = data?.pendingLeaves || [];
  const onLeave: any[] = data?.onLeaveToday || [];
  const needSub: any[] = data?.needSubstitute || [];
  const workList = workTab === "pending" ? pending : workTab === "leave" ? onLeave : needSub;
  const workMeta = WORK_TABS.find((x) => x.id === workTab)!;
  const issues = data?.issues || {};
  const curIssue = issues[issueTab] || { count: 0, list: [] };
  const issueMeta = ISSUES.find((x) => x.id === issueTab)!;
  const totalIssues = ISSUES.reduce((s, x) => s + (issues[x.id]?.count || 0), 0);
  const depts: any[] = data?.departmentDistribution || [];
  const deptTotal = depts.reduce((s, x) => s + x.count, 0) || 1;
  const recent: any[] = data?.recent || [];
  const bdays: any[] = data?.birthdays || [];
  const sk = <span className="inline-block w-16 h-6 rounded bg-gray-200 dark:bg-slate-700 animate-pulse" />;
  const v = (x: any) => (loading && !data ? sk : x);
  const salaryTotal = (c.salaryPaid || 0) + (c.salaryPending || 0) + (c.salaryNotGenerated || 0);
  const monthName = new Date().toLocaleDateString("en-IN", { month: "long" });

  const tiles: { label: string; hint: string; icon: any; t: Tone; to: string; alert?: boolean }[] = [
    { label: "Add Teacher", hint: "New teacher form", icon: UserPlus, t: "blue", to: "/teachers/add" },
    { label: "All Teachers", hint: "Search & edit", icon: Users, t: "green", to: "/teachers" },
    { label: "Assign Subject", hint: c.withoutSubject ? `${c.withoutSubject} without subject` : "Subjects & classes", icon: BookOpen, t: "indigo", to: "/assign-subject", alert: (c.withoutSubject || 0) > 0 },
    { label: "Timetable", hint: "Period-wise plan", icon: CalendarClock, t: "purple", to: "/teacher-timetable" },
    { label: "Attendance", hint: "Teacher attendance", icon: ClipboardCheck, t: "amber", to: "/teacher-attendance" },
    { label: "Leave", hint: c.pendingLeaves ? `${c.pendingLeaves} to approve` : "Apply / approve", icon: Clock, t: "cyan", to: "/teacher-leave", alert: (c.pendingLeaves || 0) > 0 },
    { label: "Salary", hint: "Monthly salary", icon: Wallet, t: "teal", to: "/teacher-salary" },
    { label: "Performance", hint: "Ratings", icon: Star, t: "orange", to: "/teacher-performance" },
    { label: "Documents", hint: "Certificates, IDs", icon: FolderOpen, t: "pink", to: "/teacher-documents" },
    { label: "Reports", hint: "Teacher reports", icon: BarChart3, t: "indigo", to: "/teacher-reports" },
    { label: "ID Card", hint: "Print ID cards", icon: IdCard, t: "red", to: "/teacher-id-card" },
  ].filter((x) => canOpen(x.to));

  const kpis: { label: string; value: any; sub: string; t: Tone; link: string; to: string; icon: any }[] = [
    { label: "Total teachers", value: v(num(c.total)), sub: `${num(c.male)} male • ${num(c.female)} female${c.other ? ` • ${c.other} not set` : ""}`, t: "blue", link: "All", to: "/teachers", icon: Users },
    { label: "In school today", value: v(num(c.presentToday)), sub: c.teachingToday ? `${c.teachingToday} have classes • ${c.periodsToday} periods` : "No timetable for today", t: "green", link: "Attendance", to: "/teacher-attendance", icon: ClipboardCheck },
    { label: "On leave today", value: v(num(c.onLeaveToday)), sub: c.needSubstitute ? `${c.needSubstitute} need a substitute` : "No class is left empty", t: c.needSubstitute ? "red" : "amber", link: "Leave", to: "/teacher-leave", icon: Clock },
    { label: "Leave requests", value: v(num(c.pendingLeaves)), sub: c.pendingLeaves ? "Waiting for your approval" : "Nothing to approve", t: c.pendingLeaves ? "red" : "teal", link: "Review", to: "/teacher-leave", icon: AlertCircle },
    { label: "Without subject", value: v(num(c.withoutSubject)), sub: c.withoutSubject ? "Assign subjects to them" : "Everyone has a subject", t: c.withoutSubject ? "red" : "indigo", link: "Assign", to: "/assign-subject", icon: BookOpen },
    { label: `Salary — ${monthName}`, value: v(`${num(c.salaryPaid)} / ${num(salaryTotal)}`), sub: c.salaryPending ? `paid • ${inr(c.salaryPendingAmount)} still to pay` : c.salaryNotGenerated ? `paid • ${c.salaryNotGenerated} not generated yet` : "paid • all done", t: "purple", link: "Salary", to: "/teacher-salary", icon: Wallet },
  ];

  // Plain-language "to do today" line for untrained users
  const todo: { text: string; to: string }[] = [];
  if (c.pendingLeaves) todo.push({ text: `Approve ${c.pendingLeaves} leave request${c.pendingLeaves > 1 ? "s" : ""}`, to: "/teacher-leave" });
  if (c.needSubstitute) todo.push({ text: `Arrange substitute for ${c.needSubstitute} teacher${c.needSubstitute > 1 ? "s" : ""}`, to: "/teacher-timetable" });
  if (c.withoutSubject) todo.push({ text: `Assign subject to ${c.withoutSubject} teacher${c.withoutSubject > 1 ? "s" : ""}`, to: "/assign-subject" });
  if (c.salaryPending) todo.push({ text: `Pay salary of ${c.salaryPending} teacher${c.salaryPending > 1 ? "s" : ""}`, to: "/teacher-salary" });

  const bar = (
    <div className="flex items-center gap-2 flex-none">
      <button onClick={() => load(false, true)} title="Refresh" className="h-10 px-3 inline-flex items-center gap-1.5 rounded-lg border border-gray-300 dark:border-slate-600 bg-white dark:bg-slate-800 text-[15px] font-semibold text-gray-700 dark:text-gray-200 hover:bg-gray-50 dark:hover:bg-slate-700">
        <span className={`w-2 h-2 rounded-full ${error ? "bg-red-500" : updatedAt ? "bg-green-500" : "bg-gray-400"}`} />
        <RefreshCw className={`w-4 h-4 ${loading ? "animate-spin" : ""}`} />
        <span className="hidden xl:inline">{updatedAt ? updatedAt.toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" }) : "Refresh"}</span>
      </button>
      {canOpen("/teachers/add") && (
        <button onClick={() => navigate("/teachers/add")} className="h-10 px-3 inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-[15px] font-semibold">
          <UserPlus className="w-4 h-4" /><span className="hidden sm:inline">Add Teacher</span>
        </button>
      )}
    </div>
  );

  return (
    <DashRoot className="flex flex-col gap-3 text-gray-900 dark:text-gray-100 lg:h-[calc(100dvh-7.5rem)] lg:overflow-hidden">
      {navSlot && createPortal(bar, navSlot)}
      <div className={`${navSlot ? "md:hidden" : ""} flex items-center justify-between gap-2 flex-wrap`}>
        <h1 className="text-lg font-bold">Teacher Dashboard</h1>
        {bar}
      </div>

      {/* ═════ Quick actions ═════ */}
      <section className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 xl:grid-cols-11 gap-2 flex-none">
        {tiles.map((a) => (
          <button key={a.label} onClick={() => navigate(a.to)} title={`${a.label} — ${a.hint}`}
            className={`dash-tile group min-w-0 text-left p-2.5 rounded-xl border shadow-sm hover:shadow-lg hover:-translate-y-0.5 transition-all duration-200 ${tileStyle[a.t].card}`}>
            <div className="flex items-center gap-2 xl:flex-col xl:gap-1 xl:text-center">
              <span className={`w-9 h-9 flex-none rounded-xl flex items-center justify-center shadow-md group-hover:scale-110 transition-transform ${tileStyle[a.t].chip}`}><a.icon className="w-5 h-5 text-white" strokeWidth={2.3} /></span>
              <div className="min-w-0 xl:w-full">
                <p className="text-[15px] xl:text-[13px] font-bold leading-tight truncate text-gray-900 dark:text-white">{a.label}</p>
                <p className={`text-[13px] xl:text-[12px] truncate ${a.alert ? "text-red-600 dark:text-red-400 font-semibold" : "text-gray-600 dark:text-gray-300"}`}>
                  {a.alert && <span className="inline-block w-1.5 h-1.5 rounded-full bg-red-500 animate-pulse mr-1 align-middle" />}{a.hint}
                </p>
              </div>
            </div>
          </button>
        ))}
      </section>

      {error && (
        <div className="flex-none rounded-lg border border-red-300 dark:border-red-500/40 bg-red-50 dark:bg-red-500/10 text-red-700 dark:text-red-300 px-3 py-2 text-[15px] flex items-center justify-between gap-3">
          <span className="min-w-0 truncate" title={error}>{data ? "Update failed — showing last data. " : ""}{error}</span>
          <button onClick={() => load(false, true)} className="font-bold underline flex-none">Try again</button>
        </div>
      )}

      {/* ═════ Today's to-do (plain language) ═════ */}
      {data && (
        <div className={`flex-none rounded-xl border px-3 py-2 flex items-center gap-2 flex-wrap text-[14px] ${todo.length ? "border-amber-300 bg-amber-50 dark:bg-amber-500/10 dark:border-amber-500/40" : "border-emerald-300 bg-emerald-50 dark:bg-emerald-500/10 dark:border-emerald-500/40"}`}>
          {todo.length ? <Lightbulb className="w-4 h-4 text-amber-600 flex-none" /> : <CheckCircle2 className="w-4 h-4 text-emerald-600 flex-none" />}
          <b className="flex-none">{todo.length ? `Today (${DAY_NAME[data.today] || ""}) — please do:` : `Today (${DAY_NAME[data.today] || ""}) — all teacher work is done 👍`}</b>
          {todo.map((x) => (
            <button key={x.text} onClick={() => navigate(x.to)} className="inline-flex items-center gap-0.5 px-2 py-0.5 rounded-full bg-white dark:bg-slate-800 border border-amber-300 dark:border-amber-500/40 font-semibold text-amber-800 dark:text-amber-300 hover:bg-amber-100 dark:hover:bg-slate-700">
              {x.text}<ChevronRight className="w-3.5 h-3.5" />
            </button>
          ))}
        </div>
      )}

      {/* ═════ KPIs ═════ */}
      <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-2 flex-none">
        {kpis.map((k) => (
          <button key={k.label} onClick={() => navigate(k.to)} className={`dash-kpi relative min-w-0 text-left px-3 py-2.5 rounded-xl border overflow-hidden bg-gradient-to-br hover:shadow-md hover:-translate-y-px transition ${kpiTint[k.t]}`}>
            <span className={`absolute left-0 top-0 bottom-0 w-1 ${tone[k.t].bar}`} />
            <div className="flex items-center justify-between gap-2 mb-1">
              <div className="flex items-center gap-2 min-w-0">
                {k.icon && (
                  <span className={`w-8 h-8 flex-none rounded-lg flex items-center justify-center shadow-sm ${tileStyle[k.t].chip}`}>
                    <k.icon className="w-4 h-4 text-white" strokeWidth={2.3} />
                  </span>
                )}
                <p className="text-[15px] font-semibold text-gray-600 dark:text-gray-300 truncate" title={k.label}>{k.label}</p>
              </div>
              <span className={`text-[13px] font-bold flex items-center whitespace-nowrap flex-none ${tone[k.t].text}`}>{k.link}<ChevronRight className="w-3.5 h-3.5" /></span>
            </div>
            <p className={`text-2xl font-bold leading-tight ${k.t === "red" ? tone.red.text : "text-gray-900 dark:text-white"}`}>{k.value}</p>
            <p className="text-[13px] text-gray-500 dark:text-gray-400 truncate" title={k.sub}>{k.sub || "\u00A0"}</p>
          </button>
        ))}
      </section>

      {/* ═════ Work panels ═════ */}
      <section className="grid grid-cols-1 lg:grid-cols-3 gap-3 lg:flex-1 lg:min-h-0">
        {/* Column 1: Needs attention */}
        <div className={`${panel} flex flex-col lg:min-h-0 max-h-[440px] lg:max-h-none`}>
          <PanelHead title="Needs your attention" count={pending.length + needSub.length} icon={BellRing} t="orange" action="Leave page" onAction={() => navigate("/teacher-leave")} />
          <div className="flex-none flex gap-1 px-2 pt-2 overflow-x-auto">
            {WORK_TABS.map((x) => {
              const n = x.id === "pending" ? pending.length : x.id === "leave" ? onLeave.length : needSub.length;
              return (
                <button key={x.id} onClick={() => setWorkTab(x.id)}
                  className={`flex-none inline-flex items-center gap-1 h-8 px-2.5 rounded-lg text-[13px] font-semibold border ${workTab === x.id ? "bg-orange-500 border-orange-500 text-white" : "border-gray-300 dark:border-slate-600 text-gray-700 dark:text-gray-200 hover:bg-gray-50 dark:hover:bg-slate-700"}`}>
                  <x.icon className="w-3.5 h-3.5" />{x.label} ({n})
                </button>
              );
            })}
          </div>
          <p className="flex-none px-3 pt-1.5 text-[12px] text-gray-500 dark:text-gray-400">{workMeta.hint}</p>
          <div className="p-2 space-y-1 overflow-auto flex-1 min-h-0">
            {!workList.length ? (
              <Empty ok text={loading && !data ? "Loading..." : workTab === "pending" ? "No leave request pending" : workTab === "leave" ? "All teachers are in school today" : "No class needs a substitute"} />
            ) : workList.map((s: any) => (
              <div key={`${s.id}-${s.leaveId || ""}`} className="flex items-center gap-2 rounded-lg border border-gray-200 dark:border-slate-700 px-2.5 py-1.5">
                <button onClick={() => navigate(`/teachers/profile/${s.id}`)} className="flex-1 min-w-0 flex items-center gap-2 text-left" title="Open teacher profile">
                  <Avatar name={s.name} photoUrl={s.photoUrl} t={workTab === "sub" ? "red" : "amber"} />
                  <div className="min-w-0">
                    <p className="text-[15px] font-semibold truncate">{s.name}</p>
                    <p className="text-[13px] text-gray-500 dark:text-gray-400 truncate">
                      {workTab === "sub" ? `${s.periods} period${s.periods > 1 ? "s" : ""} today • ${s.department}` : `${s.leaveType || "Leave"} • ${dShort(s.fromDate)} – ${dShort(s.toDate)}${s.days ? ` (${s.days}d)` : ""}`}
                    </p>
                  </div>
                </button>
                {workTab === "pending" && <button onClick={() => navigate("/teacher-leave")} className="flex-none text-[13px] font-bold px-2.5 py-1 rounded-lg bg-green-600 hover:bg-green-700 text-white">Approve</button>}
                {workTab === "sub" && <button onClick={() => navigate("/teacher-timetable")} className="flex-none text-[13px] font-bold px-2.5 py-1 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white">Timetable</button>}
                {workTab === "leave" && s.phone && <a href={`tel:${s.phone}`} className="flex-none p-1.5 rounded text-blue-600 hover:bg-blue-50 dark:hover:bg-blue-500/10" title="Call"><Phone className="w-4 h-4" /></a>}
              </div>
            ))}
          </div>
        </div>

        {/* Column 2: Fix data + departments */}
        <div className="flex flex-col gap-3 lg:min-h-0">
          <div className={`${panel} flex flex-col lg:flex-1 lg:min-h-0 max-h-[440px] lg:max-h-none`}>
            <PanelHead title="Fix teacher data" count={totalIssues} icon={AlertCircle} t="red" />
            <div className="flex-none flex gap-1 px-2 pt-2 overflow-x-auto">
              {ISSUES.map((x) => (
                <button key={x.id} onClick={() => setIssueTab(x.id)}
                  className={`flex-none inline-flex items-center gap-1 h-8 px-2.5 rounded-lg text-[13px] font-semibold border ${issueTab === x.id ? "bg-red-600 border-red-600 text-white" : "border-gray-300 dark:border-slate-600 text-gray-700 dark:text-gray-200 hover:bg-gray-50 dark:hover:bg-slate-700"}`}>
                  <x.icon className="w-3.5 h-3.5" />{x.label} ({issues[x.id]?.count || 0})
                </button>
              ))}
            </div>
            <p className="flex-none px-3 pt-1.5 text-[12px] text-gray-500 dark:text-gray-400">{issueMeta.hint}</p>
            <div className="p-2 space-y-1 overflow-auto flex-1 min-h-0">
              {!curIssue.count ? (
                <Empty ok={!!c.total} text={loading && !data ? "Loading..." : c.total ? "All teacher data is complete" : "No teacher added yet"} action={!loading && !c.total ? "Add first teacher" : undefined} onAction={() => navigate("/teachers/add")} />
              ) : curIssue.list.map((s: any) => (
                <div key={s.id} className="flex items-center gap-2 rounded-lg border border-gray-200 dark:border-slate-700 px-2.5 py-1.5">
                  <button onClick={() => navigate(`/teachers/profile/${s.id}`)} className="flex-1 min-w-0 text-left">
                    <p className="text-[15px] font-semibold truncate">{s.name}</p>
                    <p className="text-[13px] text-gray-500 dark:text-gray-400 truncate">{[s.employeeId, s.department !== "—" ? s.department : "", s.phone].filter(Boolean).join(" • ") || "—"}</p>
                  </button>
                  <button onClick={() => navigate(issueMeta.action === "Assign" ? "/assign-subject" : `/teachers/edit/${s.id}`)} className="flex-none text-[13px] font-bold px-2.5 py-1 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white">{issueMeta.action}</button>
                </div>
              ))}
              {curIssue.count > curIssue.list.length && <p className="text-[12px] text-center text-gray-500 dark:text-gray-400 py-1">Showing first {curIssue.list.length} of {curIssue.count}</p>}
            </div>
          </div>
          <div className={`${panel} flex-none`}>
            <PanelHead title="Department-wise teachers" count={c.departments ?? 0} icon={Building2} t="purple" action="Reports" onAction={() => navigate("/teacher-reports")} />
            <div className="p-3">
              {!depts.length ? <Empty text={loading && !data ? "Loading..." : "—"} /> : (
                <>
                  <div className="h-3 rounded-full overflow-hidden flex bg-gray-100 dark:bg-slate-700">
                    {depts.map((x, i) => <div key={x.name} title={`${x.name}: ${x.count}`} className={x.name === "Not set" ? "bg-gray-300 dark:bg-slate-500" : DEPT_COLORS[i % DEPT_COLORS.length]} style={{ width: `${(x.count / deptTotal) * 100}%` }} />)}
                  </div>
                  <div className="flex flex-wrap gap-x-3 gap-y-1 mt-2 text-[13px] max-h-[64px] overflow-auto">
                    {depts.map((x, i) => (
                      <span key={x.name} className="inline-flex items-center gap-1">
                        <span className={`w-2.5 h-2.5 rounded-full ${x.name === "Not set" ? "bg-gray-300 dark:bg-slate-500" : DEPT_COLORS[i % DEPT_COLORS.length]}`} />
                        <b>{x.name}</b> {x.count}
                      </span>
                    ))}
                  </div>
                </>
              )}
            </div>
          </div>
        </div>

        {/* Column 3: Recent teachers + birthdays */}
        <div className="flex flex-col gap-3 lg:min-h-0">
          <div className={`${panel} flex flex-col lg:flex-1 lg:min-h-0 max-h-[440px] lg:max-h-none`}>
            <PanelHead title="Recently added teachers" count={c.newThisMonth ? `${c.newThisMonth} this month` : undefined} icon={History} t="green" action="All teachers" onAction={() => navigate("/teachers")} />
            <div className="p-2 space-y-1 overflow-auto flex-1 min-h-0">
              {!recent.length ? <Empty text={loading && !data ? "Loading..." : "No teacher added yet"} action={!loading ? "Add Teacher" : undefined} onAction={() => navigate("/teachers/add")} /> : recent.map((s) => (
                <button key={s.id} onClick={() => navigate(`/teachers/profile/${s.id}`)} className="w-full flex items-center gap-2 rounded-lg border border-gray-200 dark:border-slate-700 px-2.5 py-1.5 text-left hover:bg-gray-50 dark:hover:bg-slate-700/50">
                  <Avatar name={s.name} photoUrl={s.photoUrl} t="green" />
                  <div className="flex-1 min-w-0">
                    <p className="text-[15px] font-semibold truncate">{s.name}</p>
                    <p className="text-[13px] text-gray-500 dark:text-gray-400 truncate">
                      {[s.designation, s.department !== "—" ? s.department : ""].filter(Boolean).join(" • ") || s.employeeId || "—"}
                    </p>
                  </div>
                  <div className="flex-none text-right">
                    <span className={`block text-[12px] font-semibold ${s.subjects ? "text-indigo-600 dark:text-indigo-400" : "text-red-600 dark:text-red-400"}`}>{s.subjects ? `${s.subjects} subject${s.subjects > 1 ? "s" : ""}` : "No subject"}</span>
                    <span className="block text-[11px] text-gray-500 dark:text-gray-400">{dShort(s.joinedAt)}</span>
                  </div>
                </button>
              ))}
            </div>
          </div>
          {bdays.length > 0 && (
            <div className={`${panel} flex-none`}>
              <PanelHead title="Birthdays today" count={bdays.length} icon={Cake} t="pink" />
              <div className="p-2 space-y-1 max-h-[120px] overflow-auto">
                {bdays.map((s) => (
                  <div key={s.id} className="flex items-center gap-2 px-1">
                    <button onClick={() => navigate(`/teachers/profile/${s.id}`)} className="flex-1 min-w-0 text-left text-[14px] truncate hover:underline"><b>{s.name}</b> <span className="text-gray-500 dark:text-gray-400">· {s.department}</span></button>
                    {s.phone && <a href={waLink(s.phone, `Happy Birthday ${s.name}! 🎂`)} target="_blank" rel="noreferrer" className="flex-none p-1 rounded text-green-600 hover:bg-green-50 dark:hover:bg-green-500/10" title="WhatsApp wish"><MessageCircle className="w-4 h-4" /></a>}
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </section>
    </DashRoot>
  );
}
