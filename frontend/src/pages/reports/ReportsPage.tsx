
import { useNavigate } from "react-router-dom";
import { useState, useEffect, useMemo, useRef } from "react";
import axios from "axios";
import { getFullUrl } from "../../utils/url";
import toast from "react-hot-toast";
import {
  GraduationCap,
  IndianRupee,
  ClipboardCheck,
  BookOpen,
  Bus,
  CheckCircle,
  FileText,
  Users,
  Printer,
  IdCard,
  TrendingUp,
  Clock,
  AlertTriangle,
  PieChart,
  FileBarChart,
  Fuel,
  BookOpenCheck,
  Library,
  DollarSign,
  UserCheck,
  Building2,
  ScrollText,
  Star,
  ArrowUpDown,
  BarChart3,
  Layers,
  ListOrdered,
  UserX,
  FileCheck,
  CalendarDays,
  CalendarRange,
  CalendarClock,
  Tag,
  Briefcase,
  Wrench,
  Route,
  BookMarked,
  AlertCircle,
  TrendingDown,
  Activity,
  PenTool,
  Layout,
  Palette,
  FileSpreadsheet,
  Search,
  History,
  X,
  Package,
  Shield,
} from "lucide-react";

interface ReportItem {
  title: string;
  desc: string;
  icon: any;
  path: string;
  comingSoon?: boolean;
}

interface ReportCategory {
  category: string;
  desc: string;
  gradient: string;
  items: ReportItem[];
}

