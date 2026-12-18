import { useState, useEffect, useMemo, useRef, Suspense } from "react";
import TeacherBottomNav from "./TeacherBottomNav";
import { performLogout } from "../../utils/logout";
import { Outlet, NavLink, Link, useLocation, useNavigate } from "react-router-dom";
import axios from "axios";
import { getFullUrl } from "../../utils/url";
import { useAcademicYear } from "../../context/AcademicYearContext";
import { useThemeContext } from "../../context/ThemeContext";
import { TeacherSectionProvider } from "../../context/TeacherSectionContext";
import {
  FiHome,
  FiBook,
  FiCheckSquare,
  FiEdit3,
  FiUsers,
  FiCalendar,
  FiFileText,
  FiDollarSign,
  FiUser,
  FiMenu,
  FiX,
  FiBell,
  FiLogOut,
  FiShield,
  FiBookOpen,
  FiStar,
  FiSun,
  FiMoon,
  FiMessageSquare,
} from "react-icons/fi";

// ─────────────────────────────────────────────────────────────
// Types
// ─────────────────────────────────────────────────────────────

interface User {
  id: string;
  name: string;
  email: string;
  role: string;
  tenantId: string;
}

interface NavItem {
  label: string;
  icon: React.ElementType;
  path: string;
  principalOnly?: boolean;
}

// ─────────────────────────────────────────────────────────────
// Nav Items
// ─────────────────────────────────────────────────────────────

const navItems: NavItem[] = [
  { label: "Dashboard", icon: FiHome, path: "/teacher/dashboard" },
  { label: "My Students", icon: FiUsers, path: "/teacher/my-students" },
  { label: "Student Logins", icon: FiShield, path: "/teacher/student-logins" },
  { label: "Complaints", icon: FiMessageSquare, path: "/teacher/complaints" },
  { label: "Student Applications", icon: FiFileText, path: "/teacher/applications" },
  { label: "Chapter Test", icon: FiBookOpen, path: "/teacher/chapter-tests" },
  { label: "Student Fees", icon: FiDollarSign, path: "/teacher/fees" },
  { label: "Mark Attendance", icon: FiCheckSquare, path: "/teacher/attendance" },
  { label: "Enter Marks", icon: FiEdit3, path: "/teacher/marks" },
  { label: "Enter Skill", icon: FiStar, path: "/teacher/skills" },
  { label: "Homework", icon: FiBookOpen, path: "/teacher/homework" },
  { label: "Class Insights", icon: FiStar, path: "/teacher/my-class/progress" },
  { label: "My Timetable", icon: FiCalendar, path: "/teacher/timetable" },
  { label: "My Leave", icon: FiFileText, path: "/teacher/leave" },
  { label: "My Salary", icon: FiDollarSign, path: "/teacher/salary" },
  { label: "Notices", icon: FiBell, path: "/teacher/notices" },
  { label: "My Profile", icon: FiUser, path: "/teacher/profile" },
  // NOTE: "Approve Leave" (/teacher/approve-leave) and "Reports" (/teacher/reports) are hidden
  // because no such routes exist under /teacher in App.tsx yet (clicking them showed a blank page).
  // Re-add them here once the pages + routes are created.
];

// ─────────────────────────────────────────────────────────────
// Page prefetch — loads page code in the background so switching pages is instant.
// Paths must match the lazy imports in App.tsx (Vite reuses the same chunk).
// ─────────────────────────────────────────────────────────────

