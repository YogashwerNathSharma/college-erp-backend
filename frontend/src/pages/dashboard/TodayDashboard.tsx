import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useNavigate } from "react-router-dom";
import axios from "axios";
import {
  IndianRupee, CalendarCheck, UserPlus, Receipt, AlertCircle, Megaphone, FileText, Award, RefreshCw, Printer, MessageCircle, ChevronRight, Users, CheckCircle2, Cake, History,
  LayoutGrid, X, Plus, ArrowUp, ArrowDown, UserCheck, BarChart3, ClipboardList, IdCard, GraduationCap, Clock, UserCog, ScrollText, Bus, BookOpen,
} from "lucide-react";
import { getMenuIndex } from "../../utils/menuIndex";
import { API_BASE_URL } from "../../config/api";
import { printDocument } from "../../utils/print";
import { useAcademicYear } from "../../context/AcademicYearContext";

//////////////////////////////////////////////////////
// TODAY DASHBOARD — action-first, single screen (no page scroll on desktop)
// Data: GET /api/dashboard/today   •   Student search: POST /api/fees/collection/search-advanced
//////////////////////////////////////////////////////

const API = `${API_BASE_URL}/api`;

// Same receipt as Fee Collection / Receipts pages: full (combined) receipt by receipt number
const printReceiptByNo = async (receiptNo: string) => {
  if (!receiptNo) return;
  const win = window.open("", "_blank", "width=900,height=700");
  win?.document.write("<p style='font-family:sans-serif;padding:24px'>Receipt load ho rahi hai...</p>");
  try {
    try {
      const st = await axios.get(`${API}/fees/settings`, { headers: { Authorization: `Bearer ${localStorage.getItem("token")}` } });
      if (st.data?.data) localStorage.setItem("feeSettings", JSON.stringify(st.data.data));
    } catch { /* design cache is optional */ }
    const res = await axios.get(`${API}/fees/collection/combined-receipt`, { headers: { Authorization: `Bearer ${localStorage.getItem("token")}` }, params: { receiptNo } });
    const d = res.data?.data;
    if (!d) { win?.close(); alert("Receipt not found"); return; }
    printDocument("fee_receipt", {
      receiptNo: d.receiptNo, paymentDate: d.paymentDate, studentName: d.studentName, admissionNo: d.admissionNo,
      fatherName: d.fatherName, className: d.className, section: d.section, rollNumber: d.rollNumber, session: d.session,
      feeHead: d.feeHead, feeItems: d.feeItems, amount: d.amount, method: d.method, installmentNet: d.amount, balance: d.balance,
      annualFee: d.annualFee, annualDiscount: d.annualDiscount, totalPaidTillDate: d.totalPaidTillDate, annualBalance: d.annualBalance,
      feePeriod: d.feePeriod, monthLines: d.monthLines, photoUrl: d.photoUrl,
    }, win);
  } catch (e: any) {
    win?.close();
    alert(e?.response?.data?.error || e?.response?.data?.message || "Receipt load nahi hui");
  }
};

type Tone = "orange" | "green" | "blue" | "red" | "purple" | "amber" | "teal" | "pink" | "indigo" | "cyan";
const tone: Record<Tone, { icon: string; text: string; soft: string; border: string; solid: string }> = {
  orange: { icon: "text-orange-600 dark:text-orange-400", text: "text-orange-700 dark:text-orange-300", soft: "bg-orange-50 dark:bg-orange-500/10", border: "border-orange-300 dark:border-orange-500/40", solid: "bg-orange-600 hover:bg-orange-700 text-white" },
  green: { icon: "text-green-600 dark:text-green-400", text: "text-green-700 dark:text-green-300", soft: "bg-green-50 dark:bg-green-500/10", border: "border-green-300 dark:border-green-500/40", solid: "bg-green-600 hover:bg-green-700 text-white" },
  blue: { icon: "text-blue-600 dark:text-blue-400", text: "text-blue-700 dark:text-blue-300", soft: "bg-blue-50 dark:bg-blue-500/10", border: "border-blue-300 dark:border-blue-500/40", solid: "bg-blue-600 hover:bg-blue-700 text-white" },
  red: { icon: "text-red-600 dark:text-red-400", text: "text-red-700 dark:text-red-300", soft: "bg-red-50 dark:bg-red-500/10", border: "border-red-300 dark:border-red-500/40", solid: "bg-red-600 hover:bg-red-700 text-white" },
  purple: { icon: "text-violet-600 dark:text-violet-400", text: "text-violet-700 dark:text-violet-300", soft: "bg-violet-50 dark:bg-violet-500/10", border: "border-violet-300 dark:border-violet-500/40", solid: "bg-violet-600 hover:bg-violet-700 text-white" },
  amber: { icon: "text-amber-600 dark:text-amber-400", text: "text-amber-700 dark:text-amber-300", soft: "bg-amber-50 dark:bg-amber-500/10", border: "border-amber-300 dark:border-amber-500/40", solid: "bg-amber-500 hover:bg-amber-600 text-amber-950" },
  teal: { icon: "text-teal-600 dark:text-teal-400", text: "text-teal-700 dark:text-teal-300", soft: "bg-teal-50 dark:bg-teal-500/10", border: "border-teal-300 dark:border-teal-500/40", solid: "bg-teal-600 hover:bg-teal-700 text-white" },
  pink: { icon: "text-pink-600 dark:text-pink-400", text: "text-pink-700 dark:text-pink-300", soft: "bg-pink-50 dark:bg-pink-500/10", border: "border-pink-300 dark:border-pink-500/40", solid: "bg-pink-600 hover:bg-pink-700 text-white" },
  indigo: { icon: "text-indigo-600 dark:text-indigo-400", text: "text-indigo-700 dark:text-indigo-300", soft: "bg-indigo-50 dark:bg-indigo-500/10", border: "border-indigo-300 dark:border-indigo-500/40", solid: "bg-indigo-600 hover:bg-indigo-700 text-white" },
  cyan: { icon: "text-cyan-600 dark:text-cyan-400", text: "text-cyan-700 dark:text-cyan-300", soft: "bg-cyan-50 dark:bg-cyan-500/10", border: "border-cyan-300 dark:border-cyan-500/40", solid: "bg-cyan-600 hover:bg-cyan-700 text-white" },
};

// Summary (KPI) cards: very light tint of their own colour (light + dark)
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

// Quick-action tile look: soft gradient card + bright gradient icon chip (light + dark)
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

