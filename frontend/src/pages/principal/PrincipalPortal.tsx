//////////////////////////////////////////////////////
// PRINCIPAL PORTAL
// The menu is built from the permissions the school ADMIN gives this
// principal on Settings -> Roles & Permissions (GET /api/permissions/my).
// Data comes from /api/principal/*, which checks the same permissions
// on the server, so hiding a menu here is never the only protection.
//////////////////////////////////////////////////////
import React, { useEffect, useMemo, useRef, useState } from "react";
import axios from "axios";
import toast from "react-hot-toast";
import FeeCardView from "../../components/fees/FeeCardView";
import {
  FiHome, FiUsers, FiUserCheck, FiCheckSquare, FiInbox,
  FiLogOut, FiMenu, FiBarChart2, FiDownload, FiClock, FiPrinter, FiTruck, FiBookOpen, FiLayers, FiCalendar, FiEdit2, FiCheck, FiX, FiLock, FiSearch, FiRefreshCw, FiAward, FiSun, FiMoon, FiUser, FiBook,
} from "react-icons/fi";
import { ResponsiveContainer, AreaChart, Area, BarChart, Bar, XAxis, YAxis, Tooltip, CartesianGrid } from "recharts";
import { getFullUrl } from "../../utils/url";
import { performLogout } from "../../utils/logout";
import { printDocument } from "../../utils/print";
import { useAcademicYear } from "../../context/AcademicYearContext";
import { useThemeContext } from "../../context/ThemeContext";
import { useInstitutionTerminology } from "../../hooks/useInstitutionTerminology";

// Rupee icon: same size/colour behaviour as react-icons (currentColor, 1em)
const RupeeIcon = ({ className = "", size = "1em", strokeWidth = 2 }: { className?: string; size?: string | number; strokeWidth?: number }) => (
  <svg viewBox="0 0 24 24" width={size} height={size} fill="none" stroke="currentColor" strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
    <path d="M6 4h12" /><path d="M6 9h12" /><path d="M6 4h3a4.5 4.5 0 0 1 0 9H6l9 7" />
  </svg>
);

const roleLabel = (r?: string) => (r === "ADMIN" ? "Admin (preview)" : r === "PRINCIPAL" || !r ? "Principal" : r.charAt(0) + r.slice(1).toLowerCase());
// Readability guard: fixed surface + text colours (light & dark) that beat every portal theme.
const PP_CSS = String.raw`
__P__{--pp-t:#111827;--pp-m:#4b5563;--pp-s:#ffffff;--pp-b:#d1d5db;--pp-h:#f3f4f6;--pp-bg:#f3f4f6;color:var(--pp-t);color-scheme:light}
__D__{--pp-t:#f1f5f9;--pp-m:#cbd5e1;--pp-s:#1e293b;--pp-b:#475569;--pp-h:#334155;--pp-bg:#0b1220;color-scheme:dark}
__P__.pp-page{background:var(--pp-bg) !important}
__P__ .bg-white,__P__ .pp-surface{background:var(--pp-s) !important;color:var(--pp-t) !important}
__P__ .bg-gray-50,__P__ .bg-gray-100,__P__ .hover\:bg-gray-50:hover,__P__ .active\:bg-gray-100:active,__P__ .hover\:bg-gray-100:hover{background:var(--pp-h) !important}
__P__ .border-gray-100:not(.tp-stat),__P__ .border-gray-200:not(.tp-stat),__P__ .divide-gray-100>*+*{border-color:var(--pp-b) !important}
__P__ .text-gray-900,__P__ .text-gray-800,__P__ .text-gray-700,__P__ .text-slate-900,__P__ .text-slate-800,__P__ .text-slate-700{color:var(--pp-t) !important}
__P__ .text-gray-600,__P__ .text-gray-500,__P__ .text-gray-400,__P__ .text-gray-300,__P__ .text-slate-600,__P__ .text-slate-500,__P__ .text-slate-400{color:var(--pp-m) !important}
__P__ input,__P__ select,__P__ textarea{background:var(--pp-s) !important;color:var(--pp-t) !important;border-color:var(--pp-b) !important}
__P__ input::placeholder,__P__ textarea::placeholder{color:var(--pp-m) !important;opacity:1}
__P__ option{background:var(--pp-s);color:var(--pp-t)}
__P__ .text-indigo-600,__P__ .text-indigo-700{color:#4338ca !important}
__P__ .text-green-600,__P__ .text-green-700{color:#15803d !important}
__P__ .text-red-500,__P__ .text-red-600{color:#dc2626 !important}
__P__ .text-amber-600,__P__ .text-amber-700{color:#b45309 !important}
__P__ .text-sky-700{color:#0369a1 !important}
__P__ .bg-indigo-50{background:#eef2ff !important}
__P__ .bg-green-50{background:#f0fdf4 !important}
__P__ .bg-red-50{background:#fef2f2 !important}
__P__ .bg-amber-50{background:#fffbeb !important}
__P__ .bg-sky-50{background:#f0f9ff !important}
__D__ .text-indigo-600,__D__ .text-indigo-700{color:#a5b4fc !important}
__D__ .text-green-600,__D__ .text-green-700{color:#4ade80 !important}
__D__ .text-red-500,__D__ .text-red-600{color:#f87171 !important}
__D__ .text-amber-600,__D__ .text-amber-700{color:#fbbf24 !important}
__D__ .text-sky-700{color:#7dd3fc !important}
__D__ .bg-indigo-50{background:rgba(99,102,241,.25) !important}
__D__ .bg-green-50{background:rgba(34,197,94,.2) !important}
__D__ .bg-red-50{background:rgba(239,68,68,.22) !important}
__D__ .bg-amber-50{background:rgba(245,158,11,.2) !important}
__D__ .bg-sky-50{background:rgba(14,165,233,.2) !important}
.recharts-text,.recharts-cartesian-axis-tick-value{fill:var(--pp-m) !important}
.recharts-cartesian-grid line{stroke:var(--pp-b) !important}
.recharts-default-tooltip{background:var(--pp-s) !important;border:1px solid var(--pp-b) !important;color:var(--pp-t) !important}
`.replace(/__P__/g, ".pp-vars.pp-vars.pp-vars.pp-vars.pp-vars").replace(/__D__/g, "html.dark .pp-vars.pp-vars.pp-vars.pp-vars.pp-vars");

type Perms = Record<string, any>;
type TabId = "dashboard" | "students" | "teachers" | "attendance" | "results" | "fees" | "leaves" | "timetable" | "salary" | "reports" | "transport" | "library" | "hostel" | "exams";

const TABS: { id: TabId; label: string; icon: React.ElementType; perm?: string }[] = [
  { id: "dashboard", label: "Dashboard", icon: FiHome },
  { id: "students", label: "Students", icon: FiUsers, perm: "canViewStudents" },
  { id: "teachers", label: "Teachers", icon: FiUserCheck },
  { id: "attendance", label: "Attendance", icon: FiCheckSquare, perm: "canViewAttendance" },
  { id: "results", label: "Results", icon: FiAward, perm: "canViewResults" },
  { id: "fees", label: "Fees", icon: RupeeIcon, perm: "canViewFees" },
  { id: "leaves", label: "Leave Requests", icon: FiInbox, perm: "canViewLeave" },
  { id: "timetable", label: "Timetable", icon: FiClock, perm: "canViewTimetable" },
  { id: "salary", label: "Salary", icon: RupeeIcon, perm: "canViewSalary" },
  { id: "exams", label: "Exams", icon: FiCalendar, perm: "canViewResults" },
  { id: "transport", label: "Transport", icon: FiTruck },
  { id: "library", label: "Library", icon: FiBookOpen },
  { id: "hostel", label: "Hostel", icon: FiLayers },
  { id: "reports", label: "Reports", icon: FiBarChart2, perm: "canViewReports" },
];

// Tab gradient (3D icon colour; hue follows the selected portal theme via .tp-icon)
const TAB_GRAD: Record<TabId, string> = {
  dashboard: "from-indigo-500 to-violet-600",
  students: "from-blue-500 to-indigo-600",
  teachers: "from-emerald-500 to-teal-600",
  attendance: "from-cyan-500 to-sky-600",
  results: "from-amber-500 to-orange-600",
  fees: "from-green-500 to-emerald-700",
  leaves: "from-rose-500 to-pink-600",
  timetable: "from-sky-500 to-blue-600",
  salary: "from-lime-500 to-green-600",
  reports: "from-fuchsia-500 to-purple-600",
  exams: "from-orange-500 to-red-600",
  transport: "from-yellow-500 to-amber-600",
  library: "from-teal-500 to-cyan-600",
  hostel: "from-violet-500 to-indigo-600",
};

// Same 15 portal themes as the Teacher portal (CSS lives in index.css under .teacher-portal-root)
const THEMES = [
  { id: "aurora", name: "Aurora", sw: "linear-gradient(135deg,#6366f1,#8b5cf6)" },
  { id: "sunset", name: "Sunset", sw: "linear-gradient(135deg,#f97316,#ec4899)" },
  { id: "ocean", name: "Ocean", sw: "linear-gradient(135deg,#0ea5e9,#14b8a6)" },
  { id: "forest", name: "Forest", sw: "linear-gradient(135deg,#22c55e,#15803d)" },
  { id: "royal", name: "Royal", sw: "linear-gradient(135deg,#7c3aed,#be185d)" },
  { id: "candy", name: "Candy", sw: "linear-gradient(135deg,#ec4899,#22d3ee)" },
  { id: "mono", name: "Mono", sw: "linear-gradient(135deg,#475569,#0f172a)" },
  { id: "sand", name: "Sand", sw: "linear-gradient(135deg,#d97706,#92400e)" },
  { id: "blossom", name: "Blossom", sw: "linear-gradient(135deg,#e11d48,#9333ea)" },
  { id: "lava", name: "Lava", sw: "linear-gradient(135deg,#dc2626,#f59e0b)" },
  { id: "neon", name: "Neon", sw: "linear-gradient(135deg,#06b6d4,#a855f7)" },
  { id: "glass", name: "Glass", sw: "linear-gradient(135deg,#bfdbfe,#3b82f6)" },
  { id: "retro", name: "Retro", sw: "linear-gradient(135deg,#f43f5e,#facc15)" },
  { id: "galaxy", name: "Galaxy", sw: "linear-gradient(135deg,#1e1b4b,#db2777)" },
  { id: "mint", name: "Mint", sw: "linear-gradient(135deg,#10b981,#38bdf8)" },
];
const tabFromHash = (): TabId => {
  const h = window.location.hash.replace("#", "");
  return (TABS.some((t) => t.id === h) ? h : "dashboard") as TabId;
};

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
      // raw = whole response body (the existing Fees module does not wrap in {data})
      rawGet: (url: string, params?: any) => axios.get(getFullUrl(url), cfg(params)).then((r) => r.data),
      rawPost: (url: string, body: any) => axios.post(getFullUrl(url), body, cfg()).then((r) => r.data),
    };
  }, [selectedAcademicYearId]);
}

