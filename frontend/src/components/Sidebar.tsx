import { useState, useEffect, useCallback, useRef } from "react";
import { setMenuIndex, type MenuEntry } from "../utils/menuIndex";
import axios from "axios";
import { NavLink, useLocation } from "react-router-dom";
import { getFullUrl } from "../utils/url";
import { performLogout } from "../utils/logout";
import { useModules } from "../context/ModuleContext";
import { usePortal } from "../context/PortalContext";
import { useInstitutionTerminology } from "../hooks/useInstitutionTerminology";
import type { InstitutionTerminology } from "../hooks/useInstitutionTerminology";


import { useThemeContext } from "../context/ThemeContext";
import {
  LayoutDashboard,
  Users,
  UserPlus,
  UserCog,
  School,
  BookOpen,
  ClipboardCheck,
  FileText,
  IndianRupee,
  Bus,
  Library,
  BarChart3,
  Settings,
  Building2,
  CreditCard,
  Calendar,
  Layers,
  IdCard,
  FileClockIcon,
  ChevronRight,
  ChevronDown,
  Bell,
  BookOpenCheck,
  PieChart,
  UserCheck,
  GraduationCap,
  CalendarClock,
  Grid3X3,
  Star,
  FolderOpen,
  MessageSquare,
  Clock,
  Wallet,
  ClipboardEdit,
  PenTool,
  Database,
  Palette,
  Brush,
  X,
  Award,
  Package,
  BedDouble,
  Send,
  MapPin,
  LogOut,
  DoorOpen,
  CalendarDays,
  HelpCircle,
  FileArchive,
  ShieldCheck,
  ShieldAlert,
  Activity,
  Monitor,
  Puzzle,
  Blocks,
  Megaphone,
  LifeBuoy,
  Cpu,
  Lock,
  ScrollText,
  Briefcase,
  Target,
  Layers3,
  MonitorPlay,
  FileCheck2,
  Wallet2,
  PackageCheck,
  CalendarRange,
  BookMarked,
  Globe2,
  FileSpreadsheet,
  UserX,
  Landmark,
  FlaskConical,
} from "lucide-react";

//////////////////////////////////////////////////
// 🎯 MENU TYPES (Fixed Type Definitions)
//////////////////////////////////////////////////
type ChildMenuItem = {
  name: string;
  icon: React.ReactNode;
  path: string;
};

type MenuItem = {
  name: string;
  icon: React.ReactNode;
  path?: string;
  badge?: number;
  children?: ChildMenuItem[];
  moduleSlug?: string;
};

type SectionGroup = {
  section: string;
  items: MenuItem[];
};

