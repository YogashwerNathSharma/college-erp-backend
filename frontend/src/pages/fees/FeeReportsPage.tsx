
import React, { useState, useEffect, useCallback } from "react";
import { API_BASE_URL } from "../../config/api";
import axios from "axios";
import toast from "react-hot-toast";
import { printDocument } from "../../utils/print"; 
import { printViaIframe } from "../../utils/printHelper";
import { useNavigate } from "react-router-dom";
import { useUrlFilters } from "../../hooks/useUrlFilters";
import {
  FiPrinter,
  FiDownload,
  FiFilter,
  FiCalendar,
  FiUsers,
  FiDollarSign,
  FiBookOpen,
  FiTruck,
  FiHome,
  FiFileText,
  FiCreditCard,
  FiAlertTriangle,
  FiAward,
  FiPercent,
  FiArrowLeft,
  FiBook,
  FiClipboard,
  FiRefreshCw,
  FiSearch,
  FiChevronRight,
} from "react-icons/fi";

const API = `${API_BASE_URL}/api`;

// ═══════════════════════════════════════════════════════════════════════════
// REPORT DEFINITIONS
// ═══════════════════════════════════════════════════════════════════════════

interface ReportDefinition {
  id: string;
  name: string;
  endpoint: string;
  icon: React.ReactNode;
  category: string;
  filters: string[];
  columns: { key: string; label: string; align?: string; format?: string }[];
  summaryKeys?: string[];
}

const REPORT_CATEGORIES = [
  { id: "collection", name: "Collection Reports", icon: <FiDollarSign /> },
  { id: "outstanding", name: "Outstanding & Defaulter", icon: <FiAlertTriangle /> },
  { id: "module", name: "Module-wise Reports", icon: <FiTruck /> },
  { id: "register", name: "Registers & Ledgers", icon: <FiBookOpen /> },
  { id: "books", name: "Cash & Bank Books", icon: <FiCreditCard /> },
  { id: "other", name: "Other Reports", icon: <FiFileText /> },
];