const Card = ({ children, className = "" }: { children: React.ReactNode; className?: string }) => (
  <div className={`pp-surface bg-white rounded-2xl border border-gray-200 shadow-[0_6px_16px_rgba(15,23,42,.08)] ${className}`}>{children}</div>
);
// 3D stat tile: raised card with depth edge, takes the shape of the chosen theme (.tp-stat)
const Tile = ({ children, className = "", onClick, active }: { children: React.ReactNode; className?: string; onClick?: () => void; active?: boolean }) => (
  <div
    {...(onClick ? { role: "button", tabIndex: 0, onClick, onKeyDown: (e: React.KeyboardEvent) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); onClick(); } } } : {})}
    className={`pp-surface tp-stat rounded-2xl border bg-white transition duration-200 hover:-translate-y-1 ${onClick ? "cursor-pointer select-none active:scale-95 focus:outline-none focus:ring-2 focus:ring-indigo-400" : ""} ${active ? "border-indigo-500 ring-2 ring-indigo-300" : "border-gray-200"} ${className}`}
    style={{ boxShadow: "0 12px 22px rgba(15,23,42,.14), 0 4px 0 color-mix(in srgb, var(--tp-a) 40%, transparent), inset 0 1px 0 rgba(255,255,255,.9)" }}
  >{children}</div>
);
const Loading = () => <div className="py-16 text-center text-gray-400 text-sm">Loading...</div>;
const Empty = ({ text }: { text: string }) => <div className="py-12 text-center text-gray-400 text-sm">{text}</div>;
const errMsg = (e: any) => e?.response?.data?.message || e?.response?.data?.error || e?.message || "Failed to load";


// ───────────────────────── shared UI
function downloadCsv(name: string, headers: string[], rows: (string | number)[][]) {
  const cell = (v: any) => { let s = String(v ?? ""); if (/^[=+\-@\t\r]/.test(s)) s = "'" + s; return `"${s.replace(/"/g, '""')}"`; };
  const csv = "\uFEFF" + [headers, ...rows].map((r) => r.map(cell).join(",")).join("\r\n");
  const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8;" }));
  const a = document.createElement("a"); a.href = url; a.download = `${name}-${new Date().toISOString().slice(0, 10)}.csv`; document.body.appendChild(a); a.click(); a.remove(); URL.revokeObjectURL(url);
}
const ExportBtn = ({ onClick, disabled }: { onClick: () => void; disabled?: boolean }) => (
  <button type="button" onClick={onClick} disabled={disabled} className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-sm border border-indigo-200 text-indigo-700 bg-indigo-50 hover:bg-indigo-100 disabled:opacity-40"><FiDownload />Export CSV</button>
);
// Search box with a visible label + hint so the user knows exactly what can be searched
function SearchBox({ label, hint, value, onChange, onSubmit, onClear }: { label: string; hint: string; value: string; onChange: (v: string) => void; onSubmit?: () => void; onClear?: () => void }) {
  return (
    <form onSubmit={(e) => { e.preventDefault(); onSubmit?.(); }} className="w-full">
      <label className="block text-xs font-semibold text-gray-600 mb-1">{label}</label>
      <div className="flex gap-2">
        <div className="relative flex-1 min-w-0">
          <FiSearch className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
          <input value={value} onChange={(e) => onChange(e.target.value)} placeholder={hint} enterKeyHint="search" className="border rounded-lg pl-9 pr-9 py-2.5 text-base sm:text-sm w-full bg-white" />
          {value && onClear && <button type="button" onClick={onClear} aria-label="Clear search" className="absolute right-2 top-1/2 -translate-y-1/2 p-1 text-gray-400"><FiX /></button>}
        </div>
        {onSubmit && <button type="submit" className="px-4 py-2.5 bg-indigo-600 text-white rounded-lg text-sm font-medium">Search</button>}
      </div>
      <p className="text-[11px] text-gray-400 mt-1">{hint}</p>
    </form>
  );
}
const selCls = "border rounded-lg px-3 py-2.5 text-base sm:text-sm w-full sm:w-auto bg-white";
const Sheet = ({ title, onClose, children }: { title: string; onClose: () => void; children: React.ReactNode }) => (
  <div className="pp-vars fixed inset-0 z-[70] flex items-end sm:items-center justify-center bg-black/50" onClick={onClose}>
    <div className="bg-white w-full sm:max-w-md rounded-t-2xl sm:rounded-2xl p-4 max-h-[90vh] overflow-y-auto" style={{ paddingBottom: "max(1rem, env(safe-area-inset-bottom))" }} onClick={(e) => e.stopPropagation()}>
      <div className="flex items-center justify-between mb-3"><h3 className="font-semibold text-gray-800">{title}</h3><button onClick={onClose} aria-label="Close" className="p-1 text-gray-500"><FiX size={20} /></button></div>
      {children}
    </div>
  </div>
);

