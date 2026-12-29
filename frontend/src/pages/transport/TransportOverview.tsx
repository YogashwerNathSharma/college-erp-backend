import { useCallback, useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import axios from "axios";
import toast from "react-hot-toast";
import {
  Bus, MapPin, Users, UserPlus, UsersRound, Route as RouteIcon, Wallet, IndianRupee, AlertTriangle, CheckCircle2,
  ChevronRight, RefreshCw, Phone, Link2, FileWarning, Navigation, Lightbulb, ClipboardCheck, Receipt,
} from "lucide-react";
import { API_BASE_URL } from "../../config/api";
import { useAcademicYear } from "../../context/AcademicYearContext";
import { DashRoot } from "../../components/dashboard-kit/DashboardKit";

//////////////////////////////////////////////////////
// TRANSPORT OVERVIEW — same look as Student / Teacher dashboard
// Data: GET /api/transport/overview (transport + transport fee, one call)
// Every card / row is clickable: it opens the tab or page where the work is done.
//////////////////////////////////////////////////////

type Tone = "orange" | "green" | "blue" | "red" | "purple" | "amber" | "teal" | "pink" | "indigo" | "cyan";
type Tab = "overview" | "assignments" | "routes" | "vehicles";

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
  orange: { card: "bg-gradient-to-br from-orange-100 via-orange-50 to-amber-50 border-orange-200 hover:border-orange-400 dark:from-orange-500/25 dark:via-slate-800 dark:to-slate-800 dark:border-orange-500/40", chip: "bg-gradient-to-br from-orange-500 to-amber-500" },
  green: { card: "bg-gradient-to-br from-emerald-100 via-emerald-50 to-lime-50 border-emerald-200 hover:border-emerald-400 dark:from-emerald-500/25 dark:via-slate-800 dark:to-slate-800 dark:border-emerald-500/40", chip: "bg-gradient-to-br from-emerald-500 to-green-600" },
  blue: { card: "bg-gradient-to-br from-sky-100 via-blue-50 to-indigo-50 border-blue-200 hover:border-blue-400 dark:from-blue-500/25 dark:via-slate-800 dark:to-slate-800 dark:border-blue-500/40", chip: "bg-gradient-to-br from-sky-500 to-blue-600" },
  red: { card: "bg-gradient-to-br from-rose-100 via-red-50 to-orange-50 border-rose-200 hover:border-rose-400 dark:from-rose-500/25 dark:via-slate-800 dark:to-slate-800 dark:border-rose-500/40", chip: "bg-gradient-to-br from-rose-500 to-red-600" },
  purple: { card: "bg-gradient-to-br from-violet-100 via-purple-50 to-fuchsia-50 border-violet-200 hover:border-violet-400 dark:from-violet-500/25 dark:via-slate-800 dark:to-slate-800 dark:border-violet-500/40", chip: "bg-gradient-to-br from-violet-500 to-purple-600" },
  amber: { card: "bg-gradient-to-br from-amber-100 via-yellow-50 to-orange-50 border-amber-200 hover:border-amber-400 dark:from-amber-500/25 dark:via-slate-800 dark:to-slate-800 dark:border-amber-500/40", chip: "bg-gradient-to-br from-amber-400 to-orange-500" },
  teal: { card: "bg-gradient-to-br from-teal-100 via-teal-50 to-cyan-50 border-teal-200 hover:border-teal-400 dark:from-teal-500/25 dark:via-slate-800 dark:to-slate-800 dark:border-teal-500/40", chip: "bg-gradient-to-br from-teal-500 to-emerald-600" },
  pink: { card: "bg-gradient-to-br from-pink-100 via-pink-50 to-rose-50 border-pink-200 hover:border-pink-400 dark:from-pink-500/25 dark:via-slate-800 dark:to-slate-800 dark:border-pink-500/40", chip: "bg-gradient-to-br from-pink-500 to-fuchsia-600" },
  indigo: { card: "bg-gradient-to-br from-indigo-100 via-indigo-50 to-violet-50 border-indigo-200 hover:border-indigo-400 dark:from-indigo-500/25 dark:via-slate-800 dark:to-slate-800 dark:border-indigo-500/40", chip: "bg-gradient-to-br from-indigo-500 to-violet-600" },
  cyan: { card: "bg-gradient-to-br from-cyan-100 via-cyan-50 to-sky-50 border-cyan-200 hover:border-cyan-400 dark:from-cyan-500/25 dark:via-slate-800 dark:to-slate-800 dark:border-cyan-500/40", chip: "bg-gradient-to-br from-cyan-500 to-sky-600" },
};

