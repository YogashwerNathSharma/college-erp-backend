import React, { useEffect, useMemo, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import axios from "axios";
import toast from "react-hot-toast";
import {
  Bus, MapPin, Users, Plus, Pencil, Trash2, Search, X, RefreshCw, AlertTriangle, CheckCircle, UsersRound,
} from "lucide-react";
import { API_BASE_URL } from "../../config/api";

//////////////////////////////////////////////////////
// 🚌 TRANSPORT MODULE — Vehicles, Routes & Stops, Student Assignment
// Student ko transport dete hi uski monthly fee Fee Collection me
// har mahine "Transport Fee (Route)" ke roop me apne aap jud jaati hai.
//////////////////////////////////////////////////////

const API = `${API_BASE_URL}/api`;

type Tab = "overview" | "assignments" | "routes" | "vehicles";

interface Stop { id?: string; name: string; pickupTime: string; dropTime: string; sequence?: number }
interface RouteRec {
  id: string; name: string; code: string; startLocation: string; endLocation: string;
  distance: number; estimatedTime: number; monthlyFee: number; status: string;
  stops?: Stop[]; _count?: { assignments: number };
}
interface Vehicle {
  id: string; vehicleNo: string; type: string; capacity: number; driverName: string; driverPhone: string;
  driverLicense: string; conductorName?: string | null; conductorPhone?: string | null;
  insuranceExpiry: string; fitnessExpiry: string; permitExpiry: string; fuelType: string; status: string;
  _count?: { assignments: number };
}
interface Assignment {
  id: string; studentId: string; studentName: string; classInfo: string; routeId: string; stopId?: string | null;
  vehicleId: string; assignmentType: string; monthlyFee: number; startDate: string; endDate?: string | null; status: string;
  route?: RouteRec; stop?: Stop | null; vehicle?: Vehicle;
}
interface StudentHit {
  enrollmentId: string; studentId: string; name: string; admissionNo: string; fatherName: string; className: string; sectionName: string;
}

const inputCls = "w-full px-2.5 py-1.5 border border-gray-300 dark:border-slate-600 rounded-md bg-white dark:bg-slate-700 text-sm text-gray-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-amber-400";
const labelCls = "block text-[11px] font-semibold text-gray-600 dark:text-gray-300 mb-0.5";
const panelCls = "bg-white dark:bg-slate-800 rounded-lg border border-gray-200 dark:border-slate-700 shadow-sm min-w-0";
const btnPrimary = "inline-flex items-center gap-1.5 px-3 py-1.5 bg-amber-600 hover:bg-amber-700 text-white rounded-md text-sm font-semibold disabled:opacity-50";
const btnGhost = "inline-flex items-center gap-1.5 px-3 py-1.5 border border-gray-300 dark:border-slate-600 rounded-md text-sm text-gray-700 dark:text-gray-200 hover:bg-gray-50 dark:hover:bg-slate-700";

const rupee = (n: number) => `₹${(n || 0).toLocaleString("en-IN")}`;
const toInputDate = (d?: string | null) => (d ? new Date(d).toISOString().slice(0, 10) : "");
const showDate = (d?: string | null) => (d ? new Date(d).toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" }) : "—");
const monthName = (d?: string | null) => (d ? new Date(d).toLocaleDateString("en-IN", { month: "short", year: "numeric" }) : "");
const firstOfMonth = () => { const d = new Date(); return new Date(d.getFullYear(), d.getMonth(), 1, 12).toISOString().slice(0, 10); };
const daysLeft = (d?: string) => (d ? Math.ceil((new Date(d).getTime() - Date.now()) / 86400000) : 9999);
const errMsg = (e: any, f: string) => e?.response?.data?.message || e?.response?.data?.error || f;
const typeLabel: Record<string, string> = { BOTH: "Pickup + Drop", PICKUP: "Sirf Pickup", DROP: "Sirf Drop" };

function Modal({ title, onClose, children, wide }: { title: string; onClose: () => void; children: React.ReactNode; wide?: boolean }) {
  return (
    <div className="fixed inset-0 z-50 bg-black/40 flex items-start justify-center overflow-y-auto p-3 sm:p-8" onClick={onClose}>
      <div className={`${panelCls} w-full ${wide ? "max-w-3xl" : "max-w-xl"}`} onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between px-4 py-2.5 border-b border-gray-200 dark:border-slate-700">
          <h3 className="text-sm font-bold text-gray-900 dark:text-white">{title}</h3>
          <button onClick={onClose} className="p-1 rounded hover:bg-gray-100 dark:hover:bg-slate-700" aria-label="Band karein"><X className="w-4 h-4" /></button>
        </div>
        <div className="p-4">{children}</div>
      </div>
    </div>
  );
}

function Stat({ icon: Icon, label, value, tone }: { icon: any; label: string; value: string | number; tone: string }) {
  return (
    <div className={`${panelCls} p-3 flex items-center gap-3`}>
      <div className={`w-10 h-10 rounded-lg flex items-center justify-center ${tone}`}><Icon className="w-5 h-5" /></div>
      <div className="min-w-0">
        <p className="text-[11px] text-gray-500 dark:text-gray-400 truncate">{label}</p>
        <p className="text-lg font-bold text-gray-900 dark:text-white">{value}</p>
      </div>
    </div>
  );
}

export default function TransportDashboard() {
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const tab = (params.get("tab") as Tab) || "overview";
  const setTab = (t: Tab) => { const p = new URLSearchParams(params); p.set("tab", t); setParams(p, { replace: true }); };

  const [loading, setLoading] = useState(true);
  const [vehicles, setVehicles] = useState<Vehicle[]>([]);
  const [routes, setRoutes] = useState<RouteRec[]>([]);
  const [assignments, setAssignments] = useState<Assignment[]>([]);

  const loadAll = async () => {
    setLoading(true);
    try {
      const [v, r, a] = await Promise.all([
        axios.get(`${API}/transport/vehicles`, { params: { limit: 500 } }),
        axios.get(`${API}/transport/routes`, { params: { limit: 500 } }),
        axios.get(`${API}/transport/assignments`, { params: { limit: 1000 } }),
      ]);
      setVehicles(v.data?.data?.vehicles || []);
      setRoutes(r.data?.data?.routes || []);
      setAssignments(a.data?.data?.assignments || []);
    } catch (e: any) {
      toast.error(errMsg(e, "Transport data load nahi hua"));
    } finally {
      setLoading(false);
    }
  };
  useEffect(() => { loadAll(); }, []);

  const active = assignments.filter((a) => a.status === "ACTIVE");
  const seatsUsed = (vehicleId: string) => active.filter((a) => a.vehicleId === vehicleId).length;
  const routeStudents = (routeId: string) => active.filter((a) => a.routeId === routeId).length;
  const monthlyDemand = active.reduce((s, a) => s + (a.monthlyFee || 0), 0);
  const docAlerts = vehicles.flatMap((v) =>
    ([["Insurance", v.insuranceExpiry], ["Fitness", v.fitnessExpiry], ["Permit", v.permitExpiry]] as [string, string][])
      .filter(([, d]) => daysLeft(d) <= 30)
      .map(([k, d]) => ({ v, k, d, left: daysLeft(d) }))
  );

  // ═════ VEHICLE FORM ═════
  const emptyVehicle = { vehicleNo: "", type: "BUS", capacity: "40", driverName: "", driverPhone: "", driverLicense: "", conductorName: "", conductorPhone: "", insuranceExpiry: "", fitnessExpiry: "", permitExpiry: "", fuelType: "DIESEL", status: "ACTIVE" };
  const [vForm, setVForm] = useState<any>(null);
  const [vEditId, setVEditId] = useState<string | null>(null);
  const openVehicle = (v?: Vehicle) => {
    setVEditId(v?.id || null);
    setVForm(v ? { ...emptyVehicle, ...v, capacity: String(v.capacity), conductorName: v.conductorName || "", conductorPhone: v.conductorPhone || "", insuranceExpiry: toInputDate(v.insuranceExpiry), fitnessExpiry: toInputDate(v.fitnessExpiry), permitExpiry: toInputDate(v.permitExpiry) } : { ...emptyVehicle });
  };
  const saveVehicle = async () => {
    const f = vForm;
    if (!f.vehicleNo.trim() || !f.driverName.trim() || !f.driverPhone.trim()) { toast.error("Vehicle No, Driver ka naam aur phone zaroori hai"); return; }
    if (!f.insuranceExpiry || !f.fitnessExpiry || !f.permitExpiry) { toast.error("Insurance, Fitness aur Permit ki expiry date bharein"); return; }
    const payload = {
      vehicleNo: f.vehicleNo.trim().toUpperCase(), type: f.type, capacity: parseInt(f.capacity) || 0, driverName: f.driverName.trim(),
      driverPhone: f.driverPhone.trim(), driverLicense: f.driverLicense.trim() || "-", conductorName: f.conductorName || null,
      conductorPhone: f.conductorPhone || null, insuranceExpiry: f.insuranceExpiry, fitnessExpiry: f.fitnessExpiry,
      permitExpiry: f.permitExpiry, fuelType: f.fuelType, status: f.status,
    };
    try {
      if (vEditId) await axios.put(`${API}/transport/vehicles/${vEditId}`, payload);
      else await axios.post(`${API}/transport/vehicles`, payload);
      toast.success(vEditId ? "Vehicle update ho gaya" : "Vehicle jud gaya");
      setVForm(null); loadAll();
    } catch (e: any) { toast.error(errMsg(e, "Vehicle save nahi hua")); }
  };
  const deleteVehicle = async (v: Vehicle) => {
    if (seatsUsed(v.id) > 0) { toast.error(`Is vehicle me ${seatsUsed(v.id)} student hain — pehle unka vehicle badlein`); return; }
    if (!window.confirm(`${v.vehicleNo} delete karein?`)) return;
    try { await axios.delete(`${API}/transport/vehicles/${v.id}`); toast.success("Vehicle delete hua"); loadAll(); }
    catch (e: any) { toast.error(errMsg(e, "Delete nahi hua")); }
  };

  // ═════ ROUTE FORM (with stops) ═════
  const emptyRoute = { name: "", code: "", startLocation: "", endLocation: "School", distance: "", estimatedTime: "", monthlyFee: "", status: "ACTIVE", stops: [] as Stop[] };
  const [rForm, setRForm] = useState<any>(null);
  const [rEdit, setREdit] = useState<RouteRec | null>(null);
  const openRoute = (r?: RouteRec) => {
    setREdit(r || null);
    setRForm(r ? { ...emptyRoute, ...r, distance: String(r.distance ?? ""), estimatedTime: String(r.estimatedTime ?? ""), monthlyFee: String(r.monthlyFee ?? ""), stops: (r.stops || []).map((s) => ({ ...s })) } : { ...emptyRoute, stops: [{ name: "", pickupTime: "07:30", dropTime: "14:00" }] });
  };
  const setStop = (i: number, k: keyof Stop, val: string) => setRForm((f: any) => ({ ...f, stops: f.stops.map((s: Stop, j: number) => (j === i ? { ...s, [k]: val } : s)) }));
  const saveRoute = async () => {
    const f = rForm;
    if (!f.name.trim() || !f.startLocation.trim()) { toast.error("Route ka naam aur Start location zaroori hai"); return; }
    const stops: Stop[] = f.stops.filter((s: Stop) => s.name.trim()).map((s: Stop, i: number) => ({ ...s, name: s.name.trim(), sequence: i + 1 }));
    const payload = {
      name: f.name.trim(), code: (f.code || f.name).trim().toUpperCase().replace(/\s+/g, "-").slice(0, 12),
      startLocation: f.startLocation.trim(), endLocation: f.endLocation.trim() || "School",
      distance: parseFloat(f.distance) || 0, estimatedTime: parseInt(f.estimatedTime) || 0,
      monthlyFee: parseFloat(f.monthlyFee) || 0, status: f.status,
    };
    try {
      if (!rEdit) {
        await axios.post(`${API}/transport/routes`, { ...payload, stops });
      } else {
        await axios.put(`${API}/transport/routes/${rEdit.id}`, payload);
        const old = rEdit.stops || [];
        const keepIds = stops.filter((s) => s.id).map((s) => s.id);
        for (const o of old) if (o.id && !keepIds.includes(o.id)) await axios.delete(`${API}/transport/stops/${o.id}`);
        for (const s of stops) {
          const body = { name: s.name, pickupTime: s.pickupTime, dropTime: s.dropTime, sequence: s.sequence };
          if (s.id) await axios.put(`${API}/transport/stops/${s.id}`, body);
          else await axios.post(`${API}/transport/stops/${rEdit.id}`, body);
        }
        if (rEdit.monthlyFee !== payload.monthlyFee && routeStudents(rEdit.id) > 0) {
          toast("Route ki fee badli hai. Pehle se jude students ki fee nahi badli — unke liye Edit karke nayi fee daalein.", { icon: "ℹ️", duration: 6000 });
        }
      }
      toast.success(rEdit ? "Route update ho gaya" : "Route ban gaya");
      setRForm(null); loadAll();
    } catch (e: any) { toast.error(errMsg(e, "Route save nahi hua")); }
  };
  const deleteRoute = async (r: RouteRec) => {
    if (routeStudents(r.id) > 0) { toast.error(`Is route par ${routeStudents(r.id)} student hain — pehle unka route badlein`); return; }
    if (!window.confirm(`Route "${r.name}" delete karein?`)) return;
    try { await axios.delete(`${API}/transport/routes/${r.id}`); toast.success("Route delete hua"); loadAll(); }
    catch (e: any) { toast.error(errMsg(e, "Delete nahi hua")); }
  };

  // ═════ STUDENT ASSIGNMENT ═════
  const [aForm, setAForm] = useState<any>(null);
  const [aEdit, setAEdit] = useState<Assignment | null>(null);
  const [stuQuery, setStuQuery] = useState("");
  const [stuHits, setStuHits] = useState<StudentHit[]>([]);
  const [stuLoading, setStuLoading] = useState(false);
  const [saving, setSaving] = useState(false);

  const openAssign = (a?: Assignment) => {
    setAEdit(a || null);
    setStuQuery(""); setStuHits([]);
    setAForm(a
      ? { studentId: a.studentId, studentName: a.studentName, classInfo: a.classInfo, routeId: a.routeId, stopId: a.stopId || "", vehicleId: a.vehicleId, assignmentType: a.assignmentType, monthlyFee: String(a.monthlyFee ?? ""), startDate: toInputDate(a.startDate), endDate: toInputDate(a.endDate) }
      : { studentId: "", studentName: "", classInfo: "", routeId: "", stopId: "", vehicleId: "", assignmentType: "BOTH", monthlyFee: "", startDate: firstOfMonth(), endDate: "" });
  };
  const searchStudents = async () => {
    const q = stuQuery.trim();
    if (!q) { toast.error("Naam ya SR No likhein"); return; }
    setStuLoading(true);
    try {
      const body = /^\d+$/.test(q) ? { srNo: q, limit: 30 } : { name: q, limit: 30 };
      const res = await axios.post(`${API}/fees/collection/search-advanced`, body);
      const hits: StudentHit[] = res.data?.results || [];
      setStuHits(hits);
      if (!hits.length) toast.error("Koi student nahi mila");
    } catch (e: any) { toast.error(errMsg(e, "Search nahi hua")); }
    finally { setStuLoading(false); }
  };
  const pickStudent = (s: StudentHit) => {
    const already = active.find((a) => a.studentId === s.studentId);
    if (already) { toast.error(`${s.name} ko pehle se ${already.route?.name || "route"} mila hai — list me Edit karein`); return; }
    setAForm((f: any) => ({ ...f, studentId: s.studentId, studentName: s.name, classInfo: `${s.className}${s.sectionName ? " " + s.sectionName : ""}`.trim() }));
    setStuHits([]);
  };
  const aRoute = routes.find((r) => r.id === aForm?.routeId);
  const onRouteChange = (routeId: string) => {
    const r = routes.find((x) => x.id === routeId);
    setAForm((f: any) => ({ ...f, routeId, stopId: "", monthlyFee: r ? String(r.monthlyFee || 0) : f.monthlyFee }));
  };
  const saveAssign = async () => {
    const f = aForm;
    if (!f.studentId) { toast.error("Pehle student chunein"); return; }
    if (!f.routeId || !f.vehicleId) { toast.error("Route aur Vehicle chunein"); return; }
    const v = vehicles.find((x) => x.id === f.vehicleId);
    const used = seatsUsed(f.vehicleId) - (aEdit && aEdit.vehicleId === f.vehicleId ? 1 : 0);
    if (v && used >= v.capacity && !window.confirm(`${v.vehicleNo} full hai (${used}/${v.capacity}). Phir bhi jodna hai?`)) return;
    if (f.endDate && f.endDate < f.startDate) { toast.error("End date, Start date se pehle nahi ho sakti"); return; }
    setSaving(true);
    try {
      const payload = { ...f, stopId: f.stopId || null, endDate: f.endDate || null, monthlyFee: parseFloat(f.monthlyFee) || 0 };
      const res = aEdit
        ? await axios.put(`${API}/transport/assignments/${aEdit.id}`, payload)
        : await axios.post(`${API}/transport/assignments`, payload);
      const sync = res.data?.data?.feeSync;
      toast.success(aEdit ? "Transport update ho gaya" : "Student ko transport mil gaya");
      if (sync?.message) (sync.success === false ? toast.error : toast.success)(`Fee: ${sync.message}`, { duration: 6000 });
      setAForm(null); loadAll();
      if (!aEdit && params.get("back") === "1") navigate(-1);
    } catch (e: any) { toast.error(errMsg(e, "Save nahi hua")); }
    finally { setSaving(false); }
  };

  // ═════ FROM FEE COLLECTION: ?assignSr=<SR No> → open assign form with that student ═════
  const [srHandled, setSrHandled] = useState(false);
  useEffect(() => {
    const sr = params.get("assignSr");
    if (!sr || srHandled || loading) return;
    setSrHandled(true);
    (async () => {
      try {
        const res = await axios.post(`${API}/fees/collection/search-advanced`, { srNo: sr, limit: 20 });
        const hits: StudentHit[] = res.data?.results || [];
        const s = hits.find((h) => String(h.admissionNo).toLowerCase() === sr.toLowerCase()) || hits[0];
        if (!s) { toast.error(`SR ${sr} ka student nahi mila`); return; }
        const already = active.find((a) => a.studentId === s.studentId);
        if (already) { toast(`${s.name} ko pehle se ${already.route?.name || "route"} mila hai — badalne ke liye Edit karein`); openAssign(already); return; }
        openAssign();
        setAForm((f: any) => ({ ...f, studentId: s.studentId, studentName: s.name, classInfo: `${s.className}${s.sectionName ? " " + s.sectionName : ""}`.trim() }));
      } catch (e: any) { toast.error(errMsg(e, "Student load nahi hua")); }
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [params, loading]);

  // ═════ BULK ASSIGN: ek route par class/section ke kai students ek saath ═════
  const [bForm, setBForm] = useState<any>(null);
  const [bClasses, setBClasses] = useState<{ id: string; name: string }[]>([]);
  const [bSections, setBSections] = useState<{ id: string; name: string }[]>([]);
  const [bStudents, setBStudents] = useState<StudentHit[]>([]);
  const [bPick, setBPick] = useState<Set<string>>(new Set());
  const [bLoading, setBLoading] = useState(false);
  const [bProgress, setBProgress] = useState<{ done: number; total: number; failed: { name: string; msg: string }[] } | null>(null);
  const bRoute = routes.find((r) => r.id === bForm?.routeId);
  const openBulk = () => {
    setBForm({ classId: "", sectionId: "", routeId: "", stopId: "", vehicleId: "", assignmentType: "BOTH", monthlyFee: "", startDate: firstOfMonth(), endDate: "", q: "" });
    setBStudents([]); setBPick(new Set()); setBProgress(null); setBSections([]);
    axios.get(`${API}/class`).then((r) => setBClasses(r.data?.data || [])).catch(() => setBClasses([]));
  };
  const bLoadStudents = async (classId: string, sectionId: string) => {
    setBStudents([]); setBPick(new Set());
    if (!classId) return;
    setBLoading(true);
    try {
      const res = await axios.post(`${API}/fees/collection/search-advanced`, { classId, ...(sectionId ? { sectionId } : {}), limit: 1000 });
      setBStudents(res.data?.results || []);
    } catch (e: any) { toast.error(errMsg(e, "Students load nahi hue")); }
    finally { setBLoading(false); }
  };
  const bOnClass = (classId: string) => {
    setBForm((f: any) => ({ ...f, classId, sectionId: "" }));
    setBSections([]);
    if (classId) axios.get(`${API}/section`, { params: { classId } }).then((r) => setBSections((r.data?.data || []).filter((x: any) => x.isActive !== false))).catch(() => {});
    bLoadStudents(classId, "");
  };
  const bOnSection = (sectionId: string) => { setBForm((f: any) => ({ ...f, sectionId })); bLoadStudents(bForm.classId, sectionId); };
  const assignedOf = (studentId: string) => active.find((a) => a.studentId === studentId);
  const bVisible = bStudents.filter((s) => !bForm?.q || `${s.name} ${s.admissionNo} ${s.fatherName}`.toLowerCase().includes(String(bForm.q).toLowerCase()));
  const bFree = bVisible.filter((s) => !assignedOf(s.studentId));
  const bToggle = (id: string) => setBPick((p) => { const n = new Set(p); n.has(id) ? n.delete(id) : n.add(id); return n; });
  const bAll = () => setBPick((p) => (bFree.every((s) => p.has(s.studentId)) ? new Set([...p].filter((id) => !bFree.some((s) => s.studentId === id))) : new Set([...p, ...bFree.map((s) => s.studentId)])));
  const bVehicle = vehicles.find((v) => v.id === bForm?.vehicleId);
  const bSeatsLeft = bVehicle ? bVehicle.capacity - seatsUsed(bVehicle.id) : 0;
  const saveBulk = async () => {
    const f = bForm;
    const list = bStudents.filter((s) => bPick.has(s.studentId) && !assignedOf(s.studentId));
    if (!list.length) { toast.error("Kam se kam ek student chunein"); return; }
    if (!f.routeId || !f.vehicleId) { toast.error("Route aur Vehicle chunein"); return; }
    if (f.endDate && f.endDate < f.startDate) { toast.error("End date, Start date se pehle nahi ho sakti"); return; }
    if (bVehicle && list.length > bSeatsLeft && !window.confirm(`${bVehicle.vehicleNo} me sirf ${Math.max(0, bSeatsLeft)} seat khali hai, aap ${list.length} students jod rahe hain. Phir bhi jodna hai?`)) return;
    if (!window.confirm(`${list.length} students ko ${bRoute?.name || "route"} (${rupee(parseFloat(f.monthlyFee) || 0)}/mahina) dena hai?\nHar student ki Fee Collection me transport fee apne aap judegi.`)) return;
    const failed: { name: string; msg: string }[] = [];
    setBProgress({ done: 0, total: list.length, failed });
    for (let i = 0; i < list.length; i++) {
      const s = list[i];
      try {
        await axios.post(`${API}/transport/assignments`, {
          studentId: s.studentId, studentName: s.name, classInfo: `${s.className}${s.sectionName ? " " + s.sectionName : ""}`.trim(),
          routeId: f.routeId, stopId: f.stopId || null, vehicleId: f.vehicleId, assignmentType: f.assignmentType,
          monthlyFee: parseFloat(f.monthlyFee) || 0, startDate: f.startDate, endDate: f.endDate || null,
        });
      } catch (e: any) { failed.push({ name: s.name, msg: errMsg(e, "Save nahi hua") }); }
      setBProgress({ done: i + 1, total: list.length, failed: [...failed] });
    }
    const ok = list.length - failed.length;
    if (ok) toast.success(`${ok} students ko transport mil gaya`);
    if (failed.length) toast.error(`${failed.length} students nahi jude — list dekhein`, { duration: 6000 });
    loadAll();
    if (!failed.length) setBForm(null);
    else setBPick(new Set(failed.map((x) => list.find((s) => s.name === x.name)?.studentId).filter(Boolean) as string[]));
  };
  const stopTransport = async (a: Assignment) => {
    if (!window.confirm(`${a.studentName} ka transport aaj se band karein?\nAaj tak ke mahino ki transport fee rahegi, aage ke unpaid mahino se hat jayegi.`)) return;
    try {
      const res = await axios.delete(`${API}/transport/assignments/${a.id}`);
      toast.success("Transport band kiya");
      const sync = res.data?.data?.feeSync;
      if (sync?.message) toast(`Fee: ${sync.message}`, { duration: 6000 });
      loadAll();
    } catch (e: any) { toast.error(errMsg(e, "Band nahi hua")); }
  };
  const resync = async (a: Assignment) => {
    try {
      const res = await axios.post(`${API}/transport/assignments/${a.id}/sync-fee`);
      const d = res.data?.data;
      (d?.success === false ? toast.error : toast.success)(d?.message || "Fee sync ho gayi", { duration: 6000 });
    } catch (e: any) { toast.error(errMsg(e, "Fee sync nahi hui")); }
  };

  // Fee status popup
  const [feeView, setFeeView] = useState<{ a: Assignment; data: any } | null>(null);
  const openFeeStatus = async (a: Assignment) => {
    try {
      const res = await axios.get(`${API}/transport/assignments/${a.id}/fee-status`);
      setFeeView({ a, data: res.data?.data });
    } catch (e: any) { toast.error(errMsg(e, "Fee status nahi mila")); }
  };

  // Assignment list filters
  const [fSearch, setFSearch] = useState("");
  const [fRoute, setFRoute] = useState("");
  const [fStatus, setFStatus] = useState("ACTIVE");
  const shown = useMemo(() => assignments.filter((a) => {
    if (fStatus && a.status !== fStatus) return false;
    if (fRoute && a.routeId !== fRoute) return false;
    const q = fSearch.trim().toLowerCase();
    return !q || a.studentName?.toLowerCase().includes(q) || a.classInfo?.toLowerCase().includes(q);
  }), [assignments, fSearch, fRoute, fStatus]);

  const tabs: { id: Tab; label: string; count?: number }[] = [
    { id: "overview", label: "Overview" },
    { id: "assignments", label: "Students", count: active.length },
    { id: "routes", label: "Routes & Stops", count: routes.length },
    { id: "vehicles", label: "Vehicles", count: vehicles.length },
  ];

  return (
    <div className="space-y-3">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 className="text-xl font-bold text-gray-900 dark:text-white flex items-center gap-2"><Bus className="w-5 h-5 text-amber-600" /> Transport</h1>
          <p className="text-xs text-gray-500 dark:text-gray-400">Student ko route dete hi uski transport fee Fee Collection me har mahine 🚌 ke saath jud jaati hai</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button onClick={loadAll} className={btnGhost}><RefreshCw className="w-4 h-4" /> Refresh</button>
          <button onClick={() => navigate("/transport/tracking")} className={btnGhost}><MapPin className="w-4 h-4" /> Live Tracking</button>
          <button onClick={() => { setTab("assignments"); openBulk(); }} className={btnGhost} title="Ek class/section ke kai students ko ek route par ek saath"><UsersRound className="w-4 h-4" /> Bulk (route-wise)</button>
          <button onClick={() => { setTab("assignments"); openAssign(); }} className={btnPrimary}><Plus className="w-4 h-4" /> Student ko Transport dein</button>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex gap-1 border-b border-gray-200 dark:border-slate-700 overflow-x-auto">
        {tabs.map((t) => (
          <button key={t.id} onClick={() => setTab(t.id)}
            className={`px-3 py-2 text-sm font-semibold whitespace-nowrap border-b-2 -mb-px ${tab === t.id ? "border-amber-600 text-amber-700 dark:text-amber-400" : "border-transparent text-gray-500 hover:text-gray-800 dark:hover:text-gray-200"}`}>
            {t.label}{t.count !== undefined && <span className="ml-1 text-[10px] px-1.5 py-0.5 rounded-full bg-gray-100 dark:bg-slate-700">{t.count}</span>}
          </button>
        ))}
      </div>

      {loading && <div className="p-8 text-center text-sm text-gray-500">Loading…</div>}

      {/* ═════ OVERVIEW ═════ */}
      {!loading && tab === "overview" && (
        <div className="space-y-3">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <Stat icon={Users} label="Transport wale students" value={active.length} tone="bg-indigo-50 text-indigo-600 dark:bg-indigo-900/30" />
            <Stat icon={MapPin} label="Active routes" value={routes.filter((r) => r.status === "ACTIVE").length} tone="bg-blue-50 text-blue-600 dark:bg-blue-900/30" />
            <Stat icon={Bus} label="Vehicles" value={vehicles.length} tone="bg-amber-50 text-amber-600 dark:bg-amber-900/30" />
            <Stat icon={CheckCircle} label="Monthly transport fee" value={rupee(monthlyDemand)} tone="bg-green-50 text-green-600 dark:bg-green-900/30" />
          </div>

          {(routes.length === 0 || vehicles.length === 0) && (
            <div className={`${panelCls} p-4`}>
              <h3 className="text-sm font-bold text-gray-900 dark:text-white mb-2">Shuru kaise karein — 3 steps</h3>
              <ol className="text-sm space-y-1.5 text-gray-700 dark:text-gray-200">
                <li className={vehicles.length ? "line-through text-gray-400" : ""}>1. <button className="text-amber-700 font-semibold underline" onClick={() => { setTab("vehicles"); openVehicle(); }}>Vehicle jodein</button> (Bus/Van, driver, seats)</li>
                <li className={routes.length ? "line-through text-gray-400" : ""}>2. <button className="text-amber-700 font-semibold underline" onClick={() => { setTab("routes"); openRoute(); }}>Route banayein</button> — stops aur monthly fee ke saath</li>
                <li>3. <button className="text-amber-700 font-semibold underline" onClick={() => { setTab("assignments"); openAssign(); }}>Student ko transport dein</button> — fee apne aap Fee Collection me judegi</li>
              </ol>
            </div>
          )}

          {docAlerts.length > 0 && (
            <div className="bg-red-50 dark:bg-red-950/20 border border-red-200 dark:border-red-900/60 rounded-lg p-3">
              <p className="text-sm font-bold text-red-700 dark:text-red-400 flex items-center gap-1.5 mb-1"><AlertTriangle className="w-4 h-4" /> Documents ki expiry (30 din ke andar)</p>
              <ul className="text-xs text-red-700 dark:text-red-300 space-y-0.5">
                {docAlerts.map((x, i) => <li key={i}>{x.v.vehicleNo} — {x.k}: {showDate(x.d)} {x.left < 0 ? "(expire ho chuka)" : `(${x.left} din baki)`}</li>)}
              </ul>
            </div>
          )}

          <div className={panelCls}>
            <div className="px-3 py-2 border-b border-gray-200 dark:border-slate-700 text-sm font-bold text-gray-800 dark:text-gray-100">Route-wise summary</div>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[560px] text-xs">
                <thead className="bg-gray-100 dark:bg-slate-700 text-gray-600 dark:text-gray-300 text-left">
                  <tr><th className="px-2 py-1.5">Route</th><th className="px-2 py-1.5">Stops</th><th className="px-2 py-1.5 text-right">Fee / mahina</th><th className="px-2 py-1.5 text-right">Students</th><th className="px-2 py-1.5 text-right">Monthly fee total</th></tr>
                </thead>
                <tbody className="text-gray-900 dark:text-gray-100">
                  {routes.map((r) => {
                    const st = active.filter((a) => a.routeId === r.id);
                    return (
                      <tr key={r.id} className="border-t border-gray-100 dark:border-slate-700">
                        <td className="px-2 py-1.5 font-semibold">{r.name} <span className="text-gray-500 font-normal">({r.startLocation} → {r.endLocation})</span></td>
                        <td className="px-2 py-1.5">{r.stops?.length || 0}</td>
                        <td className="px-2 py-1.5 text-right">{rupee(r.monthlyFee)}</td>
                        <td className="px-2 py-1.5 text-right">{st.length}</td>
                        <td className="px-2 py-1.5 text-right font-semibold">{rupee(st.reduce((s, a) => s + (a.monthlyFee || 0), 0))}</td>
                      </tr>
                    );
                  })}
                  {routes.length === 0 && <tr><td colSpan={5} className="px-2 py-4 text-center text-gray-500">Abhi koi route nahi hai</td></tr>}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* ═════ STUDENTS / ASSIGNMENTS ═════ */}
      {!loading && tab === "assignments" && (
        <div className={panelCls}>
          <div className="flex flex-wrap items-end gap-2 p-3 border-b border-gray-200 dark:border-slate-700">
            <div className="flex-1 min-w-[180px]"><label className={labelCls}>Student / Class</label><input className={inputCls} value={fSearch} onChange={(e) => setFSearch(e.target.value)} placeholder="Naam ya class likhein" /></div>
            <div className="w-44"><label className={labelCls}>Route</label>
              <select className={inputCls} value={fRoute} onChange={(e) => setFRoute(e.target.value)}><option value="">Sabhi routes</option>{routes.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}</select></div>
            <div className="w-36"><label className={labelCls}>Status</label>
              <select className={inputCls} value={fStatus} onChange={(e) => setFStatus(e.target.value)}><option value="ACTIVE">Chalu</option><option value="INACTIVE">Band</option><option value="">Sabhi</option></select></div>
            <button onClick={openBulk} className={btnGhost}><UsersRound className="w-4 h-4" /> Bulk jodein</button>
            <button onClick={() => openAssign()} className={btnPrimary}><Plus className="w-4 h-4" /> Student jodein</button>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[900px] text-xs">
              <thead className="bg-gray-100 dark:bg-slate-700 text-gray-600 dark:text-gray-300 text-left">
                <tr>
                  <th className="px-2 py-1.5">Student</th><th className="px-2 py-1.5">Route / Stop</th><th className="px-2 py-1.5">Vehicle</th>
                  <th className="px-2 py-1.5">Type</th><th className="px-2 py-1.5 text-right">Fee / mahina</th><th className="px-2 py-1.5">Kab se – kab tak</th>
                  <th className="px-2 py-1.5 text-center">Status</th><th className="px-2 py-1.5 text-center">Action</th>
                </tr>
              </thead>
              <tbody className="text-gray-900 dark:text-gray-100">
                {shown.map((a) => (
                  <tr key={a.id} className="border-t border-gray-100 dark:border-slate-700">
                    <td className="px-2 py-1.5"><span className="font-semibold">{a.studentName}</span><span className="block text-[10px] text-gray-500">{a.classInfo}</span></td>
                    <td className="px-2 py-1.5">{a.route?.name || "—"}<span className="block text-[10px] text-gray-500">{a.stop?.name ? `${a.stop.name} · ${a.stop.pickupTime}` : "Stop nahi chuna"}</span></td>
                    <td className="px-2 py-1.5">{a.vehicle?.vehicleNo || "—"}<span className="block text-[10px] text-gray-500">{a.vehicle?.driverName} {a.vehicle?.driverPhone}</span></td>
                    <td className="px-2 py-1.5">{typeLabel[a.assignmentType] || a.assignmentType}</td>
                    <td className="px-2 py-1.5 text-right font-semibold">{rupee(a.monthlyFee)}</td>
                    <td className="px-2 py-1.5">{monthName(a.startDate)} – {a.endDate ? monthName(a.endDate) : "session end"}</td>
                    <td className="px-2 py-1.5 text-center"><span className={`inline-flex px-1.5 py-0.5 rounded text-[10px] font-bold ${a.status === "ACTIVE" ? "bg-green-100 text-green-700" : "bg-gray-200 text-gray-600"}`}>{a.status === "ACTIVE" ? "CHALU" : "BAND"}</span></td>
                    <td className="px-2 py-1.5">
                      <div className="flex flex-wrap justify-center gap-1">
                        <button onClick={() => openFeeStatus(a)} className="px-2 py-0.5 rounded bg-sky-600 text-white text-[11px] font-semibold" title="Fee me kis mahine kitna juda">🚌 Fee</button>
                        {a.status === "ACTIVE" && <button onClick={() => openAssign(a)} className="p-1 rounded border border-gray-300 dark:border-slate-600" title="Edit"><Pencil className="w-3.5 h-3.5" /></button>}
                        <button onClick={() => resync(a)} className="p-1 rounded border border-gray-300 dark:border-slate-600" title="Fee dobara milayein"><RefreshCw className="w-3.5 h-3.5" /></button>
                        {a.status === "ACTIVE" && <button onClick={() => stopTransport(a)} className="px-2 py-0.5 rounded bg-red-600 text-white text-[11px] font-semibold" title="Transport band karein">Band</button>}
                      </div>
                    </td>
                  </tr>
                ))}
                {shown.length === 0 && <tr><td colSpan={8} className="px-2 py-6 text-center text-gray-500">Koi record nahi. "Student jodein" dabakar transport dein.</td></tr>}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ═════ ROUTES ═════ */}
      {!loading && tab === "routes" && (
        <div className="space-y-2">
          <div className="flex justify-end"><button onClick={() => openRoute()} className={btnPrimary}><Plus className="w-4 h-4" /> Naya Route</button></div>
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
            {routes.map((r) => (
              <div key={r.id} className={`${panelCls} p-3`}>
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="font-bold text-gray-900 dark:text-white truncate">{r.name} <span className="text-[10px] text-gray-500">{r.code}</span></p>
                    <p className="text-xs text-gray-500">{r.startLocation} → {r.endLocation} · {r.distance || 0} km · {r.estimatedTime || 0} min</p>
                  </div>
                  <span className={`text-[10px] font-bold px-1.5 py-0.5 rounded ${r.status === "ACTIVE" ? "bg-green-100 text-green-700" : "bg-gray-200 text-gray-600"}`}>{r.status}</span>
                </div>
                <div className="mt-2 flex items-center justify-between text-sm">
                  <span className="font-bold text-amber-700 dark:text-amber-400">{rupee(r.monthlyFee)} / mahina</span>
                  <span className="text-xs text-gray-600 dark:text-gray-300">{routeStudents(r.id)} students</span>
                </div>
                <ol className="mt-2 text-xs text-gray-700 dark:text-gray-200 space-y-0.5 max-h-32 overflow-auto">
                  {(r.stops || []).map((s, i) => <li key={s.id || i} className="flex justify-between"><span>{i + 1}. {s.name}</span><span className="text-gray-500">↑{s.pickupTime} ↓{s.dropTime}</span></li>)}
                  {!r.stops?.length && <li className="text-gray-400">Koi stop nahi</li>}
                </ol>
                <div className="mt-2 flex gap-2">
                  <button onClick={() => openRoute(r)} className={btnGhost}><Pencil className="w-3.5 h-3.5" /> Edit</button>
                  <button onClick={() => deleteRoute(r)} className={btnGhost}><Trash2 className="w-3.5 h-3.5 text-red-600" /></button>
                </div>
              </div>
            ))}
            {routes.length === 0 && <div className={`${panelCls} p-6 text-center text-sm text-gray-500 md:col-span-2 xl:col-span-3`}>Abhi koi route nahi. "Naya Route" dabayein.</div>}
          </div>
        </div>
      )}

      {/* ═════ VEHICLES ═════ */}
      {!loading && tab === "vehicles" && (
        <div className={panelCls}>
          <div className="flex justify-end p-3 border-b border-gray-200 dark:border-slate-700"><button onClick={() => openVehicle()} className={btnPrimary}><Plus className="w-4 h-4" /> Vehicle jodein</button></div>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[820px] text-xs">
              <thead className="bg-gray-100 dark:bg-slate-700 text-gray-600 dark:text-gray-300 text-left">
                <tr><th className="px-2 py-1.5">Vehicle</th><th className="px-2 py-1.5">Driver</th><th className="px-2 py-1.5">Seats bhare</th><th className="px-2 py-1.5">Insurance</th><th className="px-2 py-1.5">Fitness</th><th className="px-2 py-1.5">Permit</th><th className="px-2 py-1.5 text-center">Status</th><th className="px-2 py-1.5 text-center">Action</th></tr>
              </thead>
              <tbody className="text-gray-900 dark:text-gray-100">
                {vehicles.map((v) => {
                  const used = seatsUsed(v.id);
                  const pct = v.capacity ? Math.min(100, Math.round((used / v.capacity) * 100)) : 0;
                  const exp = (d: string) => { const l = daysLeft(d); return <span className={l < 0 ? "text-red-600 font-bold" : l <= 30 ? "text-amber-600 font-semibold" : ""}>{showDate(d)}</span>; };
                  return (
                    <tr key={v.id} className="border-t border-gray-100 dark:border-slate-700">
                      <td className="px-2 py-1.5"><span className="font-semibold">{v.vehicleNo}</span><span className="block text-[10px] text-gray-500">{v.type} · {v.fuelType}</span></td>
                      <td className="px-2 py-1.5">{v.driverName}<span className="block text-[10px] text-gray-500">{v.driverPhone}</span></td>
                      <td className="px-2 py-1.5 w-40">
                        <div className="flex justify-between text-[10px]"><span>{used}/{v.capacity}</span><span>{Math.max(0, v.capacity - used)} khali</span></div>
                        <div className="h-1.5 bg-gray-200 dark:bg-slate-600 rounded"><div className={`h-1.5 rounded ${pct >= 100 ? "bg-red-500" : pct >= 80 ? "bg-amber-500" : "bg-green-500"}`} style={{ width: `${pct}%` }} /></div>
                      </td>
                      <td className="px-2 py-1.5">{exp(v.insuranceExpiry)}</td>
                      <td className="px-2 py-1.5">{exp(v.fitnessExpiry)}</td>
                      <td className="px-2 py-1.5">{exp(v.permitExpiry)}</td>
                      <td className="px-2 py-1.5 text-center"><span className="text-[10px] font-bold">{v.status}</span></td>
                      <td className="px-2 py-1.5 text-center whitespace-nowrap">
                        <button onClick={() => openVehicle(v)} className="p-1 rounded border border-gray-300 dark:border-slate-600 mr-1" title="Edit"><Pencil className="w-3.5 h-3.5" /></button>
                        <button onClick={() => deleteVehicle(v)} className="p-1 rounded border border-gray-300 dark:border-slate-600" title="Delete"><Trash2 className="w-3.5 h-3.5 text-red-600" /></button>
                      </td>
                    </tr>
                  );
                })}
                {vehicles.length === 0 && <tr><td colSpan={8} className="px-2 py-6 text-center text-gray-500">Abhi koi vehicle nahi.</td></tr>}
              </tbody>
            </table>
          </div>
        </div>
      )}


      {/* ═════ MODAL: BULK ASSIGN (route-wise) ═════ */}
      {bForm && (
        <Modal title="Bulk Transport — ek route par kai students" onClose={() => !bProgress || bProgress.done === bProgress.total ? setBForm(null) : null} wide>
          <div className="space-y-3">
            <div>
              <p className="text-xs font-bold text-gray-700 dark:text-gray-200 mb-1">1. Route, Stop aur Vehicle</p>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                <div><label className={labelCls}>Route *</label>
                  <select className={inputCls} value={bForm.routeId} onChange={(e) => { const r = routes.find((x) => x.id === e.target.value); setBForm((f: any) => ({ ...f, routeId: e.target.value, stopId: "", monthlyFee: r ? String(r.monthlyFee || 0) : f.monthlyFee })); }}>
                    <option value="">— Route chunein —</option>
                    {routes.filter((r) => r.status === "ACTIVE").map((r) => <option key={r.id} value={r.id}>{r.name} ({rupee(r.monthlyFee)})</option>)}
                  </select></div>
                <div><label className={labelCls}>Stop (sab ke liye same)</label>
                  <select className={inputCls} value={bForm.stopId} disabled={!bRoute} onChange={(e) => setBForm((f: any) => ({ ...f, stopId: e.target.value }))}>
                    <option value="">— Stop chunein —</option>
                    {(bRoute?.stops || []).map((s) => <option key={s.id} value={s.id}>{s.name} (↑{s.pickupTime})</option>)}
                  </select></div>
                <div><label className={labelCls}>Vehicle *</label>
                  <select className={inputCls} value={bForm.vehicleId} onChange={(e) => setBForm((f: any) => ({ ...f, vehicleId: e.target.value }))}>
                    <option value="">— Vehicle chunein —</option>
                    {vehicles.filter((v) => v.status !== "INACTIVE").map((v) => { const left = v.capacity - seatsUsed(v.id); return <option key={v.id} value={v.id}>{v.vehicleNo} · {left > 0 ? `${left} seat khali` : "FULL"}</option>; })}
                  </select></div>
              </div>
              <div className="mt-2 grid grid-cols-1 sm:grid-cols-4 gap-2 items-end">
                <div className="flex flex-wrap gap-3 text-sm sm:col-span-1">
                  {(["BOTH", "PICKUP", "DROP"] as const).map((t) => (
                    <label key={t} className="inline-flex items-center gap-1.5 cursor-pointer"><input type="radio" checked={bForm.assignmentType === t} onChange={() => setBForm((f: any) => ({ ...f, assignmentType: t }))} className="accent-amber-600" /> {typeLabel[t]}</label>
                  ))}
                </div>
                <div><label className={labelCls}>Monthly fee (₹)</label><input type="number" min={0} className={inputCls} value={bForm.monthlyFee} onChange={(e) => setBForm((f: any) => ({ ...f, monthlyFee: e.target.value }))} /></div>
                <div><label className={labelCls}>Kis mahine se *</label><input type="date" className={inputCls} value={bForm.startDate} onChange={(e) => setBForm((f: any) => ({ ...f, startDate: e.target.value }))} /></div>
                <div><label className={labelCls}>Kis mahine tak (khali = session end)</label><input type="date" className={inputCls} value={bForm.endDate} onChange={(e) => setBForm((f: any) => ({ ...f, endDate: e.target.value }))} /></div>
              </div>
            </div>

            <div>
              <p className="text-xs font-bold text-gray-700 dark:text-gray-200 mb-1">2. Students chunein</p>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                <div><label className={labelCls}>Class *</label>
                  <select className={inputCls} value={bForm.classId} onChange={(e) => bOnClass(e.target.value)}>
                    <option value="">— Class chunein —</option>{bClasses.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                  </select></div>
                <div><label className={labelCls}>Section</label>
                  <select className={inputCls} value={bForm.sectionId} disabled={!bForm.classId} onChange={(e) => bOnSection(e.target.value)}>
                    <option value="">Sabhi sections</option>{bSections.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
                  </select></div>
                <div><label className={labelCls}>Naam / SR se dhoondhein</label><input className={inputCls} value={bForm.q} onChange={(e) => setBForm((f: any) => ({ ...f, q: e.target.value }))} placeholder="Filter" /></div>
              </div>
              {bForm.classId && (
                <div className="mt-2 border border-gray-200 dark:border-slate-700 rounded">
                  <div className="flex items-center justify-between gap-2 px-3 py-1.5 bg-gray-50 dark:bg-slate-900/50 border-b border-gray-200 dark:border-slate-700 text-sm">
                    <label className="inline-flex items-center gap-2 cursor-pointer font-semibold">
                      <input type="checkbox" className="accent-amber-600 w-4 h-4" checked={bFree.length > 0 && bFree.every((s) => bPick.has(s.studentId))} onChange={bAll} disabled={!bFree.length} />
                      Sab chunein ({bFree.length})
                    </label>
                    <span className="text-xs text-gray-600 dark:text-gray-300"><b>{bPick.size}</b> chune{bVehicle ? ` • ${bVehicle.vehicleNo}: ${Math.max(0, bSeatsLeft)} seat khali` : ""}</span>
                  </div>
                  <div className="max-h-64 overflow-auto">
                    {bLoading ? <p className="p-4 text-center text-sm text-gray-500">Loading...</p>
                      : !bVisible.length ? <p className="p-4 text-center text-sm text-gray-500">Is class/section me koi student nahi</p>
                      : bVisible.map((s) => {
                        const had = assignedOf(s.studentId);
                        return (
                          <label key={s.enrollmentId} className={`flex items-center gap-2 px-3 py-2 border-b border-gray-100 dark:border-slate-700 text-sm ${had ? "opacity-60 cursor-not-allowed" : "cursor-pointer hover:bg-amber-50 dark:hover:bg-slate-700"}`}>
                            <input type="checkbox" className="accent-amber-600 w-4 h-4 flex-none" disabled={!!had} checked={bPick.has(s.studentId)} onChange={() => bToggle(s.studentId)} />
                            <span className="flex-1 min-w-0 truncate"><strong>{s.name}</strong> <span className="text-gray-500 text-xs">SR {s.admissionNo} · {s.className} {s.sectionName}</span></span>
                            {had && <span className="flex-none text-[11px] font-semibold px-1.5 py-0.5 rounded bg-gray-100 dark:bg-slate-700 text-gray-600 dark:text-gray-300">Pehle se: {had.route?.name || "route"}</span>}
                          </label>
                        );
                      })}
                  </div>
                </div>
              )}
            </div>

            {bProgress && (
              <div className="rounded border border-amber-300 dark:border-amber-900/60 bg-amber-50 dark:bg-amber-950/20 p-3 text-sm">
                <div className="flex justify-between mb-1"><span>{bProgress.done < bProgress.total ? "Jod rahe hain..." : "Ho gaya"}</span><b>{bProgress.done}/{bProgress.total}</b></div>
                <div className="h-2 rounded bg-amber-100 dark:bg-slate-700 overflow-hidden"><div className="h-full bg-amber-500" style={{ width: `${(bProgress.done / bProgress.total) * 100}%` }} /></div>
                {bProgress.failed.length > 0 && (
                  <ul className="mt-2 text-xs text-red-700 dark:text-red-300 space-y-0.5 max-h-24 overflow-auto">
                    {bProgress.failed.map((x, i) => <li key={i}>✗ {x.name}: {x.msg}</li>)}
                  </ul>
                )}
              </div>
            )}

            {bPick.size > 0 && bForm.routeId && !bProgress && (
              <div className="bg-amber-50 dark:bg-amber-950/20 border border-amber-300 dark:border-amber-900/60 rounded p-3 text-sm text-amber-900 dark:text-amber-200">
                🚌 <strong>{bPick.size} students</strong> ki Fee Collection me har mahine <strong>Transport Fee ({bRoute?.name}) {rupee(parseFloat(bForm.monthlyFee) || 0)}</strong> judegi — <strong>{monthName(bForm.startDate)}</strong> se <strong>{bForm.endDate ? monthName(bForm.endDate) : "session end"}</strong> tak.
              </div>
            )}

            <div className="flex justify-end gap-2 pt-1">
              <button onClick={() => setBForm(null)} disabled={!!bProgress && bProgress.done < bProgress.total} className={btnGhost}>Close</button>
              <button onClick={saveBulk} disabled={!!bProgress && bProgress.done < bProgress.total} className={btnPrimary}>{bProgress && bProgress.done < bProgress.total ? `Jod rahe hain ${bProgress.done}/${bProgress.total}` : `${bPick.size || ""} Students ko Transport dein`}</button>
            </div>
          </div>
        </Modal>
      )}

      {/* ═════ MODAL: ASSIGN ═════ */}
      {aForm && (
        <Modal title={aEdit ? `Transport Edit — ${aEdit.studentName}` : "Student ko Transport dein"} onClose={() => setAForm(null)} wide>
          <div className="space-y-3">
            {/* Step 1: student */}
            <div>
              <p className="text-xs font-bold text-gray-700 dark:text-gray-200 mb-1">1. Student</p>
              {aForm.studentId ? (
                <div className="flex items-center justify-between bg-green-50 dark:bg-green-950/20 border border-green-200 dark:border-green-900/60 rounded px-3 py-2 text-sm">
                  <span><strong>{aForm.studentName}</strong> <span className="text-gray-500">{aForm.classInfo}</span></span>
                  {!aEdit && <button onClick={() => setAForm((f: any) => ({ ...f, studentId: "", studentName: "", classInfo: "" }))} className="text-xs text-red-600 font-semibold">Badlein</button>}
                </div>
              ) : (
                <div>
                  <div className="flex gap-2">
                    <input className={inputCls} value={stuQuery} onChange={(e) => setStuQuery(e.target.value)} onKeyDown={(e) => e.key === "Enter" && searchStudents()} placeholder="Student ka naam ya SR No likhkar Enter dabayein" autoFocus />
                    <button onClick={searchStudents} disabled={stuLoading} className={btnPrimary}><Search className="w-4 h-4" /> {stuLoading ? "..." : "Khojein"}</button>
                  </div>
                  {stuHits.length > 0 && (
                    <div className="mt-1 max-h-48 overflow-auto border border-gray-200 dark:border-slate-700 rounded">
                      {stuHits.map((s) => (
                        <button key={s.enrollmentId} onClick={() => pickStudent(s)} className="w-full text-left px-3 py-1.5 text-sm hover:bg-amber-50 dark:hover:bg-slate-700 border-b border-gray-100 dark:border-slate-700">
                          <strong>{s.name}</strong> <span className="text-gray-500 text-xs">SR {s.admissionNo} · {s.className} {s.sectionName} · Father: {s.fatherName}</span>
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Step 2: route */}
            <div>
              <p className="text-xs font-bold text-gray-700 dark:text-gray-200 mb-1">2. Route, Stop aur Vehicle</p>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                <div><label className={labelCls}>Route *</label>
                  <select className={inputCls} value={aForm.routeId} onChange={(e) => onRouteChange(e.target.value)}>
                    <option value="">— Route chunein —</option>
                    {routes.filter((r) => r.status === "ACTIVE" || r.id === aForm.routeId).map((r) => <option key={r.id} value={r.id}>{r.name} ({rupee(r.monthlyFee)})</option>)}
                  </select></div>
                <div><label className={labelCls}>Stop</label>
                  <select className={inputCls} value={aForm.stopId} onChange={(e) => setAForm((f: any) => ({ ...f, stopId: e.target.value }))} disabled={!aRoute}>
                    <option value="">— Stop chunein —</option>
                    {(aRoute?.stops || []).map((s) => <option key={s.id} value={s.id}>{s.name} (↑{s.pickupTime})</option>)}
                  </select></div>
                <div><label className={labelCls}>Vehicle *</label>
                  <select className={inputCls} value={aForm.vehicleId} onChange={(e) => setAForm((f: any) => ({ ...f, vehicleId: e.target.value }))}>
                    <option value="">— Vehicle chunein —</option>
                    {vehicles.filter((v) => v.status !== "INACTIVE" || v.id === aForm.vehicleId).map((v) => {
                      const left = v.capacity - seatsUsed(v.id);
                      return <option key={v.id} value={v.id}>{v.vehicleNo} · {left > 0 ? `${left} seat khali` : "FULL"}</option>;
                    })}
                  </select></div>
              </div>
              <div className="mt-2 flex flex-wrap gap-3 text-sm">
                {(["BOTH", "PICKUP", "DROP"] as const).map((t) => (
                  <label key={t} className="inline-flex items-center gap-1.5 cursor-pointer">
                    <input type="radio" checked={aForm.assignmentType === t} onChange={() => setAForm((f: any) => ({ ...f, assignmentType: t }))} className="accent-amber-600" /> {typeLabel[t]}
                  </label>
                ))}
              </div>
            </div>

            {/* Step 3: fee */}
            <div>
              <p className="text-xs font-bold text-gray-700 dark:text-gray-200 mb-1">3. Fee aur samay</p>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                <div><label className={labelCls}>Monthly fee (₹) — route se apne aap</label><input type="number" min={0} className={inputCls} value={aForm.monthlyFee} onChange={(e) => setAForm((f: any) => ({ ...f, monthlyFee: e.target.value }))} /></div>
                <div><label className={labelCls}>Kis mahine se *</label><input type="date" className={inputCls} value={aForm.startDate} onChange={(e) => setAForm((f: any) => ({ ...f, startDate: e.target.value }))} /></div>
                <div><label className={labelCls}>Kis mahine tak (khali = session end)</label><input type="date" className={inputCls} value={aForm.endDate} onChange={(e) => setAForm((f: any) => ({ ...f, endDate: e.target.value }))} /></div>
              </div>
            </div>

            {/* Preview */}
            {aForm.studentId && aForm.routeId && (
              <div className="bg-amber-50 dark:bg-amber-950/20 border border-amber-300 dark:border-amber-900/60 rounded p-3 text-sm text-amber-900 dark:text-amber-200">
                🚌 <strong>Fee Collection me:</strong> {aForm.studentName} ki har mahine ki fee me <strong>Transport Fee ({aRoute?.name}) {rupee(parseFloat(aForm.monthlyFee) || 0)}</strong> judegi —
                {" "}<strong>{monthName(aForm.startDate)}</strong> se <strong>{aForm.endDate ? monthName(aForm.endDate) : "session end"}</strong> tak.
                <span className="block text-xs mt-1 text-amber-800/80 dark:text-amber-300/80">Paid ho chuke mahine nahi badlenge. Concession Fee Collection me dein.</span>
              </div>
            )}

            <div className="flex justify-end gap-2 pt-1">
              <button onClick={() => setAForm(null)} className={btnGhost}>Cancel</button>
              <button onClick={saveAssign} disabled={saving} className={btnPrimary}>{saving ? "Saving..." : aEdit ? "Update karein" : "Transport dein"}</button>
            </div>
          </div>
        </Modal>
      )}

      {/* ═════ MODAL: FEE STATUS ═════ */}
      {feeView && (
        <Modal title={`🚌 Transport fee — ${feeView.a.studentName}`} onClose={() => setFeeView(null)}>
          {!feeView.data?.enrollmentId ? (
            <p className="text-sm text-gray-600">Is student ka enrollment nahi mila.</p>
          ) : feeView.data.months.length === 0 ? (
            <p className="text-sm text-gray-600">Abhi is student ko fee assign nahi hai. Fee assign karte hi transport fee apne aap jud jayegi.</p>
          ) : (
            <>
              <div className="max-h-80 overflow-auto border border-gray-200 dark:border-slate-700 rounded">
                <table className="w-full text-xs">
                  <thead className="sticky top-0 bg-gray-100 dark:bg-slate-700 text-gray-600 dark:text-gray-300"><tr><th className="text-left px-2 py-1">Mahina</th><th className="text-right px-2 py-1">Transport</th><th className="text-right px-2 py-1">Kul fee</th><th className="text-right px-2 py-1">Baki</th><th className="text-center px-2 py-1">Status</th></tr></thead>
                  <tbody className="text-gray-900 dark:text-gray-100">
                    {feeView.data.months.map((m: any) => (
                      <tr key={m.studentFeeId} className="border-t border-gray-100 dark:border-slate-700">
                        <td className="px-2 py-1">{m.month}</td>
                        <td className={`px-2 py-1 text-right ${m.transport > 0 ? "font-bold text-amber-700" : "text-gray-400"}`}>{m.transport > 0 ? `🚌 ${rupee(m.transport)}` : "—"}</td>
                        <td className="px-2 py-1 text-right">{rupee(m.netAmount)}</td>
                        <td className="px-2 py-1 text-right text-red-600">{rupee(m.balanceAmount)}</td>
                        <td className="px-2 py-1 text-center text-[10px] font-bold">{m.status}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <div className="mt-2 flex items-center justify-between">
                <span className="text-sm">Kul transport fee: <strong>{rupee(feeView.data.totalTransport)}</strong></span>
                <button onClick={() => navigate(`/fees/collection?enr=${feeView.data.enrollmentId}`)} className={btnPrimary}>Fee Collection kholein</button>
              </div>
            </>
          )}
        </Modal>
      )}

      {/* ═════ MODAL: ROUTE ═════ */}
      {rForm && (
        <Modal title={rEdit ? `Route Edit — ${rEdit.name}` : "Naya Route"} onClose={() => setRForm(null)} wide>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            <div className="sm:col-span-2"><label className={labelCls}>Route ka naam *</label><input className={inputCls} value={rForm.name} onChange={(e) => setRForm({ ...rForm, name: e.target.value })} placeholder="jaise: Civil Lines Route" /></div>
            <div><label className={labelCls}>Code</label><input className={inputCls} value={rForm.code} onChange={(e) => setRForm({ ...rForm, code: e.target.value })} placeholder="R-1" /></div>
            <div><label className={labelCls}>Kahan se *</label><input className={inputCls} value={rForm.startLocation} onChange={(e) => setRForm({ ...rForm, startLocation: e.target.value })} /></div>
            <div><label className={labelCls}>Kahan tak</label><input className={inputCls} value={rForm.endLocation} onChange={(e) => setRForm({ ...rForm, endLocation: e.target.value })} /></div>
            <div><label className={labelCls}>Monthly fee (₹) *</label><input type="number" min={0} className={inputCls} value={rForm.monthlyFee} onChange={(e) => setRForm({ ...rForm, monthlyFee: e.target.value })} /></div>
            <div><label className={labelCls}>Doori (km)</label><input type="number" min={0} className={inputCls} value={rForm.distance} onChange={(e) => setRForm({ ...rForm, distance: e.target.value })} /></div>
            <div><label className={labelCls}>Samay (minute)</label><input type="number" min={0} className={inputCls} value={rForm.estimatedTime} onChange={(e) => setRForm({ ...rForm, estimatedTime: e.target.value })} /></div>
            <div><label className={labelCls}>Status</label><select className={inputCls} value={rForm.status} onChange={(e) => setRForm({ ...rForm, status: e.target.value })}><option value="ACTIVE">ACTIVE</option><option value="INACTIVE">INACTIVE</option></select></div>
          </div>
          <div className="mt-3">
            <div className="flex items-center justify-between mb-1">
              <p className="text-xs font-bold text-gray-700 dark:text-gray-200">Stops (kram se)</p>
              <button onClick={() => setRForm({ ...rForm, stops: [...rForm.stops, { name: "", pickupTime: "07:30", dropTime: "14:00" }] })} className="text-xs font-semibold text-amber-700">+ Stop jodein</button>
            </div>
            <div className="space-y-1.5">
              {rForm.stops.map((s: Stop, i: number) => (
                <div key={s.id || `n${i}`} className="grid grid-cols-[24px_1fr_96px_96px_28px] gap-1.5 items-center">
                  <span className="text-xs text-gray-500 text-center">{i + 1}</span>
                  <input className={inputCls} value={s.name} onChange={(e) => setStop(i, "name", e.target.value)} placeholder="Stop ka naam" />
                  <input type="time" className={inputCls} value={s.pickupTime} onChange={(e) => setStop(i, "pickupTime", e.target.value)} title="Pickup time" />
                  <input type="time" className={inputCls} value={s.dropTime} onChange={(e) => setStop(i, "dropTime", e.target.value)} title="Drop time" />
                  <button onClick={() => setRForm({ ...rForm, stops: rForm.stops.filter((_: Stop, j: number) => j !== i) })} className="p-1 text-red-600" title="Hatayein"><Trash2 className="w-3.5 h-3.5" /></button>
                </div>
              ))}
              {rForm.stops.length === 0 && <p className="text-xs text-gray-400">Koi stop nahi</p>}
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-3">
            <button onClick={() => setRForm(null)} className={btnGhost}>Cancel</button>
            <button onClick={saveRoute} className={btnPrimary}>Save</button>
          </div>
        </Modal>
      )}

      {/* ═════ MODAL: VEHICLE ═════ */}
      {vForm && (
        <Modal title={vEditId ? `Vehicle Edit — ${vForm.vehicleNo}` : "Vehicle jodein"} onClose={() => setVForm(null)} wide>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            <div><label className={labelCls}>Vehicle No *</label><input className={inputCls} value={vForm.vehicleNo} onChange={(e) => setVForm({ ...vForm, vehicleNo: e.target.value })} placeholder="UP32 AB 1234" /></div>
            <div><label className={labelCls}>Type</label><select className={inputCls} value={vForm.type} onChange={(e) => setVForm({ ...vForm, type: e.target.value })}><option value="BUS">Bus</option><option value="VAN">Van</option><option value="AUTO">Auto</option></select></div>
            <div><label className={labelCls}>Seats *</label><input type="number" min={1} className={inputCls} value={vForm.capacity} onChange={(e) => setVForm({ ...vForm, capacity: e.target.value })} /></div>
            <div><label className={labelCls}>Driver ka naam *</label><input className={inputCls} value={vForm.driverName} onChange={(e) => setVForm({ ...vForm, driverName: e.target.value })} /></div>
            <div><label className={labelCls}>Driver phone *</label><input className={inputCls} value={vForm.driverPhone} onChange={(e) => setVForm({ ...vForm, driverPhone: e.target.value })} /></div>
            <div><label className={labelCls}>Driving License</label><input className={inputCls} value={vForm.driverLicense} onChange={(e) => setVForm({ ...vForm, driverLicense: e.target.value })} /></div>
            <div><label className={labelCls}>Conductor</label><input className={inputCls} value={vForm.conductorName} onChange={(e) => setVForm({ ...vForm, conductorName: e.target.value })} /></div>
            <div><label className={labelCls}>Conductor phone</label><input className={inputCls} value={vForm.conductorPhone} onChange={(e) => setVForm({ ...vForm, conductorPhone: e.target.value })} /></div>
            <div><label className={labelCls}>Fuel</label><select className={inputCls} value={vForm.fuelType} onChange={(e) => setVForm({ ...vForm, fuelType: e.target.value })}><option>DIESEL</option><option>PETROL</option><option>CNG</option><option>ELECTRIC</option></select></div>
            <div><label className={labelCls}>Insurance expiry *</label><input type="date" className={inputCls} value={vForm.insuranceExpiry} onChange={(e) => setVForm({ ...vForm, insuranceExpiry: e.target.value })} /></div>
            <div><label className={labelCls}>Fitness expiry *</label><input type="date" className={inputCls} value={vForm.fitnessExpiry} onChange={(e) => setVForm({ ...vForm, fitnessExpiry: e.target.value })} /></div>
            <div><label className={labelCls}>Permit expiry *</label><input type="date" className={inputCls} value={vForm.permitExpiry} onChange={(e) => setVForm({ ...vForm, permitExpiry: e.target.value })} /></div>
            <div><label className={labelCls}>Status</label><select className={inputCls} value={vForm.status} onChange={(e) => setVForm({ ...vForm, status: e.target.value })}><option value="ACTIVE">ACTIVE</option><option value="MAINTENANCE">MAINTENANCE</option><option value="INACTIVE">INACTIVE</option></select></div>
          </div>
          <div className="flex justify-end gap-2 pt-3">
            <button onClick={() => setVForm(null)} className={btnGhost}>Cancel</button>
            <button onClick={saveVehicle} className={btnPrimary}>Save</button>
          </div>
        </Modal>
      )}
    </div>
  );
}