// ───────────────────────── Dashboard charts
function TrendCharts({ perms }: { perms: Perms }) {
  const api = useApi();
  const [att, setAtt] = useState<any[] | null>(null); const [fee, setFee] = useState<any[] | null>(null);
  useEffect(() => {
    if (perms.canViewAttendance) api.get("/api/principal/attendance-trend", { days: 7 }).then(setAtt).catch(() => setAtt([]));
    if (perms.canViewFees) api.get("/api/principal/fees-trend", { days: 7 }).then(setFee).catch(() => setFee([]));
  }, [api, perms.canViewAttendance, perms.canViewFees]);
  if (!perms.canViewAttendance && !perms.canViewFees) return null;
  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
      {perms.canViewAttendance && (
        <Tile className="p-4"><h3 className="font-semibold text-gray-800 mb-2 text-sm">Attendance % (last 7 days)</h3>
          {!att ? <Loading /> : (
            <div style={{ width: "100%", height: 200 }}><ResponsiveContainer>
              <AreaChart data={att} margin={{ left: -20, right: 8, top: 5 }}>
                <defs><linearGradient id="gAtt" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="var(--tp-a)" stopOpacity={0.6} /><stop offset="100%" stopColor="var(--tp-a)" stopOpacity={0.05} /></linearGradient></defs>
                <CartesianGrid strokeDasharray="3 3" stroke="#e5e7eb" /><XAxis dataKey="label" tick={{ fontSize: 11 }} /><YAxis domain={[0, 100]} tick={{ fontSize: 11 }} />
                <Tooltip formatter={(v: any) => [`${v}%`, "Present"]} />
                <Area type="monotone" dataKey="percent" stroke="var(--tp-a)" strokeWidth={2.5} fill="url(#gAtt)" />
              </AreaChart></ResponsiveContainer></div>)}
        </Tile>)}
      {perms.canViewFees && (
        <Tile className="p-4"><h3 className="font-semibold text-gray-800 mb-2 text-sm">Fee collection (last 7 days)</h3>
          {!fee ? <Loading /> : (
            <div style={{ width: "100%", height: 200 }}><ResponsiveContainer>
              <BarChart data={fee} margin={{ left: -10, right: 8, top: 5 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e5e7eb" /><XAxis dataKey="label" tick={{ fontSize: 11 }} /><YAxis tick={{ fontSize: 11 }} tickFormatter={(v) => (v >= 1000 ? `${Math.round(v / 1000)}k` : v)} />
                <Tooltip formatter={(v: any) => [money(Number(v)), "Collected"]} />
                <Bar dataKey="amount" fill="var(--tp-b)" radius={[6, 6, 0, 0]} />
              </BarChart></ResponsiveContainer></div>)}
        </Tile>)}
    </div>
  );
}

// ───────────────────────── Reports
function ReportsTab({ perms }: { perms: Perms }) {
  const api = useApi();
  const [fees, setFees] = useState<any>(null); const [low, setLow] = useState<any>(null);
  const [threshold, setThreshold] = useState(75); const [days, setDays] = useState(30);
  useEffect(() => { if (perms.canViewFees) api.get("/api/principal/reports/defaulters").then(setFees).catch((e) => { toast.error(errMsg(e)); setFees({ rows: [], total: 0, count: 0 }); }); }, [api, perms.canViewFees]);
  useEffect(() => { if (perms.canViewAttendance) { setLow(null); api.get("/api/principal/reports/low-attendance", { threshold, days }).then(setLow).catch((e) => { toast.error(errMsg(e)); setLow({ rows: [], count: 0 }); }); } }, [api, perms.canViewAttendance, threshold, days]);
  if (!perms.canViewFees && !perms.canViewAttendance) return <Card className="p-8 text-center text-gray-500 text-sm">Reports need "View fees" and/or "View attendance" permission too. Ask the school admin to enable it.</Card>;
  return (
    <div className="space-y-6">
      {perms.canViewFees && (
        <Card>
          <div className="p-3 sm:p-4 flex flex-wrap items-center justify-between gap-2 border-b border-gray-100">
            <div><h3 className="font-semibold text-gray-800">Fee defaulters</h3>{fees && <p className="text-xs text-gray-500">{fees.count} students · {money(fees.total)} overdue</p>}</div>
            <ExportBtn disabled={!fees?.rows?.length} onClick={() => downloadCsv("fee-defaulters", ["Name", "Admission No", "Class", "Father", "Phone", "Overdue amount", "Installments", "Oldest due date"], fees.rows.map((r: any) => [r.name, r.admissionNo, r.class, r.father, r.phone, r.due, r.installments, fmtDate(r.oldest)]))} />
          </div>
          {!fees ? <Loading /> : !fees.rows.length ? <Empty text="No overdue fees" /> : (
            <div className="divide-y divide-gray-100">{fees.rows.slice(0, 100).map((r: any, i: number) => (
              <div key={i} className="p-3 flex justify-between gap-3">
                <div className="min-w-0"><p className="font-medium text-gray-800 truncate">{r.name}</p><p className="text-xs text-gray-500">Adm {r.admissionNo || "-"} · {r.class} · {r.installments} inst. · since {fmtDate(r.oldest)}</p>
                  {r.phone && <a href={`tel:${r.phone}`} className="text-xs text-indigo-600">📞 {r.phone}</a>}</div>
                <p className="font-bold text-red-600 whitespace-nowrap">{money(r.due)}</p>
              </div>))}
              {fees.rows.length > 100 && <p className="p-3 text-xs text-gray-400">Showing top 100. Export CSV for the full list.</p>}</div>)}
        </Card>)}
      {perms.canViewAttendance && (
        <Card>
          <div className="p-3 sm:p-4 flex flex-wrap items-center justify-between gap-2 border-b border-gray-100">
            <div><h3 className="font-semibold text-gray-800">Low attendance</h3>{low && <p className="text-xs text-gray-500">{low.count} students below {threshold}% in last {days} days</p>}</div>
            <div className="flex flex-wrap items-center gap-2">
              <select value={threshold} onChange={(e) => setThreshold(Number(e.target.value))} className="border rounded-lg px-2 py-2 text-sm bg-white">{[60, 70, 75, 80, 90].map((n) => <option key={n} value={n}>Below {n}%</option>)}</select>
              <select value={days} onChange={(e) => setDays(Number(e.target.value))} className="border rounded-lg px-2 py-2 text-sm bg-white">{[7, 15, 30, 60, 90].map((n) => <option key={n} value={n}>Last {n} days</option>)}</select>
              <ExportBtn disabled={!low?.rows?.length} onClick={() => downloadCsv("low-attendance", ["Name", "Admission No", "Class", "Phone", "Present", "Total days", "Attendance %"], low.rows.map((r: any) => [r.name, r.admissionNo, r.class, r.phone, r.present, r.total, r.percent]))} />
            </div>
          </div>
          {!low ? <Loading /> : !low.rows.length ? <Empty text="No students below threshold" /> : (
            <div className="divide-y divide-gray-100">{low.rows.slice(0, 100).map((r: any, i: number) => (
              <div key={i} className="p-3 flex justify-between gap-3">
                <div className="min-w-0"><p className="font-medium text-gray-800 truncate">{r.name}</p><p className="text-xs text-gray-500">Adm {r.admissionNo || "-"} · {r.class} · {r.present}/{r.total} days</p>
                  {r.phone && <a href={`tel:${r.phone}`} className="text-xs text-indigo-600">📞 {r.phone}</a>}</div>
                <p className="font-bold text-red-600 whitespace-nowrap">{r.percent}%</p>
              </div>))}
              {low.rows.length > 100 && <p className="p-3 text-xs text-gray-400">Showing lowest 100. Export CSV for the full list.</p>}</div>)}
        </Card>)}
    </div>
  );
}

// ───────────────────────── Timetable
const DAY_ORDER = ["MON", "TUE", "WED", "THU", "FRI", "SAT"];
const DAY_NAME: Record<string, string> = { MON: "Monday", TUE: "Tuesday", WED: "Wednesday", THU: "Thursday", FRI: "Friday", SAT: "Saturday", SUN: "Sunday" };
function TimetableTab() {
  const api = useApi();
  const [meta, setMeta] = useState<any>({ classes: [], sections: [] });
  const [classId, setClassId] = useState(""); const [sectionId, setSectionId] = useState("");
  const [rows, setRows] = useState<any[] | null>(null);
  const todayKey = DAY_ORDER[(new Date().getDay() + 6) % 7] || "MON";
  const [day, setDay] = useState(todayKey);
  useEffect(() => { api.get("/api/principal/classes").then(setMeta).catch((e) => toast.error(errMsg(e))); }, [api]);
  const secs = meta.sections.filter((s: any) => s.classId === classId);
  useEffect(() => {
    if (!sectionId) { setRows(null); return; }
    setRows(null); api.get("/api/principal/timetable", { sectionId }).then(setRows).catch((e) => { toast.error(errMsg(e)); setRows([]); });
  }, [api, sectionId]);
  const dk = (r: any) => String(r.day).slice(0, 3).toUpperCase();
  const periods = [...new Set((rows || []).map((r) => r.period))].sort((a: any, b: any) => a - b);
  const cell = (d: string, p: number) => (rows || []).filter((r) => dk(r) === d && r.period === p);
  return (
    <div className="space-y-4">
      <Card className="p-3 sm:p-4 grid grid-cols-1 sm:flex sm:flex-wrap gap-2">
        <select value={classId} onChange={(e) => { setClassId(e.target.value); setSectionId(""); }} className={selCls}><option value="">Select class</option>{meta.classes.map((c: any) => <option key={c.id} value={c.id}>{c.name}</option>)}</select>
        <select value={sectionId} onChange={(e) => setSectionId(e.target.value)} disabled={!classId} className={selCls}><option value="">{classId ? "Select section" : "Select a class first"}</option>{secs.map((s: any) => <option key={s.id} value={s.id}>{s.name}</option>)}</select>
      </Card>
      {!sectionId ? <Card><Empty text="Select class and section to see the timetable" /></Card> : !rows ? <Card><Loading /></Card> : !rows.length ? <Card><Empty text="No timetable set for this section" /></Card> : (<>
        <div className="md:hidden">
          <div className="flex gap-2 overflow-x-auto pb-2">{DAY_ORDER.map((d) => <button key={d} onClick={() => setDay(d)} className={`shrink-0 px-4 py-2 rounded-full text-sm border ${day === d ? "bg-indigo-600 text-white border-indigo-600" : "bg-white border-gray-200 text-gray-600"}`}>{d}{d === todayKey ? " •" : ""}</button>)}</div>
          <Card className="divide-y divide-gray-100 mt-2">{periods.map((p: any) => { const c = cell(day, p); return (
            <div key={p} className="p-3 flex items-center gap-3"><span className="w-9 h-9 rounded-full bg-indigo-50 text-indigo-700 font-bold flex items-center justify-center shrink-0">{p}</span>
              <div className="min-w-0">{c.length ? c.map((x) => <div key={x.id}><p className="font-medium text-gray-800">{x.subject}</p><p className="text-xs text-gray-500">{x.teacher}</p></div>) : <p className="text-sm text-gray-400">Free period</p>}</div></div>); })}</Card>
          <p className="text-xs text-gray-400 mt-2">{DAY_NAME[day]}</p>
        </div>
        <Card className="hidden md:block overflow-x-auto"><table className="w-full text-sm">
          <thead className="bg-gray-50 text-gray-500 text-xs uppercase"><tr><th className="px-3 py-2 text-left">Period</th>{DAY_ORDER.map((d) => <th key={d} className="px-3 py-2 text-left">{DAY_NAME[d]}</th>)}</tr></thead>
          <tbody>{periods.map((p: any) => (<tr key={p} className="border-t border-gray-100"><td className="px-3 py-2 font-semibold text-indigo-600">{p}</td>
            {DAY_ORDER.map((d) => { const c = cell(d, p); return <td key={d} className="px-3 py-2 align-top">{c.length ? c.map((x) => <div key={x.id}><p className="font-medium text-gray-800">{x.subject}</p><p className="text-xs text-gray-500">{x.teacher}</p></div>) : <span className="text-gray-300">-</span>}</td>; })}</tr>))}</tbody>
        </table></Card>
      </>)}
    </div>
  );
}

// ───────────────────────── Salary
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
function SalaryTab() {
  const api = useApi();
  const now = new Date();
  const [month, setMonth] = useState(now.getMonth() + 1); const [year, setYear] = useState(now.getFullYear());
  const [d, setD] = useState<any>(null); const [q, setQ] = useState("");
  useEffect(() => { setD(null); api.get("/api/principal/salary", { month, year }).then(setD).catch((e) => { toast.error(errMsg(e)); setD({ rows: [], summary: { count: 0, total: 0, paid: 0, paidCount: 0 } }); }); }, [api, month, year]);
  const list = (d?.rows || []).filter((r: any) => !q || r.name.toLowerCase().includes(q.toLowerCase()));
  const badge = (s: string) => s === "PAID" ? "bg-green-50 text-green-700" : "bg-amber-50 text-amber-700";
  return (
    <div className="space-y-4">
      <Card className="p-3 sm:p-4 grid grid-cols-2 sm:flex sm:flex-wrap gap-2 items-end">
        <select value={month} onChange={(e) => setMonth(Number(e.target.value))} className={selCls}>{MONTHS.map((m, i) => <option key={m} value={i + 1}>{m}</option>)}</select>
        <select value={year} onChange={(e) => setYear(Number(e.target.value))} className={selCls}>{[0, 1, 2].map((k) => now.getFullYear() - k).map((y) => <option key={y} value={y}>{y}</option>)}</select>
        <div className="col-span-2 sm:flex-1 sm:min-w-[240px]"><SearchBox label="Search employee" hint="Type teacher or staff name" value={q} onChange={setQ} onClear={() => setQ("")} /></div>
        <ExportBtn disabled={!list.length} onClick={() => downloadCsv(`salary-${MONTHS[month - 1]}-${year}`, ["Name", "Type", "Basic", "Allowances", "Deductions", "Net", "Status"], list.map((r: any) => [r.name, r.type, r.basic, r.allowances, r.deductions, r.net, r.status]))} />
      </Card>
      {!d ? <Loading /> : (<>
        <div className="grid grid-cols-3 gap-3">
          {[["Employees", d.summary.count], ["Total payable", money(d.summary.total)], ["Paid", `${money(d.summary.paid)} (${d.summary.paidCount})`]].map(([k, v]) => <Tile key={k as string} className="p-3"><p className="text-[11px] text-gray-500">{k}</p><p className="text-sm sm:text-lg font-bold text-gray-800 break-words">{v}</p></Tile>)}
        </div>
        <Card>{!list.length ? <Empty text="No salary records for this month" /> : <div className="divide-y divide-gray-100">{list.map((r: any) => (
          <div key={r.type + r.id} className="p-3 flex justify-between gap-3"><div className="min-w-0"><p className="font-medium text-gray-800 truncate">{r.name}</p><p className="text-xs text-gray-500">{r.type} · Basic {money(r.basic)} · +{money(r.allowances)} · −{money(r.deductions)}</p></div>
            <div className="text-right shrink-0"><p className="font-bold text-gray-800">{money(r.net)}</p><span className={`text-[11px] px-2 py-0.5 rounded ${badge(r.status)}`}>{r.status}</span></div></div>))}</div>}</Card>
      </>)}
    </div>
  );
}


// ───────────────────────── Info pages (Transport / Library / Hostel / Exams)
// Summary cards are clickable: tap a card to see that list. Every row is tappable.
function InfoTab({ url, title, hint, examSchedule }: { url: string; title: string; hint: string; examSchedule?: boolean }) {
  const api = useApi();
  const [d, setD] = useState<any>(null); const [sel, setSel] = useState(""); const [q, setQ] = useState(""); const [row, setRow] = useState<any>(null); const [sch, setSch] = useState<any[] | null>(null);
  useEffect(() => { setD(null); api.get(url).then((x) => { setD(x); setSel(x?.summary?.[0]?.key || ""); }).catch((e) => { toast.error(errMsg(e)); setD({ summary: [], lists: {} }); }); }, [api, url]);
  const ql = q.trim().toLowerCase();
  const list: any[] = ((d?.lists?.[sel]) || []).filter((r: any) => !ql || `${r.t} ${r.s} ${r.phone || ""} ${r.r || ""}`.toLowerCase().includes(ql));
  const open = (r: any) => {
    setRow(r); setSch(null);
    if (examSchedule) api.get("/api/principal/exam-schedule", { examId: r.id }).then(setSch).catch((e) => { toast.error(errMsg(e)); setSch([]); });
  };
  if (!d) return <Loading />;
  const cur = d.summary.find((s: any) => s.key === sel);
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {d.summary.map((s: any) => (
          <Tile key={s.key} active={sel === s.key} onClick={() => { setSel(s.key); setQ(""); }} className="p-3 sm:p-4">
            <p className="text-xl sm:text-2xl font-bold text-gray-800">{s.value}</p><p className="text-xs text-gray-500 leading-tight">{s.label}</p>
          </Tile>))}
      </div>
      {d.extra && <p className="text-xs text-gray-500">Book copies: {d.extra.available} available of {d.extra.copies}</p>}
      <Card>
        <div className="p-3 sm:p-4 border-b border-gray-100 space-y-2">
          <div className="flex items-center justify-between gap-2"><h3 className="font-semibold text-gray-800">{cur?.label || title}</h3><span className="text-xs text-gray-500">{list.length} shown</span></div>
          <SearchBox label={`Search in ${cur?.label || title}`} hint={hint} value={q} onChange={setQ} onClear={() => setQ("")} />
        </div>
        {!list.length ? <Empty text={q ? `No results for "${q}"` : "Nothing to show here"} /> : (
          <div className="divide-y divide-gray-100">{list.slice(0, 200).map((r: any) => (
            <button key={r.id} type="button" onClick={() => open(r)} className="w-full text-left p-3 flex justify-between gap-3 hover:bg-gray-50 active:bg-gray-100">
              <div className="min-w-0"><p className="font-medium text-gray-800 truncate">{r.t}</p><p className="text-xs text-gray-500">{r.s}</p>
                {r.warn?.length > 0 && <p className="text-xs text-red-600 font-medium">⚠ {r.warn.join(" · ")}</p>}</div>
              {r.r && <span className="text-xs font-semibold text-indigo-700 whitespace-nowrap">{r.r}</span>}
            </button>))}
            {list.length > 200 && <p className="p-3 text-xs text-gray-400">Showing first 200. Use search to narrow down.</p>}</div>)}
      </Card>
      {row && (
        <Sheet title={row.t} onClose={() => setRow(null)}>
          <p className="text-sm text-gray-600">{row.s}</p>
          {row.r && <p className="mt-1 text-sm font-semibold text-indigo-700">{row.r}</p>}
          {row.warn?.length > 0 && <p className="mt-1 text-sm text-red-600">⚠ {row.warn.join(" · ")}</p>}
          {row.phone && <a href={`tel:${row.phone}`} className="mt-3 block w-full text-center py-3 rounded-lg bg-indigo-600 text-white font-medium">📞 Call {row.phone}</a>}
          {examSchedule && (<div className="mt-3"><h4 className="text-sm font-semibold text-gray-800 mb-1">Exam schedule</h4>
            {!sch ? <Loading /> : !sch.length ? <p className="text-sm text-gray-400">No timetable added for this exam</p> : <div className="divide-y divide-gray-100 border rounded-lg">{sch.map((x) => <div key={x.id} className="p-2.5 flex justify-between gap-2 text-sm"><span className="font-medium text-gray-800">{x.subject}</span><span className="text-gray-500 text-right">{x.date}<br />{x.time}</span></div>)}</div>}</div>)}
        </Sheet>
      )}
    </div>
  );
}

