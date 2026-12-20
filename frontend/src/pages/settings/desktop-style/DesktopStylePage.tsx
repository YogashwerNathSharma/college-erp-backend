import { useEffect, useState } from "react";
import axios from "axios";
import toast from "react-hot-toast";
import { Check, Monitor } from "lucide-react";
import { API_BASE_URL } from "../../../config/api";
import { DASH_STYLE_TO_SIDEBAR_THEME } from "../../../utils/dashStyleToSidebarTheme";
import { useThemeContext } from "../../../context/ThemeContext";
import "../../../dashboardStyles.css";
import { DASH_STYLES } from "../../../utils/dashboardStyleList";

// Desktop Style — pick how dashboard summary cards, panels, graph widgets and action tiles look.
// Saved per user together with the other dashboard preferences (/api/dashboard/prefs).
const API = `${API_BASE_URL}/api`;
const STYLES = DASH_STYLES;
const BARS = [40, 65, 50, 85, 30, 55, 95];

export default function DesktopStylePage() {
  const [current, setCurrent] = useState<string>(() => { try { return localStorage.getItem("todayDash:styleId") || "basic"; } catch { return "basic"; } });
  const [saving, setSaving] = useState<string | null>(null);
  const { setTheme } = useThemeContext();

  useEffect(() => {
    axios.get(`${API}/dashboard/prefs`, { timeout: 15000 }).then((r) => {
      const st = r.data?.data?.style;
      if (typeof st === "string" && STYLES.some((x) => x.id === st)) { setCurrent(st); try { localStorage.setItem("todayDash:styleId", st); } catch {} }
    }).catch(() => {});
  }, []);

  const apply = async (id: string) => {
    setSaving(id);
    try {
      // keep every other dashboard preference exactly as it is
      const r = await axios.get(`${API}/dashboard/prefs`, { timeout: 15000 });
      const base = r.data?.data || {};
      let local: any = {};
      try { for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i) || ""; if (k.startsWith("todayDash:prefs:v1:")) { local = JSON.parse(localStorage.getItem(k) || "{}"); break; } } } catch {}
      const merged = { ...local, ...base, style: id };
      if (!Array.isArray(merged.actions) || !Array.isArray(merged.widgets)) { toast.error("Open the Dashboard once and Save its Customize panel, then pick a style"); return; }
      await axios.put(`${API}/dashboard/prefs`, merged);
      try {
        localStorage.setItem("todayDash:styleId", id);
        for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i) || ""; if (k.startsWith("todayDash:prefs:v1:")) { localStorage.setItem(k, JSON.stringify({ ...JSON.parse(localStorage.getItem(k) || "{}"), style: id })); } }
      } catch {}
      setCurrent(id);
      // same mapping the navbar's Desktop-Style icon uses, so the sidebar theme stays in sync here too.
      const sidebarThemeId = DASH_STYLE_TO_SIDEBAR_THEME[id]; if (sidebarThemeId) setTheme(sidebarThemeId);
      toast.success("Style saved");
    } catch (e: any) {
      toast.error(e?.response?.data?.message || "Could not save style");
    } finally { setSaving(null); }
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-2">
        <Monitor className="w-6 h-6 text-indigo-600" />
        <div>
          <h1 className="text-xl font-bold text-gray-900 dark:text-white">Desktop Style</h1>
          <p className="text-sm text-gray-500 dark:text-gray-400">Choose how dashboard cards, panels, graphs and action tiles look. Your choice is saved for your login only.</p>
        </div>
      </div>
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
        {STYLES.map((st) => (
          <div key={st.id} className={`rounded-2xl border p-3 bg-gray-50 dark:bg-slate-900/40 ${current === st.id ? "border-indigo-500 ring-2 ring-indigo-300" : "border-gray-200 dark:border-slate-700"}`}>
            <div className="flex items-center justify-between mb-2">
              <div>
                <p className="font-bold text-gray-900 dark:text-white">{st.name}{current === st.id && <span className="ml-2 text-[12px] font-semibold text-indigo-600">• In use</span>}</p>
                <p className="text-[13px] text-gray-500 dark:text-gray-400">{st.hint}</p>
              </div>
              <button onClick={() => apply(st.id)} disabled={saving !== null || current === st.id}
                className="px-3 py-1.5 rounded-lg text-[13px] font-bold bg-indigo-600 hover:bg-indigo-700 text-white disabled:opacity-50 inline-flex items-center gap-1">
                {current === st.id ? <><Check className="w-4 h-4" />Selected</> : saving === st.id ? "Saving…" : "Use this"}
              </button>
            </div>
            {/* live preview — same classes the dashboard uses */}
            <div data-dash-style={st.id} className="space-y-4 p-4 pb-6">
              <div className="grid grid-cols-3 gap-3">
                <div className="dash-tile rounded-xl border bg-white dark:bg-slate-800 border-gray-200 dark:border-slate-700 p-2 text-center">
                  <span className="mx-auto mb-1 block w-6 h-6 rounded-lg bg-orange-500" />
                  <p className="text-[12px] font-bold text-gray-900 dark:text-white">Collect Fee</p>
                </div>
                <div className="dash-tile rounded-xl border bg-white dark:bg-slate-800 border-gray-200 dark:border-slate-700 p-2 text-center">
                  <span className="mx-auto mb-1 block w-6 h-6 rounded-lg bg-emerald-500" />
                  <p className="text-[12px] font-bold text-gray-900 dark:text-white">Attendance</p>
                </div>
                <div className="dash-tile rounded-xl border bg-white dark:bg-slate-800 border-gray-200 dark:border-slate-700 p-2 text-center">
                  <span className="mx-auto mb-1 block w-6 h-6 rounded-lg bg-sky-500" />
                  <p className="text-[12px] font-bold text-gray-900 dark:text-white">Admission</p>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div className="dash-kpi rounded-xl border bg-white dark:bg-slate-800 border-gray-200 dark:border-slate-700 px-3 py-2">
                  <p className="text-[12px] font-semibold text-gray-600 dark:text-gray-300">Fee collected today</p>
                  <p className="text-xl font-bold text-gray-900 dark:text-white">₹2,500</p>
                </div>
                <div className="dash-kpi rounded-xl border bg-white dark:bg-slate-800 border-gray-200 dark:border-slate-700 px-3 py-2">
                  <p className="text-[12px] font-semibold text-gray-600 dark:text-gray-300">Overdue fees</p>
                  <p className="text-xl font-bold text-red-600">₹6,500</p>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div className="dash-panel rounded-xl border bg-white dark:bg-slate-800 border-gray-200 dark:border-slate-700 p-2">
                  <p className="text-[12px] font-bold text-gray-900 dark:text-white mb-1">Last 7 days</p>
                  <div className="flex items-end gap-1 h-12">
                    {BARS.map((h, i) => <span key={i} className={`flex-1 rounded-t ${i === 6 ? "bg-orange-500" : "bg-indigo-400"}`} style={{ height: `${h}%` }} />)}
                  </div>
                </div>
                <div className="dash-panel rounded-xl border bg-white dark:bg-slate-800 border-gray-200 dark:border-slate-700 p-2">
                  <p className="text-[12px] font-bold text-gray-900 dark:text-white mb-1">Students by gender</p>
                  <div className="flex items-center gap-2">
                    <span className="w-12 h-12 rounded-full" style={{ background: "conic-gradient(#6366f1 0 55%, #ec4899 55% 100%)", WebkitMask: "radial-gradient(circle 14px at center,transparent 98%,#000 100%)", mask: "radial-gradient(circle 14px at center,transparent 98%,#000 100%)" }} />
                    <span className="text-[11px] text-gray-600 dark:text-gray-300">Boys 55%<br />Girls 45%</span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
