import { useCallback, useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import axios from "axios";
import { Bus, MapPin, Users, UserCog, BarChart3, Bell, BedDouble, IndianRupee, Package, ClipboardCheck, FileText, Library, BookOpen, Clock, Wallet, Circle, Route as RouteIcon, AlertTriangle, ChevronRight } from "lucide-react";
import { usePortal } from "../../context/PortalContext";
import { useAcademicYear } from "../../context/AcademicYearContext";
import { getFullUrl } from "../../utils/url";

/**
 * Role home page (Transport Manager, Driver, Hostel Warden) — Teacher-portal style icon tiles,
 * followed by information cards that show live numbers without any click.
 * Clicking a card opens the full page. Data is read from the server (tenant + academic year scoped);
 * transport staff never receive fee data.
 */
const ICONS: Record<string, any> = { Bus, MapPin, Users, UserCog, BarChart3, Bell, BedDouble, IndianRupee, Package, ClipboardCheck, FileText, Library, BookOpen, Clock, Wallet };
const GRADS = ["from-green-500 to-green-700", "from-pink-400 to-fuchsia-600", "from-violet-500 to-purple-700", "from-lime-500 to-green-700", "from-amber-500 to-yellow-700", "from-orange-400 to-rose-600", "from-teal-500 to-cyan-700", "from-sky-400 to-blue-700"];
const ROLE_LABEL: Record<string, string> = { TRANSPORT_MANAGER: "Transport Manager", DRIVER: "Driver", HOSTEL_WARDEN: "Hostel Warden", FOUNDER: "Founder" };
const auth = () => ({ Authorization: `Bearer ${localStorage.getItem("token")}` });
const cr = (x: any) => (typeof x !== "number" ? "—" : x >= 1e7 ? `₹${(x / 1e7).toFixed(2)} Cr` : x >= 1e5 ? `₹${(x / 1e5).toFixed(1)} L` : `₹${Math.round(x).toLocaleString("en-IN")}`);
const n = (v: any) => (typeof v === "number" ? v.toLocaleString("en-IN") : "—");

type Card = { key: string; title: string; value: string; sub: string; to: string; icon: any; tone: "green" | "red" | "amber" | "blue" | "purple" | "teal"; alert?: boolean };
const TONE: Record<Card["tone"], string> = {
  green: "border-l-green-500 text-green-700", red: "border-l-red-500 text-red-700", amber: "border-l-amber-500 text-amber-700",
  blue: "border-l-sky-500 text-sky-700", purple: "border-l-violet-500 text-violet-700", teal: "border-l-teal-500 text-teal-700",
};

export default function StaffHome() {
  const { portal } = usePortal();
  const navigate = useNavigate();
  const { selectedAcademicYearId } = useAcademicYear() as any;
  let user: any = {};
  try { user = JSON.parse(localStorage.getItem("user") || "{}"); } catch {}
  const role = String(user?.role || "").toUpperCase();

  const tiles: { name: string; icon?: string; path: string }[] = [];
  for (const s of portal?.sidebarSections || []) for (const it of s.items as any[]) {
    if (it.path && it.path !== "/workspace" && (role === "FOUNDER" || !["/students", "/reports"].includes(it.path))) tiles.push({ name: it.name, icon: it.icon, path: it.path });
    for (const c of it.children || []) tiles.push({ name: c.name, icon: c.icon, path: c.path });
  }

  const [ov, setOv] = useState<any>(null);
  const [fleet, setFleet] = useState<any[] | null>(null);
  const [unread, setUnread] = useState<number | null>(null);
  const [failed, setFailed] = useState(false);
  const [fd, setFd] = useState<any>(null);
  const [fx, setFx] = useState<any>({});

  const load = useCallback(async () => {
    const params = selectedAcademicYearId ? { academicYearId: selectedAcademicYearId } : {};
    const jobs: Promise<any>[] = [];
    if (role === "TRANSPORT_MANAGER" || role === "DRIVER") {
      jobs.push(axios.get(getFullUrl("/api/transport/overview"), { headers: auth(), params, timeout: 20000 }).then((r) => setOv(r.data?.data || null)).catch(() => setFailed(true)));
    }
    if (role === "TRANSPORT_MANAGER") {
      jobs.push(axios.get(getFullUrl("/api/transport/tracking/fleet"), { headers: auth(), timeout: 20000 }).then((r) => setFleet(r.data?.data || [])).catch(() => setFleet(null)));
    }
    if (role === "FOUNDER") {
      jobs.push(Promise.all([
        axios.get(getFullUrl("/api/dashboard/today"), { headers: auth(), params, timeout: 30000 }).then((r) => r.data?.data || null).catch(() => null),
        axios.get(getFullUrl("/api/dashboard/health"), { headers: auth(), params, timeout: 30000 }).then((r) => r.data?.data || null).catch(() => null),
      ]).then(([today, health]) => { setFd({ today, health }); if (!today && !health) setFailed(true); }));
    }
    if (role === "FOUNDER") {
      jobs.push(axios.get(getFullUrl("/api/founder/finance"), { headers: auth(), params, timeout: 30000 }).then((r) => setFx((x: any) => ({ ...x, fin: r.data?.data }))).catch(() => {}));
      jobs.push(axios.get(getFullUrl("/api/founder/feedback"), { headers: auth(), params, timeout: 30000 }).then((r) => setFx((x: any) => ({ ...x, fb: r.data?.data }))).catch(() => {}));
    }
    jobs.push(axios.get(getFullUrl("/api/notification/unread-count"), { headers: auth() }).then((r) => setUnread(r.data?.data?.count ?? 0)).catch(() => setUnread(null)));
    await Promise.all(jobs);
  }, [role, selectedAcademicYearId]);
  useEffect(() => {
    setOv(null); setFailed(false); load();
    const t = setInterval(() => { if (document.visibilityState === "visible") load(); }, 30000);
    return () => clearInterval(t);
  }, [load]);

  const cards: Card[] = [];
  const c = ov?.counts || {};
  if (role === "TRANSPORT_MANAGER" || role === "DRIVER") {
    cards.push({ key: "students", title: "Students on transport", value: n(c.students), sub: c.attendanceMarked ? `Today: ${c.attendancePresent} of ${c.attendanceMarked} present` : "This session", to: "/transport?tab=assignments", icon: Users, tone: "blue" });
    cards.push({ key: "routes", title: "Routes", value: n(c.routes), sub: `${n(c.stops)} stops • ${n((c.routesTotal ?? 0) - (c.routes ?? 0))} inactive`, to: "/transport?tab=routes", icon: RouteIcon, tone: "purple" });
    cards.push({ key: "vehicles", title: "Vehicles", value: n(c.vehicles), sub: `Seats used ${n(c.seatsUsed)} / ${n(c.seatsTotal)}${c.overfull ? ` • ${c.overfull} overfull` : ""}`, to: "/transport?tab=vehicles", icon: Bus, tone: c.overfull ? "red" : "amber", alert: !!c.overfull });
    cards.push({ key: "docs", title: "Vehicle documents", value: c.expiredDocs ? `${c.expiredDocs} expired` : "All valid", sub: c.expiredDocs ? "Renew insurance / fitness / permit" : "Nothing to renew", to: "/transport?tab=vehicles", icon: AlertTriangle, tone: c.expiredDocs ? "red" : "green", alert: !!c.expiredDocs });
  }
  if (role === "TRANSPORT_MANAGER" && fleet) {
    const live = fleet.filter((v) => v.status === "online").length;
    const noGps = fleet.filter((v) => v.status === "no-signal").length;
    cards.push({ key: "live", title: "Live tracking", value: `${live} / ${fleet.length}`, sub: noGps ? `${live} live now • ${noGps} never sent GPS` : `${live} vehicles live now`, to: "/transport/tracking", icon: MapPin, tone: live ? "green" : "amber" });
  }
  if (role === "FOUNDER" && fd) {
    const t = fd.today || {}, hh = fd.health || {};
    const f = hh.financial || {}, stf = hh.staff || {}, op = hh.operations || {}, ex = hh.academic?.exams || {};
    const ch = f.changePercent;
    cards.push({ key: "people", title: "People", value: `${n(t.counts?.students)} students`, sub: `${n(t.counts?.teachers)} teachers • ${n(stf.total)} staff`, to: "/students", icon: Users, tone: "blue" });
    cards.push({ key: "month", title: "Fee collected this month", value: cr(t.fee?.monthAmount), sub: ch === null || ch === undefined ? "No last-month comparison" : `${ch >= 0 ? "▲" : "▼"} ${Math.abs(ch)}% vs same days last month`, to: "/fees/reports", icon: IndianRupee, tone: ch !== null && ch !== undefined && ch < 0 ? "red" : "green", alert: ch !== null && ch !== undefined && ch < 0 });
    cards.push({ key: "coll", title: "Collected vs demand", value: f.collectionPercent === null || f.collectionPercent === undefined ? "—" : `${f.collectionPercent}%`, sub: `${cr(f.collected)} of ${cr(f.demand)}`, to: "/fees/reports", icon: BarChart3, tone: "teal" });
    cards.push({ key: "out", title: "Outstanding fees", value: cr(f.outstanding), sub: `${n(t.fee?.overdueStudents)} students overdue`, to: "/fees/due", icon: AlertTriangle, tone: f.outstanding > 0 ? "red" : "green", alert: f.outstanding > 0 });
    cards.push({ key: "att", title: "Attendance today", value: t.attendance?.percent === null || t.attendance?.percent === undefined ? "Not marked" : `${t.attendance.percent}%`, sub: `${n(t.attendance?.unmarkedSections?.length)} sections not marked`, to: "/attendance-dashboard", icon: ClipboardCheck, tone: "purple" });
    cards.push({ key: "staff", title: "Staff present today", value: stf.presentPercent === null || stf.presentPercent === undefined ? "—" : `${stf.presentPercent}%`, sub: `${n(stf.notMarked)} not marked • ${n(stf.pendingLeaves)} leave pending`, to: "/hr/attendance", icon: UserCog, tone: "amber" });
    cards.push({ key: "appr", title: "Approvals waiting", value: n(op.pendingApprovals), sub: op.pendingApprovals ? "Needs your decision" : "Nothing pending", to: "/approvals", icon: ClipboardCheck, tone: op.pendingApprovals ? "red" : "green", alert: !!op.pendingApprovals });
    cards.push({ key: "exam", title: "Results published", value: `${n(ex.published)} / ${n(ex.total)}`, sub: ex.endedNotPublished ? `${ex.endedNotPublished} ended, not published` : "All ended exams published", to: "/exam-reports", icon: FileText, tone: ex.endedNotPublished ? "amber" : "green", alert: !!ex.endedNotPublished });
  }
  if (role === "FOUNDER" && fx.fin) cards.push({ key: "surplus", title: "Net surplus (year)", value: cr(fx.fin.surplus), sub: `Income ${cr(fx.fin.income)} • Expenses ${cr(fx.fin.expenses)}`, to: "/founder/finance", icon: IndianRupee, tone: fx.fin.surplus < 0 ? "red" : "green", alert: fx.fin.surplus < 0 });
  if (role === "FOUNDER" && fx.fb) cards.push({ key: "complaints", title: "Open parent complaints", value: n(fx.fb.open + fx.fb.inProgress), sub: `${fx.fb.resolutionPercent ?? "—"}% resolved`, to: "/founder/feedback", icon: FileText, tone: fx.fb.open + fx.fb.inProgress ? "amber" : "green", alert: fx.fb.open + fx.fb.inProgress > 0 });
  cards.push({ key: "notif", title: "Notifications", value: unread === null ? "—" : unread ? `${unread} new` : "No new", sub: "Messages sent to you", to: "/notifications", icon: Bell, tone: unread ? "red" : "teal", alert: !!unread });

  // Routes with students (information, no fee)
  const routes: any[] = (ov?.routes || []).filter((r: any) => (r.students || 0) > 0).slice(0, 5);

  return (
    <div className="space-y-5">
      <div>
        <p className="text-xs text-gray-500">Welcome</p>
        <h2 className="text-lg font-bold text-gray-900">{user?.name || portal?.portalName || "Welcome"}</h2>
        <p className="text-sm text-gray-500">{ROLE_LABEL[role] || portal?.portalName}</p>
      </div>

      {tiles.length === 0 ? (
        <p className="text-sm text-gray-500">Loading…</p>
      ) : (
        <div className="grid grid-cols-3 sm:grid-cols-4 lg:grid-cols-5 gap-x-2 gap-y-5">
          {tiles.map((t, i) => {
            const Icon = ICONS[t.icon || ""] || Circle;
            return (
              <button key={t.path} type="button" onClick={() => navigate(t.path)} className="flex flex-col items-center gap-2 min-w-0 active:scale-95 transition">
                <span className={`tp-icon w-16 h-16 sm:w-[72px] sm:h-[72px] rounded-2xl bg-gradient-to-br ${GRADS[i % GRADS.length]} flex items-center justify-center text-white ring-1 ring-white/30`}>
                  <Icon size={26} />
                </span>
                <span className="text-xs sm:text-sm font-medium text-gray-700 text-center leading-tight">{t.name}</span>
              </button>
            );
          })}
        </div>
      )}

      {/* Information cards — numbers are visible without any click; click opens the full page */}
      <div>
        <p className="text-xs font-bold uppercase tracking-wide text-gray-500 mb-2">At a glance</p>
        {failed && !ov && (role === "TRANSPORT_MANAGER" || role === "DRIVER") && <p className="text-xs text-red-600 mb-2">Could not load transport details. <button className="underline" onClick={load}>Try again</button></p>}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {cards.map((cd) => {
            const Icon = cd.icon;
            const loading = (role === "TRANSPORT_MANAGER" || role === "DRIVER") && !ov && !failed && cd.key !== "notif" && cd.key !== "live";
            return (
              <button key={cd.key} type="button" onClick={() => navigate(cd.to)} className={`text-left rounded-xl border border-gray-200 border-l-4 bg-white p-3 shadow-sm hover:shadow-md transition ${TONE[cd.tone].split(" ")[0]}`}>
                <div className="flex items-center justify-between gap-2">
                  <p className="text-sm font-semibold text-gray-600 flex items-center gap-1.5 min-w-0"><Icon size={15} className="flex-none" /><span className="truncate">{cd.title}</span></p>
                  <ChevronRight size={16} className="text-gray-400 flex-none" />
                </div>
                <p className={`text-2xl font-bold mt-1 ${cd.alert ? TONE[cd.tone].split(" ")[1] : "text-gray-900"}`}>{loading ? "…" : cd.value}</p>
                <p className="text-xs text-gray-500 truncate">{loading ? "Loading" : cd.sub}</p>
              </button>
            );
          })}
        </div>
      </div>

      {role === "FOUNDER" && (fd?.health?.operations?.alerts || []).length > 0 && (
        <div>
          <p className="text-xs font-bold uppercase tracking-wide text-gray-500 mb-2">Needs your attention</p>
          <div className="rounded-xl border border-gray-200 bg-white divide-y divide-gray-100">
            {fd.health.operations.alerts.map((al: any) => (
              <button key={al.key} type="button" onClick={() => navigate(al.link)} className="w-full text-left px-3 py-2.5 flex items-center justify-between gap-2 hover:bg-gray-50">
                <span className={`text-sm font-medium ${al.tone === "danger" ? "text-red-700" : al.tone === "warning" ? "text-amber-700" : "text-sky-700"}`}>{al.title}</span>
                <ChevronRight size={16} className="text-gray-400 flex-none" />
              </button>
            ))}
          </div>
        </div>
      )}

      {routes.length > 0 && (
        <div>
          <p className="text-xs font-bold uppercase tracking-wide text-gray-500 mb-2">Routes with students</p>
          <div className="rounded-xl border border-gray-200 bg-white divide-y divide-gray-100">
            {routes.map((r: any) => (
              <button key={r.id || r.name} type="button" onClick={() => navigate("/transport?tab=routes")} className="w-full text-left px-3 py-2 flex items-center justify-between gap-2 hover:bg-gray-50">
                <span className="min-w-0">
                  <span className="block text-sm font-semibold text-gray-900 truncate">{r.name}</span>
                  <span className="block text-xs text-gray-500 truncate">{r.from} → {r.to} • {r.stops} stops</span>
                </span>
                <span className="text-sm whitespace-nowrap"><b>{r.students}</b> <span className="text-gray-500">students</span></span>
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