//////////////////////////////////////////////////
// 🎯 TENANT MENU
//////////////////////////////////////////////////
const tenantMenu: SectionGroup[] = [
  {
    section: "",
    items: [
      { name: "Dashboard", icon: <LayoutDashboard size={20} />, path: "/dashboard" },
    ],
  },
  // Multi-Tenant Multi-SaaS Phase 1 — Coaching Suite (Implementation
  // Blueprint v1.0, §5.1/§6). moduleGate hides this entire section for
  // every tenant that doesn't have "lead-crm" enabled (default-ON for
  // Coaching only — see institution-type.config.ts).
  {
    section: "LEADS",
    items: [
      { name: "Lead CRM", icon: <Target size={20} />, moduleSlug: "lead-crm", path: "/leads" },
      { name: "Batch Ops", icon: <Layers3 size={20} />, moduleSlug: "batches", path: "/batch-ops" },
      { name: "LMS (Live/VOD)", icon: <MonitorPlay size={20} />, moduleSlug: "lms", path: "/lms" },
      { name: "CBT / OMR Tests", icon: <FileCheck2 size={20} />, moduleSlug: "cbt-omr", path: "/cbt-omr" },
      { name: "Faculty Payouts", icon: <Wallet2 size={20} />, moduleSlug: "faculty-payouts", path: "/faculty-payouts" },
      { name: "Study Materials", icon: <PackageCheck size={20} />, moduleSlug: "study-materials", path: "/study-materials" },
      { name: "EMI / PDC Plans", icon: <CalendarRange size={20} />, moduleSlug: "fee-emi", path: "/fee-emi" },
    ],
  },
  {
    section: "MASTER DATA",
    items: [
      { name: "Masters", icon: <Database size={20} />, path: "/masters" },
      // One page for the whole academic structure (Year, Classes, Sections, Subjects, Rooms,
      // Signatures, Time Table + academic masters). Old pages still open from there.
      { name: "Academic Setup", icon: <School size={20} />, path: "/academic-setup" },
    ],
  },
  {
    section: "ACADEMICS",
    items: [
      {
        name: "Students",
        icon: <Users size={20} />,
        moduleSlug: "students",
        children: [
          { name: "Dashboard", icon: <LayoutDashboard size={16} />, path: "/student-dashboard" },
          { name: "All Students", icon: <Users size={16} />, path: "/students" },
          { name: "Admission Enquiry", icon: <UserPlus size={16} />, path: "/enquiry" },
          { name: "New Admission", icon: <UserCheck size={16} />, path: "/students/new-admission" },
          { name: "Quick Admission", icon: <UserCheck size={16} />, path: "/students/quick-admission" },
          { name: "Admission Approval", icon: <FileText size={16} />, path: "/students/admission-approval" },
          { name: "Old Student Entry", icon: <FileText size={16} />, path: "/students/old-entry" },
          { name: "Bulk Import (Excel)", icon: <FileText size={16} />, path: "/students/bulk-admission" },
          { name: "Promotion", icon: <GraduationCap size={16} />, path: "/students/promotion" },
          { name: "Transfer", icon: <FileText size={16} />, path: "/students/transfer" },
          { name: "Certificates", icon: <FileText size={16} />, path: "/students/certificates" },
          { name: "Communication", icon: <FileText size={16} />, path: "/students/bulk-communication" },
          { name: "Duplicates", icon: <Users size={16} />, path: "/students/duplicates" },
          { name: "Age Settings", icon: <Calendar size={16} />, path: "/students/age-settings" },
          { name: "Print List", icon: <FileText size={16} />, path: "/students/print" },
          { name: "Reports", icon: <BarChart3 size={16} />, path: "/students/reports" },
          { name: "ID Card", icon: <IdCard size={16} />, path: "/students/id-card" },
          { name: "Saved Filters", icon: <FileText size={16} />, path: "/students/saved-filters" },
          { name: "Recycle Bin", icon: <FolderOpen size={16} />, path: "/students/recycle-bin" },
        ],
      },
      {
        name: "Teachers",
        icon: <UserCog size={20} />,
        moduleSlug: "teachers",
        children: [
          { name: "Dashboard", icon: <LayoutDashboard size={16} />, path: "/teacher-dashboard" },
          { name: "All Teachers", icon: <UserCog size={16} />, path: "/teachers" },
          { name: "Assign Subject", icon: <BookOpen size={16} />, path: "/assign-subject" },
          { name: "Timetable", icon: <CalendarClock size={16} />, path: "/teacher-timetable" },
          { name: "Attendance", icon: <ClipboardCheck size={16} />, path: "/teacher-attendance" },
          { name: "Leave", icon: <Clock size={16} />, path: "/teacher-leave" },
          { name: "Salary", icon: <Wallet size={16} />, path: "/teacher-salary" },
          { name: "Performance", icon: <Star size={16} />, path: "/teacher-performance" },
          { name: "Documents", icon: <FolderOpen size={16} />, path: "/teacher-documents" },
          { name: "Reports", icon: <BarChart3 size={16} />, path: "/teacher-reports" },
          { name: "ID Card", icon: <IdCard size={16} />, path: "/teacher-id-card" },
        ],
      },
      {
        name: "Attendance",
        icon: <ClipboardCheck size={20} />,
        moduleSlug: "attendance",
        children: [
          { name: "Dashboard", path: "/attendance-dashboard", icon: <ClipboardEdit size={16} /> },
          { name: "Mark Attendance", path: "/attendance", icon: <ClipboardCheck size={16} /> },
          { name: "Reports", path: "/attendance-report", icon: <BarChart3 size={16} /> },
        ],
      },
      {
        name: "Exams",
        icon: <FileText size={20} />,
        moduleSlug: "exams",
        children: [
          { name: "Dashboard", icon: <LayoutDashboard size={16} />, path: "/exam-dashboard" },
          { name: "All Exams", icon: <FileText size={16} />, path: "/exams" },
          { name: "Grade Settings", icon: <ClipboardCheck size={16} />, path: "/grade-settings" },
          { name: "Reports", icon: <BarChart3 size={16} />, path: "/exam-reports" },
          { name: "Seating Plan", icon: <Grid3X3 size={16} />, path: "/exam-seating-plan" },
          { name: "Admit Card", icon: <CreditCard size={16} />, path: "/exam-admit-card" },
        ],
      },
      { name: "Time Table", icon: <FileClockIcon size={20} />, path: "/timeTable", moduleSlug: "timetable" },
    ],
  },
  {
    section: "FINANCE",
    items: [
      {
        name: "Fees",
        icon: <IndianRupee size={20} />,
        moduleSlug: "fees",
        children: [
          { name: "Dashboard", icon: <PieChart size={16} />, path: "/fees/dashboard" },
          { name: "Collection", icon: <IndianRupee size={16} />, path: "/fees/collection" },
          { name: "Fee Heads", icon: <BookOpen size={16} />, path: "/fees/heads" },
          { name: "Fee Structure", icon: <Layers size={16} />, path: "/fees/structures" },
          { name: "Assign Structure", icon: <UserCheck size={16} />, path: "/fees/assign" },
          { name: "Discounts", icon: <CreditCard size={16} />, path: "/fees/discounts" },
          { name: "Fine Rules", icon: <FileText size={16} />, path: "/fees/fine-rules" },
          { name: "Reports", icon: <BarChart3 size={16} />, path: "/fees/reports" },
          { name: "Receipts", icon: <FileText size={16} />, path: "/fees/receipts" },
          { name: "Student Ledger", icon: <BookOpenCheck size={16} />, path: "/fees/ledger" },
          { name: "Reminders", icon: <Bell size={16} />, path: "/fees/reminders" },
          { name: "Settings", icon: <Settings size={16} />, path: "/fees/settings" },
        ],
      },
      { name: "Payment Gateway", icon: <CreditCard size={20} />, path: "/payment-gateway", moduleSlug: "fees" },
      {
        name: "Finance",
        icon: <Wallet size={20} />,
        moduleSlug: "finance",
        children: [
          { name: "Overview", icon: <LayoutDashboard size={16} />, path: "/finance" },
          { name: "All Transactions", icon: <BookOpenCheck size={16} />, path: "/finance/ledger" },
          { name: "ERP Money Hub", icon: <Layers size={16} />, path: "/finance/modules" },
          { name: "Income Ledger", icon: <IndianRupee size={16} />, path: "/finance/income" },
          { name: "Expense Ledger", icon: <CreditCard size={16} />, path: "/finance/expense" },
          { name: "Finance Heads", icon: <BookOpen size={16} />, path: "/finance/heads" },
          { name: "Reports (Printable)", icon: <BarChart3 size={16} />, path: "/finance/reports" },
          { name: "Settings", icon: <Settings size={16} />, path: "/finance/settings" },
        ],
      },
    ],
  },
  {
    section: "OPERATIONS",
    items: [
      { name: "Transport", icon: <Bus size={20} />, path: "/transport", moduleSlug: "transport" },
      { name: "Library", icon: <Library size={20} />, path: "/library", moduleSlug: "library" },
      {
        name: "Hostel",
        icon: <BedDouble size={20} />,
        moduleSlug: "hostel",
        children: [
          { name: "Room Allocation", icon: <BedDouble size={16} />, path: "/hostel/rooms" },
          { name: "Hostel Fees", icon: <IndianRupee size={16} />, path: "/hostel/fees" },
          { name: "Mess Management", icon: <Package size={16} />, path: "/hostel/mess" },
        ],
      },
      {
        name: "Inventory",
        icon: <Package size={20} />,
        moduleSlug: "inventory",
        children: [
          { name: "Overview", icon: <LayoutDashboard size={16} />, path: "/inventory" },
          { name: "Asset List", icon: <Package size={16} />, path: "/inventory/assets" },
          { name: "Issue Assets", icon: <Send size={16} />, path: "/inventory/issue" },
          { name: "Stock Management", icon: <Database size={16} />, path: "/inventory/stock" },
          { name: "Stock Movements", icon: <FileClockIcon size={16} />, path: "/inventory/transactions" },
          { name: "Suppliers", icon: <Building2 size={16} />, path: "/inventory/suppliers" },
        ],
      },
      {
        name: "Gate Pass",
        icon: <DoorOpen size={20} />,
        moduleSlug: "gate-pass",
        children: [
          { name: "Visitor Log", icon: <Users size={16} />, path: "/gate-pass" },
          { name: "Pending Approvals", icon: <Clock size={16} />, path: "/gate-pass/pending" },
        ],
      },
    ],
  },
  {
    section: "HR & STAFF",
    items: [
      {
        name: "HR",
        icon: <UserCog size={20} />,
        moduleSlug: "hr",
        children: [
          { name: "Staff List", icon: <Users size={16} />, path: "/hr/staff" },
          { name: "Payroll", icon: <Wallet size={16} />, path: "/hr/payroll" },
          { name: "Leave Management", icon: <Clock size={16} />, path: "/hr/leave" },
          { name: "Staff Attendance", icon: <ClipboardCheck size={16} />, path: "/hr/attendance" },
        ],
      },
    ],
  },
  // Multi-Tenant Multi-SaaS Phase T4 (28 Dec 2026) — College/University
  // advanced features. Every item has a moduleSlug, so the existing
  // module-gating filter below hides this ENTIRE section for School and
  // Coaching tenants (whose template never includes these slugs) without
  // any extra code here.
  {
    section: "HIGHER EDUCATION",
    items: [
      { name: "Alumni", icon: <Users size={20} />, moduleSlug: "alumni", path: "/alumni" },
      { name: "Research & Publications", icon: <BookOpen size={20} />, moduleSlug: "research-publications", path: "/research-publications" },
      { name: "Placements", icon: <Briefcase size={20} />, moduleSlug: "placement", path: "/placements" },
      { name: "Course Registration", icon: <ClipboardEdit size={20} />, moduleSlug: "course-registration", path: "/course-registrations" },
      { name: "Scholarships", icon: <Award size={20} />, moduleSlug: "scholarship", path: "/scholarships" },
    ],
  },
  {
    section: "COMMUNICATION",
    items: [
      {
        name: "Communication",
        icon: <MessageSquare size={20} />,
        moduleSlug: "communication",
        children: [
          { name: "Notice Board", icon: <FileText size={16} />, path: "/communication/notices" },
          { name: "Send SMS", icon: <Send size={16} />, path: "/communication/sms" },
          { name: "WhatsApp", icon: <MessageSquare size={16} />, path: "/communication/whatsapp" },
          { name: "Circular", icon: <FileText size={16} />, path: "/communication/circular" },
        ],
      },
      { name: "Notifications", icon: <Bell size={20} />, path: "/notifications" },
      {
        name: "Events",
        icon: <CalendarDays size={20} />,
        moduleSlug: "events",
        children: [
          { name: "All Events", icon: <CalendarDays size={16} />, path: "/events" },
          { name: "Calendar", icon: <Calendar size={16} />, path: "/academic-calendar" },
        ],
      },
    ],
  },
  {
    section: "CERTIFICATES & DOCS",
    items: [
      // The old standalone Transfer/Character/Migration certificate pages
      // were removed in favor of Students > Certificates, which has all
      // the same certificate types plus logo/signature/design support.
      { name: "File Manager", icon: <FileArchive size={20} />, path: "/file-manager", moduleSlug: "file-manager" },
      { name: "ID Cards", icon: <IdCard size={20} />, path: "/qr-barcode", moduleSlug: "id-cards" },
    ],
  },
  {
    section: "TOOLS & ENGINES",
    items: [
      { name: "Workflow", icon: <Activity size={20} />, path: "/workflow", moduleSlug: "workflow" },
      { name: "Approvals", icon: <UserCheck size={20} />, path: "/approvals", moduleSlug: "workflow" },
      { name: "Form Builder", icon: <ClipboardEdit size={20} />, path: "/form-builder", moduleSlug: "form-builder" },
      { name: "Report Builder", icon: <BarChart3 size={20} />, path: "/report-builder", moduleSlug: "report-builder" },
      { name: "Import / Export", icon: <FolderOpen size={20} />, path: "/import-export", moduleSlug: "import-export" },
      { name: "Scheduler", icon: <CalendarClock size={20} />, path: "/scheduler", moduleSlug: "scheduler" },
    ],
  },
  {
    section: "ANALYTICS",
    items: [
      { name: "Reports", icon: <BarChart3 size={20} />, path: "/reports", moduleSlug: "report-builder" },
      { name: "Audit Log", icon: <Activity size={20} />, path: "/audit", moduleSlug: "workflow" },
    ],
  },
  {
    section: "DESIGN",
    items: [
      { name: "Template Designer", icon: <Brush size={20} />, path: "/yn-udp", moduleSlug: "template-designer" },
      { name: "Dashboard Builder", icon: <LayoutDashboard size={20} />, path: "/dashboard-builder", moduleSlug: "dashboard-builder" },
    ],
  },
  {
    section: "SYSTEM",
    items: [
      {
        name: "Settings",
        icon: <Settings size={20} />,
        children: [
          { name: "General", path: "/settings", icon: <Settings size={16} /> },
          { name: "Subscription", path: "/settings/subscription", icon: <CreditCard size={16} /> },
          { name: "User Management", path: "/settings/users", icon: <UserPlus size={16} /> },
          { name: "Roles & Permissions", path: "/settings/roles", icon: <ShieldCheck size={16} /> },
          { name: "Theme", path: "/settings/theme", icon: <Palette size={16} /> },
          { name: "Desktop Style", path: "/settings/desktop-style", icon: <Monitor size={16} /> },
          { name: "Languages", path: "/languages", icon: <MapPin size={16} /> },
          { name: "Data Backup", path: "/backup", icon: <Database size={16} /> },
          { name: "Audit Log", path: "/audit", icon: <Activity size={16} /> },
        ],
      },
      { name: "Help Desk", icon: <HelpCircle size={20} />, path: "/helpdesk", moduleSlug: "helpdesk" },
    ],
  },
];

