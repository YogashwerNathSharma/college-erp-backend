import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import axios from "axios";
import { useNavigate } from "react-router-dom";
import {
  FileText, CalendarClock, CheckCircle2, AlertCircle, Award, BarChart3, ChevronRight, RefreshCw, Grid3X3, IdCard,
  ClipboardCheck, PencilLine, Plus, Send, Printer, Trophy, Search, GraduationCap,
} from "lucide-react";
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, PieChart, Pie, Cell } from "recharts";
import { API_BASE_URL } from "../../config/api";
import { useAcademicYear } from "../../context/AcademicYearContext";
import { DashRoot } from "../../components/dashboard-kit/DashboardKit";
import { useUrlFilters } from "../../hooks/useUrlFilters";
import { getMenuIndex } from "../../utils/menuIndex";

//////////////////////////////////////////////////////
// EXAM DASHBOARD — same look as Today Dashboard
// Data: GET /api/exam/dashboard (tenant + session from header, ?classId optional)
//////////////////////////////////////////////////////

const API = `${API_BASE_URL}/api`;
const getHeaders = () => ({ Authorization: `Bearer ${localStorage.getItem("token")}` });

type Tone = "orange" | "green" | "blue" | "red" | "purple" | "amber" | "teal" | "pink" | "indigo" | "cyan" | "gray";
const tone: Record<Tone, { icon: string; text: string; badge: string; bar: string }> = {
  orange: { icon: "text-orange-600 dark:text-orange-400", text: "text-orange-700 dark:text-orange-300", badge: "bg-orange-100 text-orange-800 dark:bg-orange-500/15 dark:text-orange-300", bar: "bg-orange-500" },
  green: { icon: "text-green-600 dark:text-green-400", text: "text-green-700 dark:text-green-300", badge: "bg-green-100 text-green-800 dark:bg-green-500/15 dark:text-green-300", bar: "bg-green-500" },
  blue: { icon: "text-blue-600 dark:text-blue-400", text: "text-blue-700 dark:text-blue-300", badge: "bg-blue-100 text-blue-800 dark:bg-blue-500/15 dark:text-blue-300", bar: "bg-blue-500" },
  red: { icon: "text-red-600 dark:text-red-400", text: "text-red-700 dark:text-red-300", badge: "bg-red-100 text-red-800 dark:bg-red-500/15 dark:text-red-300", bar: "bg-red-500" },
  purple: { icon: "text-violet-600 dark:text-violet-400", text: "text-violet-700 dark:text-violet-300", badge: "bg-violet-100 text-violet-800 dark:bg-violet-500/15 dark:text-violet-300", bar: "bg-violet-500" },
  amber: { icon: "text-amber-600 dark:text-amber-400", text: "text-amber-700 dark:text-amber-300", badge: "bg-amber-100 text-amber-900 dark:bg-amber-500/15 dark:text-amber-300", bar: "bg-amber-500" },
  teal: { icon: "text-teal-600 dark:text-teal-400", text: "text-teal-700 dark:text-teal-300", badge: "bg-teal-100 text-teal-800 dark:bg-teal-500/15 dark:text-teal-300", bar: "bg-teal-500" },
  pink: { icon: "text-pink-600 dark:text-pink-400", text: "text-pink-700 dark:text-pink-300", badge: "bg-pink-100 text-pink-800 dark:bg-pink-500/15 dark:text-pink-300", bar: "bg-pink-500" },
  indigo: { icon: "text-indigo-600 dark:text-indigo-400", text: "text-indigo-700 dark:text-indigo-300", badge: "bg-indigo-100 text-indigo-800 dark:bg-indigo-500/15 dark:text-indigo-300", bar: "bg-indigo-500" },
  cyan: { icon: "text-cyan-600 dark:text-cyan-400", text: "text-cyan-700 dark:text-cyan-300", badge: "bg-cyan-100 text-cyan-800 dark:bg-cyan-500/15 dark:text-cyan-300", bar: "bg-cyan-500" },
  gray: { icon: "text-gray-500 dark:text-gray-400", text: "text-gray-700 dark:text-gray-300", badge: "bg-gray-100 text-gray-700 dark:bg-slate-700 dark:text-gray-300", bar: "bg-gray-400" },
};
const kpiTint: Partial<Record<Tone, string>> = {
  blue: "from-sky-50 via-white to-white border-sky-200 hover:border-sky-300 dark:from-sky-500/10 dark:via-slate-800 dark:to-slate-800 dark:border-sky-500/30",
  amber: "from-amber-50 via-white to-white border-amber-200 hover:border-amber-300 dark:from-amber-500/10 dark:via-slate-800 dark:to-slate-800 dark:border-amber-500/30",
  red: "from-rose-50 via-white to-white border-rose-200 hover:border-rose-300 dark:from-rose-500/10 dark:via-slate-800 dark:to-slate-800 dark:border-rose-500/30",
  indigo: "from-indigo-50 via-white to-white border-indigo-200 hover:border-indigo-300 dark:from-indigo-500/10 dark:via-slate-800 dark:to-slate-800 dark:border-indigo-500/30",
  green: "from-emerald-50 via-white to-white border-emerald-200 hover:border-emerald-300 dark:from-emerald-500/10 dark:via-slate-800 dark:to-slate-800 dark:border-emerald-500/30",
  purple: "from-violet-50 via-white to-white border-violet-200 hover:border-violet-300 dark:from-violet-500/10 dark:via-slate-800 dark:to-slate-800 dark:border-violet-500/30",
};
const kpiBar: Partial<Record<Tone, string>> = { blue: "bg-blue-600", amber: "bg-amber-500", red: "bg-red-600", indigo: "bg-indigo-600", green: "bg-green-600", purple: "bg-violet-600" };
const tileStyle: Partial<Record<Tone, { card: string; chip: string }>> = {
  blue: { card: "bg-gradient-to-br from-sky-100 via-blue-50 to-indigo-50 border-blue-200 hover:border-blue-400 dark:from-blue-500/25 dark:via-slate-800 dark:to-slate-800 dark:border-blue-500/40", chip: "bg-gradient-to-br from-sky-500 to-blue-600 shadow-blue-500/40" },
  green: { card: "bg-gradient-to-br from-emerald-100 via-emerald-50 to-lime-50 border-emerald-200 hover:border-emerald-400 dark:from-emerald-500/25 dark:via-slate-800 dark:to-slate-800 dark:border-emerald-500/40", chip: "bg-gradient-to-br from-emerald-500 to-green-600 shadow-emerald-500/40" },
  purple: { card: "bg-gradient-to-br from-violet-100 via-purple-50 to-fuchsia-50 border-violet-200 hover:border-violet-400 dark:from-violet-500/25 dark:via-slate-800 dark:to-slate-800 dark:border-violet-500/40", chip: "bg-gradient-to-br from-violet-500 to-purple-600 shadow-violet-500/40" },
  orange: { card: "bg-gradient-to-br from-orange-100 via-orange-50 to-amber-50 border-orange-200 hover:border-orange-400 dark:from-orange-500/25 dark:via-slate-800 dark:to-slate-800 dark:border-orange-500/40", chip: "bg-gradient-to-br from-orange-500 to-amber-500 shadow-orange-500/40" },
  teal: { card: "bg-gradient-to-br from-teal-100 via-teal-50 to-cyan-50 border-teal-200 hover:border-teal-400 dark:from-teal-500/25 dark:via-slate-800 dark:to-slate-800 dark:border-teal-500/40", chip: "bg-gradient-to-br from-teal-500 to-emerald-600 shadow-teal-500/40" },
  indigo: { card: "bg-gradient-to-br from-indigo-100 via-indigo-50 to-violet-50 border-indigo-200 hover:border-indigo-400 dark:from-indigo-500/25 dark:via-slate-800 dark:to-slate-800 dark:border-indigo-500/40", chip: "bg-gradient-to-br from-indigo-500 to-violet-600 shadow-indigo-500/40" },
  pink: { card: "bg-gradient-to-br from-pink-100 via-pink-50 to-rose-50 border-pink-200 hover:border-pink-400 dark:from-pink-500/25 dark:via-slate-800 dark:to-slate-800 dark:border-pink-500/40", chip: "bg-gradient-to-br from-pink-500 to-fuchsia-600 shadow-pink-500/40" },
  amber: { card: "bg-gradient-to-br from-amber-100 via-yellow-50 to-orange-50 border-amber-200 hover:border-amber-400 dark:from-amber-500/25 dark:via-slate-800 dark:to-slate-800 dark:border-amber-500/40", chip: "bg-gradient-to-br from-amber-400 to-orange-500 shadow-amber-500/40" },
};

