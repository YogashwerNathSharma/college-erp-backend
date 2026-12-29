import { useEffect, useState, type ReactNode, type ComponentType } from "react";
import { ChevronRight } from "lucide-react";

// ═══════════════════════════════════════════════════════════════════════
// 🧩 Dashboard Design Kit
//
// The ONE place with the exact tile / KPI-card / panel markup that the
// Main Dashboard (pages/dashboard/TodayDashboard.tsx) uses — colors,
// classes, spacing, hover effects, all copied verbatim from there. Any
// module dashboard (Fees, Attendance, Exams, ...) that renders its cards
// with THESE components will automatically:
//   1. Look identical to the Main Dashboard.
//   2. Follow whichever "Desktop Style" (Settings → Desktop Style /
//      navbar palette icon) the Admin picked — because these components
//      use the same `.dash-tile` / `.dash-kpi` / `.dash-panel` CSS classes
//      that dashboardStyles.css scopes by `[data-dash-style]`.
//
// Nothing here changes TodayDashboard.tsx itself — it keeps its own
// inline copies (safer: zero risk of this file's changes ever touching
// the page that already works). This is a NEW, separate, additive kit
// that other pages opt into one at a time.
// ═══════════════════════════════════════════════════════════════════════

export type DashTone =
  | "orange" | "green" | "blue" | "red" | "purple"
  | "amber" | "teal" | "pink" | "indigo" | "cyan";

export const DASH_TONE: Record<DashTone, { icon: string; text: string; soft: string; border: string; solid: string }> = {
  orange: { icon: "text-orange-600 dark:text-orange-400", text: "text-orange-700 dark:text-orange-300", soft: "bg-orange-50 dark:bg-orange-500/10", border: "border-orange-300 dark:border-orange-500/40", solid: "bg-orange-600 hover:bg-orange-700 text-white" },
  green: { icon: "text-green-600 dark:text-green-400", text: "text-green-700 dark:text-green-300", soft: "bg-green-50 dark:bg-green-500/10", border: "border-green-300 dark:border-green-500/40", solid: "bg-green-600 hover:bg-green-700 text-white" },
  blue: { icon: "text-blue-600 dark:text-blue-400", text: "text-blue-700 dark:text-blue-300", soft: "bg-blue-50 dark:bg-blue-500/10", border: "border-blue-300 dark:border-blue-500/40", solid: "bg-blue-600 hover:bg-blue-700 text-white" },
  red: { icon: "text-red-600 dark:text-red-400", text: "text-red-700 dark:text-red-300", soft: "bg-red-50 dark:bg-red-500/10", border: "border-red-300 dark:border-red-500/40", solid: "bg-red-600 hover:bg-red-700 text-white" },
  purple: { icon: "text-violet-600 dark:text-violet-400", text: "text-violet-700 dark:text-violet-300", soft: "bg-violet-50 dark:bg-violet-500/10", border: "border-violet-300 dark:border-violet-500/40", solid: "bg-violet-600 hover:bg-violet-700 text-white" },
  amber: { icon: "text-amber-600 dark:text-amber-400", text: "text-amber-700 dark:text-amber-300", soft: "bg-amber-50 dark:bg-amber-500/10", border: "border-amber-300 dark:border-amber-500/40", solid: "bg-amber-500 hover:bg-amber-600 text-amber-950" },
  teal: { icon: "text-teal-600 dark:text-teal-400", text: "text-teal-700 dark:text-teal-300", soft: "bg-teal-50 dark:bg-teal-500/10", border: "border-teal-300 dark:border-teal-500/40", solid: "bg-teal-600 hover:bg-teal-700 text-white" },
  pink: { icon: "text-pink-600 dark:text-pink-400", text: "text-pink-700 dark:text-pink-300", soft: "bg-pink-50 dark:bg-pink-500/10", border: "border-pink-300 dark:border-pink-500/40", solid: "bg-pink-600 hover:bg-pink-700 text-white" },
  indigo: { icon: "text-indigo-600 dark:text-indigo-400", text: "text-indigo-700 dark:text-indigo-300", soft: "bg-indigo-50 dark:bg-indigo-500/10", border: "border-indigo-300 dark:border-indigo-500/40", solid: "bg-indigo-600 hover:bg-indigo-700 text-white" },
  cyan: { icon: "text-cyan-600 dark:text-cyan-400", text: "text-cyan-700 dark:text-cyan-300", soft: "bg-cyan-50 dark:bg-cyan-500/10", border: "border-cyan-300 dark:border-cyan-500/40", solid: "bg-cyan-600 hover:bg-cyan-700 text-white" },
};

