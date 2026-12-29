import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useNavigate } from "react-router-dom";
import axios from "axios";
import {
  IndianRupee, CalendarCheck, UserPlus, Receipt, AlertCircle, Megaphone, FileText, Award, RefreshCw, Printer, MessageCircle, ChevronRight, Users, CheckCircle2, Cake, History,
  LayoutGrid, X, Plus, ArrowUp, ArrowDown, UserCheck, BarChart3, ClipboardList, IdCard, GraduationCap, Clock, UserCog, ScrollText, Bus, BookOpen, Wallet,
} from "lucide-react";
import { getMenuIndex } from "../../utils/menuIndex";
import { API_BASE_URL } from "../../config/api";
import { printDocument } from "../../utils/print";
import { useAcademicYear } from "../../context/AcademicYearContext";
import "../../dashboardStyles.css";
import { DASH_STYLES } from "../../utils/dashboardStyleList";
import PlanStatusCard from "../../components/dashboard/PlanStatusCard";
// Optional widget: loaded only when the user adds "School health overview"
const SchoolHealthPanel = React.lazy(() => import("./SchoolHealthPanel"));
const AcademicsPanel = React.lazy(() => import("./AcademicsPanel"));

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
const WIDGETS: { id: string; label: string; group: "Summary cards" | "Graph cards" | "Panels" }[] = [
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
  { id: "p_feesummary", label: "Fee summary (collected / due)", group: "Panels" },
  { id: "p_modes", label: "Today by payment mode", group: "Panels" },
  { id: "p_classdue", label: "Class-wise fee due", group: "Panels" },
  { id: "p_attsummary", label: "Attendance summary", group: "Panels" },
  { id: "p_counts", label: "School at a glance", group: "Panels" },
  { id: "p_longdue", label: "Overdue 3+ months", group: "Panels" },
  { id: "p_health", label: "School health overview", group: "Panels" },
  { id: "p_academics", label: "Academic performance analytics", group: "Panels" },
  { id: "g_today", label: "Today's collection (by mode)", group: "Graph cards" },
  { id: "g_due", label: "Total fee due (by class)", group: "Graph cards" },
  { id: "g_collected", label: "Total fee collected vs due", group: "Graph cards" },
  { id: "g_gender", label: "Students by gender", group: "Graph cards" },
  { id: "g_genderclass", label: "Gender by class", group: "Graph cards" },
  { id: "g_monthly", label: "Monthly collection (12 months)", group: "Graph cards" },
  { id: "g_class", label: "Students per class", group: "Graph cards" },
  { id: "g_feestatus", label: "Students by fee status", group: "Graph cards" },
  { id: "g_att", label: "Attendance today", group: "Graph cards" },
  { id: "g_mode", label: "Collection by payment mode (12 months)", group: "Graph cards" },
];
const DEFAULT_ACTIONS = ["collect", "attendance", "admission", "receipts", "due", "notice", "marks", "tc"];
const DEFAULT_WIDGETS = ["kpi_fee", "kpi_overdue", "kpi_att", "kpi_students", "todo", "lowatt", "overdue", "receipts", "week", "birthdays"];
const MAX_KPIS = 7; // keeps the dashboard on one screen
const MAX_GRAPHS = 4; // graph cards shown at a time
const MAX_ACTIONS = 10;
type Box = { x: number; y: number; w: number; h: number }; // x,w in 1/24 canvas columns, y,h in px
type Layout = Record<string, Box>;
type Prefs = { actions: string[]; widgets: string[]; layout?: Layout; dock?: string[]; style?: string };
const STYLE_IDS = DASH_STYLES.map((x) => x.id);
const STYLE_LABELS: Record<string, string> = Object.fromEntries(DASH_STYLES.map((x) => [x.id, x.name]));
const COLS = 24, MIN_W = 4, MIN_H = 80;
const PANEL_IDS = ["todo", "lowatt", "overdue", "receipts", "week", "birthdays", "p_feesummary", "p_modes", "p_classdue", "p_attsummary", "p_counts", "p_longdue", "p_health", "p_academics"];
const CHART_PANELS = ["p_feesummary", "p_classdue"]; // these read /dashboard/charts
const DEF_SIZE: Record<string, { w: number; h: number }> = {
  g: { w: 6, h: 220 }, graphs: { w: 24, h: 290 }, todo: { w: 8, h: 320 }, lowatt: { w: 8, h: 320 }, overdue: { w: 8, h: 320 },
  receipts: { w: 8, h: 320 }, week: { w: 8, h: 320 }, birthdays: { w: 8, h: 320 },
  p_feesummary: { w: 8, h: 320 }, p_modes: { w: 8, h: 320 }, p_classdue: { w: 8, h: 320 }, p_attsummary: { w: 8, h: 320 }, p_counts: { w: 8, h: 320 }, p_longdue: { w: 8, h: 320 }, p_health: { w: 12, h: 460 }, p_academics: { w: 12, h: 460 },
};
const sanitizeLayout = (l: any): Layout => {
  const o: Layout = {};
  if (l && typeof l === "object") {
    for (const [id, b] of Object.entries<any>(l)) {
      if ((id !== "graphs" && !WIDGETS.some((w) => w.id === id)) || !b || ![b.x, b.y, b.w, b.h].every((n) => Number.isFinite(n))) continue;
      const w = Math.min(COLS, Math.max(MIN_W, Math.round(b.w)));
      o[id] = { x: Math.min(COLS - w, Math.max(0, Math.round(b.x))), y: Math.max(0, Math.round(b.y)), w, h: Math.max(MIN_H, Math.round(b.h)) };
    }
  }
  return o;
};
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
        layout: sanitizeLayout(p.layout),
        dock: Array.isArray(p.dock) ? p.dock.filter((x: any) => typeof x === "string").slice(0, 20) : [],
        style: typeof p.style === "string" ? p.style : undefined,
      };
    }
  } catch {}
  return { actions: DEFAULT_ACTIONS, widgets: DEFAULT_WIDGETS, layout: {} };
};
// Tailwind needs full literal class names
const SM_TILE: Record<number, string> = { 1: "sm:grid-cols-1", 2: "sm:grid-cols-2", 3: "sm:grid-cols-3", 4: "sm:grid-cols-4" };
const XL_TILE: Record<number, string> = { 1: "xl:grid-cols-1", 2: "xl:grid-cols-2", 3: "xl:grid-cols-3", 4: "xl:grid-cols-4", 5: "xl:grid-cols-5", 6: "xl:grid-cols-6", 7: "xl:grid-cols-7", 8: "xl:grid-cols-8", 9: "xl:grid-cols-9", 10: "xl:grid-cols-10" };
const XL_KPI: Record<number, string> = { 1: "xl:grid-cols-1", 2: "xl:grid-cols-2", 3: "xl:grid-cols-3", 4: "xl:grid-cols-4", 5: "xl:grid-cols-5", 6: "xl:grid-cols-6", 7: "xl:grid-cols-7" };