// Exam status → label, colour, next step
const STATUS: Record<string, { label: string; t: Tone; hint: string; action: string; to: (id: string) => string }> = {
  UPCOMING: { label: "Upcoming", t: "blue", hint: "Exam has not started yet", action: "Schedule", to: (id) => `/exam-schedule/${id}` },
  ONGOING: { label: "Ongoing", t: "purple", hint: "Exam is in progress", action: "Enter marks", to: (id) => `/exams/${id}/marks` },
  MARKS_PENDING: { label: "Marks pending", t: "red", hint: "Exam is over, marks not entered", action: "Enter marks", to: (id) => `/exams/${id}/marks` },
  RESULT_PENDING: { label: "Result pending", t: "orange", hint: "Marks entered — generate the result", action: "Generate result", to: (id) => `/exams/${id}/results` },
  MARKS_INCOMPLETE: { label: "Marks incomplete", t: "amber", hint: "Some students/subjects still have no marks", action: "Complete marks", to: (id) => `/exams/${id}/marks` },
  READY_TO_PUBLISH: { label: "Ready to publish", t: "teal", hint: "Result is ready but not published", action: "Publish", to: (id) => `/exams/${id}/results` },
  NOT_SCHEDULED: { label: "No date", t: "gray", hint: "Exam date is not set", action: "Set date", to: (id) => `/exams/edit/${id}` },
  PUBLISHED: { label: "Published", t: "green", hint: "Result published", action: "View result", to: (id) => `/exams/${id}/results` },
};
const stOf = (s: string) => STATUS[s] || STATUS.NOT_SCHEDULED;