const KPI_TINT: Record<DashTone, string> = {
  orange: "from-orange-50 via-white to-white border-orange-200 hover:border-orange-300 dark:from-orange-500/10 dark:via-slate-800 dark:to-slate-800 dark:border-orange-500/30",
  green: "from-emerald-50 via-white to-white border-emerald-200 hover:border-emerald-300 dark:from-emerald-500/10 dark:via-slate-800 dark:to-slate-800 dark:border-emerald-500/30",
  blue: "from-sky-50 via-white to-white border-sky-200 hover:border-sky-300 dark:from-sky-500/10 dark:via-slate-800 dark:to-slate-800 dark:border-sky-500/30",
  red: "from-rose-50 via-white to-white border-rose-200 hover:border-rose-300 dark:from-rose-500/10 dark:via-slate-800 dark:to-slate-800 dark:border-rose-500/30",
  purple: "from-violet-50 via-white to-white border-violet-200 hover:border-violet-300 dark:from-violet-500/10 dark:via-slate-800 dark:to-slate-800 dark:border-violet-500/30",
  amber: "from-amber-50 via-white to-white border-amber-200 hover:border-amber-300 dark:from-amber-500/10 dark:via-slate-800 dark:to-slate-800 dark:border-amber-500/30",
  teal: "from-teal-50 via-white to-white border-teal-200 hover:border-teal-300 dark:from-teal-500/10 dark:via-slate-800 dark:to-slate-800 dark:border-teal-500/30",
  pink: "from-pink-50 via-white to-white border-pink-200 hover:border-pink-300 dark:from-pink-500/10 dark:via-slate-800 dark:to-slate-800 dark:border-pink-500/30",
  indigo: "from-indigo-50 via-white to-white border-indigo-200 hover:border-indigo-300 dark:from-indigo-500/10 dark:via-slate-800 dark:to-slate-800 dark:border-indigo-500/30",
  cyan: "from-cyan-50 via-white to-white border-cyan-200 hover:border-cyan-300 dark:from-cyan-500/10 dark:via-slate-800 dark:to-slate-800 dark:border-cyan-500/30",
};