// Every report explains, in one line, exactly what it gives you — so you never have to
// click into something just to find out what it is (the "industrial ERP" way of organizing
// a big report list: searchable, grouped, and self-explanatory).
const reportData: ReportCategory[] = [
  {
    category: "Student Reports",
    desc: "Everything about who is enrolled — lists, profiles, promotions and printable documents.",
    gradient: "linear-gradient(135deg, #3b82f6, #2563eb)",
    items: [
      { title: "Student List", desc: "Full list of enrolled students with class, section and contact details.", icon: GraduationCap, path: "/students" },
      { title: "Student Profile", desc: "One student's complete record — personal, academic and family details.", icon: Users, path: "/student-profile" },
      { title: "Student Report", desc: "A printable summary report for one or more students.", icon: FileBarChart, path: "/students/reports" },
      { title: "Promotion List", desc: "Which students were promoted to the next class, and when.", icon: ArrowUpDown, path: "/students/promotion" },
      { title: "TC Report and Other certificates", desc: "Transfer Certificates, bonafide and other official certificates.", icon: ScrollText, path: "/certificates" },
      { title: "ID Card", desc: "Print student ID cards for a class or the whole school.", icon: IdCard, path: "/students/id-card" },
    ],
  },
  {
    category: "Exam Reports",
    desc: "Marks, results and rankings from every exam, by class, subject or student.",
    gradient: "linear-gradient(135deg, #a855f7, #7c3aed)",
    items: [
      { title: "Exam Wise Marks", desc: "Raw marks entered for a chosen exam.", icon: FileText, path: "/exam-reports?tab=marks" },
      { title: "Class Result", desc: "Pass/fail summary and average for a whole class.", icon: FileBarChart, path: "/exam-reports?tab=result_summary" },
      { title: "Subject Wise", desc: "How each subject performed across a class — weakest subjects stand out.", icon: BookOpen, path: "/exam-reports?tab=subject_wise" },
      { title: "Topper Report", desc: "Highest scorers for an exam or class.", icon: Star, path: "/exam-reports?tab=topper_list" },
      { title: "Pass/Fail Report", desc: "Who passed and who failed, with the subjects they failed in.", icon: CheckCircle, path: "/exam-reports?tab=pass_fail" },
      { title: "Grade Report", desc: "Letter-grade breakdown instead of raw marks.", icon: FileCheck, path: "/exam-reports?tab=grade_report" },
      { title: "Attendance Report", desc: "Who attended the exam and who was absent.", icon: UserCheck, path: "/exam-reports?tab=attendance" },
      { title: "Rank List", desc: "Students ranked by overall result, best to worst.", icon: ListOrdered, path: "/exam-reports?tab=result_summary" },
      { title: "Consolidated Report Card", desc: "Combine marks across multiple exams into one report card.", icon: Layers, path: "/exams" },
    ],
  },
  {
    category: "Attendance Reports",
    desc: "Who showed up — day by day, month by month, or for the whole year.",
    gradient: "linear-gradient(135deg, #f97316, #ea580c)",
    items: [
      { title: "Daily Attendance", desc: "Attendance for one specific day, class by class.", icon: CalendarDays, path: "/attendance-report?tab=datewise" },
      { title: "Monthly Attendance", desc: "Attendance totals for a chosen month.", icon: CalendarRange, path: "/attendance-report?tab=monthly" },
      { title: "Yearly Attendance", desc: "Attendance trend across the whole academic year.", icon: CalendarClock, path: "/attendance-report?tab=yearly" },
      { title: "Student Attendance", desc: "Each student's attendance %, section by section.", icon: UserCheck, path: "/attendance-report?tab=classwise" },
      { title: "Teacher Attendance", desc: "Staff attendance instead of students.", icon: Users, path: "/teacher-attendance" },
      { title: "Attendance Register", desc: "Printable day-by-day register, like a physical attendance book.", icon: ClipboardCheck, path: "/attendance-report?tab=classwise" },
      { title: "Attendance Summary", desc: "One-page overview of attendance across the whole school.", icon: PieChart, path: "/attendance-report?tab=school" },
    ],
  },
  {
    category: "Fee Reports",
    desc: "Money collected, pending and overdue — per student, per class, per day.",
    gradient: "linear-gradient(135deg, #22c55e, #16a34a)",
    items: [
      { title: "Collection Report", desc: "How much fee was collected, filterable by date range.", icon: IndianRupee, path: "/fees/reports" },
      { title: "Pending Fees", desc: "Students who still owe fees, with the amount due.", icon: AlertTriangle, path: "/fees/reminders" },
      { title: "Defaulter List", desc: "Students most overdue on fee payments.", icon: UserX, path: "/fees/reminders" },
      { title: "Receipt Print", desc: "Reprint a fee receipt already issued to a student.", icon: Printer, path: "/fees/collection" },
      { title: "Fee Register", desc: "Full ledger of every fee transaction.", icon: FileText, path: "/fees/reports" },
      { title: "Daily Collection", desc: "Fee collected on one specific day.", icon: CalendarDays, path: "/fees/reports" },
      { title: "Class Wise Collection", desc: "Fee collected and due, broken down by class.", icon: Layers, path: "/fees/reports" },
      { title: "Discount Report", desc: "Scholarships and fee discounts given, and to whom.", icon: Tag, path: "/fees/discounts" },
      { title: "Fine Report", desc: "Late-payment fines charged.", icon: AlertCircle, path: "/fees/fine-rules" },
    ],
  },
  {
    category: "Teacher Reports",
    desc: "Staff lists, salary, leave and performance for the teaching staff.",
    gradient: "linear-gradient(135deg, #ec4899, #db2777)",
    items: [
      { title: "Teacher List", desc: "All teachers with subject and class assignments.", icon: Users, path: "/teachers" },
      { title: "Teacher Profile", desc: "One teacher's complete record.", icon: Users, path: "/teachers" },
      { title: "Salary Report", desc: "Salary paid to teaching staff.", icon: DollarSign, path: "/teacher-salary" },
      { title: "Leave Report", desc: "Leave taken and leave balance per teacher.", icon: Clock, path: "/teacher-leave" },
      { title: "Performance", desc: "How a teacher's classes are performing academically.", icon: TrendingUp, path: "/teacher-performance" },
      { title: "Experience", desc: "Years of experience and qualifications on record.", icon: Briefcase, path: "/teacher-reports" },
      { title: "Joining Report", desc: "When each teacher joined the school.", icon: CalendarDays, path: "/teacher-reports" },
      { title: "ID Card", desc: "Print teacher ID cards.", icon: IdCard, path: "/teacher-id-card" },
    ],
  },
  {
    category: "Transport Reports",
    desc: "Vehicles, routes, drivers and the students who use them.",
    gradient: "linear-gradient(135deg, #06b6d4, #0891b2)",
    items: [
      { title: "Vehicle Report", desc: "All vehicles with capacity and status.", icon: Bus, path: "/transport?tab=vehicles" },
      { title: "Route Report", desc: "Every route with its stops.", icon: Route, path: "/transport?tab=routes" },
      { title: "Student Transport", desc: "Which students are assigned to which route/vehicle.", icon: Users, path: "/transport?tab=assignments" },
      { title: "Bus Attendance", desc: "Who boarded the bus, if bus attendance is tracked.", icon: ClipboardCheck, path: "/transport?tab=attendance" },
      { title: "Transport Reports", desc: "General transport usage summary.", icon: FileText, path: "/transport?tab=reports" },
      { title: "Fee Collection", desc: "Transport fee collected and pending.", icon: IndianRupee, path: "/transport?tab=reports" },
      { title: "Driver Report", desc: "Driver assignments and details.", icon: UserCheck, path: "/transport?tab=reports" },
      { title: "Maintenance Report", desc: "Vehicle servicing and maintenance history.", icon: Wrench, path: "/transport?tab=reports" },
      { title: "Fuel Report", desc: "Fuel usage and cost per vehicle.", icon: Fuel, path: "/transport?tab=reports" },
    ],
  },
  {
    category: "Library Reports",
    desc: "Books issued, returned, overdue and the library's stock.",
    gradient: "linear-gradient(135deg, #f59e0b, #d97706)",
    items: [
      { title: "Issue / Return", desc: "Books currently issued and recently returned.", icon: BookOpenCheck, path: "/library?tab=issue-return" },
      { title: "Books Management", desc: "Full book catalogue.", icon: BookMarked, path: "/library?tab=books" },
      { title: "Members", desc: "Students/staff registered as library members.", icon: Users, path: "/library?tab=members" },
      { title: "Library Reports", desc: "General library usage summary.", icon: TrendingUp, path: "/library?tab=reports" },
      { title: "Overdue Books", desc: "Books not returned by their due date.", icon: AlertTriangle, path: "/library?tab=reports" },
      { title: "Book Stock", desc: "How many copies of each book remain.", icon: Library, path: "/library?tab=books" },
      { title: "Fine Report", desc: "Fines charged for late returns.", icon: AlertCircle, path: "/library?tab=reports" },
    ],
  },
  {
    category: "Analytics",
    desc: "Trends over time — not a single number, but the direction things are moving in.",
    gradient: "linear-gradient(135deg, #f43f5e, #e11d48)",
    items: [
      { title: "Admission Analysis", desc: "Admission trend over time.", icon: TrendingUp, path: "/analytics?tab=admission" },
      { title: "Fee Analysis", desc: "Fee collection trend over time.", icon: PieChart, path: "/analytics?tab=fee" },
      { title: "Attendance Analysis", desc: "Attendance trend over time.", icon: BarChart3, path: "/analytics?tab=attendance" },
      { title: "Exam Analysis", desc: "Exam performance trend over time.", icon: Activity, path: "/analytics?tab=exam" },
      { title: "Transport Analysis", desc: "Transport usage trend over time.", icon: Bus, path: "/analytics?tab=transport" },
      { title: "Library Analysis", desc: "Library usage trend over time.", icon: BookOpen, path: "/analytics?tab=library" },
      { title: "Income Analysis", desc: "Income trend over time.", icon: TrendingUp, path: "/analytics?tab=income" },
      { title: "Expense Analysis", desc: "Expense trend over time.", icon: TrendingDown, path: "/analytics?tab=expense" },
    ],
  },
  {
    category: "Designers & Tools",
    desc: "Customize how your printed documents look.",
    gradient: "linear-gradient(135deg, #475569, #334155)",
    items: [
      { title: "Certificate Designer", desc: "Design the layout of printed certificates.", icon: PenTool, path: "/designer/certificate" },
      { title: "Report Designer", desc: "Design the layout of general reports.", icon: Palette, path: "/designer/report" },
      { title: "Report Card Designer", desc: "Design the layout of student report cards.", icon: Layout, path: "/designer/report-card" },
      { title: "ID Card Designer", desc: "Design the layout of ID cards.", icon: IdCard, path: "/designer/id-card" },
    ],
  },
  {
    category: "Report Cards & Templates",
    desc: "Ready-made report card formats for half-yearly, annual and consolidated results.",
    gradient: "linear-gradient(135deg, #8b5cf6, #6d28d9)",
    items: [
      { title: "Half Yearly (With Grade)", desc: "Half-yearly report card showing letter grades.", icon: FileSpreadsheet, path: "/report-card-select?template=half-yearly-grade" },
      { title: "Half Yearly (Without Grade)", desc: "Half-yearly report card showing marks only.", icon: FileSpreadsheet, path: "/report-card-select?template=half-yearly-no-grade" },
      { title: "Annual (With Grade)", desc: "Annual report card showing letter grades.", icon: FileSpreadsheet, path: "/report-card-select?template=annual-grade" },
      { title: "Annual (Without Grade)", desc: "Annual report card showing marks only.", icon: FileSpreadsheet, path: "/report-card-select?template=annual-no-grade" },
      { title: "Consolidated (With Grade)", desc: "Combines all exams into one card, with grades.", icon: Layers, path: "/report-card-select?template=consolidated-grade" },
      { title: "Consolidated (Without Grade)", desc: "Combines all exams into one card, marks only.", icon: Layers, path: "/report-card-select?template=consolidated-no-grade" },
    ],
  },
];

