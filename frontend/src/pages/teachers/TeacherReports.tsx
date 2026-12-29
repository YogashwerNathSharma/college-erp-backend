import { useState, useEffect, useMemo, useCallback } from "react";
import { useNavigate } from "react-router-dom";
import axios from "axios";
import toast from "react-hot-toast";
import { getPrintSignatureHTML } from "../../components/PrintSignature";
import { API_BASE_URL } from "../../config/api";
import { useUrlFilters } from "../../hooks/useUrlFilters";
import { useInstitutionTerminology } from "../../hooks/useInstitutionTerminology";
import {
  Users, UserCheck, UserX, GraduationCap, ClipboardList, BarChart3, BookOpen,
  Search, Printer, Download, Calendar, Cake, Phone, Building2, Shield, FileText,
  ArrowLeft, ChevronRight, TrendingUp, AlertCircle, Clock, Wallet, Star,
  BookMarked, ListOrdered, Layers, RefreshCw, CheckCircle2, XCircle, UserCog,
} from "lucide-react";

// All teacher-report endpoints live under their own prefix (backend app.ts)
const API = `${API_BASE_URL}/api/teacher-report`;

// ═══════════════════════════════════════════════════════════════════════════
// TYPES
// ═══════════════════════════════════════════════════════════════════════════

type Source = "teachers" | "leave" | "salary" | "performance" | "subjects" | "workload";
type FilterKey = "dept" | "desig" | "gender" | "status" | "month" | "from" | "to" | "lstatus" | "smonth" | "year";
type ColType = "text" | "num" | "money" | "status" | "rating";

interface Col { key: string; label: string; type?: ColType }
interface Built { columns: Col[]; rows: any[]; totals?: Record<string, any> }

interface ReportDef {
  id: string;            // "go:/path" opens an existing ERP page instead
  icon: any;
  title: string;
  description: string;
  category: string;
  source?: Source;
  filters?: FilterKey[];
}

interface Teacher {
  id: string; employeeId: string; name: string; email: string; phone: string;
  gender: string; dob: string | null; department: string; designation: string;
  status: "active" | "inactive"; subjects: string; classes: string;
  classTeacherOf: string; createdAt: string;
}

interface TenantInfo { name?: string; address?: string; phone?: string; email?: string; logoUrl?: string }

// ═══════════════════════════════════════════════════════════════════════════
// CATEGORIES + REPORTS (only reports backed by real ERP data)
// ═══════════════════════════════════════════════════════════════════════════

const REPORT_CATEGORIES = [
  { id: "general", label: "General", icon: ClipboardList, color: "blue" },
  { id: "academic", label: "Academic", icon: BookOpen, color: "purple" },
  { id: "leave", label: "Leave", icon: Clock, color: "teal" },
  { id: "payroll", label: "Payroll", icon: Wallet, color: "green" },
  { id: "performance", label: "Performance", icon: Star, color: "rose" },
  { id: "status", label: "Teacher Status", icon: Shield, color: "orange" },
];

const T_FILTERS: FilterKey[] = ["dept", "desig", "gender", "status"];

const REPORT_TYPES: ReportDef[] = [
  // ─── General ───
  { id: "teacher-directory", icon: BookOpen, title: "Teacher Directory", description: "Complete list with contact details", category: "general", source: "teachers", filters: T_FILTERS },
  { id: "department-wise", icon: Building2, title: "Department-wise", description: "Teacher count per department", category: "general", source: "teachers", filters: ["gender", "status"] },
  { id: "designation-wise", icon: Shield, title: "Designation-wise", description: "Teacher count per designation", category: "general", source: "teachers", filters: ["dept", "gender", "status"] },
  { id: "gender-wise", icon: Users, title: "Gender-wise", description: "Male / Female distribution", category: "general", source: "teachers", filters: ["dept", "desig"] },
  { id: "contact-list", icon: Phone, title: "Contact List", description: "Phone & email of teachers", category: "general", source: "teachers", filters: T_FILTERS },
  { id: "teacher-register", icon: ListOrdered, title: "Teacher Register", description: "In order of date added to ERP", category: "general", source: "teachers", filters: T_FILTERS },
  { id: "birthday", icon: Cake, title: "Birthday List", description: "Month-wise teacher birthdays", category: "general", source: "teachers", filters: ["month", "dept"] },

  // ─── Academic ───
  { id: "subject-assignment", icon: BookMarked, title: "Subject Assignment", description: "Teacher → subject → class", category: "academic", source: "subjects" },
  { id: "classes-taught", icon: Layers, title: "Classes Taught", description: "Classes & subjects per teacher", category: "academic", source: "teachers", filters: ["dept", "status"] },
  { id: "class-teacher", icon: UserCog, title: "Class Teachers", description: "Class teacher of each section", category: "academic", source: "teachers", filters: ["dept"] },
  { id: "workload", icon: BarChart3, title: "Workload", description: "Periods per week from timetable", category: "academic", source: "workload" },

  // ─── Leave ───
  { id: "leave-register", icon: ClipboardList, title: "Leave Register", description: "All leave applications", category: "leave", source: "leave", filters: ["from", "to", "lstatus"] },
  { id: "pending-leave", icon: Clock, title: "Pending Leave", description: "Awaiting approval", category: "leave", source: "leave", filters: ["from", "to"] },
  { id: "approved-leave", icon: CheckCircle2, title: "Approved Leave", description: "Approved applications", category: "leave", source: "leave", filters: ["from", "to"] },
  { id: "rejected-leave", icon: XCircle, title: "Rejected Leave", description: "Rejected applications", category: "leave", source: "leave", filters: ["from", "to"] },
  { id: "leave-summary", icon: TrendingUp, title: "Leave Summary", description: "Leave days per teacher", category: "leave", source: "leave", filters: ["from", "to"] },

  // ─── Payroll ───
  { id: "salary-register", icon: Wallet, title: "Salary Register", description: "Basic, allowances, deductions, net", category: "payroll", source: "salary", filters: ["smonth", "year"] },
  { id: "unpaid-salary", icon: AlertCircle, title: "Unpaid Salary", description: "Salaries not yet marked paid", category: "payroll", source: "salary", filters: ["smonth", "year"] },
  { id: "go:/teacher-salary", icon: FileText, title: "Salary Slips", description: "Open salary page to print slips", category: "payroll" },

  // ─── Performance ───
  { id: "performance-ratings", icon: Star, title: "Performance Ratings", description: "Rating & remarks (current year)", category: "performance", source: "performance" },
  { id: "go:/teacher-performance", icon: TrendingUp, title: "Rate Teachers", description: "Open performance page", category: "performance" },

  // ─── Status ───
  { id: "active-teachers", icon: UserCheck, title: "Active Teachers", description: "Currently working teachers", category: "status", source: "teachers", filters: ["dept", "desig", "gender"] },
  { id: "inactive-teachers", icon: UserX, title: "Inactive Teachers", description: "Deactivated teachers", category: "status", source: "teachers", filters: ["dept", "desig", "gender"] },
  { id: "go:/teachers", icon: GraduationCap, title: "Manage Teachers", description: "Open the teacher list", category: "status" },
];

