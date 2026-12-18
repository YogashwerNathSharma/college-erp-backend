import { useEffect, useMemo, useRef, useState, Suspense } from "react";
import { Link, NavLink, Outlet, useLocation, useNavigate } from "react-router-dom";
import axios from "axios";
import {
  LayoutDashboard, Users, UserCog, Bus, MapPin, Bell, BarChart3, BedDouble, IndianRupee, Package, ClipboardCheck,
  FileText, Library, BookOpen, Clock, Wallet, Menu, X, LogOut, Sun, Moon, User as UserIcon, Circle,
} from "lucide-react";
import { getFullUrl } from "../../utils/url";
import { performLogout } from "../../utils/logout";
import { useThemeContext } from "../../context/ThemeContext";
import { usePortal } from "../../context/PortalContext";

/**
 * Shared workspace for role portals (Transport Manager, Driver, Hostel Warden).
 * Same look and behaviour as the Teacher portal: 15 themes (saved per user), dark mode,
 * mobile drawer and bottom navigation. Menu items come ONLY from the role's portal config
 * (/api/auth/portal-config), so each role sees just the modules permitted for it.
 */
const ROLE_LABEL: Record<string, string> = { TRANSPORT_MANAGER: "Transport Manager", DRIVER: "Driver", HOSTEL_WARDEN: "Hostel Warden", FOUNDER: "Founder" };
export const WORKSPACE_ROLES = ["TRANSPORT_MANAGER", "DRIVER", "HOSTEL_WARDEN"];

const ICONS: Record<string, any> = {
  LayoutDashboard, Users, UserCog, Bus, MapPin, Bell, BarChart3, BedDouble, IndianRupee, Package, ClipboardCheck,
  FileText, Library, BookOpen, Clock, Wallet,
};
const iconOf = (name?: string) => ICONS[name || ""] || Circle;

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

type Item = { name: string; icon?: string; path: string };

