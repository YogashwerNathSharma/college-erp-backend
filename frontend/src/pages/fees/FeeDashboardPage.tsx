import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useNavigate } from "react-router-dom";
import axios from "axios";
import {
  IndianRupee, Receipt, Bell, BarChart3, BookOpenCheck, UserCheck, BookOpen, Layers, CreditCard, FileText, Settings,
  Clock, AlertTriangle, Gift, Gavel, RefreshCw, ChevronRight, Lightbulb, CheckCircle2, Users, Wallet, TrendingUp,
} from "lucide-react";
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from "recharts";
import { API_BASE_URL } from "../../config/api";
import { getMenuIndex } from "../../utils/menuIndex";
import { useAcademicYear } from "../../context/AcademicYearContext";
import { DashRoot } from "../../components/dashboard-kit/DashboardKit";

//////////////////////////////////////////////////////
// FEE DASHBOARD — same look as Student / Teacher Dashboard
// Data: GET /api/fees/dashboard (unchanged)
// One screen on desktop (panels scroll inside), stacked on mobile.
// Every tile / card / row is clickable and opens the page where the work is done.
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

// "dash-panel" is the only addition here — makes this follow the Admin's
// chosen Desktop Style (Settings → Desktop Style), same as Main Dashboard.
const panel = "bg-white dark:bg-slate-800 border border-gray-200 dark:border-slate-700 rounded-xl min-w-0 dash-panel";
const num = (n: any) => Number(n || 0).toLocaleString("en-IN");
const inr = (n: any) => "₹" + Math.round(Number(n || 0)).toLocaleString("en-IN");
const dShort = (d: any) => {
  if (!d) return "--";
  const x = new Date(d);
  return isNaN(x.getTime()) ? "--" : x.toLocaleDateString("en-IN", { day: "2-digit", month: "short" });
};
const canOpen = (to: string) => {
  let role = "";
  try { role = String(JSON.parse(localStorage.getItem("user") || "{}")?.role || "").toUpperCase(); } catch {}
  if (role === "ADMIN" || role === "SUPER_ADMIN") return true;
  const menu = getMenuIndex().map((m: any) => m.path);
  if (!menu.length) return true;
  return menu.includes(to) || menu.some((m: string) => m.split("/")[1] === to.split("/")[1]);
};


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

const API = `${API_BASE_URL}/api`;
const fmtDate = (d: any) => {
  const x = new Date(d);
  return isNaN(x.getTime()) ? "--" : x.toLocaleDateString("en-IN", { day: "2-digit", month: "short" });
};
const localISO = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const BAR_COLORS = ["bg-red-500", "bg-orange-500", "bg-amber-500", "bg-yellow-500", "bg-lime-500", "bg-emerald-500", "bg-teal-500", "bg-cyan-500"];

const ChartTip = ({ active, payload, label }: any) => {
  if (!active || !payload?.length) return null;
  return (
    <div className="bg-white dark:bg-slate-800 border border-gray-200 dark:border-slate-600 rounded-lg shadow-lg px-3 py-2">
      <p className="text-[13px] font-semibold text-gray-700 dark:text-gray-200 mb-0.5">{label}</p>
      {payload.map((e: any, i: number) => (<p key={i} className="text-[13px]" style={{ color: e.color }}>{e.name}: {inr(e.value)}</p>))}
    </div>
  );
};