const REPORTS: ReportDefinition[] = [
  // ─── Collection Reports ────────────────────────────────────────
  {
    id: "daily-collection",
    name: "Daily Collection",
    endpoint: "/fees/reports/daily-collection",
    icon: <FiCalendar className="w-4 h-4" />,
    category: "collection",
    filters: ["date"],
    columns: [
      { key: "sNo", label: "S.No", align: "center" },
      { key: "studentName", label: "Student Name" },
      { key: "admissionNo", label: "Adm No" },
      { key: "class", label: "Class" },
      { key: "receiptNo", label: "Receipt No(s)" },
      { key: "months", label: "Months", align: "center" },
      { key: "amount", label: "Total Paid (₹)", align: "right", format: "currency" },
      { key: "method", label: "Mode" },
      { key: "reference", label: "Reference" },
    ],
    summaryKeys: ["totalStudents", "totalReceipts", "totalAmount", "totalCash", "totalOnline"],
  },
  {
    id: "monthly-collection",
    name: "Monthly Collection",
    endpoint: "/fees/reports/monthly-collection",
    icon: <FiCalendar className="w-4 h-4" />,
    category: "collection",
    filters: ["year", "month"],
    columns: [
      { key: "sNo", label: "S.No", align: "center" },
      { key: "month", label: "Month" },
      { key: "receipts", label: "Receipts", align: "center" },
      { key: "cash", label: "Cash (₹)", align: "right", format: "currency" },
      { key: "online", label: "Online (₹)", align: "right", format: "currency" },
      { key: "total", label: "Total (₹)", align: "right", format: "currency" },
    ],
    summaryKeys: ["totalReceipts", "totalAmount"],
  },
  {
    id: "head-wise",
    name: "Head-wise Collection",
    endpoint: "/fees/reports/head-wise",
    icon: <FiClipboard className="w-4 h-4" />,
    category: "collection",
    filters: ["dateRange"],
    columns: [
      { key: "sNo", label: "S.No", align: "center" },
      { key: "headName", label: "Fee Head" },
      { key: "code", label: "Code" },
      { key: "category", label: "Category" },
      { key: "receipts", label: "Receipts", align: "center" },
      { key: "collected", label: "Collected (₹)", align: "right", format: "currency" },
    ],
    summaryKeys: ["totalHeads", "totalCollected"],
  },
  {
    id: "category-wise",
    name: "Category-wise Collection",
    endpoint: "/fees/reports/category-wise",
    icon: <FiClipboard className="w-4 h-4" />,
    category: "collection",
    filters: ["dateRange"],
    columns: [
      { key: "sNo", label: "S.No", align: "center" },
      { key: "category", label: "Category" },
      { key: "heads", label: "Fee Heads", align: "center" },
      { key: "collected", label: "Collected (₹)", align: "right", format: "currency" },
    ],
    summaryKeys: ["totalCategories", "totalCollected"],
  },

  // ─── Outstanding & Defaulter ──────────────────────────────────
  {
    id: "pending",
    name: "Pending Fee",
    endpoint: "/fees/reports/pending",
    icon: <FiAlertTriangle className="w-4 h-4" />,
    category: "outstanding",
    filters: ["class", "section", "academicYear"],
    columns: [
      { key: "sNo", label: "S.No", align: "center" },
      { key: "studentName", label: "Student Name" },
      { key: "admissionNo", label: "Adm No" },
      { key: "fatherName", label: "Father Name" },
      { key: "class", label: "Class" },
      { key: "phone", label: "Phone" },
      { key: "totalDue", label: "Total Due (₹)", align: "right", format: "currency" },
      { key: "totalPaid", label: "Paid (₹)", align: "right", format: "currency" },
      { key: "totalBalance", label: "Balance (₹)", align: "right", format: "currency" },
      { key: "pendingInstallments", label: "Pending Inst.", align: "center" },
    ],
    summaryKeys: ["totalStudents", "totalPending"],
  },
  {
    id: "defaulter",
    name: "Defaulter Report",
    endpoint: "/fees/reports/defaulter",
    icon: <FiAlertTriangle className="w-4 h-4" />,
    category: "outstanding",
    filters: ["class", "section", "academicYear", "monthYear", "feeCategory"],
    columns: [
      { key: "sNo", label: "S.No", align: "center" },
      { key: "studentName", label: "Student Name" },
      { key: "admissionNo", label: "Adm No" },
      { key: "fatherName", label: "Father Name" },
      { key: "phone", label: "Phone" },
      { key: "class", label: "Class" },
      { key: "installmentNo", label: "Inst#", align: "center" },
      { key: "totalAmount", label: "Amount (₹)", align: "right", format: "currency" },
      { key: "paidAmount", label: "Paid (₹)", align: "right", format: "currency" },
      { key: "balance", label: "Balance (₹)", align: "right", format: "currency" },
      { key: "daysPending", label: "Days", align: "center" },
      { key: "status", label: "Status" },
    ],
    summaryKeys: ["totalDefaulters", "totalPending"],
  },
  {
    id: "fine",
    name: "Fine Report",
    endpoint: "/fees/reports/fine",
    icon: <FiAlertTriangle className="w-4 h-4" />,
    category: "outstanding",
    filters: ["dateRange", "class"],
    columns: [
      { key: "sNo", label: "S.No", align: "center" },
      { key: "studentName", label: "Student Name" },
      { key: "admissionNo", label: "Adm No" },
      { key: "class", label: "Class" },
      { key: "installmentNo", label: "Inst#", align: "center" },
      { key: "fineAmount", label: "Fine (₹)", align: "right", format: "currency" },
      { key: "dueDate", label: "Due Date", format: "date" },
    ],
    summaryKeys: ["totalStudents", "totalFineCollected"],
  },
  {
    id: "concession",
    name: "Concession Report",
    endpoint: "/fees/reports/concession",
    icon: <FiPercent className="w-4 h-4" />,
    category: "outstanding",
    filters: ["academicYear", "class"],
    columns: [
      { key: "sNo", label: "S.No", align: "center" },
      { key: "studentName", label: "Student Name" },
      { key: "admissionNo", label: "Adm No" },
      { key: "class", label: "Class" },
      { key: "discountName", label: "Concession" },
      { key: "discountType", label: "Type" },
      { key: "amountGiven", label: "Amount (₹)", align: "right", format: "currency" },
    ],
    summaryKeys: ["totalConcessions", "totalAmount"],
  },
  {
    id: "scholarship",
    name: "Scholarship Report",
    endpoint: "/fees/reports/scholarship",
    icon: <FiAward className="w-4 h-4" />,
    category: "outstanding",
    filters: ["academicYear"],
    columns: [
      { key: "sNo", label: "S.No", align: "center" },
      { key: "studentName", label: "Student Name" },
      { key: "admissionNo", label: "Adm No" },
      { key: "class", label: "Class" },
      { key: "scholarshipName", label: "Scholarship" },
      { key: "amount", label: "Amount (₹)", align: "right", format: "currency" },
    ],
    summaryKeys: ["totalScholarships", "totalAmount"],
  },

  // ─── Module-wise Reports ──────────────────────────────────────
  {
    id: "transport",
    name: "Transport Fee Report",
    endpoint: "/fees/reports/transport",
    icon: <FiTruck className="w-4 h-4" />,
    category: "module",
    filters: ["class", "academicYear"],
    columns: [
      { key: "sNo", label: "S.No", align: "center" },
      { key: "studentName", label: "Student Name" },
      { key: "admissionNo", label: "Adm No" },
      { key: "class", label: "Class" },
      { key: "installmentNo", label: "Inst#", align: "center" },
      { key: "feeAmount", label: "Fee (₹)", align: "right", format: "currency" },
      { key: "paidAmount", label: "Paid (₹)", align: "right", format: "currency" },
      { key: "balance", label: "Balance (₹)", align: "right", format: "currency" },
      { key: "status", label: "Status" },
    ],
    summaryKeys: ["totalStudents", "totalFee", "totalCollected", "totalPending"],
  },
  {
    id: "hostel",
    name: "Hostel Fee Report",
    endpoint: "/fees/reports/hostel",
    icon: <FiHome className="w-4 h-4" />,
    category: "module",
    filters: ["class", "academicYear"],
    columns: [
      { key: "sNo", label: "S.No", align: "center" },
      { key: "studentName", label: "Student Name" },
      { key: "admissionNo", label: "Adm No" },
      { key: "class", label: "Class" },
      { key: "installmentNo", label: "Inst#", align: "center" },
      { key: "feeAmount", label: "Fee (₹)", align: "right", format: "currency" },
      { key: "paidAmount", label: "Paid (₹)", align: "right", format: "currency" },
      { key: "balance", label: "Balance (₹)", align: "right", format: "currency" },
      { key: "status", label: "Status" },
    ],
    summaryKeys: ["totalStudents", "totalFee", "totalCollected", "totalPending"],
  },
  {
    id: "exam",
    name: "Exam Fee Report",
    endpoint: "/fees/reports/exam",
    icon: <FiBook className="w-4 h-4" />,
    category: "module",
    filters: ["class", "academicYear"],
    columns: [
      { key: "sNo", label: "S.No", align: "center" },
      { key: "studentName", label: "Student Name" },
      { key: "admissionNo", label: "Adm No" },
      { key: "class", label: "Class" },
      { key: "installmentNo", label: "Inst#", align: "center" },
      { key: "feeAmount", label: "Fee (₹)", align: "right", format: "currency" },
      { key: "paidAmount", label: "Paid (₹)", align: "right", format: "currency" },
      { key: "balance", label: "Balance (₹)", align: "right", format: "currency" },
      { key: "status", label: "Status" },
    ],
    summaryKeys: ["totalStudents", "totalFee", "totalCollected", "totalPending"],
  },

  // ─── Registers & Ledgers ──────────────────────────────────────
  {
    id: "collection-register",
    name: "Collection Register",
    endpoint: "/fees/reports/collection-register",
    icon: <FiBookOpen className="w-4 h-4" />,
    category: "register",
    filters: ["dateRange", "method"],
    columns: [
      { key: "sNo", label: "S.No", align: "center" },
      { key: "date", label: "Date", format: "date" },
      { key: "receiptNo", label: "Receipt No" },
      { key: "studentName", label: "Student Name" },
      { key: "admissionNo", label: "Adm No" },
      { key: "class", label: "Class" },
      { key: "amount", label: "Amount (₹)", align: "right", format: "currency" },
      { key: "method", label: "Mode" },
      { key: "reference", label: "Reference" },
    ],
    summaryKeys: ["totalReceipts", "totalAmount"],
  },
  {
    id: "receipt-register",
    name: "Receipt Register",
    endpoint: "/fees/reports/receipt-register",
    icon: <FiFileText className="w-4 h-4" />,
    category: "register",
    filters: ["dateRange"],
    columns: [
      { key: "sNo", label: "S.No", align: "center" },
      { key: "date", label: "Date", format: "date" },
      { key: "receiptNo", label: "Receipt No" },
      { key: "studentName", label: "Student Name" },
      { key: "admissionNo", label: "Adm No" },
      { key: "class", label: "Class" },
      { key: "amount", label: "Amount (₹)", align: "right", format: "currency" },
      { key: "method", label: "Mode" },
      { key: "reference", label: "Reference" },
    ],
    summaryKeys: ["totalReceipts", "totalAmount"],
  },
  {
    id: "student-ledger",
    name: "Student Ledger",
    endpoint: "/fees/reports/student-ledger",
    icon: <FiUsers className="w-4 h-4" />,
    category: "register",
    filters: ["studentSearch"],
    columns: [
      { key: "date", label: "Date", format: "date" },
      { key: "particular", label: "Particular" },
      { key: "debit", label: "Debit (₹)", align: "right", format: "currency" },
      { key: "credit", label: "Credit (₹)", align: "right", format: "currency" },
      { key: "balance", label: "Balance (₹)", align: "right", format: "currency" },
      { key: "type", label: "Type" },
      { key: "reference", label: "Reference" },
    ],
    summaryKeys: ["totalCharged", "totalPaid", "currentBalance"],
  },
  {
    id: "class-ledger",
    name: "Class Ledger",
    endpoint: "/fees/reports/class-ledger",
    icon: <FiBookOpen className="w-4 h-4" />,
    category: "register",
    filters: ["academicYear"],
    columns: [
      { key: "className", label: "Class" },
      { key: "students", label: "Students", align: "center" },
      { key: "totalDemand", label: "Demand (₹)", align: "right", format: "currency" },
      { key: "totalCollected", label: "Collected (₹)", align: "right", format: "currency" },
      { key: "totalPending", label: "Pending (₹)", align: "right", format: "currency" },
      { key: "totalFine", label: "Fine (₹)", align: "right", format: "currency" },
      { key: "totalDiscount", label: "Discount (₹)", align: "right", format: "currency" },
    ],
    summaryKeys: ["totalClasses", "totalDemand", "totalCollected", "totalPending"],
  },
  {
    id: "class-wise-summary",
    name: "Class-wise Fee Summary",
    endpoint: "/fees/reports/class-wise-summary",
    icon: <FiUsers className="w-4 h-4" />,
    category: "register",
    filters: ["class", "section", "academicYear"],
    columns: [
      { key: "sNo", label: "S.No", align: "center" },
      { key: "className", label: "Class" },
      { key: "sectionName", label: "Section" },
      { key: "studentName", label: "Student Name" },
      { key: "fatherName", label: "Father Name" },
      { key: "admissionNo", label: "Adm No" },
      { key: "rollNumber", label: "Roll" },
      { key: "totalFee", label: "Total Fee (₹)", align: "right", format: "currency" },
      { key: "totalDiscount", label: "Discount (₹)", align: "right", format: "currency" },
      { key: "totalPaid", label: "Paid (₹)", align: "right", format: "currency" },
      { key: "totalBalance", label: "Balance (₹)", align: "right", format: "currency" },
      { key: "paidTillMonth", label: "Paid Till" },
      { key: "status", label: "Status", align: "center" },
    ],
    summaryKeys: ["totalStudents", "totalFee", "totalPaid", "totalBalance", "totalDiscount"],
  },

  // ─── Cash & Bank Books ────────────────────────────────────────
  {
    id: "cash-book",
    name: "Cash Book",
    endpoint: "/fees/reports/cash-book",
    icon: <FiDollarSign className="w-4 h-4" />,
    category: "books",
    filters: ["dateRange"],
    columns: [
      { key: "sNo", label: "S.No", align: "center" },
      { key: "date", label: "Date", format: "date" },
      { key: "receiptNo", label: "Receipt No" },
      { key: "studentName", label: "Student Name" },
      { key: "admissionNo", label: "Adm No" },
      { key: "class", label: "Class" },
      { key: "amount", label: "Amount (₹)", align: "right", format: "currency" },
      { key: "reference", label: "Reference" },
    ],
    summaryKeys: ["totalReceipts", "totalAmount"],
  },
  {
    id: "bank-book",
    name: "Bank Book",
    endpoint: "/fees/reports/bank-book",
    icon: <FiCreditCard className="w-4 h-4" />,
    category: "books",
    filters: ["dateRange"],
    columns: [
      { key: "sNo", label: "S.No", align: "center" },
      { key: "date", label: "Date", format: "date" },
      { key: "receiptNo", label: "Receipt No" },
      { key: "studentName", label: "Student Name" },
      { key: "admissionNo", label: "Adm No" },
      { key: "class", label: "Class" },
      { key: "amount", label: "Amount (₹)", align: "right", format: "currency" },
      { key: "method", label: "Mode" },
      { key: "reference", label: "Reference" },
    ],
    summaryKeys: ["totalReceipts", "totalAmount"],
  },

  // ─── Other Reports ────────────────────────────────────────────
  {
    id: "advance-balance",
    name: "Advance Balance",
    endpoint: "/fees/reports/advance-balance",
    icon: <FiRefreshCw className="w-4 h-4" />,
    category: "other",
    filters: [],
    columns: [
      { key: "sNo", label: "S.No", align: "center" },
      { key: "studentName", label: "Student Name" },
      { key: "admissionNo", label: "Adm No" },
      { key: "class", label: "Class" },
      { key: "totalPaid", label: "Paid (₹)", align: "right", format: "currency" },
      { key: "totalDue", label: "Due (₹)", align: "right", format: "currency" },
      { key: "advanceBalance", label: "Advance (₹)", align: "right", format: "currency" },
    ],
    summaryKeys: ["totalStudents", "totalAdvance"],
  },
  {
    id: "refund",
    name: "Refund Report",
    endpoint: "/fees/reports/refund",
    icon: <FiRefreshCw className="w-4 h-4" />,
    category: "other",
    filters: [],
    columns: [
      { key: "sNo", label: "S.No", align: "center" },
      { key: "studentName", label: "Student Name" },
      { key: "amount", label: "Amount (₹)", align: "right", format: "currency" },
    ],
    summaryKeys: ["totalRefunds", "totalAmount"],
  },
  {
    id: "adjustment",
    name: "Adjustment Report",
    endpoint: "/fees/reports/adjustment",
    icon: <FiRefreshCw className="w-4 h-4" />,
    category: "other",
    filters: [],
    columns: [
      { key: "sNo", label: "S.No", align: "center" },
      { key: "studentName", label: "Student Name" },
      { key: "amount", label: "Amount (₹)", align: "right", format: "currency" },
    ],
    summaryKeys: ["totalAdjustments", "totalAmount"],
  },
];

