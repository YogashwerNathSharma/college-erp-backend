import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useNavigate } from "react-router-dom";
import axios from "axios";
import {
  Users, UserPlus, UserCheck, Zap, GraduationCap, IdCard, Award, Printer, BarChart3, Cake, RefreshCw, ChevronRight,
  AlertCircle, Bus, CheckCircle2, School, History, MessageCircle, Phone, Camera, Tag, Hash,
} from "lucide-react";
import { getFullUrl } from "../../utils/url";
import { useAcademicYear } from "../../context/AcademicYearContext";
import { DashRoot } from "../../components/dashboard-kit/DashboardKit";
import { getMenuIndex } from "../../utils/menuIndex";

//////////////////////////////////////////////////////
// STUDENT DASHBOARD — same look as Today Dashboard, one screen on desktop
// Data: GET /api/students/overview (tenant + session)
//////////////////////////////////////////////////////

type Tone = "orange" | "green" | "blue" | "red" | "purple" | "amber" | "teal" | "pink" | "indigo" | "cyan";
const tone: Record<Tone, { icon: string; text: string; bar: string; badge: string }> = {
  orange: { icon: "text-orange-600 dark:text-orange-400", text: "text-orange-700 dark:text-orange-300", bar: "bg-orange-500", badge: "bg-orange-100 text-orange-800 dark:bg-orange-500/15 dark:text-orange-300" },
  green: { icon: "text-green-600 dark:text-green-400", text: "text-green-700 dark:text-green-300", bar: "bg-green-600", badge: "bg-green-100 text-green-800 dark:bg-green-500/15 dark:text-green-300" },
  blue: { icon: "text-blue-600 dark:text-blue-400", text: "text-blue-700 dark:text-blue-300", bar: "bg-blue-600", badge: "bg-blue-100 text-blue-800 dark:bg-blue-500/15 dark:text-blue-300" },
  red: { icon: "text-red-600 dark:text-red-400", text: "text-red-700 dark:text-red-300", bar: "bg-red-600", badge: "bg-red-100 text-red-800 dark:bg-red-500/15 dark:text-red-300" },
  purple: { icon: "text-violet-600 dark:text-violet-400", text: "text-violet-700 dark:text-violet-300", bar: "bg-violet-600", badge: "bg-violet-100 text-violet-800 dark:bg-violet-500/15 dark:text-violet-300" },
  amber: { icon: "text-amber-600 dark:text-amber-400", text: "text-amber-700 dark:text-amber-300", bar: "bg-amber-500", badge: "bg-amber-100 text-amber-900 dark:bg-amber-500/15 dark:text-amber-300" },
  teal: { icon: "text-teal-600 dark:text-teal-400", text: "text-teal-700 dark:text-teal-300", bar: "bg-teal-600", badge: "bg-teal-100 text-teal-800 dark:bg-teal-500/15 dark:text-teal-300" },
  pink: { icon: "text-pink-600 dark:text-pink-400", text: "text-pink-700 dark:text-pink-300", bar: "bg-pink-600", badge: "bg-pink-100 text-pink-800 dark:bg-pink-500/15 dark:text-pink-300" },
  indigo: { icon: "text-indigo-600 dark:text-indigo-400", text: "text-indigo-700 dark:text-indigo-300", bar: "bg-indigo-600", badge: "bg-indigo-100 text-indigo-800 dark:bg-indigo-500/15 dark:text-indigo-300" },
  cyan: { icon: "text-cyan-600 dark:text-cyan-400", text: "text-cyan-700 dark:text-cyan-300", bar: "bg-cyan-600", badge: "bg-cyan-100 text-cyan-800 dark:bg-cyan-500/15 dark:text-cyan-300" },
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

const ISSUES: { id: string; label: string; hint: string; icon: any }[] = [
  { id: "phone", label: "No phone", hint: "No valid parent mobile number — SMS/reminders will not reach", icon: Phone },
  { id: "roll", label: "No roll no.", hint: "Roll number not set — causes problems in attendance/report card", icon: Hash },
  { id: "photo", label: "No photo", hint: "No photo — ID card / admit card will be blank", icon: Camera },
  { id: "category", label: "No category", hint: "Category (Gen/OBC/SC/ST) not set", icon: Tag },
];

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
function Empty({ text, ok }: { text: string; ok?: boolean }) {
  return (
    <div className="h-full min-h-[80px] flex flex-col items-center justify-center gap-1 text-[15px] text-gray-500 dark:text-gray-400 p-3 text-center">
      {ok && <CheckCircle2 className="w-6 h-6 text-green-500" />}
      {text}
    </div>
  );
}

export default function AdminStudentDashboard() {
  const navigate = useNavigate();
  const { selectedAcademicYearId, selectedAcademicYear, academicYears, setSelectedAcademicYear } = useAcademicYear() as any;
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [updatedAt, setUpdatedAt] = useState<Date | null>(null);
  const [issueTab, setIssueTab] = useState("phone");
  const [openClass, setOpenClass] = useState<string | null>(null);
  const [navSlot, setNavSlot] = useState<HTMLElement | null>(null);
  useEffect(() => { setNavSlot(document.getElementById("navbar-page-actions")); }, []);

  const reqId = useRef(0);
  const load = useCallback(async (silent = false, fresh = false) => {
    const id = ++reqId.current;
    if (!silent) setLoading(true);
    try {
      const res = await axios.get(getFullUrl("/api/students/overview"), {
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
      setError(e?.response?.data?.message || (e?.code === "ECONNABORTED" ? "Server is taking too long" : e?.message) || "Could not load student dashboard");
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
  const classes: any[] = data?.classStrength || [];
  const maxClass = Math.max(1, ...classes.map((x) => x.total || 0));
  const cats: any[] = data?.categories || [];
  const catTotal = cats.reduce((s, x) => s + x.count, 0) || 1;
  const issues = data?.issues || {};
  const curIssue = issues[issueTab] || { count: 0, list: [] };
  const issueMeta = ISSUES.find((x) => x.id === issueTab)!;
  const totalIssues = ISSUES.reduce((s, x) => s + (issues[x.id]?.count || 0), 0);
  const recent: any[] = data?.recent || [];
  const bdays: any[] = data?.birthdays || [];
  const trend: any[] = data?.trend || [];
  const trendMax = Math.max(1, ...trend.map((x) => x.count));
  const sk = <span className="inline-block w-20 h-6 rounded bg-gray-200 dark:bg-slate-700 animate-pulse" />;
  const v = (x: any) => (loading && !data ? sk : x);

  /*const tiles: { label: string; hint: string; icon: any; t: Tone; to: string; alert?: boolean }[] = [
    { label: "New Admission", hint: "Full form", icon: UserPlus, t: "blue", to: "/students/new-admission" },
    { label: "Quick Admission", hint: "Fast entry", icon: Zap, t: "indigo", to: "/students/quick-admission" },
    { label: "All Students", hint: "Search & edit", icon: Users, t: "green", to: "/students" },
    { label: "Approval", hint: c.pendingApproval ? `${c.pendingApproval} pending` : "None pending", icon: UserCheck, t: "orange", to: "/students/admission-approval", alert: (c.pendingApproval || 0) > 0 },
    { label: "Promotion", hint: "Next class", icon: GraduationCap, t: "teal", to: "/students/promotion" },
    { label: "ID Card", hint: "Print ID cards", icon: IdCard, t: "cyan", to: "/students/id-card" },
    { label: "Certificates", hint: "TC & others", icon: Award, t: "purple", to: "/students/certificates" },
    { label: "Print List", hint: "Class-wise list", icon: Printer, t: "amber", to: "/students/print" },
    { label: "Reports", hint: "Student reports", icon: BarChart3, t: "pink", to: "/students/reports" },
  ].filter((x) => canOpen(x.to));*/
  const tiles = ([
  { label: "New Admission", hint: "Full form", icon: UserPlus, t: "blue", to: "/students/new-admission" },
  { label: "Quick Admission", hint: "Fast entry", icon: Zap, t: "indigo", to: "/students/quick-admission" },
  { label: "All Students", hint: "Search & edit", icon: Users, t: "green", to: "/students" },
  { label: "Approval", hint: c.pendingApproval ? `${c.pendingApproval} pending` : "None pending", icon: UserCheck, t: "orange", to: "/students/admission-approval", alert: (c.pendingApproval || 0) > 0 },
  { label: "Promotion", hint: "Next class", icon: GraduationCap, t: "teal", to: "/students/promotion" },
  { label: "ID Card", hint: "Print ID cards", icon: IdCard, t: "cyan", to: "/students/id-card" },
  { label: "Certificates", hint: "TC & others", icon: Award, t: "purple", to: "/students/certificates" },
  { label: "Print List", hint: "Class-wise list", icon: Printer, t: "amber", to: "/students/print" },
  { label: "Reports", hint: "Student reports", icon: BarChart3, t: "pink", to: "/students/reports" },
] satisfies { label: string; hint: string; icon: any; t: Tone; to: string; alert?: boolean }[])
  .filter((x) => canOpen(x.to));

  const kpis: { label: string; value: any; sub: string; t: Tone; link: string; to: string; icon: any }[] = [
    { label: "Active students", value: v(num(c.active)), sub: `${num(c.boys)} boys • ${num(c.girls)} girls${c.other ? ` • ${c.other} other` : ""}`, t: "blue", link: "All", to: "/students", icon: Users },
    { label: "New admissions", value: v(num(c.newThisMonth)), sub: "this month (this session)", t: "green", link: "Add", to: "/students/new-admission", icon: UserPlus },
    { label: "Approval pending", value: v(num(c.pendingApproval)), sub: c.pendingApproval ? "Admissions waiting for approval" : "All approved", t: c.pendingApproval ? "red" : "teal", link: "Review", to: "/students/admission-approval", icon: AlertCircle },
    { label: "Classes / sections", value: v(`${c.classes ?? 0} / ${c.sections ?? 0}`), sub: c.sectionsWithoutTeacher ? `${c.sectionsWithoutTeacher} sections without a class teacher` : "All sections have a class teacher", t: "indigo", link: "Sections", to: "/Sections", icon: School },
    { label: "Transport", value: v(num(c.transport)), sub: `students on bus • ${num(c.hostel)} in hostel`, t: "amber", link: "View", to: "/transport", icon: Bus },
    { label: "Inactive / left", value: v(num(c.inactive)), sub: "TC / left / inactive this session", t: "purple", link: "View", to: "/students?status=inactive", icon: History },
  ];

  const bar = (
    <div className="flex items-center gap-2 flex-none">
      <label className={`h-10 pl-3 pr-1 inline-flex items-center gap-2 rounded-lg border text-[15px] ${selectedAcademicYear && !selectedAcademicYear.isCurrent ? "border-amber-400 bg-amber-50 dark:bg-amber-500/10 dark:border-amber-500/50" : "border-gray-300 dark:border-slate-600 bg-white dark:bg-slate-800"}`}>
        <span className="text-[13px] font-semibold text-gray-500 dark:text-gray-400">Session</span>
        <select value={selectedAcademicYearId || ""} aria-label="Academic session"
          onChange={(e) => { const y = (academicYears || []).find((a: any) => a.id === e.target.value); if (y) setSelectedAcademicYear(y); }}
          className="h-9 rounded-md bg-transparent dark:bg-transparent border-0 font-bold text-gray-900 dark:text-white outline-none cursor-pointer pr-1">
          {!selectedAcademicYearId && <option value="">—</option>}
          {(academicYears || []).map((y: any) => <option key={y.id} value={y.id}>{y.name}</option>)}
        </select>
        {selectedAcademicYear?.isCurrent
          ? <span className="text-[11px] font-bold px-1.5 py-0.5 rounded bg-green-100 text-green-800 dark:bg-green-500/15 dark:text-green-300">CURRENT</span>
          : selectedAcademicYear ? <span className="text-[11px] font-bold px-1.5 py-0.5 rounded bg-amber-200 text-amber-900 dark:bg-amber-500/20 dark:text-amber-300">OLD/OTHER</span> : null}
      </label>
      <button onClick={() => load(false, true)} title="Refresh" className="h-10 px-3 inline-flex items-center gap-1.5 rounded-lg border border-gray-300 dark:border-slate-600 bg-white dark:bg-slate-800 text-[15px] font-semibold text-gray-700 dark:text-gray-200 hover:bg-gray-50 dark:hover:bg-slate-700">
        <span className={`w-2 h-2 rounded-full ${error ? "bg-red-500" : updatedAt ? "bg-green-500" : "bg-gray-400"}`} />
        <RefreshCw className={`w-4 h-4 ${loading ? "animate-spin" : ""}`} />
        <span className="hidden xl:inline">{updatedAt ? updatedAt.toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" }) : "Refresh"}</span>
      </button>
    </div>
  );

  return (
    <DashRoot className="flex flex-col gap-3 text-gray-900 dark:text-gray-100 lg:h-[calc(100dvh-7.5rem)] lg:overflow-hidden">
      {/* Session + refresh: navbar on desktop, inline on mobile */}
      {navSlot && createPortal(bar, navSlot)}
      <div className={`${navSlot ? "md:hidden" : ""} flex items-center justify-between gap-2 flex-wrap`}>
        <h1 className="text-lg font-bold">Student Dashboard</h1>
        {bar}
      </div>

      {/* ═════ Quick actions ═════ */}
      <section className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 xl:grid-cols-9 gap-2 flex-none">
        {tiles.map((a) => (
          <button key={a.label} onClick={() => navigate(a.to)} title={`${a.label} — ${a.hint}`}
            className={`dash-tile group min-w-0 text-left p-2.5 rounded-xl border shadow-sm hover:shadow-lg hover:-translate-y-0.5 transition-all duration-200 ${tileStyle[a.t].card}`}>
            <div className="flex items-center gap-2 xl:flex-col xl:gap-1 xl:text-center">
              <span className={`w-9 h-9 flex-none rounded-xl flex items-center justify-center shadow-md group-hover:scale-110 transition-transform ${tileStyle[a.t].chip}`}><a.icon className="w-5 h-5 text-white" strokeWidth={2.3} /></span>
              <div className="min-w-0 xl:w-full">
                <p className="text-[15px] xl:text-[13px] font-bold leading-tight truncate text-gray-900 dark:text-white">{a.label}</p>
                <p className={`text-[13px] truncate ${a.alert ? "text-red-600 dark:text-red-400 font-semibold" : "text-gray-600 dark:text-gray-300"}`}>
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
                <p className="text-[15px] font-semibold text-gray-600 dark:text-gray-300 truncate">{k.label}</p>
              </div>
              <span className={`text-[13px] font-bold flex items-center whitespace-nowrap flex-none ${tone[k.t].text}`}>{k.link}<ChevronRight className="w-3.5 h-3.5" /></span>
            </div>
            <p className={`text-2xl font-bold leading-tight ${k.t === "red" ? tone.red.text : "text-gray-900 dark:text-white"}`}>{k.value}</p>
            <p className="text-[13px] text-gray-500 dark:text-gray-400 truncate" title={k.sub}>{k.sub || "\u00A0"}</p>
          </button>
        ))}
      </section>

      {/* ═════ Work panels (fill remaining height, scroll inside) ═════ */}
      <section className="grid grid-cols-1 lg:grid-cols-3 gap-3 lg:flex-1 lg:min-h-0">
        {/* Column 1: Class strength */}
        <div className={`${panel} flex flex-col lg:min-h-0 max-h-[420px] lg:max-h-none`}>
          <PanelHead title="Class-wise students" count={classes.length} icon={School} t="blue" action="All students" onAction={() => navigate("/students")} />
          <div className="p-2 space-y-1 overflow-auto flex-1 min-h-0">
            {!classes.length ? <Empty text={loading && !data ? "Loading..." : "No students enrolled in this session"} /> : classes.map((x) => {
              const open = openClass === x.classId;
              return (
                <div key={x.classId} className="rounded-lg border border-gray-200 dark:border-slate-700">
                  <div className="flex items-center gap-2 px-2.5 py-1.5">
                    <button onClick={() => setOpenClass(open ? null : x.classId)} className="flex-1 min-w-0 text-left" title="View sections">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[15px] font-semibold truncate">{x.className}</span>
                        <span className="text-[13px] text-gray-500 dark:text-gray-400 whitespace-nowrap">{x.boys}B • {x.girls}G • <b className="text-gray-900 dark:text-white">{x.total}</b></span>
                      </div>
                      <div className="h-1.5 mt-1 rounded-full bg-gray-100 dark:bg-slate-700 overflow-hidden flex">
                        <div className="h-full bg-sky-500" style={{ width: `${(x.boys / maxClass) * 100}%` }} />
                        <div className="h-full bg-pink-500" style={{ width: `${(x.girls / maxClass) * 100}%` }} />
                        <div className="h-full bg-violet-400" style={{ width: `${(Math.max(0, x.total - x.boys - x.girls) / maxClass) * 100}%` }} />
                      </div>
                    </button>
                    <button onClick={() => navigate(`/students?classId=${x.classId}`)} className="flex-none p-1 rounded text-blue-600 dark:text-blue-400 hover:bg-blue-50 dark:hover:bg-blue-500/10" title="Students of this class"><ChevronRight className="w-4 h-4" /></button>
                  </div>
                  {open && (
                    <div className="px-2.5 pb-2 flex flex-wrap gap-1.5">
                      {x.sections.map((s: any) => (
                        <button key={s.sectionId} onClick={() => navigate(`/students?classId=${x.classId}&sectionId=${s.sectionId}`)}
                          className={`text-[13px] font-semibold px-2 py-1 rounded-lg border ${s.hasTeacher ? "border-gray-300 dark:border-slate-600" : "border-amber-400 bg-amber-50 dark:bg-amber-500/10"} hover:border-blue-400`}
                          title={s.hasTeacher ? "View students" : "No class teacher in this section"}>
                          {s.name}: {s.count}{!s.hasTeacher && " ⚠"}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
          <p className="flex-none px-3 py-1.5 border-t border-gray-200 dark:border-slate-700 text-[12px] text-gray-500 dark:text-gray-400">
            <span className="inline-block w-2 h-2 rounded-full bg-sky-500 mr-1" />Boys <span className="inline-block w-2 h-2 rounded-full bg-pink-500 ml-2 mr-1" />Girls • Click a class = sections, › = student list
          </p>
        </div>

        {/* Column 2: Data fix + category */}
        <div className="flex flex-col gap-3 lg:min-h-0">
          <div className={`${panel} flex flex-col lg:flex-1 lg:min-h-0 max-h-[420px] lg:max-h-none`}>
            <PanelHead title="Fix student data" count={totalIssues} icon={AlertCircle} t="red" />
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
              {!curIssue.count ? <Empty ok text={loading && !data ? "Loading..." : "All student data is complete"} /> : curIssue.list.map((s: any) => (
                <div key={s.id} className="flex items-center gap-2 rounded-lg border border-gray-200 dark:border-slate-700 px-2.5 py-1.5">
                  <div className="flex-1 min-w-0">
                    <p className="text-[15px] font-semibold truncate">{s.name}</p>
                    <p className="text-[13px] text-gray-500 dark:text-gray-400 truncate">{s.className} • {s.admissionNo}</p>
                  </div>
                  <button onClick={() => navigate(`/students/${s.id}/edit`)} className="flex-none text-[13px] font-bold px-2.5 py-1 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white">Edit</button>
                </div>
              ))}
              {curIssue.count > curIssue.list.length && <p className="text-[12px] text-center text-gray-500 dark:text-gray-400 py-1">Showing first {curIssue.list.length} of {curIssue.count}</p>}
            </div>
          </div>
          <div className={`${panel} flex-none`}>
            <PanelHead title="Category" icon={Tag} t="purple" action="Reports" onAction={() => navigate("/students/reports")} />
            <div className="p-3">
              {!cats.length ? <Empty text="—" /> : (
                <>
                  <div className="h-3 rounded-full overflow-hidden flex bg-gray-100 dark:bg-slate-700">
                    {cats.map((x, i) => <div key={x.name} title={`${x.name}: ${x.count}`} className={x.name === "Not set" ? "bg-gray-300 dark:bg-slate-500" : ["bg-indigo-500", "bg-emerald-500", "bg-amber-500", "bg-sky-500", "bg-pink-500", "bg-violet-500", "bg-teal-500"][i % 7]} style={{ width: `${(x.count / catTotal) * 100}%` }} />)}
                  </div>
                  <div className="flex flex-wrap gap-x-3 gap-y-1 mt-2 text-[13px]">
                    {cats.map((x, i) => (
                      <span key={x.name} className="inline-flex items-center gap-1">
                        <span className={`w-2.5 h-2.5 rounded-full ${x.name === "Not set" ? "bg-gray-300 dark:bg-slate-500" : ["bg-indigo-500", "bg-emerald-500", "bg-amber-500", "bg-sky-500", "bg-pink-500", "bg-violet-500", "bg-teal-500"][i % 7]}`} />
                        <b>{x.name}</b> {x.count} ({Math.round((x.count / catTotal) * 100)}%)
                      </span>
                    ))}
                  </div>
                </>
              )}
            </div>
          </div>
        </div>

        {/* Column 3: Recent admissions + trend + birthdays */}
        <div className="flex flex-col gap-3 lg:min-h-0">
          <div className={`${panel} flex flex-col lg:flex-1 lg:min-h-0 max-h-[420px] lg:max-h-none`}>
            <PanelHead title="Recent admissions" count={recent.length} icon={History} t="green" action="Add new" onAction={() => navigate("/students/new-admission")} />
            <div className="p-2 space-y-1 overflow-auto flex-1 min-h-0">
              {!recent.length ? <Empty text={loading && !data ? "Loading..." : "No admissions yet"} /> : recent.map((s) => (
                <button key={s.id} onClick={() => navigate(`/students/${s.id}/profile`)} className="w-full flex items-center gap-2 rounded-lg border border-gray-200 dark:border-slate-700 px-2.5 py-1.5 text-left hover:bg-gray-50 dark:hover:bg-slate-700/50">
                  <span className="w-8 h-8 flex-none rounded-full bg-green-100 dark:bg-green-500/15 text-green-700 dark:text-green-300 flex items-center justify-center text-[13px] font-bold">{(s.name || "?")[0]}</span>
                  <div className="flex-1 min-w-0">
                    <p className="text-[15px] font-semibold truncate">{s.name}</p>
                    <p className="text-[13px] text-gray-500 dark:text-gray-400 truncate">{s.className} • {s.admissionNo}</p>
                  </div>
                  <span className="flex-none text-[12px] text-gray-500 dark:text-gray-400">{new Date(s.admissionDate).toLocaleDateString("en-IN", { day: "2-digit", month: "short" })}</span>
                </button>
              ))}
            </div>
            {trend.length > 0 && (
              <div className="flex-none px-3 py-2 border-t border-gray-200 dark:border-slate-700">
                <p className="text-[12px] font-semibold text-gray-500 dark:text-gray-400 mb-1">Admissions — last 6 months</p>
                <div className="flex items-end gap-1.5 h-12">
                  {trend.map((m, i) => (
                    <div key={m.month} className="flex-1 flex flex-col items-center gap-0.5" title={`${m.label}: ${m.count}`}>
                      <span className="text-[11px] text-gray-600 dark:text-gray-300">{m.count}</span>
                      <div className={`w-full rounded-t ${i === trend.length - 1 ? "bg-orange-500" : "bg-gray-300 dark:bg-slate-600"}`} style={{ height: `${Math.max(3, (m.count / trendMax) * 28)}px` }} />
                    </div>
                  ))}
                </div>
                <div className="flex gap-1.5">{trend.map((m) => <span key={m.month} className="flex-1 text-center text-[11px] text-gray-500 dark:text-gray-400">{m.label}</span>)}</div>
              </div>
            )}
          </div>
          {bdays.length > 0 && (
            <div className={`${panel} flex-none`}>
              <PanelHead title="Birthdays today" count={bdays.length} icon={Cake} t="pink" action="Send SMS" onAction={() => navigate("/communication/sms")} />
              <div className="p-2 space-y-1 max-h-[120px] overflow-auto">
                {bdays.map((s) => (
                  <div key={s.id} className="flex items-center gap-2 px-1">
                    <button onClick={() => navigate(`/students/${s.id}/profile`)} className="flex-1 min-w-0 text-left text-[14px] truncate hover:underline"><b>{s.name}</b> <span className="text-gray-500 dark:text-gray-400">· {s.className}</span></button>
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