const RECENT_KEY = "reportsRecentlyUsed";
const slug = (s: string) => "cat-" + s.toLowerCase().replace(/[^a-z0-9]+/g, "-");

const OVERVIEW_ROLES = new Set(["ADMIN", "TENANT_ADMIN", "PRINCIPAL", "FOUNDER"]);


const OV_ICON: Record<string, any> = { IndianRupee, GraduationCap, Users, ClipboardCheck, Bus, BookOpen, Package, Shield };
const OV_COLOR: Record<string, string> = {
  money: "#16a34a", academics: "#7c3aed", staff: "#0891b2", pending: "#ca8a04",
  transport: "#0d9488", library: "#b45309", assets: "#475569", audit: "#334155",
};

/**
 * Cross-module health summary at the top of the shared Reports page (Admin + Founder
 * both see this — same endpoint, same component). Collapsed rows expand on click;
 * every number comes from GET /api/dashboard/reports-overview (real data, tenant +
 * academic-year scoped server-side, 60s cache).
 */
function ReportsOverview({ navigate }: { navigate: (p: string) => void }) {
  const [data, setData] = useState<any>(null);
  const [err, setErr] = useState("");
  const [openKey, setOpenKey] = useState<string>("");

  useEffect(() => {
    let cancelled = false;
    axios
      .get(getFullUrl("/api/dashboard/reports-overview"), { headers: { Authorization: `Bearer ${localStorage.getItem("token")}` }, timeout: 20000 })
      .then((r) => { if (!cancelled) setData(r.data?.data || null); })
      .catch((e) => { if (!cancelled) setErr(e?.response?.data?.message || "Could not load the overview"); });
    return () => { cancelled = true; };
  }, []);

  if (err) return <p className="text-xs text-red-500 mb-4">{err}</p>;
  if (!data) return <div className="mb-5 h-16 bg-white border border-gray-200 rounded-xl animate-pulse" />;

  const pillCls = (s: string) => (s === "bad" ? "bg-red-50 text-red-700" : s === "watch" ? "bg-amber-50 text-amber-700" : "bg-green-50 text-green-700");
  const pillText = (s: string) => (s === "bad" ? "🔴 Urgent" : s === "watch" ? "🟡 Watch" : "🟢 Fine");

  return (
    <div className="mb-6">
      <div className="bg-white border border-gray-200 rounded-xl p-4 flex items-center gap-4 mb-3">
        <div
          className="w-14 h-14 rounded-full flex items-center justify-center font-extrabold text-sm text-white flex-none"
          style={{ background: `conic-gradient(#d97706 0 ${data.score}%, #e5e7eb ${data.score}% 100%)` }}
        >
          <div className="w-10 h-10 rounded-full bg-white text-gray-800 flex items-center justify-center text-xs">{data.score}%</div>
        </div>
        <div className="flex-1 min-w-0">
          <p className="text-sm font-bold text-gray-900">Overall school health</p>
          <p className="text-xs text-gray-400">{data.counts.bad} urgent, {data.counts.watch} to watch, {data.counts.good} fine — across every module</p>
        </div>
        <div className="flex gap-4 flex-none">
          <div className="text-center"><b className="block text-base font-extrabold text-red-600">{data.counts.bad}</b><span className="text-[9px] text-gray-400 uppercase">Urgent</span></div>
          <div className="text-center"><b className="block text-base font-extrabold text-amber-600">{data.counts.watch}</b><span className="text-[9px] text-gray-400 uppercase">Watch</span></div>
          <div className="text-center"><b className="block text-base font-extrabold text-green-600">{data.counts.good}</b><span className="text-[9px] text-gray-400 uppercase">Fine</span></div>
        </div>
      </div>

      {/* 4-column icon-tile grid (2 columns on mobile) — tap a tile to see its detail below */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        {data.modules.map((m: any) => {
          const Icon = OV_ICON[m.icon] || GraduationCap;
          const open = openKey === m.key;
          return (
            <button
              key={m.key}
              type="button"
              onClick={() => setOpenKey(open ? "" : m.key)}
              className={`flex flex-col items-center text-center gap-1.5 bg-white border rounded-xl px-3 py-3.5 transition-colors ${open ? "border-indigo-400 ring-1 ring-indigo-200" : "border-gray-200 hover:border-indigo-300"}`}
            >
              <div className="w-10 h-10 rounded-lg flex items-center justify-center" style={{ background: OV_COLOR[m.key] || "#64748b" }}>
                <Icon size={18} className="text-white" />
              </div>
              <span className="text-xs font-semibold text-gray-800 leading-tight">{m.title}</span>
              <span className={`text-[10px] font-semibold rounded-full px-2 py-0.5 ${pillCls(m.status)}`}>{pillText(m.status)}</span>
            </button>
          );
        })}
      </div>

      {/* Detail panel for whichever tile is selected above */}
      {openKey && data.modules.filter((m: any) => m.key === openKey).map((m: any) => (
        <div key={m.key} className="mt-3 bg-white border border-indigo-200 rounded-xl p-4">
          <div className="flex gap-6 mb-2">
            <div><b className="block text-sm font-bold text-gray-800">{m.a ?? "—"}</b><span className="text-[10px] text-gray-400">{m.aLabel}</span></div>
            <div><b className="block text-sm font-bold text-gray-800">{m.b ?? "—"}</b><span className="text-[10px] text-gray-400">{m.bLabel}</span></div>
          </div>
          <p className="text-xs text-gray-500 mb-2">{m.plain}</p>
          <button type="button" onClick={() => navigate(m.link)} className="text-xs font-semibold text-indigo-700 hover:underline">Open full report →</button>
        </div>
      ))}
    </div>
  );
}

export default function ReportsPage() {
  const navigate = useNavigate();
  const user = JSON.parse(localStorage.getItem("user") || "{}");
  const isSuperAdmin = user?.role === "SUPER_ADMIN";
  const showOverview = OVERVIEW_ROLES.has(String(user?.role || "").toUpperCase());

  const [tenants, setTenants] = useState<any[]>([]);
  const [selectedTenant, setSelectedTenant] = useState<string>("");
  const [loadingTenants, setLoadingTenants] = useState(false);
  const [query, setQuery] = useState("");
  const [recent, setRecent] = useState<{ title: string; path: string; category: string }[]>(() => {
    try { return JSON.parse(localStorage.getItem(RECENT_KEY) || "[]"); } catch { return []; }
  });
  const scrollerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (isSuperAdmin) {
      setLoadingTenants(true);
      axios
        .get("/api/super-admin/tenants")
        .then((res) => {
          const list = res.data?.data || res.data || [];
          setTenants(Array.isArray(list) ? list : []);
        })
        .catch((err) => console.error("Failed to fetch tenants", err))
        .finally(() => setLoadingTenants(false));
    }
  }, [isSuperAdmin]);

  // Flat index for search — same items, but tagged with which category they belong to.
  const flat = useMemo(
    () => reportData.flatMap((c) => c.items.map((it) => ({ ...it, category: c.category, gradient: c.gradient }))),
    []
  );
  const q = query.trim().toLowerCase();
  const searchResults = q ? flat.filter((it) => it.title.toLowerCase().includes(q) || it.desc.toLowerCase().includes(q) || it.category.toLowerCase().includes(q)) : [];

  const handleNavigate = (item: ReportItem & { category?: string }) => {
    if (item.comingSoon) {
      toast("Coming Soon!", { icon: "🚧", style: { borderRadius: "10px", background: "#333", color: "#fff" } });
      return;
    }
    // Super Admin has no tenant of their own -- this is their only way to see a school's
    // reports (emergency access). Pass the chosen tenant as a real query param so the
    // destination page (and the APIs it calls) can actually use it -- a plain localStorage
    // write, as this used to be, is never read by anything downstream.
    let path = item.path;
    if (isSuperAdmin && selectedTenant) {
      path += (path.includes("?") ? "&" : "?") + "tenantId=" + encodeURIComponent(selectedTenant);
    }
    const nextRecent = [{ title: item.title, path: item.path, category: item.category || "" }, ...recent.filter((r) => r.path !== item.path)].slice(0, 6);
    setRecent(nextRecent);
    localStorage.setItem(RECENT_KEY, JSON.stringify(nextRecent));
    navigate(path);
  };

  const jumpTo = (cat: string) => {
    document.getElementById(slug(cat))?.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  const Card = ({ item, gradient }: { item: ReportItem & { category?: string }; gradient: string }) => {
    const Icon = item.icon;
    return (
      <div
        onClick={() => handleNavigate(item)}
        className={`relative bg-white border border-gray-200 rounded-xl px-4 py-3 cursor-pointer hover:shadow-md hover:border-indigo-400 transition-all duration-200 group flex items-start gap-3 ${item.comingSoon ? "opacity-70" : ""}`}
      >
        <div className="w-10 h-10 min-w-[40px] rounded-lg flex items-center justify-center shadow-sm" style={{ background: gradient }}>
          <Icon size={20} className="text-white" />
        </div>
        <div className="min-w-0">
          <p className="text-sm font-semibold text-gray-800 group-hover:text-indigo-600 leading-tight">{item.title}</p>
          <p className="text-[11px] text-gray-400 leading-snug mt-0.5">{item.desc}</p>
        </div>
        {item.comingSoon && <span className="absolute top-1.5 right-2 text-[9px] bg-amber-100 text-amber-700 px-1.5 py-0.5 rounded-full font-semibold">Soon</span>}
      </div>
    );
  };

  const showGrid = !isSuperAdmin || selectedTenant;

  return (
    <div className="p-4 h-[calc(100vh-80px)] overflow-y-auto" ref={scrollerRef}>
      {/* Header */}
      <div className="mb-4">
        <h1 className="text-2xl font-bold text-gray-800">Reports Center</h1>
        <p className="text-gray-500 text-sm mt-1">{isSuperAdmin ? "Select a tenant to view their reports" : "Every report, grouped by topic — search by name, or browse a category below."}</p>
      </div>

      {/* Super Admin: Tenant Selector */}
      {isSuperAdmin && (
        <div className="mb-5 bg-white border border-gray-200 rounded-lg p-4 flex items-center gap-4">
          <div className="flex items-center gap-2">
            <div className="w-9 h-9 rounded-lg flex items-center justify-center" style={{ background: "linear-gradient(135deg, #8b5cf6, #7c3aed)" }}>
              <Building2 size={18} className="text-white" />
            </div>
            <span className="text-sm font-semibold text-gray-700">Select School:</span>
          </div>
          <select
            value={selectedTenant}
            onChange={(e) => setSelectedTenant(e.target.value)}
            className="flex-1 max-w-md border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary-500 focus:border-primary-500"
          >
            <option value="">-- Select Tenant --</option>
            {tenants.map((t: any) => (
              <option key={t.id} value={t.id}>
                {t.name} {t.email ? `(${t.email})` : ""}
              </option>
            ))}
          </select>
          {loadingTenants && <span className="text-xs text-gray-400">Loading...</span>}
        </div>
      )}

      {/* Search */}
      {showGrid && (
        <div className="mb-3 relative">
          <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search reports… e.g. “fee”, “attendance”, “ID card”"
            className="w-full border border-gray-300 rounded-lg pl-9 pr-9 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500"
          />
          {query && (
            <button type="button" onClick={() => setQuery("")} className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600">
              <X size={15} />
            </button>
          )}
        </div>
      )}

      {showOverview && !q && <ReportsOverview navigate={navigate} />}

      {/* Category quick-nav (hidden while searching) */}
      {showGrid && !q && (
        <div className="flex gap-2 overflow-x-auto pb-2 mb-3 -mx-1 px-1 [scrollbar-width:thin]">
          {reportData.map((c) => (
            <button
              key={c.category}
              type="button"
              onClick={() => jumpTo(c.category)}
              className="shrink-0 flex items-center gap-1.5 text-xs font-medium bg-white border border-gray-200 hover:border-indigo-400 rounded-full px-3 py-1.5 text-gray-600 hover:text-indigo-600"
            >
              <span className="w-2 h-2 rounded-full" style={{ background: c.gradient }} />
              {c.category} <span className="text-gray-400">({c.items.length})</span>
            </button>
          ))}
        </div>
      )}

      {/* Recently used (hidden while searching) */}
      {showGrid && !q && recent.length > 0 && (
        <div className="mb-5">
          <p className="flex items-center gap-1.5 text-xs font-bold text-gray-500 uppercase tracking-wide mb-2"><History size={13} /> Recently used</p>
          <div className="flex gap-2 overflow-x-auto pb-1 -mx-1 px-1">
            {recent.map((r) => (
              <button
                key={r.path + r.title}
                type="button"
                onClick={() => navigate(r.path)}
                className="shrink-0 text-xs font-medium bg-indigo-50 hover:bg-indigo-100 text-indigo-700 rounded-lg px-3 py-2 whitespace-nowrap"
              >
                {r.title}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Search results */}
      {showGrid && q && (
        <div>
          <p className="text-xs text-gray-400 mb-2">{searchResults.length} result{searchResults.length === 1 ? "" : "s"} for "{query}"</p>
          {searchResults.length === 0 ? (
            <p className="text-sm text-gray-400 py-8 text-center">No report matches that. Try a different word.</p>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {searchResults.map((item, idx) => (
                <div key={`${item.title}-${idx}`}>
                  <Card item={item} gradient={item.gradient} />
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Category sections */}
      {showGrid && !q && (
        <div className="space-y-7">
          {reportData.map((category) => (
            <div key={category.category} id={slug(category.category)} className="scroll-mt-3">
              <div className="flex items-center gap-2 mb-0.5">
                <div className="w-3 h-3 rounded-full" style={{ background: category.gradient }} />
                <h2 className="text-sm font-bold text-gray-700 uppercase tracking-wide">{category.category}</h2>
                <span className="text-xs text-gray-400 ml-1">({category.items.length})</span>
              </div>
              <p className="text-xs text-gray-400 mb-3 ml-5">{category.desc}</p>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3">
                {category.items.map((item, idx) => (
                  <Card key={`${item.title}-${idx}`} item={item} gradient={category.gradient} />
                ))}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Super Admin: No tenant selected placeholder */}
      {isSuperAdmin && !selectedTenant && !loadingTenants && (
        <div className="flex flex-col items-center justify-center py-16 text-gray-400">
          <Building2 size={48} className="mb-3 opacity-50" />
          <p className="text-sm">Select a school/tenant to view reports</p>
        </div>
      )}
    </div>
  );
}