// ═══════════════════════════════════════════════════════════════════════════
// COMPONENT
// ═══════════════════════════════════════════════════════════════════════════

const FeeReportsPage: React.FC = () => {
  // Report + all its filters live in the URL (audit 3.4) — refresh / Back
  // reopens the same report with the same date / class / year.
  const [urlFilters, setUrlFilter, setUrlFilters] = useUrlFilters({
    report: "", date: new Date().toISOString().split("T")[0], from: "", to: "",
    year: String(new Date().getFullYear()), month: "", classId: "", sectionId: "",
    ayId: "", method: "", category: "",
  });
  const selectedReport = urlFilters.report;
  const navigate = useNavigate();
  const setSelectedReport = (v: string) => setUrlFilter("report", v);
  // Opening a report adds a history entry, so browser Back returns to this report list
  const openReport = (id: string) => { setData(null); setCatalogSearch(""); setUrlFilters({ report: id }, { push: true }); };
  const closeReport = () => {
    const idx = (window.history.state as any)?.idx;
    setData(null);
    if (typeof idx === "number" && idx > 0) navigate(-1); else setSelectedReport("");
  };
  const [catalogSearch, setCatalogSearch] = useState("");
  const classInit = React.useRef(true);
  const [loading, setLoading] = useState(false);
  const [data, setData] = useState<any>(null);

  // Filter states
  const filterDate = urlFilters.date;
  const setFilterDate = (v: string) => setUrlFilter("date", v);
  const filterFromDate = urlFilters.from;
  const setFilterFromDate = (v: string) => setUrlFilter("from", v);
  const filterToDate = urlFilters.to;
  const setFilterToDate = (v: string) => setUrlFilter("to", v);
  const filterYear = Number(urlFilters.year) || new Date().getFullYear();
  const setFilterYear = (v: number) => setUrlFilter("year", String(v));
  const filterMonth: number | "" = urlFilters.month === "" ? "" : Number(urlFilters.month);
  const setFilterMonth = (v: number | "") => setUrlFilter("month", v === "" ? "" : String(v));
  const filterClassId = urlFilters.classId;
  const setFilterClassId = (v: string) => setUrlFilter("classId", v);
  const filterSectionId = urlFilters.sectionId;
  const setFilterSectionId = (v: string) => setUrlFilter("sectionId", v);
  const filterAcademicYearId = urlFilters.ayId;
  const setFilterAcademicYearId = (v: string) => setUrlFilter("ayId", v);
  const filterMethod = urlFilters.method;
  const setFilterMethod = (v: string) => setUrlFilter("method", v);
  const filterFeeCategory = urlFilters.category;
  const setFilterFeeCategory = (v: string) => setUrlFilter("category", v);
  const [filterStudentQuery, setFilterStudentQuery] = useState("");
  const [studentSearchResults, setStudentSearchResults] = useState<any[]>([]);
  const [selectedEnrollmentId, setSelectedEnrollmentId] = useState("");

  // Dropdown data
  const [classes, setClasses] = useState<{ id: string; name: string }[]>([]);
  const [sections, setSections] = useState<{ id: string; name: string }[]>([]);
  const [academicYears, setAcademicYears] = useState<{ id: string; name: string }[]>([]);

  const currentReport = REPORTS.find((r) => r.id === selectedReport) || REPORTS[0];

  // ─── Load dropdowns ────────────────────────────────────────────
  useEffect(() => {
    fetchClasses();
    fetchAcademicYears();
  }, []);

  useEffect(() => {
    // Reset section when class changes — not on first load (URL restore).
    if (!classInit.current) setFilterSectionId("");
    classInit.current = false;
    if (filterClassId) { fetchSections(filterClassId); }
    else { setSections([]); }
  }, [filterClassId]);

  const fetchClasses = async () => {
    try {
      const res = await axios.get(`${API}/class`);
      if (res.data.success) setClasses(res.data.data || []);
      else setClasses(res.data || []);
    } catch (e) { console.error(e); }
  };

  const fetchSections = async (classId: string) => {
    try {
      const res = await axios.get(`${API}/section`, { params: { classId } });
      if (res.data.success) setSections(res.data.data || []);
      else setSections(res.data || []);
    } catch (e) { console.error(e); }
  };

  const fetchAcademicYears = async () => {
    try {
      const res = await axios.get(`${API}/academic`);
      if (res.data.success) setAcademicYears(res.data.data || []);
      else setAcademicYears(res.data || []);
    } catch (e) { console.error(e); }
  };

  // ─── Fetch Report Data ─────────────────────────────────────────
  // Daily Collection — auto-split (RCP/..00040, -2, -3) aur ek hi student ki saari entries ko jod kar EK line
  const groupDailyByStudent = (d: any) => {
    const recs: any[] = d.records || d.entries || [];
    const isCash = (m: any) => String(m || "").toUpperCase() === "CASH";
    const map = new Map<string, any>();
    for (const r of recs) {
      const key = `${r.admissionNo || ""}|${r.studentName || ""}|${r.class || ""}`;
      const base = String(r.receiptNo || "").replace(/-\d+$/, "");
      const amt = Number(r.amount) || 0;
      let g = map.get(key);
      if (!g) { g = { studentName: r.studentName, admissionNo: r.admissionNo, class: r.class, _rc: [] as string[], _md: [] as string[], _rf: [] as string[], months: 0, amount: 0, cash: 0, online: 0 }; map.set(key, g); }
      g.amount = Math.round((g.amount + amt) * 100) / 100;
      if (isCash(r.method)) g.cash += amt; else g.online += amt;
      g.months += 1;
      if (base && !g._rc.includes(base)) g._rc.push(base);
      if (r.method && !g._md.includes(r.method)) g._md.push(r.method);
      if (r.reference && !g._rf.includes(String(r.reference))) g._rf.push(String(r.reference));
    }
    const rows = Array.from(map.values()).map((g, i) => ({
      ...g, sNo: i + 1, receiptNo: g._rc.join(", "), method: g._md.join(", "), reference: g._rf.join(", "),
    }));
    const r2 = (n: number) => Math.round(n * 100) / 100;
    return {
      ...d,
      records: rows,
      summary: {
        totalStudents: rows.length,
        totalReceipts: new Set(recs.map((r) => String(r.receiptNo || "").replace(/-\d+$/, ""))).size,
        totalAmount: r2(rows.reduce((s, g) => s + g.amount, 0)),
        totalCash: r2(rows.reduce((s, g) => s + g.cash, 0)),
        totalOnline: r2(rows.reduce((s, g) => s + g.online, 0)),
      },
    };
  };

  const fetchReport = useCallback(async () => {
    if (!currentReport) return;

    setLoading(true);
    setData(null);

    try {
      let endpoint = `${API}${currentReport.endpoint}`;
      const params: any = {};

      // Build params based on filters
      if (currentReport.filters.includes("date")) {
        params.date = filterDate;
      }
      if (currentReport.filters.includes("dateRange")) {
        if (filterFromDate) params.fromDate = filterFromDate;
        if (filterToDate) params.toDate = filterToDate;
      }
      if (currentReport.filters.includes("year")) {
        params.year = filterYear;
        if (filterMonth) params.month = filterMonth;
      }
      if (currentReport.filters.includes("month")) {
        if (filterMonth) params.month = filterMonth;
      }
      if (currentReport.filters.includes("class") && filterClassId) {
        params.classId = filterClassId;
      }
      if (currentReport.filters.includes("section") && filterSectionId) {
        params.sectionId = filterSectionId;
      }
      if (currentReport.filters.includes("academicYear") && filterAcademicYearId) {
        params.academicYearId = filterAcademicYearId;
      }
      if (currentReport.filters.includes("method") && filterMethod) {
        params.method = filterMethod;
      }
      if (currentReport.filters.includes("feeCategory") && filterFeeCategory) {
        params.feeCategory = filterFeeCategory;
      }
      if (currentReport.filters.includes("monthYear")) {
        if (filterMonth) params.month = filterMonth;
        if (filterYear) params.year = filterYear;
      }

      // Student ledger — needs enrollmentId in path
      if (currentReport.id === "student-ledger" && selectedEnrollmentId) {
        endpoint = `${API}${currentReport.endpoint}/${selectedEnrollmentId}`;
      }

      const res = await axios.get(endpoint, { params });
      let responseData = res.data.success ? res.data.data : res.data;
      // Daily Collection: ek student = ek line (month-wise split entries jod do)
      if (currentReport.id === "daily-collection" && responseData) responseData = groupDailyByStudent(responseData);
      setData(responseData);
    } catch (error: any) {
      toast.error(error.response?.data?.error || "Failed to load report");
    } finally {
      setLoading(false);
    }
  }, [currentReport, filterDate, filterFromDate, filterToDate, filterYear, filterMonth, filterClassId, filterSectionId, filterAcademicYearId, filterMethod, filterFeeCategory, selectedEnrollmentId]);

  // Auto-fetch on report change or filter change
  useEffect(() => {
    if (!selectedReport) {
      setData(null);
      return;
    }
    // For student-ledger, only fetch if enrollmentId is selected
    if (currentReport?.id === "student-ledger" && !selectedEnrollmentId) {
      setData(null);
      return;
    }
    fetchReport();
  }, [selectedReport, filterClassId, filterSectionId, filterAcademicYearId]); // eslint-disable-line

  // ─── Student Search (for Student Ledger) ───────────────────────
  const handleStudentSearch = async () => {
    if (!filterStudentQuery.trim()) return;
    try {
      const res = await axios.get(`${API}/fees/ledger/search`, {
        params: { q: filterStudentQuery.trim() },
      });
      const results = res.data.results || res.data.data || [];
      setStudentSearchResults(Array.isArray(results) ? results : []);
    } catch (error: any) {
      toast.error("Student not found");
      setStudentSearchResults([]);
    }
  };

  // ─── Format helpers ────────────────────────────────────────────
  const formatCurrency = (amount: number) => {
    if (amount === 0) return "—";
    return new Intl.NumberFormat("en-IN").format(Math.round(amount));
  };

  const formatDate = (dateStr: string) => {
    if (!dateStr) return "—";
    return new Date(dateStr).toLocaleDateString("en-IN", {
      day: "2-digit",
      month: "short",
      year: "numeric",
    });
  };

  const formatCellValue = (value: any, format?: string) => {
    if (value === null || value === undefined) return "—";
    if (format === "currency") return formatCurrency(value);
    if (format === "date") return formatDate(value);
    return String(value);
  };

  // ─── CSV Export ────────────────────────────────────────────────
  const exportCSV = () => {
    if (!data?.records?.length) {
      toast.error("No data to export");
      return;
    }

    const headers = currentReport.columns.map((c) => c.label);
    const rows = data.records.map((row: any) =>
      currentReport.columns.map((col) => {
        const val = row[col.key];
        if (col.format === "date" && val) return formatDate(val);
        return val ?? "";
      })
    );

    const csv = [headers.join(","), ...rows.map((r: any) => r.map((v: any) => `"${v}"`).join(","))].join("\n");
    const blob = new Blob([csv], { type: "text/csv" });
    const url = window.URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${currentReport.id}-${new Date().toISOString().split("T")[0]}.csv`;
    a.click();
    window.URL.revokeObjectURL(url);
    toast.success("CSV exported!");
  };

  // ─── Print (LOCKED FORMAT) ─────────────────────────────────────
  const handlePrint = () => {
    if (!data?.records?.length) {
      toast.error("No data to print");
      return;
    }

    const tenant = JSON.parse(localStorage.getItem("tenant") || "{}");
    const user = JSON.parse(localStorage.getItem("user") || "{}");
    const schoolName = tenant.name || tenant.schoolName || "School Name";
    const logoUrl = tenant.logoUrl || "";
    const printedBy = user.name || user.firstName || "Admin";
    const now = new Date();
    const dateStr = now.toLocaleDateString("en-IN", { day: "2-digit", month: "2-digit", year: "numeric" });
    const timeStr = now.toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit", hour12: true });

    // Determine if class/section is filtered — if yes, show in header not in table
    const isClassFiltered = !!filterClassId;
    const filteredClassName = isClassFiltered ? (classes.find(c => c.id === filterClassId)?.name || "") : "";
    const filteredSectionName = filterSectionId ? (sections.find(s => s.id === filterSectionId)?.name || "") : "";
    const classLabel = isClassFiltered 
      ? `Class: ${filteredClassName}${filteredSectionName ? " - " + filteredSectionName : " (All Sections)"}` 
      : "All Classes";

    // Skip class/section columns when filtered
    const skipColumns = isClassFiltered ? ["className", "sectionName"] : [];
    const printColumns = currentReport.columns.filter(col => !skipColumns.includes(col.key));

    // Build table headers
    const tableHeaders = printColumns
      .map((col) => `<th style="border:1px solid #000; padding:4px 6px; font-size:9px; text-align:${col.align || "left"}; white-space:nowrap; background:#e8e8e8;">${col.label}</th>`)
      .join("");

    // Build table rows
    const tableRows = data.records
      .map((row: any) => {
        const cells = printColumns
          .map((col) => `<td style="border:1px solid #000; padding:3px 6px; font-size:9px; text-align:${col.align || "left"};">${formatCellValue(row[col.key], col.format)}</td>`)
          .join("");
        return `<tr>${cells}</tr>`;
      })
      .join("");

    // Summary row
    let summaryHTML = "";
    if (data.summary) {
      const summaryItems = Object.entries(data.summary)
        .map(([key, value]) => {
          const label = key.replace(/([A-Z])/g, " $1").replace(/^./, (s) => s.toUpperCase());
          const isCount = /students|receipts|defaulters|heads|categories|classes|concessions|scholarships|refunds|adjustments/i.test(key);
          const formatted = typeof value === "number" ? (isCount ? (value as number).toLocaleString("en-IN") : "₹" + (value as number).toLocaleString("en-IN")) : value;
          return `<span style="margin-right:20px;"><strong>${label}:</strong> ${formatted}</span>`;
        })
        .join("");
      summaryHTML = `<div style="margin-top:8px; padding:6px; background:#f0f0f0; border:1px solid #000; font-size:9px;">${summaryItems}</div>`;
    }

    // Grand totals line
    const totalsLine = data.grandTotal 
      ? `<div style="font-size:9px; margin-top:2px; text-align:center;"><strong>Total Fee:</strong> ₹${(data.grandTotal.totalFee || 0).toLocaleString("en-IN")} | <strong>Paid:</strong> ₹${(data.grandTotal.totalPaid || 0).toLocaleString("en-IN")} | <strong>Balance:</strong> ₹${(data.grandTotal.totalBalance || 0).toLocaleString("en-IN")} | <strong>Discount:</strong> ₹${(data.grandTotal.totalDiscount || 0).toLocaleString("en-IN")}</div>`
      : "";

    const html = `
    <div style="font-family: Arial, sans-serif; padding: 10px;">
      <!-- HEADER: Logo + School Name (no address) -->
      <div style="text-align:center; margin-bottom:4px;">
        ${logoUrl ? `<img src="${logoUrl}" style="width:45px; height:45px; object-fit:contain; vertical-align:middle; margin-right:8px;" />` : ""}
        <span style="font-size:18px; font-weight:bold; letter-spacing:0.5px; vertical-align:middle;">${schoolName}</span>
      </div>

      <!-- Summary line + HR -->
      <div style="text-align:center; font-size:10px; margin-bottom:2px;">
        <strong>${currentReport.name}</strong>${data.session ? ` | Session: ${data.session}` : ""} | ${classLabel}
      </div>
      ${totalsLine}
      <hr style="border:none; border-top:2px solid #000; margin:6px 0 8px 0;" />

      <!-- Printed by (right aligned, small) -->
      <div style="text-align:right; font-size:8px; color:#555; margin-bottom:4px;">
        Printed by: ${printedBy} | ${dateStr} ${timeStr} | Records: ${data.records.length}
      </div>

      <!-- Table -->
      <table style="width:100%; border-collapse:collapse; border:1px solid #000;">
        <thead>
          <tr>${tableHeaders}</tr>
        </thead>
        <tbody>
          ${tableRows}
        </tbody>
      </table>

      <!-- Summary -->
      ${summaryHTML}
    </div>
    `;

    printViaIframe(html, { title: currentReport.name });
  };


  // ─── Render Filters ────────────────────────────────────────────
  const renderFilters = () => {
    const filters = currentReport.filters;
    if (filters.length === 0) return null;

    return (
      <div className="bg-white dark:bg-slate-800 rounded-lg shadow-sm border border-gray-200 dark:border-slate-700 p-4 mb-4">
        <div className="flex items-center gap-2 mb-3">
          <FiFilter className="w-4 h-4 text-gray-500" />
          <span className="text-sm font-medium text-gray-700 dark:text-gray-300">Filters</span>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 lg:grid-cols-6 gap-3 items-end">
          {/* Single Date */}
          {filters.includes("date") && (
            <div>
              <label className="block text-xs font-medium text-gray-600 dark:text-gray-400 mb-1">Date</label>
              <input
                type="date"
                value={filterDate}
                onChange={(e) => setFilterDate(e.target.value)}
                className="w-full px-2 py-1.5 border border-gray-300 dark:border-slate-600 rounded text-sm dark:bg-slate-700 dark:text-white"
              />
            </div>
          )}

          {/* Date Range */}
          {filters.includes("dateRange") && (
            <>
              <div>
                <label className="block text-xs font-medium text-gray-600 dark:text-gray-400 mb-1">From Date</label>
                <input
                  type="date"
                  value={filterFromDate}
                  onChange={(e) => setFilterFromDate(e.target.value)}
                  className="w-full px-2 py-1.5 border border-gray-300 dark:border-slate-600 rounded text-sm dark:bg-slate-700 dark:text-white"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-gray-600 dark:text-gray-400 mb-1">To Date</label>
                <input
                  type="date"
                  value={filterToDate}
                  onChange={(e) => setFilterToDate(e.target.value)}
                  className="w-full px-2 py-1.5 border border-gray-300 dark:border-slate-600 rounded text-sm dark:bg-slate-700 dark:text-white"
                />
              </div>
            </>
          )}

          {/* Year */}
          {filters.includes("year") && (
            <div>
              <label className="block text-xs font-medium text-gray-600 dark:text-gray-400 mb-1">Year</label>
              <select
                value={filterYear}
                onChange={(e) => setFilterYear(parseInt(e.target.value))}
                className="w-full px-2 py-1.5 border border-gray-300 dark:border-slate-600 rounded text-sm dark:bg-slate-700 dark:text-white"
              >
                {[2024, 2025, 2026, 2027].map((y) => (
                  <option key={y} value={y}>{y}</option>
                ))}
              </select>
            </div>
          )}

          {/* Month */}
          {(filters.includes("month") || filters.includes("monthYear")) && (
            <div>
              <label className="block text-xs font-medium text-gray-600 dark:text-gray-400 mb-1">Month</label>
              <select
                value={filterMonth}
                onChange={(e) => setFilterMonth(e.target.value ? parseInt(e.target.value) : "")}
                className="w-full px-2 py-1.5 border border-gray-300 dark:border-slate-600 rounded text-sm dark:bg-slate-700 dark:text-white"
              >
                <option value="">All Months</option>
                {["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"].map((m, i) => (
                  <option key={i} value={i + 1}>{m}</option>
                ))}
              </select>
            </div>
          )}

          {/* Class */}
          {filters.includes("class") && (
            <div>
              <label className="block text-xs font-medium text-gray-600 dark:text-gray-400 mb-1">Class</label>
              <select
                value={filterClassId}
                onChange={(e) => setFilterClassId(e.target.value)}
                className="w-full px-2 py-1.5 border border-gray-300 dark:border-slate-600 rounded text-sm dark:bg-slate-700 dark:text-white"
              >
                <option value="">All Classes</option>
                {classes.map((c) => (
                  <option key={c.id} value={c.id}>{c.name}</option>
                ))}
              </select>
            </div>
          )}

          {/* Section */}
          {filters.includes("section") && (
            <div>
              <label className="block text-xs font-medium text-gray-600 dark:text-gray-400 mb-1">Section</label>
              <select
                value={filterSectionId}
                onChange={(e) => setFilterSectionId(e.target.value)}
                className="w-full px-2 py-1.5 border border-gray-300 dark:border-slate-600 rounded text-sm dark:bg-slate-700 dark:text-white"
              >
                <option value="">All Sections</option>
                {sections.map((s) => (
                  <option key={s.id} value={s.id}>{s.name}</option>
                ))}
              </select>
            </div>
          )}

          {/* Academic Year */}
          {filters.includes("academicYear") && (
            <div>
              <label className="block text-xs font-medium text-gray-600 dark:text-gray-400 mb-1">Session</label>
              <select
                value={filterAcademicYearId}
                onChange={(e) => setFilterAcademicYearId(e.target.value)}
                className="w-full px-2 py-1.5 border border-gray-300 dark:border-slate-600 rounded text-sm dark:bg-slate-700 dark:text-white"
              >
                <option value="">All Sessions</option>
                {academicYears.map((y) => (
                  <option key={y.id} value={y.id}>{y.name}</option>
                ))}
              </select>
            </div>
          )}

          {/* Payment Method */}
          {filters.includes("method") && (
            <div>
              <label className="block text-xs font-medium text-gray-600 dark:text-gray-400 mb-1">Mode</label>
              <select
                value={filterMethod}
                onChange={(e) => setFilterMethod(e.target.value)}
                className="w-full px-2 py-1.5 border border-gray-300 dark:border-slate-600 rounded text-sm dark:bg-slate-700 dark:text-white"
              >
                <option value="">All</option>
                <option value="CASH">Cash</option>
                <option value="ONLINE">Online</option>
                <option value="UPI">UPI</option>
                <option value="CHEQUE">Cheque</option>
                <option value="BANK_TRANSFER">Bank Transfer</option>
                <option value="DD">DD</option>
              </select>
            </div>
          )}

          {/* Fee Category (for defaulter) */}
          {filters.includes("feeCategory") && (
            <div>
              <label className="block text-xs font-medium text-gray-600 dark:text-gray-400 mb-1">Fee Category</label>
              <select
                value={filterFeeCategory}
                onChange={(e) => setFilterFeeCategory(e.target.value)}
                className="w-full px-2 py-1.5 border border-gray-300 dark:border-slate-600 rounded text-sm dark:bg-slate-700 dark:text-white"
              >
                <option value="">All</option>
                <option value="Transport">Transport</option>
                <option value="Hostel">Hostel</option>
                <option value="Examination">Examination</option>
                <option value="Academic">Academic</option>
              </select>
            </div>
          )}

          {/* Student Search (for Student Ledger) */}
          {filters.includes("studentSearch") && (
            <div className="col-span-2">
              <label className="block text-xs font-medium text-gray-600 dark:text-gray-400 mb-1">Search Student</label>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={filterStudentQuery}
                  onChange={(e) => setFilterStudentQuery(e.target.value)}
                  onKeyDown={(e) => e.key === "Enter" && handleStudentSearch()}
                  placeholder="Name or Admission No..."
                  className="flex-1 px-2 py-1.5 border border-gray-300 dark:border-slate-600 rounded text-sm dark:bg-slate-700 dark:text-white"
                />
                <button
                  onClick={handleStudentSearch}
                  className="px-3 py-1.5 bg-primary-600 text-white rounded text-sm hover:bg-primary-700"
                >
                  Search
                </button>
              </div>
              {/* Student search results */}
              {studentSearchResults.length > 0 && (
                <div className="mt-2 border border-gray-200 rounded max-h-32 overflow-y-auto">
                  {studentSearchResults.map((s: any) => (
                    <button
                      key={s.enrollmentId || s.id}
                      onClick={() => {
                        setSelectedEnrollmentId(s.enrollmentId || s.id);
                        setStudentSearchResults([]);
                        setFilterStudentQuery(s.name || `${s.firstName || ""} ${s.lastName || ""}`.trim());
                      }}
                      className="w-full text-left px-3 py-1.5 text-xs hover:bg-gray-100 dark:hover:bg-slate-700 border-b last:border-b-0"
                    >
                      <span className="font-medium">{s.name || `${s.firstName || ""} ${s.lastName || ""}`}</span>
                      <span className="text-gray-500 ml-2">({s.admissionNo})</span>
                      {s.className && <span className="text-gray-400 ml-2">- {s.className}</span>}
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Fetch Button */}
          <div>
            <button
              onClick={fetchReport}
              disabled={loading}
              className="w-full px-4 py-1.5 bg-primary-600 text-white rounded text-sm font-medium hover:bg-primary-700 disabled:opacity-50 transition-colors"
            >
              {loading ? "Loading..." : "Fetch"}
            </button>
          </div>
        </div>
      </div>
    );
  };

  // ─── Render Data Table ─────────────────────────────────────────
  const renderTable = () => {
    if (loading) {
      return (
        <div className="flex items-center justify-center py-20">
          <div className="w-6 h-6 border-2 border-primary-500 border-t-transparent rounded-full animate-spin" />
          <span className="ml-3 text-gray-500">Loading report...</span>
        </div>
      );
    }

    if (!data) {
      return (
        <div className="text-center py-20 text-gray-400">
          <FiFileText className="w-12 h-12 mx-auto mb-3 opacity-50" />
          <p>Select filters and click "Fetch" to load report</p>
        </div>
      );
    }

    const records = data.records || data.entries || [];

    if (records.length === 0) {
      return (
        <div className="text-center py-20 text-gray-400">
          <p>No records found for the selected filters</p>
          {data.message && <p className="text-xs mt-2">{data.message}</p>}
        </div>
      );
    }

    const s: any = data.summary || {};
    return (
      <div className="overflow-x-auto">
        {currentReport.id === "daily-collection" && (
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 p-3 border-b border-gray-200 dark:border-slate-600">
            {[
              { l: "Students Paid", v: String(s.totalStudents ?? records.length), c: "text-indigo-600" },
              { l: "Receipts", v: String(s.totalReceipts ?? 0), c: "text-slate-700 dark:text-slate-200" },
              { l: "Total Collection", v: `₹${formatCurrency(Number(s.totalAmount) || 0)}`, c: "text-emerald-600" },
              { l: "Cash", v: `₹${formatCurrency(Number(s.totalCash) || 0)}`, c: "text-green-600" },
              { l: "Online / UPI", v: `₹${formatCurrency(Number(s.totalOnline) || 0)}`, c: "text-blue-600" },
            ].map((k) => (
              <div key={k.l} className="rounded-lg border border-gray-200 dark:border-slate-600 bg-white dark:bg-slate-800 p-2.5 text-center">
                <p className="text-[11px] text-gray-500">{k.l}</p>
                <p className={`text-lg font-bold ${k.c}`}>{k.v}</p>
              </div>
            ))}
          </div>
        )}
        <table className="w-full text-sm border-collapse">
          <thead>
            <tr className="bg-gray-50 dark:bg-slate-700 border-b border-gray-200 dark:border-slate-600">
              {currentReport.columns.map((col) => (
                <th
                  key={col.key}
                  className={`px-3 py-2.5 font-semibold text-gray-600 dark:text-gray-300 text-${col.align || "left"} text-xs whitespace-nowrap`}
                >
                  {col.label}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-100 dark:divide-slate-700">
            {records.map((row: any, idx: number) => (
              <tr key={idx} className="hover:bg-gray-50 dark:hover:bg-slate-700/50 transition-colors">
                {currentReport.columns.map((col) => (
                  <td
                    key={col.key}
                    className={`px-3 py-2 text-${col.align || "left"} text-xs whitespace-nowrap`}
                  >
                    {col.key === "status" ? (
                      <span
                        className={`inline-flex px-2 py-0.5 rounded-full text-xs font-medium ${
                          row[col.key] === "PAID"
                            ? "bg-green-100 text-green-700 dark:bg-green-900/30 dark:text-green-400"
                            : row[col.key] === "PARTIAL"
                            ? "bg-orange-100 text-orange-700 dark:bg-orange-900/30 dark:text-orange-400"
                            : row[col.key] === "OVERDUE"
                            ? "bg-red-100 text-red-700 dark:bg-red-900/30 dark:text-red-400"
                            : "bg-yellow-100 text-yellow-700 dark:bg-yellow-900/30 dark:text-yellow-400"
                        }`}
                      >
                        {row[col.key]}
                      </span>
                    ) : (
                      formatCellValue(row[col.key], col.format)
                    )}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>

        {/* Summary Bar */}
        {data.summary && (
          <div className="px-4 py-3 bg-gray-50 dark:bg-slate-700 border-t border-gray-200 dark:border-slate-600">
            <div className="flex flex-wrap gap-4 text-xs">
              {Object.entries(data.summary).map(([key, value]) => {
                const label = key.replace(/([A-Z])/g, " $1").replace(/^./, (s) => s.toUpperCase());
                const isCount = /students|receipts|defaulters|heads|categories|classes|concessions|scholarships|refunds|adjustments/i.test(key);
                const formatted = typeof value === "number" && !isCount && /amount|total|cash|online|paid|fee|pending|collected|balance|discount|demand|charged|advance/i.test(key)
                  ? `₹${formatCurrency(value as number)}`
                  : value;
                return (
                  <span key={key} className="text-gray-600 dark:text-gray-300">
                    <strong>{label}:</strong> {String(formatted)}
                  </span>
                );
              })}
            </div>
          </div>
        )}

        {/* Student info for Student Ledger */}
        {data.student && (
          <div className="px-4 py-2 bg-blue-50 dark:bg-blue-900/20 border-t text-xs">
            <strong>Student:</strong> {data.student.name} | <strong>Adm No:</strong> {data.student.admissionNo} | <strong>Class:</strong> {data.student.class} | <strong>Father:</strong> {data.student.fatherName}
          </div>
        )}
      </div>
    );
  };

  // ─── RENDER ────────────────────────────────────────────────────
  // Same look as Teacher Reports: themed category cards, one row per report.
  const CAT_THEME: Record<string, { head: string; border: string; icon: string; chip: string; badge: string }> = {
    emerald: { head: "bg-emerald-50 dark:bg-emerald-500/10", border: "border-emerald-200 dark:border-emerald-500/30", icon: "text-emerald-600 dark:text-emerald-400", chip: "bg-emerald-100 dark:bg-emerald-500/15", badge: "bg-emerald-100 text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-300" },
    red: { head: "bg-rose-50 dark:bg-rose-500/10", border: "border-rose-200 dark:border-rose-500/30", icon: "text-rose-600 dark:text-rose-400", chip: "bg-rose-100 dark:bg-rose-500/15", badge: "bg-rose-100 text-rose-700 dark:bg-rose-500/20 dark:text-rose-300" },
    amber: { head: "bg-orange-50 dark:bg-orange-500/10", border: "border-orange-200 dark:border-orange-500/30", icon: "text-orange-600 dark:text-orange-400", chip: "bg-orange-100 dark:bg-orange-500/15", badge: "bg-orange-100 text-orange-700 dark:bg-orange-500/20 dark:text-orange-300" },
    blue: { head: "bg-blue-50 dark:bg-blue-500/10", border: "border-blue-200 dark:border-blue-500/30", icon: "text-blue-600 dark:text-blue-400", chip: "bg-blue-100 dark:bg-blue-500/15", badge: "bg-blue-100 text-blue-700 dark:bg-blue-500/20 dark:text-blue-300" },
    purple: { head: "bg-violet-50 dark:bg-violet-500/10", border: "border-violet-200 dark:border-violet-500/30", icon: "text-violet-600 dark:text-violet-400", chip: "bg-violet-100 dark:bg-violet-500/15", badge: "bg-violet-100 text-violet-700 dark:bg-violet-500/20 dark:text-violet-300" },
    slate: { head: "bg-slate-50 dark:bg-slate-500/10", border: "border-slate-200 dark:border-slate-500/30", icon: "text-slate-600 dark:text-slate-300", chip: "bg-slate-100 dark:bg-slate-500/15", badge: "bg-slate-100 text-slate-700 dark:bg-slate-500/20 dark:text-slate-300" },
  };
  const CATEGORY_COLORS: Record<string, string> = {
    collection: "emerald", outstanding: "red", module: "amber", register: "blue", books: "purple", other: "slate",
  };
  const REPORT_HINT: Record<string, string> = {
    "daily-collection": "Day's receipts, student-wise",
    "monthly-collection": "Month-wise collection",
    "head-wise": "Tuition, transport… wise",
    "category-wise": "Student category wise",
    "pending": "Fees still to be paid",
    "defaulter": "Students with overdue fees",
    "fine": "Late fine charged",
    "concession": "Discounts given",
    "scholarship": "Scholarship students",
    "transport": "Transport fee status",
    "hostel": "Hostel fee status",
    "exam": "Exam fee status",
    "collection-register": "Full collection register",
    "receipt-register": "All receipts issued",
    "student-ledger": "One student's account",
    "class-ledger": "Class-wise ledger",
    "class-wise-summary": "Fee, paid, due per class",
    "cash-book": "Cash in / out",
    "bank-book": "Bank / online in / out",
    "advance-balance": "Advance paid by students",
    "refund": "Refunds given",
    "adjustment": "Adjustments made",
  };
  const q = catalogSearch.trim().toLowerCase();
  const visibleReports = REPORTS.filter((r) => !q || r.name.toLowerCase().includes(q) || (REPORT_HINT[r.id] || "").toLowerCase().includes(q));

  const hasData = !!(data?.records?.length || data?.entries?.length);
  const count = data?.records?.length ?? data?.entries?.length;

  return (
    <div className="p-3 md:p-4 bg-gray-50 dark:bg-gray-900 min-h-screen space-y-3">
      {/* ─── HEADER ─── */}
      {!selectedReport ? (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="min-w-0">
            <h1 className="text-xl md:text-2xl font-bold text-gray-800 dark:text-gray-100 flex items-center gap-2">
              <FiFileText className="w-6 h-6 text-indigo-600" /> Fee Reports
            </h1>
            <p className="text-xs md:text-sm text-gray-500 dark:text-gray-400">Pick a report → set filters → Print / Export</p>
          </div>
          <div className="flex items-center gap-2 w-full sm:w-auto">
            <div className="relative flex-1 sm:w-72">
              <FiSearch className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
              <input value={catalogSearch} onChange={(e) => setCatalogSearch(e.target.value)} placeholder="Search reports (e.g. daily, ledger)…"
                className="w-full pl-9 pr-3 py-2 border border-gray-200 dark:border-gray-700 rounded-xl bg-white dark:bg-gray-800 text-sm text-gray-700 dark:text-gray-200 placeholder-gray-400 focus:ring-2 focus:ring-indigo-500 focus:outline-none" />
            </div>
            <button onClick={() => navigate("/fees/dashboard")}
              className="flex-none px-3 py-2 border border-gray-200 dark:border-gray-700 rounded-lg text-gray-600 dark:text-gray-300 hover:bg-white dark:hover:bg-gray-800 text-sm flex items-center gap-1">
              <FiArrowLeft className="w-4 h-4" /> <span className="hidden sm:inline">Fee Dashboard</span><span className="sm:hidden">Back</span>
            </button>
          </div>
        </div>
      ) : (
        <div className="bg-white dark:bg-gray-800 rounded-xl shadow-sm border border-gray-100 dark:border-gray-700 flex flex-wrap items-center justify-between gap-2 px-3 md:px-4 py-2.5">
          <div className="flex items-center gap-2 min-w-0">
            <button onClick={closeReport} className="flex-none p-1.5 rounded-lg hover:bg-gray-100 dark:hover:bg-gray-700 text-gray-500" title="All reports"><FiArrowLeft className="w-4 h-4" /></button>
            <span className="text-indigo-500 flex-none">{currentReport.icon}</span>
            <div className="min-w-0">
              <h2 className="text-base font-bold text-gray-800 dark:text-gray-100 truncate">{currentReport.name}</h2>
              <p className="text-[11px] text-gray-400 dark:text-gray-500 truncate">
                {count !== undefined ? `${count} ${data?.records ? "record" : "entr"}${data?.records ? (count !== 1 ? "s" : "") : (count !== 1 ? "ies" : "y")} found` : REPORT_HINT[currentReport.id] || "Set filters to view"}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-1.5">
            <button onClick={handlePrint} disabled={!hasData} className="px-2.5 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-medium flex items-center gap-1 disabled:opacity-40">
              <FiPrinter className="w-3.5 h-3.5" /> Print
            </button>
            <button onClick={exportCSV} disabled={!hasData} className="px-2.5 py-1.5 rounded-lg border border-green-200 dark:border-green-700 bg-green-50 dark:bg-green-900/30 text-green-700 dark:text-green-400 text-xs font-medium flex items-center gap-1 disabled:opacity-40">
              <FiDownload className="w-3.5 h-3.5" /> Excel
            </button>
          </div>
        </div>
      )}

      {/* ─── REPORT CATALOG ─── */}
      {!selectedReport && (
        visibleReports.length === 0 ? (
          <p className="py-10 text-center text-sm text-gray-500 dark:text-gray-400">No report found for "{catalogSearch}"</p>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-2.5 items-start">
            {REPORT_CATEGORIES.map((cat) => {
              const list = visibleReports.filter((r) => r.category === cat.id);
              if (!list.length) return null;
              const th = CAT_THEME[CATEGORY_COLORS[cat.id] || "slate"];
              return (
                <div key={cat.id} className={`rounded-xl border ${th.border} bg-white dark:bg-gray-800 shadow-sm overflow-hidden`}>
                  <div className={`flex items-center justify-between gap-2 px-3 py-2 border-b ${th.border} ${th.head}`}>
                    <div className="flex items-center gap-2 min-w-0">
                      <span className={`flex-none ${th.icon}`}>{cat.icon}</span>
                      <h2 className="text-[14px] font-bold text-gray-900 dark:text-white truncate">{cat.name}</h2>
                    </div>
                    <span className={`flex-none text-[11px] font-bold min-w-[20px] h-[20px] px-1.5 rounded-full inline-flex items-center justify-center ${th.badge}`}>{list.length}</span>
                  </div>
                  <div className="p-1 space-y-px">
                    {list.map((r) => (
                      <button key={r.id} onClick={() => openReport(r.id)} title={REPORT_HINT[r.id] || r.name}
                        className="w-full flex items-center gap-2 px-2 py-1.5 rounded-lg text-left hover:bg-gray-50 dark:hover:bg-gray-700/60 active:bg-gray-100 group">
                        <span className={`w-7 h-7 flex-none rounded-lg flex items-center justify-center ${th.chip} ${th.icon}`}>{r.icon}</span>
                        <span className="flex-1 min-w-0">
                          <span className="block text-[13px] font-semibold text-gray-800 dark:text-gray-100 leading-tight truncate">{r.name}</span>
                          <span className="block text-[11px] text-gray-500 dark:text-gray-400 leading-snug truncate">{REPORT_HINT[r.id] || ""}</span>
                        </span>
                        <FiChevronRight className="w-4 h-4 flex-none text-gray-300 group-hover:text-indigo-500" />
                      </button>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
        )
      )}

      {/* ─── FILTERS + TABLE ─── */}
      {selectedReport && (
        <div>
          {renderFilters()}
          <div className="bg-white dark:bg-slate-800 rounded-lg shadow-sm border border-gray-200 dark:border-slate-700 overflow-hidden">
            {renderTable()}
          </div>
        </div>
      )}
    </div>
  );
};

export default FeeReportsPage;
