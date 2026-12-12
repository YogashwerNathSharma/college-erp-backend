import React, { useState, useEffect } from "react";
import axios from "axios";
import { useNavigate } from "react-router-dom";
import { useUrlFilters, useSmartBack } from "../../hooks/useUrlFilters";
import { API_BASE_URL } from "../../config/api";
import {
  FileText,
  Calendar,
  CheckCircle,
  TrendingUp,
  TrendingDown,
  Award,
  BarChart3,
  ArrowRight,
  RefreshCw,
  ChevronRight,
  Grid3X3,
  CreditCard,
  Target,
  LayoutDashboard,
  ClipboardCheck,
} from "lucide-react";
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  PieChart,
  Pie,
  Cell,
  Legend,
} from "recharts";

const API = `${API_BASE_URL}/api`;

// ─────────────────────────────────────────────────
// TYPES
// ─────────────────────────────────────────────────

interface DashboardStats {
  totalExams: number;
  upcomingExams: number;
  completedExams: number;
  averagePassPercent: number;
  totalStudents: number;
  resultsPublished: number;
  topScorer?: { name: string; className: string; percentage: number } | null;
  classToppers?: { className: string; name: string; percentage: number }[];
}

interface UpcomingExam {
  id: string;
  name: string;
  className: string;
  startDate: string;
  subjects: number;
  status: string;
}

interface RecentResult {
  id: string;
  examName: string;
  className: string;
  passPercent: number;
  topScorer: string;
  avgMarks: number;
}

interface ExamResultData {
  name: string;
  pass: number;
  fail: number;
}

interface GradeData {
  name: string;
  value: number;
  color: string;
}

interface SubjectPerformance {
  subject: string;
  avgScore: number;
  fullMark: number;
}

interface ClassItem {
  id: string;
  name: string;
}

interface AcademicYear {
  id: string;
  name: string;
  isCurrent?: boolean;
}

// ─────────────────────────────────────────────────
// HELPERS
// ─────────────────────────────────────────────────

const getToken = () => localStorage.getItem("token");
const getHeaders = () => ({ Authorization: `Bearer ${getToken()}` });

const GRADE_COLORS = ["#6366f1", "#8b5cf6", "#06b6d4", "#10b981", "#f59e0b", "#ef4444"];

// ─────────────────────────────────────────────────
// STAT CARD COMPONENT
// ─────────────────────────────────────────────────

interface StatCardProps {
  title: string;
  value: string | number;
  subtitle?: string;
  icon: React.ReactNode;
  iconBg: string;
  trend?: { value: number; isPositive: boolean };
  onClick?: () => void;
  delay?: number;
}

const StatCard = ({ title, value, subtitle, icon, iconBg, trend, onClick, delay = 0 }: StatCardProps) => (
  <div
    className={`bg-white dark:bg-slate-800 rounded-xl p-5 shadow-sm border border-gray-100 dark:border-slate-700 hover:shadow-md transition-all duration-300 animate-fade-in-up ${onClick ? "cursor-pointer" : ""}`}
    style={{ animationDelay: `${delay}ms` }}
    onClick={onClick}
  >
    <div className="flex items-center justify-between">
      <div className="flex-1">
        <p className="text-sm font-medium text-gray-500 dark:text-gray-400">{title}</p>
        <p className="text-2xl font-bold text-gray-900 dark:text-white mt-1">{value}</p>
        {subtitle && (
          <p className="text-xs text-gray-400 dark:text-gray-500 mt-1">{subtitle}</p>
        )}
        {trend && (
          <div className={`flex items-center gap-1 mt-2 text-xs font-medium ${trend.isPositive ? "text-green-600" : "text-red-500"}`}>
            {trend.isPositive ? <TrendingUp size={12} /> : <TrendingDown size={12} />}
            <span>{trend.isPositive ? "+" : ""}{trend.value}% vs last term</span>
          </div>
        )}
      </div>
      <div className={`w-12 h-12 rounded-xl flex items-center justify-center ${iconBg}`}>
        {icon}
      </div>
    </div>
  </div>
);