const teacherPageLoaders: Record<string, () => Promise<unknown>> = {
  "/teacher/dashboard": () => import("../../pages/teacher-portal/TeacherDashboardPage"),
  "/teacher/my-students": () => import("../../pages/teacher-portal/MyStudentsPage"),
  "/teacher/student-logins": () => import("../../pages/teacher-portal/StudentLoginsPage"),
  "/teacher/complaints": () => import("../../pages/teacher-portal/TeacherComplaintsPage"),
  "/teacher/applications": () => import("../../pages/teacher-portal/TeacherApplicationsPage"),
  "/teacher/chapter-tests": () => import("../../pages/teacher-portal/TeacherChapterTestPage"),
  "/teacher/fees": () => import("../../pages/teacher-portal/StudentFeesPage"),
  "/teacher/attendance": () => import("../../pages/teacher-portal/MarkAttendancePage"),
  "/teacher/marks": () => import("../../pages/teacher-portal/MarksEntryPage"),
  "/teacher/skills": () => import("../../pages/teacher-portal/TeacherSkillsPage"),
  "/teacher/homework": () => import("../../pages/teacher-portal/HomeworkPage"),
  "/teacher/my-class/progress": () => import("../../pages/teacher-portal/MyClassInsights"),
  "/teacher/timetable": () => import("../../pages/teacher-portal/MyTimetablePage"),
  "/teacher/leave": () => import("../../pages/teacher-portal/MyLeavePage"),
  "/teacher/salary": () => import("../../pages/teacher-portal/MySalaryPage"),
  "/teacher/notices": () => import("../../pages/teacher-portal/NoticesPage"),
  "/teacher/profile": () => import("../../pages/teacher-portal/MyProfilePage"),
};

const prefetchedPages = new Set<string>();
function prefetchTeacherPage(path: string) {
  if (prefetchedPages.has(path)) return;
  const load = teacherPageLoaders[path];
  if (!load) return;
  prefetchedPages.add(path);
  load().catch(() => prefetchedPages.delete(path));
}

function PageSpinner() {
  return (
    <div className="flex items-center justify-center py-16">
      <div className="w-8 h-8 border-4 border-indigo-200 border-t-indigo-600 rounded-full animate-spin" />
    </div>
  );
}

// ─────────────────────────────────────────────────────────────
// Sidebar
// ─────────────────────────────────────────────────────────────