const ACTIONS: { label: string; hint: string; icon: any; t: Tone; to: string }[] = [
  { label: "All Exams", hint: "List & manage", icon: FileText, t: "blue", to: "/exams" },
  { label: "Create Exam", hint: "New exam", icon: Plus, t: "green", to: "/exams/create" },
  { label: "Enter Marks", hint: "Pick an exam", icon: PencilLine, t: "purple", to: "/exams" },
  { label: "Report Card", hint: "Print / view", icon: GraduationCap, t: "orange", to: "/report-card-select" },
  { label: "Exam Reports", hint: "Analysis", icon: BarChart3, t: "indigo", to: "/exam-reports" },
  { label: "Grade Settings", hint: "Grade scale", icon: ClipboardCheck, t: "teal", to: "/grade-settings" },
  { label: "Admit Card", hint: "Print cards", icon: IdCard, t: "pink", to: "/exam-admit-card" },
  { label: "Seating Plan", hint: "Rooms & seats", icon: Grid3X3, t: "amber", to: "/exam-seating-plan" },
  { label: "Date Sheet", hint: "Print schedule", icon: Printer, t: "blue", to: "/exam-schedule-print" },
];
const canOpen = (to: string) => {
  let role = "";
  try { role = String(JSON.parse(localStorage.getItem("user") || "{}")?.role || "").toUpperCase(); } catch {}
  if (role === "ADMIN" || role === "SUPER_ADMIN") return true;
  const menu = getMenuIndex().map((m: any) => m.path);
  if (!menu.length) return true;
  const seg = (x: string) => x.split("/")[1] || "";
  return menu.includes(to) || menu.some((m: string) => seg(m) === seg(to));
};

const panel = "bg-white dark:bg-slate-800 border border-gray-200 dark:border-slate-700 rounded-xl min-w-0 dash-panel";
const fmtDate = (d?: string | null) => (d ? new Date(d).toLocaleDateString("en-IN", { day: "2-digit", month: "short" }) : "—");
const dateRange = (a?: string | null, b?: string | null) => (!a ? "No date set" : !b || fmtDate(a) === fmtDate(b) ? fmtDate(a) : `${fmtDate(a)} – ${fmtDate(b)}`);
const whenText = (days: number | null) => (days === null ? "" : days <= 0 ? "Today / ongoing" : days === 1 ? "Tomorrow" : `In ${days} days`);
const classLabel = (x: any) => `${x.className}${x.sectionName ? " - " + x.sectionName : ""}`;

function PanelHead({ title, count, action, onAction, icon: Icon, t }: { title: string; count?: number | string; action?: string; onAction?: () => void; icon: any; t: Tone }) {
  return (
    <div className="flex items-center justify-between gap-2 px-3 py-2 border-b border-gray-200 dark:border-slate-700">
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
    <div className="h-full min-h-[90px] flex flex-col items-center justify-center gap-1 text-[15px] text-gray-500 dark:text-gray-400 p-3 text-center">
      {ok && <CheckCircle2 className="w-6 h-6 text-green-500" />}
      {text}
    </div>
  );
}
function Badge({ status }: { status: string }) {
  const s = stOf(status);
  return <span className={`inline-block text-[12px] font-bold px-2 py-0.5 rounded-full whitespace-nowrap ${tone[s.t].badge}`} title={s.hint}>{s.label}</span>;
}
function Progress({ done, total }: { done: number; total: number }) {
  const pct = total ? Math.min(100, Math.round((done / total) * 100)) : 0;
  return (
    <div className="min-w-[90px]" title={`Marks entered for ${done} of ${total} students`}>
      <div className="h-1.5 rounded-full bg-gray-200 dark:bg-slate-700 overflow-hidden">
        <div className={`h-full ${pct >= 100 ? "bg-green-500" : pct > 0 ? "bg-amber-500" : "bg-gray-300"}`} style={{ width: `${pct}%` }} />
      </div>
      <p className="text-[12px] text-gray-500 dark:text-gray-400 mt-0.5">{done}/{total} students</p>
    </div>
  );
}

const FILTERS: { id: string; label: string; match: (s: string) => boolean }[] = [
  { id: "all", label: "All", match: () => true },
  { id: "todo", label: "Action needed", match: (s) => ["MARKS_PENDING", "RESULT_PENDING", "MARKS_INCOMPLETE", "READY_TO_PUBLISH", "NOT_SCHEDULED"].includes(s) },
  { id: "upcoming", label: "Upcoming", match: (s) => s === "UPCOMING" || s === "ONGOING" },
  { id: "published", label: "Published", match: (s) => s === "PUBLISHED" },
];
const PER_PAGE = 10;

