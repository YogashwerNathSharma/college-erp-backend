import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import axios from "axios";
import { API_BASE_URL } from "../../config/api";
import { DashRoot } from "../../components/dashboard-kit/DashboardKit";
import { useUrlFilters } from "../../hooks/useUrlFilters";
import {
  Users, UserCheck, UserX, Clock, TrendingUp, ClipboardCheck,
  BarChart3, Bell, ArrowRight, RefreshCw, AlertCircle, Phone,
} from "lucide-react";
import { AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from "recharts";

const API = `${API_BASE_URL}/api`;

interface DashboardStats {
  totalStudents: number;
  presentToday: number;
  absentToday: number;
  lateToday: number;
  onLeave: number;
  attendancePercentage: string;
  todayPercentage?: number | null;
  markedToday?: number;
  weeklyTrend: { date: string; day: string; present: number; absent: number; percentage: number }[];
  classWise: { classId?: string; className: string; present: number; absent: number; total: number; percentage: number; marked?: number }[];
  absentStudents: { id: string; name: string; className: string; section: string; contact: string; daysAbsent: number }[];
  heatmapData: { classId?: string; className: string; days: { day: string; percentage: number; marked?: boolean }[] }[];
}
interface AcademicYear { id: string; name: string; isCurrent: boolean; }

const getHeaders = () => ({ Authorization: `Bearer ${localStorage.getItem("token")}` });

function heatmapClass(percentage: number, marked = true) {
  if (!marked) return "bg-slate-200 dark:bg-slate-700";
  if (percentage >= 90) return "bg-green-500";
  if (percentage >= 80) return "bg-green-300";
  if (percentage >= 70) return "bg-yellow-400";
  if (percentage >= 60) return "bg-orange-400";
  return "bg-red-400";
}

const STAT_TONE: Record<string, { card: string; chip: string; num: string }> = {
  blue: { card: "from-sky-50 to-blue-100 border-blue-200 dark:from-blue-500/15 dark:to-slate-800 dark:border-blue-500/30", chip: "bg-blue-100 text-blue-600 dark:bg-blue-500/20 dark:text-blue-300", num: "text-blue-700 dark:text-blue-300" },
  green: { card: "from-emerald-50 to-green-100 border-green-200 dark:from-green-500/15 dark:to-slate-800 dark:border-green-500/30", chip: "bg-green-100 text-green-600 dark:bg-green-500/20 dark:text-green-300", num: "text-green-700 dark:text-green-300" },
  red: { card: "from-rose-50 to-red-100 border-red-200 dark:from-red-500/15 dark:to-slate-800 dark:border-red-500/30", chip: "bg-red-100 text-red-600 dark:bg-red-500/20 dark:text-red-300", num: "text-red-700 dark:text-red-300" },
  amber: { card: "from-amber-50 to-orange-100 border-amber-200 dark:from-amber-500/15 dark:to-slate-800 dark:border-amber-500/30", chip: "bg-amber-100 text-amber-600 dark:bg-amber-500/20 dark:text-amber-300", num: "text-amber-700 dark:text-amber-300" },
  indigo: { card: "from-indigo-50 to-indigo-100 border-indigo-200 dark:from-indigo-500/15 dark:to-slate-800 dark:border-indigo-500/30", chip: "bg-indigo-100 text-indigo-600 dark:bg-indigo-500/20 dark:text-indigo-300", num: "text-indigo-700 dark:text-indigo-300" },
  purple: { card: "from-violet-50 to-purple-100 border-purple-200 dark:from-purple-500/15 dark:to-slate-800 dark:border-purple-500/30", chip: "bg-purple-100 text-purple-600 dark:bg-purple-500/20 dark:text-purple-300", num: "text-purple-700 dark:text-purple-300" },
  teal: { card: "from-teal-50 to-cyan-100 border-teal-200 dark:from-teal-500/15 dark:to-slate-800 dark:border-teal-500/30", chip: "bg-teal-100 text-teal-600 dark:bg-teal-500/20 dark:text-teal-300", num: "text-teal-700 dark:text-teal-300" },
};

function MiniStat({ label, value, sub, icon, tone, onClick, hint }: { label: string; value: string | number; sub?: string; icon: React.ReactNode; tone: string; onClick?: () => void; hint?: string }) {
  const t = STAT_TONE[tone] || STAT_TONE.blue;
  return <button type="button" onClick={onClick} title={hint} className={`dash-kpi text-left rounded-xl border bg-gradient-to-br p-2.5 sm:p-3 shadow-sm min-w-0 hover:shadow-md hover:-translate-y-0.5 active:scale-[0.98] transition-all ${t.card}`}>
    <div className="flex items-center gap-2"><span className={`w-8 h-8 flex-none rounded-lg flex items-center justify-center ${t.chip}`}>{icon}</span><span className="text-[13px] font-semibold text-slate-700 dark:text-slate-200 leading-tight">{label}</span></div>
    <p className={`text-xl sm:text-2xl font-bold mt-1 leading-tight ${t.num}`}>{value}</p>
    {sub && <p className="text-xs text-slate-600 dark:text-slate-300 truncate" title={sub}>{sub}</p>}
  </button>;
}

const panel = "bg-white dark:bg-slate-800 rounded-xl border border-slate-200 dark:border-slate-700 shadow-sm flex flex-col min-h-0 min-w-0 dash-panel";
const head = "flex items-center justify-between gap-2 px-3 py-2 border-b border-slate-200 dark:border-slate-700 flex-none";
const waLink = (phone: string, text: string) => {
  const p = (phone || "").replace(/\D/g, "");
  return `https://wa.me/${p.length === 10 ? "91" + p : p}?text=${encodeURIComponent(text)}`;
};

const emptyStats: DashboardStats = {
  totalStudents: 0, presentToday: 0, absentToday: 0, lateToday: 0, onLeave: 0,
  attendancePercentage: "0", weeklyTrend: [], classWise: [], absentStudents: [], heatmapData: [],
};

export default function AttendanceDashboard() {
  const navigate = useNavigate();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [academicYears, setAcademicYears] = useState<AcademicYear[]>([]);
  // Year lives in the URL (audit 4.3).
  const [urlFilters, setUrlFilter] = useUrlFilters({ yearId: "" });
  const selectedAcademicYear = urlFilters.yearId;
  const setSelectedAcademicYear = (v: string) => setUrlFilter("yearId", v);
  const [stats, setStats] = useState<DashboardStats>(emptyStats);

  useEffect(() => { void loadAcademicYears(); }, []);
  useEffect(() => {
    if (selectedAcademicYear) void fetchDashboard(false);
  }, [selectedAcademicYear]);

  async function loadAcademicYears() {
    try {
      const res = await axios.get(`${API}/academic`, { headers: getHeaders(), timeout: 15000 });
      const years: AcademicYear[] = Array.isArray(res.data?.data) ? res.data.data : [];
      setAcademicYears(years);
      const fromUrl = years.find(y => y.id === new URLSearchParams(window.location.search).get("yearId"));
      const current = fromUrl || years.find(y => y.isCurrent) || years[0];
      if (current) setSelectedAcademicYear(current.id);
      else { setError("No academic year is available for this tenant."); setLoading(false); }
    } catch (err) {
      console.error("Attendance academic year error:", err);
      setError("Unable to load academic year. Please try again.");
      setLoading(false);
    }
  }

  async function fetchDashboard(forceRefresh: boolean) {
    setLoading(true);
    setError("");
    try {
      const res = await axios.get(`${API}/attendance/dashboard`, {
        params: { academicYearId: selectedAcademicYear, ...(forceRefresh ? { refresh: "true" } : {}) },
        headers: getHeaders(),
        timeout: 20000,
      });
      const data = res.data || {};
      setStats({
        totalStudents: Number(data.totalStudents) || 0,
        presentToday: Number(data.presentToday) || 0,
        absentToday: Number(data.absentToday) || 0,
        lateToday: Number(data.lateToday) || 0,
        onLeave: Number(data.onLeave) || 0,
        attendancePercentage: String(data.attendancePercentage ?? "0"),
        todayPercentage: data.todayPercentage ?? null,
        markedToday: Number(data.markedToday) || 0,
        weeklyTrend: Array.isArray(data.weeklyTrend) ? data.weeklyTrend : (Array.isArray(data.monthlyTrend) ? data.monthlyTrend : []),
        classWise: Array.isArray(data.classWise) ? data.classWise : [],
        absentStudents: Array.isArray(data.absentStudents) ? data.absentStudents : [],
        heatmapData: Array.isArray(data.heatmapData) ? data.heatmapData : [],
      });
    } catch (err) {
      console.error("Attendance dashboard error:", err);
      setStats(emptyStats);
      setError("Attendance data could not be loaded. No sample/demo data is shown.");
    } finally {
      setLoading(false);
    }
  }

  if (loading) return <div className="flex items-center justify-center min-h-[70vh]"><div className="flex flex-col items-center gap-4"><div className="relative"><div className="w-16 h-16 rounded-full border-4 border-slate-200 dark:border-slate-700" /><div className="absolute inset-0 w-16 h-16 rounded-full border-4 border-transparent border-t-indigo-500 animate-spin" /></div><p className="text-slate-700 dark:text-slate-300 font-medium text-sm">Loading Dashboard...</p></div></div>;

  const percentage = Number.parseFloat(stats.attendancePercentage) || 0;
  const hasTrend = stats.weeklyTrend.length > 0;
  const hasClasses = stats.classWise.length > 0;
  const hasHeatmap = stats.heatmapData.length > 0;
  const hasAbsent = stats.absentStudents.length > 0;

  const yr = selectedAcademicYear;
  const todayStr = new Date(Date.now() + 5.5 * 3600000).toISOString().slice(0, 10);
  const report = (id: string, extra: Record<string, string> = {}) =>
    navigate(`/attendance-report?${new URLSearchParams({ tab: id, date: todayStr, ...extra }).toString()}`);
  const markClass = (classId?: string) =>
    navigate(`/attendance?${new URLSearchParams({ yearId: yr, date: todayStr, ...(classId ? { classId } : {}) }).toString()}`);
  const notMarkedClasses = stats.classWise.filter(c => (c.total || 0) > 0 && !(c.marked ?? (c.present + c.absent))).length;
  const today = new Date().toLocaleDateString("en-IN", { weekday: "long", day: "numeric", month: "long", year: "numeric" });
  const actions = [
    { label: "Mark Attendance", icon: ClipboardCheck, route: "/attendance", cls: "bg-indigo-600 hover:bg-indigo-700 text-white border-indigo-600" },
    { label: "Reports", icon: BarChart3, route: "/attendance-report", cls: "bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 border-slate-300 dark:border-slate-600 hover:bg-slate-50 dark:hover:bg-slate-700" },
    { label: "Notify Parents", icon: Bell, route: "/communication/sms", cls: "bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 border-slate-300 dark:border-slate-600 hover:bg-slate-50 dark:hover:bg-slate-700" },
  ];

  return <>
    <DashRoot className="flex flex-col gap-3 p-1 sm:p-2 max-w-[1600px] mx-auto text-slate-900 dark:text-slate-100 pb-24 sm:pb-2 lg:h-[calc(100dvh-7.5rem)] lg:overflow-hidden">
      {/* Header: title + actions + session */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-2 flex-none">
        <div className="min-w-0">
          <h1 className="text-xl font-bold text-slate-800 dark:text-white flex items-center gap-2"><ClipboardCheck className="w-6 h-6 text-indigo-500" /> Attendance Dashboard</h1>
          <p className="text-sm text-slate-600 dark:text-slate-300">{today}</p>
        </div>
        <div className="grid grid-cols-3 sm:flex sm:flex-wrap items-center gap-2">
          {actions.map(a => <button key={a.label} onClick={() => a.route === "/attendance" ? markClass() : navigate(a.route)} className={`h-11 sm:h-10 px-2 sm:px-3 inline-flex items-center justify-center gap-1.5 rounded-lg border text-[13px] sm:text-sm font-semibold ${a.cls}`}><a.icon size={16} className="flex-none" /><span className="truncate">{a.label}</span></button>)}
          <div className="col-span-3 flex gap-2 sm:contents">
          <select value={selectedAcademicYear} onChange={e => setSelectedAcademicYear(e.target.value)} className="flex-1 sm:flex-none h-11 sm:h-10 px-2 text-sm font-semibold border border-slate-300 dark:border-slate-600 rounded-lg bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-100" aria-label="Session">
            {academicYears.map(y => <option key={y.id} value={y.id}>{y.name}{y.isCurrent ? " (Current)" : ""}</option>)}
          </select>
          <button onClick={() => void fetchDashboard(true)} className="h-11 sm:h-10 w-11 sm:w-10 flex-none inline-flex items-center justify-center rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800" title="Refresh"><RefreshCw size={16} className="text-slate-600 dark:text-slate-300" /></button>
          </div>
        </div>
      </div>

      {error && <div className="flex-none rounded-lg border border-amber-200 bg-amber-50 dark:bg-amber-950/30 dark:border-amber-900 px-3 py-2 text-sm text-amber-700 dark:text-amber-300">{error}</div>}

      {/* KPIs */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-7 gap-2 flex-none">
        <MiniStat label="Total Students" onClick={() => navigate("/students")} hint="Open the full students list" value={stats.totalStudents.toLocaleString("en-IN")} sub="Active, this session" icon={<Users size={16} />} tone="blue" />
        <MiniStat label="Marked Today" onClick={() => markClass()} hint="Mark attendance for the remaining classes" value={stats.markedToday ?? 0} sub={`of ${stats.totalStudents} students`} icon={<ClipboardCheck size={16} />} tone="indigo" />
        <MiniStat label="Present" onClick={() => report("daily-attendance")} hint="Today's daily attendance report (select a class)" value={stats.presentToday} sub="Present today" icon={<UserCheck size={16} />} tone="green" />
        <MiniStat label="Absent" onClick={() => report("absent-students")} hint="Report of today's absent students" value={stats.absentToday} sub="Absent today" icon={<UserX size={16} />} tone="red" />
        <MiniStat label="Late" onClick={() => report("late-students")} hint="Students who arrived late today" value={stats.lateToday} sub={`Leave: ${stats.onLeave}`} icon={<Clock size={16} />} tone="amber" />
        <MiniStat label="Today %" onClick={() => report("school-summary")} hint="Summary for the whole school" value={stats.todayPercentage == null ? "Not marked" : `${stats.todayPercentage}%`} sub="Out of marked students" icon={<TrendingUp size={16} />} tone="purple" />
        <MiniStat label="Session %" onClick={() => report("annual-summary")} hint="Summary for the whole year (select a class)" value={`${percentage.toFixed(1)}%`} sub="For the whole session" icon={<TrendingUp size={16} />} tone="teal" />
      </div>

      {/* Panels fill remaining height */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-3 lg:flex-1 lg:min-h-0">
        {/* Col 1: trend + heatmap */}
        <div className="flex flex-col gap-3 min-h-0">
          <div className={`${panel} lg:flex-1`}>
            <div className={head}><span className="text-[15px] font-bold">Weekly Trend</span><button onClick={() => report("datewise-attendance")} className="text-xs font-semibold text-indigo-600 dark:text-indigo-400 flex items-center gap-0.5">Date-wise <ArrowRight size={12} /></button></div>
            <div className="h-[200px] lg:h-auto lg:flex-1 lg:min-h-[140px] p-2">
              {hasTrend ? <ResponsiveContainer width="100%" height="100%"><AreaChart data={stats.weeklyTrend}><CartesianGrid strokeDasharray="3 3" vertical={false} /><XAxis dataKey="day" tick={{ fontSize: 12 }} /><YAxis domain={[0, 100]} tick={{ fontSize: 12 }} width={32} /><Tooltip formatter={(v: number) => [`${v}%`, "Attendance"]} /><Area type="monotone" dataKey="percentage" stroke="#10b981" fill="#10b981" fillOpacity={0.15} /></AreaChart></ResponsiveContainer> : <div className="h-full flex items-center justify-center text-sm text-slate-500">No attendance records yet.</div>}
            </div>
          </div>
          <div className={`${panel} lg:max-h-[45%]`}>
            <div className={head}><span className="text-[15px] font-bold">Heatmap</span><span className="text-xs text-slate-600 dark:text-slate-300 flex items-center gap-1"><span className="w-3 h-3 rounded bg-slate-200 dark:bg-slate-700 inline-block" /> = not marked</span></div>
            <div className="overflow-auto p-2">
              {hasHeatmap ? <table className="w-full"><thead><tr><th className="w-14" />{["M","T","W","T","F","S"].map((d,i)=><th key={i} className="text-xs text-slate-500 text-center">{d}</th>)}</tr></thead><tbody>{stats.heatmapData.map((row,ri)=><tr key={`${row.className}-${ri}`} onClick={() => report("daily-attendance", row.classId ? { classId: row.classId } : {})} className="cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-700/50" title={`${row.className}'s daily report`}><td className="text-xs font-semibold text-slate-700 dark:text-slate-200 py-0.5 pr-1 truncate max-w-[56px]">{row.className}</td>{row.days.map((cell,ci)=><td key={ci} className="py-0.5 px-0.5"><div className={`w-6 h-5 rounded mx-auto ${heatmapClass(cell.percentage, cell.marked ?? true)}`} title={(cell.marked ?? true) ? `${cell.percentage}%` : "Not marked"} /></td>)}</tr>)}</tbody></table> : <div className="py-6 text-center text-sm text-slate-500">No weekly data.</div>}
            </div>
          </div>
        </div>

        {/* Col 2: class-wise */}
        <div className={panel}>
          <div className={head}><span className="text-[15px] font-bold">Class-wise Today</span>{notMarkedClasses > 0 && <span className="text-xs font-semibold px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 dark:bg-amber-500/20 dark:text-amber-300">{notMarkedClasses} not marked</span>}</div>
          <div className="overflow-auto max-h-[60vh] lg:max-h-none lg:flex-1 lg:min-h-0 px-2 py-2 space-y-1">
            {hasClasses ? stats.classWise.map((cls, i) => {
              const marked = (cls.marked ?? (cls.present + cls.absent)) > 0;
              return <button type="button" key={`${cls.className}-${i}`} onClick={() => marked ? report("daily-attendance", cls.classId ? { classId: cls.classId } : {}) : markClass(cls.classId)} title={marked ? `${cls.className}'s report for today` : `Mark attendance for ${cls.className}`} className="w-full flex items-center gap-2 rounded-md px-1 py-1 hover:bg-slate-50 dark:hover:bg-slate-700/50">
                <span className="text-sm font-semibold text-slate-700 dark:text-slate-200 w-14 shrink-0 truncate text-left">{cls.className}</span>
                <div className="flex-1 h-3 bg-slate-100 dark:bg-slate-700 rounded-full overflow-hidden">{marked && <div className={`h-full rounded-full ${cls.percentage < 75 ? "bg-amber-400" : "bg-emerald-500"}`} style={{ width: `${Math.max(0, Math.min(100, cls.percentage))}%` }} />}</div>
                <span className={`text-sm w-24 text-right ${marked ? "font-bold text-slate-800 dark:text-slate-100" : "text-slate-500 dark:text-slate-400"}`}>{marked ? `${cls.percentage}% · ${cls.present}/${cls.total}` : "Mark →"}</span>
              </button>;
            }) : <div className="py-10 text-center text-sm text-slate-500">No class data.</div>}
          </div>
          {notMarkedClasses > 0 && <div className="p-2 border-t border-slate-200 dark:border-slate-700 flex-none"><button onClick={() => markClass()} className="w-full py-2.5 rounded-lg text-sm font-bold bg-indigo-600 hover:bg-indigo-700 text-white">Mark attendance now</button></div>}
        </div>

        {/* Col 3: absent today */}
        <div className={panel}>
          <div className={head}><span className="text-[15px] font-bold flex items-center gap-2"><AlertCircle size={16} className="text-red-500" /> Absent Today <span className="text-xs px-2 py-0.5 rounded-full bg-red-100 text-red-700 dark:bg-red-500/20 dark:text-red-300 font-semibold">{stats.absentToday}</span></span><button onClick={() => report("absent-students")} className="text-xs font-semibold text-indigo-600 dark:text-indigo-400 flex items-center gap-0.5">Full Report <ArrowRight size={12} /></button></div>
          <div className="overflow-auto max-h-[60vh] lg:max-h-none lg:flex-1 lg:min-h-0 divide-y divide-slate-100 dark:divide-slate-700">
            {hasAbsent ? stats.absentStudents.map(st => <div key={st.id} className="flex items-center gap-2 px-3 py-2">
              <span className="w-8 h-8 flex-none rounded-full bg-red-100 text-red-700 dark:bg-red-500/20 dark:text-red-300 text-sm font-bold flex items-center justify-center">{st.name.charAt(0)}</span>
              <button type="button" onClick={() => navigate(`/students/${st.id}/profile`)} className="min-w-0 flex-1 text-left" title="Open student profile"><p className="text-sm font-semibold truncate hover:underline">{st.name}</p><p className="text-xs text-slate-600 dark:text-slate-300">{st.className} {st.section} · {st.daysAbsent} days absent (this week)</p></button>
              {st.contact
                ? <a href={waLink(st.contact, `Dear Parent, ${st.name} (${st.className} ${st.section}) is absent today. - School Office`)} target="_blank" rel="noreferrer" className="p-2 rounded-md border border-green-300 dark:border-green-500/40 text-green-600 dark:text-green-400" title="WhatsApp parent"><Phone size={16} /></a>
                : <span className="text-xs text-slate-400" title="No phone number available">No phone</span>}
            </div>) : <div className="py-10 text-center text-sm text-slate-500">No student has been marked absent today.</div>}
          </div>
        </div>
      </div>
    </DashRoot>
  </>;
}