const TILE_STYLE: Record<DashTone, { card: string; chip: string }> = {
  orange: { card: "bg-gradient-to-br from-orange-100 via-orange-50 to-amber-50 border-orange-200 hover:border-orange-400 dark:from-orange-500/25 dark:via-slate-800 dark:to-slate-800 dark:border-orange-500/40", chip: "bg-gradient-to-br from-orange-500 to-amber-500 shadow-orange-500/40" },
  green: { card: "bg-gradient-to-br from-emerald-100 via-emerald-50 to-lime-50 border-emerald-200 hover:border-emerald-400 dark:from-emerald-500/25 dark:via-slate-800 dark:to-slate-800 dark:border-emerald-500/40", chip: "bg-gradient-to-br from-emerald-500 to-green-600 shadow-emerald-500/40" },
  blue: { card: "bg-gradient-to-br from-sky-100 via-blue-50 to-indigo-50 border-blue-200 hover:border-blue-400 dark:from-blue-500/25 dark:via-slate-800 dark:to-slate-800 dark:border-blue-500/40", chip: "bg-gradient-to-br from-sky-500 to-blue-600 shadow-blue-500/40" },
  red: { card: "bg-gradient-to-br from-rose-100 via-red-50 to-orange-50 border-rose-200 hover:border-rose-400 dark:from-rose-500/25 dark:via-slate-800 dark:to-slate-800 dark:border-rose-500/40", chip: "bg-gradient-to-br from-rose-500 to-red-600 shadow-rose-500/40" },
  purple: { card: "bg-gradient-to-br from-violet-100 via-purple-50 to-fuchsia-50 border-violet-200 hover:border-violet-400 dark:from-violet-500/25 dark:via-slate-800 dark:to-slate-800 dark:border-violet-500/40", chip: "bg-gradient-to-br from-violet-500 to-purple-600 shadow-violet-500/40" },
  amber: { card: "bg-gradient-to-br from-amber-100 via-yellow-50 to-orange-50 border-amber-200 hover:border-amber-400 dark:from-amber-500/25 dark:via-slate-800 dark:to-slate-800 dark:border-amber-500/40", chip: "bg-gradient-to-br from-amber-400 to-orange-500 shadow-amber-500/40" },
  teal: { card: "bg-gradient-to-br from-teal-100 via-teal-50 to-cyan-50 border-teal-200 hover:border-teal-400 dark:from-teal-500/25 dark:via-slate-800 dark:to-slate-800 dark:border-teal-500/40", chip: "bg-gradient-to-br from-teal-500 to-emerald-600 shadow-teal-500/40" },
  pink: { card: "bg-gradient-to-br from-pink-100 via-pink-50 to-rose-50 border-pink-200 hover:border-pink-400 dark:from-pink-500/25 dark:via-slate-800 dark:to-slate-800 dark:border-pink-500/40", chip: "bg-gradient-to-br from-pink-500 to-fuchsia-600 shadow-pink-500/40" },
  indigo: { card: "bg-gradient-to-br from-indigo-100 via-indigo-50 to-violet-50 border-indigo-200 hover:border-indigo-400 dark:from-indigo-500/25 dark:via-slate-800 dark:to-slate-800 dark:border-indigo-500/40", chip: "bg-gradient-to-br from-indigo-500 to-violet-600 shadow-indigo-500/40" },
  cyan: { card: "bg-gradient-to-br from-cyan-100 via-cyan-50 to-sky-50 border-cyan-200 hover:border-cyan-400 dark:from-cyan-500/25 dark:via-slate-800 dark:to-slate-800 dark:border-cyan-500/40", chip: "bg-gradient-to-br from-cyan-500 to-sky-600 shadow-cyan-500/40" },
};

/**
 * Wrap a module dashboard's content with this so it picks up the Admin's
 * chosen "Desktop Style" (same `data-dash-root`/`data-dash-style` contract
 * TodayDashboard.tsx uses). Without this wrapper the Dash* components below
 * still render correctly, just always in the "basic" look.
 */
export function DashRoot({ children, className = "" }: { children: ReactNode; className?: string }) {
  const [style, setStyle] = useState<string>(() => {
    try { return localStorage.getItem("todayDash:styleId") || "basic"; } catch { return "basic"; }
  });
  useEffect(() => {
    const sync = () => { try { setStyle(localStorage.getItem("todayDash:styleId") || "basic"); } catch {} };
    window.addEventListener("storage", sync);
    window.addEventListener("dashStyleChanged", sync);
    return () => { window.removeEventListener("storage", sync); window.removeEventListener("dashStyleChanged", sync); };
  }, []);
  return <div data-dash-root="1" data-dash-style={style} className={className}>{children}</div>;
}

/** Panel wrapper — same classes TodayDashboard.tsx's `panel` constant uses. */
export function DashPanel({ children, className = "" }: { children: ReactNode; className?: string }) {
  return (
    <div className={`bg-white dark:bg-slate-800 border border-gray-200 dark:border-slate-700 rounded-xl min-w-0 dash-panel ${className}`}>
      {children}
    </div>
  );
}

