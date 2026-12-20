import { useEffect, useState } from "react";
import axios from "axios";
import { getFullUrl } from "../utils/url";

// Shown on every page while a school backup is running (manual or scheduled).
// Only the school ADMIN sees it (the backup API is ADMIN only). Checks every 15 s,
// and only while the browser tab is open and visible.
export default function BackupRunningBanner() {
  const [running, setRunning] = useState(false);

  useEffect(() => {
    let user: any = {};
    try { user = JSON.parse(localStorage.getItem("user") || "{}"); } catch { /* ignore */ }
    if (String(user?.role || "").toUpperCase() !== "ADMIN") return;

    let stopped = false;
    let timer: ReturnType<typeof setTimeout> | null = null;
    const check = async () => {
      let isRunning = false;
      if (!document.hidden) {
        try {
          const res = await axios.get(getFullUrl("/api/backup/status"), {
            headers: { Authorization: `Bearer ${localStorage.getItem("token")}` },
          });
          isRunning = !!res.data?.data?.running;
          if (!stopped) setRunning(isRunning);
        } catch {
          /* a failed check must never disturb the page */
        }
      }
      // Poll every 15s while a backup is active, every 60s when idle (cuts idle API load by 75%).
      if (!stopped) timer = setTimeout(check, isRunning ? 15000 : 60000);
    };
    check();
    return () => { stopped = true; if (timer) clearTimeout(timer); };
  }, []);

  if (!running) return null;

  return (
    <div
      role="status"
      className="flex items-center gap-3 px-4 py-2.5 bg-amber-50 dark:bg-amber-900/30 border-b border-amber-200 dark:border-amber-700 text-amber-800 dark:text-amber-200 text-sm font-medium"
    >
      <span className="inline-block w-4 h-4 rounded-full border-2 border-amber-400 border-t-transparent animate-spin" />
      <span>Backup is running — please don't close the ERP until it finishes.</span>
    </div>
  );
}
