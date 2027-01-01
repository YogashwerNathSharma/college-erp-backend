// ══════════════════════════════════════════════════════════════════════
// KEEP-ALIVE SERVICE — Prevents Render Free Tier from sleeping
// ══════════════════════════════════════════════════════════════════════
// Render free tier puts services to sleep after 15 minutes of inactivity.
// This module self-pings the server every 12 minutes to keep it awake,
// but only during the active school-hours window (7:00 AM–5:00 PM IST).
// Outside that window pings are skipped and the service is allowed to
// spin down naturally, which keeps total usage safely under Render's
// 750 free-hour/month quota.
// ══════════════════════════════════════════════════════════════════════

import https from "https";
import http from "http";

// ⚡ Ping interval: 12 minutes (well within 15-min sleep threshold)
const PING_INTERVAL_MS = 12 * 60 * 1000; // 12 minutes

// ⏰ Active window: only self-ping between 7:00 AM and 5:00 PM IST.
const ACTIVE_START_MINUTES = 7 * 60;  // 7:00 AM IST
const ACTIVE_END_MINUTES = 17 * 60;   // 5:00 PM IST

const isWithinActiveWindow = (): boolean => {
  const now = new Date();
  // Server clock is UTC on Render; IST = UTC + 5:30.
  let istMinutes = now.getUTCHours() * 60 + now.getUTCMinutes() + 330;
  if (istMinutes >= 24 * 60) istMinutes -= 24 * 60;
  return istMinutes >= ACTIVE_START_MINUTES && istMinutes < ACTIVE_END_MINUTES;
};

// Server URL — auto-detected from environment
const getServerUrl = (): string => {
  // Render automatically sets RENDER_EXTERNAL_URL for web services
  if (process.env.RENDER_EXTERNAL_URL) {
    return process.env.RENDER_EXTERNAL_URL;
  }

  // Fallback: use explicitly set BACKEND_URL
  if (process.env.BACKEND_URL) {
    return process.env.BACKEND_URL;
  }

  // Last resort: localhost (for local development)
  const port = process.env.PORT || 5001;
  return `http://localhost:${port}`;
};

let keepAliveInterval: NodeJS.Timeout | null = null;
let pingCount = 0;

/**
 * Self-ping the /api/health endpoint to prevent sleep.
 * Uses native http/https module — works on ALL Node.js versions.
 */
const pingServer = () => {
  if (!isWithinActiveWindow()) {
    console.log("🏓 Keep-Alive: Outside active window (7 AM–5 PM IST) — skipping ping");
    return;
  }

  const url = `${getServerUrl()}/api/health`;
  const client = url.startsWith("https") ? https : http;

  try {
    const req = client.get(url, { timeout: 10000 }, (res) => {
      pingCount++;
      const status = res.statusCode || 0;

      // Consume response data to free up memory
      res.resume();

      if (status === 200) {
        console.log(`🏓 Keep-Alive ping #${pingCount} → OK`);
      } else {
        console.warn(`🏓 Keep-Alive ping #${pingCount} → HTTP ${status}`);
      }
    });

    req.on("error", (err: any) => {
      pingCount++;
      console.warn(`🏓 Keep-Alive ping #${pingCount} failed: ${err.message}`);
    });

    req.on("timeout", () => {
      pingCount++;
      req.destroy();
      console.warn(`🏓 Keep-Alive ping #${pingCount} → Timeout`);
    });
  } catch (error: any) {
    console.warn(`🏓 Keep-Alive error: ${error.message}`);
  }
};

/**
 * Start the keep-alive system.
 * Call once after server starts listening.
 */
export const startKeepAlive = () => {
  const serverUrl = getServerUrl();

  // Skip in local development unless explicitly enabled
  if (serverUrl.includes("localhost") && process.env.KEEP_ALIVE !== "true") {
    console.log("🏓 Keep-Alive: Skipped (local dev — set KEEP_ALIVE=true to enable)");
    return;
  }

  console.log(`🏓 Keep-Alive: ACTIVE — pinging ${serverUrl}/api/health every 12 min, only between 7 AM–5 PM IST`);
  console.log("🏓 Server will NOT sleep on Render free tier during active hours");

  // First ping after 30 seconds (let server fully initialize)
  setTimeout(() => {
    pingServer();

    // Then every 12 minutes
    keepAliveInterval = setInterval(pingServer, PING_INTERVAL_MS);
  }, 30000);
};

/**
 * Stop the keep-alive system (called during graceful shutdown).
 */
export const stopKeepAlive = () => {
  if (keepAliveInterval) {
    clearInterval(keepAliveInterval);
    keepAliveInterval = null;
    console.log("🏓 Keep-Alive: Stopped");
  }
};
