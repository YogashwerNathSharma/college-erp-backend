import { useEffect, useMemo, useState } from "react";
import axios from "axios";
import { Link } from "react-router-dom";
import {
  FiUsers,
  FiCheckSquare,
  FiEdit3,
  FiStar,
  FiBookOpen,
  FiCalendar,
  FiFileText,
  FiDollarSign,
  FiBell,
  FiUser,
} from "react-icons/fi";
import { getFullUrl } from "../../utils/url";

//////////////////////////////////////////////////////
// Teacher dashboard
// - Class teacher banner (only if this teacher is a class teacher)
// - Icon cards for the sidebar items. "Enter Skill" sits right after "Enter Marks".
// Backend: GET /api/section/my-class
//////////////////////////////////////////////////////

const CARDS = [
  { label: "My Students", path: "/teacher/my-students", icon: FiUsers, tone: "bg-blue-100 text-blue-700" },
  { label: "Mark Attendance", path: "/teacher/attendance", icon: FiCheckSquare, tone: "bg-green-100 text-green-700" },
  { label: "Enter Marks", path: "/teacher/marks", icon: FiEdit3, tone: "bg-purple-100 text-purple-700" },
  { label: "Enter Skill", path: "/teacher/skills", icon: FiStar, tone: "bg-pink-100 text-pink-700" },
  { label: "Homework", path: "/teacher/homework", icon: FiBookOpen, tone: "bg-amber-100 text-amber-700" },
  { label: "My Timetable", path: "/teacher/timetable", icon: FiCalendar, tone: "bg-cyan-100 text-cyan-700" },
  { label: "My Leave", path: "/teacher/leave", icon: FiFileText, tone: "bg-rose-100 text-rose-700" },
  { label: "My Salary", path: "/teacher/salary", icon: FiDollarSign, tone: "bg-emerald-100 text-emerald-700" },
  { label: "Notices", path: "/teacher/notices", icon: FiBell, tone: "bg-orange-100 text-orange-700" },
  { label: "My Profile", path: "/teacher/profile", icon: FiUser, tone: "bg-indigo-100 text-indigo-700" },
];

interface SectionInfo {
  id: string;
  name: string;
  classId: string;
  academicYearId: string;
  label: string;
}

export default function TeacherDashboardPage() {
  const token = localStorage.getItem("token");
  const headers = useMemo(() => ({ Authorization: `Bearer ${token}` }), [token]);
  const user = useMemo(() => {
    try {
      return JSON.parse(localStorage.getItem("user") || "{}");
    } catch {
      return {};
    }
  }, []);

  const [section, setSection] = useState<SectionInfo | null>(null);
  const [todayCounts, setTodayCounts] = useState<{ submitted: boolean; present: number; absent: number; total: number } | null>(null);

  useEffect(() => {
    axios
      .get(getFullUrl("/api/section/my-class"), { headers })
      .then((res) => setSection(res.data?.data?.section || null))
      .catch(() => setSection(null));
  }, [headers]);

  // Today's present / absent count for the class-teacher section
  useEffect(() => {
    if (!section?.classId || !section?.id) return;
    const today = new Date().toISOString().split("T")[0];
    axios
      .get(getFullUrl("/api/attendance/class"), {
        headers,
        params: { classId: section.classId, sectionId: section.id, date: today, academicYearId: section.academicYearId },
      })
      .then((res) => {
        // Backend returns the service object directly (no { success, data } wrapper)
        const d = (res.data?.isMarked !== undefined ? res.data : res.data?.data) || {};
        const list: any[] = Array.isArray(d.students) ? d.students : [];
        const present = list.filter((s: any) => (s.status || "").toUpperCase() === "PRESENT").length;
        const absent = list.filter((s: any) => (s.status || "").toUpperCase() === "ABSENT").length;
        // markedCount 0 => attendance not taken for today yet
        // Submitted if the API says so, or if any student already has a saved status
        const submitted = !!d.isMarked || (d.markedCount ?? 0) > 0 || present + absent > 0;
        setTodayCounts({ submitted, present, absent, total: list.length });
      })
      .catch(() => setTodayCounts(null));
  }, [section, headers]);

  return (
    <div className="space-y-5">
      <div>
        <p className="text-sm text-gray-500">Welcome</p>
        <h2 className="text-xl font-bold text-gray-800">{user?.name || "Teacher"}</h2>
      </div>

      {section && (
        <div className="rounded-2xl bg-white border border-indigo-100 shadow-sm px-4 py-3 flex items-center gap-3">
          <div className="w-10 h-10 rounded-full bg-indigo-100 flex items-center justify-center text-lg">🏫</div>
          <div>
            <p className="text-xs text-gray-500">Class Teacher of</p>
            <p className="text-base font-bold text-indigo-700">{section.label}</p>
          </div>
        </div>
      )}

      {section && todayCounts && todayCounts.submitted && (
        <div className="space-y-2">
          <p className="text-xs font-semibold text-gray-600">Aaj ki attendance submit ho gayi</p>
          <div className="grid grid-cols-2 gap-3">
            <div className="rounded-2xl bg-green-50 border border-green-100 p-4">
              <p className="text-xs text-green-700">Present today</p>
              <p className="text-2xl font-bold text-green-800">{todayCounts.present}</p>
            </div>
            <div className="rounded-2xl bg-red-50 border border-red-100 p-4">
              <p className="text-xs text-red-700">Absent today</p>
              <p className="text-2xl font-bold text-red-800">{todayCounts.absent}</p>
            </div>
          </div>
        </div>
      )}

      {section && todayCounts && !todayCounts.submitted && (
        <div className="rounded-2xl bg-amber-50 border border-amber-200 p-4 flex items-center justify-between gap-3">
          <div>
            <p className="text-sm font-semibold text-amber-800">Aaj ki attendance abhi nahi li gayi</p>
            <p className="text-xs text-amber-700">Present aur absent count yahan submit ke baad dikhega.</p>
          </div>
          <Link to="/teacher/attendance" className="shrink-0 rounded-lg bg-amber-500 px-3 py-2 text-sm font-medium text-white">
            Mark
          </Link>
        </div>
      )}

      <div className="grid grid-cols-2 sm:grid-cols-3 gap-4">
        {CARDS.map((c) => {
          const Icon = c.icon;
          return (
            <Link
              key={c.path}
              to={c.path}
              className="flex flex-col items-center justify-center gap-3 rounded-2xl bg-white border border-gray-100 shadow-sm py-6 active:scale-95 transition"
            >
              <span className={`w-14 h-14 rounded-2xl flex items-center justify-center ${c.tone}`}>
                <Icon className="w-6 h-6" />
              </span>
              <span className="text-sm font-semibold text-gray-800 text-center">{c.label}</span>
            </Link>
          );
        })}
      </div>
    </div>
  );
}