// ─── Institution-type relabeling (Multi-Tenant Multi-SaaS Phase T2.2) ───
// Purely cosmetic post-processing of the already-built menu: renames a
// handful of School-worded items to the current tenant's vocabulary and
// hides "Promotion" for types that don't promote (Coaching). Falls back to
// the exact School wording whenever `term` is the School default, so
// School's sidebar is byte-identical to before this change.
function relabelMenuForInstitutionType(groups: SectionGroup[], term: InstitutionTerminology): SectionGroup[] {
  const RENAME: Record<string, string> = {
    "Admission Enquiry": `${term.admission} Enquiry`,
    "New Admission": `New ${term.admission}`,
    "Quick Admission": `Quick ${term.admission}`,
    "Admission Approval": `${term.admission} Approval`,
  };
  // "Academic Setup" intentionally NOT renamed to "{academicYear} Setup" —
  // for School that would turn into "Academic Year Setup" which is not the
  // original "Academic Setup" label, breaking the byte-identical-for-School
  // guarantee. Leave that one page title alone everywhere for now.
  return groups.map((group) => ({
    ...group,
    items: [
      ...group.items.map((item) => {
        const renamed = RENAME[item.name] || item.name;
        if (!item.children) return { ...item, name: renamed };
        return {
          ...item,
          name: renamed,
          children: item.children
            .filter((c) => term.hasPromotion || c.name !== "Promotion")
            .map((c) => ({ ...c, name: RENAME[c.name] || c.name })),
        };
      }),
      // Department/Faculty grouping — only College/University tenants see this
      // (term.hasDepartmentLevel). School/Coaching menu stays untouched.
      ...(group.section === "MASTER DATA" && term.hasDepartmentLevel
        ? [{ name: "Departments", icon: <Layers size={20} />, path: "/departments" }]
        : []),
      // Phase 2 — College Suite Merit Admissions, College/University only.
      ...(group.section === "MASTER DATA" && term.hasPlacement
        ? [{ name: "Merit Admissions", icon: <GraduationCap size={20} />, moduleSlug: "merit-admissions", path: "/merit-admissions" }]
        : []),
      // Phase 2 — College Suite CBCS Curriculum, College/University only.
      ...(group.section === "MASTER DATA" && term.hasCredits
        ? [{ name: "CBCS Curriculum", icon: <BookMarked size={20} />, moduleSlug: "cbcs-curriculum", path: "/cbcs-curriculum" }]
        : []),
      // Phase 2 — College Suite Semester Exams, College/University only.
      ...(group.section === "MASTER DATA" && term.hasCredits
        ? [{ name: "Semester Exams", icon: <FileSpreadsheet size={20} />, moduleSlug: "semester-exams", path: "/semester-exams" }]
        : []),
      // Phase 2 — College Suite Accreditation, College/University only.
      ...(group.section === "MASTER DATA" && term.hasCredits
        ? [{ name: "Accreditation", icon: <ShieldCheck size={20} />, moduleSlug: "accreditation", path: "/accreditation" }]
        : []),
      // Phase 2 — College Suite Attendance Eligibility Gate. College/
      // University ONLY — confirmed by user: School must never see this.
      ...(group.section === "MASTER DATA" && term.hasBacklogs
        ? [{ name: "Attendance Eligibility", icon: <UserX size={20} />, moduleSlug: "attendance-eligibility", path: "/attendance-eligibility" }]
        : []),
      // Phase 3 — University Suite Governance. University only
      // (hasFacultyLevel is true ONLY for university).
      ...(group.section === "MASTER DATA" && term.hasFacultyLevel
        ? [{ name: "Governance", icon: <Landmark size={20} />, moduleSlug: "governance", path: "/governance" }]
        : []),
      // Phase 3 — University Suite CoE Confidential Suite. University only.
      ...(group.section === "MASTER DATA" && term.hasFacultyLevel
        ? [{ name: "CoE Suite", icon: <Lock size={20} />, moduleSlug: "coe-suite", path: "/coe-suite" }]
        : []),
      // Phase 3 — University Suite Research & PhD. University only.
      ...(group.section === "MASTER DATA" && term.hasResearch
        ? [{ name: "Research & PhD", icon: <FlaskConical size={20} />, moduleSlug: "research-phd", path: "/research-phd" }]
        : []),
      // Phase 3 — University Suite Affiliation. University only.
      ...(group.section === "MASTER DATA" && term.hasAffiliation
        ? [{ name: "Affiliated Colleges", icon: <Building2 size={20} />, moduleSlug: "affiliation", path: "/affiliation" }]
        : []),
      // Phase 3 — University Suite Fund Accounting. University only.
      ...(group.section === "MASTER DATA" && term.hasFundAccounting
        ? [{ name: "Fund Accounting", icon: <Wallet size={20} />, moduleSlug: "fund-accounting", path: "/fund-accounting" }]
        : []),
      // Phase 3 — University Suite Digital Repository. University only.
      ...(group.section === "MASTER DATA" && term.hasDigitalRepository
        ? [{ name: "Digital Repository", icon: <BookMarked size={20} />, moduleSlug: "digital-repository", path: "/digital-repository" }]
        : []),
      // Phase 3 — University Suite International Office. University only.
      ...(group.section === "MASTER DATA" && term.hasInternationalOffice
        ? [{ name: "International Office", icon: <Globe2 size={20} />, moduleSlug: "international-office", path: "/international-office" }]
        : []),
    ],
  }));
}