function TeacherSidebar({
  isOpen,
  onClose,
  isPrincipal,
  user,
  myPhotoSrc,
}: {
  isOpen: boolean;
  onClose: () => void;
  isPrincipal: boolean;
  user: User | null;
  myPhotoSrc: string | undefined;
}) {
  const location = useLocation();

  // Developer profile (Super Admin → Developer Profile). Cached like the admin sidebar does.
  const [devProfile, setDevProfile] = useState<any>(null);
  useEffect(() => {
    const cached = localStorage.getItem("devProfile");
    if (cached) {
      try { setDevProfile(JSON.parse(cached)); } catch {}
    }
    // Refresh from server at most once a day (one less request on every portal open)
    const last = Number(localStorage.getItem("devProfileAt") || 0);
    if (cached && Date.now() - last < 24 * 60 * 60 * 1000) return;
    axios
      .get(getFullUrl("/api/developer-profile"))
      .then((res) => {
        const data = res.data?.data;
        if (data) {
          setDevProfile(data);
          localStorage.setItem("devProfile", JSON.stringify(data));
          localStorage.setItem("devProfileAt", String(Date.now()));
        } else {
          setDevProfile(null);
        }
      })
      .catch(() => {});
  }, []);

  const devLogo = devProfile?.photoUrl ? getFullUrl(devProfile.photoUrl) : "/ynlogo.png";
  const devPhone = devProfile?.phone || "";
  const devEmail = devProfile?.email || "";
  const devName = devProfile?.name || "YN Software";

  // Tenant (school) logo, saved at login / by TenantContext
  const tenant = useMemo(() => {
    try {
      return JSON.parse(localStorage.getItem("tenant") || "null");
    } catch {
      return null;
    }
  }, []);
  const tenantLogo = getFullUrl(tenant?.logoUrl || tenant?.logo);

  const filteredItems = navItems.filter(
    (item) => !item.principalOnly || isPrincipal
  );

  return (
    <>
      {/* Overlay on mobile */}
      {isOpen && (
        <div
          className="fixed inset-0 bg-black/50 z-40 lg:hidden"
          onClick={onClose}
        />
      )}

      <aside
        className={`fixed top-0 left-0 z-50 h-full w-64 shrink-0 flex flex-col overflow-y-auto overscroll-contain bg-white border-r border-gray-200 transform transition-transform duration-300 ease-in-out lg:translate-x-0 lg:static lg:z-auto ${
          isOpen ? "translate-x-0" : "-translate-x-full"
        }`}
      >
        {/* Header */}
        <div className="flex items-center justify-between px-3 py-2.5 border-b border-gray-100">
          <div className="flex items-center gap-2">
            {tenantLogo ? (
              <img
                src={tenantLogo}
                alt={tenant?.name ? `${tenant.name} logo` : "School logo"}
                title={tenant?.name || ""}
                className="w-8 h-8 rounded-lg object-contain bg-white border border-gray-100"
              />
            ) : (
              <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-indigo-500 to-purple-600 flex items-center justify-center">
                <FiBook className="text-white text-sm" />
              </div>
            )}
            <span className="font-bold text-gray-800 text-sm">
              {isPrincipal ? "Principal Portal" : "Teacher Portal"}
            </span>
          </div>
          <button onClick={onClose} className="lg:hidden text-gray-500 hover:text-gray-700">
            <FiX size={20} />
          </button>
        </div>

        {/* User info */}
        <div className="px-3 py-2 border-b border-gray-100">
          <div className="flex items-center gap-2.5">
            {myPhotoSrc ? (
              <img src={myPhotoSrc} alt={user?.name || "Teacher"} className="w-9 h-9 rounded-full object-cover border border-gray-200 shrink-0" />
            ) : (
              <div className="w-9 h-9 rounded-full bg-indigo-100 flex items-center justify-center shrink-0">
                <FiUser className="text-indigo-600" />
              </div>
            )}
            <div className="flex-1 min-w-0">
              <p className="text-sm font-medium text-gray-800 truncate">
                {user?.name || "Teacher"}
              </p>
              <p className="text-xs text-gray-500 truncate">
                {isPrincipal ? "Principal" : "Teacher"}
              </p>
            </div>
            {/* Logout at the top too — reachable without scrolling */}
            <button
              type="button"
              onClick={() => performLogout()}
              title="Logout"
              className="shrink-0 flex items-center gap-1 px-2 py-1.5 rounded-lg text-xs font-semibold text-red-600 border border-red-200 hover:bg-red-50"
            >
              <FiLogOut className="text-sm" />
              Logout
            </button>
          </div>
        </div>

        {/* Nav items */}
        <nav className="flex-1 px-2 py-1.5 space-y-0.5">
          {filteredItems.map((item) => {
            const Icon = item.icon;
            const isActive = location.pathname === item.path;
            return (
              <NavLink
                key={item.path}
                to={item.path}
                onClick={onClose}
                onMouseEnter={() => prefetchTeacherPage(item.path)}
                onFocus={() => prefetchTeacherPage(item.path)}
                onTouchStart={() => prefetchTeacherPage(item.path)}
                className={`w-full flex items-center gap-2.5 px-3 py-1.5 rounded-lg text-[13px] leading-5 font-medium transition-all ${
                  isActive
                    ? "bg-indigo-50 text-indigo-700 border border-indigo-100"
                    : "text-gray-600 hover:bg-gray-50 hover:text-gray-900"
                }`}
              >
                <Icon className={`text-base shrink-0 ${isActive ? "text-indigo-600" : "text-gray-400"}`} />
                {item.label}
              </NavLink>
            );
          })}
        </nav>

        {/* Logout Button */}
        <div className="px-2 py-1.5 border-t border-gray-200">
          <button
            onClick={() => performLogout()}
            className="w-full flex items-center gap-2.5 px-3 py-1.5 rounded-lg text-[13px] font-medium text-red-600 hover:bg-red-50 transition-all"
          >
            <FiLogOut className="text-lg" />
            Logout
          </button>
        </div>

        {/* Developer details: separate section below Logout */}
        <div className="px-2 pb-2">
          <div className="rounded-xl border border-gray-200 bg-gray-50 p-2">
            <div className="flex items-center gap-3">
              <img src={devLogo} alt={devName} loading="lazy" className="w-9 h-9 rounded-lg object-contain bg-white border border-gray-100 shrink-0" />
              <div className="min-w-0">
                <p className="text-[10px] font-semibold uppercase tracking-wide text-gray-400 leading-tight">Developed by</p>
                <p className="text-sm font-semibold text-gray-800 truncate">{devName}</p>
                {devPhone && <p className="text-xs text-gray-600 truncate">📞 {devPhone}</p>}
                {devEmail && <p className="text-xs text-gray-600 truncate">✉️ {devEmail}</p>}
              </div>
            </div>
          </div>
        </div>
      </aside>
    </>
  );
}