const panel = "bg-white dark:bg-slate-800 border border-gray-200 dark:border-slate-700 rounded-xl min-w-0 dash-panel";
const num = (n: any) => Number(n || 0).toLocaleString("en-IN");
const inr = (n: any) => "₹" + Math.round(Number(n || 0)).toLocaleString("en-IN");
const dShort = (d: any) => {
  if (!d) return "--";
  const x = new Date(d);
  return isNaN(x.getTime()) ? "--" : x.toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" });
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
      {action && <button onClick={onAction} className="mt-1 text-[13px] font-bold px-3 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-700 text-white">{action}</button>}
    </div>
  );
}

export interface TransportOverviewProps {
  refreshKey: number;
  onTab: (t: Tab, f?: { routeId?: string; search?: string }) => void;
  onAddStudent: () => void;
  onBulk: () => void;
  onAddRoute: () => void;
  onAddVehicle: () => void;
  onEditVehicle: (id: string) => void;
  onEditRoute: (id: string) => void;
  onChanged: () => void;
}

export default function TransportOverview(p: TransportOverviewProps) {
  const navigate = useNavigate();
  const { selectedAcademicYearId } = useAcademicYear() as any;
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [feeTab, setFeeTab] = useState<"due" | "link">("due");
  const [syncing, setSyncing] = useState<string | null>(null);
  const reqId = useRef(0);

  const load = useCallback(async (fresh = false) => {
    const id = ++reqId.current;
    setLoading(true);
    try {
      const res = await axios.get(`${API_BASE_URL}/api/transport/overview`, {
        params: { ...(selectedAcademicYearId ? { academicYearId: selectedAcademicYearId } : {}), ...(fresh ? { fresh: 1 } : {}) },
        headers: { Authorization: `Bearer ${localStorage.getItem("token")}` },
        timeout: 30000,
      });
      if (id !== reqId.current) return;
      if (res.data?.success === false) throw { response: { data: res.data } };
      setData(res.data?.data || null);
      setError("");
    } catch (e: any) {
      if (id !== reqId.current) return;
      setError(e?.response?.data?.message || e?.message || "Could not load transport dashboard");
    } finally {
      if (id === reqId.current) setLoading(false);
    }
  }, [selectedAcademicYearId]);
  // refreshKey changes after any save on other tabs → fresh data
  useEffect(() => { load(p.refreshKey > 0); }, [load, p.refreshKey]);

  const syncFee = async (row: any) => {
    setSyncing(row.assignmentId);
    try {
      const res = await axios.post(`${API_BASE_URL}/api/transport/assignments/${row.assignmentId}/sync-fee`, {}, { headers: { Authorization: `Bearer ${localStorage.getItem("token")}` } });
      const r = res.data?.data || {};
      if (r.success === false) toast.error(r.message || "Could not link fee"); else toast.success(r.message || "Transport fee linked");
      load(true); p.onChanged();
    } catch (e: any) {
      toast.error(e?.response?.data?.message || "Could not link fee");
    } finally { setSyncing(null); }
  };
  const collect = (row: any) => navigate(`/fees/collection?student=${encodeURIComponent(row.admissionNo || row.name)}`);

  // Transport staff never see fee information (fees belong to the accounts team)
  const noFee = (() => { try { return ["TRANSPORT_MANAGER", "DRIVER"].includes(String(JSON.parse(localStorage.getItem("user") || "{}")?.role || "").toUpperCase()); } catch { return false; } })();
  const c = data?.counts || {};
  const due: any[] = data?.due || [];
  const notLinked: any[] = data?.notLinked || [];
  const routes: any[] = data?.routes || [];
  const vehicles: any[] = data?.vehicles || [];
  const docVehicles = vehicles.filter((v) => v.docs?.length);
  const sk = <span className="inline-block w-16 h-6 rounded bg-gray-200 dark:bg-slate-700 animate-pulse" />;
  const v = (x: any) => (loading && !data ? sk : x);
  const collectPct = c.billed ? Math.round((c.collected / c.billed) * 100) : 0;
  const seatPct = c.seatsTotal ? Math.round((c.seatsUsed / c.seatsTotal) * 100) : 0;
  const feeList = feeTab === "due" ? due : notLinked;

  const tiles: { label: string; hint: string; icon: any; t: Tone; go: () => void; alert?: boolean }[] = [
    { label: "Give Transport", hint: "One student", icon: UserPlus, t: "orange", go: p.onAddStudent },
    { label: "Bulk Assign", hint: "Class to route", icon: UsersRound, t: "indigo", go: p.onBulk },
    { label: "Students", hint: `${num(c.students)} on bus`, icon: Users, t: "blue", go: () => p.onTab("assignments") },
    { label: "Routes & Stops", hint: `${num(c.routesTotal)} routes`, icon: RouteIcon, t: "purple", go: () => p.onTab("routes") },
    { label: "Vehicles", hint: c.expiredDocs ? `${c.expiredDocs} docs expired` : `${num(c.vehicles)} vehicles`, icon: Bus, t: "amber", go: () => p.onTab("vehicles"), alert: (c.expiredDocs || 0) > 0 },
    ...(noFee ? [] : [{ label: "Collect Fee", hint: "Fee collection", icon: Wallet, t: "green", go: () => navigate("/fees/collection") }]),
    ...(noFee ? [] : [{ label: "Due Fees", hint: c.dueStudents ? `${c.dueStudents} students due` : "Due list", icon: Receipt, t: "red", go: () => navigate("/fees/due"), alert: (c.dueStudents || 0) > 0 }]),
    { label: "Live Tracking", hint: "Bus on map", icon: Navigation, t: "teal", go: () => navigate("/transport/tracking") },
  ];

  const kpis: { label: string; value: any; sub: string; t: Tone; link: string; go: () => void }[] = [
    { label: "Students on transport", value: v(num(c.students)), sub: c.attendanceMarked ? `Today: ${c.attendancePresent} of ${c.attendanceMarked} marked present` : "This session", t: "blue", link: "List", go: () => p.onTab("assignments") },
    { label: "Routes", value: v(num(c.routes)), sub: `${num(c.stops)} stops • ${num(c.routesTotal - c.routes)} inactive`, t: "purple", link: "Routes", go: () => p.onTab("routes") },
    { label: "Seats used", value: v(`${num(c.seatsUsed)} / ${num(c.seatsTotal)}`), sub: c.overfull ? `${c.overfull} vehicle overfull!` : `${num(c.vehicles)} vehicles • ${seatPct}% full`, t: c.overfull ? "red" : "amber", link: "Vehicles", go: () => p.onTab("vehicles") },
    ...(noFee ? [] : [{ label: "Transport fee / month", value: v(inr(c.monthlyFee)), sub: c.monthExpected ? `This month: ${inr(c.monthCollected)} of ${inr(c.monthExpected)} received` : "Total of all students", t: "teal", link: "Collect", go: () => navigate("/fees/collection") }]),
    ...(noFee ? [] : [{ label: "Fee received (session)", value: v(inr(c.collected)), sub: c.billed ? `${collectPct}% of ${inr(c.billed)} billed` : "No transport fee billed yet", t: "green", link: "Reports", go: () => navigate("/fees/reports") }]),
    ...(noFee ? [] : [{ label: "Fee due till today", value: v(inr(c.dueTillToday)), sub: c.dueStudents ? `${c.dueStudents} students have to pay` : "Nobody has due", t: c.dueTillToday > 0 ? "red" : "green", link: "Due list", go: () => { setFeeTab("due"); document.getElementById("tr-fee-panel")?.scrollIntoView({ behavior: "smooth" }); } }]),
  ];

  const todo: { text: string; go: () => void }[] = [];
  if (!c.vehicles && data) todo.push({ text: "Add your first vehicle", go: p.onAddVehicle });
  if (!c.routesTotal && data) todo.push({ text: "Create a route with stops & fee", go: p.onAddRoute });
  if (c.routesTotal && c.vehicles && !c.students) todo.push({ text: "Give transport to students", go: p.onAddStudent });
  if (c.expiredDocs) todo.push({ text: `Renew ${c.expiredDocs} expired document${c.expiredDocs > 1 ? "s" : ""}`, go: () => document.getElementById("tr-doc-panel")?.scrollIntoView({ behavior: "smooth" }) });
  if (!noFee && c.dueStudents) todo.push({ text: `Collect ${inr(c.dueTillToday)} from ${c.dueStudents} student${c.dueStudents > 1 ? "s" : ""}`, go: () => { setFeeTab("due"); document.getElementById("tr-fee-panel")?.scrollIntoView({ behavior: "smooth" }); } });
  if (!noFee && c.notLinked) todo.push({ text: `Link fee for ${c.notLinked} student${c.notLinked > 1 ? "s" : ""}`, go: () => { setFeeTab("link"); document.getElementById("tr-fee-panel")?.scrollIntoView({ behavior: "smooth" }); } });
  if (c.overfull) todo.push({ text: `${c.overfull} vehicle${c.overfull > 1 ? "s are" : " is"} overfull`, go: () => p.onTab("vehicles") });

  return (
    <DashRoot className="flex flex-col gap-3 text-gray-900 dark:text-gray-100">
      {/* ═════ Quick actions ═════ */}
      <section className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-2">
        {tiles.map((a) => (
          <button key={a.label} onClick={a.go} title={`${a.label} — ${a.hint}`}
            className={`dash-tile group min-w-0 text-left p-2.5 rounded-xl border shadow-sm hover:shadow-lg hover:-translate-y-0.5 transition-all duration-200 ${tileStyle[a.t].card}`}>
            <div className="flex items-center gap-2 lg:flex-col lg:gap-1 lg:text-center">
              <span className={`w-9 h-9 flex-none rounded-xl flex items-center justify-center shadow-md group-hover:scale-110 transition-transform ${tileStyle[a.t].chip}`}><a.icon className="w-5 h-5 text-white" strokeWidth={2.3} /></span>
              <div className="min-w-0 lg:w-full">
                <p className="text-[15px] lg:text-[13px] font-bold leading-tight truncate text-gray-900 dark:text-white">{a.label}</p>
                <p className={`text-[13px] lg:text-[12px] truncate ${a.alert ? "text-red-600 dark:text-red-400 font-semibold" : "text-gray-600 dark:text-gray-300"}`}>
                  {a.alert && <span className="inline-block w-1.5 h-1.5 rounded-full bg-red-500 animate-pulse mr-1 align-middle" />}{a.hint}
                </p>
              </div>
            </div>
          </button>
        ))}
      </section>

      {error && (
        <div className="rounded-lg border border-red-300 dark:border-red-500/40 bg-red-50 dark:bg-red-500/10 text-red-700 dark:text-red-300 px-3 py-2 text-[15px] flex items-center justify-between gap-3">
          <span className="min-w-0 truncate" title={error}>{data ? "Update failed — showing last data. " : ""}{error}</span>
          <button onClick={() => load(true)} className="font-bold underline flex-none">Try again</button>
        </div>
      )}

      {/* ═════ What to do today ═════ */}
      {data && (
        <div className={`rounded-xl border px-3 py-2 flex items-center gap-2 flex-wrap text-[14px] ${todo.length ? "border-amber-300 bg-amber-50 dark:bg-amber-500/10 dark:border-amber-500/40" : "border-emerald-300 bg-emerald-50 dark:bg-emerald-500/10 dark:border-emerald-500/40"}`}>
          {todo.length ? <Lightbulb className="w-4 h-4 text-amber-600 flex-none" /> : <CheckCircle2 className="w-4 h-4 text-emerald-600 flex-none" />}
          <b className="flex-none">{todo.length ? "Please do:" : "All transport work is done 👍"}</b>
          {todo.map((x) => (
            <button key={x.text} onClick={x.go} className="inline-flex items-center gap-0.5 px-2 py-0.5 rounded-full bg-white dark:bg-slate-800 border border-amber-300 dark:border-amber-500/40 font-semibold text-amber-800 dark:text-amber-300 hover:bg-amber-100 dark:hover:bg-slate-700">
              {x.text}<ChevronRight className="w-3.5 h-3.5" />
            </button>
          ))}
          <button onClick={() => load(true)} className="ml-auto inline-flex items-center gap-1 text-[13px] font-semibold text-gray-600 dark:text-gray-300 hover:underline" title="Refresh">
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />Refresh
          </button>
        </div>
      )}

      {/* ═════ KPIs ═════ */}
      <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-2">
        {kpis.map((k) => (
          <button key={k.label} onClick={k.go} className={`dash-kpi relative min-w-0 text-left px-3 py-2.5 rounded-xl border overflow-hidden bg-gradient-to-br hover:shadow-md hover:-translate-y-px transition ${kpiTint[k.t]}`}>
            <span className={`absolute left-0 top-0 bottom-0 w-1 ${tone[k.t].bar}`} />
            <div className="flex items-center justify-between gap-2">
              <p className="text-[15px] font-semibold text-gray-600 dark:text-gray-300 truncate" title={k.label}>{k.label}</p>
              <span className={`text-[13px] font-bold flex items-center whitespace-nowrap ${tone[k.t].text}`}>{k.link}<ChevronRight className="w-3.5 h-3.5" /></span>
            </div>
            <p className={`text-2xl font-bold leading-tight ${k.t === "red" ? tone.red.text : "text-gray-900 dark:text-white"}`}>{k.value}</p>
            <p className="text-[13px] text-gray-500 dark:text-gray-400 truncate" title={k.sub}>{k.sub || "\u00A0"}</p>
          </button>
        ))}
      </section>

      {/* ═════ Work panels ═════ */}
      <section className="grid grid-cols-1 lg:grid-cols-3 gap-3">
        {/* Column 1: Transport fee */}
        {!noFee && (
        <div id="tr-fee-panel" className={`${panel} flex flex-col max-h-[460px]`}>
          <PanelHead title="Transport fee" icon={IndianRupee} t="green" action="Fee collection" onAction={() => navigate("/fees/collection")} />
          {c.billed > 0 && (
            <div className="flex-none px-3 pt-2">
              <div className="flex justify-between text-[12px] text-gray-600 dark:text-gray-300"><span>Received {inr(c.collected)}</span><span>Billed {inr(c.billed)}</span></div>
              <div className="h-2 mt-0.5 rounded-full bg-gray-100 dark:bg-slate-700 overflow-hidden"><div className="h-full bg-green-500" style={{ width: `${collectPct}%` }} /></div>
            </div>
          )}
          <div className="flex-none flex gap-1 px-2 pt-2 overflow-x-auto">
            {[{ id: "due" as const, label: "Fee due", n: due.length, icon: Receipt }, { id: "link" as const, label: "Fee not linked", n: notLinked.length, icon: Link2 }].map((x) => (
              <button key={x.id} onClick={() => setFeeTab(x.id)}
                className={`flex-none inline-flex items-center gap-1 h-8 px-2.5 rounded-lg text-[13px] font-semibold border ${feeTab === x.id ? "bg-green-600 border-green-600 text-white" : "border-gray-300 dark:border-slate-600 text-gray-700 dark:text-gray-200 hover:bg-gray-50 dark:hover:bg-slate-700"}`}>
                <x.icon className="w-3.5 h-3.5" />{x.label} ({x.n})
              </button>
            ))}
          </div>
          <p className="flex-none px-3 pt-1.5 text-[12px] text-gray-500 dark:text-gray-400">
            {feeTab === "due" ? "Transport fee due till today — press Collect to take the fee" : "Transport given, but fee is not in Fee Collection — press Link fee"}
          </p>
          <div className="p-2 space-y-1 overflow-auto flex-1 min-h-0">
            {!feeList.length ? (
              <Empty ok={!!c.students} text={loading && !data ? "Loading..." : !c.students ? "No student on transport yet" : feeTab === "due" ? "No transport fee is due" : "Fee of every student is linked"} action={!loading && !c.students ? "Give Transport" : undefined} onAction={p.onAddStudent} />
            ) : feeList.map((s: any) => (
              <div key={s.assignmentId} className="flex items-center gap-2 rounded-lg border border-gray-200 dark:border-slate-700 px-2.5 py-1.5">
                <button onClick={() => p.onTab("assignments", { search: s.name })} className="flex-1 min-w-0 text-left" title="Show in Students list">
                  <p className="text-[15px] font-semibold truncate">{s.name}</p>
                  <p className="text-[13px] text-gray-500 dark:text-gray-400 truncate">{[s.className, s.route].filter(Boolean).join(" • ")}</p>
                  {feeTab === "link" && <p className="text-[12px] text-amber-700 dark:text-amber-400 truncate">{s.reason}</p>}
                </button>
                {feeTab === "due" ? (
                  <>
                    <span className="flex-none text-right">
                      <b className="block text-[14px] text-red-600 dark:text-red-400">{inr(s.pending)}</b>
                      <span className="block text-[11px] text-gray-500">{s.months} installment{s.months > 1 ? "s" : ""}</span>
                    </span>
                    {s.phone && <a href={`tel:${s.phone}`} className="flex-none p-1.5 rounded text-blue-600 hover:bg-blue-50 dark:hover:bg-blue-500/10" title="Call parent"><Phone className="w-4 h-4" /></a>}
                    <button onClick={() => collect(s)} className="flex-none text-[13px] font-bold px-2.5 py-1 rounded-lg bg-green-600 hover:bg-green-700 text-white">Collect</button>
                  </>
                ) : (
                  <button disabled={syncing === s.assignmentId} onClick={() => syncFee(s)} className="flex-none text-[13px] font-bold px-2.5 py-1 rounded-lg bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white">{syncing === s.assignmentId ? "..." : "Link fee"}</button>
                )}
              </div>
            ))}
          </div>
        </div>
        )}

        {/* Column 2: Routes */}
        <div className={`${panel} flex flex-col max-h-[460px]`}>
          <PanelHead title="Route-wise" count={routes.length} icon={MapPin} t="purple" action="Add route" onAction={p.onAddRoute} />
          <div className="p-2 space-y-1 overflow-auto flex-1 min-h-0">
            {!routes.length ? <Empty text={loading && !data ? "Loading..." : "No route yet"} action={!loading ? "Create route" : undefined} onAction={p.onAddRoute} /> : routes.map((r) => {
              const pct = r.seats ? Math.min(100, Math.round((r.students / r.seats) * 100)) : 0;
              return (
                <div key={r.id} className={`rounded-lg border px-2.5 py-1.5 ${r.status === "ACTIVE" ? "border-gray-200 dark:border-slate-700" : "border-dashed border-gray-300 dark:border-slate-600 opacity-70"}`}>
                  <div className="flex items-center gap-2">
                    <button onClick={() => p.onTab("assignments", { routeId: r.id })} className="flex-1 min-w-0 text-left" title="Students of this route">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[15px] font-semibold truncate">{r.name}{r.status !== "ACTIVE" && <span className="ml-1 text-[11px] text-gray-500">(inactive)</span>}</span>
                        <span className="text-[13px] whitespace-nowrap"><b>{r.students}</b> <span className="text-gray-500">students</span></span>
                      </div>
                      <p className="text-[12px] text-gray-500 dark:text-gray-400 truncate">{r.from} → {r.to} • {r.stops} stops{noFee ? "" : ` • ${inr(r.fee)}/month`}</p>
                      {r.seats > 0 && <div className="h-1.5 mt-1 rounded-full bg-gray-100 dark:bg-slate-700 overflow-hidden"><div className={`h-full ${pct >= 100 ? "bg-red-500" : "bg-violet-500"}`} style={{ width: `${pct}%` }} /></div>}
                      <p className="text-[12px] mt-0.5">
                        {!noFee && <span className="text-teal-700 dark:text-teal-400 font-semibold">{inr(r.monthly)}/month</span>}
                        {!noFee && r.pending > 0 && <span className="text-red-600 dark:text-red-400 font-semibold"> • {inr(r.pending)} due</span>}
                      </p>
                    </button>
                    <button onClick={() => p.onEditRoute(r.id)} className="flex-none text-[12px] font-bold px-2 py-1 rounded-lg border border-gray-300 dark:border-slate-600 hover:bg-gray-50 dark:hover:bg-slate-700">Edit</button>
                  </div>
                </div>
              );
            })}
          </div>
          <p className="flex-none px-3 py-1.5 border-t border-gray-200 dark:border-slate-700 text-[12px] text-gray-500 dark:text-gray-400">Click a route = its students • bar = seats filled</p>
        </div>

        {/* Column 3: Vehicles + documents */}
        <div id="tr-doc-panel" className={`${panel} flex flex-col max-h-[460px]`}>
          <PanelHead title="Vehicles & documents" count={docVehicles.length ? `${docVehicles.length} need action` : vehicles.length} icon={docVehicles.length ? FileWarning : Bus} t={docVehicles.length ? "red" : "amber"} action="Add vehicle" onAction={p.onAddVehicle} />
          <div className="p-2 space-y-1 overflow-auto flex-1 min-h-0">
            {!vehicles.length ? <Empty text={loading && !data ? "Loading..." : "No vehicle yet"} action={!loading ? "Add vehicle" : undefined} onAction={p.onAddVehicle} /> :
              [...vehicles].sort((a, b) => (b.docs?.length || 0) - (a.docs?.length || 0)).map((x) => {
                const full = x.capacity && x.used > x.capacity;
                return (
                  <div key={x.id} className={`rounded-lg border px-2.5 py-1.5 ${x.docs?.some((d: any) => d.left < 0) ? "border-red-300 bg-red-50/60 dark:border-red-500/40 dark:bg-red-500/10" : x.docs?.length ? "border-amber-300 bg-amber-50/60 dark:border-amber-500/40 dark:bg-amber-500/10" : "border-gray-200 dark:border-slate-700"}`}>
                    <div className="flex items-center gap-2">
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[15px] font-bold truncate">{x.vehicleNo} <span className="text-[12px] font-normal text-gray-500">{x.type}</span></span>
                          <span className={`text-[13px] whitespace-nowrap font-semibold ${full ? "text-red-600" : "text-gray-700 dark:text-gray-200"}`}>{x.used}/{x.capacity} seats</span>
                        </div>
                        <p className="text-[12px] text-gray-500 dark:text-gray-400 truncate">{x.driverName}{x.status !== "ACTIVE" ? ` • ${x.status}` : ""}</p>
                        {x.docs?.length > 0 && (
                          <div className="flex flex-wrap gap-1 mt-1">
                            {x.docs.map((d: any) => (
                              <span key={d.name} className={`text-[11px] font-semibold px-1.5 py-0.5 rounded ${d.left < 0 ? "bg-red-600 text-white" : "bg-amber-200 text-amber-900 dark:bg-amber-500/30 dark:text-amber-200"}`} title={dShort(d.date)}>
                                <AlertTriangle className="inline w-3 h-3 -mt-0.5 mr-0.5" />{d.name}: {d.left < 0 ? `expired ${dShort(d.date)}` : `${d.left} days left`}
                              </span>
                            ))}
                          </div>
                        )}
                      </div>
                      {x.driverPhone && <a href={`tel:${x.driverPhone}`} className="flex-none p-1.5 rounded text-blue-600 hover:bg-blue-50 dark:hover:bg-blue-500/10" title="Call driver"><Phone className="w-4 h-4" /></a>}
                      <button onClick={() => p.onEditVehicle(x.id)} className={`flex-none text-[12px] font-bold px-2 py-1 rounded-lg ${x.docs?.length ? "bg-red-600 hover:bg-red-700 text-white" : "border border-gray-300 dark:border-slate-600 hover:bg-gray-50 dark:hover:bg-slate-700"}`}>{x.docs?.length ? "Renew" : "Edit"}</button>
                    </div>
                  </div>
                );
              })}
          </div>
          <p className="flex-none px-3 py-1.5 border-t border-gray-200 dark:border-slate-700 text-[12px] text-gray-500 dark:text-gray-400 flex items-center gap-1">
            <ClipboardCheck className="w-3.5 h-3.5" /> Renew = open vehicle and update Insurance / Fitness / Permit date
          </p>
        </div>
      </section>
    </DashRoot>
  );
}