function CustomizePanel({ prefs, onSave, onClose }: { prefs: Prefs; onSave: (p: Prefs) => void; onClose: () => void }) {
  const [actions, setActions] = useState<string[]>(prefs.actions);
  const [widgets, setWidgets] = useState<string[]>(prefs.widgets);
  const [style, setStyle] = useState<string>(() => { let v = ""; try { v = localStorage.getItem("todayDash:styleId") || ""; } catch {} return [v, prefs.style || ""].find((x) => STYLE_IDS.includes(x)) || "basic"; });
  // Only offer actions this user can open (from the sidebar menu), defaults always allowed
  const allowed = ACTIONS.filter((a) => canOpen(a.to));
  const available = allowed.filter((a) => !actions.includes(a.id));
  const move = (i: number, d: number) => setActions((l) => { const n = [...l]; const j = i + d; if (j < 0 || j >= n.length) return l; [n[i], n[j]] = [n[j], n[i]]; return n; });
  const isKpi = (id: string) => WIDGETS.find((w) => w.id === id)?.group === "Summary cards";
  const kpiCount = widgets.filter(isKpi).length;
  const isGraph = (id: string) => WIDGETS.find((w) => w.id === id)?.group === "Graph cards";
  const graphCount = widgets.filter(isGraph).length;
  const toggleW = (id: string) => setWidgets((l) => {
    if (l.includes(id)) return l.filter((x) => x !== id);
    if (isKpi(id) && l.filter(isKpi).length >= MAX_KPIS) return l;
    if (isGraph(id) && l.filter(isGraph).length >= MAX_GRAPHS) return l;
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
            <div className="mb-4">
              <p className={sub}>Card style</p>
              <select value={style} onChange={(e) => setStyle(e.target.value)} className="mt-2 w-full h-9 rounded-lg border border-gray-300 dark:border-slate-600 bg-white dark:bg-slate-700 px-2 text-[15px] text-gray-900 dark:text-white">
                {STYLE_IDS.map((id) => <option key={id} value={id}>{STYLE_LABELS[id]}</option>)}
              </select>
              <p className="mt-1 text-[13px] text-gray-500 dark:text-gray-400">Previews: Settings → Desktop Style</p>
            </div>
            {(["Summary cards", "Graph cards", "Panels"] as const).map((g) => (
              <div key={g} className="mb-4">
                <p className={sub}>{g}{g === "Summary cards" && ` (${kpiCount}/${MAX_KPIS})`}{g === "Graph cards" && ` (${graphCount}/${MAX_GRAPHS})`}</p>
                {g === "Graph cards" && <p className="mt-0.5 text-[13px] text-gray-500 dark:text-gray-400">Pick up to {MAX_GRAPHS} — selected graphs appear one below the other in the right-side widget bar</p>}
                {g === "Graph cards" && graphCount >= MAX_GRAPHS && <p className="mt-1 text-[13px] font-semibold text-amber-700 dark:text-amber-300">Maximum {MAX_GRAPHS} — remove one to add another</p>}
                {g === "Summary cards" && kpiCount >= MAX_KPIS && <p className="mt-1 text-[13px] font-semibold text-amber-700 dark:text-amber-300">Maximum {MAX_KPIS} — naya jodne ke liye pehle koi hatayein</p>}
                <div className="mt-2 space-y-1">
                  {WIDGETS.filter((w) => w.group === g).map((w) => { const off = !widgets.includes(w.id) && ((w.group === "Summary cards" && kpiCount >= MAX_KPIS) || (w.group === "Graph cards" && graphCount >= MAX_GRAPHS)); return (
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
            <button onClick={() => onSave({ actions, widgets, style })} className="px-4 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-[15px] font-bold text-white">Save</button>
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
}
const taskTone: Record<string, Tone> = { danger: "red", warning: "amber", info: "blue", accent: "pink" };

const panel = "bg-white dark:bg-slate-800 border border-gray-200 dark:border-slate-700 rounded-xl min-w-0 dash-panel";
// Phase 2: trend text appended to an existing KPI sub-line. Hidden when there is no real previous value.
const vs = (cur: any, prev: any, label: string) => {
  if (typeof cur !== "number" || typeof prev !== "number" || prev <= 0) return "";
  const p = Math.round(((cur - prev) / prev) * 100);
  return ` • ${p > 0 ? "▲" : p < 0 ? "▼" : "="} ${Math.abs(p)}% vs ${label}`;
};
const vsPts = (cur: any, prev: any, label: string) => {
  if (typeof cur !== "number" || typeof prev !== "number") return "";
  const d = Math.round((cur - prev) * 10) / 10;
  return ` • ${d > 0 ? "▲" : d < 0 ? "▼" : "="} ${Math.abs(d)} pts vs ${label}`;
};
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

// ── Graph cards (plain SVG/CSS — same look as the existing week bars, no extra library) ──
const GCOL = ["#6366f1", "#f97316", "#10b981", "#ec4899", "#0ea5e9", "#eab308"];
type Part = { label: string; value: number; color: string };
function GDonut({ parts, center, sub, fmt }: { parts: Part[]; center: string; sub?: string; fmt?: (n: number) => string }) {
  const total = parts.reduce((t, x) => t + x.value, 0);
  const R = 38, C = 2 * Math.PI * R;
  let off = 0;
  return (
    <div className="flex items-center gap-3 h-full min-h-0">
      <svg viewBox="0 0 100 100" className="h-full max-h-[120px] aspect-square flex-none -rotate-90">
        <circle cx="50" cy="50" r={R} fill="none" stroke="currentColor" strokeWidth="14" className="text-gray-200 dark:text-slate-700" />
        {total > 0 && parts.filter((x) => x.value > 0).map((x) => {
          const len = (x.value / total) * C;
          const el = <circle key={x.label} cx="50" cy="50" r={R} fill="none" stroke={x.color} strokeWidth="14" strokeDasharray={`${len} ${C - len}`} strokeDashoffset={-off} />;
          off += len;
          return el;
        })}
        <g transform="rotate(90 50 50)">
          <text x="50" y={sub ? 50 : 55} textAnchor="middle" className="fill-gray-900 dark:fill-white" style={{ fontSize: 15, fontWeight: 700 }}>{center}</text>
          {sub && <text x="50" y="64" textAnchor="middle" className="fill-gray-500 dark:fill-gray-400" style={{ fontSize: 8 }}>{sub}</text>}
        </g>
      </svg>
      <div className="min-w-0 flex-1 space-y-1 overflow-auto max-h-full">
        {parts.map((x) => (
          <div key={x.label} className="flex items-center gap-1.5 text-[13px]">
            <span className="w-2.5 h-2.5 rounded-sm flex-none" style={{ background: x.color }} />
            <span className="truncate flex-1 text-gray-600 dark:text-gray-300">{x.label}</span>
            <span className="font-bold text-gray-900 dark:text-white">{fmt ? fmt(x.value) : x.value}</span>
          </div>
        ))}
      </div>
    </div>
  );
}
function GBars({ rows, color, fmt }: { rows: { label: string; value: number }[]; color: string; fmt: (n: number) => string }) {
  const max = Math.max(1, ...rows.map((r) => r.value));
  return (
    <div className="h-full overflow-auto space-y-1.5 pr-1">
      {rows.map((r) => (
        <div key={r.label} className="flex items-center gap-2 text-[13px]" title={`${r.label}: ${fmt(r.value)}`}>
          <span className="w-14 flex-none truncate text-gray-600 dark:text-gray-300">{r.label}</span>
          <span className="flex-1 h-2.5 rounded-full bg-gray-200 dark:bg-slate-700 overflow-hidden"><span className="block h-full rounded-full" style={{ width: `${Math.max(2, (r.value / max) * 100)}%`, background: color }} /></span>
          <span className="w-14 flex-none text-right font-bold text-gray-900 dark:text-white">{fmt(r.value)}</span>
        </div>
      ))}
    </div>
  );
}
function GColumns({ rows, color, fmt }: { rows: { label: string; value: number }[]; color: string; fmt: (n: number) => string }) {
  const max = Math.max(1, ...rows.map((r) => r.value));
  return (
    <div className="flex items-end gap-1 h-full pt-3">
      {rows.map((r, i) => (
        <div key={r.label + i} className="flex-1 h-full flex flex-col items-center justify-end gap-0.5 min-w-0" title={`${r.label}: ${fmt(r.value)}`}>
          <span className="text-[10px] font-semibold text-gray-500 dark:text-gray-400 truncate max-w-full">{r.value ? fmt(r.value).replace("₹", "") : ""}</span>
          <span className="w-full rounded-t" style={{ height: `${Math.max(3, (r.value / max) * 100)}%`, background: i === rows.length - 1 ? color : `${color}99` }} />
          <span className="text-[11px] text-gray-500 dark:text-gray-400">{r.label}</span>
        </div>
      ))}
    </div>
  );
}
function GStacked({ rows }: { rows: { name: string; male: number; female: number; other: number }[] }) {
  return (
    <div className="h-full overflow-auto space-y-1.5 pr-1">
      <div className="flex items-center gap-3 text-[12px] text-gray-600 dark:text-gray-300">
        <span className="flex items-center gap-1"><span className="w-2.5 h-2.5 rounded-sm" style={{ background: GCOL[0] }} />Boys</span>
        <span className="flex items-center gap-1"><span className="w-2.5 h-2.5 rounded-sm" style={{ background: GCOL[3] }} />Girls</span>
        <span className="flex items-center gap-1"><span className="w-2.5 h-2.5 rounded-sm" style={{ background: GCOL[5] }} />Other</span>
      </div>
      {rows.map((r) => {
        const t = Math.max(1, r.male + r.female + r.other);
        return (
          <div key={r.name} className="flex items-center gap-2 text-[13px]" title={`${r.name}: ${r.male} boys, ${r.female} girls, ${r.other} other`}>
            <span className="w-14 flex-none truncate text-gray-600 dark:text-gray-300">{r.name}</span>
            <span className="flex-1 h-2.5 rounded-full overflow-hidden flex bg-gray-200 dark:bg-slate-700">
              <span style={{ width: `${(r.male / t) * 100}%`, background: GCOL[0] }} />
              <span style={{ width: `${(r.female / t) * 100}%`, background: GCOL[3] }} />
              <span style={{ width: `${(r.other / t) * 100}%`, background: GCOL[5] }} />
            </span>
            <span className="w-14 flex-none text-right font-bold text-gray-900 dark:text-white">{r.male}/{r.female}</span>
          </div>
        );
      })}
    </div>
  );
}
const modeParts = (modes: { method: string; amount: number }[]): Part[] =>
  (modes || []).map((m, i) => ({ label: m.method[0] + m.method.slice(1).toLowerCase().replace(/_/g, " "), value: m.amount, color: GCOL[i % GCOL.length] }));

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
    try { localStorage.setItem("todayDash:styleId", p.style || "basic"); } catch {}
    setStyleTick((n) => n + 1);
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
          layout: sanitizeLayout(sp.layout),
          dock: Array.isArray(sp.dock) ? sp.dock.filter((x: any) => typeof x === "string").slice(0, 20) : [],
          style: typeof sp.style === "string" ? sp.style : undefined,
        };
        // The style the user picked in this browser wins over an older server copy; sync the server to it.
        let localStyle = ""; try { localStyle = localStorage.getItem("todayDash:styleId") || ""; } catch {}
        if (STYLE_IDS.includes(localStyle)) {
          if (clean.style !== localStyle) { clean.style = localStyle; axios.put(`${API}/dashboard/prefs`, clean).catch(() => {}); }
        } else if (clean.style && STYLE_IDS.includes(clean.style)) {
          try { localStorage.setItem("todayDash:styleId", clean.style); } catch {}
        }
        setPrefs(clean);
        try { localStorage.setItem(prefsKey(), JSON.stringify(clean)); } catch {}
      } else {
        try { const local = localStorage.getItem(prefsKey()); if (local) axios.put(`${API}/dashboard/prefs`, JSON.parse(local)).catch(() => {}); } catch {}
      }
    }).catch(() => {});
    return () => { alive = false; };
  }, []);
  const show = (id: string) => prefs.widgets.includes(id);
  const [styleTick, setStyleTick] = useState(0);
  useEffect(() => {
    const f = () => {
      setStyleTick((n) => n + 1);
      let v = ""; try { v = localStorage.getItem("todayDash:styleId") || ""; } catch {}
      if (STYLE_IDS.includes(v)) setPrefs((p0) => (p0.style === v ? p0 : { ...p0, style: v }));
    };
    window.addEventListener("focus", f); window.addEventListener("storage", f); window.addEventListener("dashStyleChanged", f);
    return () => { window.removeEventListener("focus", f); window.removeEventListener("storage", f); window.removeEventListener("dashStyleChanged", f); };
  }, []);
  const dashStyle = (() => { void styleTick; let v = ""; try { v = localStorage.getItem("todayDash:styleId") || ""; } catch {} return [v, prefs.style || ""].find((x) => STYLE_IDS.includes(x)) || "basic"; })();
  // Graph cards: loaded only when at least one graph is selected
  const graphIds = prefs.widgets.filter((id) => id.startsWith("g_")).slice(0, MAX_GRAPHS);
  const [charts, setCharts] = useState<any>(null);
  const [chartsErr, setChartsErr] = useState(false);
  const hasGraphs = graphIds.length > 0;
  const needCharts = hasGraphs || prefs.widgets.some((id) => CHART_PANELS.includes(id));
  useEffect(() => {
    if (!needCharts) return;
    let dead = false;
    const go = async () => {
      try {
        const r = await axios.get(`${API}/dashboard/charts`, { params: selectedAcademicYearId ? { academicYearId: selectedAcademicYearId } : {}, timeout: 30000 });
        if (!dead) { setCharts(r.data?.data || null); setChartsErr(false); }
      } catch { if (!dead) setChartsErr(true); }
    };
    setCharts(null);
    go();
    const t = setInterval(() => { if (document.visibilityState === "visible") go(); }, 60000);
    return () => { dead = true; clearInterval(t); };
  }, [needCharts, selectedAcademicYearId]);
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
    { id: "kpi_fee", label: "Fee collected today", value: fee ? inr(fee.todayAmount) : "—", sub: fee ? `${fee.todayReceipts} receipts${methodText ? " • " + methodText : ""}${vs(fee.todayAmount, fee.week?.[(fee.week?.length || 0) - 2]?.amount, "yesterday")}` : "", t: "green" as Tone, link: "Receipts", to: receiptsOn(istDay(new Date())), icon: IndianRupee },
    { id: "kpi_overdue", label: "Overdue fees", value: fee ? compact(fee.overduePending) : "—", sub: fee ? `${fee.overdueStudents} students • due date nikal chuki • kul baaki ${compact(fee.totalPending)} (aage ki dues milakar)` : "", t: "red" as Tone, link: "Who owes", to: "/fees/due", icon: AlertCircle },
    { id: "kpi_att", label: "Attendance today", value: att ? (att.percent === null ? "Not marked" : `${att.percent}%`) : "—", sub: att ? `${att.present} present, ${att.absent} absent (${att.marked} marked of ${att.totalStudents}) • ${unmarkedCount} sections pending${vsPts(att.percent, att.prevPercent, "yesterday")}` : "", t: "purple" as Tone, link: "Details", to: "/attendance-dashboard", icon: UserCheck },
    { id: "kpi_students", label: "Students", value: data ? data.counts.students.toLocaleString("en-IN") : "—", sub: data ? `${data.counts.teachers} teachers • ${data.counts.classes} classes` : "", t: "blue" as Tone, link: "All students", to: "/students", icon: Users },
  ];
  const wk: any[] = fee?.week || [];
  const weekTotal = wk.reduce((s2: number, d: any) => s2 + (d.amount || 0), 0);
  const yest = wk.length >= 2 ? wk[wk.length - 2].amount || 0 : 0;
  const cashToday = fee?.byMethod?.CASH || 0;
  const todayStr = istDay(new Date());
  const yestStr = wk.length >= 2 ? istDay(wk[wk.length - 2].date) : istDay(new Date(Date.now() - 86400000));
  const nowMonth = new Date().toLocaleDateString("en-IN", { month: "long" });
  kpis.push(
    { id: "kpi_cash", label: "Cash / Online today", value: fee ? inr(cashToday) : "—", sub: fee ? `Cash • Online/other ${inr((fee.todayAmount || 0) - cashToday)}` : "", t: "teal" as Tone, link: "Receipts", to: receiptsOn(todayStr), icon: Wallet },
    { id: "kpi_yesterday", label: "Yesterday collection", value: fee ? inr(yest) : "—", sub: fee ? `Today ${inr(fee.todayAmount)} • ${fee.todayAmount >= yest ? "▲ more" : "▼ less"} than yesterday` : "", t: "cyan" as Tone, link: "Receipts", to: receiptsOn(yestStr), icon: History },
    { id: "kpi_week", label: "Last 7 days total", value: fee ? compact(weekTotal) : "—", sub: fee ? `Avg ${inr(weekTotal / 7)} per day${vs(weekTotal, fee.prevWeekAmount, "previous 7 days")}` : "", t: "green" as Tone, link: "Report", to: "/fees/reports", icon: BarChart3 },
    { id: "kpi_month", label: `${nowMonth} collection`, value: fee ? compact(fee.monthAmount || 0) : "—", sub: fee ? `${fee.monthPayments || 0} payments this month${vs(fee.monthAmount, fee.prevMonthSameAmount, "same days last month")}` : "", t: "indigo" as Tone, link: "Report", to: "/fees/reports", icon: BarChart3 },
    { id: "kpi_pending", label: "Total pending fees", value: fee ? compact(fee.totalPending) : "—", sub: fee ? `${compact(fee.overduePending)} already overdue` : "", t: "amber" as Tone, link: "Due list", to: "/fees/due", icon: ClipboardList },
    { id: "kpi_longdue", label: "Overdue 3+ alag mahine", value: fee ? `${fee.longOverdueStudents ?? 0} students` : "—", sub: fee ? `Total ${compact(fee.longOverdueAmount || 0)}` : "", t: "red" as Tone, link: "Who owes", to: "/fees/due", icon: AlertCircle },
    { id: "kpi_absent", label: "Absent today", value: att ? String(att.absent) : "—", sub: att ? `${att.present} present • ${att.marked} marked` : "", t: "pink" as Tone, link: "Details", to: "/attendance-dashboard", icon: UserCheck },
    { id: "kpi_unmarked", label: "Attendance pending", value: att ? `${unmarkedCount} sections` : "—", sub: att ? (unmarkedCount ? "Abhi tak mark nahi hui" : "Sab sections mark ho gaye") : "", t: "amber" as Tone, link: "Mark now", to: "/attendance", icon: ClipboardList },
    { id: "kpi_teachers", label: "Teachers", value: data ? String(data.counts.teachers) : "—", sub: data ? `${data.counts.classes} classes` : "", t: "blue" as Tone, link: "Teachers", to: "/teachers", icon: UserCog },
    { id: "kpi_leaves", label: "Pending leave requests", value: data ? String(data.counts.pendingLeaves ?? 0) : "—", sub: data ? "Staff / teacher leave" : "", t: "purple" as Tone, link: "Review", to: "/hr/leave", icon: Clock },
    { id: "kpi_admissions", label: "New admissions", value: data ? String(data.counts.newAdmissionsMonth ?? 0) : "—", sub: data ? `in ${nowMonth} (this session)${vs(data.counts.newAdmissionsMonth, data.counts.prevMonthAdmissions, "last month")}` : "", t: "blue" as Tone, link: "Students", to: "/students", icon: UserPlus },
    { id: "kpi_birthdays", label: "Birthdays today", value: data ? String(data.birthdays?.length || 0) : "—", sub: data ? (data.birthdays?.slice(0, 2).map((b: any) => b.name).join(", ") || "Aaj koi nahi") : "", t: "pink" as Tone, link: "Wish", to: "/communication/sms", icon: Cake },
  );

  const visibleKpis = kpis.filter((k) => show(k.id)).slice(0, MAX_KPIS);
  // ── Free canvas: every widget can be dragged anywhere and resized; the page grows with the widgets. Saved per user. ──
  const canvasRef = useRef<HTMLDivElement>(null);
  const [drag, setDrag] = useState<{ id: string; it: Box } | null>(null);
  const [isDesk, setIsDesk] = useState(() => typeof window !== "undefined" && window.matchMedia("(min-width: 1024px)").matches);
  useEffect(() => {
    const mq = window.matchMedia("(min-width: 1024px)");
    const f = () => setIsDesk(mq.matches);
    mq.addEventListener("change", f);
    return () => mq.removeEventListener("change", f);
  }, []);
  const allIds = [...(hasGraphs && !isDesk ? ["graphs"] : []), ...prefs.widgets.filter((id) => PANEL_IDS.includes(id) && !(id === "birthdays" && !(data?.birthdays?.length)))];
  // Right-side dock (desktop): widgets pinned here stack vertically next to the summary cards
  const dockIds = isDesk ? [...graphIds, ...(prefs.dock || []).filter((id) => allIds.includes(id))] : [];
  const canvasIds = allIds.filter((id) => !dockIds.includes(id));
  const prefsRef = useRef(prefs); prefsRef.current = prefs;
  const itemsRef = useRef<Record<string, React.ReactNode>>({});
  useEffect(() => {
    if (localStorage.getItem("todayDash:dockV1")) return;
    localStorage.setItem("todayDash:dockV1", "1");
    
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const [dockW, setDockW] = useState<number>(() => { const n = Number(localStorage.getItem("todayDash:dockW")); return n >= 160 && n <= 480 ? n : 220; });
  const startDockResize = (e: React.PointerEvent) => {
    e.preventDefault();
    const sx = e.clientX, w0 = dockW;
    let last = w0;
    const move = (ev: PointerEvent) => { last = Math.min(480, Math.max(160, Math.round(w0 - (ev.clientX - sx)))); setDockW(last); };
    const up = () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      try { localStorage.setItem("todayDash:dockW", String(last)); } catch {}
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
  };
  const persistDock = (dock: string[]) => {
    const next: Prefs = { ...prefsRef.current, dock };
    setPrefs(next);
    try { localStorage.setItem(prefsKey(), JSON.stringify(next)); } catch {}
    axios.put(`${API}/dashboard/prefs`, next).catch(() => {});
  };
  const pinRight = (id: string) => persistDock([...(prefsRef.current.dock || []).filter((x) => x !== id), id]);
  const unpin = (id: string) => persistDock((prefsRef.current.dock || []).filter((x) => x !== id));
  const moveDock = (id: string, d: number) => {
    const l = [...dockIds]; const i = l.indexOf(id); const j = i + d;
    if (i < 0 || j < 0 || j >= l.length) return;
    [l[i], l[j]] = [l[j], l[i]];
    persistDock(l);
  };
  const placed: Record<string, Box> = {};
  {
    const saved = prefs.layout || {};
    for (const id of canvasIds) if (saved[id]) placed[id] = saved[id];
    const hit = (a: Box, b: Box) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
    // Default layout: graphs box on top, then all panels in equal-size rows (3 per row)
    const panelIds = canvasIds.filter((x) => x !== "graphs");
    const baseY = canvasIds.includes("graphs") ? 300 : 0;
    for (const id of canvasIds) {
      if (placed[id]) continue;
      if (id === "graphs") { placed[id] = { x: 0, y: 0, w: 24, h: 290 }; continue; }
      const k = panelIds.indexOf(id);
      placed[id] = { x: (k % 3) * 8, y: baseY + Math.floor(k / 3) * 330, w: 8, h: 320 };
    }
  }
  const eff = (id: string): Box => (drag?.id === id ? drag.it : placed[id]);
  const canvasH = Math.max(320, ...canvasIds.map((id) => eff(id).y + eff(id).h)) + 40;
  const placedRef = useRef(placed); placedRef.current = placed;
  useEffect(() => {
    if (localStorage.getItem("todayDash:layoutV2")) return;
    localStorage.setItem("todayDash:layoutV2", "1");
    if (prefsRef.current.layout && Object.keys(prefsRef.current.layout).length) persistLayout({});
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const persistLayout = (layout: Layout) => {
    const next: Prefs = { ...prefsRef.current, layout };
    setPrefs(next);
    try { localStorage.setItem(prefsKey(), JSON.stringify(next)); } catch {}
    axios.put(`${API}/dashboard/prefs`, next).catch(() => {});
  };
  const startDrag = (e: React.PointerEvent, id: string, mode: "move" | "size") => {
    const cv = canvasRef.current;
    if (!cv) return;
    e.preventDefault(); e.stopPropagation();
    const colW = cv.clientWidth / COLS;
    const sx = e.clientX, sy = e.clientY, b0 = placedRef.current[id];
    const clamp = (n: number, a: number, b: number) => Math.min(b, Math.max(a, n));
    let last = b0;
    const move = (ev: PointerEvent) => {
      const dx = (ev.clientX - sx) / colW, dy = ev.clientY - sy;
      last = mode === "move"
        ? { ...b0, x: clamp(Math.round(b0.x + dx), 0, COLS - b0.w), y: Math.max(0, Math.round((b0.y + dy) / 10) * 10) }
        : { ...b0, w: clamp(Math.round(b0.w + dx), MIN_W, COLS - b0.x), h: Math.max(MIN_H, Math.round((b0.h + dy) / 10) * 10) };
      setDrag({ id, it: last });
    };
    const up = () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      setDrag(null);
      persistLayout({ ...(prefsRef.current.layout || {}), ...placedRef.current, [id]: last });
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
  };

  return (
    <div data-dash-root="1" data-dash-style={dashStyle} className="flex flex-col gap-3 text-gray-900 dark:text-gray-100">
      {/* Subscription plan status — shown above everything else, standalone (not part of the
          customizable widget/KPI system below) so it is never hidden by widget toggles. */}
      {(() => {
        const sessionBadge = (
          <label key="session" className={`h-8 pl-2 pr-1 inline-flex items-center gap-1 rounded-lg border text-[13px] ${selectedAcademicYear && !selectedAcademicYear.isCurrent ? "border-amber-400 bg-amber-50 dark:bg-amber-500/10 dark:border-amber-500/50" : "border-gray-300 dark:border-slate-600 bg-white dark:bg-slate-800"}`}
            title={selectedAcademicYear && !selectedAcademicYear.isCurrent ? "Yeh current session nahi hai — purane/agle saal ka data dikh raha hai" : "Academic session"}>
            <select
              value={selectedAcademicYearId || ""}
              onChange={(e) => { const y = (academicYears || []).find((a: any) => a.id === e.target.value); if (y) setSelectedAcademicYear(y); }}
              className="h-7 w-auto rounded-md bg-transparent dark:bg-transparent border-0 font-bold text-[13px] text-gray-900 dark:text-white outline-none cursor-pointer pr-1"
              aria-label="Academic session">
              {!selectedAcademicYearId && <option value="">—</option>}
              {(academicYears || []).map((y: any) => (
                <option key={y.id} value={y.id}>{y.name}</option>
              ))}
            </select>
            {selectedAcademicYear?.isCurrent
              ? <span className="text-[9px] font-bold px-1 py-0.5 rounded bg-green-100 text-green-800 dark:bg-green-500/15 dark:text-green-300 whitespace-nowrap">CURRENT</span>
              : selectedAcademicYear ? <span className="text-[9px] font-bold px-1 py-0.5 rounded bg-amber-200 text-amber-900 dark:bg-amber-500/20 dark:text-amber-300 whitespace-nowrap">OLD/OTHER</span> : null}
          </label>
        );
        const customizeBtn = (
          <button key="customize" onClick={() => setCustomizing(true)} className="h-8 px-2.5 inline-flex items-center gap-1 rounded-lg border border-indigo-300 dark:border-indigo-500/50 bg-indigo-50 dark:bg-indigo-500/10 text-[13px] font-semibold text-indigo-700 dark:text-indigo-300 hover:bg-indigo-100 dark:hover:bg-indigo-500/20" title="Quick action buttons aur widgets apne hisaab se chuniye">
            <LayoutGrid className="w-3.5 h-3.5" /><span className="hidden xl:inline">Customize</span>
          </button>
        );
        return <PlanStatusCard extra={<>{sessionBadge}{customizeBtn}</>} />;
      })()}
      {/* ═════ Customize + Live (shown in top navbar; fallback here on mobile / if slot missing) ═════ */}
      {(() => {
        const bar = (
          <div className="flex items-center gap-2 flex-none">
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

      {customizing && <CustomizePanel prefs={prefs} onSave={(p) => savePrefs({ ...p, layout: prefs.layout, dock: prefs.dock, style: prefs.style })} onClose={() => setCustomizing(false)} />}

      <div className="flex gap-3 items-start">
      <div className="flex-1 min-w-0 flex flex-col gap-3">
      {/* ═════ Row 2: Action tiles (user-selected) ═════ */}
      {tiles.length > 0 && (
      <section className={`grid grid-cols-2 ${SM_TILE[Math.min(4, tiles.length)]} ${XL_TILE[tiles.length]} gap-2 flex-none`}>
        {tiles.map((t) => (
          <button key={t.id} onClick={() => navigate(t.to)} title={`${t.label} — ${t.hint}`}
            className={`dash-tile group relative min-w-0 text-left p-2.5 rounded-xl border shadow-sm hover:shadow-lg hover:-translate-y-0.5 transition-all duration-200 ${tileStyle[t.t].card}`}>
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
          <button key={k.label} onClick={() => navigate(k.to)} className={`dash-kpi relative min-w-0 text-left px-3 py-2.5 rounded-xl border overflow-hidden bg-gradient-to-br hover:shadow-md hover:-translate-y-px transition ${kpiTint[k.t]}`}>
            <span className={`absolute left-0 top-0 bottom-0 w-1 ${tone[k.t].solid.split(" ")[0]}`} />
            <div className="flex items-center justify-between gap-2 mb-1">
              <div className="flex items-center gap-2 min-w-0">
                {k.icon && (
                  <span className={`dash-kpi-icon w-8 h-8 flex-none rounded-lg flex items-center justify-center shadow-sm ${tileStyle[k.t].chip}`}>
                    <k.icon className="w-4 h-4 text-white" strokeWidth={2.3} />
                  </span>
                )}
                <p className="text-[15px] font-semibold text-gray-600 dark:text-gray-300 truncate">{k.label}</p>
              </div>
              <span className={`text-[13px] font-bold flex items-center flex-none ${tone[k.t].text}`}>{k.link}<ChevronRight className="w-3.5 h-3.5" /></span>
            </div>
            <p className={`text-2xl font-bold leading-tight ${k.t === "red" ? tone.red.text : "text-gray-900 dark:text-white"}`}>{loading && !data ? <span className="inline-block w-24 h-6 rounded bg-gray-200 dark:bg-slate-700 animate-pulse" /> : k.value}</p>
            <p className="text-[13px] text-gray-500 dark:text-gray-400 truncate" title={k.sub}>{k.sub || "\u00A0"}</p>
          </button>
        ))}
      </section>
      )}

      {/* ═════ Widget canvas: drag a widget by its top edge, resize from the bottom-right corner ═════ */}
      {(() => {
        const c = charts;
        const rupee = (n: number) => inr(n);
        const cards: Record<string, { title: string; right?: string; to: string; body: React.ReactNode }> = {
          g_today: { title: "Today's collection", right: c ? inr(c.today.total) : "", to: "/fees/receipts",
            body: c && (c.today.modes.length ? <GDonut parts={modeParts(c.today.modes)} center={compact(c.today.total)} sub={`${c.today.count} payments`} fmt={rupee} /> : <Empty text="No fee collected yet today" />) },
          g_due: { title: "Total fee due", right: c ? compact(c.fee.due) : "", to: "/fees/due",
            body: c && (c.dueByClass.length ? <GBars rows={c.dueByClass.map((r: any) => ({ label: r.name, value: r.amount }))} color="#f97316" fmt={compact} /> : <Empty ok text="No fee due" />) },
          g_collected: { title: "Total fee collected", right: c ? compact(c.fee.collected) : "", to: "/fees/reports",
            body: c && (c.fee.net > 0 ? <GDonut parts={[{ label: "Collected", value: c.fee.collected, color: "#10b981" }, { label: "Due", value: c.fee.due, color: "#f97316" }]} center={`${Math.round((c.fee.collected / c.fee.net) * 100)}%`} sub="collected" fmt={compact} /> : <Empty text="No fees assigned yet" />) },
          g_gender: { title: "Students by gender", right: c ? String(c.gender.total) : "", to: "/students",
            body: c && (c.gender.total ? <GDonut parts={[{ label: "Boys", value: c.gender.male, color: GCOL[0] }, { label: "Girls", value: c.gender.female, color: GCOL[3] }, ...(c.gender.other ? [{ label: "Other", value: c.gender.other, color: GCOL[5] }] : [])]} center={String(c.gender.total)} sub="students" /> : <Empty text="No students" />) },
          g_genderclass: { title: "Gender by class (boys / girls)", to: "/students",
            body: c && (c.genderByClass.length ? <GStacked rows={c.genderByClass} /> : <Empty text="No students" />) },
          g_monthly: { title: "Monthly collection", right: c ? compact(c.monthly.reduce((t: number, m: any) => t + m.amount, 0)) : "", to: "/fees/reports",
            body: c && <GColumns rows={c.monthly.map((m: any) => ({ label: m.label, value: m.amount }))} color="#6366f1" fmt={compact} /> },
          g_class: { title: "Students per class", right: c ? String(c.gender.total) : "", to: "/students",
            body: c && (c.classStrength.length ? <GBars rows={c.classStrength.map((r: any) => ({ label: r.name, value: r.count }))} color="#0ea5e9" fmt={(n) => String(n)} /> : <Empty text="No students" />) },
          g_feestatus: { title: "Students by fee status", to: "/fees/due",
            body: c && (c.feeStatus.paid + c.feeStatus.partial + c.feeStatus.pending > 0 ? <GDonut parts={[{ label: "Fully paid", value: c.feeStatus.paid, color: "#10b981" }, { label: "Partly paid", value: c.feeStatus.partial, color: "#eab308" }, { label: "Nothing paid", value: c.feeStatus.pending, color: "#ef4444" }]} center={String(c.feeStatus.paid + c.feeStatus.partial + c.feeStatus.pending)} sub="students" /> : <Empty text="No fees assigned yet" />) },
          g_att: { title: "Attendance today", right: c && c.attendance.marked ? `${Math.round(((c.attendance.present + c.attendance.late) / c.attendance.marked) * 100)}%` : "", to: "/attendance-dashboard",
            body: c && (c.attendance.marked ? <GDonut parts={[{ label: "Present", value: c.attendance.present, color: "#10b981" }, { label: "Late", value: c.attendance.late, color: "#eab308" }, { label: "Absent", value: c.attendance.absent, color: "#ef4444" }, { label: "Not marked", value: Math.max(0, c.attendance.total - c.attendance.marked), color: "#9ca3af" }]} center={String(c.attendance.marked)} sub="marked" /> : <Empty text="No attendance marked yet today" />) },
          g_mode: { title: "Collection by payment mode", right: c ? compact(c.yearModes.reduce((t: number, m: any) => t + m.amount, 0)) : "", to: "/fees/reports",
            body: c && (c.yearModes.length ? <GDonut parts={modeParts(c.yearModes)} center={compact(c.yearModes.reduce((t: number, m: any) => t + m.amount, 0))} sub="12 months" fmt={compact} /> : <Empty text="No payments yet" />) },
        };
        const items: Record<string, React.ReactNode> = {};
        for (const id of graphIds) {
          const g = cards[id];
          if (!g) continue;
          items[id] = (
            <div className={`${panel} flex flex-col h-full min-w-0 px-3 py-2`}>
              <button onClick={() => navigate(g.to)} className="flex-none flex items-center justify-between gap-2 text-left">
                <p className="text-[15px] font-bold truncate text-gray-900 dark:text-white">{g.title}</p>
                <span className="text-[15px] font-bold text-indigo-600 dark:text-indigo-300 flex-none">{g.right}</span>
              </button>
              <div className="flex-1 min-h-0 mt-1">
                {!charts ? (chartsErr ? <Empty text="Could not load graph — it will retry" /> : <Empty text="Loading…" />) : g.body}
              </div>
            </div>
          );
        }
        items.graphs = (
          <div className={`${panel} flex flex-col h-full`}>
            <PanelHead title="Graphs" count={graphIds.length} icon={BarChart3} t="indigo" action="Customize" onAction={() => setCustomizing(true)} />
            <div className="flex-1 min-h-0 overflow-x-auto overflow-y-hidden p-2 grid gap-2" style={{ gridTemplateColumns: `repeat(${Math.max(1, graphIds.length)}, minmax(210px, 1fr))`, gridTemplateRows: "minmax(0, 1fr)" }}>
              {graphIds.map((id) => items[id] ? <div key={id} className="h-full min-h-0 min-w-0">{items[id]}</div> : null)}
            </div>
          </div>
        );
        items.todo = (
          <div className={`${panel} flex flex-col h-full`}>
            <PanelHead title="Today's to-do" count={data?.tasks?.length ?? 0} icon={AlertCircle} t="red" />
            <div className="p-2 space-y-2 overflow-auto flex-1 min-h-0">
              {(data?.tasks || []).map((t: any) => {
                const tt = tone[taskTone[t.tone] || "blue"];
                return (
                  <button key={t.key} onClick={() => navigate(t.link)} className={`w-full flex items-center gap-2 text-left rounded-lg border px-2.5 py-2 ${tt.soft} ${tt.border}`}>
                    <div className="min-w-0 flex-1">
                      <p className="text-[15px] font-bold text-gray-900 dark:text-white">{t.title}</p>
                      <p className="text-[13px] text-gray-600 dark:text-gray-300 truncate">{t.priority === "Critical" ? "Critical • " : t.priority === "High" ? "High • " : ""}{t.detail}</p>
                    </div>
                    <span className={`flex-none px-2.5 py-1 rounded-md text-[13px] font-bold ${tt.solid}`}>{t.action}</span>
                  </button>
                );
              })}
              {data && !data.tasks?.length && <Empty ok text="All done for today" />}
              {!data && <Empty text={loading ? "Loading…" : "No data — press Try again"} />}
            </div>
          </div>
        );
        items.lowatt = (
          <div className={`${panel} flex flex-col h-full`}>
            <PanelHead title="Lowest attendance today" icon={CalendarCheck} t="purple" action="Mark" onAction={() => navigate("/attendance")} />
            <div className="px-3 py-2 space-y-1.5 overflow-auto flex-1 min-h-0">
              {(att?.lowSections || []).map((s2: any) => (
                <button key={s2.sectionId} onClick={() => navigate("/attendance-dashboard")} className="w-full flex items-center gap-2 text-[15px]">
                  <span className="w-16 flex-none text-left font-semibold truncate">{s2.name}</span>
                  <span className="flex-1 h-2.5 rounded-full bg-gray-200 dark:bg-slate-700 overflow-hidden">
                    <span className={`block h-full rounded-full ${s2.percent < 85 ? "bg-amber-500" : "bg-green-500"}`} style={{ width: `${s2.percent}%` }} />
                  </span>
                  <span className={`w-12 text-right font-bold ${s2.percent < 85 ? tone.amber.text : tone.green.text}`}>{s2.percent}%</span>
                </button>
              ))}
              {att && !att.lowSections?.length && <Empty text="No attendance marked yet today" />}
              {!att && <Empty text={loading ? "Loading…" : "No data"} />}
            </div>
          </div>
        );
        items.overdue = (
          <div className={`${panel} flex flex-col h-full`}>
            <PanelHead title="Highest overdue fees" count={fee?.overdueStudents} icon={IndianRupee} t="orange" action="Full list" onAction={() => navigate("/fees/due")} />
            <div className="overflow-auto flex-1 min-h-0 divide-y divide-gray-100 dark:divide-slate-700">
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
                  <button disabled={duePage === 0} onClick={() => setDuePage((p2) => p2 - 1)} className="px-2 py-1 rounded border border-gray-300 dark:border-slate-600 font-semibold disabled:opacity-40">‹ Prev</button>
                  <span>Page {duePage + 1}/{pages} • top {data.defaulters.length} of {fee?.overdueStudents}</span>
                  <button disabled={duePage >= pages - 1} onClick={() => setDuePage((p2) => p2 + 1)} className="px-2 py-1 rounded border border-gray-300 dark:border-slate-600 font-semibold disabled:opacity-40">Next ›</button>
                </div>
              );
            })()}
            {(fee?.overdueStudents || 0) > 0 && (
              <div className="p-2 border-t border-gray-200 dark:border-slate-700 flex-none">
                <button onClick={() => setRemindOpen(true)} className={`w-full py-2 rounded-lg text-[15px] font-bold ${tone.orange.solid}`}>Send reminder to {fee.overdueStudents} parents…</button>
              </div>
            )}
          </div>
        );
        items.receipts = (
          <div className={`${panel} flex flex-col h-full`}>
            <PanelHead title="Today's receipts" count={fee?.todayReceipts} icon={History} t="green" action="All" onAction={() => navigate(receiptsOn(istDay(new Date())))} />
            <div className="overflow-auto flex-1 min-h-0 divide-y divide-gray-100 dark:divide-slate-700">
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
        );
        items.week = (
          <div className={`${panel} flex flex-col h-full`}>
            <PanelHead title="Last 7 days collection" icon={IndianRupee} t="orange" action="Report" onAction={() => navigate("/fees/reports")} />
            <div className="flex items-end gap-1.5 flex-1 min-h-0 px-3 pt-4 pb-1">
              {(fee?.week || []).map((d: any) => (
                <button key={d.date} onClick={() => navigate(receiptsOn(istDay(d.date)))} className="flex-1 h-full flex flex-col items-center justify-end gap-0.5 min-w-0" title={`${d.label}: ${inr(d.amount)}`}>
                  <span className={`relative z-10 mb-2 text-[11px] font-bold ${d.label === "Today" ? tone.orange.text : "text-gray-500 dark:text-gray-400"}`}>{d.amount ? compact(d.amount).replace("₹", "") : "0"}</span>
                  <span className="relative w-[62%] mr-[10px]" style={{ height: `${Math.max(4, (d.amount / weekMax) * 100)}%` }}>
                    <span className={`absolute inset-0 rounded-[2px] ${d.label === "Today" ? "bg-gradient-to-b from-orange-300 to-orange-600" : "bg-gradient-to-b from-indigo-300 to-indigo-600"}`} />
                    <span className={`absolute top-0 -right-[10px] w-[10px] h-full origin-top-left ${d.label === "Today" ? "bg-orange-800" : "bg-indigo-800"}`} style={{ transform: "skewY(-40deg)" }} />
                    <span className={`absolute -top-[8px] left-0 w-full h-[8px] origin-bottom-left ${d.label === "Today" ? "bg-orange-200" : "bg-indigo-200"}`} style={{ transform: "skewX(-45deg)", left: 4, width: "100%" }} />
                    <span className="absolute -bottom-1 -left-1 -right-3 h-1.5 rounded-full bg-black/20 blur-[2px]" />
                  </span>
                  <span className={`text-[12px] ${d.label === "Today" ? `font-bold ${tone.orange.text}` : "text-gray-500 dark:text-gray-400"}`}>{d.label}</span>
                </button>
              ))}
            </div>
          </div>
        );
        items.birthdays = (
          <div className={`${panel} h-full px-3 py-2 flex items-center gap-2`}>
            <Cake className="w-4 h-4 flex-none text-pink-500" />
            <p className="text-[15px] truncate flex-1"><span className="font-bold">Birthdays:</span> {(data?.birthdays || []).map((b: any) => `${b.name} (${b.className})`).join(", ")}</p>
            <button onClick={() => navigate("/communication/sms")} className={`px-2 py-1 rounded-md text-[13px] font-bold flex-none ${tone.pink.solid}`}>Wish</button>
          </div>
        );
        const kv = (label: string, value: React.ReactNode, cls = "", to?: string) => (
          <button type="button" onClick={() => to && navigate(to)} disabled={!to} title={to ? "Click to open" : undefined}
            className={`w-full flex items-center justify-between gap-2 py-1.5 px-1 rounded text-[15px] text-left ${to ? "cursor-pointer hover:bg-indigo-50 dark:hover:bg-slate-700" : "cursor-default"}`}>
            <span className="text-gray-600 dark:text-gray-300 truncate">{label}</span>
            <span className={`font-bold text-gray-900 dark:text-white whitespace-nowrap ${cls} ${to ? "underline decoration-dotted underline-offset-2" : ""}`}>{value}</span>
          </button>
        );
        const wait = (text = "Loading…") => <Empty text={chartsErr ? "Could not load — it will retry" : text} />;
        items.p_feesummary = (
          <div className={`${panel} flex flex-col h-full`}>
            <PanelHead title="Fee summary" icon={IndianRupee} t="green" action="Report" onAction={() => navigate("/fees/reports")} />
            <div className="p-3 flex-1 min-h-0 overflow-auto">
              {!c ? wait() : c.fee.net > 0 ? (<>
                {kv("Total fee", inr(c.fee.net), "", "/fees/reports")}
                {kv("Collected", inr(c.fee.collected), "text-green-700 dark:text-green-400", "/fees/reports")}
                {kv("Due", inr(c.fee.due), "text-red-600 dark:text-red-400", "/fees/due")}
                <div className="mt-2 h-3 rounded-full bg-gray-200 dark:bg-slate-700 overflow-hidden"><div className="h-full rounded-full bg-green-500" style={{ width: `${Math.min(100, (c.fee.collected / c.fee.net) * 100)}%` }} /></div>
                <p className="mt-1 text-[13px] text-gray-500 dark:text-gray-400">{Math.round((c.fee.collected / c.fee.net) * 100)}% collected</p>
              </>) : <Empty text="No fees assigned yet" />}
            </div>
          </div>
        );
        items.p_modes = (
          <div className={`${panel} flex flex-col h-full`}>
            <PanelHead title="Today by payment mode" icon={History} t="teal" action="Receipts" onAction={() => navigate(receiptsOn(istDay(new Date())))} />
            <div className="p-3 flex-1 min-h-0 overflow-auto divide-y divide-gray-100 dark:divide-slate-700">
              {!data ? <Empty text={loading ? "Loading…" : "No data"} /> : Object.keys(fee?.byMethod || {}).length ? (<>
                {Object.entries(fee.byMethod).map(([m, v]) => <React.Fragment key={m}>{kv(m[0] + m.slice(1).toLowerCase().replace(/_/g, " "), inr(v as number), "", receiptsOn(istDay(new Date())))}</React.Fragment>)}
                {kv("Total", inr(fee.todayAmount || 0), "text-green-700 dark:text-green-400", receiptsOn(istDay(new Date())))}
              </>) : <Empty text="No fee collected yet today" />}
            </div>
          </div>
        );
        items.p_classdue = (
          <div className={`${panel} flex flex-col h-full`}>
            <PanelHead title="Class-wise fee due" icon={IndianRupee} t="orange" action="Due list" onAction={() => navigate("/fees/due")} />
            <div className="p-3 flex-1 min-h-0 overflow-auto">
              {!c ? wait() : c.dueByClass.length ? <div onClick={() => navigate("/fees/due")} className="h-full cursor-pointer" title="Open due list"><GBars rows={c.dueByClass.map((r: any) => ({ label: r.name, value: r.amount }))} color="#f97316" fmt={compact} /></div> : <Empty ok text="No fee due" />}
            </div>
          </div>
        );
        items.p_attsummary = (
          <div className={`${panel} flex flex-col h-full`}>
            <PanelHead title="Attendance summary" icon={CalendarCheck} t="purple" action="Details" onAction={() => navigate("/attendance-dashboard")} />
            <div className="p-3 flex-1 min-h-0 overflow-auto divide-y divide-gray-100 dark:divide-slate-700">
              {!att ? <Empty text={loading ? "Loading…" : "No data"} /> : (<>
                {kv("Attendance", att.percent === null ? "Not marked" : `${att.percent}%`, "", "/attendance-dashboard")}
                {kv("Present", att.present, "text-green-700 dark:text-green-400", "/attendance-dashboard")}
                {kv("Absent", att.absent, "text-red-600 dark:text-red-400", "/attendance-dashboard")}
                {kv("Students marked", att.marked, "", "/attendance-dashboard")}
                {kv("Sections pending", unmarkedCount, unmarkedCount ? "text-amber-600 dark:text-amber-400" : "", "/attendance")}
              </>)}
            </div>
          </div>
        );
        items.p_counts = (
          <div className={`${panel} flex flex-col h-full`}>
            <PanelHead title="School at a glance" icon={Users} t="blue" />
            <div className="p-3 flex-1 min-h-0 overflow-auto divide-y divide-gray-100 dark:divide-slate-700">
              {!data ? <Empty text={loading ? "Loading…" : "No data"} /> : (<>
                {kv("Students", (data.counts?.students ?? 0).toLocaleString("en-IN"), "", "/students")}
                {kv("Teachers", data.counts?.teachers ?? 0, "", "/teachers")}
                {kv("Classes", data.counts?.classes ?? 0, "", "/academic-setup")}
                {kv(`New admissions (${nowMonth})`, data.counts?.newAdmissionsMonth ?? 0, "", "/students")}
                {kv("Pending leave requests", data.counts?.pendingLeaves ?? 0, "", "/hr/leave")}
              </>)}
            </div>
          </div>
        );
        items.p_longdue = (
          <div className={`${panel} flex flex-col h-full`}>
            <PanelHead title="Overdue 3+ months" icon={AlertCircle} t="red" action="Who owes" onAction={() => navigate("/fees/due")} />
            <div className="p-3 flex-1 min-h-0 overflow-auto divide-y divide-gray-100 dark:divide-slate-700">
              {!fee ? <Empty text={loading ? "Loading…" : "No data"} /> : (<>
                {kv("Students", fee.longOverdueStudents ?? 0, "text-red-600 dark:text-red-400", "/fees/due")}
                {kv("Amount", inr(fee.longOverdueAmount || 0), "text-red-600 dark:text-red-400", "/fees/due")}
                {kv("All overdue students", fee.overdueStudents ?? 0, "", "/fees/due")}
                {kv("All overdue amount", compact(fee.overduePending || 0), "", "/fees/due")}
              </>)}
            </div>
          </div>
        );
        items.p_health = (
          <div className={`${panel} flex flex-col h-full`}>
            <PanelHead title="School health overview" icon={BarChart3} t="indigo" />
            <React.Suspense fallback={<Empty text="Loading…" />}>
              <SchoolHealthPanel academicYearId={selectedAcademicYearId || undefined} />
            </React.Suspense>
          </div>
        );
        items.p_academics = (
          <div className={`${panel} flex flex-col h-full`}>
            <PanelHead title="Academic performance" icon={GraduationCap} t="purple" action="Reports" onAction={() => navigate("/exam-reports")} />
            <React.Suspense fallback={<Empty text="Loading…" />}>
              <AcademicsPanel academicYearId={selectedAcademicYearId || undefined} />
            </React.Suspense>
          </div>
        );
        itemsRef.current = items;
        const ids = canvasIds.filter((id) => items[id]);
        if (!ids.length && dockIds.length) return null;
        if (!ids.length) return (
          <section className="rounded-xl border-2 border-dashed border-gray-300 dark:border-slate-600 flex flex-col items-center justify-center gap-2 p-6 text-[15px] text-gray-500 dark:text-gray-400">
            No widget selected
            <button onClick={() => setCustomizing(true)} className="px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white font-semibold">Add from Customize</button>
          </section>
        );
        return (
          <section className="flex-none">
            {isDesk && (
              <div className="flex items-center justify-between gap-2 mb-1 text-[13px] text-gray-500 dark:text-gray-400">
                <span>Drag a widget by its top edge to move it anywhere • drag the bottom-right corner to resize</span>
                <button onClick={() => persistLayout({})} className="font-semibold text-indigo-600 dark:text-indigo-300 hover:underline">Reset layout</button>
              </div>
            )}
            {isDesk ? (
              <div ref={canvasRef} className="relative" style={{ height: canvasH }}>
                {ids.map((id) => {
                  const b = eff(id);
                  const active = drag?.id === id;
                  return (
                    <div key={id} className={`group absolute p-1 ${active ? "z-30 select-none" : "z-10"}`}
                      style={{ left: `${(b.x / COLS) * 100}%`, width: `${(b.w / COLS) * 100}%`, top: b.y, height: b.h }}>
                      <div className={`relative h-full rounded-xl ${active ? "ring-2 ring-indigo-500 shadow-2xl" : ""}`}>
                        {items[id]}
                        <button onClick={() => pinRight(id)} title="Pin to the right side (vertical dock)"
                          className="absolute -top-3 right-3 z-20 h-4 px-1.5 leading-none rounded text-[10px] font-semibold bg-indigo-600 hover:bg-indigo-700 text-white shadow">Pin ⇥</button>
                        <div onPointerDown={(e) => startDrag(e, id, "move")} title="Drag to move"
                          className="absolute top-0 left-8 right-8 h-3 rounded-b cursor-move touch-none z-20 bg-transparent group-hover:bg-indigo-500/40" />
                        <div onPointerDown={(e) => startDrag(e, id, "size")} title="Drag to resize"
                          className="absolute bottom-0.5 right-0.5 w-4 h-4 cursor-nwse-resize touch-none z-20 opacity-0 group-hover:opacity-100 border-r-[3px] border-b-[3px] border-indigo-500 rounded-br-lg" />
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {ids.map((id) => <div key={id} className="h-[320px] min-w-0">{items[id]}</div>)}
              </div>
            )}
          </section>
        );
      })()}

      </div>
      {isDesk && dockIds.length > 0 && (
        <aside style={{ width: dockW, perspective: "1000px" }} className="relative flex-none flex flex-col gap-3 self-start sticky top-2 p-2 rounded-2xl border border-white/40 dark:border-white/10 bg-gradient-to-b from-sky-100/70 to-indigo-100/50 dark:from-slate-800/80 dark:to-slate-900/80 shadow-[inset_0_1px_0_rgba(255,255,255,.7),0_10px_30px_rgba(30,41,59,.25)] backdrop-blur">
          <div onPointerDown={startDockResize} title="Drag to change dock width" className="absolute left-0 top-0 bottom-0 w-2 -ml-1 cursor-ew-resize touch-none z-30 rounded hover:bg-indigo-500/40" />
          <p className="text-[12px] font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300 px-1">Widgets</p>
          {dockIds.map((id, k) => (
            <div key={id} className="relative h-[260px] group rounded-xl transition-transform duration-300 ease-out hover:!transform-none shadow-[0_12px_24px_rgba(15,23,42,.35),0_2px_0_rgba(255,255,255,.6)_inset] ring-1 ring-white/60 dark:ring-white/10"
              style={{ transform: "rotateY(-8deg) rotateX(2deg)", transformOrigin: "right center" }}>
              {itemsRef.current[id]}
              {!id.startsWith("g_") && <div className="absolute top-2.5 right-2 z-20 flex gap-1">
                <button onClick={() => moveDock(id, -1)} disabled={k === 0} title="Move up" className="w-5 h-5 rounded text-[11px] font-bold bg-slate-700/80 hover:bg-slate-800 text-white disabled:opacity-30">↑</button>
                <button onClick={() => moveDock(id, 1)} disabled={k === dockIds.length - 1} title="Move down" className="w-5 h-5 rounded text-[11px] font-bold bg-slate-700/80 hover:bg-slate-800 text-white disabled:opacity-30">↓</button>
                <button onClick={() => unpin(id)} title="Close (move back to the canvas)" className="w-5 h-5 rounded text-[11px] font-bold bg-red-500 hover:bg-red-600 text-white">✕</button>
              </div>}
            </div>
          ))}
        </aside>
      )}
      </div>
      <div className="flex-none hidden lg:flex items-center justify-between text-[13px] text-gray-500 dark:text-gray-400">
        <span className="flex items-center gap-1"><Users className="w-3.5 h-3.5" /> Shortcuts: Ctrl+K search • F2 Collect Fee • F3 Attendance • F4 Admission</span>
      </div>
    </div>
  );
}