// ─────────────────────────────────────────────────────────────
// TeacherLayout — exported as default
// ─────────────────────────────────────────────────────────────

export default function TeacherLayout() {
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const mainRef = useRef<HTMLElement>(null);
  const location = useLocation();
  const navigate = useNavigate();
  const { darkMode, toggleDarkMode } = useThemeContext();

  // Portal theme (5 styles) - saved per user in the database
  const THEMES = [
    { id: "aurora", name: "Aurora", sw: "linear-gradient(135deg,#6366f1,#8b5cf6)" },
    { id: "sunset", name: "Sunset", sw: "linear-gradient(135deg,#f97316,#ec4899)" },
    { id: "ocean", name: "Ocean", sw: "linear-gradient(135deg,#0ea5e9,#14b8a6)" },
    { id: "forest", name: "Forest", sw: "linear-gradient(135deg,#22c55e,#15803d)" },
    { id: "royal", name: "Royal", sw: "linear-gradient(135deg,#7c3aed,#be185d)" },
    { id: "candy", name: "Candy", sw: "linear-gradient(135deg,#ec4899,#22d3ee)" },
    { id: "mono", name: "Mono", sw: "linear-gradient(135deg,#475569,#0f172a)" },
    { id: "sand", name: "Sand", sw: "linear-gradient(135deg,#d97706,#92400e)" },
    { id: "blossom", name: "Blossom", sw: "linear-gradient(135deg,#e11d48,#9333ea)" },
    { id: "lava", name: "Lava", sw: "linear-gradient(135deg,#dc2626,#f59e0b)" },
    { id: "neon", name: "Neon", sw: "linear-gradient(135deg,#06b6d4,#a855f7)" },
    { id: "glass", name: "Glass", sw: "linear-gradient(135deg,#bfdbfe,#3b82f6)" },
    { id: "retro", name: "Retro", sw: "linear-gradient(135deg,#f43f5e,#facc15)" },
    { id: "galaxy", name: "Galaxy", sw: "linear-gradient(135deg,#1e1b4b,#db2777)" },
    { id: "mint", name: "Mint", sw: "linear-gradient(135deg,#10b981,#38bdf8)" },
  ];
  const [portalTheme, setPortalTheme] = useState<string>(() => localStorage.getItem("teacherPortalTheme") || "aurora");
  const [themeOpen, setThemeOpen] = useState(false);
  useEffect(() => {
    const t = localStorage.getItem("token");
    axios.get(getFullUrl("/api/auth/menu-theme"), { headers: { Authorization: `Bearer ${t}` } })
      .then((r) => { const v = r.data?.data?.theme; if (v) { setPortalTheme(v); localStorage.setItem("teacherPortalTheme", v); } })
      .catch(() => {});
  }, []);
  const chooseTheme = (id: string) => {
    setPortalTheme(id);
    setThemeOpen(false);
    localStorage.setItem("teacherPortalTheme", id);
    const t = localStorage.getItem("token");
    axios.put(getFullUrl("/api/auth/menu-theme"), { theme: id }, { headers: { Authorization: `Bearer ${t}` } }).catch(() => {});
  };

  const user: User | null = useMemo(() => {
    try {
      const raw = localStorage.getItem("user");
      return raw ? JSON.parse(raw) : null;
    } catch {
      return null;
    }
  }, []);

  // Teacher's own photo: fetched from server, cached per user, refreshed after upload.
  // Lives here (not in the sidebar) so both the sidebar and the top bar can use it.
  const photoKey = `teacherPhoto:${user?.id || ""}`;
  const [myPhoto, setMyPhoto] = useState<string | null>(() => localStorage.getItem(photoKey));
  useEffect(() => {
    const refresh = () => setMyPhoto(localStorage.getItem(photoKey));
    window.addEventListener("teacher-photo-changed", refresh);
    refresh();
    axios
      .get(getFullUrl("/api/teacher/me/photo"), { headers: { Authorization: `Bearer ${localStorage.getItem("token")}` } })
      .then((res) => {
        const url: string | null = res.data?.data?.photoUrl || null;
        if (url) localStorage.setItem(photoKey, url);
        else localStorage.removeItem(photoKey);
        setMyPhoto(url);
      })
      .catch(() => {});
    return () => window.removeEventListener("teacher-photo-changed", refresh);
  }, [photoKey]);
  const myPhotoSrc = getFullUrl(myPhoto || undefined);

  const isPrincipal = user?.role === "PRINCIPAL";

  // Auto-close sidebar on route change (mobile)
  useEffect(() => {
    setSidebarOpen(false);
  }, [location.pathname]);

  // Background-prefetch all teacher pages once the current page has loaded
  // (skipped on Data Saver / 2G so it never slows a weak connection).
  useEffect(() => {
    const conn = (navigator as any).connection;
    if (conn?.saveData || /2g/.test(conn?.effectiveType || "")) return;
    const paths = Object.keys(teacherPageLoaders);
    let i = 0;
    let cancelled = false;
    const idle = (cb: () => void) => {
      const ric = (window as any).requestIdleCallback;
      if (ric) ric(cb, { timeout: 3000 });
      else setTimeout(cb, 600);
    };
    const next = () => {
      if (cancelled || i >= paths.length) return;
      prefetchTeacherPage(paths[i++]);
      idle(next);
    };
    const start = setTimeout(() => idle(next), 2000);
    return () => {
      cancelled = true;
      clearTimeout(start);
    };
  }, []);

  // Get current page title from nav items
  const currentTitle = navItems.find((n) => location.pathname === n.path)?.label || "Dashboard";

  return (
    <div data-theme={portalTheme} className="teacher-portal-root flex h-screen supports-[height:100dvh]:h-dvh bg-gray-50 overflow-hidden">
      {/* Sidebar */}
      <TeacherSidebar
        isOpen={sidebarOpen}
        onClose={() => setSidebarOpen(false)}
        isPrincipal={isPrincipal}
        user={user}
        myPhotoSrc={myPhotoSrc}
      />

      {/* Main Content */}
      <main ref={mainRef} className="flex-1 flex flex-col min-h-0 min-w-0 overflow-y-auto">
        {/* Top bar */}
        <header className="sticky top-0 z-30 bg-white border-b border-gray-200 px-3 sm:px-6 py-3 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 sm:gap-3 min-w-0">
            <button
              onClick={() => setSidebarOpen(true)}
              aria-label="Open menu"
              className="lg:hidden p-2 text-gray-600 hover:bg-gray-100 rounded-lg"
            >
              <FiMenu size={20} />
            </button>
            <h1 className="text-lg font-bold text-gray-800 hidden sm:block">
              {currentTitle}
            </h1>
            {location.pathname !== "/teacher/dashboard" && (
              <button
                type="button"
                onClick={() => navigate("/teacher/dashboard")}
                title="Dashboard"
                aria-label="Back to Dashboard"
                className="shrink-0 px-2.5 sm:px-3 py-1.5 text-sm font-medium rounded-lg border border-indigo-200 text-indigo-700 bg-indigo-50 hover:bg-indigo-100 whitespace-nowrap"
              >
                <span className="sm:hidden">← Home</span>
                <span className="hidden sm:inline">← Dashboard</span>
              </button>
            )}
          </div>

          <div className="flex items-center gap-1 sm:gap-3 shrink-0">
            <Link
              to="/teacher/notices"
              title="Notices"
              className="relative p-2 text-gray-500 hover:bg-gray-100 rounded-lg"
            >
              <FiBell size={18} />
            </Link>
            <div className="relative">
              <button
                type="button"
                onClick={() => setThemeOpen((o) => !o)}
                title="Change theme"
                className="flex items-center gap-1.5 px-2 py-1.5 rounded-lg border border-gray-200 hover:bg-gray-100"
              >
                <span className="w-5 h-5 rounded-full ring-2 ring-white shadow" style={{ background: THEMES.find((t) => t.id === portalTheme)?.sw }} />
                <span className="hidden sm:inline text-sm font-medium text-gray-700">Theme</span>
              </button>
              {themeOpen && (
                <div className="tp-theme-menu absolute right-0 mt-2 w-56 max-h-[70vh] overflow-y-auto rounded-xl border border-gray-200 bg-white shadow-2xl p-2 z-[60]">
                  <p className="px-2 py-1 text-xs font-semibold text-slate-500 uppercase">Choose theme</p>
                  {THEMES.map((t) => (
                    <button key={t.id} type="button" onClick={() => chooseTheme(t.id)} className={`w-full flex items-center gap-3 px-2 py-2 rounded-lg text-left hover:bg-gray-100 ${portalTheme === t.id ? "bg-gray-100" : ""}`}>
                      <span className="w-8 h-8 rounded-lg shadow-md shrink-0" style={{ background: t.sw }} />
                      <span className="flex-1 text-sm font-semibold text-gray-900">{t.name}</span>
                      {portalTheme === t.id && <span className="text-green-600 text-sm font-bold">✓</span>}
                    </button>
                  ))}
                </div>
              )}
            </div>
            <button
              type="button"
              onClick={toggleDarkMode}
              title={darkMode ? "Light mode" : "Dark mode"}
              className="p-2 text-gray-500 hover:bg-gray-100 rounded-lg"
            >
              {darkMode ? <FiSun size={18} /> : <FiMoon size={18} />}
            </button>
            <button
              onClick={() => performLogout()}
              className="hidden sm:block p-2 text-red-500 hover:bg-red-50 rounded-lg transition-colors"
              title="Logout"
            >
              <FiLogOut size={18} />
            </button>
            <Link
              to="/teacher/profile"
              title="My Profile"
              className="w-8 h-8 bg-indigo-100 rounded-full flex items-center justify-center hover:ring-2 hover:ring-indigo-300 overflow-hidden"
            >
              {myPhotoSrc ? (
                <img src={myPhotoSrc} alt="Me" className="w-full h-full object-cover" />
              ) : (
                <FiUser className="text-indigo-600 text-sm" />
              )}
            </Link>
          </div>
        </header>

        {/* Content area — renders child routes */}
        <div className="flex-1 p-3 pb-20 sm:p-6 sm:pb-20 md:pb-6 lg:p-8">
          <TeacherSectionProvider>
            <Suspense fallback={<PageSpinner />}>
              <Outlet />
            </Suspense>
          </TeacherSectionProvider>
        </div>
      </main>

      {/* Mobile bottom bar: Dashboard / Students / Fees / Attendance / More (hides on scroll down) */}
      <TeacherBottomNav scrollRef={mainRef} onMore={() => setSidebarOpen(true)} onPrefetch={prefetchTeacherPage} />
    </div>
  );
}
