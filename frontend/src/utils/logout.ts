import axios from "axios";
import { getFullUrl } from "./url";

/**
 * performLogout — notify backend (records logout time + closes session),
 * then clear local auth state and redirect to login.
 *
 * Safe: the backend call is best-effort; even if it fails (network/offline),
 * we still clear local storage and redirect so the user is always logged out.
 */
export async function performLogout(redirect: boolean = true) {
  try {
    const token = localStorage.getItem("token");
    if (token) {
      await axios.post(
        getFullUrl("/api/auth/logout"),
        {},
        { headers: { Authorization: `Bearer ${token}` }, timeout: 4000 }
      );
    }
  } catch {
    // ignore — logout must always succeed locally
  } finally {
    clearStorageKeepSettings();
    if (redirect) window.location.href = "/";
  }
}

/**
 * Clear login/session data but KEEP the user's report-card toolbox settings
 * (logo/photo size, watermark, name position, template, terms, colors...).
 * Those must survive logout so every print looks the same.
 */
export function clearStorageKeepSettings() {
  // Report-card print settings + each user's Dashboard "Customize" choice
  // (todayDash:prefs:v1:<tenant>:<user> — already per tenant + per user, so safe to keep).
  const KEEP = (k: string) => k.startsWith("reportCard") || k.startsWith("todayDash:prefs:");
  const saved: [string, string][] = [];
  for (let i = 0; i < localStorage.length; i++) {
    const k = localStorage.key(i);
    if (k && KEEP(k)) saved.push([k, localStorage.getItem(k) || ""]);
  }
  localStorage.clear();
  saved.forEach(([k, v]) => localStorage.setItem(k, v));
}
