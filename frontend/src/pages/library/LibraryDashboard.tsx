import { useCallback, useEffect, useRef, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import axios from "axios";
import toast from "react-hot-toast";
import {
  BookOpen, BookPlus, BookUp, BookDown, Users, UserPlus, AlertTriangle, CheckCircle2, ChevronRight, RefreshCw,
  Search, X, Pencil, Trash2, Clock, IndianRupee, Library, Settings, History, TrendingUp, Phone, RotateCcw, Ban, Lightbulb, Layers,
} from "lucide-react";
import { API_BASE_URL } from "../../config/api";
import { DashRoot } from "../../components/dashboard-kit/DashboardKit";

//////////////////////////////////////////////////////
// 📚 LIBRARY — one page: Overview dashboard + Issue & Return + Books + Members
// Same look as Student / Teacher / Transport dashboards.
// All numbers come from GET /api/library/overview (nothing hard-coded).
// Books are issued straight to a student / teacher — library member is created automatically.
//////////////////////////////////////////////////////

const api = axios.create({ baseURL: `${API_BASE_URL}/api/library` });
api.interceptors.request.use((cfg) => {
  const t = localStorage.getItem("token");
  if (t) cfg.headers.Authorization = `Bearer ${t}`;
  return cfg;
});
const errMsg = (e: any, f: string) => e?.response?.data?.message || f;

type Tab = "overview" | "issues" | "books" | "members";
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
const inputCls = "w-full h-10 px-3 border border-gray-300 dark:border-slate-600 rounded-lg bg-white dark:bg-slate-700 text-[15px] text-gray-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-400";
const labelCls = "block text-[13px] font-semibold text-gray-600 dark:text-gray-300 mb-1";
const btnPrimary = "inline-flex items-center justify-center gap-1.5 h-10 px-4 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-[15px] font-semibold disabled:opacity-50";
const btnGhost = "inline-flex items-center justify-center gap-1.5 h-10 px-3 rounded-lg border border-gray-300 dark:border-slate-600 bg-white dark:bg-slate-800 text-[15px] font-semibold text-gray-700 dark:text-gray-200 hover:bg-gray-50 dark:hover:bg-slate-700";
const num = (n: any) => Number(n || 0).toLocaleString("en-IN");
const inr = (n: any) => "₹" + Math.round(Number(n || 0)).toLocaleString("en-IN");
const dShort = (d: any) => { if (!d) return "--"; const x = new Date(d); return isNaN(x.getTime()) ? "--" : x.toLocaleDateString("en-IN", { day: "2-digit", month: "short" }); };
const CAT_COLORS = ["bg-indigo-500", "bg-emerald-500", "bg-amber-500", "bg-sky-500", "bg-pink-500", "bg-violet-500", "bg-teal-500", "bg-orange-500"];

function PanelHead({ title, count, action, onAction, icon: Icon, t }: { title: string; count?: number | string; action?: string; onAction?: () => void; icon: any; t: Tone }) {
  return (
    <div className="flex items-center justify-between gap-2 px-3 py-2 border-b border-gray-200 dark:border-slate-700 flex-none">
      <h2 className="flex items-center gap-2 text-[15px] font-bold text-gray-900 dark:text-white min-w-0">
        <Icon className={`w-4 h-4 flex-none ${tone[t].icon}`} /><span className="truncate">{title}</span>
        {count !== undefined && <span className="text-[13px] font-semibold px-1.5 rounded-full bg-gray-100 dark:bg-slate-700 text-gray-600 dark:text-gray-300">{count}</span>}
      </h2>
      {action && <button onClick={onAction} className="flex items-center gap-0.5 text-[13px] font-semibold text-blue-600 dark:text-blue-400 hover:underline whitespace-nowrap">{action} <ChevronRight className="w-3.5 h-3.5" /></button>}
    </div>
  );
}
function Empty({ text, ok, action, onAction }: { text: string; ok?: boolean; action?: string; onAction?: () => void }) {
  return (
    <div className="min-h-[90px] flex flex-col items-center justify-center gap-1.5 text-[15px] text-gray-500 dark:text-gray-400 p-3 text-center">
      {ok && <CheckCircle2 className="w-6 h-6 text-green-500" />}{text}
      {action && <button onClick={onAction} className="mt-1 text-[13px] font-bold px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white">{action}</button>}
    </div>
  );
}
function Modal({ title, onClose, children }: { title: string; onClose: () => void; children: any }) {
  return (
    <div className="fixed inset-0 z-50 bg-black/40 flex items-start justify-center overflow-y-auto p-2 sm:p-8" onClick={onClose}>
      <div className={`${panel} w-full max-w-xl shadow-xl`} onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between px-4 py-3 border-b border-gray-200 dark:border-slate-700">
          <h3 className="text-[16px] font-bold text-gray-900 dark:text-white">{title}</h3>
          <button onClick={onClose} className="p-1.5 rounded hover:bg-gray-100 dark:hover:bg-slate-700" aria-label="Close"><X className="w-5 h-5" /></button>
        </div>
        <div className="p-4">{children}</div>
      </div>
    </div>
  );
}
const statusChip = (s: string) => {
  const m: Record<string, string> = {
    ISSUED: "bg-blue-100 text-blue-800 dark:bg-blue-500/15 dark:text-blue-300",
    OVERDUE: "bg-red-100 text-red-800 dark:bg-red-500/15 dark:text-red-300",
    RETURNED: "bg-green-100 text-green-800 dark:bg-green-500/15 dark:text-green-300",
    LOST: "bg-gray-200 text-gray-800 dark:bg-slate-600 dark:text-gray-200",
  };
  const label: Record<string, string> = { ISSUED: "Issued", OVERDUE: "Late", RETURNED: "Returned", LOST: "Lost" };
  return <span className={`text-[12px] font-bold px-2 py-0.5 rounded-full ${m[s] || m.ISSUED}`}>{label[s] || s}</span>;
};

export default function LibraryDashboard() {
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const tab = (params.get("tab") as Tab) || "overview";
  const setTab = (t: Tab, extra: Record<string, string> = {}) => {
    const p = new URLSearchParams(); p.set("tab", t);
    Object.entries(extra).forEach(([k, v]) => v && p.set(k, v));
    setParams(p, { replace: true });
  };

  // ── overview ──
  const [ov, setOv] = useState<any>(null);
  const [ovLoading, setOvLoading] = useState(true);
  const [ovError, setOvError] = useState("");
  const [panelTab, setPanelTab] = useState<"overdue" | "today" | "fine">("overdue");
  const reqId = useRef(0);
  const loadOv = useCallback(async () => {
    const id = ++reqId.current; setOvLoading(true);
    try {
      const r = await api.get("/overview");
      if (id !== reqId.current) return;
      setOv(r.data?.data || null); setOvError("");
    } catch (e: any) { if (id === reqId.current) setOvError(errMsg(e, "Could not load library dashboard")); }
    finally { if (id === reqId.current) setOvLoading(false); }
  }, []);
  useEffect(() => { loadOv(); }, [loadOv]);

  // ── shared lists ──
  const [categories, setCategories] = useState<any[]>([]);
  const loadCats = async () => { try { const r = await api.get("/categories"); setCategories(r.data?.data || []); } catch {} };
  useEffect(() => { loadCats(); }, []);
  const [tick, setTick] = useState(0); // bump after any change → lists reload
  const changed = () => { setTick((x) => x + 1); loadOv(); };

  // ── modals ──
  const [issueOpen, setIssueOpen] = useState<{ book?: any } | null>(null);
  const [returnRow, setReturnRow] = useState<any>(null);
  const [bookForm, setBookForm] = useState<any>(null);
  const [memberForm, setMemberForm] = useState<any>(null);
  const [settingsOpen, setSettingsOpen] = useState(false);

  const c = ov?.counts || {};
  const st = ov?.settings || {};
  const sk = <span className="inline-block w-16 h-6 rounded bg-gray-200 dark:bg-slate-700 animate-pulse" />;
  const v = (x: any) => (ovLoading && !ov ? sk : x);

  const tabs: { id: Tab; label: string; count?: number }[] = [
    { id: "overview", label: "Overview" },
    { id: "issues", label: "Issue & Return", count: c.issuedNow },
    { id: "books", label: "Books", count: c.titles },
    { id: "members", label: "Members", count: c.members },
  ];

  return (
    <DashRoot className="flex flex-col gap-3 text-gray-900 dark:text-gray-100">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 className="text-xl font-bold flex items-center gap-2"><Library className="w-5 h-5 text-indigo-600" /> Library</h1>
          <p className="text-[13px] text-gray-500 dark:text-gray-400">Issue a book to any student or teacher in 2 steps — late fine is calculated automatically ({inr(st.finePerDay)}/day after {st.issueDurationDays || "--"} days)</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button onClick={() => { loadOv(); setTick((x) => x + 1); }} className={btnGhost}><RefreshCw className={`w-4 h-4 ${ovLoading ? "animate-spin" : ""}`} /> Refresh</button>
          <button onClick={() => setSettingsOpen(true)} className={btnGhost}><Settings className="w-4 h-4" /> Rules</button>
          <button onClick={() => setIssueOpen({})} className={btnPrimary}><BookUp className="w-4 h-4" /> Issue Book</button>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex gap-1 border-b border-gray-200 dark:border-slate-700 overflow-x-auto">
        {tabs.map((t) => (
          <button key={t.id} onClick={() => setTab(t.id)} className={`px-3 py-2 text-[15px] font-semibold whitespace-nowrap border-b-2 -mb-px ${tab === t.id ? "border-indigo-600 text-indigo-700 dark:text-indigo-400" : "border-transparent text-gray-500 hover:text-gray-800 dark:hover:text-gray-200"}`}>
            {t.label}{t.count !== undefined && <span className="ml-1 text-[12px] px-1.5 py-0.5 rounded-full bg-gray-100 dark:bg-slate-700">{num(t.count)}</span>}
          </button>
        ))}
      </div>

      {ovError && (
        <div className="rounded-lg border border-red-300 dark:border-red-500/40 bg-red-50 dark:bg-red-500/10 text-red-700 dark:text-red-300 px-3 py-2 text-[15px] flex items-center justify-between gap-3">
          <span className="min-w-0 truncate" title={ovError}>{ov ? "Update failed — showing last data. " : ""}{ovError}</span>
          <button onClick={loadOv} className="font-bold underline flex-none">Try again</button>
        </div>
      )}

      {tab === "overview" && (
        <Overview ov={ov} c={c} v={v} loading={ovLoading} panelTab={panelTab} setPanelTab={setPanelTab}
          onTab={setTab} onIssue={(book?: any) => setIssueOpen({ book })} onReturn={setReturnRow}
          onAddBook={() => setBookForm({})} onAddMember={() => setMemberForm({})} onChanged={changed} navigate={navigate} />
      )}
      {tab === "issues" && <IssuesTab tick={tick} initialStatus={params.get("status") || "open"} initialSearch={params.get("q") || ""} onReturn={setReturnRow} onIssue={() => setIssueOpen({})} onChanged={changed} />}
      {tab === "books" && <BooksTab tick={tick} categories={categories} initialFilter={params.get("filter") || ""} onIssue={(b) => setIssueOpen({ book: b })} onEdit={(b) => setBookForm(b)} onAdd={() => setBookForm({})} onChanged={changed} />}
      {tab === "members" && <MembersTab tick={tick} onAdd={() => setMemberForm({})} onEdit={(m) => setMemberForm(m)} onHistory={(m) => setTab("issues", { status: "all", q: m.membershipId })} onChanged={changed} />}

      {issueOpen && <IssueModal preset={issueOpen.book} st={st} onClose={() => setIssueOpen(null)} onDone={() => { setIssueOpen(null); changed(); }} />}
      {returnRow && <ReturnModal row={returnRow} st={st} onClose={() => setReturnRow(null)} onDone={() => { setReturnRow(null); changed(); }} />}
      {bookForm && <BookModal book={bookForm} categories={categories} reloadCats={loadCats} onClose={() => setBookForm(null)} onDone={() => { setBookForm(null); changed(); }} />}
      {memberForm && <MemberModal member={memberForm} onClose={() => setMemberForm(null)} onDone={() => { setMemberForm(null); changed(); }} />}
      {settingsOpen && <SettingsModal onClose={() => setSettingsOpen(false)} onDone={() => { setSettingsOpen(false); loadOv(); }} />}
    </DashRoot>
  );
}

// ═══════════════════════ OVERVIEW ═══════════════════════
function Overview({ ov, c, v, loading, panelTab, setPanelTab, onTab, onIssue, onReturn, onAddBook, onAddMember, onChanged, navigate }: any) {
  const overdue: any[] = ov?.overdue || [];
  const today: any[] = ov?.dueToday || [];
  const fines: any[] = ov?.finePending || [];
  const list = panelTab === "overdue" ? overdue : panelTab === "today" ? today : fines;
  const recent: any[] = ov?.recent || [];
  const popular: any[] = ov?.popular || [];
  const cats: any[] = ov?.categories || [];
  const catTotal = cats.reduce((s, x) => s + x.copies, 0) || 1;
  const trend: any[] = ov?.trend || [];
  const tMax = Math.max(1, ...trend.map((x) => Math.max(x.issued, x.returned)));
  const usePct = c.copies ? Math.round(((c.copies - c.available) / c.copies) * 100) : 0;

  const renew = async (r: any) => {
    try { await api.post(`/renew/${r.id}`); toast.success(`Renewed — ${r.title}`); onChanged(); }
    catch (e: any) { toast.error(errMsg(e, "Could not renew")); }
  };
  const finePaid = async (r: any) => {
    if (!window.confirm(`Mark fine ${inr(r.fine)} of ${r.memberName} as PAID?`)) return;
    try { await api.post(`/fine/${r.id}/paid`); toast.success("Fine marked as paid"); onChanged(); }
    catch (e: any) { toast.error(errMsg(e, "Could not update fine")); }
  };

  const tiles: { label: string; hint: string; icon: any; t: Tone; go: () => void; alert?: boolean }[] = [
    { label: "Issue Book", hint: "To student / teacher", icon: BookUp, t: "indigo", go: () => onIssue() },
    { label: "Return Book", hint: `${num(c.issuedNow)} with readers`, icon: BookDown, t: "green", go: () => onTab("issues", { status: "open" }) },
    { label: "Late Books", hint: c.overdue ? `${c.overdue} are late` : "None late", icon: AlertTriangle, t: "red", go: () => onTab("issues", { status: "overdue" }), alert: (c.overdue || 0) > 0 },
    { label: "Add Book", hint: "New title / copies", icon: BookPlus, t: "blue", go: onAddBook },
    { label: "All Books", hint: `${num(c.titles)} titles`, icon: BookOpen, t: "purple", go: () => onTab("books") },
    { label: "Members", hint: `${num(c.members)} members`, icon: Users, t: "teal", go: () => onTab("members") },
    { label: "Fine", hint: c.finePendingCount ? `${inr(c.finePendingAmount)} to collect` : "No pending fine", icon: IndianRupee, t: "amber", go: () => onTab("issues", { status: "fine" }), alert: (c.finePendingCount || 0) > 0 },
    { label: "Add Member", hint: "Staff / others", icon: UserPlus, t: "pink", go: onAddMember },
  ];
  const kpis: { label: string; value: any; sub: string; t: Tone; link: string; go: () => void }[] = [
    { label: "Books", value: v(num(c.copies)), sub: `${num(c.titles)} titles • ${num(c.categories)} categories${c.newThisMonth ? ` • ${c.newThisMonth} new` : ""}`, t: "blue", link: "Books", go: () => onTab("books") },
    { label: "On the shelf", value: v(num(c.available)), sub: c.outOfStock ? `${c.outOfStock} titles have 0 copies left` : `${usePct}% of copies are issued`, t: c.outOfStock ? "amber" : "green", link: "Available", go: () => onTab("books", { filter: c.outOfStock ? "out" : "available" }) },
    { label: "With readers", value: v(num(c.issuedNow)), sub: `Today: ${num(c.issuedToday)} issued • ${num(c.returnedToday)} returned`, t: "indigo", link: "List", go: () => onTab("issues", { status: "open" }) },
    { label: "Late returns", value: v(num(c.overdue)), sub: c.overdue ? `Fine so far ${inr(c.fineRunning)}` : c.dueToday ? `${c.dueToday} due back today` : "Nobody is late", t: c.overdue ? "red" : "teal", link: "Late", go: () => onTab("issues", { status: "overdue" }) },
    { label: "Fine to collect", value: v(inr(c.finePendingAmount)), sub: c.finePendingCount ? `${c.finePendingCount} readers • collected ${inr(c.fineCollected)}` : `Collected so far ${inr(c.fineCollected)}`, t: c.finePendingAmount ? "red" : "green", link: "Fine", go: () => onTab("issues", { status: "fine" }) },
    { label: "Members", value: v(num(c.members)), sub: `${num(c.studentMembers)} students • ${num(c.teacherMembers)} teachers${c.lost ? ` • ${c.lost} books lost` : ""}`, t: "purple", link: "Members", go: () => onTab("members") },
  ];
  const todo: { text: string; go: () => void }[] = [];
  if (ov && !c.titles) todo.push({ text: "Add your first book", go: onAddBook });
  if (c.overdue) todo.push({ text: `Call ${c.overdue} late reader${c.overdue > 1 ? "s" : ""}`, go: () => setPanelTab("overdue") });
  if (c.dueToday) todo.push({ text: `${c.dueToday} book${c.dueToday > 1 ? "s" : ""} due back today`, go: () => setPanelTab("today") });
  if (c.finePendingCount) todo.push({ text: `Collect fine ${inr(c.finePendingAmount)}`, go: () => setPanelTab("fine") });
  if (c.outOfStock) todo.push({ text: `${c.outOfStock} title${c.outOfStock > 1 ? "s" : ""} out of stock`, go: () => onTab("books", { filter: "out" }) });

  return (
    <div className="flex flex-col gap-3">
      <section className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-2">
        {tiles.map((a) => (
          <button key={a.label} onClick={a.go} title={`${a.label} — ${a.hint}`} className={`dash-tile group min-w-0 text-left p-2.5 rounded-xl border shadow-sm hover:shadow-lg hover:-translate-y-0.5 transition-all duration-200 ${tileStyle[a.t].card}`}>
            <div className="flex items-center gap-2 lg:flex-col lg:gap-1 lg:text-center">
              <span className={`w-9 h-9 flex-none rounded-xl flex items-center justify-center shadow-md group-hover:scale-110 transition-transform ${tileStyle[a.t].chip}`}><a.icon className="w-5 h-5 text-white" strokeWidth={2.3} /></span>
              <div className="min-w-0 lg:w-full">
                <p className="text-[15px] lg:text-[13px] font-bold leading-tight truncate text-gray-900 dark:text-white">{a.label}</p>
                <p className={`text-[13px] lg:text-[12px] truncate ${a.alert ? "text-red-600 dark:text-red-400 font-semibold" : "text-gray-600 dark:text-gray-300"}`}>{a.alert && <span className="inline-block w-1.5 h-1.5 rounded-full bg-red-500 animate-pulse mr-1 align-middle" />}{a.hint}</p>
              </div>
            </div>
          </button>
        ))}
      </section>

      {ov && (
        <div className={`rounded-xl border px-3 py-2 flex items-center gap-2 flex-wrap text-[14px] ${todo.length ? "border-amber-300 bg-amber-50 dark:bg-amber-500/10 dark:border-amber-500/40" : "border-emerald-300 bg-emerald-50 dark:bg-emerald-500/10 dark:border-emerald-500/40"}`}>
          {todo.length ? <Lightbulb className="w-4 h-4 text-amber-600 flex-none" /> : <CheckCircle2 className="w-4 h-4 text-emerald-600 flex-none" />}
          <b className="flex-none">{todo.length ? "Please do:" : "All library work is done 👍"}</b>
          {todo.map((x) => <button key={x.text} onClick={x.go} className="inline-flex items-center gap-0.5 px-2 py-0.5 rounded-full bg-white dark:bg-slate-800 border border-amber-300 dark:border-amber-500/40 font-semibold text-amber-800 dark:text-amber-300 hover:bg-amber-100 dark:hover:bg-slate-700">{x.text}<ChevronRight className="w-3.5 h-3.5" /></button>)}
        </div>
      )}

      <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-2">
        {kpis.map((k) => (
          <button key={k.label} onClick={k.go} className={`dash-kpi relative min-w-0 text-left px-3 py-2.5 rounded-xl border overflow-hidden bg-gradient-to-br hover:shadow-md hover:-translate-y-px transition ${kpiTint[k.t]}`}>
            <span className={`absolute left-0 top-0 bottom-0 w-1 ${tone[k.t].bar}`} />
            <div className="flex items-center justify-between gap-2">
              <p className="text-[15px] font-semibold text-gray-600 dark:text-gray-300 truncate">{k.label}</p>
              <span className={`text-[13px] font-bold flex items-center whitespace-nowrap ${tone[k.t].text}`}>{k.link}<ChevronRight className="w-3.5 h-3.5" /></span>
            </div>
            <p className={`text-2xl font-bold leading-tight ${k.t === "red" ? tone.red.text : "text-gray-900 dark:text-white"}`}>{k.value}</p>
            <p className="text-[13px] text-gray-500 dark:text-gray-400 truncate" title={k.sub}>{k.sub}</p>
          </button>
        ))}
      </section>

      <section className="grid grid-cols-1 lg:grid-cols-3 gap-3">
        {/* Column 1: needs attention */}
        <div className={`${panel} flex flex-col max-h-[480px]`}>
          <PanelHead title="Needs your attention" count={overdue.length + today.length + fines.length} icon={AlertTriangle} t="red" action="All issues" onAction={() => onTab("issues")} />
          <div className="flex-none flex gap-1 px-2 pt-2 overflow-x-auto">
            {[{ id: "overdue", label: "Late", n: overdue.length, icon: AlertTriangle }, { id: "today", label: "Due today", n: today.length, icon: Clock }, { id: "fine", label: "Fine pending", n: fines.length, icon: IndianRupee }].map((x: any) => (
              <button key={x.id} onClick={() => setPanelTab(x.id)} className={`flex-none inline-flex items-center gap-1 h-8 px-2.5 rounded-lg text-[13px] font-semibold border ${panelTab === x.id ? "bg-red-600 border-red-600 text-white" : "border-gray-300 dark:border-slate-600 text-gray-700 dark:text-gray-200 hover:bg-gray-50 dark:hover:bg-slate-700"}`}><x.icon className="w-3.5 h-3.5" />{x.label} ({x.n})</button>
            ))}
          </div>
          <p className="flex-none px-3 pt-1.5 text-[12px] text-gray-500 dark:text-gray-400">{panelTab === "overdue" ? "Book not returned on time — press Return when the book comes back" : panelTab === "today" ? "These books should come back today" : "Book returned / lost, fine not paid yet — press Paid after taking the money"}</p>
          <div className="p-2 space-y-1 overflow-auto flex-1 min-h-0">
            {!list.length ? <Empty ok={!!c.titles} text={loading && !ov ? "Loading..." : panelTab === "overdue" ? "No late books" : panelTab === "today" ? "Nothing due today" : "No pending fine"} /> : list.map((r: any) => (
              <div key={r.id} className="flex items-center gap-2 rounded-lg border border-gray-200 dark:border-slate-700 px-2.5 py-1.5">
                <div className="flex-1 min-w-0">
                  <p className="text-[15px] font-semibold truncate">{r.title}</p>
                  <p className="text-[13px] text-gray-500 dark:text-gray-400 truncate">{r.memberName}{r.className ? ` • ${r.className}` : ""} • due {dShort(r.dueDate)}</p>
                </div>
                {panelTab === "overdue" && <span className="flex-none text-right"><b className="block text-[13px] text-red-600 dark:text-red-400">{r.lateDays}d late</b><span className="block text-[11px] text-gray-500">{inr(r.fine)}</span></span>}
                {r.phone && panelTab !== "fine" && <a href={`tel:${r.phone}`} className="flex-none p-1.5 rounded text-blue-600 hover:bg-blue-50 dark:hover:bg-blue-500/10" title="Call"><Phone className="w-4 h-4" /></a>}
                {panelTab === "today" && <button onClick={() => renew(r)} className="flex-none text-[13px] font-bold px-2 py-1 rounded-lg border border-gray-300 dark:border-slate-600 hover:bg-gray-50 dark:hover:bg-slate-700">Renew</button>}
                {panelTab !== "fine" && <button onClick={() => onReturn(r)} className="flex-none text-[13px] font-bold px-2.5 py-1 rounded-lg bg-green-600 hover:bg-green-700 text-white">Return</button>}
                {panelTab === "fine" && <><b className="flex-none text-[14px] text-red-600 dark:text-red-400">{inr(r.fine)}</b><button onClick={() => finePaid(r)} className="flex-none text-[13px] font-bold px-2.5 py-1 rounded-lg bg-green-600 hover:bg-green-700 text-white">Paid</button></>}
              </div>
            ))}
          </div>
        </div>

        {/* Column 2: popular + categories */}
        <div className="flex flex-col gap-3">
          <div className={`${panel} flex flex-col max-h-[300px]`}>
            <PanelHead title="Most read (6 months)" icon={TrendingUp} t="purple" action="Books" onAction={() => onTab("books")} />
            <div className="p-2 space-y-1 overflow-auto flex-1 min-h-0">
              {!popular.length ? <Empty text={loading && !ov ? "Loading..." : "No book issued yet"} action={ov && c.titles ? "Issue first book" : undefined} onAction={() => onIssue()} /> : popular.map((b, i) => (
                <div key={b.id} className="flex items-center gap-2 px-1.5 py-1">
                  <span className="w-6 h-6 flex-none rounded-full bg-violet-100 dark:bg-violet-500/15 text-violet-700 dark:text-violet-300 text-[12px] font-bold flex items-center justify-center">{i + 1}</span>
                  <div className="flex-1 min-w-0"><p className="text-[14px] font-semibold truncate">{b.title}</p><p className="text-[12px] text-gray-500 truncate">{b.author}</p></div>
                  <span className="flex-none text-[12px] text-gray-600 dark:text-gray-300 whitespace-nowrap"><b>{b.count}</b> times</span>
                  <button disabled={b.available <= 0} onClick={() => onIssue({ id: b.id, title: b.title, author: b.author, availableCopies: b.available })} className="flex-none text-[12px] font-bold px-2 py-1 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white disabled:bg-gray-300 disabled:dark:bg-slate-600" title={b.available > 0 ? "Issue" : "No copy on shelf"}>{b.available > 0 ? "Issue" : "Out"}</button>
                </div>
              ))}
            </div>
          </div>
          <div className={`${panel}`}>
            <PanelHead title="Category-wise copies" count={cats.length} icon={Layers} t="teal" />
            <div className="p-3">
              {!cats.length ? <Empty text={loading && !ov ? "Loading..." : "—"} /> : (
                <>
                  <div className="h-3 rounded-full overflow-hidden flex bg-gray-100 dark:bg-slate-700">{cats.map((x, i) => <div key={x.name} title={`${x.name}: ${x.copies}`} className={CAT_COLORS[i % CAT_COLORS.length]} style={{ width: `${(x.copies / catTotal) * 100}%` }} />)}</div>
                  <div className="flex flex-wrap gap-x-3 gap-y-1 mt-2 text-[13px] max-h-[70px] overflow-auto">{cats.map((x, i) => <span key={x.name} className="inline-flex items-center gap-1"><span className={`w-2.5 h-2.5 rounded-full ${CAT_COLORS[i % CAT_COLORS.length]}`} /><b>{x.name}</b> {x.copies} <span className="text-gray-500">({x.available} on shelf)</span></span>)}</div>
                </>
              )}
            </div>
          </div>
        </div>

        {/* Column 3: recent + trend */}
        <div className={`${panel} flex flex-col max-h-[480px]`}>
          <PanelHead title="Recent activity" count={recent.length} icon={History} t="green" action="History" onAction={() => onTab("issues", { status: "all" })} />
          <div className="p-2 space-y-1 overflow-auto flex-1 min-h-0">
            {!recent.length ? <Empty text={loading && !ov ? "Loading..." : "No activity yet"} /> : recent.map((r) => (
              <button key={r.id} onClick={() => onTab("issues", { status: "all", q: r.membershipId })} className="w-full flex items-center gap-2 rounded-lg border border-gray-200 dark:border-slate-700 px-2.5 py-1.5 text-left hover:bg-gray-50 dark:hover:bg-slate-700/50">
                <div className="flex-1 min-w-0"><p className="text-[14px] font-semibold truncate">{r.title}</p><p className="text-[12px] text-gray-500 dark:text-gray-400 truncate">{r.memberName}{r.className ? ` • ${r.className}` : ""}</p></div>
                <div className="flex-none text-right">{statusChip(r.status)}<span className="block text-[11px] text-gray-500 mt-0.5">{dShort(r.returnDate || r.issueDate)}</span></div>
              </button>
            ))}
          </div>
          {trend.length > 0 && (
            <div className="flex-none px-3 py-2 border-t border-gray-200 dark:border-slate-700">
              <p className="text-[12px] font-semibold text-gray-500 dark:text-gray-400 mb-1"><span className="inline-block w-2 h-2 rounded-full bg-indigo-500 mr-1" />Issued <span className="inline-block w-2 h-2 rounded-full bg-emerald-500 ml-2 mr-1" />Returned — last 6 months</p>
              <div className="flex items-end gap-1.5 h-12">
                {trend.map((m) => (
                  <div key={m.month} className="flex-1 flex items-end justify-center gap-0.5" title={`${m.label}: ${m.issued} issued, ${m.returned} returned`}>
                    <div className="w-2.5 rounded-t bg-indigo-500" style={{ height: `${Math.max(2, (m.issued / tMax) * 44)}px` }} />
                    <div className="w-2.5 rounded-t bg-emerald-500" style={{ height: `${Math.max(2, (m.returned / tMax) * 44)}px` }} />
                  </div>
                ))}
              </div>
              <div className="flex gap-1.5">{trend.map((m) => <span key={m.month} className="flex-1 text-center text-[11px] text-gray-500 dark:text-gray-400">{m.label}</span>)}</div>
            </div>
          )}
        </div>
      </section>
    </div>
  );
}

// ═══════════════════════ ISSUE & RETURN TAB ═══════════════════════
function IssuesTab({ tick, initialStatus, initialSearch, onReturn, onIssue, onChanged }: any) {
  const [status, setStatus] = useState(initialStatus);
  const [search, setSearch] = useState(initialSearch);
  const [q, setQ] = useState(initialSearch);
  const [page, setPage] = useState(1);
  const [data, setData] = useState<any>({ issues: [], total: 0, totalPages: 1 });
  const [loading, setLoading] = useState(true);
  useEffect(() => { setStatus(initialStatus); setSearch(initialSearch); setQ(initialSearch); setPage(1); }, [initialStatus, initialSearch]);
  useEffect(() => {
    let live = true; setLoading(true);
    api.get("/issue-list", { params: { status, search: q, page, limit: 50 } })
      .then((r) => live && setData(r.data?.data || { issues: [] }))
      .catch((e) => toast.error(errMsg(e, "Could not load issues")))
      .finally(() => live && setLoading(false));
    return () => { live = false; };
  }, [status, q, page, tick]);

  const act = async (fn: () => Promise<any>, ok: string, bad: string) => { try { await fn(); toast.success(ok); onChanged(); } catch (e: any) { toast.error(errMsg(e, bad)); } };
  const FILTERS = [{ id: "open", l: "With readers" }, { id: "overdue", l: "Late" }, { id: "fine", l: "Fine pending" }, { id: "returned", l: "Returned" }, { id: "lost", l: "Lost" }, { id: "all", l: "All" }];

  return (
    <div className={panel}>
      <div className="flex flex-wrap items-end gap-2 p-3 border-b border-gray-200 dark:border-slate-700">
        <div className="flex gap-1 overflow-x-auto w-full sm:w-auto">
          {FILTERS.map((f) => <button key={f.id} onClick={() => { setStatus(f.id); setPage(1); }} className={`flex-none h-9 px-3 rounded-lg text-[14px] font-semibold border ${status === f.id ? "bg-indigo-600 border-indigo-600 text-white" : "border-gray-300 dark:border-slate-600 hover:bg-gray-50 dark:hover:bg-slate-700"}`}>{f.l}</button>)}
        </div>
        <form onSubmit={(e) => { e.preventDefault(); setQ(search); setPage(1); }} className="flex gap-2 flex-1 min-w-[220px]">
          <input className={inputCls} value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Book, reader name, class or LIB No" />
          <button className={btnGhost}><Search className="w-4 h-4" /></button>
        </form>
        <button onClick={onIssue} className={btnPrimary}><BookUp className="w-4 h-4" /> Issue Book</button>
      </div>
      <div className="divide-y divide-gray-100 dark:divide-slate-700">
        {loading ? <Empty text="Loading..." /> : !data.issues?.length ? <Empty ok={status !== "all"} text="No records here" /> : data.issues.map((r: any) => (
          <div key={r.id} className="flex flex-wrap items-center gap-2 px-3 py-2">
            <div className="flex-1 min-w-[200px]">
              <p className="text-[15px] font-semibold">{r.title} <span className="text-[12px] font-normal text-gray-500">{r.author}</span></p>
              <p className="text-[13px] text-gray-600 dark:text-gray-300">{r.memberName} <span className="text-gray-500">• {[r.memberType, r.className, r.membershipId].filter(Boolean).join(" • ")}</span></p>
              <p className="text-[12px] text-gray-500">Issued {dShort(r.issueDate)} • due {dShort(r.dueDate)}{r.returnDate ? ` • back ${dShort(r.returnDate)}` : ""}{r.renewals ? ` • renewed ${r.renewals}×` : ""}</p>
            </div>
            <div className="flex items-center gap-2 flex-wrap">
              {statusChip(r.status)}
              {r.fine > 0 && <span className={`text-[13px] font-bold ${r.fineStatus === "PAID" ? "text-green-600" : "text-red-600 dark:text-red-400"}`}>{inr(r.fine)} {r.fineStatus === "PAID" ? "paid" : r.status === "ISSUED" || r.status === "OVERDUE" ? "so far" : "due"}</span>}
              {r.phone && <a href={`tel:${r.phone}`} className="p-1.5 rounded text-blue-600 hover:bg-blue-50 dark:hover:bg-blue-500/10" title="Call"><Phone className="w-4 h-4" /></a>}
              {(r.status === "ISSUED" || r.status === "OVERDUE") && <>
                <button onClick={() => onReturn(r)} className="text-[13px] font-bold px-3 py-1.5 rounded-lg bg-green-600 hover:bg-green-700 text-white">Return</button>
                <button onClick={() => act(() => api.post(`/renew/${r.id}`), "Renewed", "Could not renew")} className="inline-flex items-center gap-1 text-[13px] font-bold px-2.5 py-1.5 rounded-lg border border-gray-300 dark:border-slate-600 hover:bg-gray-50 dark:hover:bg-slate-700"><RotateCcw className="w-3.5 h-3.5" />Renew</button>
                <button onClick={() => window.confirm(`Mark "${r.title}" as LOST?\nFine = book price × lost multiplier will be added to ${r.memberName}.`) && act(() => api.post(`/lost/${r.id}`), "Marked as lost — fine added", "Could not update")} className="inline-flex items-center gap-1 text-[13px] font-bold px-2.5 py-1.5 rounded-lg text-gray-600 hover:bg-gray-100 dark:text-gray-300 dark:hover:bg-slate-700" title="Book lost"><Ban className="w-3.5 h-3.5" />Lost</button>
              </>}
              {r.fine > 0 && r.fineStatus !== "PAID" && r.status !== "ISSUED" && r.status !== "OVERDUE" && <button onClick={() => window.confirm(`Mark fine ${inr(r.fine)} as PAID?`) && act(() => api.post(`/fine/${r.id}/paid`), "Fine marked as paid", "Could not update fine")} className="text-[13px] font-bold px-3 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-600 text-white">Fine paid</button>}
            </div>
          </div>
        ))}
      </div>
      {data.totalPages > 1 && (
        <div className="flex items-center justify-between px-3 py-2 border-t border-gray-200 dark:border-slate-700 text-[14px]">
          <span className="text-gray-500">{num(data.total)} records</span>
          <div className="flex gap-2"><button disabled={page <= 1} onClick={() => setPage(page - 1)} className={btnGhost}>Previous</button><span className="self-center">{page} / {data.totalPages}</span><button disabled={page >= data.totalPages} onClick={() => setPage(page + 1)} className={btnGhost}>Next</button></div>
        </div>
      )}
    </div>
  );
}

// ═══════════════════════ BOOKS TAB ═══════════════════════
function BooksTab({ tick, categories, initialFilter, onIssue, onEdit, onAdd, onChanged }: any) {
  const [search, setSearch] = useState(""); const [q, setQ] = useState("");
  const [cat, setCat] = useState(""); const [avail, setAvail] = useState(initialFilter === "available" ? "true" : initialFilter === "out" ? "false" : "");
  const [page, setPage] = useState(1);
  const [data, setData] = useState<any>({ books: [], pagination: { total: 0, totalPages: 1 } });
  const [loading, setLoading] = useState(true);
  useEffect(() => {
    let live = true; setLoading(true);
    api.get("/books", { params: { page, limit: 50, search: q || undefined, categoryId: cat || undefined, available: avail || undefined } })
      .then((r) => live && setData(r.data?.data || { books: [] }))
      .catch((e) => toast.error(errMsg(e, "Could not load books")))
      .finally(() => live && setLoading(false));
    return () => { live = false; };
  }, [q, cat, avail, page, tick]);
  const del = async (b: any) => {
    if (!window.confirm(`Delete "${b.title}"?`)) return;
    try { await api.delete(`/books/${b.id}`); toast.success("Book deleted"); onChanged(); } catch (e: any) { toast.error(errMsg(e, "Could not delete")); }
  };
  const pg = data.pagination || {};
  return (
    <div className={panel}>
      <div className="flex flex-wrap items-end gap-2 p-3 border-b border-gray-200 dark:border-slate-700">
        <form onSubmit={(e) => { e.preventDefault(); setQ(search); setPage(1); }} className="flex gap-2 flex-1 min-w-[220px]">
          <input className={inputCls} value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Title, author or ISBN" />
          <button className={btnGhost}><Search className="w-4 h-4" /></button>
        </form>
        <select className={`${inputCls} sm:w-48`} value={cat} onChange={(e) => { setCat(e.target.value); setPage(1); }}><option value="">All categories</option>{categories.map((x: any) => <option key={x.id} value={x.id}>{x.name}</option>)}</select>
        <select className={`${inputCls} sm:w-44`} value={avail} onChange={(e) => { setAvail(e.target.value); setPage(1); }}><option value="">All books</option><option value="true">On the shelf</option><option value="false">0 copies left</option></select>
        <button onClick={onAdd} className={btnPrimary}><BookPlus className="w-4 h-4" /> Add Book</button>
      </div>
      <div className="divide-y divide-gray-100 dark:divide-slate-700">
        {loading ? <Empty text="Loading..." /> : !data.books?.length ? <Empty text="No books found" action="Add Book" onAction={onAdd} /> : data.books.map((b: any) => (
          <div key={b.id} className="flex flex-wrap items-center gap-2 px-3 py-2">
            <div className="flex-1 min-w-[200px]">
              <p className="text-[15px] font-semibold">{b.title}</p>
              <p className="text-[13px] text-gray-500 dark:text-gray-400">{[b.author, b.category?.name, b.shelfLocation ? `Shelf ${b.shelfLocation}` : "", b.isbn ? `ISBN ${b.isbn}` : ""].filter(Boolean).join(" • ")}</p>
            </div>
            <span className={`text-[13px] font-bold px-2 py-1 rounded-lg ${b.availableCopies > 0 ? "bg-green-100 text-green-800 dark:bg-green-500/15 dark:text-green-300" : "bg-red-100 text-red-800 dark:bg-red-500/15 dark:text-red-300"}`}>{b.availableCopies} / {b.totalCopies} on shelf</span>
            <button disabled={b.availableCopies <= 0} onClick={() => onIssue(b)} className="text-[13px] font-bold px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white disabled:opacity-40">Issue</button>
            <button onClick={() => onEdit(b)} className="p-2 rounded-lg hover:bg-gray-100 dark:hover:bg-slate-700" title="Edit"><Pencil className="w-4 h-4" /></button>
            <button onClick={() => del(b)} className="p-2 rounded-lg text-red-600 hover:bg-red-50 dark:hover:bg-red-500/10" title="Delete"><Trash2 className="w-4 h-4" /></button>
          </div>
        ))}
      </div>
      {pg.totalPages > 1 && (
        <div className="flex items-center justify-between px-3 py-2 border-t border-gray-200 dark:border-slate-700 text-[14px]">
          <span className="text-gray-500">{num(pg.total)} books</span>
          <div className="flex gap-2"><button disabled={page <= 1} onClick={() => setPage(page - 1)} className={btnGhost}>Previous</button><span className="self-center">{page} / {pg.totalPages}</span><button disabled={page >= pg.totalPages} onClick={() => setPage(page + 1)} className={btnGhost}>Next</button></div>
        </div>
      )}
    </div>
  );
}

// ═══════════════════════ MEMBERS TAB ═══════════════════════
function MembersTab({ tick, onAdd, onEdit, onHistory, onChanged }: any) {
  const [search, setSearch] = useState(""); const [q, setQ] = useState("");
  const [type, setType] = useState(""); const [page, setPage] = useState(1);
  const [data, setData] = useState<any>({ members: [], pagination: {} });
  const [loading, setLoading] = useState(true);
  useEffect(() => {
    let live = true; setLoading(true);
    api.get("/members", { params: { page, limit: 50, search: q || undefined, memberType: type || undefined } })
      .then((r) => live && setData(r.data?.data || { members: [] }))
      .catch((e) => toast.error(errMsg(e, "Could not load members")))
      .finally(() => live && setLoading(false));
    return () => { live = false; };
  }, [q, type, page, tick]);
  const toggle = async (m: any) => {
    const next = m.status === "ACTIVE" ? "SUSPENDED" : "ACTIVE";
    if (!window.confirm(next === "ACTIVE" ? `Allow ${m.name} to take books again?` : `Block ${m.name}? They cannot take new books.`)) return;
    try { await api.put(`/members/${m.id}`, { status: next }); toast.success(next === "ACTIVE" ? "Member active" : "Member blocked"); onChanged(); } catch (e: any) { toast.error(errMsg(e, "Could not update")); }
  };
  const del = async (m: any) => {
    if (!window.confirm(`Remove member ${m.name}?`)) return;
    try { await api.delete(`/members/${m.id}`); toast.success("Member removed"); onChanged(); } catch (e: any) { toast.error(errMsg(e, "Could not remove")); }
  };
  const pg = data.pagination || {};
  return (
    <div className={panel}>
      <div className="px-3 pt-3 text-[13px] text-blue-800 dark:text-blue-300"><span className="inline-block rounded-lg bg-blue-50 dark:bg-blue-500/10 px-2 py-1">Students and teachers become members automatically the first time you issue them a book. Use "Add Member" only for staff or others.</span></div>
      <div className="flex flex-wrap items-end gap-2 p-3 border-b border-gray-200 dark:border-slate-700">
        <form onSubmit={(e) => { e.preventDefault(); setQ(search); setPage(1); }} className="flex gap-2 flex-1 min-w-[220px]">
          <input className={inputCls} value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Name or LIB No" />
          <button className={btnGhost}><Search className="w-4 h-4" /></button>
        </form>
        <select className={`${inputCls} sm:w-40`} value={type} onChange={(e) => { setType(e.target.value); setPage(1); }}><option value="">All types</option><option value="STUDENT">Students</option><option value="TEACHER">Teachers</option><option value="STAFF">Staff</option></select>
        <button onClick={onAdd} className={btnPrimary}><UserPlus className="w-4 h-4" /> Add Member</button>
      </div>
      <div className="divide-y divide-gray-100 dark:divide-slate-700">
        {loading ? <Empty text="Loading..." /> : !data.members?.length ? <Empty text="No members yet — issue a book to a student to add one" /> : data.members.map((m: any) => (
          <div key={m.id} className="flex flex-wrap items-center gap-2 px-3 py-2">
            <button onClick={() => onHistory(m)} className="flex-1 min-w-[200px] text-left" title="Show books of this member">
              <p className="text-[15px] font-semibold">{m.name} <span className="text-[12px] font-normal text-gray-500">{m.membershipId}</span></p>
              <p className="text-[13px] text-gray-500 dark:text-gray-400">{[m.memberType, m.class, m.phone].filter(Boolean).join(" • ")}</p>
            </button>
            <span className="text-[13px] font-semibold">{m.currentBooksIssued} / {m.maxBooksAllowed} books</span>
            <span className={`text-[12px] font-bold px-2 py-0.5 rounded-full ${m.status === "ACTIVE" ? "bg-green-100 text-green-800 dark:bg-green-500/15 dark:text-green-300" : "bg-gray-200 text-gray-700 dark:bg-slate-600 dark:text-gray-200"}`}>{m.status === "ACTIVE" ? "Active" : "Blocked"}</span>
            <button onClick={() => toggle(m)} className="text-[13px] font-bold px-2.5 py-1.5 rounded-lg border border-gray-300 dark:border-slate-600 hover:bg-gray-50 dark:hover:bg-slate-700">{m.status === "ACTIVE" ? "Block" : "Unblock"}</button>
            <button onClick={() => onEdit(m)} className="p-2 rounded-lg hover:bg-gray-100 dark:hover:bg-slate-700" title="Edit"><Pencil className="w-4 h-4" /></button>
            <button onClick={() => del(m)} className="p-2 rounded-lg text-red-600 hover:bg-red-50 dark:hover:bg-red-500/10" title="Remove"><Trash2 className="w-4 h-4" /></button>
          </div>
        ))}
      </div>
      {pg.totalPages > 1 && (
        <div className="flex items-center justify-between px-3 py-2 border-t border-gray-200 dark:border-slate-700 text-[14px]">
          <span className="text-gray-500">{num(pg.total)} members</span>
          <div className="flex gap-2"><button disabled={page <= 1} onClick={() => setPage(page - 1)} className={btnGhost}>Previous</button><span className="self-center">{page} / {pg.totalPages}</span><button disabled={page >= pg.totalPages} onClick={() => setPage(page + 1)} className={btnGhost}>Next</button></div>
        </div>
      )}
    </div>
  );
}

// ═══════════════════════ MODALS ═══════════════════════
function useDebounced(value: string, ms = 350) {
  const [v, setV] = useState(value);
  useEffect(() => { const t = setTimeout(() => setV(value), ms); return () => clearTimeout(t); }, [value, ms]);
  return v;
}

function IssueModal({ preset, st, onClose, onDone }: any) {
  const [book, setBook] = useState<any>(preset || null);
  const [person, setPerson] = useState<any>(null);
  const [bq, setBq] = useState(""); const [pq, setPq] = useState("");
  const bqd = useDebounced(bq); const pqd = useDebounced(pq);
  const [books, setBooks] = useState<any[]>([]); const [people, setPeople] = useState<any[]>([]);
  const [saving, setSaving] = useState(false);
  useEffect(() => { if (bqd.trim().length < 2) { setBooks([]); return; } api.get("/books/search", { params: { q: bqd } }).then((r) => setBooks(r.data?.data || [])).catch(() => setBooks([])); }, [bqd]);
  useEffect(() => { if (pqd.trim().length < 2) { setPeople([]); return; } api.get("/people", { params: { q: pqd } }).then((r) => setPeople(r.data?.data || [])).catch(() => setPeople([])); }, [pqd]);
  const due = new Date(Date.now() + (st.issueDurationDays || 14) * 86400000);
  const save = async () => {
    if (!book) return toast.error("Select a book");
    if (!person) return toast.error("Select a student or teacher");
    setSaving(true);
    try {
      await api.post("/quick-issue", { bookId: book.id, memberId: person.memberId || undefined, personType: person.personType, personId: person.personId || undefined });
      toast.success(`"${book.title}" issued to ${person.name} — return by ${dShort(due)}`);
      onDone();
    } catch (e: any) { toast.error(errMsg(e, "Could not issue book")); }
    finally { setSaving(false); }
  };
  return (
    <Modal title="Issue Book" onClose={onClose}>
      <div className="space-y-4">
        <div>
          <p className={labelCls}>1. Which book?</p>
          {book ? (
            <div className="flex items-center justify-between gap-2 rounded-lg border border-indigo-300 bg-indigo-50 dark:bg-indigo-500/10 px-3 py-2">
              <div className="min-w-0"><p className="font-semibold truncate">{book.title}</p><p className="text-[13px] text-gray-500">{book.author}{book.availableCopies !== undefined ? ` • ${book.availableCopies} on shelf` : ""}</p></div>
              <button onClick={() => setBook(null)} className="text-[13px] font-bold text-red-600">Change</button>
            </div>
          ) : (
            <>
              <input autoFocus className={inputCls} value={bq} onChange={(e) => setBq(e.target.value)} placeholder="Type book title, author or ISBN" />
              <div className="mt-1 max-h-48 overflow-auto space-y-1">
                {books.map((b) => (
                  <button key={b.id} disabled={b.availableCopies <= 0} onClick={() => setBook(b)} className="w-full flex items-center justify-between gap-2 text-left rounded-lg border border-gray-200 dark:border-slate-700 px-3 py-2 hover:bg-gray-50 dark:hover:bg-slate-700 disabled:opacity-50">
                    <span className="min-w-0"><b className="block truncate">{b.title}</b><span className="text-[12px] text-gray-500">{b.author}{b.category?.name ? ` • ${b.category.name}` : ""}</span></span>
                    <span className={`text-[12px] font-bold ${b.availableCopies > 0 ? "text-green-700" : "text-red-600"}`}>{b.availableCopies > 0 ? `${b.availableCopies} on shelf` : "All issued"}</span>
                  </button>
                ))}
                {bqd.length >= 2 && !books.length && <p className="text-[13px] text-gray-500 px-1">No book found</p>}
              </div>
            </>
          )}
        </div>
        <div>
          <p className={labelCls}>2. Who is taking it?</p>
          {person ? (
            <div className="flex items-center justify-between gap-2 rounded-lg border border-green-300 bg-green-50 dark:bg-green-500/10 px-3 py-2">
              <div className="min-w-0"><p className="font-semibold truncate">{person.name}</p><p className="text-[13px] text-gray-500">{person.info}{person.max ? ` • has ${person.issued}/${person.max} books` : ""}</p></div>
              <button onClick={() => setPerson(null)} className="text-[13px] font-bold text-red-600">Change</button>
            </div>
          ) : (
            <>
              <input className={inputCls} value={pq} onChange={(e) => setPq(e.target.value)} placeholder="Type student name / SR No or teacher name" />
              <div className="mt-1 max-h-56 overflow-auto space-y-1">
                {people.map((p) => {
                  const full = p.max && p.issued >= p.max;
                  return (
                    <button key={p.key} disabled={p.blocked || full} onClick={() => setPerson(p)} className="w-full flex items-center justify-between gap-2 text-left rounded-lg border border-gray-200 dark:border-slate-700 px-3 py-2 hover:bg-gray-50 dark:hover:bg-slate-700 disabled:opacity-50">
                      <span className="min-w-0"><b className="block truncate">{p.name}</b><span className="text-[12px] text-gray-500">{p.info}</span></span>
                      <span className={`text-[12px] font-bold whitespace-nowrap ${p.blocked || full ? "text-red-600" : "text-gray-600 dark:text-gray-300"}`}>{p.blocked ? "Blocked" : full ? "Limit full" : p.max ? `${p.issued}/${p.max} books` : p.personType === "TEACHER" ? "Teacher" : "Student"}</span>
                    </button>
                  );
                })}
                {pqd.length >= 2 && !people.length && <p className="text-[13px] text-gray-500 px-1">Nobody found</p>}
              </div>
            </>
          )}
        </div>
        <p className="text-[13px] rounded-lg bg-amber-50 dark:bg-amber-500/10 text-amber-900 dark:text-amber-200 px-3 py-2">Return by <b>{dShort(due)}</b>. After that fine is <b>{inr(st.finePerDay)}/day</b>.</p>
        <div className="flex justify-end gap-2"><button onClick={onClose} className={btnGhost}>Cancel</button><button disabled={saving || !book || !person} onClick={save} className={btnPrimary}>{saving ? "Issuing..." : "Issue Book"}</button></div>
      </div>
    </Modal>
  );
}

function ReturnModal({ row, onClose, onDone }: any) {
  const [paid, setPaid] = useState(true);
  const [saving, setSaving] = useState(false);
  const save = async () => {
    setSaving(true);
    try {
      const r = await api.post("/return", { issueId: row.id, fineStatus: paid ? "PAID" : "PENDING" });
      const f = r.data?.data?.fineAmount || 0;
      toast.success(f > 0 ? `Returned — fine ${inr(f)} ${paid ? "collected" : "pending"}` : "Book returned — no fine");
      onDone();
    } catch (e: any) { toast.error(errMsg(e, "Could not return book")); }
    finally { setSaving(false); }
  };
  return (
    <Modal title="Return Book" onClose={onClose}>
      <div className="space-y-3">
        <div className="rounded-lg border border-gray-200 dark:border-slate-700 px-3 py-2">
          <p className="font-semibold">{row.title}</p>
          <p className="text-[13px] text-gray-500">{row.memberName}{row.className ? ` • ${row.className}` : ""} • issued {dShort(row.issueDate)} • due {dShort(row.dueDate)}</p>
        </div>
        {row.fine > 0 ? (
          <div className="rounded-lg bg-red-50 dark:bg-red-500/10 border border-red-200 dark:border-red-500/40 px-3 py-2">
            <p className="text-[15px]">Late by <b>{row.lateDays} days</b> — fine <b className="text-red-700 dark:text-red-300">{inr(row.fine)}</b></p>
            <label className="mt-2 flex items-center gap-2 text-[15px] font-semibold cursor-pointer"><input type="checkbox" className="w-5 h-5" checked={paid} onChange={(e) => setPaid(e.target.checked)} /> Fine money taken now</label>
            {!paid && <p className="text-[12px] text-gray-600 dark:text-gray-300 mt-1">Fine will show in "Fine pending" until you press Paid.</p>}
          </div>
        ) : <p className="rounded-lg bg-green-50 dark:bg-green-500/10 text-green-800 dark:text-green-300 px-3 py-2 text-[15px]">Returned on time — no fine 👍</p>}
        <div className="flex justify-end gap-2"><button onClick={onClose} className={btnGhost}>Cancel</button><button disabled={saving} onClick={save} className={btnPrimary}>{saving ? "Saving..." : "Confirm Return"}</button></div>
      </div>
    </Modal>
  );
}

function BookModal({ book, categories, reloadCats, onClose, onDone }: any) {
  const edit = !!book?.id;
  const [f, setF] = useState<any>({
    title: book.title || "", author: book.author || "", categoryId: book.categoryId || book.category?.id || "", newCategory: "",
    totalCopies: String(book.totalCopies ?? 1), isbn: book.isbn || "", publisher: book.publisher || "", edition: book.edition || "",
    language: book.language || "English", shelfLocation: book.shelfLocation || "", price: book.price != null ? String(book.price) : "", publishYear: book.publishYear ? String(book.publishYear) : "",
  });
  const [saving, setSaving] = useState(false);
  const set = (k: string, val: string) => setF((x: any) => ({ ...x, [k]: val }));
  const issued = edit ? (book.totalCopies || 0) - (book.availableCopies || 0) : 0;
  const save = async () => {
    if (!f.title.trim() || !f.author.trim()) return toast.error("Title and author are required");
    const copies = parseInt(f.totalCopies) || 0;
    if (copies < 1) return toast.error("Copies must be at least 1");
    if (copies < issued) return toast.error(`${issued} copies are issued — copies cannot be less than ${issued}`);
    setSaving(true);
    try {
      let categoryId = f.categoryId;
      if (categoryId === "__new") {
        if (!f.newCategory.trim()) { setSaving(false); return toast.error("Type the new category name"); }
        const r = await api.post("/categories", { name: f.newCategory.trim() });
        categoryId = r.data?.data?.id; reloadCats();
      }
      if (!categoryId) { setSaving(false); return toast.error("Select a category"); }
      const payload: any = {
        title: f.title.trim(), author: f.author.trim(), categoryId, totalCopies: copies, language: f.language || "English",
        isbn: f.isbn.trim() || null, publisher: f.publisher.trim() || null, edition: f.edition.trim() || null, shelfLocation: f.shelfLocation.trim() || null,
        price: f.price !== "" ? parseFloat(f.price) || 0 : null, publishYear: f.publishYear ? parseInt(f.publishYear) || null : null,
      };
      if (edit) await api.put(`/books/${book.id}`, payload); else await api.post("/books", payload);
      toast.success(edit ? "Book updated" : "Book added");
      onDone();
    } catch (e: any) { toast.error(errMsg(e, "Could not save book")); }
    finally { setSaving(false); }
  };
  return (
    <Modal title={edit ? `Edit Book — ${book.title}` : "Add Book"} onClose={onClose}>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div className="sm:col-span-2"><label className={labelCls}>Book title *</label><input autoFocus className={inputCls} value={f.title} onChange={(e) => set("title", e.target.value)} /></div>
        <div><label className={labelCls}>Author *</label><input className={inputCls} value={f.author} onChange={(e) => set("author", e.target.value)} /></div>
        <div><label className={labelCls}>Category *</label>
          <select className={inputCls} value={f.categoryId} onChange={(e) => set("categoryId", e.target.value)}>
            <option value="">— Select —</option>{categories.map((x: any) => <option key={x.id} value={x.id}>{x.name}</option>)}<option value="__new">+ New category</option>
          </select></div>
        {f.categoryId === "__new" && <div className="sm:col-span-2"><label className={labelCls}>New category name *</label><input className={inputCls} value={f.newCategory} onChange={(e) => set("newCategory", e.target.value)} placeholder="e.g. Story Books" /></div>}
        <div><label className={labelCls}>Number of copies *</label><input type="number" min={1} className={inputCls} value={f.totalCopies} onChange={(e) => set("totalCopies", e.target.value)} />{issued > 0 && <p className="text-[12px] text-gray-500 mt-0.5">{issued} copies are with readers now</p>}</div>
        <div><label className={labelCls}>Shelf / Rack</label><input className={inputCls} value={f.shelfLocation} onChange={(e) => set("shelfLocation", e.target.value)} placeholder="e.g. A-2" /></div>
        <div><label className={labelCls}>Price (₹) — used for lost-book fine</label><input type="number" min={0} className={inputCls} value={f.price} onChange={(e) => set("price", e.target.value)} /></div>
        <div><label className={labelCls}>ISBN</label><input className={inputCls} value={f.isbn} onChange={(e) => set("isbn", e.target.value)} /></div>
        <div><label className={labelCls}>Publisher</label><input className={inputCls} value={f.publisher} onChange={(e) => set("publisher", e.target.value)} /></div>
        <div><label className={labelCls}>Language</label><input className={inputCls} value={f.language} onChange={(e) => set("language", e.target.value)} /></div>
        <div><label className={labelCls}>Edition</label><input className={inputCls} value={f.edition} onChange={(e) => set("edition", e.target.value)} /></div>
        <div><label className={labelCls}>Year</label><input type="number" className={inputCls} value={f.publishYear} onChange={(e) => set("publishYear", e.target.value)} /></div>
      </div>
      <div className="flex justify-end gap-2 pt-4"><button onClick={onClose} className={btnGhost}>Cancel</button><button disabled={saving} onClick={save} className={btnPrimary}>{saving ? "Saving..." : "Save"}</button></div>
    </Modal>
  );
}

function MemberModal({ member, onClose, onDone }: any) {
  const edit = !!member?.id;
  const [f, setF] = useState<any>({ name: member.name || "", memberType: member.memberType || "STAFF", phone: member.phone || "", email: member.email || "", class: member.class || "", maxBooksAllowed: String(member.maxBooksAllowed ?? "") });
  const [saving, setSaving] = useState(false);
  const set = (k: string, val: string) => setF((x: any) => ({ ...x, [k]: val }));
  const save = async () => {
    if (!f.name.trim()) return toast.error("Name is required");
    setSaving(true);
    try {
      const payload: any = { name: f.name.trim(), memberType: f.memberType, phone: f.phone.trim() || null, email: f.email.trim() || null, class: f.class.trim() || null };
      if (edit) { if (f.maxBooksAllowed !== "") payload.maxBooksAllowed = parseInt(f.maxBooksAllowed) || 1; await api.put(`/members/${member.id}`, payload); }
      else await api.post("/members", payload);
      toast.success(edit ? "Member updated" : "Member added");
      onDone();
    } catch (e: any) { toast.error(errMsg(e, "Could not save member")); }
    finally { setSaving(false); }
  };
  return (
    <Modal title={edit ? `Edit Member — ${member.name}` : "Add Member"} onClose={onClose}>
      {!edit && <p className="text-[13px] rounded-lg bg-blue-50 dark:bg-blue-500/10 text-blue-800 dark:text-blue-300 px-3 py-2 mb-3">For students and teachers you don't need this — just use "Issue Book" and search their name.</p>}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div className="sm:col-span-2"><label className={labelCls}>Name *</label><input autoFocus className={inputCls} value={f.name} onChange={(e) => set("name", e.target.value)} /></div>
        <div><label className={labelCls}>Type</label><select className={inputCls} value={f.memberType} onChange={(e) => set("memberType", e.target.value)} disabled={edit}><option value="STAFF">Staff</option><option value="TEACHER">Teacher</option><option value="STUDENT">Student</option></select></div>
        <div><label className={labelCls}>Phone</label><input className={inputCls} value={f.phone} onChange={(e) => set("phone", e.target.value)} /></div>
        <div><label className={labelCls}>Email</label><input className={inputCls} value={f.email} onChange={(e) => set("email", e.target.value)} /></div>
        <div><label className={labelCls}>Class / Department</label><input className={inputCls} value={f.class} onChange={(e) => set("class", e.target.value)} /></div>
        {edit && <div><label className={labelCls}>Max books at a time</label><input type="number" min={1} className={inputCls} value={f.maxBooksAllowed} onChange={(e) => set("maxBooksAllowed", e.target.value)} /></div>}
      </div>
      <div className="flex justify-end gap-2 pt-4"><button onClick={onClose} className={btnGhost}>Cancel</button><button disabled={saving} onClick={save} className={btnPrimary}>{saving ? "Saving..." : "Save"}</button></div>
    </Modal>
  );
}

function SettingsModal({ onClose, onDone }: any) {
  const [f, setF] = useState<any>(null);
  const [saving, setSaving] = useState(false);
  useEffect(() => { api.get("/settings").then((r) => setF(r.data?.data || {})).catch((e) => toast.error(errMsg(e, "Could not load rules"))); }, []);
  const set = (k: string, val: any) => setF((x: any) => ({ ...x, [k]: val }));
  const save = async () => {
    setSaving(true);
    try {
      await api.put("/settings", {
        issueDurationDays: parseInt(f.issueDurationDays) || 14, finePerDay: parseFloat(f.finePerDay) || 0,
        maxBooksPerStudent: parseInt(f.maxBooksPerStudent) || 1, maxBooksPerTeacher: parseInt(f.maxBooksPerTeacher) || 1, maxBooksPerStaff: parseInt(f.maxBooksPerStaff) || 1,
        allowRenewal: !!f.allowRenewal, maxRenewals: parseInt(f.maxRenewals) || 0, lostBookFineMultiplier: parseFloat(f.lostBookFineMultiplier) || 1,
      });
      toast.success("Library rules saved"); onDone();
    } catch (e: any) { toast.error(errMsg(e, "Could not save rules")); }
    finally { setSaving(false); }
  };
  return (
    <Modal title="Library Rules" onClose={onClose}>
      {!f ? <Empty text="Loading..." /> : (
        <>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div><label className={labelCls}>Days a book can be kept</label><input type="number" min={1} className={inputCls} value={f.issueDurationDays} onChange={(e) => set("issueDurationDays", e.target.value)} /></div>
            <div><label className={labelCls}>Late fine per day (₹)</label><input type="number" min={0} className={inputCls} value={f.finePerDay} onChange={(e) => set("finePerDay", e.target.value)} /></div>
            <div><label className={labelCls}>Max books — student</label><input type="number" min={1} className={inputCls} value={f.maxBooksPerStudent} onChange={(e) => set("maxBooksPerStudent", e.target.value)} /></div>
            <div><label className={labelCls}>Max books — teacher</label><input type="number" min={1} className={inputCls} value={f.maxBooksPerTeacher} onChange={(e) => set("maxBooksPerTeacher", e.target.value)} /></div>
            <div><label className={labelCls}>Max books — staff</label><input type="number" min={1} className={inputCls} value={f.maxBooksPerStaff} onChange={(e) => set("maxBooksPerStaff", e.target.value)} /></div>
            <div><label className={labelCls}>Lost book fine = price ×</label><input type="number" min={1} step="0.5" className={inputCls} value={f.lostBookFineMultiplier} onChange={(e) => set("lostBookFineMultiplier", e.target.value)} /></div>
            <label className="flex items-center gap-2 text-[15px] font-semibold"><input type="checkbox" className="w-5 h-5" checked={!!f.allowRenewal} onChange={(e) => set("allowRenewal", e.target.checked)} /> Allow renew</label>
            <div><label className={labelCls}>Max renewals per book</label><input type="number" min={0} className={inputCls} value={f.maxRenewals} onChange={(e) => set("maxRenewals", e.target.value)} /></div>
          </div>
          <p className="text-[12px] text-gray-500 mt-2">Max-book limits apply to members added after the change. Change an existing member from the Members tab → Edit.</p>
          <div className="flex justify-end gap-2 pt-4"><button onClick={onClose} className={btnGhost}>Cancel</button><button disabled={saving} onClick={save} className={btnPrimary}>{saving ? "Saving..." : "Save rules"}</button></div>
        </>
      )}
    </Modal>
  );
}
