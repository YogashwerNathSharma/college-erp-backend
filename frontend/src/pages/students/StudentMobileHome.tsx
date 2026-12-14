import { useEffect, useMemo, useState } from "react";
import axios from "axios";
import { Loader2, LogOut, Bell, Sun, Moon } from "lucide-react";
import { getFullUrl } from "../../utils/url";
import { performLogout } from "../../utils/logout";
import { useThemeContext } from "../../context/ThemeContext";
import StudentThemePicker, { useStudentTheme, PortalIcon } from "../../components/StudentThemePicker";

//////////////////////////////////////////////////////
// Student mobile home
// Header redesigned to match the Teacher Portal's top bar look:
// tenant logo + name on the left, notification bell + theme
// toggle + logout + student photo on the right.
//
// This is a NEW, additive page — it does not replace or modify
// the existing StudentDashboard.tsx (desktop sidebar portal).
//////////////////////////////////////////////////////

type Card = {
  label: string;
  path: string;
  emoji: string;
  enabled: boolean; // false => "Coming soon" (feature not built yet)
};

const CARDS: Card[] = [
  { label: "My Profile", path: "/student-portal/my-profile", emoji: "🧑‍🎓", enabled: true },
  { label: "Report Card", path: "/student-portal/my-report-card", emoji: "📊", enabled: true },
  { label: "Attendance", path: "/student-portal/attendance", emoji: "✅", enabled: true },
  { label: "Fees", path: "/student-portal/my-fees", emoji: "💰", enabled: true },
  { label: "Complaints", path: "/student-portal/complaints", emoji: "📣", enabled: true },
  { label: "Applications", path: "/student-portal/applications", emoji: "📨", enabled: true },
  { label: "Chapter Test", path: "/student-portal/chapter-test", emoji: "📚", enabled: true },
];

