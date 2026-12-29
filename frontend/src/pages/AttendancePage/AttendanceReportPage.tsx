import { escapeHtml as esc } from "../../utils/printHelper";

import { useState, useEffect, useMemo } from "react";
import { useSearchParams } from "react-router-dom";
import axios from "axios";
import { getPrintSignatureHTML } from "../../components/PrintSignature";
import { API_BASE_URL } from "../../config/api";
import { toast } from "react-hot-toast";
import {
  Users, UserCheck, UserX, Clock, Search, Printer, Download, Eye,
  Calendar, CalendarDays, ArrowLeft, BarChart3, AlertTriangle, Award,
  Layers, Building2, Shield, ClipboardList, FileText, Percent,
  Timer, BookOpen, ListOrdered, Hash, TrendingUp, Zap
} from "lucide-react";

const API = `${API_BASE_URL}/api`;

// ═══════════════════════════════════════════════════════════════════════════
// TYPES
// ═══════════════════════════════════════════════════════════════════════════

interface ClassOption { id: string; name: string; }
interface SectionOption { id: string; name: string; }
interface ReportType { id: string; icon: any; title: string; description: string; category: string; }
interface ReportCategory { id: string; label: string; icon: any; color: string; }
interface TenantInfo { name?: string; address?: string; phone?: string; email?: string; logoUrl?: string; }

// ═══════════════════════════════════════════════════════════════════════════
// REPORT CATEGORIES
// ═══════════════════════════════════════════════════════════════════════════

const REPORT_CATEGORIES: ReportCategory[] = [
  { id: "daily", label: "Daily Reports", icon: CalendarDays, color: "blue" },
  { id: "monthly", label: "Monthly Reports", icon: Calendar, color: "purple" },
  { id: "yearly", label: "Yearly Reports", icon: TrendingUp, color: "teal" },
  { id: "summary", label: "Summary Reports", icon: BarChart3, color: "green" },
  { id: "special", label: "Special Reports", icon: AlertTriangle, color: "orange" },
];

const KPI_STYLE: Record<string, { bg: string; icon: string; text: string }> = {
  blue: { bg: "from-sky-50 to-blue-100 border-blue-200 dark:from-blue-500/10 dark:to-gray-800 dark:border-blue-500/30", icon: "bg-blue-100 text-blue-600 dark:bg-blue-500/20 dark:text-blue-300", text: "text-blue-700 dark:text-blue-300" },
  green: { bg: "from-emerald-50 to-green-100 border-green-200 dark:from-green-500/10 dark:to-gray-800 dark:border-green-500/30", icon: "bg-green-100 text-green-600 dark:bg-green-500/20 dark:text-green-300", text: "text-green-700 dark:text-green-300" },
  red: { bg: "from-rose-50 to-red-100 border-red-200 dark:from-red-500/10 dark:to-gray-800 dark:border-red-500/30", icon: "bg-red-100 text-red-600 dark:bg-red-500/20 dark:text-red-300", text: "text-red-700 dark:text-red-300" },
  amber: { bg: "from-amber-50 to-orange-100 border-amber-200 dark:from-amber-500/10 dark:to-gray-800 dark:border-amber-500/30", icon: "bg-amber-100 text-amber-600 dark:bg-amber-500/20 dark:text-amber-300", text: "text-amber-700 dark:text-amber-300" },
  purple: { bg: "from-violet-50 to-purple-100 border-purple-200 dark:from-purple-500/10 dark:to-gray-800 dark:border-purple-500/30", icon: "bg-purple-100 text-purple-600 dark:bg-purple-500/20 dark:text-purple-300", text: "text-purple-700 dark:text-purple-300" },
  teal: { bg: "from-teal-50 to-cyan-100 border-teal-200 dark:from-teal-500/10 dark:to-gray-800 dark:border-teal-500/30", icon: "bg-teal-100 text-teal-600 dark:bg-teal-500/20 dark:text-teal-300", text: "text-teal-700 dark:text-teal-300" },
};

const CAT_STYLE: Record<string, { border: string; head: string; text: string; badge: string; item: string; chip: string }> = {
  blue: { border: "border-blue-200 dark:border-blue-900", head: "bg-gradient-to-r from-sky-50 to-white dark:from-blue-900/50 dark:to-gray-800 border-blue-200 dark:border-blue-900", text: "text-blue-600 dark:text-blue-400", badge: "bg-blue-100 text-blue-700 dark:bg-blue-900/50 dark:text-blue-300", item: "hover:bg-blue-50 dark:hover:bg-blue-950/40", chip: "bg-blue-100 dark:bg-blue-500/20 [&>svg]:!text-blue-600 dark:[&>svg]:!text-blue-300" },
  purple: { border: "border-purple-200 dark:border-purple-900", head: "bg-gradient-to-r from-violet-50 to-white dark:from-purple-900/50 dark:to-gray-800 border-purple-200 dark:border-purple-900", text: "text-purple-600 dark:text-purple-400", badge: "bg-purple-100 text-purple-700 dark:bg-purple-900/50 dark:text-purple-300", item: "hover:bg-purple-50 dark:hover:bg-purple-950/40", chip: "bg-purple-100 dark:bg-purple-500/20 [&>svg]:!text-purple-600 dark:[&>svg]:!text-purple-300" },
  teal: { border: "border-teal-200 dark:border-teal-900", head: "bg-gradient-to-r from-teal-50 to-white dark:from-teal-900/50 dark:to-gray-800 border-teal-200 dark:border-teal-900", text: "text-teal-600 dark:text-teal-400", badge: "bg-teal-100 text-teal-700 dark:bg-teal-900/50 dark:text-teal-300", item: "hover:bg-teal-50 dark:hover:bg-teal-950/40", chip: "bg-teal-100 dark:bg-teal-500/20 [&>svg]:!text-teal-600 dark:[&>svg]:!text-teal-300" },
  green: { border: "border-green-200 dark:border-green-900", head: "bg-gradient-to-r from-green-50 to-white dark:from-green-900/50 dark:to-gray-800 border-green-200 dark:border-green-900", text: "text-green-600 dark:text-green-400", badge: "bg-green-100 text-green-700 dark:bg-green-900/50 dark:text-green-300", item: "hover:bg-green-50 dark:hover:bg-green-950/40", chip: "bg-green-100 dark:bg-green-500/20 [&>svg]:!text-green-600 dark:[&>svg]:!text-green-300" },
  orange: { border: "border-orange-200 dark:border-orange-900", head: "bg-gradient-to-r from-orange-50 to-white dark:from-orange-900/50 dark:to-gray-800 border-orange-200 dark:border-orange-900", text: "text-orange-600 dark:text-orange-400", badge: "bg-orange-100 text-orange-700 dark:bg-orange-900/50 dark:text-orange-300", item: "hover:bg-orange-50 dark:hover:bg-orange-950/40", chip: "bg-orange-100 dark:bg-orange-500/20 [&>svg]:!text-orange-600 dark:[&>svg]:!text-orange-300" },
};