// ─────────────────────────────────────────────────
// MAIN COMPONENT
// ─────────────────────────────────────────────────

const ExamDashboard: React.FC = () => {
  const navigate = useNavigate();
  const [loading, setLoading] = useState(true);
  const [classes, setClasses] = useState<ClassItem[]>([]);
  const [academicYears, setAcademicYears] = useState<AcademicYear[]>([]);
  // Class + Year live in the URL (audit 1.8) — Back from any exam page keeps them.
  const [urlFilters, setUrlFilter] = useUrlFilters({ classId: "", yearId: "" });
  const selectedClass = urlFilters.classId;
  const selectedYear = urlFilters.yearId;
  const setSelectedClass = (v: string) => setUrlFilter("classId", v);
  const setSelectedYear = (v: string) => setUrlFilter("yearId", v);
  const goBack = useSmartBack("/exams");

  const [stats, setStats] = useState<DashboardStats>({
    totalExams: 0,
    upcomingExams: 0,
    completedExams: 0,
    averagePassPercent: 0,
    totalStudents: 0,
    resultsPublished: 0,
  });

  const [upcomingExams, setUpcomingExams] = useState<UpcomingExam[]>([]);
  const [recentResults, setRecentResults] = useState<RecentResult[]>([]);
  const [examResults, setExamResults] = useState<ExamResultData[]>([]);
  const [gradeDistribution, setGradeDistribution] = useState<GradeData[]>([]);
  const [subjectPerformance, setSubjectPerformance] = useState<SubjectPerformance[]>([]);
  const [classToppers, setClassToppers] = useState<{ className: string; name: string; percentage: number }[]>([]);

  useEffect(() => {
    fetchDropdowns();
  }, []);

  useEffect(() => {
    fetchDashboard();
  }, [selectedClass, selectedYear]);

  const fetchDropdowns = async () => {
    try {
      const [classRes, yearRes] = await Promise.all([
        axios.get(`${API}/class`, { headers: getHeaders() }),
        axios.get(`${API}/academic`, { headers: getHeaders() }),
      ]);
      const classList = classRes.data.data || classRes.data || [];
      const yearList = yearRes.data.data || yearRes.data || [];
      setClasses(classList);
      setAcademicYears(yearList);
      const current = yearList.find((y: AcademicYear) => y.isCurrent);
      // Default to the current year only when the URL has no year yet.
      if (current && !new URLSearchParams(window.location.search).get("yearId")) setSelectedYear(current.id);
    } catch (err) {
      console.error("Error fetching dropdowns:", err);
    }
  };

  const fetchDashboard = async () => {
    setLoading(true);
    try {
      const params: any = {};
      if (selectedClass) params.classId = selectedClass;
      if (selectedYear) params.academicYearId = selectedYear;

      const res = await axios.get(`${API}/exam/dashboard`, {
        params,
        headers: getHeaders(),
      });

      const data = res.data.data || res.data;
      setStats({
        totalExams: data.totalExams || data.stats?.totalExams || 0,
        upcomingExams: data.upcomingExams?.length || data.stats?.upcomingExams || 0,
        completedExams: data.completedExams || data.stats?.completedExams || 0,
        averagePassPercent: data.averagePassPercent || data.stats?.averagePassPercent || 0,
        totalStudents: data.totalStudents || data.stats?.totalStudents || 0,
        resultsPublished: data.resultsPublished || data.stats?.resultsPublished || 0,
        topScorer: data.stats?.topScorer ?? null,
      });
      setClassToppers(data.stats?.classToppers ?? []);

      setUpcomingExams(data.upcomingExams || []);
      setRecentResults(data.recentResults || []);
      setExamResults(data.examResults || []);
      setGradeDistribution(data.gradeDistribution || []);
      setSubjectPerformance(data.subjectPerformance || []);
    } catch (err) {
      console.error("Error fetching dashboard:", err);
    } finally {
      setLoading(false);
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center h-96">
        <div className="text-center">
          <div className="relative w-16 h-16 mx-auto">
            <div className="w-16 h-16 rounded-full border-4 border-gray-200 dark:border-slate-700" />
            <div className="absolute inset-0 w-16 h-16 rounded-full border-4 border-transparent border-t-indigo-500 animate-spin" />
          </div>
          <p className="mt-4 text-sm text-gray-500 dark:text-gray-400">Loading exam data...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="p-6 space-y-6 max-w-[1600px] mx-auto">
      {/* CSS Animation */}
      <style>{`
        @keyframes fadeInUp {
          from { opacity: 0; transform: translateY(16px); }
          to { opacity: 1; transform: translateY(0); }
        }
        .animate-fade-in-up {
          animation: fadeInUp 0.5s ease-out forwards;
          opacity: 0;
        }
      `}</style>

      {/* ─── HEADER ─── */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 text-sm text-gray-500 dark:text-gray-400 mb-1">
            <span>Dashboard</span>
            <ChevronRight size={14} />
            <span className="text-gray-700 dark:text-gray-200">Examinations</span>
          </div>
          <h1 className="text-2xl font-bold text-gray-900 dark:text-white">
            Exam Dashboard
          </h1>
          <p className="text-sm text-gray-500 dark:text-gray-400 mt-1">
            Overview of examination performance and schedules
          </p>
        </div>
        <div className="flex items-center gap-3 flex-wrap">
          <select
            value={selectedYear}
            onChange={(e) => setSelectedYear(e.target.value)}
            className="px-3 py-2 text-sm border border-gray-200 dark:border-slate-600 rounded-lg bg-white dark:bg-slate-800 text-gray-700 dark:text-gray-200 focus:ring-2 focus:ring-indigo-500"
          >
            <option value="">All Years</option>
            {academicYears.map((y) => (
              <option key={y.id} value={y.id}>{y.name}</option>
            ))}
          </select>
          <select
            value={selectedClass}
            onChange={(e) => setSelectedClass(e.target.value)}
            className="px-3 py-2 text-sm border border-gray-200 dark:border-slate-600 rounded-lg bg-white dark:bg-slate-800 text-gray-700 dark:text-gray-200 focus:ring-2 focus:ring-indigo-500"
          >
            <option value="">All Classes</option>
            {classes.map((c) => (
              <option key={c.id} value={c.id}>{c.name}</option>
            ))}
          </select>
          <button
            onClick={fetchDashboard}
            className="p-2 rounded-lg border border-gray-200 dark:border-slate-600 hover:bg-gray-50 dark:hover:bg-slate-700 transition-colors"
            title="Refresh"
          >
            <RefreshCw size={18} className="text-gray-500 dark:text-gray-400" />
          </button>
        </div>
      </div>

      {/* ─── STAT CARDS ─── */}

      {/* ━━━━ Quick Actions ━━━━ */}
      <div className="grid grid-cols-4 sm:grid-cols-6 lg:grid-cols-6 gap-1.5 sm:gap-2">
        {[
          { label: "Dashboard", icon: LayoutDashboard, route: "/exam-dashboard", color: "bg-teal-500", lightBg: "bg-teal-50 dark:bg-teal-950/50" },
          { label: "All Exams", icon: FileText, route: "/exams", color: "bg-blue-500", lightBg: "bg-blue-50 dark:bg-blue-950/50" },
          { label: "Grade Settings", icon: ClipboardCheck, route: "/grade-settings", color: "bg-green-500", lightBg: "bg-green-50 dark:bg-green-950/50" },
          { label: "Exam Reports", icon: BarChart3, route: "/exam-reports", color: "bg-indigo-500", lightBg: "bg-indigo-50 dark:bg-indigo-950/50" },
          { label: "Seating Plan", icon: Grid3X3, route: "/exam-seating-plan", color: "bg-purple-500", lightBg: "bg-purple-50 dark:bg-purple-950/50" },
          { label: "Admit Card", icon: CreditCard, route: "/exam-admit-card", color: "bg-orange-500", lightBg: "bg-orange-50 dark:bg-orange-950/50" },
        ].map((action) => (
          <button
            key={action.label}
            onClick={() => navigate(action.route)}
            className={`flex flex-col items-center gap-1 py-2 sm:py-2.5 px-1 rounded-lg ${action.lightBg} hover:scale-105 transition-all duration-200 active:scale-95`}
          >
            <div className={`w-7 h-7 sm:w-8 sm:h-8 rounded-md ${action.color} flex items-center justify-center`}>
              <action.icon size={14} className="text-white" />
            </div>
            <span className="text-[9px] sm:text-[10px] font-medium text-slate-600 dark:text-slate-300 truncate w-full text-center">{action.label}</span>
          </button>
        ))}
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
        <StatCard
          title="Total Exams"
          value={stats.totalExams}
          subtitle="This academic year"
          icon={<FileText size={22} className="text-indigo-600" />}
          iconBg="bg-indigo-50 dark:bg-indigo-950"
          delay={0}
        />
        <StatCard
          title="Upcoming"
          value={stats.upcomingExams}
          subtitle="Scheduled exams"
          icon={<Calendar size={22} className="text-amber-600" />}
          iconBg="bg-amber-50 dark:bg-amber-950"
          onClick={goBack}
          delay={50}
        />
        <StatCard
          title="Completed"
          value={stats.completedExams}
          subtitle="Results published"
          icon={<CheckCircle size={22} className="text-green-600" />}
          iconBg="bg-green-50 dark:bg-green-950"
          delay={100}
        />
        <StatCard
          title="Avg. Pass %"
          value={`${stats.averagePassPercent}%`}
          subtitle="Overall performance"
          icon={<Target size={22} className="text-cyan-600" />}
          iconBg="bg-cyan-50 dark:bg-cyan-950"
          trend={{ value: 4.2, isPositive: stats.averagePassPercent >= 70 }}
          delay={150}
        />
        <StatCard
          title="Top Scorer"
          value={stats.topScorer ? `${stats.topScorer.percentage}%` : "—"}
          subtitle={stats.topScorer ? `${stats.topScorer.name}${stats.topScorer.className ? " · " + stats.topScorer.className : ""}` : "No complete results yet"}
          icon={<Award size={22} className="text-purple-600" />}
          iconBg="bg-purple-50 dark:bg-purple-950"
          delay={200}
        />
      </div>

      {/* ─── CHARTS ROW 1 ─── */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Exam Results Bar Chart */}
        <div className="lg:col-span-2 bg-white dark:bg-slate-800 rounded-xl p-6 shadow-sm border border-gray-100 dark:border-slate-700">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h3 className="text-base font-semibold text-gray-900 dark:text-white">Exam Results Overview</h3>
              <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">Pass vs Fail percentage per exam</p>
            </div>
            <button
              onClick={() => navigate("/exam-reports")}
              className="text-xs text-indigo-600 dark:text-indigo-400 font-medium hover:underline flex items-center gap-1"
            >
              Detailed Report <ArrowRight size={12} />
            </button>
          </div>
          <ResponsiveContainer width="100%" height={260}>
            <BarChart data={examResults} barGap={4}>
              <CartesianGrid strokeDasharray="3 3" stroke="#e5e7eb" vertical={false} />
              <XAxis dataKey="name" axisLine={false} tickLine={false} tick={{ fontSize: 11, fill: "#6b7280" }} />
              <YAxis axisLine={false} tickLine={false} tick={{ fontSize: 11, fill: "#6b7280" }} domain={[0, 100]} />
              <Tooltip
                contentStyle={{ borderRadius: "12px", border: "1px solid #e5e7eb", boxShadow: "0 4px 6px -1px rgba(0,0,0,0.1)" }}
                formatter={(value: any, name: any) => [`${value}%`, String(name).toLowerCase() === "pass" ? "Pass" : "Fail"]}
              />
              <Legend
                wrapperStyle={{ paddingTop: 12 }}
                formatter={(value) => <span className="text-xs text-gray-600 capitalize">{value}</span>}
              />
              <Bar dataKey="pass" name="Pass" fill="#10b981" radius={[4, 4, 0, 0]} barSize={28} />
              <Bar dataKey="fail" name="Fail" fill="#ef4444" radius={[4, 4, 0, 0]} barSize={28} />
            </BarChart>
          </ResponsiveContainer>
        </div>

        {/* Grade Distribution Donut */}
        <div className="bg-white dark:bg-slate-800 rounded-xl p-6 shadow-sm border border-gray-100 dark:border-slate-700">
          <div className="mb-4">
            <h3 className="text-base font-semibold text-gray-900 dark:text-white">Grade Distribution</h3>
            <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">Overall grade breakdown</p>
          </div>
          <ResponsiveContainer width="100%" height={200}>
            <PieChart>
              <Pie
                data={gradeDistribution}
                cx="50%"
                cy="50%"
                innerRadius={55}
                outerRadius={80}
                paddingAngle={3}
                dataKey="value"
              >
                {gradeDistribution.map((entry, index) => (
                  <Cell key={`cell-${index}`} fill={entry.color} />
                ))}
              </Pie>
              <Tooltip
                contentStyle={{ borderRadius: "12px", border: "1px solid #e5e7eb" }}
                formatter={(value: any, name: any) => [`${value}%`, name]}
              />
            </PieChart>
          </ResponsiveContainer>
          <div className="grid grid-cols-3 gap-2 mt-2">
            {gradeDistribution.map((g, i) => (
              <div key={i} className="flex items-center gap-1.5">
                <div className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: g.color }} />
                <span className="text-[10px] text-gray-600 dark:text-gray-300">{g.name}: {g.value}%</span>
              </div>
            ))}
          </div>
        </div>
      </div>


      {/* ─── CLASS TOPPERS ─── */}
      <div className="bg-white dark:bg-slate-800 rounded-xl p-6 shadow-sm border border-gray-100 dark:border-slate-700">
        <div className="mb-4">
          <h3 className="text-base font-semibold text-gray-900 dark:text-white">Class Toppers</h3>
          <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">Best student percentage in each class</p>
        </div>
        {classToppers.length === 0 ? (
          <p className="text-sm text-gray-500 dark:text-gray-400 py-8 text-center">No complete results yet</p>
        ) : (
          <>
            <ResponsiveContainer width="100%" height={240}>
              <BarChart data={classToppers.map((c) => ({ name: c.className, percentage: c.percentage, student: c.name }))} barGap={4}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e5e7eb" vertical={false} />
                <XAxis dataKey="name" axisLine={false} tickLine={false} tick={{ fontSize: 11, fill: "#6b7280" }} />
                <YAxis axisLine={false} tickLine={false} tick={{ fontSize: 11, fill: "#6b7280" }} domain={[0, 100]} />
                <Tooltip
                  contentStyle={{ borderRadius: "12px", border: "1px solid #e5e7eb" }}
                  formatter={(value: any, _name: any, item: any) => [`${value}% — ${item?.payload?.student || ""}`, "Topper"]}
                />
                <Bar dataKey="percentage" name="Topper %" fill="#6366f1" radius={[4, 4, 0, 0]} barSize={32} />
              </BarChart>
            </ResponsiveContainer>
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2 mt-4">
              {classToppers.map((c, i) => (
                <div key={i} className="rounded-lg border border-gray-100 dark:border-slate-700 p-2">
                  <p className="text-[11px] text-gray-500 dark:text-gray-400">{c.className}</p>
                  <p className="text-xs font-semibold text-gray-900 dark:text-white truncate">{c.name}</p>
                  <p className="text-xs text-indigo-600 dark:text-indigo-400">{c.percentage}%</p>
                </div>
              ))}
            </div>
          </>
        )}
      </div>

    </div>
  );
}

export default ExamDashboard;