const superAdminMenu: SectionGroup[] = [
  {
    section: "PLATFORM",
    items: [
      { name: "Dashboard", icon: <LayoutDashboard size={20} />, path: "/super-admin" },
      { name: "Tenant Management", icon: <Building2 size={20} />, path: "/super-admin/tenants" },
      { name: "Subscription & Billing", icon: <CreditCard size={20} />, path: "/super-admin/subscriptions" },
    ],
  },
  {
    section: "ADMINISTRATION",
    items: [
      { name: "User Management", icon: <Users size={20} />, path: "/super-admin/users" },
      { name: "Roles & Access", icon: <ShieldCheck size={20} />, path: "/super-admin/iam" },
      { name: "Module Management", icon: <Blocks size={20} />, path: "/super-admin/modules" },
      { name: "Plugin Management", icon: <Puzzle size={20} />, path: "/super-admin/plugins" },
    ],
  },
  {
    section: "OPERATIONS",
    items: [
      { name: "Monitoring", icon: <Monitor size={20} />, path: "/super-admin/monitoring" },
      { name: "Tenant Monitor (YNCMS)", icon: <ShieldAlert size={20} />, path: "/super-admin/tenant-monitor" },
      { name: "Database", icon: <Database size={20} />, path: "/super-admin/database" },
      { name: "Security Center", icon: <Lock size={20} />, path: "/super-admin/security" },
    ],
  },
  {
    section: "REPORTS & LOGS",
    items: [
      { name: "Audit Center", icon: <ScrollText size={20} />, path: "/super-admin/audit" },
      { name: "Report Center", icon: <BarChart3 size={20} />, path: "/super-admin/reports" },
      { name: "Notification Center", icon: <Bell size={20} />, path: "/super-admin/notifications" },
    ],
  },
  {
    section: "SUPPORT",
    items: [
      { name: "Support Center", icon: <LifeBuoy size={20} />, path: "/super-admin/support" },
      { name: "Announcements", icon: <Megaphone size={20} />, path: "/super-admin/announcements" },
    ],
  },
  {
    section: "SETTINGS",
    items: [
      { name: "System Settings", icon: <Settings size={20} />, path: "/super-admin/settings" },
      { name: "Branding Theme", icon: <Palette size={20} />, path: "/super-admin/theme" },
      { name: "Sidebar Theme", icon: <Palette size={20} />, path: "/settings/theme" },
    ],
  },
];