// Full class names so Tailwind keeps them
const CAT_THEME: Record<string, { head: string; border: string; icon: string; chip: string; badge: string }> = {
  blue: { head: "bg-blue-50 dark:bg-blue-500/10", border: "border-blue-200 dark:border-blue-500/30", icon: "text-blue-600 dark:text-blue-400", chip: "bg-blue-100 dark:bg-blue-500/15", badge: "bg-blue-100 text-blue-700 dark:bg-blue-500/20 dark:text-blue-300" },
  purple: { head: "bg-violet-50 dark:bg-violet-500/10", border: "border-violet-200 dark:border-violet-500/30", icon: "text-violet-600 dark:text-violet-400", chip: "bg-violet-100 dark:bg-violet-500/15", badge: "bg-violet-100 text-violet-700 dark:bg-violet-500/20 dark:text-violet-300" },
  teal: { head: "bg-teal-50 dark:bg-teal-500/10", border: "border-teal-200 dark:border-teal-500/30", icon: "text-teal-600 dark:text-teal-400", chip: "bg-teal-100 dark:bg-teal-500/15", badge: "bg-teal-100 text-teal-700 dark:bg-teal-500/20 dark:text-teal-300" },
  green: { head: "bg-emerald-50 dark:bg-emerald-500/10", border: "border-emerald-200 dark:border-emerald-500/30", icon: "text-emerald-600 dark:text-emerald-400", chip: "bg-emerald-100 dark:bg-emerald-500/15", badge: "bg-emerald-100 text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-300" },
  orange: { head: "bg-orange-50 dark:bg-orange-500/10", border: "border-orange-200 dark:border-orange-500/30", icon: "text-orange-600 dark:text-orange-400", chip: "bg-orange-100 dark:bg-orange-500/15", badge: "bg-orange-100 text-orange-700 dark:bg-orange-500/20 dark:text-orange-300" },
  rose: { head: "bg-rose-50 dark:bg-rose-500/10", border: "border-rose-200 dark:border-rose-500/30", icon: "text-rose-600 dark:text-rose-400", chip: "bg-rose-100 dark:bg-rose-500/15", badge: "bg-rose-100 text-rose-700 dark:bg-rose-500/20 dark:text-rose-300" },
};

const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

// ═══════════════════════════════════════════════════════════════════════════
// HELPERS
// ═══════════════════════════════════════════════════════════════════════════

const getLogoUrl = (path?: string | null): string | null => {
  if (!path) return null;
  if (path.startsWith("http") || path.startsWith("/")) return path;
  return `/uploads/${path}`;
};

const fmtDate = (d?: string | null): string => {
  if (!d) return "-";
  const dt = new Date(d);
  return isNaN(dt.getTime()) ? "-" : dt.toLocaleDateString("en-IN", { day: "2-digit", month: "2-digit", year: "numeric" });
};

const fmtMoney = (n: any): string =>
  new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 }).format(Number(n) || 0);

const esc = (v: any) => String(v ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

const displayValue = (v: any, type?: ColType) => {
  if (v === null || v === undefined || v === "") return "-";
  if (type === "money") return fmtMoney(v);
  if (type === "rating") return `${Number(v).toFixed(1)} / 5`;
  return String(v);
};

const statusClass = (v: string) => {
  const s = String(v || "").toUpperCase();
  if (["ACTIVE", "APPROVED", "PAID"].includes(s)) return "bg-emerald-100 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300";
  if (["PENDING", "GENERATED"].includes(s)) return "bg-amber-100 text-amber-700 dark:bg-amber-500/15 dark:text-amber-300";
  if (["REJECTED", "INACTIVE", "CANCELLED"].includes(s)) return "bg-rose-100 text-rose-700 dark:bg-rose-500/15 dark:text-rose-300";
  return "bg-gray-100 text-gray-700 dark:bg-gray-600 dark:text-gray-200";
};

const withSno = (rows: any[]) => rows.map((r, i) => ({ sno: i + 1, ...r }));
const SNO: Col = { key: "sno", label: "S.No", type: "num" };

// Group teachers by a field → male / female / active / inactive / total
const groupCount = (list: Teacher[], key: "department" | "designation", label: string): Built => {
  const map: Record<string, { male: number; female: number; active: number; inactive: number; total: number }> = {};
  for (const t of list) {
    const g = t[key] || "Not Assigned";
    const m = map[g] || (map[g] = { male: 0, female: 0, active: 0, inactive: 0, total: 0 });
    if (t.gender === "Male") m.male++;
    else if (t.gender === "Female") m.female++;
    if (t.status === "active") m.active++; else m.inactive++;
    m.total++;
  }
  const rows = Object.entries(map).sort((a, b) => b[1].total - a[1].total).map(([group, c]) => ({ group, ...c }));
  const sum = (k: string) => rows.reduce((a, r: any) => a + r[k], 0);
  return {
    columns: [SNO, { key: "group", label }, { key: "male", label: "Male", type: "num" }, { key: "female", label: "Female", type: "num" }, { key: "active", label: "Active", type: "num" }, { key: "inactive", label: "Inactive", type: "num" }, { key: "total", label: "Total", type: "num" }],
    rows: withSno(rows),
    totals: { group: "Total", male: sum("male"), female: sum("female"), active: sum("active"), inactive: sum("inactive"), total: sum("total") },
  };
};

// ═══════════════════════════════════════════════════════════════════════════
// MAIN COMPONENT
// ═══════════════════════════════════════════════════════════════════════════

// Small labelled wrapper used by the filter bar
function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="block min-w-0">
      <span className="block text-[10px] font-semibold uppercase tracking-wide text-gray-500 dark:text-gray-400 mb-0.5">{label}</span>
      {children}
    </label>
  );
}