// ═══════════════════════════════════════════════════════════════════════════
// REPORT TYPE DEFINITIONS
// ═══════════════════════════════════════════════════════════════════════════

const REPORT_TYPES: ReportType[] = [
  // ─── Daily Reports ────────────────────────────────────
  { id: "daily-attendance", icon: CalendarDays, title: "Daily Attendance", description: "Attendance for a specific date", category: "daily" },
  { id: "datewise-attendance", icon: Calendar, title: "Date-wise Attendance", description: "Detailed date-wise attendance", category: "daily" },
  { id: "period-wise", icon: Timer, title: "Period-wise Attendance", description: "Attendance by period/slot", category: "daily" },

  // ─── Monthly Reports ──────────────────────────────────
  { id: "monthly-attendance", icon: Calendar, title: "Monthly Attendance", description: "Month-wise attendance register", category: "monthly" },
  { id: "monthly-summary", icon: BarChart3, title: "Monthly Summary", description: "Monthly attendance summary", category: "monthly" },

  // ─── Yearly Reports ───────────────────────────────────
  { id: "yearly-attendance", icon: TrendingUp, title: "Yearly Attendance", description: "Year-wise attendance register", category: "yearly" },
  { id: "annual-summary", icon: BookOpen, title: "Annual Summary", description: "Annual attendance overview", category: "yearly" },

  // ─── Summary Reports ──────────────────────────────────
  { id: "class-summary", icon: Layers, title: "Class Summary", description: "Class-wise attendance summary", category: "summary" },
  { id: "section-summary", icon: ListOrdered, title: "Section Summary", description: "Section-wise attendance summary", category: "summary" },
  { id: "school-summary", icon: Building2, title: "School Attendance Summary", description: "Whole school attendance report", category: "summary" },

  // ─── Special Reports ──────────────────────────────────
  { id: "absent-students", icon: UserX, title: "Absent Students", description: "List of absent students", category: "special" },
  { id: "late-students", icon: Clock, title: "Late Students", description: "Students with late entry", category: "special" },
  { id: "leave-report", icon: FileText, title: "Leave Report", description: "Students on approved leave", category: "special" },
  { id: "low-attendance", icon: AlertTriangle, title: "Low Attendance (<75%)", description: "Students below 75% attendance", category: "special" },
  { id: "perfect-attendance", icon: Award, title: "Perfect Attendance", description: "Students with 100% attendance", category: "special" },
];

// ═══════════════════════════════════════════════════════════════════════════
// QUICK REPORT BUTTONS
// ═══════════════════════════════════════════════════════════════════════════

// (Quick report buttons removed — they repeated reports already in the boxes below)

// ═══════════════════════════════════════════════════════════════════════════
// MAIN COMPONENT
// ═══════════════════════════════════════════════════════════════════════════