// ───────────────────────── Dashboard
  const term = useInstitutionTerminology();
  // Keyed by the SAME label text the stat card displays below, so the
  // classTeacher terminology swap (School/College/University/Coaching)
  // never breaks the click-to-navigate lookup.
  const STAT_GO: Record<string, TabId> = { "Students": "students", "Teachers": "teachers", "Classes / Sections": "students", [`Sections with ${term.classTeacher}`]: "teachers", "Today Present / Absent": "attendance", "Pending Leave": "leaves" };
function DashboardTab({ perms, name, role, tabs, onGo }: { perms: Perms; name: string; role: string; tabs: typeof TABS; onGo: (id: TabId) => void }) {
  const api = useApi();
  const [d, setD] = useState<any>(null);
  useEffect(() => { api.get("/api/principal/overview").then(setD).catch((e) => toast.error(errMsg(e))); }, [api]);
  const stats = d ? [
    { label: "Students", value: d.students, color: "bg-blue-500" },
    { label: "Teachers", value: d.teachers, color: "bg-green-500" },
    { label: "Classes / Sections", value: `${d.classes} / ${d.sections}`, color: "bg-purple-500" },
    { label: `Sections with ${term.classTeacher}`, value: `${d.sectionsWithClassTeacher} / ${d.sections}`, color: "bg-indigo-500" },
    ...(perms.canViewAttendance ? [{ label: "Today Present / Absent", value: `${d.attendanceToday.present} / ${d.attendanceToday.absent}`, color: "bg-teal-500" }] : []),
    ...(perms.canViewLeave ? [{ label: "Pending Leave", value: d.pendingLeaves, color: "bg-amber-500" }] : []),
  ] : [];
  return (
    <div className="space-y-6">
      <div className="relative overflow-hidden rounded-2xl p-4 sm:p-6 text-white"
        style={{ background: "linear-gradient(rgba(0,0,0,.30),rgba(0,0,0,.30)), linear-gradient(135deg, var(--tp-a), var(--tp-b))", boxShadow: "0 14px 28px rgba(15,23,42,.28), 0 4px 0 color-mix(in srgb, var(--tp-b) 55%, #000)", textShadow: "0 1px 2px rgba(0,0,0,.45)" }}>
        <span aria-hidden="true" className="absolute -right-8 -top-10 w-40 h-40 rounded-full bg-white/15" />
        <span aria-hidden="true" className="absolute right-10 -bottom-12 w-28 h-28 rounded-full bg-white/10" />
        <div className="relative flex items-center gap-3">
          <span className="w-12 h-12 sm:w-14 sm:h-14 rounded-full bg-white/25 ring-2 ring-white/60 flex items-center justify-center text-xl sm:text-2xl font-bold shrink-0">{(name || "P").trim().charAt(0).toUpperCase()}</span>
          <div className="min-w-0">
            <p className="text-xs sm:text-sm opacity-90">{new Date().getHours() < 12 ? "Good morning" : new Date().getHours() < 17 ? "Good afternoon" : "Good evening"}</p>
            <h2 className="text-lg sm:text-2xl font-bold truncate">{name || "Principal"} 👋</h2>
            <span className="inline-block mt-1 px-2.5 py-0.5 rounded-full bg-white/25 text-xs font-semibold tracking-wide">{role}</span>
          </div>
        </div>
        <p className="relative mt-3 text-sm sm:text-base opacity-95">Your complete school overview in one place.</p>
      </div>
      <div>
        <h3 className="font-semibold text-gray-800 mb-3">Quick access</h3>
        <div className="grid grid-cols-3 sm:grid-cols-4 lg:grid-cols-6 gap-4">
          {tabs.filter((t) => t.id !== "dashboard").map((t) => { const Icon = t.icon; return (
            <button key={t.id} type="button" onClick={() => onGo(t.id)} className="group flex flex-col items-center justify-start gap-2">
              <span className={`tp-icon w-16 h-16 sm:w-[72px] sm:h-[72px] rounded-2xl bg-gradient-to-br ${TAB_GRAD[t.id]} flex items-center justify-center ring-1 ring-white/30 transition-transform duration-200 group-hover:-translate-y-1 group-hover:scale-105 group-active:scale-95`}>
                <Icon className="text-white text-3xl" />
              </span>
              <span className="text-xs font-semibold text-gray-800 text-center leading-tight">{t.label}</span>
            </button>); })}
        </div>
      </div>
      {!d ? <Loading /> : (
        <div className="grid grid-cols-2 lg:grid-cols-3 gap-3 sm:gap-4">
          {stats.map((s) => (
            <Tile key={s.label} onClick={STAT_GO[s.label] && tabs.some((t) => t.id === STAT_GO[s.label]) ? () => onGo(STAT_GO[s.label]) : undefined} className="p-3 sm:p-5 flex items-center gap-3 sm:gap-4">
              <div className={`w-3 h-12 rounded-full ${s.color}`} />
              <div className="min-w-0"><p className="text-lg sm:text-2xl font-bold text-gray-800">{s.value}</p><p className="text-xs sm:text-sm text-gray-500 leading-tight">{s.label}</p></div>
            </Tile>
          ))}
        </div>
      )}
      <TrendCharts perms={perms} />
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
function StudentsTab({ canEdit }: { canEdit: boolean }) {
  const api = useApi();
  const [meta, setMeta] = useState<any>({ classes: [], sections: [] });
  const [classId, setClassId] = useState(""); const [sectionId, setSectionId] = useState("");
  const [search, setSearch] = useState(""); const [applied, setApplied] = useState(""); const [page, setPage] = useState(1);
  const [data, setData] = useState<any>(null); const [tick, setTick] = useState(0);
  const [edit, setEdit] = useState<any>(null); const [saving, setSaving] = useState(false);
  const [feeCardRow, setFeeCardRow] = useState<any>(null);
  useEffect(() => { api.get("/api/principal/classes").then(setMeta).catch(() => null); }, [api]);
  useEffect(() => {
    setData(null);
    api.get("/api/principal/students", { classId, sectionId, search: applied, page, limit: 50 }).then(setData).catch((e) => { toast.error(errMsg(e)); setData({ rows: [], meta: { total: 0, totalPages: 1, page: 1, limit: 50 } }); });
  }, [api, classId, sectionId, applied, page, tick]);
  const cname = (id: string) => (meta.classes.find((c: any) => c.id === id) || {}).name || "";
  const secs = meta.sections.filter((s: any) => !!classId && s.classId === classId).sort((a: any, b: any) => cname(a.classId).localeCompare(cname(b.classId), undefined, { numeric: true }) || String(a.name).localeCompare(String(b.name), undefined, { numeric: true }));
  const nm = (r: any) => `${r.student?.firstName || ""} ${r.student?.lastName || ""}`.trim();
  const save = async () => {
    setSaving(true);
    try { await api.put(`/api/principal/students/${edit.id}`, { phone: edit.phone, fatherName: edit.fatherName, fatherPhone: edit.fatherPhone }); toast.success("Student updated"); setEdit(null); setTick((t) => t + 1); }
    catch (e) { toast.error(errMsg(e)); } finally { setSaving(false); }
  };
  const open = (r: any) => setEdit({ id: r.id, name: nm(r), phone: r.student?.phone || "", fatherName: r.student?.fatherName || "", fatherPhone: r.student?.fatherPhone || "" });
  return (
    <Card>
      <div className="p-3 sm:p-4 space-y-3 border-b border-gray-100">
        <div className="grid grid-cols-2 sm:flex sm:flex-wrap gap-2">
          <select value={classId} onChange={(e) => { setClassId(e.target.value); setSectionId(""); setPage(1); }} className={selCls}><option value="">All classes</option>{meta.classes.map((c: any) => <option key={c.id} value={c.id}>{c.name}</option>)}</select>
          <select value={sectionId} disabled={!classId} onChange={(e) => { setSectionId(e.target.value); setPage(1); }} className={`${selCls} disabled:opacity-60`}><option value="">{classId ? "All sections" : "Select class first"}</option>{classId && secs.map((s: any) => <option key={s.id} value={s.id}>{s.name}</option>)}</select>
        </div>
        <SearchBox label="Search students" hint="Type student name, admission number or father's name" value={search} onChange={setSearch}
          onSubmit={() => { setPage(1); setApplied(search.trim()); }} onClear={() => { setSearch(""); setApplied(""); setPage(1); }} />
      </div>
      {!data ? <Loading /> : !data.rows.length ? <Empty text={applied ? `No students match "${applied}"` : "No students found"} /> : (
        <div>
          <div className="md:hidden divide-y divide-gray-100">{data.rows.map((r: any) => { const ph = r.student?.fatherPhone || r.student?.phone; return (
            <div key={r.id} className="p-3">
              <div className="flex justify-between gap-2"><p className="font-medium text-gray-800">{nm(r)}</p>
                <span className="text-xs px-2 py-0.5 rounded bg-indigo-50 text-indigo-700 whitespace-nowrap h-fit">{r.class?.name} - {r.section?.name}</span></div>
              <p className="text-xs text-gray-500 mt-1">Adm: {r.student?.admissionNo || "-"} · Roll: {r.rollNumber || "-"}</p>
              <p className="text-xs text-gray-500">Father: {r.student?.fatherName || "-"}</p>
              <div className="flex items-center gap-4 mt-1">
                {ph && <a href={`tel:${ph}`} className="text-sm text-indigo-600 py-1">📞 {ph}</a>}
                <button onClick={() => setFeeCardRow(r)} className="text-sm text-emerald-600 inline-flex items-center gap-1 py-1">💰 Fee Card</button>
                {canEdit && <button onClick={() => open(r)} className="text-sm text-gray-600 inline-flex items-center gap-1 py-1"><FiEdit2 /> Edit</button>}
              </div>
            </div>); })}</div>
          <div className="hidden md:block overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-gray-50 text-gray-500 text-xs uppercase"><tr>
              <th className="px-3 py-2 text-left">#</th><th className="px-3 py-2 text-left">Adm No</th><th className="px-3 py-2 text-left">Name</th>
              <th className="px-3 py-2 text-left">Class</th><th className="px-3 py-2 text-left">Roll</th><th className="px-3 py-2 text-left">Father</th><th className="px-3 py-2 text-left">Phone</th>{canEdit && <th className="px-3 py-2" />}
              <th className="px-3 py-2" />
            </tr></thead>
            <tbody>{data.rows.map((r: any, i: number) => (
              <tr key={r.id} className="border-t border-gray-100">
                <td className="px-3 py-2 text-gray-400">{(data.meta.page - 1) * data.meta.limit + i + 1}</td>
                <td className="px-3 py-2">{r.student?.admissionNo}</td><td className="px-3 py-2 font-medium">{nm(r)}</td>
                <td className="px-3 py-2">{r.class?.name} - {r.section?.name}</td><td className="px-3 py-2">{r.rollNumber || "-"}</td>
                <td className="px-3 py-2">{r.student?.fatherName || "-"}</td><td className="px-3 py-2">{r.student?.fatherPhone || r.student?.phone || "-"}</td>
                <td className="px-3 py-2"><button onClick={() => setFeeCardRow(r)} className="text-emerald-600 inline-flex items-center gap-1">💰 Fee Card</button></td>
                {canEdit && <td className="px-3 py-2"><button onClick={() => open(r)} className="text-indigo-600 inline-flex items-center gap-1"><FiEdit2 /> Edit</button></td>}
              </tr>))}</tbody>
          </table></div>
          <div className="p-3 flex flex-wrap gap-2 items-center justify-between text-sm text-gray-500 border-t border-gray-100">
            <span>Total: {data.meta.total}</span>
            <div className="flex gap-2 items-center">
              <button disabled={page <= 1} onClick={() => setPage(page - 1)} className="px-4 py-2 border rounded disabled:opacity-40">Prev</button>
              <span>{page} / {data.meta.totalPages || 1}</span>
              <button disabled={page >= (data.meta.totalPages || 1)} onClick={() => setPage(page + 1)} className="px-4 py-2 border rounded disabled:opacity-40">Next</button>
            </div>
          </div>
        </div>
      )}
      {edit && (
        <Sheet title={`Edit: ${edit.name}`} onClose={() => setEdit(null)}>
          <div className="space-y-3">
            {([["fatherName", "Father name", "text"], ["fatherPhone", "Father phone", "tel"], ["phone", "Student phone (optional)", "tel"]] as const).map(([k, l, t]) => (
              <label key={k} className="block"><span className="text-xs font-semibold text-gray-600">{l}</span>
                <input type={t} inputMode={t === "tel" ? "tel" : undefined} value={edit[k]} onChange={(e) => setEdit({ ...edit, [k]: e.target.value })} className="mt-1 border rounded-lg px-3 py-2.5 text-base w-full" /></label>))}
            <button disabled={saving} onClick={save} className="w-full py-3 rounded-lg bg-indigo-600 text-white font-medium disabled:opacity-50">{saving ? "Saving..." : "Save changes"}</button>
          </div>
        </Sheet>
      )}
      {feeCardRow && (
        <Sheet title={`Fee Card: ${nm(feeCardRow)}`} onClose={() => setFeeCardRow(null)}>
          <FeeCardView
            enrollmentId={feeCardRow.id}
          />
        </Sheet>
      )}
    </Card>
  );
}

// ───────────────────────── Teachers
function TeachersTab() {
  const api = useApi();
  const term = useInstitutionTerminology();
  const [rows, setRows] = useState<any[] | null>(null); const [q, setQ] = useState("");
  useEffect(() => { api.get("/api/principal/teachers").then(setRows).catch((e) => { toast.error(errMsg(e)); setRows([]); }); }, [api]);
  const ql = q.trim().toLowerCase();
  const list = (rows || []).filter((t) => !ql || `${t.name} ${t.email} ${t.employeeId} ${t.phone} ${t.classTeacherOf}`.toLowerCase().includes(ql));
  return (
    <Card>
      <div className="p-3 sm:p-4 border-b border-gray-100"><SearchBox label="Search teachers" hint="Type teacher name, login ID, employee ID, phone or class" value={q} onChange={setQ} onClear={() => setQ("")} /></div>
      {!rows ? <Loading /> : !list.length ? <Empty text={q ? `No teachers match "${q}"` : "No teachers found"} /> : (<>
        <p className="px-4 pt-3 text-xs text-gray-500">{list.length} teacher{list.length === 1 ? "" : "s"}</p>
        <div className="md:hidden divide-y divide-gray-100">{list.map((t) => (
          <div key={t.id} className="p-3">
            <div className="flex justify-between gap-2"><p className="font-medium text-gray-800">{t.name}</p>
              {t.classTeacherOf && <span className="text-xs px-2 py-0.5 rounded bg-indigo-50 text-indigo-700 whitespace-nowrap h-fit">CT: {t.classTeacherOf}</span>}</div>
            <p className="text-xs text-gray-500 break-all">{t.email}</p>
            <p className="text-xs text-gray-500">Classes: {t.classes.join(", ") || "-"}</p>
            {t.phone && <a href={`tel:${t.phone}`} className="inline-block mt-1 text-sm text-indigo-600 py-1">📞 {t.phone}</a>}
          </div>))}</div>
        <div className="hidden md:block overflow-x-auto"><table className="w-full text-sm">
          <thead className="bg-gray-50 text-gray-500 text-xs uppercase"><tr>
            <th className="px-3 py-2 text-left">#</th><th className="px-3 py-2 text-left">Name</th><th className="px-3 py-2 text-left">Login ID</th>
            <th className="px-3 py-2 text-left">Phone</th><th className="px-3 py-2 text-left">Classes</th><th className="px-3 py-2 text-left">{term.classTeacher} of</th>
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
const ST_OPTS: [string, string, string][] = [["PRESENT", "P", "bg-green-600"], ["ABSENT", "A", "bg-red-600"], ["LATE", "L", "bg-amber-500"], ["LEAVE", "Lv", "bg-sky-600"]];
function MarkPanel({ sectionId, date, onBack }: { sectionId: string; date: string; onBack: () => void }) {
  const api = useApi();
  const [d, setD] = useState<any>(null); const [st, setSt] = useState<Record<string, string>>({}); const [saving, setSaving] = useState(false); const [q, setQ] = useState("");
  useEffect(() => {
    api.get(`/api/principal/attendance/section/${sectionId}`, { date }).then((x) => { setD(x); const m: Record<string, string> = {}; (x.students || []).forEach((s: any) => (m[s.studentId] = s.status || "PRESENT")); setSt(m); })
      .catch((e) => { toast.error(errMsg(e)); onBack(); });
  }, [api, sectionId, date]); // eslint-disable-line
  if (!d) return <Loading />;
  const list = d.students.filter((s: any) => !q || `${s.name} ${s.admissionNo} ${s.rollNumber}`.toLowerCase().includes(q.toLowerCase()));
  const cnt = (k: string) => Object.values(st).filter((v) => v === k).length;
  const setAll = (v: string) => { const m: Record<string, string> = {}; d.students.forEach((s: any) => (m[s.studentId] = v)); setSt(m); };
  const save = async () => {
    setSaving(true);
    try { const r = await api.put("/api/principal/attendance/mark", { sectionId, date, records: d.students.map((s: any) => ({ studentId: s.studentId, status: st[s.studentId] || "PRESENT" })) }); toast.success(`Attendance saved (${r?.saved ?? d.students.length})`); onBack(); }
    catch (e) { toast.error(errMsg(e)); } finally { setSaving(false); }
  };
  return (
    <Card>
      <div className="p-3 sm:p-4 border-b border-gray-100 space-y-3">
        <div className="flex items-center gap-2"><button onClick={onBack} className="px-3 py-2 border rounded-lg text-sm">← Back</button>
          <div className="min-w-0"><p className="font-semibold text-gray-800 truncate">{d.label}</p><p className="text-xs text-gray-500">{fmtDate(date)}{d.alreadyMarked ? " · already marked, saving will update" : ""}</p></div></div>
        <div className="flex flex-wrap gap-2 text-xs"><span className="px-2 py-1 rounded bg-green-50 text-green-700">Present {cnt("PRESENT")}</span><span className="px-2 py-1 rounded bg-red-50 text-red-600">Absent {cnt("ABSENT")}</span><span className="px-2 py-1 rounded bg-amber-50 text-amber-700">Late {cnt("LATE")}</span><span className="px-2 py-1 rounded bg-sky-50 text-sky-700">Leave {cnt("LEAVE")}</span>
          <button onClick={() => setAll("PRESENT")} className="ml-auto px-3 py-1 rounded border border-green-300 text-green-700">All present</button></div>
        <SearchBox label="Find student" hint="Type name, roll number or admission number" value={q} onChange={setQ} onClear={() => setQ("")} />
      </div>
      {!list.length ? <Empty text="No students" /> : <div className="divide-y divide-gray-100">{list.map((s: any) => (
        <div key={s.studentId} className="p-3 flex items-center justify-between gap-2">
          <div className="min-w-0"><p className="font-medium text-gray-800 truncate">{s.name}</p><p className="text-xs text-gray-500">Roll {s.rollNumber || "-"} · Adm {s.admissionNo || "-"}</p></div>
          <div className="flex gap-1 shrink-0">{ST_OPTS.map(([k, l, c]) => (
            <button key={k} type="button" onClick={() => setSt({ ...st, [s.studentId]: k })} aria-label={k} aria-pressed={st[s.studentId] === k}
              className={`w-10 h-10 rounded-lg text-sm font-bold border ${st[s.studentId] === k ? `${c} text-white border-transparent` : "bg-white text-gray-500 border-gray-200"}`}>{l}</button>))}</div>
        </div>))}</div>}
      <div className="sticky bottom-16 md:bottom-0 p-3 bg-white border-t border-gray-200 rounded-b-2xl">
        <button disabled={saving} onClick={save} className="w-full py-3 rounded-lg bg-indigo-600 text-white font-semibold disabled:opacity-50 inline-flex items-center justify-center gap-2"><FiCheck />{saving ? "Saving..." : `Save attendance (${d.students.length})`}</button>
      </div>
    </Card>
  );
}

function AttendanceTab({ canMark }: { canMark: boolean }) {
  const api = useApi();
  const [date, setDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [rows, setRows] = useState<any[] | null>(null); const [mark, setMark] = useState<string>(""); const [tick, setTick] = useState(0);
  useEffect(() => { setRows(null); api.get("/api/principal/attendance", { date }).then(setRows).catch((e) => { toast.error(errMsg(e)); setRows([]); }); }, [api, date, tick]);
  if (mark) return <MarkPanel sectionId={mark} date={date} onBack={() => { setMark(""); setTick((t) => t + 1); }} />;
  const tot = (rows || []).reduce((a, r) => ({ s: a.s + r.strength, p: a.p + r.present, ab: a.ab + r.absent, m: a.m + (r.marked ? 1 : 0) }), { s: 0, p: 0, ab: 0, m: 0 });
  const btn = (r: any) => canMark ? <button onClick={() => setMark(r.sectionId)} className="px-3 py-2 rounded-lg bg-indigo-600 text-white text-xs font-medium whitespace-nowrap">{r.marked ? "Edit" : "Mark"}</button> : null;
  return (
    <Card>
      <div className="p-4 flex flex-wrap items-center gap-3 border-b border-gray-100">
        <label className="text-xs font-semibold text-gray-600 w-full sm:w-auto">Date<input type="date" value={date} max={new Date().toISOString().slice(0, 10)} onChange={(e) => e.target.value && setDate(e.target.value)} className="block mt-1 border rounded-lg px-3 py-2.5 text-base sm:text-sm w-full bg-white" /></label>
        {rows && <span className="text-xs sm:text-sm text-gray-600">Strength {tot.s} · Present {tot.p} · Absent {tot.ab} · Marked: {tot.m}/{rows.length} sections</span>}
      </div>
      {!rows ? <Loading /> : !rows.length ? <Empty text="No sections found" /> : (<>
        <div className="md:hidden p-3 grid grid-cols-1 gap-2">{rows.map((r) => (
          <div key={r.sectionId} className="rounded-lg border border-gray-200 p-3">
            <div className="flex justify-between items-center gap-2"><p className="font-medium text-gray-800">{r.label}</p>
              <div className="flex items-center gap-2">{r.marked ? <span className="text-xs text-green-700">Marked</span> : <span className="text-xs text-amber-600">Not marked</span>}{btn(r)}</div></div>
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
            <th className="px-3 py-2 text-right">Absent</th><th className="px-3 py-2 text-right">Leave</th><th className="px-3 py-2 text-left">Status</th>{canMark && <th className="px-3 py-2" />}
          </tr></thead>
          <tbody>{rows.map((r) => (
            <tr key={r.sectionId} className="border-t border-gray-100">
              <td className="px-3 py-2 font-medium">{r.label}</td><td className="px-3 py-2 text-right">{r.strength}</td>
              <td className="px-3 py-2 text-right text-green-700">{r.present}</td><td className="px-3 py-2 text-right text-red-600">{r.absent}</td>
              <td className="px-3 py-2 text-right">{r.leave}</td>
              <td className="px-3 py-2">{r.marked ? <span className="text-xs text-green-700">Marked</span> : <span className="text-xs text-amber-600">Not marked</span>}</td>
              {canMark && <td className="px-3 py-2 text-right">{btn(r)}</td>}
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
          <option value="">{classId ? "All sections" : "Select class first"}</option>{secs.map((x: any) => <option key={x.id} value={x.id}>{x.name}</option>)}
        </select>
        <select value={examId} onChange={(e) => setExamId(e.target.value)} disabled={!classId} className="col-span-2 border rounded-lg px-3 py-2 text-sm w-full sm:w-auto bg-white">
          <option value="">{classId ? (exams.length ? "Select exam" : "No exams for this class") : "Select a class first"}</option>
          {exams.map((x: any) => <option key={x.id} value={x.id}>{x.name}{x.isPublished ? "" : " (unpublished)"}</option>)}
        </select>
      </Card>
      {!examId ? <Card><Empty text="Select a class and exam" /></Card> : loading || !d ? <Card><Loading /></Card> : (<>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          {[["Appeared", `${d.summary.appeared} / ${d.summary.strength}`], ["Pass", `${d.summary.passed} (${d.summary.passPercent}%)`], ["Fail", d.summary.failed], ["Class Average", `${d.summary.average}%`]].map(([k, v]) => (
            <Tile key={k as string} className="p-3 sm:p-4"><p className="text-xs text-gray-500">{k}</p><p className="text-lg sm:text-xl font-bold text-gray-800">{v}</p></Tile>))}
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
          <div className="p-3 flex gap-2 border-b border-gray-100 items-center">
            {(["students", "subjects"] as const).map((v) => (
              <button key={v} onClick={() => setView(v)} className={`px-3 py-1.5 rounded-lg text-sm border ${view === v ? "bg-indigo-600 text-white border-indigo-600" : "border-gray-200 text-gray-600"}`}>{v === "students" ? "Student-wise" : "Subject-wise"}</button>))}
            <span className="ml-auto"><ExportBtn onClick={() => view === "students"
              ? downloadCsv(`results-${d.exam.name}`, ["Rank", "Name", "Adm No", "Section", "Roll", "Marks", "Max", "Percentage", "Result", "Failed in"], d.students.map((x: any) => [x.rank ?? "", x.name, x.admissionNo ?? "", x.section, x.rollNumber ?? "", x.appeared ? x.total : "", x.appeared ? x.max : "", x.appeared ? x.percentage : "", x.result, (x.failedIn || []).join("; ")]))
              : downloadCsv(`subjects-${d.exam.name}`, ["Subject", "Average %", "Passed", "Appeared", "Pass %", "Highest", "Max", "Topper"], d.subjectWise.map((x: any) => [x.subject, x.average, x.passCount, x.appeared, x.passPercent, x.highest, x.maxMarks, x.topper]))} /></span>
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
function FeesTab({ canCollect }: { canCollect: boolean }) {
  const api = useApi();
  const [d, setD] = useState<any>(null); const [tick, setTick] = useState(0);
  useEffect(() => { api.get("/api/principal/fees").then(setD).catch((e) => toast.error(errMsg(e))); }, [api, tick]);
  if (!d) return <Loading />;
  const items = [
    { label: "Today's collection", value: money(d.today.amount), sub: `${d.today.receipts} payments received` },
    { label: "This month", value: money(d.month.amount), sub: `${d.month.receipts} payments received` },
    { label: "Pending fees (total)", value: money(d.pending.amount), sub: `${d.pending.count} students have pending fees` },
  ];
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        {items.map((x) => <Tile key={x.label} className="p-5"><p className="text-sm text-gray-500">{x.label}</p><p className="text-2xl font-bold text-gray-800 mt-1">{x.value}</p><p className="text-xs text-gray-400">{x.sub}</p></Tile>)}
      </div>
      {canCollect ? <CollectFee onDone={() => setTick((t) => t + 1)} /> : <p className="text-xs text-gray-500">You do not have permission to collect fees.</p>}
      <RecentReceipts key={tick} />
    </div>
  );
}


// ───────────────────────── Receipt print (same receipt design as the admin Fee Collection page)
async function printReceipt(api: ReturnType<typeof useApi>, receiptNo: string) {
  if (!receiptNo) return;
  // open the window first (inside the tap) so mobile browsers do not block the popup
  const win = window.open("", "_blank");
  win?.document.write("<p style='font-family:sans-serif;padding:24px'>Loading receipt...</p>");
  try {
    try { const st = await api.get("/api/fees/settings"); if (st) localStorage.setItem("feeSettings", JSON.stringify(st)); } catch { /* optional design cache */ }
    const d = await api.get("/api/fees/collection/combined-receipt", { receiptNo });
    if (!d) { win?.close(); toast.error("Receipt not found"); return; }
    printDocument("fee_receipt", {
      receiptNo: d.receiptNo, paymentDate: d.paymentDate, studentName: d.studentName, admissionNo: d.admissionNo,
      fatherName: d.fatherName, className: d.className, section: d.section, rollNumber: d.rollNumber, session: d.session,
      feeHead: d.feeHead, feeItems: d.feeItems, amount: d.amount, method: d.method, installmentNet: d.amount, balance: d.balance,
      annualFee: d.annualFee, annualDiscount: d.annualDiscount, totalPaidTillDate: d.totalPaidTillDate, annualBalance: d.annualBalance,
      feePeriod: d.feePeriod, monthLines: d.monthLines, photoUrl: d.photoUrl,
    }, win as any);
    if (!win) toast.error("Popup blocked. Allow popups for this site and tap Print again.");
  } catch (e) { win?.close(); toast.error(errMsg(e)); }
}
const PrintBtn = ({ api, no, big }: { api: ReturnType<typeof useApi>; no: string; big?: boolean }) => (
  <button type="button" onClick={(e) => { e.stopPropagation(); printReceipt(api, no); }} className={`inline-flex items-center justify-center gap-1.5 rounded-lg border border-indigo-200 bg-indigo-50 text-indigo-700 font-medium hover:bg-indigo-100 ${big ? "px-4 py-2.5 text-sm" : "px-3 py-1.5 text-xs"}`}><FiPrinter />Print</button>
);

// Recent receipts: find any past receipt and print it again
function RecentReceipts() {
  const api = useApi();
  const [rows, setRows] = useState<any[] | null>(null); const [q, setQ] = useState(""); const [show, setShow] = useState(5);
  useEffect(() => { api.rawGet("/api/fees/collection/all-payments").then((r) => setRows(r?.data || [])).catch((e) => { toast.error(errMsg(e)); setRows([]); }); }, [api]);
  useEffect(() => { setShow(5); }, [q]);
  const ql = q.trim().toLowerCase();
  // filter ONLY by student name or admission no
  const list = (rows || []).filter((r) => !ql || `${r.studentName}`.toLowerCase().includes(ql) || `${r.admissionNo}`.toLowerCase().includes(ql));
  return (
    <Card>
      <div className="p-3 sm:p-4 border-b border-gray-100 space-y-1">
        <h3 className="font-semibold text-gray-800">Receipts</h3>
        <SearchBox label="Find receipt" hint="Type student name or admission no" value={q} onChange={setQ} onClear={() => setQ("")} />
      </div>
      {!rows ? <Loading /> : !list.length ? <Empty text={q ? `No receipt for "${q}"` : "No receipts yet"} /> : (
        <div className="divide-y divide-gray-100">
          {!q && <p className="px-3 pt-2 text-xs text-gray-500">Latest {Math.min(show, list.length)} receipts</p>}
          {list.slice(0, show).map((r) => (
            <div key={r.id} className="p-3 flex items-center justify-between gap-3">
              <div className="min-w-0"><p className="font-medium text-gray-800 truncate">{r.studentName}</p>
                <p className="text-xs text-gray-500">Adm {r.admissionNo || "-"} · {r.className} {r.section}</p>
                <p className="text-xs text-gray-500">{r.date} · {r.receiptNo}</p></div>
              <div className="flex flex-col items-end gap-1.5 shrink-0"><span className="font-bold text-gray-800">{money(r.amount)}</span><PrintBtn api={api} no={r.receiptNo} /></div>
            </div>))}
          {list.length > show && <button type="button" onClick={() => setShow(show + 10)} className="w-full p-3 text-sm font-medium text-indigo-700 hover:bg-gray-50">Show more ({list.length - show} left)</button>}
        </div>)}
    </Card>
  );
}

// ───────────────────────── Collect fee (uses the school's existing Fees module: /api/fees/collection/*)
const PAY_METHODS = ["CASH", "UPI", "ONLINE", "CARD", "CHEQUE", "BANK_TRANSFER", "DD", "WALLET"];
function CollectFee({ onDone }: { onDone: () => void }) {
  const api = useApi();
  const [q, setQ] = useState(""); const [res, setRes] = useState<any[] | null>(null); const [searching, setSearching] = useState(false); const [applied, setApplied] = useState("");
  const [stu, setStu] = useState<any>(null); const [fee, setFee] = useState<any>(null);
  const [amount, setAmount] = useState(""); const [method, setMethod] = useState("CASH"); const [reference, setReference] = useState(""); const [remarks, setRemarks] = useState("");
  const [plan, setPlan] = useState<any>(null); const [busy, setBusy] = useState(false); const [receipt, setReceipt] = useState<any>(null);

  const search = async () => {
    const v = q.trim(); if (v.length < 2) { toast.error("Type at least 2 letters"); return; }
    setSearching(true); setRes(null); setApplied(v);
    try {
      // Try student name, then SR / admission no, then father name (stops at the first one that finds someone)
      for (const body of [{ name: v }, { srNo: v }, { fatherName: v }]) {
        const r = await api.rawPost("/api/fees/collection/search-advanced", { ...body, limit: 30 });
        if (r?.results?.length) { setRes(r.results); return; }
      }
      setRes([]);
    } catch (e) { toast.error(errMsg(e)); setRes([]); } finally { setSearching(false); }
  };
  const pick = async (s: any) => {
    setStu(s); setFee(null); setPlan(null); setReceipt(null); setAmount(""); setReference(""); setRemarks("");
    try {
      const r = await api.rawGet(`/api/fees/collection/student/${s.enrollmentId}`);
      setFee(r); const bal = Math.round((r?.summary?.totalBalance || 0) * 100) / 100; setAmount(bal > 0 ? String(bal) : "");
    } catch (e) { toast.error(errMsg(e)); setStu(null); }
  };
  const close = () => { setStu(null); setFee(null); setPlan(null); };
  const amt = Number(amount) || 0;
  const bal = Math.round((fee?.summary?.totalBalance || 0) * 100) / 100;
  const needsRef = ["UPI", "ONLINE", "CARD", "CHEQUE", "BANK_TRANSFER", "DD"].includes(method);
  const preview = async () => {
    if (!(amt > 0)) return toast.error("Enter an amount");
    if (amt > bal + 0.009) return toast.error(`Amount is more than the pending balance (${money(bal)})`);
    if (needsRef && !reference.trim()) return toast.error("Enter reference / transaction no.");
    setBusy(true);
    try { setPlan(await api.rawPost("/api/fees/collection/collect-auto", { enrollmentId: stu.enrollmentId, amount: amt, method, dryRun: true })); }
    catch (e) { toast.error(errMsg(e)); } finally { setBusy(false); }
  };
  const confirm = async () => {
    if (busy) return; setBusy(true);
    try {
      const r = await api.rawPost("/api/fees/collection/collect-auto", { enrollmentId: stu.enrollmentId, amount: amt, method, reference: reference.trim() || undefined, remarks: remarks.trim() || undefined });
      setReceipt({ no: r?.receiptNo, amount: amt, method, name: stu.name }); setPlan(null); setStu(null); setFee(null); setRes(null); setQ(""); onDone();
      toast.success("Fee collected");
    } catch (e) { toast.error(errMsg(e)); } finally { setBusy(false); }
  };

  return (
    <Card>
      <div className="p-3 sm:p-4 border-b border-gray-100 space-y-1">
        <h3 className="font-semibold text-gray-800">Collect fee</h3>
        <SearchBox label="Find student" hint="Type student name, SR number or father's name, then tap Search" value={q} onChange={setQ} onSubmit={search} onClear={() => { setQ(""); setRes(null); setApplied(""); }} />
      </div>
      {receipt && (
        <div className="m-3 p-3 rounded-xl bg-green-50 border border-green-200 text-sm">
          <p className="font-semibold text-green-700">✓ Payment received</p>
          <p className="text-gray-800">{receipt.name} · {money(receipt.amount)} · {receipt.method}</p>
          {receipt.no && <p className="text-gray-600">Receipt no: <b>{receipt.no}</b></p>}
          <div className="mt-2 flex items-center gap-3">{receipt.no && <PrintBtn api={api} no={receipt.no} big />}<button onClick={() => setReceipt(null)} className="text-xs text-indigo-600 py-2">Dismiss</button></div>
        </div>)}
      {searching ? <Loading /> : res && (!res.length ? <Empty text={`No student found for "${applied}"`} /> : (
        <div className="divide-y divide-gray-100">{res.map((r) => (
          <button key={r.enrollmentId} type="button" onClick={() => pick(r)} className="w-full text-left p-3 flex justify-between gap-3 hover:bg-gray-50 active:bg-gray-100">
            <div className="min-w-0"><p className="font-medium text-gray-800 truncate">{r.name}</p><p className="text-xs text-gray-500">Adm {r.admissionNo || "-"} · {r.className} {r.sectionName} · Father {r.fatherName || "-"}</p></div>
            <span className="text-xs font-semibold text-indigo-700 whitespace-nowrap self-center">Collect →</span>
          </button>))}</div>))}

      {stu && (
        <Sheet title={`Collect fee: ${stu.name}`} onClose={close}>
          {!fee ? <Loading /> : !plan ? (
            <div className="space-y-3">
              <p className="text-xs text-gray-500">Adm {fee.student?.admissionNo} · {fee.student?.class} {fee.student?.section} · Father {fee.student?.fatherName || "-"}</p>
              <div className="grid grid-cols-3 gap-2 text-center">
                {[["Total", fee.summary.totalNet], ["Paid", fee.summary.totalPaid], ["Pending", fee.summary.totalBalance]].map(([k, v]) => <div key={k as string} className="rounded-lg border border-gray-200 p-2"><p className="text-[11px] text-gray-500">{k}</p><p className="text-sm font-bold text-gray-800">{money(Number(v))}</p></div>)}
              </div>
              {bal <= 0 ? <p className="text-sm text-green-700 font-medium">No pending fee for this student.</p> : (<>
                <label className="block"><span className="text-xs font-semibold text-gray-600">Amount to collect (₹)</span>
                  <input type="number" inputMode="decimal" min="1" max={bal} value={amount} onChange={(e) => setAmount(e.target.value)} className="mt-1 border rounded-lg px-3 py-2.5 text-base w-full" /></label>
                <div className="flex gap-2">{[["Full", bal], ["Half", Math.round(bal / 2)]].map(([k, v]) => <button key={k as string} type="button" onClick={() => setAmount(String(v))} className="px-3 py-1.5 rounded-lg border border-gray-300 text-sm">{k} {money(Number(v))}</button>)}</div>
                <label className="block"><span className="text-xs font-semibold text-gray-600">Payment method</span>
                  <select value={method} onChange={(e) => setMethod(e.target.value)} className="mt-1 border rounded-lg px-3 py-2.5 text-base w-full">{PAY_METHODS.map((m) => <option key={m} value={m}>{m.replace("_", " ")}</option>)}</select></label>
                {needsRef && <label className="block"><span className="text-xs font-semibold text-gray-600">Reference / transaction no.</span>
                  <input value={reference} onChange={(e) => setReference(e.target.value)} className="mt-1 border rounded-lg px-3 py-2.5 text-base w-full" /></label>}
                <label className="block"><span className="text-xs font-semibold text-gray-600">Remarks (optional)</span>
                  <input value={remarks} onChange={(e) => setRemarks(e.target.value)} maxLength={120} className="mt-1 border rounded-lg px-3 py-2.5 text-base w-full" /></label>
                <button disabled={busy} onClick={preview} className="w-full py-3 rounded-lg bg-indigo-600 text-white font-semibold disabled:opacity-50">{busy ? "Please wait..." : "Review payment"}</button>
              </>)}
            </div>
          ) : (
            <div className="space-y-3">
              <p className="text-sm text-gray-700">Please check before confirming. This will be recorded as a real payment.</p>
              <div className="border rounded-lg divide-y divide-gray-100">{(plan.allocation || []).map((a: any) => (
                <div key={a.studentFeeId} className="p-2.5 flex justify-between gap-2 text-sm"><div className="min-w-0"><p className="font-medium text-gray-800 truncate">{a.feeName} · {a.month}</p><p className="text-xs text-gray-500">Balance {money(a.balanceBefore)} → {money(a.balanceAfter)}</p></div><span className="font-semibold text-gray-800 whitespace-nowrap">{money(a.paidNow)}</span></div>))}</div>
              <div className="flex justify-between font-bold text-gray-800"><span>Total ({method.replace("_", " ")})</span><span>{money(amt)}</span></div>
              <div className="flex gap-2">
                <button disabled={busy} onClick={() => setPlan(null)} className="flex-1 py-3 rounded-lg border border-gray-300 font-medium">Back</button>
                <button disabled={busy} onClick={confirm} className="flex-1 py-3 rounded-lg bg-green-600 text-white font-semibold disabled:opacity-50">{busy ? "Saving..." : "Confirm & collect"}</button>
              </div>
            </div>)}
        </Sheet>)}
    </Card>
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
  const tenant = useMemo(() => { try { return JSON.parse(localStorage.getItem("tenant") || "null"); } catch { return null; } }, []);
  const tenantLogo = getFullUrl(tenant?.logoUrl || tenant?.logo);
  const [perms, setPerms] = useState<Perms | null>(null);
  const [tab, setTab] = useState<TabId>(tabFromHash);
  const [open, setOpen] = useState(false);
  const [themeOpen, setThemeOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const mainRef = useRef<HTMLElement>(null);
  const { darkMode, toggleDarkMode } = useThemeContext();

  // Portal theme: same 15 themes + same per-user save endpoint as the Teacher portal
  const [portalTheme, setPortalTheme] = useState<string>(() => localStorage.getItem("teacherPortalTheme") || "aurora");
  useEffect(() => {
    axios.get(getFullUrl("/api/auth/menu-theme"), { headers: { Authorization: `Bearer ${localStorage.getItem("token") || ""}` } })
      .then((r) => { const v = r.data?.data?.theme; if (v) { setPortalTheme(v); localStorage.setItem("teacherPortalTheme", v); } })
      .catch(() => {});
  }, []);
  const chooseTheme = (id: string) => {
    setPortalTheme(id); setThemeOpen(false); localStorage.setItem("teacherPortalTheme", id);
    axios.put(getFullUrl("/api/auth/menu-theme"), { theme: id }, { headers: { Authorization: `Bearer ${localStorage.getItem("token") || ""}` } }).catch(() => {});
  };

  // Developer card (cached, same as Teacher sidebar)
  const [dev, setDev] = useState<any>(() => { try { return JSON.parse(localStorage.getItem("devProfile") || "null"); } catch { return null; } });
  useEffect(() => {
    const last = Number(localStorage.getItem("devProfileAt") || 0);
    if (dev && Date.now() - last < 24 * 60 * 60 * 1000) return;
    axios.get(getFullUrl("/api/developer-profile")).then((r) => {
      const d = r.data?.data; if (d) { setDev(d); localStorage.setItem("devProfile", JSON.stringify(d)); localStorage.setItem("devProfileAt", String(Date.now())); }
    }).catch(() => {});
  }, []); // eslint-disable-line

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

  // Tab lives in the URL hash: refresh and browser Back both keep working
  useEffect(() => {
    const f = () => setTab(tabFromHash());
    window.addEventListener("hashchange", f);
    return () => window.removeEventListener("hashchange", f);
  }, []);
  const go = (id: TabId) => { setOpen(false); setThemeOpen(false); if (window.location.hash !== `#${id}`) window.location.hash = id; else setTab(id); mainRef.current?.scrollTo({ top: 0 }); };

  const allowed = (id: TabId) => { const t = TABS.find((x) => x.id === id)!; return !t.perm || !!perms?.[t.perm]; };
  const tabs = TABS.filter((t) => allowed(t.id));
  const current = TABS.find((t) => t.id === tab);

  // Bottom bar: Dashboard / Students / Attendance / Fees (whatever is allowed) + More
  const bottom = (() => {
    const pref: TabId[] = ["dashboard", "students", "attendance", "fees"];
    const picked = pref.map((id) => tabs.find((t) => t.id === id)).filter(Boolean) as typeof TABS;
    for (const t of tabs) { if (picked.length >= 4) break; if (!picked.includes(t)) picked.push(t); }
    return picked.slice(0, 4);
  })();

  // Hide bottom bar while scrolling down, show again on scroll up
  const [barVisible, setBarVisible] = useState(true);
  const lastY = useRef(0);
  useEffect(() => {
    const el = mainRef.current; if (!el) return;
    let ticking = false;
    const onScroll = () => {
      if (ticking) return; ticking = true;
      requestAnimationFrame(() => {
        const y = el.scrollTop, diff = y - lastY.current;
        if (y < 60) setBarVisible(true); else if (diff > 8) setBarVisible(false); else if (diff < -8) setBarVisible(true);
        lastY.current = y; ticking = false;
      });
    };
    el.addEventListener("scroll", onScroll, { passive: true });
    return () => el.removeEventListener("scroll", onScroll);
  }, []);
  useEffect(() => { setBarVisible(true); lastY.current = 0; }, [tab]);

  const body = () => {
    if (!perms) return <Loading />;
    if (!allowed(tab)) return <Card className="p-10 text-center text-gray-500"><FiLock className="mx-auto text-2xl mb-2" />You do not have permission to view this section.</Card>;
    switch (tab) {
      case "students": return <StudentsTab canEdit={!!perms.canEditStudents} />;
      case "timetable": return <TimetableTab />;
      case "salary": return <SalaryTab />;
      case "exams": return <InfoTab url="/api/principal/exams-info" title="Exams" hint="Type exam name or class" examSchedule />;
      case "transport": return <InfoTab url="/api/principal/transport" title="Transport" hint="Type vehicle no, driver, route or place" />;
      case "library": return <InfoTab url="/api/principal/library" title="Library" hint="Type book title, member name or class" />;
      case "hostel": return <InfoTab url="/api/principal/hostel" title="Hostel" hint="Type student name, admission no, hostel or room" />;
      case "reports": return <ReportsTab perms={perms} />;
      case "teachers": return <TeachersTab />;
      case "attendance": return <AttendanceTab canMark={!!perms.canMarkAttendance} />;
      case "results": return <ResultsTab />;
      case "fees": return <FeesTab canCollect={!!perms.canCollectFees} />;
      case "leaves": return <LeavesTab canApprove={!!perms.canApproveLeave} />;
      default: return <DashboardTab perms={perms} name={user?.name} role={roleLabel(user?.role)} tabs={tabs} onGo={go} />;
    }
  };

  return (
    <div data-theme={portalTheme} className="teacher-portal-root flex h-screen supports-[height:100dvh]:h-dvh bg-gray-50 overflow-hidden">
      <style>{PP_CSS}</style>
      {open && <div className="fixed inset-0 bg-black/50 z-40 lg:hidden" onClick={() => setOpen(false)} />}

      {/* Sidebar */}
      <aside className={`fixed top-0 left-0 z-50 h-full w-64 shrink-0 flex flex-col overflow-y-auto overscroll-contain bg-white border-r border-gray-200 transform transition-transform duration-300 ease-in-out lg:translate-x-0 lg:static lg:z-auto ${open ? "translate-x-0" : "-translate-x-full"}`}>
        <div className="flex items-center justify-between px-3 py-2.5 border-b border-gray-100">
          <div className="flex items-center gap-2">
            {tenantLogo ? <img src={tenantLogo} alt="School logo" title={tenant?.name || ""} className="w-8 h-8 rounded-lg object-contain bg-white border border-gray-100" />
              : <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-indigo-500 to-purple-600 flex items-center justify-center"><FiBook className="text-white text-sm" /></div>}
            <span className="font-bold text-gray-800 text-sm">Principal Portal</span>
          </div>
          <button onClick={() => setOpen(false)} className="lg:hidden text-gray-500 hover:text-gray-700" aria-label="Close menu"><FiX size={20} /></button>
        </div>
        <div className="px-3 py-2 border-b border-gray-100">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-full bg-indigo-100 flex items-center justify-center shrink-0"><FiUser className="text-indigo-600" /></div>
            <div className="flex-1 min-w-0">
              <p className="text-sm font-medium text-gray-800 truncate">{user?.name || "Principal"}</p>
              <p className="text-xs text-gray-500 truncate">{roleLabel(user?.role)}</p>
            </div>
            <button type="button" onClick={() => performLogout()} title="Logout" className="shrink-0 flex items-center gap-1 px-2 py-1.5 rounded-lg text-xs font-semibold text-red-600 border border-red-200 hover:bg-red-50"><FiLogOut className="text-sm" />Logout</button>
          </div>
        </div>
        <nav className="flex-1 px-2 py-1.5 space-y-0.5">
          {tabs.map((t) => { const Icon = t.icon; const on = tab === t.id; return (
            <button key={t.id} onClick={() => go(t.id)}
              className={`w-full flex items-center gap-2.5 px-3 py-1.5 rounded-lg text-[13px] leading-5 font-medium transition-all ${on ? "bg-indigo-50 text-indigo-700 border border-indigo-100" : "text-gray-600 hover:bg-gray-50 hover:text-gray-900"}`}>
              <Icon className={`text-base shrink-0 ${on ? "text-indigo-600" : "text-gray-400"}`} />{t.label}
            </button>); })}
        </nav>
        <div className="px-2 py-1.5 border-t border-gray-200">
          <button onClick={() => performLogout()} className="w-full flex items-center gap-2.5 px-3 py-1.5 rounded-lg text-[13px] font-medium text-red-600 hover:bg-red-50 transition-all"><FiLogOut className="text-lg" />Logout</button>
        </div>
        <div className="px-2 pb-2">
          <div className="rounded-xl border border-gray-200 bg-gray-50 p-2 flex items-center gap-3">
            <img src={dev?.photoUrl ? getFullUrl(dev.photoUrl) : "/ynlogo.png"} alt={dev?.name || "YN Software"} loading="lazy" className="w-9 h-9 rounded-lg object-contain bg-white border border-gray-100 shrink-0" />
            <div className="min-w-0">
              <p className="text-[10px] font-semibold uppercase tracking-wide text-gray-400 leading-tight">Developed by</p>
              <p className="text-sm font-semibold text-gray-800 truncate">{dev?.name || "YN Software"}</p>
              {dev?.phone && <p className="text-xs text-gray-600 truncate">📞 {dev.phone}</p>}
              {dev?.email && <p className="text-xs text-gray-600 truncate">✉️ {dev.email}</p>}
            </div>
          </div>
        </div>
      </aside>

      <main ref={mainRef} className="flex-1 flex flex-col min-h-0 min-w-0 overflow-y-auto">
        <header className="sticky top-0 z-30 bg-white border-b border-gray-200 px-3 sm:px-6 py-3 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 sm:gap-3 min-w-0">
            <button onClick={() => setOpen(true)} aria-label="Open menu" className="lg:hidden p-2 text-gray-600 hover:bg-gray-100 rounded-lg"><FiMenu size={20} /></button>
            <h1 className="text-lg font-bold text-gray-800 hidden sm:block">{current?.label}</h1>
            {tab !== "dashboard" && (
              <button type="button" onClick={() => go("dashboard")} aria-label="Back to Dashboard" className="shrink-0 px-2.5 sm:px-3 py-1.5 text-sm font-medium rounded-lg border border-indigo-200 text-indigo-700 bg-indigo-50 hover:bg-indigo-100 whitespace-nowrap">
                <span className="sm:hidden">← Home</span><span className="hidden sm:inline">← Dashboard</span>
              </button>
            )}
          </div>
          <div className="flex items-center gap-1 sm:gap-3 shrink-0">
            <div className="relative">
              <button type="button" onClick={() => setThemeOpen((o) => !o)} title="Change theme" className="flex items-center gap-1.5 px-2 py-1.5 rounded-lg border border-gray-200 hover:bg-gray-100">
                <span className="w-5 h-5 rounded-full ring-2 ring-white shadow" style={{ background: THEMES.find((t) => t.id === portalTheme)?.sw }} />
                <span className="hidden sm:inline text-sm font-medium text-gray-700">Theme</span>
              </button>
              {themeOpen && (
                <div className="tp-theme-menu absolute right-0 mt-2 w-56 max-h-[70vh] overflow-y-auto rounded-xl border border-gray-200 bg-white shadow-2xl p-2 z-[60]">
                  <p className="px-2 py-1 text-xs font-semibold text-slate-500 uppercase">Choose theme</p>
                  {THEMES.map((t) => (
                    <button key={t.id} type="button" onClick={() => chooseTheme(t.id)} className={`w-full flex items-center gap-3 px-2 py-2 rounded-lg text-left hover:bg-gray-100 ${portalTheme === t.id ? "bg-gray-100" : ""}`}>
                      <span className="w-8 h-8 rounded-lg shadow-md shrink-0" style={{ background: t.sw }} />
                      <span className="flex-1 text-sm font-semibold text-gray-900">{t.name}</span>
                      {portalTheme === t.id && <span className="text-green-600 text-sm font-bold">✓</span>}
                    </button>))}
                </div>
              )}
            </div>
            <button type="button" onClick={toggleDarkMode} title={darkMode ? "Light mode" : "Dark mode"} className="p-2 text-gray-500 hover:bg-gray-100 rounded-lg">{darkMode ? <FiSun size={18} /> : <FiMoon size={18} />}</button>
            <button type="button" onClick={() => setProfileOpen(true)} title="My profile" aria-label="My profile" className="flex items-center gap-2 pl-1 pr-1 sm:pr-3 py-1 rounded-full border border-gray-200 hover:bg-gray-100">
              <span className="w-8 h-8 rounded-full bg-indigo-100 flex items-center justify-center shrink-0"><FiUser className="text-indigo-600" /></span>
              <span className="hidden sm:block text-left leading-tight max-w-[140px]"><span className="block text-sm font-semibold text-gray-800 truncate">{user?.name || "Principal"}</span><span className="block text-[11px] text-gray-500">{roleLabel(user?.role)}</span></span>
            </button>
            <button type="button" onClick={() => performLogout()} className="p-2 text-red-500 hover:bg-red-50 rounded-lg transition-colors" title="Logout" aria-label="Logout"><FiLogOut size={20} /></button>
          </div>
        </header>
        <div className="pp-vars pp-page flex-1 p-3 pb-20 sm:p-6 sm:pb-20 md:pb-6 lg:p-8">{body()}</div>
      </main>

      {profileOpen && (
        <Sheet title="My profile" onClose={() => setProfileOpen(false)}>
          <div className="flex items-center gap-3">
            <span className="w-14 h-14 rounded-full bg-indigo-100 flex items-center justify-center shrink-0"><FiUser className="text-indigo-600 text-2xl" /></span>
            <div className="min-w-0"><p className="font-semibold text-gray-800 truncate">{user?.name || "Principal"}</p><p className="text-sm text-indigo-700 font-medium">{roleLabel(user?.role)}</p></div>
          </div>
          <div className="mt-4 divide-y divide-gray-100 border rounded-lg text-sm">
            {user?.email && <div className="p-3 flex justify-between gap-3"><span className="text-gray-500">Login ID</span><span className="text-gray-800 break-all text-right">{user.email}</span></div>}
            {tenant?.name && <div className="p-3 flex justify-between gap-3"><span className="text-gray-500">School</span><span className="text-gray-800 text-right">{tenant.name}</span></div>}
            <div className="p-3 flex justify-between gap-3"><span className="text-gray-500">Role</span><span className="text-gray-800">{roleLabel(user?.role)}</span></div>
          </div>
          <button type="button" onClick={() => performLogout()} className="mt-4 w-full py-3 rounded-lg border border-red-200 text-red-600 font-semibold inline-flex items-center justify-center gap-2 hover:bg-red-50"><FiLogOut />Logout</button>
        </Sheet>
      )}

      {/* Mobile bottom bar (same look as Teacher portal) */}
      <nav className={`print:hidden fixed bottom-0 left-0 right-0 z-[35] md:hidden bg-white dark:bg-slate-900 border-t border-slate-200 dark:border-slate-700 shadow-[0_-2px_10px_rgba(0,0,0,0.06)] transition-transform duration-300 ${barVisible ? "translate-y-0" : "translate-y-full"}`} style={{ paddingBottom: "env(safe-area-inset-bottom)" }}>
        <div className="flex items-center justify-around px-1 py-1.5">
          {bottom.map((t) => { const Icon = t.icon; const on = tab === t.id; return (
            <button key={t.id} type="button" onClick={() => go(t.id)} className={`relative flex flex-col items-center justify-center min-w-[56px] py-1 px-2 rounded-xl transition ${on ? "text-indigo-600 dark:text-indigo-400" : "text-slate-500 dark:text-slate-400"}`}>
              {on && <span className="absolute -top-1.5 w-6 h-0.5 rounded-full bg-indigo-500" />}
              <Icon size={20} strokeWidth={on ? 2.5 : 1.8} />
              <span className={`text-[10px] mt-0.5 ${on ? "font-bold" : "font-medium"}`}>{t.label.split(" ")[0]}</span>
            </button>); })}
          <button type="button" onClick={() => setOpen(true)} className="flex flex-col items-center justify-center min-w-[56px] py-1 px-2 rounded-xl text-slate-500 dark:text-slate-400"><FiMenu size={20} strokeWidth={1.8} /><span className="text-[10px] mt-0.5 font-medium">More</span></button>
        </div>
      </nav>
    </div>
  );
}