export default function FeeDashboardPage() {
  const navigate = useNavigate();
  const { selectedAcademicYearId } = useAcademicYear() as any;
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [updatedAt, setUpdatedAt] = useState<Date | null>(null);
  const [navSlot, setNavSlot] = useState<HTMLElement | null>(null);
  useEffect(() => { setNavSlot(document.getElementById("navbar-page-actions")); }, []);

  const reqId = useRef(0);
  const load = useCallback(async (silent = false) => {
    const id = ++reqId.current;
    if (!silent) setLoading(true);
    try {
      const res = await axios.get(`${API}/fees/dashboard`, { params: selectedAcademicYearId ? { academicYearId: selectedAcademicYearId } : {}, timeout: 30000 });
      if (id !== reqId.current) return;
      if (res.data?.success === false) throw { response: { data: res.data } };
      setData(res.data?.data || null);
      setError("");
      setUpdatedAt(new Date());
    } catch (e: any) {
      if (id !== reqId.current) return;
      setError(e?.response?.data?.error || e?.response?.data?.message || (e?.code === "ECONNABORTED" ? "Server is taking too long" : e?.message) || "Could not load fee dashboard");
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

  const sm = data?.summary || {};
  const total = Number(sm.totalReceivable || 0);
  const paid = Number(sm.totalCollected || 0);
  const outstanding = Number(sm.outstanding ?? Math.max(total - paid, 0));
  const overdue = Math.min(Number(sm.overdueAmount || 0), outstanding);
  const otherPending = Math.max(outstanding - overdue, 0);
  const pct = (x: number) => (total > 0 ? Math.min(100, (x / total) * 100) : 0);
  const paidPct = pct(paid);
  const overduePct = pct(overdue);
  const otherPct = Math.max(0, 100 - paidPct - overduePct);
  const classes: any[] = data?.classwiseOutstanding || [];
  const maxOut = Math.max(...classes.map((x) => x.outstanding), 1);
  const recent: any[] = data?.recentCollections || [];
  const todayKey = new Date().toDateString();
  const todayCollection = recent.filter((r) => new Date(r.date).toDateString() === todayKey).reduce((s, r) => s + (r.amount || 0), 0);
  const barData = (data?.monthlyCollection || []).map((m: any) => ({ month: m.month, Receivable: m.target ?? m.receivable ?? 0, Collected: m.collected || 0 }));
  const sk = <span className="inline-block w-16 h-6 rounded bg-gray-200 dark:bg-slate-700 animate-pulse" />;
  const v = (x: any) => (loading && !data ? sk : x);
  const level = (o: number): [string, string] => o > 50000 ? ["Critical", "bg-red-100 text-red-700 dark:bg-red-500/20 dark:text-red-300"] : o > 20000 ? ["High", "bg-amber-100 text-amber-700 dark:bg-amber-500/20 dark:text-amber-300"] : ["Medium", "bg-yellow-100 text-yellow-700 dark:bg-yellow-500/20 dark:text-yellow-300"];

  const tiles: { label: string; hint: string; icon: any; t: Tone; to: string; alert?: boolean }[] = [
    { label: "Collect Fee", hint: "Take payment", icon: IndianRupee, t: "blue", to: "/fees/collection" },
    { label: "Receipts", hint: "Print / search", icon: Receipt, t: "orange", to: "/fees/receipts" },
    { label: "Reminders", hint: overdue > 0 ? `${inr(overdue)} overdue` : "Send reminders", icon: Bell, t: "red", to: "/fees/reminders", alert: overdue > 0 },
    { label: "Fee Reports", hint: "Reports & export", icon: BarChart3, t: "indigo", to: "/fees/reports" },
    { label: "Ledger", hint: "Student ledger", icon: BookOpenCheck, t: "green", to: "/fees/ledger" },
    { label: "Assign Fees", hint: "Student / class", icon: UserCheck, t: "amber", to: "/fees/assign" },
    { label: "Fee Heads", hint: "Tuition, transport", icon: BookOpen, t: "teal", to: "/fees/heads" },
    { label: "Structure", hint: "Class-wise fees", icon: Layers, t: "purple", to: "/fees/structures" },
    { label: "Discounts", hint: "Concessions", icon: CreditCard, t: "cyan", to: "/fees/discounts" },
    { label: "Fine Rules", hint: "Late fee rules", icon: FileText, t: "pink", to: "/fees/fine-rules" },
    { label: "Settings", hint: "Receipt & rules", icon: Settings, t: "indigo", to: "/fees/settings" },
  ].filter((x) => canOpen(x.to));

  const kpis: { label: string; value: any; sub: string; t: Tone; link: string; to: string; icon: any }[] = [
    { label: "Total collection", value: v(inr(paid)), sub: total ? `${Math.round(paidPct)}% of ${inr(total)}` : "Nothing receivable yet", t: "green", link: "Receipts", to: "/fees/receipts", icon: IndianRupee },
    { label: "Pending fees", value: v(inr(outstanding)), sub: outstanding ? "Still to collect" : (total > 0 ? "All fees collected" : "No fees assigned yet"), t: outstanding ? "amber" : "teal", link: "Collect", to: "/fees/collection", icon: Wallet },
    { label: "Overdue", value: v(inr(overdue)), sub: overdue ? "Past due date — send reminder" : "Nothing overdue", t: overdue ? "red" : "teal", link: "Remind", to: "/fees/reminders", icon: AlertTriangle },
    { label: "Today's collection", value: v(inr(todayCollection)), sub: "Received today", t: "blue", link: "Today", to: `/fees/receipts?date=${localISO()}&view=day`, icon: Clock },
    { label: "Discounts given", value: v(inr(sm.totalDiscount)), sub: "Concessions this session", t: "purple", link: "Discounts", to: "/fees/discounts", icon: Gift },
    { label: "Fine collected", value: v(inr(sm.totalFine)), sub: "Late fees", t: "indigo", link: "Fine rules", to: "/fees/fine-rules", icon: Gavel },
  ];

  const todo: { text: string; to: string }[] = [];
  if (overdue > 0) todo.push({ text: `Send reminders — ${inr(overdue)} overdue`, to: "/fees/reminders" });
  if (outstanding > 0) todo.push({ text: `Collect pending fees — ${inr(outstanding)}`, to: "/fees/collection" });
  // Nothing receivable at all means fees were never assigned for this year - not "all collected"
  const noFeesAssigned = !!data && total <= 0;
  if (noFeesAssigned) todo.push({ text: "No fees assigned for this academic year — assign fees", to: "/fees/assign" });

  const bar = (
    <div className="flex items-center gap-2 flex-none">
      <button onClick={() => load(false)} title="Refresh" className="h-10 px-3 inline-flex items-center gap-1.5 rounded-lg border border-gray-300 dark:border-slate-600 bg-white dark:bg-slate-800 text-[15px] font-semibold text-gray-700 dark:text-gray-200 hover:bg-gray-50 dark:hover:bg-slate-700">
        <span className={`w-2 h-2 rounded-full ${error ? "bg-red-500" : updatedAt ? "bg-green-500" : "bg-gray-400"}`} />
        <RefreshCw className={`w-4 h-4 ${loading ? "animate-spin" : ""}`} />
        <span className="hidden xl:inline">{updatedAt ? updatedAt.toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" }) : "Refresh"}</span>
      </button>
      <button onClick={() => navigate("/fees/collection")} className="h-10 px-3 inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-[15px] font-semibold">
        <IndianRupee className="w-4 h-4" /><span className="hidden sm:inline">Collect Fee</span>
      </button>
    </div>
  );

  return (
    <DashRoot className="flex flex-col gap-3 text-gray-900 dark:text-gray-100 lg:h-[calc(100dvh-7.5rem)] lg:overflow-hidden">
      {navSlot && createPortal(bar, navSlot)}
      <div className={`${navSlot ? "md:hidden" : ""} flex items-center justify-between gap-2 flex-wrap`}>
        <h1 className="text-lg font-bold">Fee Dashboard</h1>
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
          <button onClick={() => load(false)} className="font-bold underline flex-none">Try again</button>
        </div>
      )}

      {/* ═════ Today's to-do ═════ */}
      {data && (
        <div className={`flex-none rounded-xl border px-3 py-2 flex items-center gap-2 flex-wrap text-[14px] ${todo.length ? "border-amber-300 bg-amber-50 dark:bg-amber-500/10 dark:border-amber-500/40" : "border-emerald-300 bg-emerald-50 dark:bg-emerald-500/10 dark:border-emerald-500/40"}`}>
          {todo.length ? <Lightbulb className="w-4 h-4 text-amber-600 flex-none" /> : <CheckCircle2 className="w-4 h-4 text-emerald-600 flex-none" />}
          <b className="flex-none">{todo.length ? "Please do:" : "All fees are collected 👍"}</b>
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
            <p className={`text-2xl font-bold leading-tight truncate ${k.t === "red" ? tone.red.text : "text-gray-900 dark:text-white"}`}>{k.value}</p>
            <p className="text-[13px] text-gray-500 dark:text-gray-400 truncate" title={k.sub}>{k.sub || "\u00A0"}</p>
          </button>
        ))}
      </section>

      {/* ═════ Work panels ═════ */}
      <section className="grid grid-cols-1 lg:grid-cols-3 gap-3 lg:flex-1 lg:min-h-0">
        {/* Column 1: class-wise outstanding */}
        <div className={`${panel} flex flex-col lg:min-h-0 max-h-[440px] lg:max-h-none`}>
          <PanelHead title="Class-wise pending" count={classes.length} icon={Users} t="red" action="Reports" onAction={() => navigate("/fees/reports")} />
          <div className="p-2 space-y-1 overflow-auto flex-1 min-h-0">
            {!classes.length ? (
              <Empty ok={!!data} text={loading && !data ? "Loading..." : "No pending fees in any class"} />
            ) : classes.map((cls, idx) => (
              <button key={cls.className + idx} onClick={() => navigate("/fees/reports")} title="Open fee reports" className="w-full text-left rounded-lg border border-gray-200 dark:border-slate-700 px-2.5 py-2 hover:bg-gray-50 dark:hover:bg-slate-700/50">
                <div className="flex items-center justify-between gap-2 mb-1">
                  <span className="text-[15px] font-bold truncate">{cls.className}</span>
                  <span className="text-[15px] font-bold text-red-600 dark:text-red-400 flex-none">{inr(cls.outstanding)}</span>
                </div>
                <div className="h-2 rounded-full bg-gray-100 dark:bg-slate-700 overflow-hidden">
                  <div className={`h-full rounded-full ${BAR_COLORS[idx % BAR_COLORS.length]}`} style={{ width: `${Math.max(3, Math.round((cls.outstanding / maxOut) * 100))}%` }} />
                </div>
              </button>
            ))}
          </div>
        </div>

        {/* Column 2: progress + monthly chart */}
        <div className="flex flex-col gap-3 lg:min-h-0">
          <div className={`${panel} flex-none`}>
            <PanelHead title="Collection progress" count={`${Math.round(paidPct)}%`} icon={Wallet} t="green" action="Receipts" onAction={() => navigate("/fees/receipts")} />
            <div className="p-3">
              <div className="grid grid-cols-3 gap-2 mb-2">
                <button onClick={() => navigate("/fees/reports")} className="text-left min-w-0"><p className="text-[12px] text-gray-500 dark:text-gray-400 truncate">Total (school)</p><p className="text-[15px] font-bold truncate">{inr(total)}</p></button>
                <button onClick={() => navigate("/fees/receipts")} className="text-left min-w-0"><p className="text-[12px] text-gray-500 dark:text-gray-400 truncate">Paid</p><p className="text-[15px] font-bold text-emerald-600 dark:text-emerald-400 truncate">{inr(paid)}</p></button>
                <button onClick={() => navigate("/fees/collection")} className="text-left min-w-0"><p className="text-[12px] text-gray-500 dark:text-gray-400 truncate">Pending</p><p className="text-[15px] font-bold text-red-600 dark:text-red-400 truncate">{inr(outstanding)}</p></button>
              </div>
              <div className="h-3 rounded-full overflow-hidden flex bg-gray-100 dark:bg-slate-700">
                <div className="h-full bg-emerald-500" style={{ width: `${paidPct}%` }} title={`Collected ${paidPct.toFixed(1)}%`} />
                <div className="h-full bg-red-500" style={{ width: `${overduePct}%` }} title={`Overdue ${overduePct.toFixed(1)}%`} />
                <div className="h-full bg-amber-400" style={{ width: `${otherPct}%` }} title={`Pending ${otherPct.toFixed(1)}%`} />
              </div>
              <div className="flex flex-wrap gap-x-3 gap-y-0.5 mt-2 text-[13px]">
                <span className="inline-flex items-center gap-1"><span className="w-2.5 h-2.5 rounded-full bg-emerald-500" />Collected <b>{paidPct.toFixed(0)}%</b></span>
                <span className="inline-flex items-center gap-1"><span className="w-2.5 h-2.5 rounded-full bg-red-500" />Overdue <b>{overduePct.toFixed(0)}%</b></span>
                <span className="inline-flex items-center gap-1"><span className="w-2.5 h-2.5 rounded-full bg-amber-400" />Upcoming <b>{otherPct.toFixed(0)}%</b></span>
              </div>
            </div>
          </div>
          <div className={`${panel} flex flex-col lg:flex-1 lg:min-h-0`}>
            <PanelHead title="Monthly collection" icon={TrendingUp} t="indigo" action="Reports" onAction={() => navigate("/fees/reports")} />
            <div className="flex-none flex items-center gap-3 px-3 pt-2 text-[13px] text-gray-600 dark:text-gray-300">
              <span className="inline-flex items-center gap-1"><span className="w-2.5 h-2.5 rounded-sm bg-indigo-400" />Receivable</span>
              <span className="inline-flex items-center gap-1"><span className="w-2.5 h-2.5 rounded-sm bg-emerald-500" />Collected</span>
            </div>
            <div className="h-[220px] lg:h-auto lg:flex-1 lg:min-h-[140px] p-2">
              {barData.length ? (
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={barData} margin={{ top: 4, right: 4, left: -18, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e5e7eb" vertical={false} />
                    <XAxis dataKey="month" tick={{ fontSize: 10, fill: "#6b7280" }} axisLine={false} tickLine={false} interval="preserveStartEnd" />
                    <YAxis tick={{ fontSize: 10, fill: "#6b7280" }} axisLine={false} tickLine={false} tickFormatter={(x) => `₹${(x / 1000).toFixed(0)}k`} />
                    <Tooltip content={<ChartTip />} />
                    <Bar dataKey="Receivable" fill="#818cf8" radius={[3, 3, 0, 0]} maxBarSize={18} />
                    <Bar dataKey="Collected" fill="#10b981" radius={[3, 3, 0, 0]} maxBarSize={18} />
                  </BarChart>
                </ResponsiveContainer>
              ) : <Empty text={loading && !data ? "Loading..." : "No monthly data yet"} />}
            </div>
          </div>
        </div>

        {/* Column 3: recent payments + top defaulters */}
        <div className="flex flex-col gap-3 lg:min-h-0">
          <div className={`${panel} flex flex-col lg:flex-1 lg:min-h-0 max-h-[440px] lg:max-h-none`}>
            <PanelHead title="Recent payments" count={recent.length || undefined} icon={Receipt} t="green" action="All receipts" onAction={() => navigate("/fees/receipts")} />
            <div className="p-2 space-y-1 overflow-auto flex-1 min-h-0">
              {!recent.length ? (
                <Empty text={loading && !data ? "Loading..." : "No payments yet"} action={!loading ? "Collect Fee" : undefined} onAction={() => navigate("/fees/collection")} />
              ) : recent.map((r, i) => (
                <button key={`${r.receiptNo}-${i}`} onClick={() => navigate(`/fees/collection?student=${encodeURIComponent(r.studentName)}`)} title="Open this student's fees"
                  className="w-full flex items-center gap-2 rounded-lg border border-gray-200 dark:border-slate-700 px-2.5 py-1.5 text-left hover:bg-gray-50 dark:hover:bg-slate-700/50">
                  <span className="w-8 h-8 flex-none rounded-full flex items-center justify-center text-[13px] font-bold bg-green-100 text-green-700 dark:bg-green-500/15 dark:text-green-300">{(r.studentName || "?")[0]?.toUpperCase()}</span>
                  <div className="flex-1 min-w-0">
                    <p className="text-[15px] font-semibold truncate">{r.studentName}</p>
                    <p className="text-[13px] text-gray-500 dark:text-gray-400 truncate">{[r.className, r.method, r.receiptNo].filter(Boolean).join(" • ")}</p>
                  </div>
                  <div className="flex-none text-right">
                    <span className="block text-[15px] font-bold text-emerald-600 dark:text-emerald-400">{inr(r.amount)}</span>
                    <span className="block text-[11px] text-gray-500 dark:text-gray-400">{fmtDate(r.date)}</span>
                  </div>
                </button>
              ))}
            </div>
          </div>
          <div className={`${panel} flex flex-col flex-none max-h-[230px]`}>
            <PanelHead title="Top defaulters" count={classes.length || undefined} icon={AlertTriangle} t="red" action="Reminders" onAction={() => navigate("/fees/reminders")} />
            <div className="p-2 space-y-1 overflow-auto flex-1 min-h-0">
              {!classes.length ? <Empty ok={!!data} text={loading && !data ? "Loading..." : "No defaulters"} /> : classes.slice(0, 8).map((cls, i) => {
                const [lv, lc] = level(cls.outstanding);
                return (
                  <div key={cls.className + i} className="flex items-center gap-2 rounded-lg border border-gray-200 dark:border-slate-700 px-2.5 py-1.5">
                    <button onClick={() => navigate("/fees/reports")} className="flex-1 min-w-0 flex items-center gap-2 text-left">
                      <span className="w-6 h-6 flex-none rounded-full flex items-center justify-center text-[12px] font-bold bg-rose-100 text-rose-700 dark:bg-rose-500/15 dark:text-rose-300">{i + 1}</span>
                      <span className="min-w-0">
                        <span className="block text-[15px] font-semibold truncate">{cls.className}</span>
                        <span className={`inline-block text-[11px] font-semibold px-1.5 rounded-full ${lc}`}>{lv}</span>
                      </span>
                    </button>
                    <span className="text-[14px] font-bold text-red-600 dark:text-red-400 flex-none">{inr(cls.outstanding)}</span>
                    <button onClick={() => navigate("/fees/reminders")} className="flex-none inline-flex items-center gap-1 text-[13px] font-bold px-2.5 py-1 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white"><Bell className="w-3.5 h-3.5" />Remind</button>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </section>
    </DashRoot>
  );
}