//////////////////////////////////////////////////////
// CUSTOMIZE — catalog of quick actions + widgets the user can pick.
// Every action points to an existing route; widgets use the same /dashboard/today data.
// Saved per user + tenant in localStorage.
//////////////////////////////////////////////////////
type ActionMeta = { id: string; label: string; hint: string; icon: any; t: Tone; to: string; key?: string };
const ACTIONS: ActionMeta[] = [
  { id: "collect", label: "Collect Fee", hint: "Search & print receipt", icon: IndianRupee, t: "orange", to: "/fees/collection", key: "F2" },
  { id: "attendance", label: "Mark Attendance", hint: "Today's attendance", icon: CalendarCheck, t: "green", to: "/attendance", key: "F3" },
  { id: "admission", label: "New Admission", hint: "Add a student", icon: UserPlus, t: "blue", to: "/students/new-admission", key: "F4" },
  { id: "receipts", label: "Receipts", hint: "Find & reprint", icon: Receipt, t: "amber", to: "/fees/receipts" },
  { id: "due", label: "Due Fees", hint: "Who has to pay", icon: AlertCircle, t: "red", to: "/fees/due" },
  { id: "notice", label: "Send Notice", hint: "SMS / WhatsApp", icon: Megaphone, t: "pink", to: "/communication/notices" },
  { id: "marks", label: "Enter Marks", hint: "Exams & results", icon: FileText, t: "purple", to: "/exams" },
  { id: "tc", label: "Certificates", hint: "TC & others", icon: Award, t: "teal", to: "/certificates/tc" },
  { id: "quickadm", label: "Quick Admission", hint: "Fast entry", icon: UserCheck, t: "indigo", to: "/students/quick-admission" },
  { id: "students", label: "All Students", hint: "Search & edit", icon: Users, t: "blue", to: "/students" },
  { id: "ledger", label: "Student Ledger", hint: "Fee history", icon: History, t: "cyan", to: "/fees/ledger" },
  { id: "reminders", label: "Fee Reminders", hint: "Remind parents", icon: MessageCircle, t: "orange", to: "/fees/reminders" },
  { id: "feereport", label: "Fee Reports", hint: "Collection reports", icon: BarChart3, t: "green", to: "/fees/reports" },
  { id: "attreport", label: "Attendance Report", hint: "Class-wise report", icon: ClipboardList, t: "purple", to: "/attendance-dashboard" },
  { id: "admit", label: "Admit Card", hint: "Print admit cards", icon: IdCard, t: "indigo", to: "/exam-admit-card" },
  { id: "idcard", label: "Student ID Card", hint: "Print ID cards", icon: IdCard, t: "cyan", to: "/students/id-card" },
  { id: "promotion", label: "Promotion", hint: "Next class", icon: GraduationCap, t: "teal", to: "/students/promotion" },
  { id: "timetable", label: "Time Table", hint: "Class periods", icon: Clock, t: "amber", to: "/timeTable" },
  { id: "teachers", label: "Teachers", hint: "Staff list", icon: UserCog, t: "blue", to: "/teachers" },
  { id: "teacheratt", label: "Teacher Attendance", hint: "Staff attendance", icon: UserCheck, t: "green", to: "/teacher-attendance" },
  { id: "leave", label: "Leave Requests", hint: "Approve leaves", icon: ScrollText, t: "pink", to: "/hr/leave" },
  { id: "sms", label: "Send SMS", hint: "Bulk SMS", icon: MessageCircle, t: "pink", to: "/communication/sms" },
  { id: "transport", label: "Transport", hint: "Routes & vehicles", icon: Bus, t: "amber", to: "/transport" },
  { id: "library", label: "Library", hint: "Issue / return", icon: BookOpen, t: "teal", to: "/library" },
  { id: "reports", label: "Reports", hint: "All reports", icon: BarChart3, t: "indigo", to: "/reports" },
];
const WIDGETS: { id: string; label: string; group: "Summary cards" | "Panels" }[] = [
  { id: "kpi_fee", label: "Fee collected today", group: "Summary cards" },
  { id: "kpi_overdue", label: "Overdue fees", group: "Summary cards" },
  { id: "kpi_att", label: "Attendance today", group: "Summary cards" },
  { id: "kpi_students", label: "Students count", group: "Summary cards" },
  { id: "kpi_cash", label: "Cash / Online today", group: "Summary cards" },
  { id: "kpi_yesterday", label: "Yesterday collection", group: "Summary cards" },
  { id: "kpi_week", label: "Last 7 days total", group: "Summary cards" },
  { id: "kpi_month", label: "This month collection", group: "Summary cards" },
  { id: "kpi_pending", label: "Total pending fees", group: "Summary cards" },
  { id: "kpi_longdue", label: "Overdue 3+ alag mahine", group: "Summary cards" },
  { id: "kpi_absent", label: "Absent today", group: "Summary cards" },
  { id: "kpi_unmarked", label: "Attendance pending sections", group: "Summary cards" },
  { id: "kpi_teachers", label: "Teachers count", group: "Summary cards" },
  { id: "kpi_leaves", label: "Pending leave requests", group: "Summary cards" },
  { id: "kpi_admissions", label: "New admissions this month", group: "Summary cards" },
  { id: "kpi_birthdays", label: "Birthdays today (count)", group: "Summary cards" },
  { id: "todo", label: "Today's to-do", group: "Panels" },
  { id: "lowatt", label: "Lowest attendance today", group: "Panels" },
  { id: "overdue", label: "Highest overdue fees", group: "Panels" },
  { id: "receipts", label: "Today's receipts", group: "Panels" },
  { id: "week", label: "Last 7 days collection", group: "Panels" },
  { id: "birthdays", label: "Birthdays today", group: "Panels" },
];
const DEFAULT_ACTIONS = ["collect", "attendance", "admission", "receipts", "due", "notice", "marks", "tc"];
const DEFAULT_WIDGETS = ["kpi_fee", "kpi_overdue", "kpi_att", "kpi_students", "todo", "lowatt", "overdue", "receipts", "week", "birthdays"];
const MAX_KPIS = 6; // keeps the dashboard on one screen
const MAX_ACTIONS = 10;
type Prefs = { actions: string[]; widgets: string[] };
// Can this user open this action? Admin: yes. Others: only if the module is in their sidebar menu.
const canOpen = (to: string) => {
  let role = "";
  try { role = String(JSON.parse(localStorage.getItem("user") || "{}")?.role || "").toUpperCase(); } catch {}
  if (role === "ADMIN" || role === "SUPER_ADMIN") return true;
  const menu = getMenuIndex().map((m) => m.path);
  if (!menu.length) return true; // menu not ready yet — re-checked on next render
  const seg = (x: string) => x.split("/")[1] || "";
  return menu.includes(to) || menu.some((m) => seg(m) === seg(to));
};
const prefsKey = () => {
  let u: any = {};
  try { u = JSON.parse(localStorage.getItem("user") || "{}"); } catch {}
  return `todayDash:prefs:v1:${u.tenantId || ""}:${u.id || u._id || u.email || "me"}`;
};
const loadPrefs = (): Prefs => {
  try {
    const p = JSON.parse(localStorage.getItem(prefsKey()) || "null");
    if (p && Array.isArray(p.actions) && Array.isArray(p.widgets)) {
      return {
        actions: p.actions.filter((id: string) => ACTIONS.some((a) => a.id === id)).slice(0, MAX_ACTIONS),
        widgets: p.widgets.filter((id: string) => WIDGETS.some((w) => w.id === id)),
      };
    }
  } catch {}
  return { actions: DEFAULT_ACTIONS, widgets: DEFAULT_WIDGETS };
};
// Tailwind needs full literal class names
const SM_TILE: Record<number, string> = { 1: "sm:grid-cols-1", 2: "sm:grid-cols-2", 3: "sm:grid-cols-3", 4: "sm:grid-cols-4" };
const XL_TILE: Record<number, string> = { 1: "xl:grid-cols-1", 2: "xl:grid-cols-2", 3: "xl:grid-cols-3", 4: "xl:grid-cols-4", 5: "xl:grid-cols-5", 6: "xl:grid-cols-6", 7: "xl:grid-cols-7", 8: "xl:grid-cols-8", 9: "xl:grid-cols-9", 10: "xl:grid-cols-10" };
const XL_KPI: Record<number, string> = { 1: "xl:grid-cols-1", 2: "xl:grid-cols-2", 3: "xl:grid-cols-3", 4: "xl:grid-cols-4", 5: "xl:grid-cols-5", 6: "xl:grid-cols-6" };
const LG_COLS: Record<number, string> = { 1: "lg:grid-cols-1", 2: "lg:grid-cols-2", 3: "lg:grid-cols-3" };