type SidebarProps = {
  tenant?: any;
  sidebarOpen?: boolean;
  onClose?: () => void;
};

export default function Sidebar({ tenant, sidebarOpen = false, onClose }: SidebarProps) {
  const user = JSON.parse(localStorage.getItem("user") || "{}");
  const localTenant = JSON.parse(localStorage.getItem("tenant") || "{}");
  const [devProfile, setDevProfile] = useState<any>(null);
  // Auto-hide desktop sidebar: stays minimized (icon-only) until the mouse
  // hovers over it, then expands; after the mouse leaves it collapses again
  // after a short delay so it doesn't feel jumpy.
  const [expanded, setExpanded] = useState(false);
  const hideTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const { isModuleAllowed } = useModules();
  const { portal } = usePortal();

  const isSuperAdmin = user?.role === "SUPER_ADMIN";
  const isAdminOrSuper = isSuperAdmin || user?.role === "ADMIN";
  const safeTenant = tenant || localTenant || {};

  const sidebarTitle = isSuperAdmin ? "Super Admin" : safeTenant?.name || "School Name";
  const sidebarLogo = isSuperAdmin ? "/super-admin-logo.png" : getFullUrl(safeTenant?.logoUrl);
  // Institution-type subtitle under the tenant name — was hardcoded
  // "Institution ERP" for every tenant type; now reflects the tenant's
  // actual type (Coaching/School/College/University).
  const INSTITUTION_TYPE_LABELS: Record<string, string> = {
    school: "School ERP",
    coaching: "Coaching ERP",
    college: "College ERP",
    university: "University ERP",
  };
  const sidebarSubtitle =
    INSTITUTION_TYPE_LABELS[String(safeTenant?.type || "").toLowerCase()] || "Institution ERP";

  // 🔒 Build menu based on role + portal config
  // For non-admin roles with portal sidebar → use portal sidebar directly
  // For admin/super-admin → use hardcoded menu + module filtering
  const hasPortalSidebar = portal && !isAdminOrSuper && portal.sidebarSections.length > 0;

  // Convert portal sidebar to SectionGroup format
  const portalMenu: SectionGroup[] = hasPortalSidebar
    ? portal!.sidebarSections.map((section) => ({
        section: section.section,
        items: section.items.map((item) => ({
          name: item.name,
          icon: <Package size={20} />, // Default icon — portal items use string icons
          path: item.path,
          children: item.children?.map((child) => ({
            name: child.name,
            icon: <Package size={16} />,
            path: child.path,
          })),
        })),
      }))
    : [];

  // Non-admin roles never get the full admin menu: until their portal loads (or if it has no menu) show nothing.
  const LEADERSHIP = ["SUPER_ADMIN", "ADMIN", "TENANT_ADMIN", "PRINCIPAL", "FOUNDER"];
  const restrictedRole = !!user?.role && !LEADERSHIP.includes(user.role);
  const rawMenu = hasPortalSidebar ? portalMenu : (isSuperAdmin ? superAdminMenu : restrictedRole ? [] : tenantMenu);

  const terminology = useInstitutionTerminology();

  // 🔒 Filter menu based on tenant's permitted modules (only for admin/super)
  const filteredMenu = isSuperAdmin || hasPortalSidebar
    ? rawMenu
    : rawMenu
        .map((group) => ({
          ...group,
          items: group.items.filter((item) => {
            // No moduleSlug = core item (Dashboard, Settings, etc.) — always show
            if (!item.moduleSlug) return true;
            return isModuleAllowed(item.moduleSlug);
          }),
        }))
        .filter((group) => group.items.length > 0); // Remove empty sections

  const menu = (isSuperAdmin || hasPortalSidebar) ? filteredMenu : relabelMenuForInstitutionType(filteredMenu, terminology);

  // Publish the visible menu for the global search bar (modules search)
  useEffect(() => {
    const list: MenuEntry[] = [];
    for (const g of menu) for (const it of g.items) {
      if (it.path) list.push({ name: it.name, path: it.path, parent: g.section || undefined });
      for (const c of it.children || []) list.push({ name: c.name, path: c.path, parent: it.name });
    }
    setMenuIndex(list);
  });

  useEffect(() => {
    if (isSuperAdmin) return;
    const cached = localStorage.getItem("devProfile");
    if (cached) {
      try { setDevProfile(JSON.parse(cached)); } catch {}
    }
    axios.get(getFullUrl("/api/developer-profile")).then((res) => {
      const data = res.data?.data;
      if (data) {
        setDevProfile(data);
        localStorage.setItem("devProfile", JSON.stringify(data));
      }
    }).catch(() => {});
  }, [isSuperAdmin]);

  const handleMobileNavClick = useCallback(() => {
    if (onClose) onClose();
  }, [onClose]);

  // Expand immediately on hover; collapse again ~500ms after the mouse
  // leaves, so a quick pass-through doesn't flicker it open and shut.
  const handleSidebarMouseEnter = useCallback(() => {
    if (hideTimerRef.current) { clearTimeout(hideTimerRef.current); hideTimerRef.current = null; }
    setExpanded(true);
  }, []);
  const handleSidebarMouseLeave = useCallback(() => {
    if (hideTimerRef.current) clearTimeout(hideTimerRef.current);
    hideTimerRef.current = setTimeout(() => setExpanded(false), 500);
  }, []);
  useEffect(() => () => { if (hideTimerRef.current) clearTimeout(hideTimerRef.current); }, []);

  const handleLogout = () => {
    // Notify backend (records logout time + closes session), then clear + redirect.
    performLogout();
  };

  // Shared Nav Menu Rendering block to avoid duplicate code blocks
  const renderMenuItems = (isMobileLayout: boolean) => {
    const collapsed = !isMobileLayout && !expanded;
    return menu.map((group, gi) => (
      <div key={gi} className="mb-2 space-y-1">
        {group.section && !collapsed && (
          <p className="text-[10px] text-slate-500 mt-4 mb-1.5 px-3 uppercase tracking-[1.2px] font-bold select-none">
            {group.section}
          </p>
        )}
        {group.items.map((item, i) =>
          item.children ? (
            <ParentNavItem 
              key={i} 
              item={item} 
              collapsed={collapsed} 
              isMobile={isMobileLayout} 
              toggleSubMenu={isMobileLayout ? handleMobileNavClick : undefined} 
            />
          ) : (
            <NavItem 
              key={i} 
              to={item.path!} 
              icon={item.icon} 
              label={item.name} 
              badge={item.badge} 
              collapsed={collapsed} 
              onClick={isMobileLayout ? handleMobileNavClick : undefined}
            />
          )
        )}
      </div>
    ));
  };

  return (
    <>
      {/* ════════════════════════════════════════════════════════════════ */}
      {/* DESKTOP SIDEBAR */}
      {/* ════════════════════════════════════════════════════════════════ */}
      <aside
        className="sidebar-desktop hidden md:flex fixed left-0 top-0 h-screen z-40 flex-col print:hidden overflow-hidden"
        onMouseEnter={handleSidebarMouseEnter}
        onMouseLeave={handleSidebarMouseLeave}
        style={{
          background: "var(--sidebar-gradient, linear-gradient(180deg, #1e2a4a 0%, #152038 50%, #0f1729 100%))",
          width: expanded ? 260 : 72,
          transition: "width 0.2s ease-in-out",
        }}
      >
        <div className="relative flex-shrink-0 border-b border-white/10">
          {getFullUrl(safeTenant?.backgroundUrl) && (
            <div
              className="absolute inset-0 opacity-20"
              style={{
                backgroundImage: `url(${getFullUrl(safeTenant?.backgroundUrl)})`,
                backgroundSize: "cover",
                backgroundPosition: "center",
              }}
            />
          )}
          <div className="relative z-10 flex items-center gap-3 p-4">
            {sidebarLogo ? (
              <img
                src={sidebarLogo}
                alt="Logo"
                style={{ borderColor: "var(--sidebar-accent-border, rgba(251, 191, 36, 0.4))" }} className="w-11 h-11 object-contain rounded-lg flex-shrink-0 border-2 shadow-lg"
                crossOrigin="anonymous"
                onError={(e: any) => { e.target.style.display = "none"; }}
              />
            ) : (
              <div style={{ background: "var(--sidebar-active-bg, linear-gradient(to bottom right, #f59e0b, #b45309))", borderColor: "var(--sidebar-accent-border, rgba(251, 191, 36, 0.5))" }} className="w-11 h-11 rounded-xl flex items-center justify-center text-white font-bold text-lg border-2 shadow-lg flex-shrink-0">
                {isSuperAdmin ? "S" : safeTenant?.name?.charAt(0) || "T"}
              </div>
            )}
            {expanded && <div className="min-w-0 flex-1">
              <h1 className="text-sm font-bold text-white leading-tight truncate">
                {sidebarTitle}
              </h1>
              <p style={{ color: "var(--sidebar-accent-text, #fbbf24)" }} className="text-[10px] font-medium mt-0.5 truncate opacity-80">
                {isSuperAdmin ? "System Control" : sidebarSubtitle}
              </p>
            </div>}
          </div>
        </div>

        <div className="flex-1 overflow-y-auto px-2 py-3 sidebar-scroll">
          <style>{`
            .sidebar-scroll::-webkit-scrollbar { width: 4px; }
            .sidebar-scroll::-webkit-scrollbar-track { background: transparent; }
            .sidebar-scroll::-webkit-scrollbar-thumb { background: rgba(255,255,255,0.1); border-radius: 4px; }
            .sidebar-scroll::-webkit-scrollbar-thumb:hover { background: rgba(255,255,255,0.2); }
          `}</style>
          {renderMenuItems(false)}
        </div>

        {/* Desktop Logout Button */}
        <div className="p-3 border-t border-white/10 mt-auto">
          <button
            onClick={handleLogout}
            className="w-full flex items-center gap-3 px-3 py-2.5 text-sm font-medium text-slate-400 hover:text-white hover:bg-white/5 rounded-xl transition-all whitespace-nowrap"
          >
            <LogOut size={20} />
            {expanded && <span>Logout</span>}
          </button>
        </div>
      </aside>

      {/* ════════════════════════════════════════════════════════════════ */}
      {/* MOBILE SIDEBAR */}
      {/* ════════════════════════════════════════════════════════════════ */}
      {/* Mobile Sidebar Panel — fixed, independent of backdrop */}
      {sidebarOpen && (
        <aside
          className="sidebar-mobile md:hidden fixed left-0 top-0 h-full w-[75vw] max-w-[280px] z-[999] flex flex-col text-white border-r border-white/10 shadow-2xl print:hidden"
          style={{
            background: "var(--sidebar-gradient, linear-gradient(180deg, #1e2a4a 0%, #152038 50%, #0f1729 100%))",
          }}
        >
          {/* Header */}
          <div className="flex items-center justify-between p-4 border-b border-white/10 flex-shrink-0">
            <div className="flex items-center gap-3 min-w-0">
              {sidebarLogo ? (
                <img
                  src={sidebarLogo}
                  alt="Logo"
                  style={{ borderColor: "var(--sidebar-accent-border, rgba(251, 191, 36, 0.4))" }} className="w-9 h-9 object-contain rounded-lg flex-shrink-0 border-2"
                  crossOrigin="anonymous"
                  onError={(e: any) => { e.target.style.display = "none"; }}
                />
              ) : (
                <div style={{ background: "var(--sidebar-active-bg, linear-gradient(to bottom right, #f59e0b, #b45309))" }} className="w-9 h-9 rounded-lg flex items-center justify-center text-white font-bold text-sm">
                  {isSuperAdmin ? "S" : safeTenant?.name?.charAt(0) || "T"}
                </div>
              )}
              <span className="font-bold text-sm truncate">{sidebarTitle}</span>
            </div>
            <button
              onClick={handleMobileNavClick}
              className="p-2 rounded-lg bg-white/10 text-slate-300 hover:text-white tap-target"
            >
              <X size={18} />
            </button>
          </div>

          {/* Menu Links */}
          <div className="flex-1 overflow-y-auto px-2 py-3 sidebar-scroll">
            {renderMenuItems(true)}
          </div>

          {/* Footer / Logout */}
          <div className="p-3 border-t border-white/10 flex-shrink-0">
            <button
              onClick={handleLogout}
              className="w-full flex items-center gap-3 px-3 py-2.5 text-sm font-medium text-rose-400 hover:bg-rose-500/10 rounded-xl transition-all"
            >
              <LogOut size={18} />
              <span>Logout</span>
            </button>
          </div>
        </aside>
      )}
    </>
  );
}