export interface DashQuickActionTileProps {
  icon: ComponentType<{ className?: string; strokeWidth?: number }>;
  label: string;
  hint: string;
  tone: DashTone;
  onClick: () => void;
  alert?: boolean;
}

/** Quick-action tile — identical markup/classes to the Main Dashboard's tiles. */
export function DashQuickActionTile({ icon: Icon, label, hint, tone, onClick, alert }: DashQuickActionTileProps) {
  const s = TILE_STYLE[tone];
  return (
    <button onClick={onClick} title={`${label} — ${hint}`}
      className={`dash-tile group relative min-w-0 text-left p-2.5 rounded-xl border shadow-sm hover:shadow-lg hover:-translate-y-0.5 transition-all duration-200 ${s.card}`}>
      <div className="flex items-center gap-2 xl:flex-col xl:gap-1 xl:text-center">
        <span className={`w-9 h-9 flex-none rounded-xl flex items-center justify-center shadow-md group-hover:scale-110 transition-transform ${s.chip}`}>
          <Icon className="w-5 h-5 text-white" strokeWidth={2.3} />
        </span>
        <div className="min-w-0 xl:w-full">
          <p className="text-[15px] xl:text-[13px] font-bold leading-tight line-clamp-2 break-words text-gray-900 dark:text-white">{label}</p>
          <p className={`text-[13px] truncate ${alert ? "text-red-600 dark:text-red-400 font-semibold" : "text-gray-600 dark:text-gray-300"}`}>
            {alert && <span className="inline-block w-1.5 h-1.5 rounded-full bg-red-500 animate-pulse mr-1 align-middle" />}{hint}
          </p>
        </div>
      </div>
    </button>
  );
}

export interface DashKpiCardProps {
  label: string;
  value: ReactNode;
  sub?: string;
  tone: DashTone;
  onClick?: () => void;
  linkLabel?: string;
  loading?: boolean;
  icon?: ComponentType<{ className?: string; strokeWidth?: number }>;
}

/** KPI summary card — identical markup/classes to the Main Dashboard's KPI cards. */
export function DashKpiCard({ label, value, sub, tone, onClick, linkLabel, loading, icon: Icon }: DashKpiCardProps) {
  const t = DASH_TONE[tone];
  const chip = TILE_STYLE[tone].chip;
  const Wrapper = onClick ? "button" : "div";
  return (
    <Wrapper onClick={onClick} className={`dash-kpi relative min-w-0 text-left px-3 py-2.5 rounded-xl border overflow-hidden bg-gradient-to-br hover:shadow-md hover:-translate-y-px transition w-full ${KPI_TINT[tone]}`}>
      <span className={`absolute left-0 top-0 bottom-0 w-1 ${t.solid.split(" ")[0]}`} />
      <div className="flex items-center justify-between gap-2 mb-1">
        <div className="flex items-center gap-2 min-w-0">
          {Icon && (
            <span className={`w-8 h-8 flex-none rounded-lg flex items-center justify-center shadow-sm ${chip}`}>
              <Icon className="w-4 h-4 text-white" strokeWidth={2.3} />
            </span>
          )}
          <p className="text-[15px] font-semibold text-gray-600 dark:text-gray-300 truncate">{label}</p>
        </div>
        {linkLabel && (
          <span className={`text-[13px] font-bold flex items-center flex-none ${t.text}`}>{linkLabel}<ChevronRight className="w-3.5 h-3.5" /></span>
        )}
      </div>
      <p className={`text-2xl font-bold leading-tight ${tone === "red" ? DASH_TONE.red.text : "text-gray-900 dark:text-white"}`}>
        {loading ? <span className="inline-block w-24 h-6 rounded bg-gray-200 dark:bg-slate-700 animate-pulse" /> : value}
      </p>
      {sub !== undefined && <p className="text-[13px] text-gray-500 dark:text-gray-400 truncate" title={sub}>{sub || "\u00A0"}</p>}
    </Wrapper>
  );
}