function CustomizePanel({ prefs, onSave, onClose }: { prefs: Prefs; onSave: (p: Prefs) => void; onClose: () => void }) {
  const [actions, setActions] = useState<string[]>(prefs.actions);
  const [widgets, setWidgets] = useState<string[]>(prefs.widgets);
  // Only offer actions this user can open (from the sidebar menu), defaults always allowed
  const allowed = ACTIONS.filter((a) => canOpen(a.to));
  const available = allowed.filter((a) => !actions.includes(a.id));
  const move = (i: number, d: number) => setActions((l) => { const n = [...l]; const j = i + d; if (j < 0 || j >= n.length) return l; [n[i], n[j]] = [n[j], n[i]]; return n; });
  const isKpi = (id: string) => WIDGETS.find((w) => w.id === id)?.group === "Summary cards";
  const kpiCount = widgets.filter(isKpi).length;
  const toggleW = (id: string) => setWidgets((l) => {
    if (l.includes(id)) return l.filter((x) => x !== id);
    if (isKpi(id) && l.filter(isKpi).length >= MAX_KPIS) return l;
    return [...l, id];
  });
  const full = actions.length >= MAX_ACTIONS;
  const sub = "text-[13px] font-bold uppercase tracking-wider text-gray-500 dark:text-gray-400";

  useEffect(() => { const k = (e: KeyboardEvent) => e.key === "Escape" && onClose(); window.addEventListener("keydown", k); return () => window.removeEventListener("keydown", k); }, [onClose]);

  return createPortal(
    <div className="fixed inset-0 z-[1000] flex items-start justify-center p-3 sm:pt-[6vh]">
      <div className="absolute inset-0 bg-black/50 backdrop-blur-sm" onClick={onClose} />
      <div className="relative w-full max-w-3xl max-h-[88vh] flex flex-col rounded-2xl border border-gray-200 dark:border-slate-700 bg-white dark:bg-slate-800 shadow-2xl text-gray-900 dark:text-gray-100">
        <div className="flex items-center justify-between gap-2 px-4 py-3 border-b border-gray-200 dark:border-slate-700">
          <div>
            <h2 className="text-base font-bold text-gray-900 dark:text-white">Dashboard customize karein</h2>
            <p className="text-[13px] text-gray-500 dark:text-gray-400">Jo buttons aur widgets chahiye unhe chuniye — save karte hi dashboard par dikhenge</p>
          </div>
          <button onClick={onClose} className="p-1.5 rounded-lg text-gray-500 hover:bg-gray-100 dark:hover:bg-slate-700" aria-label="Close"><X className="w-5 h-5" /></button>
        </div>

        <div className="flex-1 overflow-auto p-4 grid gap-5 md:grid-cols-[1.35fr_1fr]">
          {/* Quick actions */}
          <div className="min-w-0">
            <p className={sub}>Quick action buttons ({actions.length}/{MAX_ACTIONS})</p>
            <div className="mt-2 space-y-1.5">
              {actions.map((id, i) => {
                const a = ACTIONS.find((x) => x.id === id)!;
                return (
                  <div key={id} className={`flex items-center gap-2 rounded-lg border px-2 py-1.5 ${tileStyle[a.t].card}`}>
                    <span className={`w-7 h-7 flex-none rounded-lg flex items-center justify-center shadow ${tileStyle[a.t].chip}`}><a.icon className="w-4 h-4 text-white" /></span>
                    <span className="flex-1 min-w-0 text-[15px] font-semibold truncate text-gray-900 dark:text-white">{a.label}</span>
                    <button onClick={() => move(i, -1)} disabled={i === 0} className="p-1 rounded text-gray-600 dark:text-gray-300 hover:bg-black/5 dark:hover:bg-white/10 disabled:opacity-30" title="Upar"><ArrowUp className="w-4 h-4" /></button>
                    <button onClick={() => move(i, 1)} disabled={i === actions.length - 1} className="p-1 rounded text-gray-600 dark:text-gray-300 hover:bg-black/5 dark:hover:bg-white/10 disabled:opacity-30" title="Neeche"><ArrowDown className="w-4 h-4" /></button>
                    <button onClick={() => setActions((l) => l.filter((x) => x !== id))} className="p-1 rounded text-red-600 dark:text-red-400 hover:bg-red-500/10" title="Hatayein"><X className="w-4 h-4" /></button>
                  </div>
                );
              })}
              {!actions.length && <p className="text-[15px] text-gray-500 dark:text-gray-400">Koi button nahi chuna — neeche se jodiye</p>}
            </div>
            <p className={`${sub} mt-4`}>Aur jodiye {full && <span className="normal-case font-semibold text-amber-700 dark:text-amber-300">— maximum {MAX_ACTIONS}, pehle koi hatayein</span>}</p>
            <div className="mt-2 flex flex-wrap gap-1.5">
              {available.map((a) => (
                <button key={a.id} disabled={full} onClick={() => setActions((l) => [...l, a.id])}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-gray-300 dark:border-slate-600 bg-white dark:bg-slate-900 text-[13px] font-semibold text-gray-800 dark:text-gray-100 hover:border-indigo-400 hover:bg-indigo-50 dark:hover:bg-slate-700 disabled:opacity-40 disabled:cursor-not-allowed">
                  <Plus className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400" /><a.icon className={`w-3.5 h-3.5 ${tone[a.t].icon}`} />{a.label}
                </button>
              ))}
              {!available.length && <p className="text-[15px] text-gray-500 dark:text-gray-400">Saare buttons jud chuke hain</p>}
            </div>
          </div>

          {/* Widgets */}
          <div className="min-w-0">
            {(["Summary cards", "Panels"] as const).map((g) => (
              <div key={g} className="mb-4">
                <p className={sub}>{g}{g === "Summary cards" && ` (${kpiCount}/${MAX_KPIS})`}</p>
                {g === "Summary cards" && kpiCount >= MAX_KPIS && <p className="mt-1 text-[13px] font-semibold text-amber-700 dark:text-amber-300">Maximum {MAX_KPIS} — naya jodne ke liye pehle koi hatayein</p>}
                <div className="mt-2 space-y-1">
                  {WIDGETS.filter((w) => w.group === g).map((w) => { const off = !widgets.includes(w.id) && w.group === "Summary cards" && kpiCount >= MAX_KPIS; return (
                    <label key={w.id} className={`flex items-center gap-2.5 px-2 py-1.5 rounded-lg ${off ? "opacity-40 cursor-not-allowed" : "cursor-pointer hover:bg-gray-50 dark:hover:bg-slate-700"}`}>
                      <input type="checkbox" disabled={off} checked={widgets.includes(w.id)} onChange={() => toggleW(w.id)} className="w-4 h-4 accent-indigo-600" />
                      <span className="text-[15px] text-gray-800 dark:text-gray-100">{w.label}</span>
                    </label>
                  ); })}
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="flex items-center justify-between gap-2 px-4 py-3 border-t border-gray-200 dark:border-slate-700">
          <button onClick={() => { setActions(DEFAULT_ACTIONS); setWidgets(DEFAULT_WIDGETS); }} className="inline-flex items-center gap-1.5 text-[15px] font-semibold text-gray-600 dark:text-gray-300 hover:underline">
            <RefreshCw className="w-4 h-4" /> Default par wapas
          </button>
          <div className="flex gap-2">
            <button onClick={onClose} className="px-4 py-2 rounded-lg border border-gray-300 dark:border-slate-600 text-[15px] font-semibold text-gray-700 dark:text-gray-200 hover:bg-gray-50 dark:hover:bg-slate-700">Cancel</button>
            <button onClick={() => onSave({ actions, widgets })} className="px-4 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-[15px] font-bold text-white">Save</button>
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
}
const taskTone: Record<string, Tone> = { danger: "red", warning: "amber", info: "blue", accent: "pink" };

const panel = "bg-white dark:bg-slate-800 border border-gray-200 dark:border-slate-700 rounded-xl min-w-0";
const inr = (n: number) => `₹${Math.round(n || 0).toLocaleString("en-IN")}`;
const compact = (n: number) => (n >= 1e7 ? `₹${(n / 1e7).toFixed(2)} Cr` : n >= 1e5 ? `₹${(n / 1e5).toFixed(1)} L` : inr(n));
const istDay = (d: Date | string) => new Date(new Date(d).getTime() + 5.5 * 3600000).toISOString().slice(0, 10);
const receiptsOn = (day: string) => `/fees/receipts?date=${day}&view=day`;
const timeOf = (d: string) => new Date(d).toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" });
const waLink = (phone: string, text: string) => {
  const p = (phone || "").replace(/\D/g, "");
  return `https://wa.me/${p.length === 10 ? "91" + p : p}?text=${encodeURIComponent(text)}`;
};

interface Hit { enrollmentId: string; studentId?: string; name: string; admissionNo: string; fatherName: string; phone: string; className: string; sectionName: string }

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
    <div className="h-full min-h-[80px] flex flex-col items-center justify-center gap-1 text-[15px] text-gray-500 dark:text-gray-400 p-3 text-center">
      {ok && <CheckCircle2 className="w-6 h-6 text-green-500" />}
      {text}
    </div>
  );
}

export default function TodayDashboard() {
  const navigate = useNavigate();
  const { selectedAcademicYearId, selectedAcademicYear, academicYears, setSelectedAcademicYear } = useAcademicYear() as any;

  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [updatedAt, setUpdatedAt] = useState<Date | null>(null);

  // ⚡ last result kept for this browser tab → dashboard paints instantly, then refreshes
  const snapKey = `todayDash:snap:${selectedAcademicYearId || "-"}`;
  const readSnap = () => { try { return JSON.parse(sessionStorage.getItem(snapKey) || "null"); } catch { return null; } };
  const reqId = useRef(0);
  const load = useCallback(async (silent = false, fresh = false) => {
    const id = ++reqId.current; // ignore stale responses (e.g. academic year switched mid-request)
    if (!silent) setLoading(true);
    try {
      const res = await axios.get(`${API}/dashboard/today`, { params: { ...(selectedAcademicYearId ? { academicYearId: selectedAcademicYearId } : {}), ...(fresh ? { fresh: 1 } : {}) }, timeout: 30000 });
      if (id !== reqId.current) return;
      if (res.data?.success === false) throw { response: { data: res.data } };
      setData(res.data?.data || null);
      try { if (res.data?.data) sessionStorage.setItem(snapKey, JSON.stringify(res.data.data)); } catch {}
      setError("");
      setUpdatedAt(new Date());
    } catch (e: any) {
      if (id !== reqId.current) return;
      const msg = e?.response?.data?.message || (e?.code === "ECONNABORTED" ? "Server is taking too long" : e?.message) || "Could not load dashboard";
      const detail = e?.response?.data?.error;
      setError(detail ? `${msg}: ${String(detail).split("\n").filter(Boolean).slice(-1)[0]}` : msg);
    } finally {
      if (id === reqId.current) setLoading(false);
    }
  }, [selectedAcademicYearId, snapKey]);

  // Clear old year's numbers when the academic year changes, then load
  useEffect(() => { const snap = readSnap(); setData(snap); load(!!snap); }, [load]);
  // Live: refresh every 60s while the tab is visible, and right away when user comes back to the tab
  useEffect(() => {
    const tick = setInterval(() => { if (document.visibilityState === "visible") load(true); }, 60000);
    const onVisible = () => { if (document.visibilityState === "visible") load(true); };
    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("focus", onVisible);
    return () => { clearInterval(tick); document.removeEventListener("visibilitychange", onVisible); window.removeEventListener("focus", onVisible); };
  }, [load]);

  // Student/module search now lives in the top navbar (one global search).
  // Session + Live controls are shown in the navbar through this portal slot.
  const [navSlot, setNavSlot] = useState<HTMLElement | null>(null);
  const [prefs, setPrefs] = useState<Prefs>(loadPrefs);
  const [customizing, setCustomizing] = useState(false);
  const savePrefs = (p: Prefs) => {
    setPrefs(p);
    try { localStorage.setItem(prefsKey(), JSON.stringify(p)); } catch {}
    setCustomizing(false);
    // Save on server too → same layout after logout/login, on any device
    axios.put(`${API}/dashboard/prefs`, p).catch(() => {});
  };
  // Load saved layout from server (server wins). If server has none yet, upload this browser's choice.
  useEffect(() => {
    let alive = true;
    axios.get(`${API}/dashboard/prefs`, { timeout: 15000 }).then((r) => {
      if (!alive) return;
      const sp = r.data?.data;
      if (sp && Array.isArray(sp.actions) && Array.isArray(sp.widgets)) {
        const clean: Prefs = {
          actions: sp.actions.filter((id: string) => ACTIONS.some((a) => a.id === id)).slice(0, MAX_ACTIONS),
          widgets: sp.widgets.filter((id: string) => WIDGETS.some((w) => w.id === id)),
        };
        setPrefs(clean);
        try { localStorage.setItem(prefsKey(), JSON.stringify(clean)); } catch {}
      } else {
        try { const local = localStorage.getItem(prefsKey()); if (local) axios.put(`${API}/dashboard/prefs`, JSON.parse(local)).catch(() => {}); } catch {}
      }
    }).catch(() => {});
    return () => { alive = false; };
  }, []);
  const show = (id: string) => prefs.widgets.includes(id);
  // re-render once after the sidebar has published the user's menu (for permission checks)
  const [, setMenuTick] = useState(0);
  useEffect(() => { const t = setTimeout(() => setMenuTick(1), 50); return () => clearTimeout(t); }, []);
  // Highest overdue: compact list with pages
  const [duePage, setDuePage] = useState(0);
  const DUE_PER_PAGE = 6;
  useEffect(() => { setDuePage(0); }, [selectedAcademicYearId]);
  const [remindOpen, setRemindOpen] = useState(false);
  useEffect(() => { setNavSlot(document.getElementById("navbar-page-actions")); }, []);

  // ── Keyboard shortcuts ──
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "F2") { e.preventDefault(); navigate("/fees/collection"); }
      if (e.key === "F3") { e.preventDefault(); navigate("/attendance"); }
      if (e.key === "F4") { e.preventDefault(); navigate("/students/new-admission"); }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [navigate]);

  const fee = data?.fee;
  const att = data?.attendance;
  const unmarkedCount = att?.unmarkedSections?.length || 0;
  const weekMax = useMemo(() => Math.max(1, ...(fee?.week || []).map((d: any) => d.amount)), [fee]);
  const methodText = fee ? Object.entries(fee.byMethod || {}).map(([m, v]) => `${m[0] + m.slice(1).toLowerCase()} ${inr(v as number)}`).join(" • ") : "";

  // live hints from today's data
  const live: Record<string, { hint: string; alert?: boolean }> = {
    attendance: { hint: unmarkedCount ? `${unmarkedCount} sections pending` : "All marked today", alert: unmarkedCount > 0 },
    due: { hint: fee ? `${fee.overdueStudents} students overdue` : "Who has to pay", alert: (fee?.overdueStudents || 0) > 0 },
  };
  const tiles = prefs.actions
    .map((id) => ACTIONS.find((a) => a.id === id))
    .filter((a) => a && canOpen(a.to))
    .map((a) => ({ ...(a as ActionMeta), ...(live[(a as ActionMeta).id] || {}) })) as (ActionMeta & { alert?: boolean })[];

  const kpis = [
    { id: "kpi_fee", label: "Fee collected today", value: fee ? inr(fee.todayAmount) : "—", sub: fee ? `${fee.todayReceipts} receipts${methodText ? " • " + methodText : ""}` : "", t: "green" as Tone, link: "Receipts", to: receiptsOn(istDay(new Date())) },
    { id: "kpi_overdue", label: "Overdue fees", value: fee ? compact(fee.overduePending) : "—", sub: fee ? `${fee.overdueStudents} students • due date nikal chuki • kul baaki ${compact(fee.totalPending)} (aage ki dues milakar)` : "", t: "red" as Tone, link: "Who owes", to: "/fees/due" },
    { id: "kpi_att", label: "Attendance today", value: att ? (att.percent === null ? "Not marked" : `${att.percent}%`) : "—", sub: att ? `${att.present} present, ${att.absent} absent (${att.marked} marked of ${att.totalStudents}) • ${unmarkedCount} sections pending` : "", t: "purple" as Tone, link: "Details", to: "/attendance-dashboard" },
    { id: "kpi_students", label: "Students", value: data ? data.counts.students.toLocaleString("en-IN") : "—", sub: data ? `${data.counts.teachers} teachers • ${data.counts.classes} classes` : "", t: "blue" as Tone, link: "All students", to: "/students" },
  ];
  const wk: any[] = fee?.week || [];
  const weekTotal = wk.reduce((s2: number, d: any) => s2 + (d.amount || 0), 0);
  const yest = wk.length >= 2 ? wk[wk.length - 2].amount || 0 : 0;
  const cashToday = fee?.byMethod?.CASH || 0;
  const todayStr = istDay(new Date());
  const yestStr = wk.length >= 2 ? istDay(wk[wk.length - 2].date) : istDay(new Date(Date.now() - 86400000));
  const nowMonth = new Date().toLocaleDateString("en-IN", { month: "long" });
  kpis.push(
    { id: "kpi_cash", label: "Cash / Online today", value: fee ? inr(cashToday) : "—", sub: fee ? `Cash • Online/other ${inr((fee.todayAmount || 0) - cashToday)}` : "", t: "teal" as Tone, link: "Receipts", to: receiptsOn(todayStr) },
    { id: "kpi_yesterday", label: "Yesterday collection", value: fee ? inr(yest) : "—", sub: fee ? `Today ${inr(fee.todayAmount)} • ${fee.todayAmount >= yest ? "▲ more" : "▼ less"} than yesterday` : "", t: "cyan" as Tone, link: "Receipts", to: receiptsOn(yestStr) },
    { id: "kpi_week", label: "Last 7 days total", value: fee ? compact(weekTotal) : "—", sub: fee ? `Avg ${inr(weekTotal / 7)} per day` : "", t: "green" as Tone, link: "Report", to: "/fees/reports" },
    { id: "kpi_month", label: `${nowMonth} collection`, value: fee ? compact(fee.monthAmount || 0) : "—", sub: fee ? `${fee.monthPayments || 0} payments this month` : "", t: "indigo" as Tone, link: "Report", to: "/fees/reports" },
    { id: "kpi_pending", label: "Total pending fees", value: fee ? compact(fee.totalPending) : "—", sub: fee ? `${compact(fee.overduePending)} already overdue` : "", t: "amber" as Tone, link: "Due list", to: "/fees/due" },
    { id: "kpi_longdue", label: "Overdue 3+ alag mahine", value: fee ? `${fee.longOverdueStudents ?? 0} students` : "—", sub: fee ? `Total ${compact(fee.longOverdueAmount || 0)}` : "", t: "red" as Tone, link: "Who owes", to: "/fees/due" },
    { id: "kpi_absent", label: "Absent today", value: att ? String(att.absent) : "—", sub: att ? `${att.present} present • ${att.marked} marked` : "", t: "pink" as Tone, link: "Details", to: "/attendance-dashboard" },
    { id: "kpi_unmarked", label: "Attendance pending", value: att ? `${unmarkedCount} sections` : "—", sub: att ? (unmarkedCount ? "Abhi tak mark nahi hui" : "Sab sections mark ho gaye") : "", t: "amber" as Tone, link: "Mark now", to: "/attendance" },
    { id: "kpi_teachers", label: "Teachers", value: data ? String(data.counts.teachers) : "—", sub: data ? `${data.counts.classes} classes` : "", t: "blue" as Tone, link: "Teachers", to: "/teachers" },
    { id: "kpi_leaves", label: "Pending leave requests", value: data ? String(data.counts.pendingLeaves ?? 0) : "—", sub: data ? "Staff / teacher leave" : "", t: "purple" as Tone, link: "Review", to: "/hr/leave" },
    { id: "kpi_admissions", label: "New admissions", value: data ? String(data.counts.newAdmissionsMonth ?? 0) : "—", sub: data ? `in ${nowMonth} (this session)` : "", t: "blue" as Tone, link: "Students", to: "/students" },
    { id: "kpi_birthdays", label: "Birthdays today", value: data ? String(data.birthdays?.length || 0) : "—", sub: data ? (data.birthdays?.slice(0, 2).map((b: any) => b.name).join(", ") || "Aaj koi nahi") : "", t: "pink" as Tone, link: "Wish", to: "/communication/sms" },
  );

  const visibleKpis = kpis.filter((k) => show(k.id)).slice(0, MAX_KPIS);
  const col1 = show("todo") || show("lowatt");
  const col2 = show("overdue");
  const col3 = show("receipts") || show("week") || (show("birthdays") && (data?.birthdays?.length || 0) > 0);
  const nCols = [col1, col2, col3].filter(Boolean).length;

  return (
    <div className="flex flex-col gap-3 text-gray-900 dark:text-gray-100 lg:h-[calc(100dvh-7.5rem)] lg:overflow-hidden">
      {/* ═════ Session + Live (shown in top navbar; fallback here on mobile / if slot missing) ═════ */}
      {(() => {
        const bar = (
          <div className="flex items-center gap-2 flex-none">
            {/* Current academic session — always visible */}
            <label className={`h-10 pl-3 pr-1 inline-flex items-center gap-2 rounded-lg border text-[15px] ${selectedAcademicYear && !selectedAcademicYear.isCurrent ? "border-amber-400 bg-amber-50 dark:bg-amber-500/10 dark:border-amber-500/50" : "border-gray-300 dark:border-slate-600 bg-white dark:bg-slate-800"}`}
              title={selectedAcademicYear && !selectedAcademicYear.isCurrent ? "Yeh current session nahi hai — purane/agle saal ka data dikh raha hai" : "Academic session"}>
              <span className="text-[13px] font-semibold text-gray-500 dark:text-gray-400 whitespace-nowrap">Session</span>
              <select
                value={selectedAcademicYearId || ""}
                onChange={(e) => { const y = (academicYears || []).find((a: any) => a.id === e.target.value); if (y) setSelectedAcademicYear(y); }}
                className="h-9 w-auto rounded-md bg-transparent dark:bg-transparent border-0 font-bold text-gray-900 dark:text-white outline-none cursor-pointer pr-1"
                aria-label="Academic session">
                {!selectedAcademicYearId && <option value="">—</option>}
                {(academicYears || []).map((y: any) => (
                  <option key={y.id} value={y.id}>{y.name}</option>
                ))}
              </select>
              {selectedAcademicYear?.isCurrent
                ? <span className="text-[11px] font-bold px-1.5 py-0.5 rounded bg-green-100 text-green-800 dark:bg-green-500/15 dark:text-green-300 whitespace-nowrap">CURRENT</span>
                : selectedAcademicYear ? <span className="text-[11px] font-bold px-1.5 py-0.5 rounded bg-amber-200 text-amber-900 dark:bg-amber-500/20 dark:text-amber-300 whitespace-nowrap">OLD/OTHER</span> : null}
            </label>
            <button onClick={() => setCustomizing(true)} className="h-10 px-3 inline-flex items-center gap-1.5 rounded-lg border border-indigo-300 dark:border-indigo-500/50 bg-indigo-50 dark:bg-indigo-500/10 text-[15px] font-semibold text-indigo-700 dark:text-indigo-300 hover:bg-indigo-100 dark:hover:bg-indigo-500/20" title="Quick action buttons aur widgets apne hisaab se chuniye">
              <LayoutGrid className="w-4 h-4" /><span className="hidden xl:inline">Customize</span>
            </button>
            <button onClick={() => load(false, true)} className="h-10 px-3 inline-flex items-center gap-1.5 rounded-lg border border-gray-300 dark:border-slate-600 bg-white dark:bg-slate-800 text-[15px] font-semibold text-gray-700 dark:text-gray-200 hover:bg-gray-50 dark:hover:bg-slate-700" title="Refresh">
              <span className={`w-2 h-2 rounded-full flex-none ${error ? "bg-red-500" : updatedAt ? "bg-green-500 animate-pulse" : "bg-gray-400"}`} title={error ? "Offline" : "Live"} />
              <RefreshCw className={`w-4 h-4 ${loading ? "animate-spin" : ""}`} />
              <span className="hidden xl:inline">{updatedAt ? `Live • ${timeOf(updatedAt.toISOString())}` : "Refresh"}</span>
            </button>
          </div>
        );
        return (
          <>
            {navSlot && createPortal(bar, navSlot)}
            {/* mobile (navbar slot hidden) or no slot: show here */}
            <section className={`flex-none flex justify-end ${navSlot ? "md:hidden" : ""}`}>{bar}</section>
          </>
        );
      })()}

      {remindOpen && fee && createPortal(
        <div className="fixed inset-0 z-[1000] flex items-start justify-center p-3 sm:pt-[10vh]">
          <div className="absolute inset-0 bg-black/50 backdrop-blur-sm" onClick={() => setRemindOpen(false)} />
          <div className="relative w-full max-w-md rounded-2xl border border-gray-200 dark:border-slate-700 bg-white dark:bg-slate-800 shadow-2xl p-4 text-gray-900 dark:text-gray-100">
            <h2 className="text-base font-bold text-gray-900 dark:text-white">Fee reminder bhejne se pehle check karein</h2>
            <div className="mt-3 grid grid-cols-3 gap-2 text-center">
              <div className="rounded-lg bg-gray-50 dark:bg-slate-900 p-2"><p className="text-xl font-bold">{fee.reminder?.recipients ?? fee.overdueStudents}</p><p className="text-[13px] text-gray-600 dark:text-gray-300">Overdue students</p></div>
              <div className="rounded-lg bg-green-50 dark:bg-green-500/10 p-2"><p className="text-xl font-bold text-green-700 dark:text-green-300">{fee.reminder?.withPhone ?? "—"}</p><p className="text-[13px] text-gray-600 dark:text-gray-300">Phone hai — reminder jaayega</p></div>
              <div className="rounded-lg bg-red-50 dark:bg-red-500/10 p-2"><p className="text-xl font-bold text-red-700 dark:text-red-300">{fee.reminder?.withoutPhone ?? "—"}</p><p className="text-[13px] text-gray-600 dark:text-gray-300">Phone nahi — nahi jaayega</p></div>
            </div>
            <p className="mt-3 text-[13px] font-bold uppercase tracking-wider text-gray-500 dark:text-gray-400">Message ka preview</p>
            <div className="mt-1 rounded-lg border border-gray-200 dark:border-slate-600 bg-gray-50 dark:bg-slate-900 p-2.5 text-[15px]">
              Dear Parent, fee of <b>₹(baaki rakam)</b> is pending for <b>(student ka naam) (class)</b>. Kindly pay at the earliest. - School Office
            </div>
            <p className="mt-2 text-[13px] text-gray-600 dark:text-gray-300">Kul overdue: <b>{compact(fee.overduePending)}</b>. Abhi kuch nahi bheja gaya hai — agle page par class, channel aur message chun kar wahan se bhejein.</p>
            <div className="mt-4 flex justify-end gap-2">
              <button onClick={() => setRemindOpen(false)} className="px-4 py-2 rounded-lg border border-gray-300 dark:border-slate-600 text-[15px] font-semibold text-gray-700 dark:text-gray-200">Cancel</button>
              <button onClick={() => { setRemindOpen(false); navigate("/fees/reminders"); }} className={`px-4 py-2 rounded-lg text-[15px] font-bold ${tone.orange.solid}`}>Aage badhein</button>
            </div>
          </div>
        </div>,
        document.body
      )}

      {customizing && <CustomizePanel prefs={prefs} onSave={savePrefs} onClose={() => setCustomizing(false)} />}

      {/* ═════ Row 2: Action tiles (user-selected) ═════ */}
      {tiles.length > 0 && (
      <section className={`grid grid-cols-2 ${SM_TILE[Math.min(4, tiles.length)]} ${XL_TILE[tiles.length]} gap-2 flex-none`}>
        {tiles.map((t) => (
          <button key={t.id} onClick={() => navigate(t.to)} title={`${t.label} — ${t.hint}`}
            className={`group relative min-w-0 text-left p-2.5 rounded-xl border shadow-sm hover:shadow-lg hover:-translate-y-0.5 transition-all duration-200 ${tileStyle[t.t].card}`}>
            <div className={`flex items-center gap-2 xl:flex-col xl:gap-1 xl:text-center ${t.key ? "lg:pr-6 xl:pr-0" : ""}`}>
              <span className={`w-9 h-9 flex-none rounded-xl flex items-center justify-center shadow-md group-hover:scale-110 transition-transform ${tileStyle[t.t].chip}`}><t.icon className="w-5 h-5 text-white" strokeWidth={2.3} /></span>
              <div className="min-w-0 xl:w-full">
                <p className="text-[15px] xl:text-[13px] font-bold leading-tight line-clamp-2 break-words text-gray-900 dark:text-white">{t.label}</p>
                <p className={`text-[13px] truncate ${t.alert ? "text-red-600 dark:text-red-400 font-semibold" : "text-gray-600 dark:text-gray-300"}`}>
                  {t.alert && <span className="inline-block w-1.5 h-1.5 rounded-full bg-red-500 animate-pulse mr-1 align-middle" />}{t.hint}
                </p>
              </div>
            </div>
            {t.key && <span className="hidden lg:block absolute top-1.5 right-1.5 text-[11px] font-bold text-gray-600 dark:text-gray-300 bg-white/70 dark:bg-slate-900/60 border border-gray-300 dark:border-slate-600 rounded px-1">{t.key}</span>}
          </button>
        ))}
      </section>
      )}

      {error && (
        <div className="flex-none rounded-lg border border-red-300 dark:border-red-500/40 bg-red-50 dark:bg-red-500/10 text-red-700 dark:text-red-300 px-3 py-2 text-[15px] flex items-center justify-between gap-3">
          <span className="min-w-0 truncate" title={error}>{data ? "Live update failed — showing last data. " : ""}{error}</span>
          <button onClick={() => load(false, true)} className="font-bold underline flex-none">Try again</button>
        </div>
      )}
      {!error && (data?.warnings?.length || 0) > 0 && (
        <div className="flex-none rounded-lg border border-amber-300 dark:border-amber-500/40 bg-amber-50 dark:bg-amber-500/10 text-amber-800 dark:text-amber-300 px-3 py-1.5 text-[13px]">
          Some data could not load ({data.warnings.join(", ")}). Baaki dashboard sahi hai.
          {data?.dataIssues?.orphanSections ? ` ${data.dataIssues.orphanSections} section(s) ki class delete ho chuki hai — Academic Setup › Sections mein theek karein.` : ""}
        </div>
      )}

      {/* ═════ Row 3: KPIs (clickable) ═════ */}
      {visibleKpis.length > 0 && (
      <section className={`grid grid-cols-1 ${visibleKpis.length > 1 ? "sm:grid-cols-2" : ""} ${visibleKpis.length > 4 ? "lg:grid-cols-3" : ""} ${XL_KPI[Math.min(MAX_KPIS, visibleKpis.length)]} gap-2 flex-none`}>
        {visibleKpis.map((k) => (
          <button key={k.label} onClick={() => navigate(k.to)} className={`relative min-w-0 text-left px-3 py-2.5 rounded-xl border overflow-hidden bg-gradient-to-br hover:shadow-md hover:-translate-y-px transition ${kpiTint[k.t]}`}>
            <span className={`absolute left-0 top-0 bottom-0 w-1 ${tone[k.t].solid.split(" ")[0]}`} />
            <div className="flex items-center justify-between gap-2">
              <p className="text-[15px] font-semibold text-gray-600 dark:text-gray-300 truncate">{k.label}</p>
              <span className={`text-[13px] font-bold flex items-center ${tone[k.t].text}`}>{k.link}<ChevronRight className="w-3.5 h-3.5" /></span>
            </div>
            <p className={`text-2xl font-bold leading-tight ${k.t === "red" ? tone.red.text : "text-gray-900 dark:text-white"}`}>{loading && !data ? <span className="inline-block w-24 h-6 rounded bg-gray-200 dark:bg-slate-700 animate-pulse" /> : k.value}</p>
            <p className="text-[13px] text-gray-500 dark:text-gray-400 truncate" title={k.sub}>{k.sub || "\u00A0"}</p>
          </button>
        ))}
      </section>
      )}

      {/* ═════ Row 4: Work panels (fill remaining height) ═════ */}
      {nCols === 0 ? (
        <section className="lg:flex-1 lg:min-h-0 rounded-xl border-2 border-dashed border-gray-300 dark:border-slate-600 flex flex-col items-center justify-center gap-2 p-6 text-[15px] text-gray-500 dark:text-gray-400">
          Koi panel select nahi hai
          <button onClick={() => setCustomizing(true)} className="px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white font-semibold">Customize se jodiye</button>
        </section>
      ) : (
      <section className={`grid grid-cols-1 ${LG_COLS[nCols]} gap-3 lg:flex-1 lg:min-h-0`}>
        {/* Column 1: Tasks + attendance */}
        {col1 && (
        <div className="flex flex-col gap-3 min-h-0">
          {show("todo") && (
          <div className={`${panel} flex flex-col lg:flex-1 lg:min-h-0`}>
            <PanelHead title="Today's to-do" count={data?.tasks?.length ?? 0} icon={AlertCircle} t="red" />
            <div className="p-2 space-y-2 overflow-auto lg:flex-1 lg:min-h-0">
              {(data?.tasks || []).map((t: any) => {
                const tt = tone[taskTone[t.tone] || "blue"];
                return (
                  <button key={t.key} onClick={() => navigate(t.link)} className={`w-full flex items-center gap-2 text-left rounded-lg border px-2.5 py-2 ${tt.soft} ${tt.border}`}>
                    <div className="min-w-0 flex-1">
                      <p className="text-[15px] font-bold text-gray-900 dark:text-white">{t.title}</p>
                      <p className="text-[13px] text-gray-600 dark:text-gray-300 truncate">{t.detail}</p>
                    </div>
                    <span className={`flex-none px-2.5 py-1 rounded-md text-[13px] font-bold ${tt.solid}`}>{t.action}</span>
                  </button>
                );
              })}
              {data && !data.tasks?.length && <Empty ok text="All done for today" />}
              {!data && <Empty text={loading ? "Loading…" : "No data — press Try again"} />}
            </div>
          </div>
          )}
          {show("lowatt") && (
          <div className={`${panel} flex flex-col ${show("todo") ? "lg:max-h-[42%]" : "lg:flex-1"} lg:min-h-0`}>
            <PanelHead title="Lowest attendance today" icon={CalendarCheck} t="purple" action="Mark" onAction={() => navigate("/attendance")} />
            <div className="px-3 py-2 space-y-1.5 overflow-auto lg:min-h-0">
              {(att?.lowSections || []).map((s: any) => (
                <button key={s.sectionId} onClick={() => navigate("/attendance-dashboard")} className="w-full flex items-center gap-2 text-[15px]">
                  <span className="w-16 flex-none text-left font-semibold truncate">{s.name}</span>
                  <span className="flex-1 h-2.5 rounded-full bg-gray-200 dark:bg-slate-700 overflow-hidden">
                    <span className={`block h-full rounded-full ${s.percent < 85 ? "bg-amber-500" : "bg-green-500"}`} style={{ width: `${s.percent}%` }} />
                  </span>
                  <span className={`w-12 text-right font-bold ${s.percent < 85 ? tone.amber.text : tone.green.text}`}>{s.percent}%</span>
                </button>
              ))}
              {att && !att.lowSections?.length && <Empty text="No attendance marked yet today" />}
              {!att && <Empty text={loading ? "Loading…" : "No data"} />}
            </div>
          </div>
          )}
        </div>
        )}

        {/* Column 2: Overdue fees */}
        {col2 && (
        <div className={`${panel} flex flex-col min-h-0`}>
          <PanelHead title="Highest overdue fees" count={fee?.overdueStudents} icon={IndianRupee} t="orange" action="Full list" onAction={() => navigate("/fees/due")} />
          <div className="overflow-auto lg:flex-1 lg:min-h-0 divide-y divide-gray-100 dark:divide-slate-700">
            {(data?.defaulters || []).slice(duePage * DUE_PER_PAGE, (duePage + 1) * DUE_PER_PAGE).map((d: any) => (
              <div key={d.enrollmentId} className="flex items-center gap-2 px-3 py-1.5">
                <span className="w-7 h-7 flex-none rounded-full bg-blue-50 dark:bg-blue-500/15 text-blue-700 dark:text-blue-300 text-[13px] font-bold flex items-center justify-center">{d.name.slice(0, 1)}</span>
                <button onClick={() => navigate(`/fees/collection?enr=${d.enrollmentId}`)} className="min-w-0 flex-1 text-left">
                  <p className="text-[15px] font-semibold truncate">{d.name}</p>
                  <p className="text-[13px] text-gray-500 dark:text-gray-400 truncate">{d.className} • {d.months} month{d.months > 1 ? "s" : ""}</p>
                </button>
                <span className="text-[15px] font-bold text-red-600 dark:text-red-400 whitespace-nowrap">{inr(d.amount)}</span>
                <button onClick={() => navigate(`/fees/collection?enr=${d.enrollmentId}`)} className={`px-2 py-1 rounded-md text-[13px] font-bold ${tone.green.solid}`}>Collect</button>
                {d.phone && (
                  <a href={waLink(d.phone, `Dear Parent, fee of ${inr(d.amount)} is pending for ${d.name} (${d.className}). Kindly pay at the earliest. - School Office`)} target="_blank" rel="noreferrer"
                    className="p-1.5 rounded-md border border-green-300 dark:border-green-500/40 text-green-600 dark:text-green-400" title="WhatsApp reminder"><MessageCircle className="w-4 h-4" /></a>
                )}
              </div>
            ))}
            {data && !data.defaulters?.length && <Empty ok text="No overdue fees" />}
            {!data && <Empty text={loading ? "Loading…" : "No data"} />}
          </div>
          {(data?.defaulters?.length || 0) > DUE_PER_PAGE && (() => {
            const pages = Math.ceil(data.defaulters.length / DUE_PER_PAGE);
            return (
              <div className="flex-none flex items-center justify-between gap-2 px-3 py-1.5 border-t border-gray-200 dark:border-slate-700 text-[13px] text-gray-600 dark:text-gray-300">
                <button disabled={duePage === 0} onClick={() => setDuePage((p) => p - 1)} className="px-2 py-1 rounded border border-gray-300 dark:border-slate-600 font-semibold disabled:opacity-40">‹ Prev</button>
                <span>Page {duePage + 1}/{pages} • top {data.defaulters.length} of {fee?.overdueStudents}</span>
                <button disabled={duePage >= pages - 1} onClick={() => setDuePage((p) => p + 1)} className="px-2 py-1 rounded border border-gray-300 dark:border-slate-600 font-semibold disabled:opacity-40">Next ›</button>
              </div>
            );
          })()}
          {(fee?.overdueStudents || 0) > 0 && (
            <div className="p-2 border-t border-gray-200 dark:border-slate-700 flex-none">
              <button onClick={() => setRemindOpen(true)} className={`w-full py-2 rounded-lg text-[15px] font-bold ${tone.orange.solid}`}>Send reminder to {fee.overdueStudents} parents…</button>
            </div>
          )}
        </div>
        )}

        {/* Column 3: Receipts + week + birthdays */}
        {col3 && (
        <div className="flex flex-col gap-3 min-h-0">
          {show("receipts") && (
          <div className={`${panel} flex flex-col lg:flex-1 lg:min-h-0`}>
            <PanelHead title="Today's receipts" count={fee?.todayReceipts} icon={History} t="green" action="All" onAction={() => navigate(receiptsOn(istDay(new Date())))} />
            <div className="overflow-auto lg:flex-1 lg:min-h-0 divide-y divide-gray-100 dark:divide-slate-700">
              {(data?.receipts || []).map((r: any) => (
                <div key={r.receiptNo} className="flex items-center gap-2 px-3 py-1.5">
                  <button onClick={() => r.enrollmentId && navigate(`/fees/collection?enr=${r.enrollmentId}`)} className="min-w-0 flex-1 text-left">
                    <p className="text-[15px] font-semibold truncate">{r.studentName}</p>
                    <p className="text-[13px] text-gray-500 dark:text-gray-400 truncate">{timeOf(r.time)} • {r.method} • {r.receiptNo}</p>
                  </button>
                  <span className="text-[15px] font-bold text-green-700 dark:text-green-400">{inr(r.amount)}</span>
                  <button onClick={() => printReceiptByNo(String(r.receiptNo || ""))} className="p-1.5 rounded-md border border-gray-300 dark:border-slate-600" title="Print receipt"><Printer className="w-4 h-4" /></button>
                </div>
              ))}
              {data && !data.receipts?.length && <Empty text="No fee collected yet today" />}
              {!data && <Empty text={loading ? "Loading…" : "No data"} />}
            </div>
          </div>
          )}
          {show("week") && (
          <div className={`${panel} flex-none`}>
            <PanelHead title="Last 7 days collection" icon={IndianRupee} t="orange" action="Report" onAction={() => navigate("/fees/reports")} />
            <div className="flex items-end gap-1.5 h-24 px-3 pt-4 pb-1">
              {(fee?.week || []).map((d: any) => (
                <button key={d.date} onClick={() => navigate(receiptsOn(istDay(d.date)))} className="flex-1 h-full flex flex-col items-center justify-end gap-0.5 min-w-0" title={`${d.label}: ${inr(d.amount)}`}>
                  <span className={`text-[11px] font-semibold ${d.label === "Today" ? tone.orange.text : "text-gray-500 dark:text-gray-400"}`}>{d.amount ? compact(d.amount).replace("₹", "") : "0"}</span>
                  <span className={`w-full rounded-t ${d.label === "Today" ? "bg-orange-500" : "bg-slate-300 dark:bg-slate-600"}`} style={{ height: `${Math.max(4, (d.amount / weekMax) * 100)}%` }} />
                  <span className={`text-[12px] ${d.label === "Today" ? `font-bold ${tone.orange.text}` : "text-gray-500 dark:text-gray-400"}`}>{d.label}</span>
                </button>
              ))}
            </div>
          </div>
          )}
          {show("birthdays") && (data?.birthdays?.length || 0) > 0 && (
            <div className={`${panel} flex-none px-3 py-2 flex items-center gap-2`}>
              <Cake className="w-4 h-4 flex-none text-pink-500" />
              <p className="text-[15px] truncate flex-1"><span className="font-bold">Birthdays:</span> {data.birthdays.map((b: any) => `${b.name} (${b.className})`).join(", ")}</p>
              <button onClick={() => navigate("/communication/sms")} className={`px-2 py-1 rounded-md text-[13px] font-bold flex-none ${tone.pink.solid}`}>Wish</button>
            </div>
          )}
        </div>
        )}
      </section>
      )}

      <div className="flex-none hidden lg:flex items-center justify-between text-[13px] text-gray-500 dark:text-gray-400">
        <span className="flex items-center gap-1"><Users className="w-3.5 h-3.5" /> Shortcuts: Ctrl+K search • F2 Collect Fee • F3 Attendance • F4 Admission</span>
      </div>
    </div>
  );
}