export default function StaffWorkspaceLayout() {
  const { portal, loading, refreshPortal } = usePortal();
  const { darkMode, toggleDarkMode } = useThemeContext();
  const location = useLocation();
  const navigate = useNavigate();
  const mainRef = useRef<HTMLElement>(null);
  const [open, setOpen] = useState(false);
  const [themeOpen, setThemeOpen] = useState(false);
  const [theme, setTheme] = useState<string>(() => localStorage.getItem("teacherPortalTheme") || "aurora");
  const [navVisible, setNavVisible] = useState(true);
  const lastY = useRef(0);

  const user = useMemo(() => { try { return JSON.parse(localStorage.getItem("user") || "{}"); } catch { return {}; } }, []);
  const tenant = useMemo(() => { try { return JSON.parse(localStorage.getItem("tenant") || "{}"); } catch { return {}; } }, []);

  // Flat list of permitted pages (children are flattened) — nothing else is ever shown.
  const BLOCKED_PATHS = String(user?.role || "").toUpperCase() === "FOUNDER" ? [] : ["/students", "/reports"]; // never offered to these roles, even from an old cached portal
  const sections = ((portal?.sidebarSections || []) as { section: string; items: any[] }[])
    .map((sec) => ({ ...sec, items: sec.items.filter((it: any) => !BLOCKED_PATHS.includes(it.path)) }))
    .filter((sec) => sec.items.length > 0);
  const flat: Item[] = useMemo(() => {
    const out: Item[] = [];
    for (const s of sections) for (const it of s.items) {
      if (it.path) out.push({ name: it.name, icon: it.icon, path: it.path });
      for (const c of it.children || []) out.push({ name: c.name, icon: c.icon, path: c.path });
    }
    return out;
  }, [sections]);
  const home = "/workspace";
  // A stale/empty portal (e.g. left over from an admin login) is replaced by the server's config for this role.
  const healed = useRef(false);
  useEffect(() => {
    if (loading || healed.current) return;
    if (!portal || flat.length === 0) { healed.current = true; refreshPortal(); }
  }, [portal, loading, flat.length, refreshPortal]);

  useEffect(() => {
    axios.get(getFullUrl("/api/auth/menu-theme"), { headers: { Authorization: `Bearer ${localStorage.getItem("token")}` } })
      .then((r) => { const v = r.data?.data?.theme; if (v) { setTheme(v); localStorage.setItem("teacherPortalTheme", v); } })
      .catch(() => {});
  }, []);
  const chooseTheme = (id: string) => {
    setTheme(id); setThemeOpen(false);
    localStorage.setItem("teacherPortalTheme", id);
    axios.put(getFullUrl("/api/auth/menu-theme"), { theme: id }, { headers: { Authorization: `Bearer ${localStorage.getItem("token")}` } }).catch(() => {});
  };

  useEffect(() => { setOpen(false); setNavVisible(true); lastY.current = 0; }, [location.pathname]);
  useEffect(() => {
    const el = mainRef.current; if (!el) return;
    let ticking = false;
    const onScroll = () => {
      if (ticking) return; ticking = true;
      requestAnimationFrame(() => {
        const y = el.scrollTop, d = y - lastY.current;
        if (y < 60) setNavVisible(true); else if (d > 8) setNavVisible(false); else if (d < -8) setNavVisible(true);
        lastY.current = y; ticking = false;
      });
    };
    el.addEventListener("scroll", onScroll, { passive: true });
    return () => el.removeEventListener("scroll", onScroll);
  }, []);

  const isActive = (p: string) => location.pathname === p || location.pathname.startsWith(p + "/");
  const title = location.pathname === "/workspace" ? "Home" : flat.find((i) => isActive(i.path))?.name || portal?.portalName || "Dashboard";
  const bottom = flat.slice(0, 4);
  const themeSw = THEMES.find((t) => t.id === theme)?.sw;

  return (
    <div data-theme={theme} className="teacher-portal-root flex h-screen supports-[height:100dvh]:h-dvh bg-gray-50 overflow-hidden">
      {open && <div className="fixed inset-0 bg-black/50 z-40 lg:hidden" onClick={() => setOpen(false)} />}
      <aside className={`fixed top-0 left-0 z-50 h-full w-64 shrink-0 flex flex-col overflow-y-auto overscroll-contain bg-white border-r border-gray-200 transform transition-transform duration-300 ease-in-out lg:translate-x-0 lg:static lg:z-auto ${open ? "translate-x-0" : "-translate-x-full"}`}>
        <div className="flex items-center justify-between gap-2 px-4 py-3 border-b border-gray-200">
          <div className="min-w-0">
            <p className="text-sm font-bold text-gray-900 truncate">{tenant?.name || "School"}</p>
            <p className="text-xs text-gray-500 truncate">{ROLE_LABEL[String(user?.role || "").toUpperCase()] || portal?.portalName || ""}</p>
          </div>
          <button onClick={() => setOpen(false)} className="lg:hidden text-gray-500" aria-label="Close menu"><X size={18} /></button>
        </div>
        <nav className="flex-1 px-2 py-2 space-y-3">
          {sections.map((s, si) => (
            <div key={si}>
              {s.section && <p className="px-3 pb-1 text-[10px] font-bold uppercase tracking-wide text-gray-400">{s.section}</p>}
              {s.items.flatMap((it: any) => (it.path ? [it] : (it.children || []))).map((it: any) => {
                const Icon = iconOf(it.icon);
                const active = isActive(it.path);
                return (
                  <NavLink key={it.path} to={it.path}
                    className={`flex items-center gap-2.5 px-3 py-2 rounded-lg text-[13px] font-medium transition-all ${active ? "bg-indigo-50 text-indigo-700 border border-indigo-100" : "text-gray-600 hover:bg-gray-50 hover:text-gray-900"}`}>
                    <Icon size={16} className={active ? "text-indigo-600" : "text-gray-400"} />
                    {it.name}
                  </NavLink>
                );
              })}
            </div>
          ))}
          {flat.length === 0 && <p className="px-3 py-2 text-xs text-gray-500">Loading menu…</p>}
        </nav>
        <div className="px-2 py-2 border-t border-gray-200">
          <button onClick={() => performLogout()} className="w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-[13px] font-medium text-red-600 hover:bg-red-50">
            <LogOut size={16} /> Logout
          </button>
        </div>
      </aside>

      <main ref={mainRef} className="flex-1 flex flex-col min-h-0 min-w-0 overflow-y-auto">
        <header className="sticky top-0 z-30 bg-white border-b border-gray-200 px-3 sm:px-6 py-3 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 sm:gap-3 min-w-0">
            <button onClick={() => setOpen(true)} aria-label="Open menu" className="lg:hidden p-2 text-gray-600 hover:bg-gray-100 rounded-lg"><Menu size={20} /></button>
            <h1 className="text-lg font-bold text-gray-800 truncate">{title}</h1>
            {location.pathname !== home && (
              <button type="button" onClick={() => navigate(home)} className="shrink-0 px-2.5 sm:px-3 py-1.5 text-sm font-medium rounded-lg border border-indigo-200 text-indigo-700 bg-indigo-50 hover:bg-indigo-100 whitespace-nowrap">
                <span className="sm:hidden">← Home</span><span className="hidden sm:inline">← Home page</span>
              </button>
            )}
          </div>
          <div className="flex items-center gap-1 sm:gap-3 shrink-0">
            <Link to="/notifications" title="Notifications" className="p-2 text-gray-500 hover:bg-gray-100 rounded-lg"><Bell size={18} /></Link>
            <div className="relative">
              <button type="button" onClick={() => setThemeOpen((o) => !o)} title="Change theme" className="flex items-center gap-1.5 px-2 py-1.5 rounded-lg border border-gray-200 hover:bg-gray-100">
                <span className="w-5 h-5 rounded-full ring-2 ring-white shadow" style={{ background: themeSw }} />
                <span className="hidden sm:inline text-sm font-medium text-gray-700">Theme</span>
              </button>
              {themeOpen && (
                <div className="tp-theme-menu absolute right-0 mt-2 w-56 max-h-[70vh] overflow-y-auto rounded-xl border border-gray-200 bg-white shadow-2xl p-2 z-[60]">
                  <p className="px-2 py-1 text-xs font-semibold text-slate-500 uppercase">Choose theme</p>
                  {THEMES.map((t) => (
                    <button key={t.id} type="button" onClick={() => chooseTheme(t.id)} className={`w-full flex items-center gap-3 px-2 py-2 rounded-lg text-left hover:bg-gray-100 ${theme === t.id ? "bg-gray-100" : ""}`}>
                      <span className="w-8 h-8 rounded-lg shadow-md shrink-0" style={{ background: t.sw }} />
                      <span className="flex-1 text-sm font-semibold text-gray-900">{t.name}</span>
                      {theme === t.id && <span className="text-green-600 text-sm font-bold">✓</span>}
                    </button>
                  ))}
                </div>
              )}
            </div>
            <button type="button" onClick={toggleDarkMode} title={darkMode ? "Light mode" : "Dark mode"} className="p-2 text-gray-500 hover:bg-gray-100 rounded-lg">
              {darkMode ? <Sun size={18} /> : <Moon size={18} />}
            </button>
            <button onClick={() => performLogout()} className="hidden sm:block p-2 text-red-500 hover:bg-red-50 rounded-lg" title="Logout"><LogOut size={18} /></button>
            <span title={user?.name || "Me"} className="w-8 h-8 bg-indigo-100 rounded-full flex items-center justify-center"><UserIcon size={16} className="text-indigo-600" /></span>
          </div>
        </header>

        <div className="flex-1 min-w-0 max-w-full overflow-x-auto p-3 pb-20 sm:p-6 sm:pb-20 md:pb-6 lg:p-8">
          <Suspense fallback={<div className="py-10 text-center text-sm text-gray-500">Loading…</div>}>
            <Outlet />
          </Suspense>
        </div>
      </main>

      <nav className={`print:hidden fixed bottom-0 left-0 right-0 z-[35] md:hidden bg-white border-t border-slate-200 shadow-[0_-2px_10px_rgba(0,0,0,0.06)] transition-transform duration-300 ${navVisible ? "translate-y-0" : "translate-y-full"}`} style={{ paddingBottom: "env(safe-area-inset-bottom)" }}>
        <div className="flex items-center justify-around px-1 py-1.5">
          {bottom.map((it) => {
            const Icon = iconOf(it.icon); const active = isActive(it.path);
            return (
              <NavLink key={it.path} to={it.path} className={`relative flex flex-col items-center justify-center min-w-[56px] py-1 px-2 rounded-xl ${active ? "text-indigo-600" : "text-slate-500"}`}>
                {active && <span className="absolute -top-1.5 w-6 h-0.5 rounded-full bg-indigo-500" />}
                <Icon size={20} strokeWidth={active ? 2.5 : 1.8} />
                <span className={`text-[10px] mt-0.5 max-w-[64px] truncate ${active ? "font-bold" : "font-medium"}`}>{it.name}</span>
              </NavLink>
            );
          })}
          <button type="button" onClick={() => setOpen(true)} className="flex flex-col items-center justify-center min-w-[56px] py-1 px-2 rounded-xl text-slate-500">
            <Menu size={20} strokeWidth={1.8} /><span className="text-[10px] mt-0.5 font-medium">More</span>
          </button>
        </div>
      </nav>
    </div>
  );
}
