import { useEffect, useRef, useState } from "react";
import axios from "axios";
import toast from "react-hot-toast";
import { Palette, Check } from "lucide-react";
import { API_BASE_URL } from "../config/api";
import { DASH_STYLES } from "../utils/dashboardStyleList";
import { DASH_STYLE_TO_SIDEBAR_THEME } from "../utils/dashStyleToSidebarTheme";
import { useThemeContext } from "../context/ThemeContext";

// Quick desktop-style switcher for the navbar (next to dark mode). Same save path as Settings → Desktop Style.
const API = `${API_BASE_URL}/api`;
const STYLES: [string, string][] = DASH_STYLES.map((x) => [x.id, x.name]);

export default function DesktopStyleMenu() {
  const [open, setOpen] = useState(false);
  const { setTheme } = useThemeContext();
  const [current, setCurrent] = useState<string>(() => { try { return localStorage.getItem("todayDash:styleId") || "basic"; } catch { return "basic"; } });
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const close = (e: MouseEvent) => { if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false); };
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, []);

  const apply = async (id: string) => {
    setOpen(false);
    setCurrent(id);
    try { localStorage.setItem("todayDash:styleId", id); } catch {}
    // instant: set it straight on the dashboard element, no waiting for React or the server
    document.querySelectorAll("[data-dash-root]").forEach((el) => el.setAttribute("data-dash-style", id));
    window.dispatchEvent(new Event("dashStyleChanged"));
    // keep the sidebar's color theme matching the chosen desktop style, same as the
    // Teacher/Student/Founder/Transport-Manager portals already do with their own theme picker.
    const sidebarThemeId = DASH_STYLE_TO_SIDEBAR_THEME[id]; if (sidebarThemeId) setTheme(sidebarThemeId);
    try {
      // keep every other dashboard preference exactly as it is
      const r = await axios.get(`${API}/dashboard/prefs`, { timeout: 15000 });
      const base = r.data?.data;
      if (base && Array.isArray(base.actions) && Array.isArray(base.widgets)) await axios.put(`${API}/dashboard/prefs`, { ...base, style: id });
    } catch { toast.error("Style changed here, but could not be saved to the server"); }
  };

  return (
    <div ref={ref} className="relative hidden md:block">
      <button onClick={() => setOpen((o) => !o)} aria-label="Desktop style" title="Desktop style"
        className="w-9 h-9 flex items-center justify-center rounded-lg text-slate-500 dark:text-slate-400 hover:bg-gray-100 dark:hover:bg-slate-700 transition-colors">
        <Palette size={18} />
      </button>
      {open && (
        <div className="absolute right-0 mt-2 w-52 max-h-[70vh] overflow-auto z-50 rounded-xl border border-gray-200 dark:border-slate-700 bg-white dark:bg-slate-800 shadow-xl py-1">
          <p className="px-3 py-1.5 text-[12px] font-bold uppercase tracking-wider text-gray-500 dark:text-gray-400">Desktop style</p>
          {STYLES.map(([id, name]) => (
            <button key={id} onClick={() => apply(id)} className="w-full flex items-center justify-between px-3 py-1.5 text-[14px] text-left text-gray-800 dark:text-gray-100 hover:bg-gray-100 dark:hover:bg-slate-700">
              {name}{current === id && <Check size={14} className="text-indigo-600" />}
            </button>
          ))}
          <button onClick={() => { setOpen(false); window.location.assign("/settings/desktop-style"); }} className="w-full px-3 py-1.5 mt-1 border-t border-gray-200 dark:border-slate-700 text-[13px] text-left font-semibold text-indigo-600 dark:text-indigo-300 hover:bg-gray-100 dark:hover:bg-slate-700">Preview all styles…</button>
        </div>
      )}
    </div>
  );
}