//////////////////////////////////////////////////
// 🎯 SUB-COMPONENTS (NavItem & ParentNavItem)
//////////////////////////////////////////////////
type NavItemProps = {
  to: string;
  icon: React.ReactNode;
  label: string;
  badge?: number;
  collapsed: boolean;
  onClick?: () => void;
};

function NavItem({ to, icon, label, badge, collapsed, onClick }: NavItemProps) {
  return (
    <NavLink
      to={to}
      onClick={onClick}
      style={({ isActive }) =>
        isActive
          ? { background: "var(--sidebar-active-bg)", color: "var(--sidebar-active-text, #fff)" }
          : {}
      }
      className={({ isActive }) =>
        `flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium transition-all group relative ${
          isActive
            ? "shadow-lg"
            : "text-slate-400 hover:text-white hover:bg-white/5"
        }`
      }
    >
      <div className="flex-shrink-0">{icon}</div>
      {!collapsed && <span className="truncate flex-1">{label}</span>}
      {!collapsed && badge !== undefined && badge > 0 && (
        <span style={{ backgroundColor: "var(--badge-color, #f43f5e)" }} className="text-white text-[10px] font-bold px-1.5 py-0.5 rounded-full">
          {badge}
        </span>
      )}
    </NavLink>
  );
}

