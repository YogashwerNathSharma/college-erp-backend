import { useEffect, useMemo, useState } from "react";
import axios from "axios";
import { Loader2, LogOut } from "lucide-react";
import { getFullUrl } from "../../utils/url";
import { performLogout } from "../../utils/logout";

//////////////////////////////////////////////////////
// Teacher mobile home
// Shows ONLY the modules the admin enabled for this teacher.
// Source: GET /api/permissions/my (flat boolean fields, e.g. canViewStudents).
// Layout: one screen, icon cards in a 2-column grid, no inner scroll.
//////////////////////////////////////////////////////

type Card = {
  label: string;
  path: string;
  emoji: string;
  // Any of these permission keys enables the card
  anyOf: string[];
};

const CARDS: Card[] = [
  { label: "My Students", path: "/teacher/my-students", emoji: "👥", anyOf: ["canViewStudents"] },
  { label: "Student Logins", path: "/teacher/student-logins", emoji: "🔑", anyOf: ["canViewStudents"] },
  { label: "Complaints", path: "/teacher/complaints", emoji: "📣", anyOf: ["canViewStudents"] },
  { label: "Student Applications", path: "/teacher/applications", emoji: "📝", anyOf: ["canViewStudents"] },
  { label: "Chapter Test", path: "/teacher/chapter-tests", emoji: "📚", anyOf: ["canViewStudents"] },
  { label: "Attendance", path: "/teacher/attendance", emoji: "✅", anyOf: ["canViewAttendance", "canMarkAttendance"] },
  { label: "Enter Marks", path: "/teacher/marks", emoji: "📝", anyOf: ["canViewResults", "canEnterMarks"] },
  { label: "Fees", path: "/teacher/fees", emoji: "💰", anyOf: ["canViewFees", "canCollectFees"] },
  { label: "Timetable", path: "/teacher/timetable", emoji: "🗓️", anyOf: ["canViewTimetable", "canManageTimetable"] },
  { label: "Library", path: "/teacher/library", emoji: "📚", anyOf: ["canManageLibrary"] },
  { label: "Leave", path: "/teacher/leave", emoji: "🛌", anyOf: ["canViewLeave", "canApproveLeave"] },
  { label: "Salary", path: "/teacher/salary", emoji: "💵", anyOf: ["canViewSalary"] },
  { label: "Reports", path: "/teacher/reports", emoji: "📊", anyOf: ["canViewReports"] },
];
import { useInstitutionTerminology } from "../../hooks/useInstitutionTerminology";

export default function TeacherMobileHome() {
  const term = useInstitutionTerminology();
  const [perms, setPerms] = useState<Record<string, any> | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [classInfo, setClassInfo] = useState<{ isClassTeacher: boolean; label: string | null } | null>(null);

  const user = useMemo(() => {
    try {
      return JSON.parse(localStorage.getItem("user") || "null");
    } catch {
      return null;
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const token = localStorage.getItem("token");
        const headers = token ? { Authorization: `Bearer ${token}` } : {};
        const [permRes, classRes] = await Promise.all([
          axios.get(getFullUrl("/api/permissions/my"), { headers }),
          axios.get(getFullUrl("/api/section/my-class"), { headers }).catch(() => null),
        ]);
        if (!cancelled) {
          setPerms(permRes.data?.data || {});
          const d = classRes?.data?.data;
          setClassInfo(d ? { isClassTeacher: !!d.isClassTeacher, label: d.section?.label || null } : null);
        }
      } catch (err: any) {
        if (!cancelled) setError(err?.response?.data?.message || "Could not load your access");
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  // Only cards the admin has enabled
  const visible = useMemo(() => {
    if (!perms) return [];
    return CARDS.filter((c) => c.anyOf.some((k) => perms[k] === true));
  }, [perms]);

  return (
    <div className="min-h-screen bg-gray-50 flex flex-col">
      {/* Header */}
      <div className="bg-gradient-to-br from-indigo-600 to-purple-600 text-white px-5 pt-8 pb-6 rounded-b-3xl">
        <div className="flex items-center justify-between">
          <div>
            <p className="text-sm opacity-80">Welcome</p>
            <h1 className="text-xl font-bold">{user?.name || "Teacher"}</h1>
          </div>
          <button
            type="button"
            onClick={() => performLogout()}
            className="p-2 rounded-full bg-white/20"
            aria-label="Logout"
          >
            <LogOut className="w-5 h-5" />
          </button>
        </div>
      </div>

      {/* Class teacher banner: only when this teacher is a class teacher */}
      {classInfo?.isClassTeacher && classInfo.label && (
        <div className="mx-4 -mt-4 rounded-2xl bg-white shadow-md border border-indigo-100 px-4 py-3 flex items-center gap-3">
          <span className="text-2xl" aria-hidden="true">🏫</span>
          <div>
            <p className="text-xs text-gray-500">{term.classTeacher} of</p>
            <p className="text-base font-bold text-indigo-700">{classInfo.label}</p>
          </div>
        </div>
      )}

      {/* Body */}
      <div className="flex-1 px-4 pt-6 pb-8">
        {loading ? (
          <div className="flex justify-center py-16">
            <Loader2 className="w-7 h-7 animate-spin text-gray-400" />
          </div>
        ) : error ? (
          <p className="text-center text-sm text-red-600">{error}</p>
        ) : visible.length === 0 ? (
          <p className="text-center text-sm text-gray-500">
            Admin ne abhi aapko koi module assign nahi kiya hai.
          </p>
        ) : (
          <div className="grid grid-cols-2 gap-4">
            {visible.map((c) => (
              <a
                key={c.path}
                href={c.path}
                className="flex flex-col items-center justify-center gap-2 rounded-2xl bg-white shadow-sm border border-gray-100 py-6 active:scale-95 transition"
              >
                <span className="text-3xl" aria-hidden="true">{c.emoji}</span>
                <span className="text-sm font-semibold text-gray-800">{c.label}</span>
              </a>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