const AttendanceReportPage = () => {
  const [searchParams] = useSearchParams();

  // ─── State ─────────────────────────────────────────────
  const [classes, setClasses] = useState<ClassOption[]>([]);
  const [sections, setSections] = useState<SectionOption[]>([]);
  const [selectedClass, setSelectedClass] = useState("");
  const [selectedSection, setSelectedSection] = useState("");
  const [selectedMonth, setSelectedMonth] = useState(new Date().getMonth() + 1);
  const [selectedYear, setSelectedYear] = useState(new Date().getFullYear());
  const [selectedDate, setSelectedDate] = useState(new Date(Date.now() + 5.5 * 3600000).toISOString().split("T")[0]); // IST today
  const [loading, setLoading] = useState(false);
  const [reportData, setReportData] = useState<any>(null);
  const [generated, setGenerated] = useState(false);

  // ─── Report UI State ───────────────────────────────────
  const [selectedReport, setSelectedReport] = useState("");
  const [showFilterPanel, setShowFilterPanel] = useState(false);
  const [searchQuery] = useState(""); // search box removed (15 reports fit on one screen)

  // ─── Summary Data ──────────────────────────────────────
  const [summaryData, setSummaryData] = useState({
    totalStudents: 0, presentToday: 0, absentToday: 0, lateEntry: 0, attendancePercent: 0, leaveStudents: 0,
  });

  // ─── Tenant & User ─────────────────────────────────────
  const tenant: TenantInfo = useMemo(() => {
    try { return JSON.parse(localStorage.getItem("tenant") || "{}"); } catch { return {}; }
  }, []);
  const user = useMemo(() => {
    try { return JSON.parse(localStorage.getItem("user") || "{}"); } catch { return {}; }
  }, []);

  // ─── Fetch Classes ─────────────────────────────────────
  useEffect(() => {
    const fetchClasses = async () => {
      try {
        const res = await axios.get(`${API}/class`);
        setClasses(res.data.data || []);
      } catch (err) { console.error("Error fetching classes:", err); }
    };
    fetchClasses();
    fetchSummary();
  }, []);

  // ─── Fetch Sections ────────────────────────────────────
  useEffect(() => {
    if (selectedClass) {
      const fetchSections = async () => {
        try {
          const res = await axios.get(`${API}/section?classId=${selectedClass}`);
          setSections(res.data.data || []);
        } catch (err) { console.error("Error fetching sections:", err); }
      };
      fetchSections();
      setSelectedSection("");
    } else {
      setSections([]);
    }
  }, [selectedClass]);

  // ─── Fetch Summary (Today's dashboard) ─────────────────
  const fetchSummary = async () => {
    try {
      // ⚡ FIX: Use attendance dashboard API which has correct today's data
      // Fetch today's live attendance + academic year
      const [academicRes, studentsRes] = await Promise.allSettled([
        axios.get(`${API}/academic`),
        axios.get(`${API}/students`, { params: { limit: 1 } }),
      ]);

      // Get total students count
      let totalFromStudents = 0;
      if (studentsRes.status === "fulfilled") {
        const sData = studentsRes.value.data;
        totalFromStudents = sData?.total || sData?.data?.total || sData?.data?.students?.length || sData?.data?.length || 0;
      }

      // Get current academic year
      let academicYearId = "";
      if (academicRes.status === "fulfilled") {
        const years = academicRes.value.data?.data || [];
        const picked = localStorage.getItem("selectedAcademicYearId");
        const current = years.find((y: any) => y.id === picked) || years.find((y: any) => y.isCurrent);
        if (current) academicYearId = current.id;
      }

      // ⚡ Fetch today's live attendance from dashboard API
      if (academicYearId) {
        const dashRes = await axios.get(`${API}/attendance/dashboard`, {
          params: { academicYearId },
        });
        const d = dashRes.data;
        const total = d.totalStudents || totalFromStudents || 0;
        const present = d.presentToday || 0;
        const absent = d.absentToday || 0;
        const late = d.lateToday || 0;
        const leave = d.onLeave || 0;
        // Today's % (present ÷ marked today). Old value was the whole-session % shown as if it were today.
        const pct = d.todayPercentage ?? 0;

        setSummaryData({ totalStudents: total, presentToday: present, absentToday: absent, lateEntry: late, attendancePercent: pct, leaveStudents: leave });
      } else {
        setSummaryData({
          totalStudents: totalFromStudents, presentToday: 0, absentToday: 0, lateEntry: 0, attendancePercent: 0, leaveStudents: 0,
        });
      }
    } catch (err) {
      console.error("Failed to fetch summary:", err);
    }
  };

  // ─── URL tab param backward compatibility ──────────────
  useEffect(() => {
    const tab = searchParams.get("tab");
    if (tab) {
      const mapping: Record<string, string> = {
        monthly: "monthly-attendance",
        datewise: "datewise-attendance",
        yearly: "yearly-attendance",
        classwise: "class-summary",
        school: "school-summary",
      };
      const id = mapping[tab] || (REPORT_TYPES.some(x => x.id === tab) ? tab : "");
      if (id) {
        handleReportSelect(id);
        const cls = searchParams.get("classId");
        if (cls) setSelectedClass(cls);
        const dt = searchParams.get("date");
        if (dt) setSelectedDate(dt);
      }
    }
  }, [searchParams]);

  // ─── Filter Reports by Search ──────────────────────────
  const filteredReports = useMemo(() => {
    if (!searchQuery.trim()) return REPORT_TYPES;
    const q = searchQuery.toLowerCase();
    return REPORT_TYPES.filter(
      r => r.title.toLowerCase().includes(q) || r.description.toLowerCase().includes(q) || r.category.toLowerCase().includes(q)
    );
  }, [searchQuery]);

  // ─── Group Reports by Category ─────────────────────────
  const groupedReports = useMemo(() => {
    const groups: Record<string, ReportType[]> = {};
    for (const cat of REPORT_CATEGORIES) {
      groups[cat.id] = filteredReports.filter(r => r.category === cat.id);
    }
    return groups;
  }, [filteredReports]);

  // ─── Handle Report Select ──────────────────────────────
  const handleReportSelect = (reportId: string) => {
    setSelectedReport(reportId);
    setShowFilterPanel(true);
    setGenerated(false);
    setReportData(null);
  };

  // ─── Get Relevant Filters ──────────────────────────────
  const getRelevantFilters = (reportId: string): string[] => {
    const dailyReports = ["daily-attendance", "datewise-attendance", "period-wise", "absent-students", "late-students", "leave-report"];
    const monthlyReports = ["monthly-attendance", "monthly-summary"];
    const yearlyReports = ["yearly-attendance", "annual-summary"];
    const summaryReports = ["class-summary", "section-summary", "school-summary"];
    const specialReports = ["low-attendance", "perfect-attendance"];

    if (dailyReports.includes(reportId)) return ["date", "class", "section"];
    if (monthlyReports.includes(reportId)) return ["month", "year", "class", "section"];
    if (yearlyReports.includes(reportId)) return ["year", "class", "section"];
    if (summaryReports.includes(reportId)) return ["month", "year", "class"];
    if (specialReports.includes(reportId)) return ["month", "year", "class", "section"];
    return ["class", "section"];
  };

  // ─── Get Report Title ──────────────────────────────────
  const getReportTitle = (): string => {
    return REPORT_TYPES.find(r => r.id === selectedReport)?.title || "Attendance Report";
  };

  // ─── Get Subtitle ──────────────────────────────────────
  const getSubtitle = (): string => {
    const cls = classes.find(c => c.id === selectedClass)?.name || "All Classes";
    const sec = sections.find(s => s.id === selectedSection)?.name || "";
    const monthNames = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
    if (getRelevantFilters(selectedReport).includes("date")) return `Date: ${selectedDate} | ${cls} ${sec}`;
    if (getRelevantFilters(selectedReport).includes("month")) return `${monthNames[selectedMonth - 1]} ${selectedYear} | ${cls} ${sec}`;
    return `${selectedYear} | ${cls} ${sec}`;
  };

  // ═══════════════════════════════════════════════════════════════════════
  // GENERATE REPORT
  // ═══════════════════════════════════════════════════════════════════════

  const handleGenerate = async () => {
    // School summary doesn't need class/section
    const schoolReports = ["school-summary"];
    if (!schoolReports.includes(selectedReport) && !selectedClass) {
      toast.error("Please select a class");
      return;
    }

    setLoading(true);
    setGenerated(false);
    setReportData(null);

    try {
      let res;
      const dailyReports = ["daily-attendance", "datewise-attendance", "period-wise", "absent-students", "late-students", "leave-report"];
      const monthlyReports = ["monthly-attendance", "monthly-summary"];
      const yearlyReports = ["yearly-attendance", "annual-summary"];
      const summaryReports = ["class-summary", "section-summary"];

      if (dailyReports.includes(selectedReport)) {
        res = await axios.get(`${API}/attendance/report/datewise`, {
          params: { classId: selectedClass, sectionId: selectedSection, date: selectedDate },
        });
      } else if (monthlyReports.includes(selectedReport)) {
        res = await axios.get(`${API}/attendance/report/monthly`, {
          params: { classId: selectedClass, sectionId: selectedSection, month: selectedMonth, year: selectedYear },
        });
      } else if (yearlyReports.includes(selectedReport)) {
        res = await axios.get(`${API}/attendance/report/yearly`, {
          params: { classId: selectedClass, sectionId: selectedSection, year: selectedYear },
        });
      } else if (summaryReports.includes(selectedReport)) {
        res = await axios.get(`${API}/attendance/report/classwise`, {
          params: { classId: selectedClass, sectionId: selectedSection, month: selectedMonth, year: selectedYear },
        });
      } else if (selectedReport === "school-summary") {
        res = await axios.get(`${API}/attendance/report/school`, {
          params: { month: selectedMonth, year: selectedYear },
        });
      } else {
        // Default fallback
        res = await axios.get(`${API}/attendance/report/datewise`, {
          params: { classId: selectedClass, sectionId: selectedSection, date: selectedDate },
        });
      }

      const data = res?.data?.data || res?.data;

      // Client-side filtering for special reports
      if (selectedReport === "absent-students" && data) {
        const students = Array.isArray(data) ? data : data.students || [];
        setReportData(students.filter((s: any) => (s.status || "").toUpperCase() === "ABSENT" || s.status === "A"));
      } else if (selectedReport === "late-students" && data) {
        const students = Array.isArray(data) ? data : data.students || [];
        setReportData(students.filter((s: any) => (s.status || "").toUpperCase() === "LATE" || s.status === "Lt" || s.isLate));
      } else if (selectedReport === "leave-report" && data) {
        const students = Array.isArray(data) ? data : data.students || [];
        setReportData(students.filter((s: any) => (s.status || "").toUpperCase() === "LEAVE" || s.status === "L"));
      } else if (selectedReport === "low-attendance" && Array.isArray(data)) {
        setReportData(data.filter((s: any) => (s.percentage || s.attendancePercent || 100) < 75));
      } else if (selectedReport === "perfect-attendance" && Array.isArray(data)) {
        setReportData(data.filter((s: any) => (s.percentage || s.attendancePercent || 0) === 100));
      } else {
        setReportData(data);
      }

      setGenerated(true);
      toast.success("Report generated successfully");
    } catch (err: any) {
      console.error("Error generating report:", err);
      toast.error(err?.response?.data?.message || "Error generating report");
    } finally {
      setLoading(false);
    }
  };

  // ═══════════════════════════════════════════════════════════════════════
  // RENDER TABLE
  // ═══════════════════════════════════════════════════════════════════════

  const renderTable = () => {
    if (!reportData) return <div className="p-8 text-center text-gray-400">No data to display</div>;

    // ─── MONTHLY REGISTER FORMAT ───
    const isMonthlyRegister = reportData.daysInMonth && reportData.students && reportData.students[0]?.days;
    if (isMonthlyRegister) {
      const { daysInMonth, students, dailyTotals } = reportData;
      return (
        <div className="overflow-x-auto">
          <table className="w-full text-[10px] border-collapse border border-gray-300 dark:border-gray-600">
            <thead className="bg-gray-100 dark:bg-gray-700">
              <tr>
                <th className="border border-gray-300 dark:border-gray-600 px-1 py-1.5 text-center font-semibold w-8">#</th>
                <th className="border border-gray-300 dark:border-gray-600 px-1.5 py-1.5 text-left font-semibold min-w-[100px]">Student Name</th>
                <th className="border border-gray-300 dark:border-gray-600 px-1.5 py-1.5 text-left font-semibold min-w-[90px]">Father Name</th>
                <th className="border border-gray-300 dark:border-gray-600 px-1 py-1.5 text-center font-semibold w-10">Roll</th>
                {Array.from({ length: daysInMonth }, (_, i) => (
                  <th key={i} className="border border-gray-300 dark:border-gray-600 px-0.5 py-1.5 text-center font-medium w-5">{i + 1}</th>
                ))}
                <th className="border border-gray-300 dark:border-gray-600 px-1 py-1.5 text-center font-semibold w-6 bg-green-50 dark:bg-green-900/30">P</th>
                <th className="border border-gray-300 dark:border-gray-600 px-1 py-1.5 text-center font-semibold w-6 bg-red-50 dark:bg-red-900/30">A</th>
                <th className="border border-gray-300 dark:border-gray-600 px-1 py-1.5 text-center font-semibold w-8 bg-blue-50 dark:bg-blue-900/30">%</th>
              </tr>
            </thead>
            <tbody>
              {students.map((student: any, idx: number) => (
                <tr key={student.studentId || idx} className="hover:bg-gray-50 dark:hover:bg-gray-700/30">
                  <td className="border border-gray-300 dark:border-gray-600 px-1 py-1 text-center text-gray-500">{idx + 1}</td>
                  <td className="border border-gray-300 dark:border-gray-600 px-1.5 py-1 font-medium text-gray-800 dark:text-gray-200 whitespace-nowrap">{student.name}</td>
                  <td className="border border-gray-300 dark:border-gray-600 px-1.5 py-1 text-gray-600 dark:text-gray-300 whitespace-nowrap">{student.fatherName || ""}</td>
                  <td className="border border-gray-300 dark:border-gray-600 px-1 py-1 text-center text-gray-600 dark:text-gray-300">{student.rollNumber || idx + 1}</td>
                  {student.days.map((day: string, di: number) => (
                    <td key={di} className={`border border-gray-200 dark:border-gray-700 px-0 py-1 text-center font-medium ${
                      day === "P" ? "text-green-600 bg-green-50/50 dark:bg-green-900/20" :
                      day === "A" ? "text-red-600 bg-red-50/50 dark:bg-red-900/20" : "text-gray-300"
                    }`}>{day || "—"}</td>
                  ))}
                  <td className="border border-gray-300 dark:border-gray-600 px-1 py-1 text-center font-semibold text-green-700 bg-green-50 dark:bg-green-900/30">{student.presentDays}</td>
                  <td className="border border-gray-300 dark:border-gray-600 px-1 py-1 text-center font-semibold text-red-700 bg-red-50 dark:bg-red-900/30">{student.absentDays}</td>
                  <td className="border border-gray-300 dark:border-gray-600 px-1 py-1 text-center font-bold text-blue-700 bg-blue-50 dark:bg-blue-900/30">{student.percentage}%</td>
                </tr>
              ))}
              {/* Daily totals row */}
              {dailyTotals && (
                <tr className="bg-gray-100 dark:bg-gray-700 font-semibold">
                  <td colSpan={4} className="border border-gray-300 dark:border-gray-600 px-1.5 py-1.5 text-right text-xs">Total Present</td>
                  {dailyTotals.map((t: number, i: number) => (
                    <td key={i} className="border border-gray-300 dark:border-gray-600 px-0 py-1.5 text-center text-[9px]">{t || ""}</td>
                  ))}
                  <td colSpan={3} className="border border-gray-300 dark:border-gray-600"></td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      );
    }

    // ─── GENERIC TABLE FOR OTHER REPORTS ───
    const data = Array.isArray(reportData) ? reportData : reportData.students || reportData.records || reportData.data || [];
    if (!Array.isArray(data) || data.length === 0) {
      return <div className="p-8 text-center text-gray-400 dark:text-gray-500">No records found for the selected filters</div>;
    }

    const columns = Object.keys(data[0] || {}).filter(k => !["id", "_id", "studentId", "enrollmentId", "createdAt", "updatedAt", "isDeleted", "days"].includes(k));

    return (
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="bg-gray-50 dark:bg-gray-700/50 border-b border-gray-100 dark:border-gray-600">
            <tr>
              <th className="px-3 py-2.5 text-left text-xs font-semibold text-gray-600 dark:text-gray-300 uppercase">S.No</th>
              {columns.map((col) => (
                <th key={col} className="px-3 py-2.5 text-left text-xs font-semibold text-gray-600 dark:text-gray-300 uppercase whitespace-nowrap">
                  {col.replace(/([A-Z])/g, " $1").replace(/_/g, " ").trim()}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-50 dark:divide-gray-700/50">
            {data.map((row: any, idx: number) => (
              <tr key={idx} className="hover:bg-gray-50 dark:hover:bg-gray-700/30">
                <td className="px-3 py-2 text-gray-500 dark:text-gray-400 text-xs">{idx + 1}</td>
                {columns.map((col) => (
                  <td key={col} className="px-3 py-2 text-gray-700 dark:text-gray-200 text-xs whitespace-nowrap">
                    {col === "status" ? (
                      <span className={`px-2 py-0.5 rounded-full text-[10px] font-medium ${
                        String(row[col]).toUpperCase() === "PRESENT" ? "bg-green-100 text-green-700" :
                        String(row[col]).toUpperCase() === "ABSENT" ? "bg-red-100 text-red-700" :
                        "bg-gray-100 text-gray-600"
                      }`}>{String(row[col] || "-")}</span>
                    ) : col.includes("percent") || col === "percentage" ? (
                      `${parseFloat(row[col] || 0).toFixed(1)}%`
                    ) : (
                      String(row[col] ?? "—")
                    )}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    );
  };

  // ═══════════════════════════════════════════════════════════════════════
  // PRINT
  // ═══════════════════════════════════════════════════════════════════════

  const handlePrint = async () => {
    if (!reportData) return;
    const signatureHTML = await getPrintSignatureHTML();
    const logoUrl = tenant.logoUrl || "";
    const schoolName = tenant.name || "School Name";
    const address = tenant.address || "";
    const phone = tenant.phone || "";
    const userName = user.name || user.firstName || "Admin";
    const now = new Date();
    const dateStr = now.toLocaleDateString("en-IN", { day: "2-digit", month: "2-digit", year: "numeric" });
    const timeStr = now.toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit", hour12: true });

    // Detect monthly register format
    const isMonthlyRegister = reportData.daysInMonth && reportData.students && reportData.students[0]?.days;
    let tableHTML = "";

    if (isMonthlyRegister) {
      const { daysInMonth, students, dailyTotals } = reportData;
      const dayHeaders = Array.from({ length: daysInMonth }, (_, i) => `<th style="width:18px;text-align:center;padding:2px;font-size:8px;">${i + 1}</th>`).join("");
      const headerRow = `<tr><th style="width:25px;">S.No</th><th style="min-width:90px;">Name</th><th style="min-width:80px;">Father</th><th style="width:30px;">Roll</th>${dayHeaders}<th style="width:22px;background:#d4edda;">P</th><th style="width:22px;background:#f8d7da;">A</th><th style="width:32px;background:#cce5ff;">%</th></tr>`;

      const bodyRows = students.map((s: any, i: number) => {
        const dayCells = s.days.map((d: string) => {
          const style = d === "P" ? "color:green;font-weight:bold;" : d === "A" ? "color:red;font-weight:bold;" : "color:#ccc;";
          return `<td style="text-align:center;padding:1px;font-size:8px;${style}">${d || "\u2014"}</td>`;
        }).join("");
        return `<tr><td style="text-align:center;">${i + 1}</td><td>${esc(s.name)}</td><td>${esc(s.fatherName || "")}</td><td style="text-align:center;">${esc(s.rollNumber || i + 1)}</td>${dayCells}<td style="text-align:center;font-weight:bold;background:#d4edda;">${s.presentDays}</td><td style="text-align:center;font-weight:bold;background:#f8d7da;">${s.absentDays}</td><td style="text-align:center;font-weight:bold;background:#cce5ff;">${s.percentage}%</td></tr>`;
      }).join("");

      const totalRow = dailyTotals ? `<tr style="background:#f0f0f0;font-weight:bold;"><td colspan="4" style="text-align:right;padding:3px 6px;">Total Present</td>${dailyTotals.map((t: number) => `<td style="text-align:center;font-size:8px;">${t || ""}</td>`).join("")}<td colspan="3"></td></tr>` : "";
      tableHTML = `<table><thead>${headerRow}</thead><tbody>${bodyRows}${totalRow}</tbody></table>`;
    } else {
      const data = Array.isArray(reportData) ? reportData : reportData.students || reportData.records || reportData.data || [];
      if (!Array.isArray(data) || data.length === 0) { toast.error("No data to print"); return; }
      const columns = Object.keys(data[0] || {}).filter(k => !["id", "_id", "studentId", "enrollmentId", "createdAt", "updatedAt", "isDeleted", "days"].includes(k));
      const headerRow = `<tr><th>S.No</th>${columns.map(c => `<th>${c.replace(/([A-Z])/g, " $1").replace(/_/g, " ").trim()}</th>`).join("")}</tr>`;
      const bodyRows = data.map((row: any, i: number) => `<tr><td>${i + 1}</td>${columns.map(c => `<td>${esc(row[c] ?? "\u2014")}</td>`).join("")}</tr>`).join("");
      tableHTML = `<table><thead>${headerRow}</thead><tbody>${bodyRows}</tbody></table>`;
    }

    const html = `
      <html><head><title>${getReportTitle()}</title>
      <style>
        @page { size: landscape; margin: 8mm; }
        body { font-family: Arial, sans-serif; font-size: 10px; color: #333; }
        .header { display: flex; align-items: center; border-bottom: 2px solid #333; padding-bottom: 8px; margin-bottom: 10px; }
        .logo { width: 50px; height: 50px; object-fit: contain; margin-right: 12px; }
        .school-info { flex: 1; text-align: center; }
        .school-name { font-size: 16px; font-weight: bold; }
        .school-addr { font-size: 10px; color: #666; }
        .print-info { text-align: right; font-size: 9px; color: #666; }
        .report-title { text-align: center; font-size: 14px; font-weight: bold; margin: 10px 0 5px; }
        .report-sub { text-align: center; font-size: 10px; color: #666; margin-bottom: 10px; }
        table { width: 100%; border-collapse: collapse; margin-top: 5px; }
        th { background: #f0f0f0; border: 1px solid #ccc; padding: 3px 4px; text-align: left; font-size: 9px; text-transform: uppercase; }
        td { border: 1px solid #ddd; padding: 2px 4px; font-size: 9px; }
        tr:nth-child(even) { background: #fafafa; }
        .signature { margin-top: 30px; }
      </style></head><body>
      <div class="header">
        ${logoUrl ? `<img src="${esc(logoUrl)}" class="logo" />` : ""}
        <div class="school-info">
          <div class="school-name">${esc(schoolName)}</div>
          <div class="school-addr">${esc(address)}${phone ? " | " + esc(phone) : ""}</div>
        </div>
        <div class="print-info">
          Printed by: ${esc(userName)}<br/>Date: ${dateStr}<br/>Time: ${timeStr}
        </div>
      </div>
      <div class="report-title">${getReportTitle()}</div>
      <div class="report-sub">${getSubtitle()}</div>
      ${tableHTML}
      <div class="signature">${signatureHTML}</div>
      </body></html>
    `;

    const printWindow = window.open("", "_blank");
    if (printWindow) {
      printWindow.document.write(html);
      printWindow.document.close();
      setTimeout(() => { printWindow.print(); }, 500);
    }
  };

  // ─── Export CSV ────────────────────────────────────────
  const exportCSV = () => {
    if (!reportData) return;
    const data = Array.isArray(reportData) ? reportData : reportData.students || reportData.records || reportData.data || [];
    if (!Array.isArray(data) || data.length === 0) { toast.error("No data to export"); return; }

    const columns = Object.keys(data[0] || {}).filter(k => !["id", "_id", "studentId", "enrollmentId", "createdAt", "updatedAt", "isDeleted"].includes(k));
    const headers = ["S.No", ...columns.map(c => c.replace(/([A-Z])/g, " $1").trim())];
    const rows = data.map((row: any, i: number) => [i + 1, ...columns.map(c => row[c] ?? "")]);

    const csv = [headers.join(","), ...rows.map((r: any[]) => r.map(v => `"${v}"`).join(","))].join("\n");
    const blob = new Blob([csv], { type: "text/csv" });
    const url = window.URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${getReportTitle().replace(/\s+/g, "_")}_${new Date().toISOString().split("T")[0]}.csv`;
    a.click();
    window.URL.revokeObjectURL(url);
    toast.success("Exported successfully!");
  };

  // ═══════════════════════════════════════════════════════════════════════
  // RENDER
  // ═══════════════════════════════════════════════════════════════════════

  return (
    <div className="p-4 md:p-6 max-w-[1400px] mx-auto">
      {/* ─── Page Header ───────────────────────────────────── */}
      <div className="flex items-center justify-between mb-5">
        <div>
          <h1 className="text-xl md:text-2xl font-bold text-gray-800 dark:text-gray-100 flex items-center gap-2">
            <Calendar className="w-6 h-6 text-primary-500" /> Attendance Reports
          </h1>
          <p className="text-sm text-gray-600 dark:text-gray-300 mt-0.5">Generate, Preview & Export Attendance Reports</p>
        </div>
      </div>

      {/* ─── Summary Dashboard Cards ─────────────────────── */}
      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3 mb-6">
        {[
          { label: "Total Students", value: summaryData.totalStudents, icon: Users, color: "blue" },
          { label: "Present Today", value: summaryData.presentToday, icon: UserCheck, color: "green" },
          { label: "Absent Today", value: summaryData.absentToday, icon: UserX, color: "red" },
          { label: "Late Entry", value: summaryData.lateEntry, icon: Clock, color: "amber" },
          { label: "Today % (marked)", value: `${summaryData.attendancePercent}%`, icon: Percent, color: "purple" },
          { label: "Leave Students", value: summaryData.leaveStudents, icon: FileText, color: "teal" },
        ].map((card, idx) => {
          const k = KPI_STYLE[card.color] || KPI_STYLE.blue;
          return (
          <div key={idx} className={`relative overflow-hidden rounded-xl border p-4 shadow-sm hover:shadow-md hover:-translate-y-0.5 transition-all bg-gradient-to-br ${k.bg}`}>
            <div className="relative flex items-center justify-between mb-2">
              <span className={`w-9 h-9 rounded-lg flex items-center justify-center ${k.icon}`}><card.icon className="w-5 h-5" /></span>
              <span className="text-sm font-semibold text-gray-700 dark:text-gray-200 text-right">{card.label}</span>
            </div>
            <div className={`relative text-3xl font-bold ${k.text}`}>{card.value}</div>
          </div>
          );
        })}
      </div>

      {/* ─── Report Selection View ─────────────────────────── */}
      {!showFilterPanel && (
        <>
          {/* All reports — one box per category, side by side (no scrolling) */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5 gap-3">
            {REPORT_CATEGORIES.map((category) => {
              const reports = groupedReports[category.id] || [];
              if (reports.length === 0) return null;
              const CategoryIcon = category.icon;
              const c = CAT_STYLE[category.color] || CAT_STYLE.blue;
              return (
                <div key={category.id} className={`rounded-xl border bg-white dark:bg-gray-800 shadow-sm hover:shadow-md transition-shadow overflow-hidden ${c.border}`}>
                  <div className={`flex items-center gap-2 px-3 py-2.5 border-b ${c.head}`}>
                    <CategoryIcon className={`w-5 h-5 ${c.text}`} />
                    <h2 className="text-base font-bold text-gray-800 dark:text-gray-100">{category.label}</h2>
                    <span className={`ml-auto text-sm font-semibold px-2 py-0.5 rounded-full ${c.badge}`}>{reports.length}</span>
                  </div>
                  <div className="p-2 space-y-1.5">
                    {reports.map((report) => {
                      const ReportIcon = report.icon;
                      return (
                        <button
                          key={report.id}
                          onClick={() => handleReportSelect(report.id)}
                          title={report.description}
                          className={`w-full flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-left transition-colors ${c.item}`}
                        >
                          <span className={`w-9 h-9 flex-none rounded-lg flex items-center justify-center ${c.chip}`}>
                            <ReportIcon className="w-[18px] h-[18px] text-white" />
                          </span>
                          <span className="min-w-0">
                            <span className="block text-[15px] font-semibold text-gray-900 dark:text-gray-100 leading-snug">{report.title}</span>
                            <span className="block text-[13px] text-gray-600 dark:text-gray-300 leading-snug line-clamp-2">{report.description}</span>
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>
        </>
      )}

      {/* ─── Filter Panel & Report Output ─────────────────── */}
      {showFilterPanel && (
        <>
          {/* Back Button */}
          <div className="mb-4">
            <button
              onClick={() => { setShowFilterPanel(false); setGenerated(false); setSelectedReport(""); setReportData(null); }}
              className="px-4 py-2 text-sm text-gray-600 dark:text-gray-300 hover:text-primary-600 dark:hover:text-primary-400 flex items-center gap-1"
            >
              <ArrowLeft className="w-4 h-4" /> Back to all reports
            </button>
          </div>

          {/* Filter Panel */}
          <div className="bg-white dark:bg-gray-800 rounded-xl shadow-sm border border-gray-100 dark:border-gray-700 p-5 mb-6">
            <div className="flex items-center justify-between mb-4">
              <div>
                <h2 className="text-lg font-bold text-gray-800 dark:text-gray-100 flex items-center gap-2">
                  {(() => { const r = REPORT_TYPES.find(r => r.id === selectedReport); const Icon = r?.icon || Calendar; return <Icon className="w-5 h-5 text-primary-500" />; })()}
                  {getReportTitle()}
                </h2>
                <p className="text-xs text-gray-400 dark:text-gray-500 mt-0.5">Configure filters and generate the report</p>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
              {/* Date */}
              {getRelevantFilters(selectedReport).includes("date") && (
                <div>
                  <label className="block text-xs font-medium text-gray-500 dark:text-gray-400 mb-1">Date</label>
                  <input
                    type="date"
                    value={selectedDate}
                    onChange={(e) => setSelectedDate(e.target.value)}
                    className="w-full border border-gray-200 dark:border-gray-600 rounded-lg px-3 py-2 text-sm bg-white dark:bg-gray-700 text-gray-700 dark:text-gray-200 focus:ring-2 focus:ring-primary-500"
                  />
                </div>
              )}

              {/* Month */}
              {getRelevantFilters(selectedReport).includes("month") && (
                <div>
                  <label className="block text-xs font-medium text-gray-500 dark:text-gray-400 mb-1">Month</label>
                  <select
                    value={selectedMonth}
                    onChange={(e) => setSelectedMonth(parseInt(e.target.value))}
                    className="w-full border border-gray-200 dark:border-gray-600 rounded-lg px-3 py-2 text-sm bg-white dark:bg-gray-700 text-gray-700 dark:text-gray-200 focus:ring-2 focus:ring-primary-500"
                  >
                    {["January","February","March","April","May","June","July","August","September","October","November","December"].map((m, i) => (
                      <option key={i} value={i + 1}>{m}</option>
                    ))}
                  </select>
                </div>
              )}

              {/* Year */}
              {getRelevantFilters(selectedReport).includes("year") && (
                <div>
                  <label className="block text-xs font-medium text-gray-500 dark:text-gray-400 mb-1">Year</label>
                  <select
                    value={selectedYear}
                    onChange={(e) => setSelectedYear(parseInt(e.target.value))}
                    className="w-full border border-gray-200 dark:border-gray-600 rounded-lg px-3 py-2 text-sm bg-white dark:bg-gray-700 text-gray-700 dark:text-gray-200 focus:ring-2 focus:ring-primary-500"
                  >
                    {[2024, 2025, 2026, 2027].map(y => <option key={y} value={y}>{y}</option>)}
                  </select>
                </div>
              )}

              {/* Class */}
              {getRelevantFilters(selectedReport).includes("class") && (
                <div>
                  <label className="block text-xs font-medium text-gray-500 dark:text-gray-400 mb-1">Class</label>
                  <select
                    value={selectedClass}
                    onChange={(e) => { setSelectedClass(e.target.value); setSelectedSection(""); }}
                    className="w-full border border-gray-200 dark:border-gray-600 rounded-lg px-3 py-2 text-sm bg-white dark:bg-gray-700 text-gray-700 dark:text-gray-200 focus:ring-2 focus:ring-primary-500"
                  >
                    <option value="">Select Class</option>
                    {classes.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
                  </select>
                </div>
              )}

              {/* Section */}
              {getRelevantFilters(selectedReport).includes("section") && (
                <div>
                  <label className="block text-xs font-medium text-gray-500 dark:text-gray-400 mb-1">Section</label>
                  <select
                    value={selectedSection}
                    onChange={(e) => setSelectedSection(e.target.value)}
                    className="w-full border border-gray-200 dark:border-gray-600 rounded-lg px-3 py-2 text-sm bg-white dark:bg-gray-700 text-gray-700 dark:text-gray-200 focus:ring-2 focus:ring-primary-500"
                  >
                    <option value="">All Sections</option>
                    {sections.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}
                  </select>
                </div>
              )}
            </div>

            {/* Action Buttons */}
            <div className="flex flex-wrap items-center gap-3 mt-5 pt-4 border-t border-gray-100 dark:border-gray-700">
              <button
                onClick={handleGenerate}
                disabled={loading}
                className="px-5 py-2.5 bg-primary-600 text-white rounded-lg hover:bg-primary-700 text-sm font-medium disabled:opacity-50 transition-colors flex items-center gap-2"
              >
                {loading ? (
                  <><div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" /> Generating...</>
                ) : (
                  <><Eye className="w-4 h-4" /> Preview Report</>
                )}
              </button>
              {generated && reportData && (
                <>
                  <button
                    onClick={handlePrint}
                    className="px-5 py-2.5 bg-white dark:bg-gray-700 border border-gray-200 dark:border-gray-600 text-gray-700 dark:text-gray-200 rounded-lg hover:bg-gray-50 dark:hover:bg-gray-600 text-sm font-medium transition-colors flex items-center gap-2"
                  >
                    <Printer className="w-4 h-4" /> Print
                  </button>
                  <button
                    onClick={exportCSV}
                    className="px-5 py-2.5 bg-white dark:bg-gray-700 border border-green-200 dark:border-green-700 text-green-700 dark:text-green-400 rounded-lg hover:bg-green-50 dark:hover:bg-green-900/20 text-sm font-medium transition-colors flex items-center gap-2"
                  >
                    <Download className="w-4 h-4" /> Export Excel (CSV)
                  </button>
                </>
              )}
            </div>
          </div>

          {/* Report Output */}
          {generated && (
            <div className="bg-white dark:bg-gray-800 rounded-xl shadow-sm border border-gray-100 dark:border-gray-700 overflow-hidden">
              {/* Report Header Bar */}
              <div className="flex items-center justify-between px-5 py-4 border-b border-gray-100 dark:border-gray-700 bg-gray-50 dark:bg-gray-800">
                <div>
                  <h3 className="font-semibold text-gray-800 dark:text-gray-100">{getReportTitle()}</h3>
                  <p className="text-xs text-gray-400 dark:text-gray-500 mt-0.5">{getSubtitle()} | Total Records: {(Array.isArray(reportData) ? reportData : reportData?.students || reportData?.records || reportData?.data || []).length}</p>
                </div>
                <div className="flex gap-2">
                  <button onClick={exportCSV} className="px-3 py-1.5 bg-green-50 dark:bg-green-900/30 text-green-700 dark:text-green-400 rounded-lg hover:bg-green-100 dark:hover:bg-green-900/50 text-xs font-medium border border-green-200 dark:border-green-700 flex items-center gap-1">
                    <Download className="w-3 h-3" /> CSV
                  </button>
                  <button onClick={handlePrint} className="px-3 py-1.5 bg-primary-50 dark:bg-primary-900/30 text-primary-700 dark:text-primary-400 rounded-lg hover:bg-primary-100 dark:hover:bg-primary-900/50 text-xs font-medium border border-primary-200 dark:border-primary-700 flex items-center gap-1">
                    <Printer className="w-3 h-3" /> Print
                  </button>
                </div>
              </div>

              {/* Report Table */}
              {renderTable()}
            </div>
          )}
        </>
      )}
    </div>
  );
};

export default AttendanceReportPage;
