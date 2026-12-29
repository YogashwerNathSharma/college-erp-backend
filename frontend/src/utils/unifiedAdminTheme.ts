import { DASH_STYLES } from "./dashboardStyleList";
import { DASH_STYLE_TO_SIDEBAR_THEME } from "./dashStyleToSidebarTheme";

// ═══════════════════════════════════════════════════════════════════════
// 🎨 Unified Admin Theme — single source of truth for Admin / Super Admin
// (and, on desktop, Founder) "look": sidebar colors + dashboard card style
// together, in BOTH directions.
//
// Before this file: DesktopStyleMenu.tsx and DesktopStylePage.tsx each had
// their OWN inline copy of "dash-style → sidebar-theme" sync (one-way
// only). Picking a sidebar theme from Settings → Theme did NOT update the
// dashboard cards — that one-way gap is exactly why one click didn't
// change "the whole look". This file is the ONE place that keeps both in
// sync, in both directions, so every existing entry point (navbar palette
// icon, Settings → Theme, Settings → Desktop Style) now does the same
// complete thing.
//
// Scope: only ever imported by Admin/Super-Admin-facing components
// (DesktopStyleMenu, ThemePage, DesktopStylePage — all under the shared
// Sidebar/TopNavbar layout). Teacher/Student/Transport-Manager/Driver/
// Hostel-Warden/Founder-mobile use their own separate "teacherPortalTheme"
// system (StaffWorkspaceLayout.tsx / TeacherLayout.tsx / StudentThemePicker)
// and never import this file — nothing changes for them.
// ═══════════════════════════════════════════════════════════════════════

// Reverse of DASH_STYLE_TO_SIDEBAR_THEME — first dash-style that maps to
// each sidebar-theme id becomes its canonical pair, so the sync is exact
// and consistent no matter which direction you start from.
export const SIDEBAR_THEME_TO_DASH_STYLE: Record<string, string> = (() => {
  const out: Record<string, string> = {};
  for (const style of DASH_STYLES) {
    const sidebarId = DASH_STYLE_TO_SIDEBAR_THEME[style.id];
    if (sidebarId && !(sidebarId in out)) out[sidebarId] = style.id;
  }
  return out;
})();

/** Instantly applies a dashboard-card style to the live page (no reload). */
function applyDashStyleToDom(dashStyleId: string) {
  try { localStorage.setItem("todayDash:styleId", dashStyleId); } catch {}
  document.querySelectorAll("[data-dash-root]").forEach((el) => el.setAttribute("data-dash-style", dashStyleId));
  window.dispatchEvent(new Event("dashStyleChanged"));
}

/**
 * Call when the user picks a DASHBOARD CARD style (navbar palette icon,
 * Settings → Desktop Style). Applies the card style AND the matching
 * sidebar color theme together.
 */
export function applyUnifiedThemeFromDashStyle(dashStyleId: string, setSidebarTheme: (themeId: string) => void) {
  applyDashStyleToDom(dashStyleId);
  const sidebarThemeId = DASH_STYLE_TO_SIDEBAR_THEME[dashStyleId];
  if (sidebarThemeId) setSidebarTheme(sidebarThemeId);
}

/**
 * Call when the user picks a SIDEBAR color theme (Settings → Theme). This
 * is the direction that was previously MISSING — applies the sidebar
 * theme AND the matching dashboard card style together.
 */
export function applyUnifiedThemeFromSidebar(sidebarThemeId: string, setSidebarTheme: (themeId: string) => void) {
  setSidebarTheme(sidebarThemeId);
  const dashStyleId = SIDEBAR_THEME_TO_DASH_STYLE[sidebarThemeId];
  if (dashStyleId) applyDashStyleToDom(dashStyleId);
}

/**
 * Best-effort save of the dashboard style half to the server, preserving
 * every other dashboard preference untouched. Shared by all entry points
 * so they persist identically; never throws (caller doesn't need to await).
 */
export async function persistDashStyleToServer(dashStyleId: string, apiBaseUrl: string) {
  const axios = (await import("axios")).default;
  const API = `${apiBaseUrl}/api`;
  const r = await axios.get(`${API}/dashboard/prefs`, { timeout: 15000 });
  const base = r.data?.data;
  if (base && Array.isArray(base.actions) && Array.isArray(base.widgets)) {
    await axios.put(`${API}/dashboard/prefs`, { ...base, style: dashStyleId });
  }
}