type ParentNavItemProps = {
  item: MenuItem;
  collapsed: boolean;
  isMobile: boolean;
  toggleSubMenu?: () => void;
};

function ParentNavItem({ item, collapsed, isMobile, toggleSubMenu }: ParentNavItemProps) {
  const [isOpen, setIsOpen] = useState(false);
  const location = useLocation();

  // Check if any child route is currently active
  const isChildActive = item.children?.some((child) => location.pathname === child.path) || false;

  useEffect(() => {
    if (isChildActive) {
      setIsOpen(true);
    }
  }, [isChildActive]);

  return (
    <div className="space-y-1">
      <button
        onClick={() => setIsOpen(!isOpen)}
        style={isChildActive ? { color: "var(--sidebar-accent-text, #fbbf24)" } : {}}
        className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium transition-all ${
          isChildActive
            ? "bg-white/5"
            : "text-slate-400 hover:text-white hover:bg-white/5"
        }`}
      >
        <div className="flex-shrink-0">{item.icon}</div>
        {!collapsed && <span className="truncate flex-1 text-left">{item.name}</span>}
        {!collapsed && (
          <div className="flex-shrink-0 text-slate-500">
            {isOpen ? <ChevronDown size={16} /> : <ChevronRight size={16} />}
          </div>
        )}
      </button>

      {isOpen && !collapsed && (
        <div className="pl-6 space-y-1 relative before:absolute before:left-[19px] before:top-0 before:bottom-2 before:w-[1px] before:bg-white/10">
          {item.children?.map((child, idx) => (
            <NavLink
              key={idx}
              to={child.path}
              onClick={toggleSubMenu}
              style={({ isActive }) =>
                isActive ? { color: "var(--sidebar-accent-text, #fbbf24)" } : {}
              }
              className={({ isActive }) =>
                `flex items-center gap-2.5 px-3 py-2 rounded-lg text-xs font-medium transition-all ${
                  isActive
                    ? "bg-white/10 font-semibold"
                    : "text-slate-400 hover:text-white hover:bg-white/5"
                }`
              }
            >
              <div className="flex-shrink-0">{child.icon}</div>
              <span className="truncate">{child.name}</span>
            </NavLink>
          ))}
        </div>
      )}
    </div>
  );
}