export default function ExamDashboard() {
  const navigate = useNavigate();
  const { selectedAcademicYearId, selectedAcademicYear, academicYears, setSelectedAcademicYear } = useAcademicYear() as any;
  const [urlFilters, setUrlFilter] = useUrlFilters({ classId: "" });
  const classId = urlFilters.classId;

  const [classes, setClasses] = useState<{ id: string; name: string }[]>([]);
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [updatedAt, setUpdatedAt] = useState<Date | null>(null);
  const [filter, setFilter] = useState("all");
  const [q, setQ] = useState("");
  const [page, setPage] = useState(0);

  // Classes of the selected session
  useEffect(() => {
    let alive = true;
    axios.get(`${API}/class`, { headers: getHeaders() })
      .then((r) => { if (alive) { const l = r.data?.data || r.data || []; setClasses(Array.isArray(l) ? l : []); } })
      .catch(() => alive && setClasses([]));
    return () => { alive = false; };
  }, [selectedAcademicYearId]);

  const reqId = useRef(0);
  const load = useCallback(async (silent = false, fresh = false) => {
    const id = ++reqId.current;
    if (!silent) setLoading(true);
    try {
      const params: any = {};
      if (classId) params.classId = classId;
      if (selectedAcademicYearId) params.academicYearId = selectedAcademicYearId;
      if (fresh) params.fresh = 1;
      const res = await axios.get(`${API}/exam/dashboard`, { params, headers: getHeaders(), timeout: 30000 });
      if (id !== reqId.current) return;
      if (res.data?.success === false) throw { response: { data: res.data } };
      setData(res.data?.data || null);
      setError("");
      setUpdatedAt(new Date());
    } catch (e: any) {
      if (id !== reqId.current) return;
      setError(e?.response?.data?.message || (e?.code === "ECONNABORTED" ? "Server is taking too long" : e?.message) || "Could not load exam dashboard");
    } finally {
      if (id === reqId.current) setLoading(false);
    }
  }, [classId, selectedAcademicYearId]);

  useEffect(() => { setData(null); setPage(0); load(); }, [load]);
  useEffect(() => { setPage(0); }, [filter, q]);
  // Refresh when user comes back to this tab
  useEffect(() => {
    const onVisible = () => { if (document.visibilityState === "visible") load(true); };
    document.addEventListener("visibilitychange", onVisible);
    return () => document.removeEventListener("visibilitychange", onVisible);
  }, [load]);

  const st = data?.stats || {};
  const exams: any[] = data?.exams || [];
  const actionItems: any[] = data?.actionItems || [];
  const upcoming: any[] = data?.upcomingExams || [];
  const recent: any[] = data?.recentResults || [];
  const examResults: any[] = data?.examResults || [];
  const grades: any[] = data?.gradeDistribution || [];
  const toppers: any[] = st.classToppers || [];
  const tiles = ACTIONS.filter((a) => canOpen(a.to));

  const filtered = useMemo(() => {
    const f = FILTERS.find((x) => x.id === filter) || FILTERS[0];
    const term = q.trim().toLowerCase();
    return exams.filter((x) => f.match(x.status) && (!term || `${x.name} ${x.className} ${x.sectionName} ${x.type}`.toLowerCase().includes(term)));
  }, [exams, filter, q]);
  const pages = Math.max(1, Math.ceil(filtered.length / PER_PAGE));
  const pageRows = filtered.slice(page * PER_PAGE, page * PER_PAGE + PER_PAGE);

  const next = upcoming[0];
  const sk = <span className="inline-block w-20 h-6 rounded bg-gray-200 dark:bg-slate-700 animate-pulse" />;
  const v = (x: any) => (loading && !data ? sk : x);
  const kpis: { label: string; value: any; sub: string; t: Tone; link: string; onClick: () => void; icon: any }[] = [
    { label: "Total exams", value: v(st.totalExams ?? 0), sub: `${st.publishedResults ?? 0} published • ${st.upcomingExams ?? 0} upcoming`, t: "blue", link: "All exams", onClick: () => navigate("/exams"), icon: FileText },
    { label: "Upcoming / ongoing", value: v((st.upcomingExams ?? 0) + (st.ongoingExams ?? 0)), sub: next ? `Next: ${next.name} · ${classLabel(next)} · ${whenText(next.daysLeft)}` : "No upcoming exams", t: "indigo", link: "View", onClick: () => setFilter("upcoming"), icon: CalendarClock },
    { label: "Marks / result pending", value: v(st.marksPending ?? 0), sub: (st.marksPending ?? 0) ? "Exams over — marks or result pending" : "All marks are entered", t: (st.marksPending ?? 0) ? "red" : "green", link: "Fix now", onClick: () => setFilter("todo"), icon: PencilLine },
    { label: "Pending publish", value: v(st.readyToPublish ?? 0), sub: (st.readyToPublish ?? 0) ? "Results ready — publish them" : "Nothing pending", t: "amber", link: "Review", onClick: () => setFilter("todo"), icon: Send },
    { label: "Pass %", value: v(st.averagePassPercent === null || st.averagePassPercent === undefined ? "—" : `${st.averagePassPercent}%`), sub: st.passCount || st.failCount ? `${st.passCount} pass • ${st.failCount} fail${st.pendingCount ? ` • ${st.pendingCount} incomplete (not counted)` : ""}` : "No complete results yet", t: "green", link: "Reports", onClick: () => navigate("/exam-reports"), icon: CheckCircle2 },
    { label: "Top scorer", value: v(st.topScorer ? `${st.topScorer.percentage}%` : "—"), sub: st.topScorer ? `${st.topScorer.name} · ${st.topScorer.className}${st.topScorer.examName ? " · " + st.topScorer.examName : ""}` : "No complete results yet", t: "purple", link: "Report card", onClick: () => navigate("/report-card-select"), icon: Trophy },
  ];

  return (
    <DashRoot className="flex flex-col gap-3 text-gray-900 dark:text-gray-100 p-3 sm:p-4 max-w-[1600px] mx-auto">
      {/* ═════ Header ═════ */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-2">
        <div className="min-w-0">
          <h1 className="text-xl font-bold text-gray-900 dark:text-white">Exam Dashboard</h1>
          <p className="text-[13px] text-gray-500 dark:text-gray-400">
            Exams, marks entry and results — in one place{updatedAt ? ` • Updated ${updatedAt.toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" })}` : ""}
          </p>
        </div>
        <div className="flex items-center gap-2 flex-wrap">
          <label className={`h-10 pl-3 pr-1 inline-flex items-center gap-2 rounded-lg border text-[15px] ${selectedAcademicYear && !selectedAcademicYear.isCurrent ? "border-amber-400 bg-amber-50 dark:bg-amber-500/10 dark:border-amber-500/50" : "border-gray-300 dark:border-slate-600 bg-white dark:bg-slate-800"}`}
            title={selectedAcademicYear && !selectedAcademicYear.isCurrent ? "This is not the current session" : "Academic session"}>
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
          <select value={classId} onChange={(e) => setUrlFilter("classId", e.target.value)} aria-label="Class"
            className="h-10 px-3 rounded-lg border border-gray-300 dark:border-slate-600 bg-white dark:bg-slate-800 text-[15px] font-semibold text-gray-800 dark:text-gray-100">
            <option value="">All classes</option>
            {classes.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
          <button onClick={() => load(false, true)} title="Refresh"
            className="h-10 px-3 inline-flex items-center gap-1.5 rounded-lg border border-gray-300 dark:border-slate-600 bg-white dark:bg-slate-800 text-[15px] font-semibold text-gray-700 dark:text-gray-200 hover:bg-gray-50 dark:hover:bg-slate-700">
            <span className={`w-2 h-2 rounded-full ${error ? "bg-red-500" : updatedAt ? "bg-green-500" : "bg-gray-400"}`} />
            <RefreshCw className={`w-4 h-4 ${loading ? "animate-spin" : ""}`} /><span className="hidden sm:inline">Refresh</span>
          </button>
        </div>
      </div>

      {/* ═════ Quick actions ═════ */}
      <section className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 xl:grid-cols-9 gap-2">
        {tiles.map((a) => {
          const ts = tileStyle[a.t] || tileStyle.blue!;
          return (
            <button key={a.label} onClick={() => navigate(a.to)} title={`${a.label} — ${a.hint}`}
              className={`dash-tile group min-w-0 text-left p-2.5 rounded-xl border shadow-sm hover:shadow-lg hover:-translate-y-0.5 transition-all duration-200 ${ts.card}`}>
              <div className="flex items-center gap-2 xl:flex-col xl:gap-1 xl:text-center">
                <span className={`w-9 h-9 flex-none rounded-xl flex items-center justify-center shadow-md group-hover:scale-110 transition-transform ${ts.chip}`}><a.icon className="w-5 h-5 text-white" strokeWidth={2.3} /></span>
                <div className="min-w-0 xl:w-full">
                  <p className="text-[15px] xl:text-[13px] font-bold leading-tight truncate text-gray-900 dark:text-white">{a.label}</p>
                  <p className="text-[13px] truncate text-gray-600 dark:text-gray-300">{a.hint}</p>
                </div>
              </div>
            </button>
          );
        })}
      </section>

      {error && (
        <div className="rounded-lg border border-red-300 dark:border-red-500/40 bg-red-50 dark:bg-red-500/10 text-red-700 dark:text-red-300 px-3 py-2 text-[15px] flex items-center justify-between gap-3">
          <span className="min-w-0 truncate" title={error}>{data ? "Update failed — showing last data. " : ""}{error}</span>
          <button onClick={() => load(false, true)} className="font-bold underline flex-none">Try again</button>
        </div>
      )}

      {/* ═════ KPIs ═════ */}
      <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-2">
        {kpis.map((k) => (
          <button key={k.label} onClick={k.onClick} className={`dash-kpi relative min-w-0 text-left px-3 py-2.5 rounded-xl border overflow-hidden bg-gradient-to-br hover:shadow-md hover:-translate-y-px transition ${kpiTint[k.t] || kpiTint.blue}`}>
            <span className={`absolute left-0 top-0 bottom-0 w-1 ${kpiBar[k.t] || "bg-blue-600"}`} />
            <div className="flex items-center justify-between gap-2 mb-1">
              <div className="flex items-center gap-2 min-w-0">
                {k.icon && (
                  <span className={`w-8 h-8 flex-none rounded-lg flex items-center justify-center shadow-sm ${(tileStyle[k.t] || tileStyle.blue).chip}`}>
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

      {/* ═════ Work panels ═════ */}
      <section className="grid grid-cols-1 lg:grid-cols-3 gap-3">
        <div className={`${panel} flex flex-col`}>
          <PanelHead title="Action needed" count={actionItems.length} icon={AlertCircle} t="red" action={actionItems.length ? "View all" : undefined} onAction={() => setFilter("todo")} />
          <div className="p-2 space-y-1.5 overflow-auto max-h-[340px]">
            {!actionItems.length ? <Empty ok text={loading && !data ? "Loading..." : "All done — no exam pending"} /> : actionItems.slice(0, 8).map((x) => {
              const s = stOf(x.status);
              return (
                <div key={x.id} className={`flex items-center gap-2 rounded-lg border px-2.5 py-2 border-gray-200 dark:border-slate-700`}>
                  <span className={`w-1.5 self-stretch rounded-full ${tone[s.t].bar}`} />
                  <div className="flex-1 min-w-0">
                    <p className="text-[15px] font-semibold truncate">{x.name} <span className="font-normal text-gray-500 dark:text-gray-400">· {classLabel(x)}</span></p>
                    <p className={`text-[13px] truncate ${tone[s.t].text}`}>{s.hint}{x.status === "MARKS_INCOMPLETE" && x.pending ? ` (${x.pending} students)` : ""}</p>
                  </div>
                  <button onClick={() => navigate(s.to(x.id))} className="flex-none text-[13px] font-bold px-2.5 py-1 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white whitespace-nowrap">{s.action}</button>
                </div>
              );
            })}
          </div>
        </div>

        <div className={`${panel} flex flex-col`}>
          <PanelHead title="Upcoming exams" count={upcoming.length} icon={CalendarClock} t="blue" action="Date sheet" onAction={() => navigate("/exam-schedule-print")} />
          <div className="p-2 space-y-1.5 overflow-auto max-h-[340px]">
            {!upcoming.length ? <Empty text={loading && !data ? "Loading..." : "No upcoming exams"} /> : upcoming.map((x) => (
              <button key={x.id} onClick={() => navigate(`/exam-schedule/${x.id}`)} className="w-full flex items-center gap-3 rounded-lg border border-gray-200 dark:border-slate-700 px-2.5 py-2 text-left hover:bg-gray-50 dark:hover:bg-slate-700/50">
                <div className="w-12 flex-none text-center rounded-lg bg-blue-50 dark:bg-blue-500/10 py-1">
                  <p className="text-[11px] font-bold uppercase text-blue-700 dark:text-blue-300">{x.startDate ? new Date(x.startDate).toLocaleDateString("en-IN", { month: "short" }) : "—"}</p>
                  <p className="text-lg font-bold leading-none text-blue-800 dark:text-blue-200">{x.startDate ? new Date(x.startDate).getDate() : "?"}</p>
                </div>
                <div className="flex-1 min-w-0">
                  <p className="text-[15px] font-semibold truncate">{x.name}</p>
                  <p className="text-[13px] text-gray-500 dark:text-gray-400 truncate">{classLabel(x)} • {dateRange(x.startDate, x.endDate)}</p>
                </div>
                <span className={`flex-none text-[12px] font-bold px-2 py-0.5 rounded-full ${x.status === "ONGOING" ? tone.purple.badge : tone.blue.badge}`}>{x.status === "ONGOING" ? "Ongoing" : whenText(x.daysLeft)}</span>
              </button>
            ))}
          </div>
        </div>

        <div className={`${panel} flex flex-col`}>
          <PanelHead title="Recent results" count={recent.length} icon={Send} t="green" action="Reports" onAction={() => navigate("/exam-reports")} />
          <div className="p-2 space-y-1.5 overflow-auto max-h-[340px]">
            {!recent.length ? <Empty text={loading && !data ? "Loading..." : "No results published yet"} /> : recent.map((x) => (
              <button key={x.id} onClick={() => navigate(`/exams/${x.id}/results`)} className="w-full flex items-center gap-3 rounded-lg border border-gray-200 dark:border-slate-700 px-2.5 py-2 text-left hover:bg-gray-50 dark:hover:bg-slate-700/50">
                <div className="flex-1 min-w-0">
                  <p className="text-[15px] font-semibold truncate">{x.examName} <span className="font-normal text-gray-500 dark:text-gray-400">· {x.className}</span></p>
                  <p className="text-[13px] text-gray-500 dark:text-gray-400 truncate">Avg {x.avgMarks}%{x.topScorer ? ` • Topper: ${x.topScorer}` : ""}</p>
                </div>
                <span className={`flex-none text-[13px] font-bold px-2 py-0.5 rounded-full ${x.passPercent >= 75 ? tone.green.badge : x.passPercent >= 50 ? tone.amber.badge : tone.red.badge}`}>{x.passPercent}% pass</span>
              </button>
            ))}
          </div>
        </div>
      </section>

      {/* ═════ Charts ═════ */}
      <section className="grid grid-cols-1 lg:grid-cols-3 gap-3">
        <div className={`${panel} lg:col-span-2`}>
          <PanelHead title="Pass vs Fail (exam-wise)" icon={BarChart3} t="indigo" action="Detailed report" onAction={() => navigate("/exam-reports")} />
          <div className="p-3">
            {!examResults.length ? <Empty text="No complete results yet — they will show here once marks are entered" /> : (
              <>
                <ResponsiveContainer width="100%" height={260}>
                  <BarChart data={examResults} margin={{ left: -18, right: 8 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e5e7eb" vertical={false} />
                    <XAxis dataKey="name" axisLine={false} tickLine={false} tick={{ fontSize: 11, fill: "#6b7280" }} interval={0} angle={examResults.length > 5 ? -20 : 0} textAnchor={examResults.length > 5 ? "end" : "middle"} height={examResults.length > 5 ? 60 : 30} />
                    <YAxis axisLine={false} tickLine={false} tick={{ fontSize: 11, fill: "#6b7280" }} domain={[0, 100]} unit="%" />
                    <Tooltip contentStyle={{ borderRadius: 12, border: "1px solid #e5e7eb" }}
                      formatter={(value: any, name: any, item: any) => {
                        const p = item?.payload || {};
                        return name === "Pass" ? [`${value}% (${p.passCount} students)`, "Pass"] : [`${value}% (${p.failCount} students)`, "Fail"];
                      }} />
                    <Bar dataKey="pass" name="Pass" stackId="r" fill="#10b981" barSize={30} />
                    <Bar dataKey="fail" name="Fail" stackId="r" fill="#ef4444" radius={[4, 4, 0, 0]} barSize={30} />
                  </BarChart>
                </ResponsiveContainer>
                <p className="text-[12px] text-gray-500 dark:text-gray-400 mt-1">
                  <span className="inline-block w-2.5 h-2.5 rounded-sm bg-emerald-500 mr-1 align-middle" />Pass
                  <span className="inline-block w-2.5 h-2.5 rounded-sm bg-red-500 ml-3 mr-1 align-middle" />Fail
                  <span className="ml-3">• Students with incomplete marks are not counted as fail</span>
                </p>
              </>
            )}
          </div>
        </div>

        <div className={panel}>
          <PanelHead title="Grade distribution" icon={Award} t="purple" action="Grade settings" onAction={() => navigate("/grade-settings")} />
          <div className="p-3">
            {!grades.length ? <Empty text="No grades yet — shown after complete results" /> : (
              <>
                <ResponsiveContainer width="100%" height={180}>
                  <PieChart>
                    <Pie data={grades} dataKey="value" nameKey="name" cx="50%" cy="50%" innerRadius={50} outerRadius={78} paddingAngle={2}>
                      {grades.map((g, i) => <Cell key={i} fill={g.color} />)}
                    </Pie>
                    <Tooltip contentStyle={{ borderRadius: 12, border: "1px solid #e5e7eb" }} formatter={(value: any, name: any, item: any) => [`${value} students (${item?.payload?.percent}%)`, `Grade ${name}`]} />
                  </PieChart>
                </ResponsiveContainer>
                <div className="grid grid-cols-2 gap-x-3 gap-y-1 mt-2">
                  {grades.map((g, i) => (
                    <div key={i} className="flex items-center gap-1.5 text-[13px] min-w-0">
                      <span className="w-2.5 h-2.5 rounded-full flex-none" style={{ backgroundColor: g.color }} />
                      <span className="font-semibold truncate">{g.name}</span>
                      <span className="text-gray-500 dark:text-gray-400 ml-auto">{g.value} ({g.percent}%)</span>
                    </div>
                  ))}
                </div>
              </>
            )}
          </div>
        </div>
      </section>

      {/* ═════ Exam-wise status ═════ */}
      <section className={panel}>
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-2 px-3 py-2 border-b border-gray-200 dark:border-slate-700">
          <h2 className="flex items-center gap-2 text-[15px] font-bold"><FileText className="w-4 h-4 text-blue-600 dark:text-blue-400" />Exam-wise status <span className="text-[13px] font-semibold px-1.5 rounded-full bg-gray-100 dark:bg-slate-700 text-gray-600 dark:text-gray-300">{filtered.length}</span></h2>
          <div className="flex items-center gap-2 flex-wrap">
            {FILTERS.map((f) => (
              <button key={f.id} onClick={() => setFilter(f.id)}
                className={`h-8 px-3 rounded-lg text-[13px] font-semibold border ${filter === f.id ? "bg-indigo-600 border-indigo-600 text-white" : "border-gray-300 dark:border-slate-600 text-gray-700 dark:text-gray-200 hover:bg-gray-50 dark:hover:bg-slate-700"}`}>
                {f.label}{f.id !== "all" && exams.length ? ` (${exams.filter((x) => f.match(x.status)).length})` : ""}
              </button>
            ))}
            <label className="h-8 px-2 inline-flex items-center gap-1.5 rounded-lg border border-gray-300 dark:border-slate-600 bg-white dark:bg-slate-900">
              <Search className="w-4 h-4 text-gray-400" />
              <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Exam / class search" className="w-40 bg-transparent outline-none text-[13px]" />
            </label>
          </div>
        </div>
        {!exams.length && !loading ? (
          <div className="p-6 flex flex-col items-center gap-2 text-[15px] text-gray-500 dark:text-gray-400">
            No exams created for this session{classId ? " / class" : ""}
            <button onClick={() => navigate("/exams/create")} className="px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white font-semibold">+ Create Exam</button>
          </div>
        ) : !filtered.length ? <Empty text={loading ? "Loading..." : "No exams match this filter"} /> : (
          <>
            {/* Mobile: tappable cards */}
            <div className="md:hidden p-2 space-y-1.5">
              {pageRows.map((x) => {
                const s = stOf(x.status);
                return (
                  <button key={x.id} onClick={() => navigate(s.to(x.id))} className="w-full text-left rounded-lg border border-gray-200 dark:border-slate-700 px-3 py-2.5 active:bg-gray-50 dark:active:bg-slate-700/50">
                    <div className="flex items-start justify-between gap-2">
                      <p className="text-[15px] font-semibold min-w-0 truncate">{x.name} <span className="font-normal text-gray-500 dark:text-gray-400">· {classLabel(x)}</span></p>
                      <Badge status={x.status} />
                    </div>
                    <p className="text-[13px] text-gray-500 dark:text-gray-400 mt-0.5">{dateRange(x.startDate, x.endDate)}{x.pass + x.fail > 0 ? ` • ${x.passPercent}% pass (${x.pass}P / ${x.fail}F)` : ""}</p>
                    <div className="flex items-center justify-between gap-2 mt-1.5">
                      <Progress done={x.marksEntered} total={x.students} />
                      <span className="text-[13px] font-bold text-indigo-600 dark:text-indigo-400 inline-flex items-center whitespace-nowrap">{s.action}<ChevronRight className="w-3.5 h-3.5" /></span>
                    </div>
                  </button>
                );
              })}
            </div>
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-[14px]">
                <thead>
                  <tr className="text-left text-[12px] uppercase tracking-wide text-gray-500 dark:text-gray-400 bg-gray-50 dark:bg-slate-900/40">
                    <th className="px-3 py-2">Exam</th><th className="px-3 py-2">Class</th><th className="px-3 py-2">Date</th>
                    <th className="px-3 py-2">Marks entry</th><th className="px-3 py-2">Result</th><th className="px-3 py-2">Status</th><th className="px-3 py-2 text-right">Next step</th>
                  </tr>
                </thead>
                <tbody>
                  {pageRows.map((x) => {
                    const s = stOf(x.status);
                    return (
                      <tr key={x.id} className="border-t border-gray-100 dark:border-slate-700 hover:bg-gray-50 dark:hover:bg-slate-700/40">
                        <td className="px-3 py-2"><p className="font-semibold">{x.name}</p>{x.type && <p className="text-[12px] text-gray-500 dark:text-gray-400">{x.type}</p>}</td>
                        <td className="px-3 py-2 whitespace-nowrap">{classLabel(x)}</td>
                        <td className="px-3 py-2 whitespace-nowrap">{dateRange(x.startDate, x.endDate)}</td>
                        <td className="px-3 py-2"><Progress done={x.marksEntered} total={x.students} /></td>
                        <td className="px-3 py-2 whitespace-nowrap">
                          {x.pass + x.fail > 0
                            ? <span><b className={x.passPercent >= 75 ? tone.green.text : x.passPercent >= 50 ? tone.amber.text : tone.red.text}>{x.passPercent}% pass</b><span className="text-[12px] text-gray-500 dark:text-gray-400"> · {x.pass}P / {x.fail}F{x.pending ? ` / ${x.pending} incomplete` : ""}</span></span>
                            : <span className="text-gray-400">—</span>}
                        </td>
                        <td className="px-3 py-2"><Badge status={x.status} /></td>
                        <td className="px-3 py-2 text-right">
                          <button onClick={() => navigate(s.to(x.id))} className="text-[13px] font-bold text-indigo-600 dark:text-indigo-400 hover:underline whitespace-nowrap inline-flex items-center">{s.action}<ChevronRight className="w-3.5 h-3.5" /></button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            {pages > 1 && (
              <div className="flex items-center justify-between px-3 py-2 border-t border-gray-200 dark:border-slate-700 text-[13px]">
                <span className="text-gray-500 dark:text-gray-400">{page * PER_PAGE + 1}–{Math.min(filtered.length, (page + 1) * PER_PAGE)} of {filtered.length}</span>
                <div className="flex gap-1">
                  <button disabled={page === 0} onClick={() => setPage((p) => p - 1)} className="px-2.5 py-1 rounded border border-gray-300 dark:border-slate-600 disabled:opacity-40">Prev</button>
                  <button disabled={page >= pages - 1} onClick={() => setPage((p) => p + 1)} className="px-2.5 py-1 rounded border border-gray-300 dark:border-slate-600 disabled:opacity-40">Next</button>
                </div>
              </div>
            )}
          </>
        )}
      </section>

      {/* ═════ Class toppers ═════ */}
      <section className={panel}>
        <PanelHead title="Class toppers" count={toppers.length} icon={Trophy} t="amber" action="Report cards" onAction={() => navigate("/report-card-select")} />
        {!toppers.length ? <Empty text="No complete results yet" /> : (
          <div className="p-2 grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-6 gap-2">
            {toppers.map((c, i) => (
              <div key={i} className="rounded-lg border border-amber-200 dark:border-amber-500/30 bg-gradient-to-br from-amber-50 to-white dark:from-amber-500/10 dark:to-slate-800 px-2.5 py-2 min-w-0" title={c.examName}>
                <p className="text-[12px] font-semibold text-gray-500 dark:text-gray-400 truncate">{c.className}</p>
                <p className="text-[14px] font-bold truncate">{c.name}</p>
                <p className="text-[13px] font-bold text-amber-700 dark:text-amber-300">{c.percentage}%<span className="font-normal text-gray-500 dark:text-gray-400 truncate">{c.examName ? ` · ${c.examName}` : ""}</span></p>
              </div>
            ))}
          </div>
        )}
      </section>
    </DashRoot>
  );
}