export default function StudentMobileHome() {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [classLabel, setClassLabel] = useState<string | null>(null);
  const [photoUrl, setPhotoUrl] = useState<string | null>(null);
  const { darkMode, toggleDarkMode } = useThemeContext();
  const [portalTheme, choosePortalTheme] = useStudentTheme();

  const user = useMemo(() => {
    try {
      return JSON.parse(localStorage.getItem("user") || "null");
    } catch {
      return null;
    }
  }, []);

  // Tenant (school) logo + name — same source Teacher Portal uses, saved at login.
  const tenant = useMemo(() => {
    try {
      return JSON.parse(localStorage.getItem("tenant") || "null");
    } catch {
      return null;
    }
  }, []);
  const tenantLogo = tenant?.logoUrl || tenant?.logo ? getFullUrl(tenant.logoUrl || tenant.logo) : undefined;

  // Developer info (Super Admin → Developer Profile) — same pattern as Teacher Portal's sidebar.
  const [devProfile, setDevProfile] = useState<any>(null);
  useEffect(() => {
    const cached = localStorage.getItem("devProfile");
    if (cached) {
      try { setDevProfile(JSON.parse(cached)); } catch {}
    }
    axios
      .get(getFullUrl("/api/developer-profile"))
      .then((res) => {
        const data = res.data?.data;
        if (data) {
          setDevProfile(data);
          localStorage.setItem("devProfile", JSON.stringify(data));
        }
      })
      .catch(() => {});
  }, []);
  const devLogo = devProfile?.photoUrl ? getFullUrl(devProfile.photoUrl) : "/ynlogo.png";
  const devName = devProfile?.name || "YN Software";

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await axios.get(getFullUrl("/api/student-portal/dashboard"));
        if (!cancelled) {
          const student = res.data?.data?.student;
          if (student) {
            setClassLabel(
              [student.className, student.sectionName].filter(Boolean).join(" - ") || null
            );
            setPhotoUrl(student.photoUrl ? getFullUrl(student.photoUrl) : null);
          }
        }
      } catch (err: any) {
        if (!cancelled) setError(err?.response?.data?.message || "Could not load your info");
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <div data-theme={portalTheme} className="student-portal-root min-h-screen bg-gray-50 dark:bg-slate-900 flex flex-col">
      {/* Top header bar — matches Teacher Portal's header style */}
      <header className="bg-[#1a237e] dark:bg-slate-950 text-white px-4 py-3 flex items-center justify-between shrink-0">
        <div className="flex items-center gap-2 min-w-0">
          {tenantLogo ? (
            <img
              src={tenantLogo}
              alt={tenant?.name ? `${tenant.name} logo` : "School logo"}
              className="w-8 h-8 object-contain shrink-0"
            />
          ) : (
            <div className="w-8 h-8 rounded-lg bg-white/20 flex items-center justify-center shrink-0">
              <span className="text-sm font-bold">{tenant?.name?.charAt(0) || "S"}</span>
            </div>
          )}
          <span className="font-bold text-sm truncate max-w-[140px]">{tenant?.name || "Student Portal"}</span>
        </div>

        <div className="flex items-center gap-1">
          <StudentThemePicker theme={portalTheme} onChoose={choosePortalTheme} />
          <button
            type="button"
            title="Notifications"
            className="p-2 text-blue-100 hover:bg-white/10 rounded-lg"
          >
            <Bell size={18} />
          </button>
          <button
            type="button"
            onClick={toggleDarkMode}
            title={darkMode ? "Light mode" : "Dark mode"}
            className="p-2 text-blue-100 hover:bg-white/10 rounded-lg"
          >
            {darkMode ? <Sun size={18} /> : <Moon size={18} />}
          </button>
          <button
            type="button"
            onClick={() => performLogout()}
            title="Logout"
            className="p-2 text-red-300 hover:bg-white/10 rounded-lg"
          >
            <LogOut size={18} />
          </button>
          <div className="w-8 h-8 rounded-full bg-white/20 flex items-center justify-center overflow-hidden shrink-0 ml-1">
            {photoUrl ? (
              <img src={photoUrl} alt={user?.name || "Student"} className="w-full h-full object-cover" />
            ) : (
              <span className="text-xs font-bold">{user?.name?.charAt(0) || "S"}</span>
            )}
          </div>
        </div>
      </header>

      {/* Welcome / class banner */}
      <div className="tp-banner bg-gradient-to-br from-indigo-600 to-purple-600 dark:from-indigo-800 dark:to-purple-900 text-white px-5 pt-5 pb-6 rounded-b-3xl">
        <p className="text-sm opacity-80">Welcome</p>
        <h1 className="text-xl font-bold">{user?.name || "Student"}</h1>
      </div>

      {/* Class/section banner */}
      {classLabel && (
        <div className="mx-4 -mt-4 rounded-2xl bg-white dark:bg-slate-800 shadow-md border border-indigo-100 dark:border-slate-700 px-4 py-3 flex items-center gap-3">
          <span className="text-2xl" aria-hidden="true">🎓</span>
          <div>
            <p className="text-xs text-gray-500 dark:text-slate-400">Class</p>
            <p className="text-base font-bold text-indigo-700 dark:text-indigo-300">{classLabel}</p>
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
        ) : (
          <div className="grid grid-cols-3 gap-x-2 gap-y-5">
            {CARDS.map((c) =>
              c.enabled ? (
                <a
                  key={c.path}
                  href={c.path}
                  className="group flex flex-col items-center justify-start gap-2 py-1 active:scale-95 transition"
                >
                  <PortalIcon label={c.label} emoji={c.emoji} />
                  <span className="text-[13px] font-semibold text-gray-900 dark:text-slate-100 text-center leading-tight">{c.label}</span>
                </a>
              ) : (
                <div
                  key={c.path}
                  className="flex flex-col items-center justify-center gap-2 rounded-2xl bg-gray-100 dark:bg-slate-800/60 border border-gray-200 dark:border-slate-700 py-6 opacity-60 cursor-not-allowed"
                  title="Coming soon"
                >
                  <span className="text-3xl" aria-hidden="true">{c.emoji}</span>
                  <span className="text-sm font-semibold text-gray-500 dark:text-slate-400">{c.label}</span>
                  <span className="text-[10px] text-gray-400 dark:text-slate-500">Coming soon</span>
                </div>
              )
            )}
          </div>
        )}

        {/* Developer details — same pattern as Teacher Portal's sidebar */}
        <div className="mt-6 rounded-xl border border-gray-200 dark:border-slate-700 bg-gray-50 dark:bg-slate-800/60 p-3">
          <div className="flex items-center gap-3">
            <img src={devLogo} alt={devName} className="w-9 h-9 rounded-lg object-contain bg-white dark:bg-slate-900 border border-gray-100 dark:border-slate-700 shrink-0" />
            <div className="min-w-0">
              <p className="text-[10px] font-semibold uppercase tracking-wide text-gray-400 dark:text-slate-500 leading-tight">Developed by</p>
              <p className="text-sm font-semibold text-gray-800 dark:text-slate-100 truncate">{devName}</p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