export default function TeacherReports() {
  const navigate = useNavigate();
  const term = useInstitutionTerminology();
  const now = new Date();

  // Report + filters live in the URL — refresh / Back keep them
  const [f, , setFilters] = useUrlFilters({
    report: "", dept: "", desig: "", gender: "", status: "active",
    month: String(now.getMonth()), smonth: String(now.getMonth() + 1), year: String(now.getFullYear()),
    from: "", to: "", lstatus: "",
  });
  const set = (k: string, v: string) => setFilters({ [k]: v } as any);

  const [teachers, setTeachers] = useState<Teacher[]>([]);
  const [teachersLoading, setTeachersLoading] = useState(true);
  const [pendingLeaves, setPendingLeaves] = useState(0);
  const [srcData, setSrcData] = useState<any[]>([]);
  const [srcLoading, setSrcLoading] = useState(false);
  const [error, setError] = useState("");
  const [catalogSearch, setCatalogSearch] = useState("");
  const [resultSearch, setResultSearch] = useState("");
  const [reloadKey, setReloadKey] = useState(0);

  const tenant: TenantInfo = useMemo(() => { try { return JSON.parse(localStorage.getItem("tenant") || "{}"); } catch { return {}; } }, []);
  const user = useMemo(() => { try { return JSON.parse(localStorage.getItem("user") || "{}"); } catch { return {}; } }, []);

  const report = REPORT_TYPES.find((r) => r.id === f.report && !r.id.startsWith("go:"));
  const has = (k: FilterKey) => !!report?.filters?.includes(k);

  // ─── Teachers (summary cards, dropdowns and all teacher-based reports) ───
  const loadTeachers = useCallback(async () => {
    setTeachersLoading(true);
    try {
      const [tRes, lRes] = await Promise.all([
        axios.get(`${API}/teacher-list`),
        axios.get(`${API}/leave`, { params: { status: "PENDING" } }).catch(() => null),
      ]);
      setTeachers(Array.isArray(tRes.data?.data) ? tRes.data.data : []);
      setPendingLeaves(Array.isArray(lRes?.data?.data) ? lRes!.data.data.length : 0);
      setError("");
    } catch (e: any) {
      setTeachers([]);
      setError(e?.response?.data?.message || "Could not load teachers");
    } finally {
      setTeachersLoading(false);
    }
  }, []);

  useEffect(() => { loadTeachers(); }, [loadTeachers]);

  // ─── Other sources: fetched when report / server-side filters change ───
  const leaveStatus =
    f.report === "pending-leave" ? "PENDING" :
    f.report === "approved-leave" ? "APPROVED" :
    f.report === "rejected-leave" ? "REJECTED" :
    f.report === "leave-register" ? f.lstatus : "";

  useEffect(() => {
    const src = report?.source;
    if (!src || src === "teachers") { setSrcData([]); return; }
    let cancelled = false;
    const run = async () => {
      setSrcLoading(true);
      setError("");
      try {
        let data: any[] = [];
        if (src === "leave") {
          const res = await axios.get(`${API}/leave`, { params: { fromDate: f.from || undefined, toDate: f.to || undefined, status: leaveStatus || undefined } });
          data = res.data?.data || [];
        } else if (src === "salary") {
          const res = await axios.get(`${API}/salary`, { params: { month: f.smonth !== "0" ? f.smonth : undefined, year: f.year || undefined } });
          data = res.data?.data?.salaries || [];
        } else if (src === "performance") {
          data = (await axios.get(`${API}/performance`)).data?.data || [];
        } else if (src === "subjects") {
          data = (await axios.get(`${API}/subject-assignment`)).data?.data || [];
        } else if (src === "workload") {
          data = (await axios.get(`${API}/workload`)).data?.data || [];
        }
        if (!cancelled) setSrcData(Array.isArray(data) ? data : []);
      } catch (e: any) {
        if (!cancelled) { setSrcData([]); setError(e?.response?.data?.message || "Could not load report data"); }
      } finally {
        if (!cancelled) setSrcLoading(false);
      }
    };
    run();
    return () => { cancelled = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [f.report, f.from, f.to, leaveStatus, f.smonth, f.year, reloadKey]);

  // ─── Dropdown options ───
  const deptOptions = useMemo(() => Array.from(new Set(teachers.map((t) => t.department).filter(Boolean))).sort(), [teachers]);
  const desigOptions = useMemo(() => Array.from(new Set(teachers.map((t) => t.designation).filter(Boolean))).sort(), [teachers]);

  // ─── Summary ───
  const summary = useMemo(() => ({
    total: teachers.length,
    active: teachers.filter((t) => t.status === "active").length,
    inactive: teachers.filter((t) => t.status === "inactive").length,
    male: teachers.filter((t) => t.gender === "Male").length,
    female: teachers.filter((t) => t.gender === "Female").length,
  }), [teachers]);

  // ─── Catalog search ───
  const grouped = useMemo(() => {
    const q = catalogSearch.trim().toLowerCase();
    const list = q ? REPORT_TYPES.filter((r) => `${r.title} ${r.description} ${r.category}`.toLowerCase().includes(q)) : REPORT_TYPES;
    const g: Record<string, ReportDef[]> = {};
    for (const c of REPORT_CATEGORIES) g[c.id] = list.filter((r) => r.category === c.id);
    return { g, count: list.length };
  }, [catalogSearch]);

  const openReport = (id: string) => {
    if (id.startsWith("go:")) { navigate(id.slice(3)); return; }
    setResultSearch("");
    setFilters({ report: id, dept: "", desig: "", gender: "", status: "active", lstatus: "", from: "", to: "" } as any, { push: true });
  };

  // ═════════════════════════════════════════════════════════════════════════
  // BUILD REPORT
  // ═════════════════════════════════════════════════════════════════════════

  const built: Built | null = useMemo(() => {
    if (!report) return null;

    // Teacher-based filtering
    let T = teachers;
    if (has("dept") && f.dept) T = T.filter((t) => t.department === f.dept);
    if (has("desig") && f.desig) T = T.filter((t) => t.designation === f.desig);
    if (has("gender") && f.gender) T = T.filter((t) => t.gender === f.gender);
    if (has("status") && f.status) T = T.filter((t) => t.status === f.status);

    const nameCols: Col[] = [SNO, { key: "employeeId", label: "Emp ID" }, { key: "name", label: "Name" }];

    switch (report.id) {
      case "teacher-directory":
        return {
          columns: [...nameCols, { key: "gender", label: "Gender" }, { key: "department", label: "Department" }, { key: "designation", label: "Designation" }, { key: "phone", label: "Phone" }, { key: "email", label: "Email" }, { key: "status", label: "Status", type: "status" }],
          rows: withSno(T),
        };
      case "department-wise": return groupCount(T, "department", "Department");
      case "designation-wise": return groupCount(T, "designation", "Designation");
      case "gender-wise": {
        const total = T.length;
        const rows = ["Male", "Female", "Other", ""].map((g) => {
          const list = T.filter((t) => (g ? t.gender === g : !t.gender));
          return { gender: g || "Not Specified", active: list.filter((t) => t.status === "active").length, inactive: list.filter((t) => t.status === "inactive").length, total: list.length, percent: total ? `${((list.length / total) * 100).toFixed(1)}%` : "0%" };
        }).filter((r) => r.total > 0);
        return {
          columns: [SNO, { key: "gender", label: "Gender" }, { key: "active", label: "Active", type: "num" }, { key: "inactive", label: "Inactive", type: "num" }, { key: "total", label: "Total", type: "num" }, { key: "percent", label: "Share" }],
          rows: withSno(rows),
          totals: { gender: "Total", active: rows.reduce((a, r) => a + r.active, 0), inactive: rows.reduce((a, r) => a + r.inactive, 0), total, percent: "100%" },
        };
      }
      case "contact-list":
        return { columns: [...nameCols, { key: "department", label: "Department" }, { key: "phone", label: "Phone" }, { key: "email", label: "Email" }], rows: withSno(T) };
      case "teacher-register":
        return {
          columns: [...nameCols, { key: "gender", label: "Gender" }, { key: "dobText", label: "Date of Birth" }, { key: "department", label: "Department" }, { key: "designation", label: "Designation" }, { key: "addedOn", label: "Added On" }, { key: "status", label: "Status", type: "status" }],
          rows: withSno([...T].sort((a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime()).map((t) => ({ ...t, dobText: fmtDate(t.dob), addedOn: fmtDate(t.createdAt) }))),
        };
      case "birthday": {
        const m = Number(f.month);
        const rows = T.filter((t) => t.status === "active" && t.dob && new Date(t.dob).getMonth() === m)
          .sort((a, b) => new Date(a.dob!).getDate() - new Date(b.dob!).getDate())
          .map((t) => {
            const d = new Date(t.dob!);
            return { ...t, birthday: `${String(d.getDate()).padStart(2, "0")} ${MONTHS[m].slice(0, 3)}`, turns: now.getFullYear() - d.getFullYear() };
          });
        return { columns: [...nameCols, { key: "birthday", label: "Birthday" }, { key: "turns", label: "Turns", type: "num" }, { key: "department", label: "Department" }, { key: "phone", label: "Phone" }], rows: withSno(rows) };
      }
      case "classes-taught":
        return { columns: [...nameCols, { key: "department", label: "Department" }, { key: "classes", label: "Classes" }, { key: "subjects", label: "Subjects" }], rows: withSno(T.filter((t) => t.classes || t.subjects)) };
      case "class-teacher":
        return { columns: [...nameCols, { key: "classTeacherOf", label: `${term.classTeacher} Of` }, { key: "department", label: "Department" }, { key: "phone", label: "Phone" }], rows: withSno(T.filter((t) => t.classTeacherOf)) };
      case "active-teachers":
      case "inactive-teachers": {
        const want = report.id === "active-teachers" ? "active" : "inactive";
        return {
          columns: [...nameCols, { key: "gender", label: "Gender" }, { key: "department", label: "Department" }, { key: "designation", label: "Designation" }, { key: "subjects", label: "Subjects" }, { key: "classes", label: "Assigned Classes" }, { key: "classTeacherOf", label: `${term.classTeacher} Of` }, { key: "phone", label: "Phone" }, { key: "status", label: "Status", type: "status" }],
          rows: withSno(T.filter((t) => t.status === want)),
        };
      }

      case "subject-assignment":
        return { columns: [SNO, { key: "teacherName", label: "Teacher" }, { key: "employeeId", label: "Emp ID" }, { key: "subjectName", label: "Subject" }, { key: "className", label: "Class" }], rows: withSno(srcData) };
      case "workload": {
        const rows = withSno(srcData);
        return {
          columns: [SNO, { key: "teacherName", label: "Teacher" }, { key: "employeeId", label: "Emp ID" }, { key: "periodsPerWeek", label: "Periods / Week", type: "num" }, { key: "workingDays", label: "Days", type: "num" }, { key: "classes", label: "Classes" }, { key: "subjects", label: "Subjects" }],
          rows,
          totals: { teacherName: "Total", periodsPerWeek: rows.reduce((a, r) => a + (r.periodsPerWeek || 0), 0) },
        };
      }

      case "leave-register":
      case "pending-leave":
      case "approved-leave":
      case "rejected-leave": {
        const rows = withSno(srcData.map((l) => ({ ...l, fromText: fmtDate(l.startDate), toText: fmtDate(l.endDate), appliedText: fmtDate(l.appliedOn) })));
        return {
          columns: [SNO, { key: "teacherName", label: "Teacher" }, { key: "leaveType", label: "Leave Type" }, { key: "fromText", label: "From" }, { key: "toText", label: "To" }, { key: "days", label: "Days", type: "num" }, { key: "status", label: "Status", type: "status" }, { key: "reason", label: "Reason" }, { key: "appliedText", label: "Applied On" }],
          rows,
          totals: { teacherName: "Total", days: rows.reduce((a, r) => a + (Number(r.days) || 0), 0) },
        };
      }
      case "leave-summary": {
        const map: Record<string, any> = {};
        for (const l of srcData) {
          const m = map[l.teacherId] || (map[l.teacherId] = { teacherName: l.teacherName, employeeId: l.employeeId, applications: 0, approvedDays: 0, pending: 0, rejected: 0 });
          m.applications++;
          if (l.status === "APPROVED") m.approvedDays += Number(l.days) || 0;
          if (l.status === "PENDING") m.pending++;
          if (l.status === "REJECTED") m.rejected++;
        }
        const rows = withSno(Object.values(map).sort((a: any, b: any) => b.approvedDays - a.approvedDays));
        const sum = (k: string) => rows.reduce((a, r) => a + (r[k] || 0), 0);
        return {
          columns: [SNO, { key: "teacherName", label: "Teacher" }, { key: "employeeId", label: "Emp ID" }, { key: "applications", label: "Applications", type: "num" }, { key: "approvedDays", label: "Approved Days", type: "num" }, { key: "pending", label: "Pending", type: "num" }, { key: "rejected", label: "Rejected", type: "num" }],
          rows,
          totals: { teacherName: "Total", applications: sum("applications"), approvedDays: sum("approvedDays"), pending: sum("pending"), rejected: sum("rejected") },
        };
      }

      case "salary-register":
      case "unpaid-salary": {
        const list = report.id === "unpaid-salary" ? srcData.filter((s) => s.status !== "PAID") : srcData;
        const rows = withSno(list.map((s) => ({ ...s, period: `${MONTHS[(s.month || 1) - 1]?.slice(0, 3)} ${s.year}` })));
        const sum = (k: string) => rows.reduce((a, r) => a + (Number(r[k]) || 0), 0);
        return {
          columns: [SNO, { key: "teacherName", label: "Teacher" }, { key: "employeeId", label: "Emp ID" }, { key: "period", label: "Month" }, { key: "basicSalary", label: "Basic", type: "money" }, { key: "totalAllowances", label: "Allowances", type: "money" }, { key: "totalDeductions", label: "Deductions", type: "money" }, { key: "netSalary", label: "Net Salary", type: "money" }, { key: "status", label: "Status", type: "status" }],
          rows,
          totals: { teacherName: "Total", basicSalary: sum("basicSalary"), totalAllowances: sum("totalAllowances"), totalDeductions: sum("totalDeductions"), netSalary: sum("netSalary") },
        };
      }

      case "performance-ratings":
        return {
          columns: [SNO, { key: "teacherName", label: "Teacher" }, { key: "employeeId", label: "Emp ID" }, { key: "academicYear", label: "Academic Year" }, { key: "overallRating", label: "Rating", type: "rating" }, { key: "remarks", label: "Remarks" }, { key: "evaluatedText", label: "Evaluated On" }],
          rows: withSno(srcData.map((p) => ({ ...p, evaluatedText: fmtDate(p.evaluatedOn) }))),
        };
    }
    return null;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [report?.id, teachers, srcData, f.dept, f.desig, f.gender, f.status, f.month]);

  // Quick search inside the result (does not touch totals)
  const visibleRows = useMemo(() => {
    if (!built) return [];
    const q = resultSearch.trim().toLowerCase();
    if (!q) return built.rows;
    return built.rows.filter((r) => built.columns.some((c) => String(r[c.key] ?? "").toLowerCase().includes(q)));
  }, [built, resultSearch]);

  const loading = report?.source === "teachers" ? teachersLoading : srcLoading;

  const subtitle = (): string => {
    const p: string[] = [];
    if (has("dept") && f.dept) p.push(`Dept: ${f.dept}`);
    if (has("desig") && f.desig) p.push(`Designation: ${f.desig}`);
    if (has("gender") && f.gender) p.push(`Gender: ${f.gender}`);
    if (has("status")) p.push(`Status: ${f.status || "All"}`);
    if (has("month")) p.push(`Month: ${MONTHS[Number(f.month)]}`);
    if (has("smonth")) p.push(`Month: ${f.smonth === "0" ? "All" : MONTHS[Number(f.smonth) - 1]} ${f.year}`);
    if (has("from") && (f.from || f.to)) p.push(`Period: ${f.from ? fmtDate(f.from) : "…"} – ${f.to ? fmtDate(f.to) : "…"}`);
    if (report?.id === "leave-register" && f.lstatus) p.push(`Status: ${f.lstatus}`);
    p.push(`Records: ${visibleRows.length}`);
    return p.join("  |  ");
  };

  // ═════════════════════════════════════════════════════════════════════════
  // PRINT / CSV
  // ═════════════════════════════════════════════════════════════════════════

  // Activate / deactivate a teacher from the Active / Inactive reports (same API as the All Teachers page)
  const [togglingId, setTogglingId] = useState("");
  const isStatusReport = report?.id === "active-teachers" || report?.id === "inactive-teachers";
  const toggleTeacher = async (t: any) => {
    const makeActive = t.status === "inactive";
    const msg = makeActive
      ? `Activate ${t.name} again?\n\nLogin will work again. Subjects and class must be assigned again.`
      : `Deactivate ${t.name}?\n\n• All subjects of this teacher will become FREE\n• If class teacher, that section will become FREE\n• Timetable periods will become FREE\n• Login will be blocked\n\nYou can then assign these to another teacher.`;
    if (!window.confirm(msg)) return;
    setTogglingId(t.id);
    try {
      const res = await axios.patch(`${API_BASE_URL}/api/teacher/${t.id}/active`, { active: makeActive }, { headers: { Authorization: `Bearer ${localStorage.getItem("token")}` } });
      const f = res.data?.data?.freed || {};
      if (makeActive) toast.success(`${t.name} is active again`);
      else toast.success(`${t.name} deactivated. Freed: ${f.subjects || 0} subject(s), ${f.classTeacherOf || 0} class-teacher section(s), ${f.periods || 0} period(s)`, { duration: 6000 });
      await loadTeachers();
    } catch (e: any) {
      toast.error(e?.response?.data?.message || "Could not change teacher status");
    } finally {
      setTogglingId("");
    }
  };

  const handlePrint = async () => {
    if (!built || visibleRows.length === 0) return;
    const w = window.open("", "_blank");
    if (!w) return;
    let signatureHTML = "";
    try { signatureHTML = await getPrintSignatureHTML(); } catch { /* optional */ }

    const logo = getLogoUrl(tenant?.logoUrl);
    const landscape = built.columns.length > 7;
    const th = built.columns.map((c) => `<th style="border:1px solid #333;padding:5px 8px;background:#f0f0f0;font-size:11px;white-space:nowrap;text-align:${c.type && c.type !== "status" && c.type !== "text" ? "right" : "left"}">${esc(c.label)}</th>`).join("");
    const td = (r: any, c: Col, bold = false) => `<td style="border:1px solid #ccc;padding:4px 8px;font-size:11px;${bold ? "font-weight:bold;" : ""}text-align:${c.type && c.type !== "status" && c.type !== "text" ? "right" : "left"}">${esc(r[c.key] === undefined && bold ? "" : displayValue(r[c.key], c.type))}</td>`;
    const body = visibleRows.map((r) => `<tr>${built.columns.map((c) => td(r, c)).join("")}</tr>`).join("");
    const foot = built.totals && !resultSearch ? `<tr>${built.columns.map((c) => td(built.totals!, c, true)).join("")}</tr>` : "";

    w.document.write(`<!DOCTYPE html><html><head><title>${esc(report!.title)}</title>
<style>@page{size:A4 ${landscape ? "landscape" : "portrait"};margin:10mm}body{font-family:Arial,sans-serif;margin:0;padding:8px}table{width:100%;border-collapse:collapse}thead{display:table-header-group}tr{page-break-inside:avoid}</style></head><body>
<div style="display:flex;align-items:center;border-bottom:2px solid #333;padding-bottom:8px;margin-bottom:6px">
  ${logo ? `<img src="${esc(logo)}" style="width:50px;height:50px;object-fit:contain;margin-right:12px"/>` : ""}
  <div style="flex:1;text-align:center">
    <div style="font-size:16px;font-weight:bold">${esc(tenant?.name || "School Name")}</div>
    <div style="font-size:10px;color:#555">${esc(tenant?.address || "")}</div>
    <div style="font-size:10px;color:#555">${esc(tenant?.phone || "")}${tenant?.email ? " | " + esc(tenant.email) : ""}</div>
  </div>
  <div style="text-align:right;font-size:9px;color:#666"><div>Printed by: ${esc(user?.name || "Admin")}</div><div>${new Date().toLocaleString("en-IN")}</div></div>
</div>
<div style="text-align:center;margin-bottom:8px"><div style="font-size:14px;font-weight:bold">${esc(report!.title)}</div><div style="font-size:10px;color:#666">${esc(subtitle())}</div></div>
<table><thead><tr>${th}</tr></thead><tbody>${body}${foot}</tbody></table>
<div style="margin-top:36px">${signatureHTML}</div>
<script>window.onload=function(){window.print()}</script></body></html>`);
    w.document.close();
  };

  const exportCSV = () => {
    if (!built || visibleRows.length === 0) return;
    const q = (v: any) => `"${String(v ?? "").replace(/"/g, '""')}"`;
    const lines = [built.columns.map((c) => q(c.label)).join(",")];
    for (const r of visibleRows) lines.push(built.columns.map((c) => q(r[c.key])).join(","));
    if (built.totals && !resultSearch) lines.push(built.columns.map((c) => q(built.totals![c.key])).join(","));
    const blob = new Blob(["\uFEFF" + lines.join("\n")], { type: "text/csv;charset=utf-8;" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `${report!.id}-${new Date().toISOString().split("T")[0]}.csv`;
    a.click();
    URL.revokeObjectURL(a.href);
  };

  // ═════════════════════════════════════════════════════════════════════════
  // RENDER
  // ═════════════════════════════════════════════════════════════════════════

  const inputCls = "w-full border border-gray-200 dark:border-gray-600 rounded-lg px-2.5 py-1.5 text-sm bg-white dark:bg-gray-700 text-gray-700 dark:text-gray-200 focus:ring-2 focus:ring-primary-500 focus:outline-none";

  const cards = [
    { label: "Total Teachers", value: summary.total, icon: Users, cls: "from-sky-50 border-sky-200 text-sky-700 dark:from-sky-500/10 dark:border-sky-500/30 dark:text-sky-300", go: "teacher-directory", patch: { status: "" } },
    { label: "Active", value: summary.active, icon: UserCheck, cls: "from-emerald-50 border-emerald-200 text-emerald-700 dark:from-emerald-500/10 dark:border-emerald-500/30 dark:text-emerald-300", go: "active-teachers" },
    { label: "Inactive", value: summary.inactive, icon: UserX, cls: "from-rose-50 border-rose-200 text-rose-700 dark:from-rose-500/10 dark:border-rose-500/30 dark:text-rose-300", go: "inactive-teachers" },
    { label: "Male", value: summary.male, icon: Users, cls: "from-blue-50 border-blue-200 text-blue-700 dark:from-blue-500/10 dark:border-blue-500/30 dark:text-blue-300", go: "gender-wise" },
    { label: "Female", value: summary.female, icon: Users, cls: "from-pink-50 border-pink-200 text-pink-700 dark:from-pink-500/10 dark:border-pink-500/30 dark:text-pink-300", go: "gender-wise" },
    { label: "Pending Leave", value: pendingLeaves, icon: Clock, cls: "from-amber-50 border-amber-200 text-amber-700 dark:from-amber-500/10 dark:border-amber-500/30 dark:text-amber-300", go: "pending-leave" },
  ];

  return (
    <div className="p-3 md:p-4 bg-gray-50 dark:bg-gray-900 min-h-screen">
      {/* ─── Header ─── */}
      <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
        <div className="min-w-0">
          <h1 className="text-xl md:text-2xl font-bold text-gray-800 dark:text-gray-100 flex items-center gap-2">
            <BarChart3 className="w-6 h-6 text-primary-600" /> Teacher Reports
          </h1>
          <p className="text-xs md:text-sm text-gray-500 dark:text-gray-400">Pick a report → set filters → Print / Export</p>
        </div>
        <div className="flex items-center gap-2 w-full sm:w-auto">
          {!report && (
            <div className="relative flex-1 sm:w-72">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
              <input value={catalogSearch} onChange={(e) => setCatalogSearch(e.target.value)} placeholder="Search reports (e.g. leave, salary)…"
                className="w-full pl-9 pr-3 py-2 border border-gray-200 dark:border-gray-700 rounded-xl bg-white dark:bg-gray-800 text-sm text-gray-700 dark:text-gray-200 placeholder-gray-400 focus:ring-2 focus:ring-primary-500 focus:outline-none" />
            </div>
          )}
          <button onClick={() => navigate("/teacher-dashboard")}
            className="flex-none px-3 py-2 border border-gray-200 dark:border-gray-700 rounded-lg text-gray-600 dark:text-gray-300 hover:bg-white dark:hover:bg-gray-800 text-sm flex items-center gap-1">
            <ArrowLeft className="w-4 h-4" /> <span className="hidden sm:inline">Back to Teachers</span><span className="sm:hidden">Back</span>
          </button>
        </div>
      </div>

      {/* ═══════════════ REPORT CATALOG (fits one screen on desktop) ═══════════════ */}
      {!report && (
        <>
          <div className="grid grid-cols-3 lg:grid-cols-6 gap-2 mb-3">
            {cards.map((c) => (
              <button key={c.label} onClick={() => { openReport(c.go); if (c.patch) setFilters({ report: c.go, ...c.patch } as any); }}
                className={`text-left rounded-xl border bg-gradient-to-br to-white dark:to-gray-800 px-3 py-2 hover:shadow-md hover:-translate-y-px transition ${c.cls}`} title="Open the related report">
                <div className="flex items-center gap-1.5">
                  <span className="w-6 h-6 rounded-md bg-white/70 dark:bg-white/10 flex items-center justify-center flex-none"><c.icon className="w-3.5 h-3.5" /></span>
                  <span className="text-[12px] font-semibold text-gray-700 dark:text-gray-200 truncate">{c.label}</span>
                </div>
                <div className="text-xl md:text-2xl font-bold mt-0.5 leading-tight">{teachersLoading ? "…" : Number(c.value || 0).toLocaleString("en-IN")}</div>
              </button>
            ))}
          </div>

          {error && <div className="mb-3 px-3 py-2 rounded-lg bg-rose-50 dark:bg-rose-500/10 text-rose-700 dark:text-rose-300 text-sm flex items-center gap-2"><AlertCircle className="w-4 h-4" /> {error}</div>}

          {grouped.count === 0 ? (
            <p className="py-10 text-center text-sm text-gray-500 dark:text-gray-400">No report found for "{catalogSearch}"</p>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-2.5 items-start">
              {REPORT_CATEGORIES.map((cat) => {
                const list = grouped.g[cat.id] || [];
                if (!list.length) return null;
                const th = CAT_THEME[cat.color];
                const CatIcon = cat.icon;
                return (
                  <div key={cat.id} className={`rounded-xl border ${th.border} bg-white dark:bg-gray-800 shadow-sm overflow-hidden`}>
                    <div className={`flex items-center justify-between gap-2 px-3 py-2 border-b ${th.border} ${th.head}`}>
                      <div className="flex items-center gap-2 min-w-0">
                        <CatIcon className={`w-4 h-4 flex-none ${th.icon}`} />
                        <h2 className="text-[14px] font-bold text-gray-900 dark:text-white truncate">{cat.label}</h2>
                      </div>
                      <span className={`flex-none text-[11px] font-bold min-w-[20px] h-[20px] px-1.5 rounded-full inline-flex items-center justify-center ${th.badge}`}>{list.length}</span>
                    </div>
                    <div className="p-1 space-y-px">
                      {list.map((r) => {
                        const Icon = r.icon;
                        return (
                          <button key={r.id} onClick={() => openReport(r.id)} title={r.description}
                            className="w-full flex items-center gap-2 px-2 py-1.5 rounded-lg text-left hover:bg-gray-50 dark:hover:bg-gray-700/60 active:bg-gray-100 group">
                            <span className={`w-7 h-7 flex-none rounded-lg flex items-center justify-center ${th.chip}`}><Icon className={`w-3.5 h-3.5 ${th.icon}`} /></span>
                            <span className="flex-1 min-w-0">
                              <span className="block text-[13px] font-semibold text-gray-800 dark:text-gray-100 leading-tight truncate">{r.title}</span>
                              <span className="block text-[11px] text-gray-500 dark:text-gray-400 leading-snug truncate">{r.description}</span>
                            </span>
                            {r.id.startsWith("go:") && <ChevronRight className="w-4 h-4 flex-none text-gray-300 group-hover:text-primary-500" />}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </>
      )}

      {/* ═══════════════ REPORT VIEW ═══════════════ */}
      {report && (
        <div className="bg-white dark:bg-gray-800 rounded-xl shadow-sm border border-gray-100 dark:border-gray-700 overflow-hidden">
          {/* Title + actions */}
          <div className="flex flex-wrap items-center justify-between gap-2 px-3 md:px-4 py-2.5 border-b border-gray-100 dark:border-gray-700">
            <div className="flex items-center gap-2 min-w-0">
              <button onClick={() => { const idx = (window.history.state as any)?.idx; if (typeof idx === "number" && idx > 0) navigate(-1); else setFilters({ report: "" } as any); }} className="flex-none p-1.5 rounded-lg hover:bg-gray-100 dark:hover:bg-gray-700 text-gray-500" title="All reports"><ArrowLeft className="w-4 h-4" /></button>
              <report.icon className="w-5 h-5 text-primary-500 flex-none" />
              <div className="min-w-0">
                <h2 className="text-base font-bold text-gray-800 dark:text-gray-100 truncate">{report.title}</h2>
                <p className="text-[11px] text-gray-400 dark:text-gray-500 truncate">{subtitle()}</p>
              </div>
            </div>
            <div className="flex items-center gap-1.5">
              <button onClick={() => (report.source === "teachers" ? loadTeachers() : setReloadKey((k) => k + 1))} className="px-2.5 py-1.5 rounded-lg border border-gray-200 dark:border-gray-600 text-gray-600 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-gray-700 text-xs flex items-center gap-1" title="Refresh">
                <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} /><span className="hidden sm:inline">Refresh</span>
              </button>
              <button onClick={exportCSV} disabled={!visibleRows.length} className="px-2.5 py-1.5 rounded-lg border border-green-200 dark:border-green-700 bg-green-50 dark:bg-green-900/30 text-green-700 dark:text-green-400 text-xs font-medium flex items-center gap-1 disabled:opacity-40">
                <Download className="w-3.5 h-3.5" /> Excel
              </button>
              <button onClick={handlePrint} disabled={!visibleRows.length} className="px-2.5 py-1.5 rounded-lg bg-primary-600 hover:bg-primary-700 text-white text-xs font-medium flex items-center gap-1 disabled:opacity-40">
                <Printer className="w-3.5 h-3.5" /> Print
              </button>
            </div>
          </div>

          {/* Filters (results update instantly) */}
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2 px-3 md:px-4 py-2.5 bg-gray-50/60 dark:bg-gray-800/60 border-b border-gray-100 dark:border-gray-700">
            {has("dept") && (
              <Field label="Department">
                <select value={f.dept} onChange={(e) => set("dept", e.target.value)} className={inputCls}>
                  <option value="">All</option>
                  {deptOptions.map((d) => <option key={d} value={d}>{d}</option>)}
                </select>
              </Field>
            )}
            {has("desig") && (
              <Field label="Designation">
                <select value={f.desig} onChange={(e) => set("desig", e.target.value)} className={inputCls}>
                  <option value="">All</option>
                  {desigOptions.map((d) => <option key={d} value={d}>{d}</option>)}
                </select>
              </Field>
            )}
            {has("gender") && (
              <Field label="Gender">
                <select value={f.gender} onChange={(e) => set("gender", e.target.value)} className={inputCls}>
                  <option value="">All</option><option value="Male">Male</option><option value="Female">Female</option><option value="Other">Other</option>
                </select>
              </Field>
            )}
            {has("status") && (
              <Field label="Status">
                <select value={f.status} onChange={(e) => set("status", e.target.value)} className={inputCls}>
                  <option value="">All</option><option value="active">Active</option><option value="inactive">Inactive</option>
                </select>
              </Field>
            )}
            {has("month") && (
              <Field label="Month">
                <select value={f.month} onChange={(e) => set("month", e.target.value)} className={inputCls}>
                  {MONTHS.map((m, i) => <option key={m} value={i}>{m}</option>)}
                </select>
              </Field>
            )}
            {has("smonth") && (
              <Field label="Month">
                <select value={f.smonth} onChange={(e) => set("smonth", e.target.value)} className={inputCls}>
                  <option value="0">All months</option>
                  {MONTHS.map((m, i) => <option key={m} value={i + 1}>{m}</option>)}
                </select>
              </Field>
            )}
            {has("year") && (
              <Field label="Year">
                <select value={f.year} onChange={(e) => set("year", e.target.value)} className={inputCls}>
                  {[0, 1, 2, 3].map((d) => now.getFullYear() + 1 - d).map((y) => <option key={y} value={y}>{y}</option>)}
                </select>
              </Field>
            )}
            {has("from") && (
              <Field label="From">
                <input type="date" value={f.from} max={f.to || undefined} onChange={(e) => set("from", e.target.value)} className={inputCls} />
              </Field>
            )}
            {has("to") && (
              <Field label="To">
                <input type="date" value={f.to} min={f.from || undefined} onChange={(e) => set("to", e.target.value)} className={inputCls} />
              </Field>
            )}
            {has("lstatus") && (
              <Field label="Leave Status">
                <select value={f.lstatus} onChange={(e) => set("lstatus", e.target.value)} className={inputCls}>
                  <option value="">All</option><option value="PENDING">Pending</option><option value="APPROVED">Approved</option><option value="REJECTED">Rejected</option><option value="CANCELLED">Cancelled</option>
                </select>
              </Field>
            )}
            <Field label="Search in result">
              <div className="relative">
                <Search className="absolute left-2 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-gray-400" />
                <input value={resultSearch} onChange={(e) => setResultSearch(e.target.value)} placeholder="Name, phone…" className={`${inputCls} pl-7`} />
              </div>
            </Field>
          </div>

          {/* Table — scrolls inside, page itself stays put */}
          {error ? (
            <div className="py-12 text-center text-rose-600 dark:text-rose-400 text-sm"><AlertCircle className="w-8 h-8 mx-auto mb-2 opacity-70" />{error}</div>
          ) : loading ? (
            <div className="flex items-center justify-center py-16 text-gray-500 dark:text-gray-400 text-sm">
              <div className="w-6 h-6 border-2 border-primary-500 border-t-transparent rounded-full animate-spin mr-3" /> Loading…
            </div>
          ) : !built || visibleRows.length === 0 ? (
            <div className="text-center py-14 text-gray-400 dark:text-gray-500">
              <AlertCircle className="w-10 h-10 mx-auto mb-2 opacity-50" />
              <p className="font-medium">No data found</p>
              <p className="text-xs">Try changing the filters</p>
            </div>
          ) : (
            <div className="overflow-auto max-h-[calc(100vh-240px)] md:max-h-[calc(100vh-250px)]">
              <table className="w-full text-sm">
                <thead className="sticky top-0 z-10">
                  <tr className="bg-gray-100 dark:bg-gray-700">
                    {built.columns.map((c) => (
                      <th key={c.key} className={`px-3 py-2 text-[11px] font-semibold text-gray-600 dark:text-gray-300 uppercase whitespace-nowrap ${c.type === "num" || c.type === "money" || c.type === "rating" ? "text-right" : "text-left"}`}>{c.label}</th>
                    ))}
                    {isStatusReport && <th className="px-3 py-2 text-[11px] font-semibold text-gray-600 dark:text-gray-300 uppercase text-right whitespace-nowrap">Action</th>}
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100 dark:divide-gray-700">
                  {visibleRows.map((r, i) => (
                    <tr key={r.id || i} className="hover:bg-gray-50 dark:hover:bg-gray-700/40">
                      {built.columns.map((c) => (
                        <td key={c.key} className={`px-3 py-1.5 text-[13px] text-gray-700 dark:text-gray-200 ${c.type === "num" || c.type === "money" || c.type === "rating" ? "text-right tabular-nums whitespace-nowrap" : c.key === "reason" || c.key === "subjects" || c.key === "classes" || c.key === "remarks" ? "min-w-[160px]" : "whitespace-nowrap"}`}>
                          {c.type === "status"
                            ? <span className={`px-2 py-0.5 rounded-full text-[11px] font-medium capitalize ${statusClass(r[c.key])}`}>{String(r[c.key] || "-").toLowerCase()}</span>
                            : displayValue(r[c.key], c.type)}
                        </td>
                      ))}
                      {isStatusReport && (
                        <td className="px-3 py-1.5 text-right whitespace-nowrap">
                          <button onClick={() => toggleTeacher(r)} disabled={togglingId === r.id}
                            className={`px-2.5 py-1 rounded-lg text-[12px] font-bold text-white disabled:opacity-50 ${r.status === "inactive" ? "bg-green-600 hover:bg-green-700" : "bg-amber-600 hover:bg-amber-700"}`}>
                            {togglingId === r.id ? "…" : r.status === "inactive" ? "Activate" : "Deactivate"}
                          </button>
                        </td>
                      )}
                    </tr>
                  ))}
                </tbody>
                {built.totals && !resultSearch && (
                  <tfoot className="sticky bottom-0">
                    <tr className="bg-gray-100 dark:bg-gray-700 font-semibold">
                      {built.columns.map((c) => (
                        <td key={c.key} className={`px-3 py-2 text-[13px] text-gray-800 dark:text-gray-100 whitespace-nowrap ${c.type === "num" || c.type === "money" || c.type === "rating" ? "text-right tabular-nums" : ""}`}>
                          {built.totals![c.key] === undefined ? "" : displayValue(built.totals![c.key], c.type)}
                        </td>
                      ))}
                    </tr>
                  </tfoot>
                )}
              </table>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
