import { Request, Response, NextFunction } from "express";
import prisma from ".././utils/prisma";

/////////////////////////
// MAINTENANCE GATE MIDDLEWARE
//
// Two-level maintenance:
//   - Soft mode  (blockApp = false): app keeps working, frontend shows a banner.
//     This middleware does NOT block anything in soft mode.
//   - Hard mode  (blockApp = true):  app is blocked for everyone except SUPER_ADMIN,
//     returning 503 so the frontend can show a maintenance page.
//
// Security notes (per ERP self-guide):
//   - Fail-OPEN: any error reading the flag -> allow the request (never lock users out
//     because of a status-lookup failure).
//   - SUPER_ADMIN is never blocked, so they can always disable maintenance.
//   - Auth / super-admin / subscription paths are skipped so login + admin stay reachable.
/////////////////////////
export interface MaintenanceStatus {
  enabled: boolean;
  message: string;
  scheduledEnd: string | null;
  blockApp: boolean;
}

const MAINTENANCE_CACHE_TTL_MS = 30 * 1000; // 30s — changes rarely, read on every request
let maintenanceCache: { data: MaintenanceStatus; expires: number } | null = null;
let maintenanceInflight: Promise<MaintenanceStatus> | null = null;

export const invalidateMaintenanceCache = (): void => {
  maintenanceCache = null;
};

export const getMaintenanceStatus = async (): Promise<MaintenanceStatus> => {
  const now = Date.now();
  if (maintenanceCache && maintenanceCache.expires > now) {
    return maintenanceCache.data;
  }
  if (!maintenanceInflight) {
    maintenanceInflight = (prisma as any).platformSetting
      .findFirst({ where: { key: "maintenance_mode" } })
      .then((setting: any): MaintenanceStatus => {
        const meta = (setting?.metadata as any) || {};
        const data: MaintenanceStatus = {
          enabled: setting?.value === "true",
          message: meta.message || "System is under maintenance",
          scheduledEnd: meta.scheduledEnd || null,
          blockApp: meta.blockApp === true,
        };
        maintenanceCache = { data, expires: Date.now() + MAINTENANCE_CACHE_TTL_MS };
        return data;
      })
      .finally(() => {
        maintenanceInflight = null;
      });
  }
  return maintenanceInflight;
};

export const maintenanceGateMiddleware = async (
  req: Request,
  res: Response,
  next: NextFunction
) => {
  try {
    const user = req.user;

    // SUPER_ADMIN is never blocked (so they can turn maintenance off).
    if (user && user.role === "SUPER_ADMIN") {
      return next();
    }

    // Never block the paths needed to log in / manage / recover.
    const skipPaths = [
      "/api/auth",
      "/api/super-admin",
      "/api/settings",
      "/api/subscriptions",
      "/api/subscription-payments",
      "/api/maintenance-status",
    ];
    const reqPath = req.originalUrl || req.path || "";
    if (skipPaths.some((p) => reqPath.startsWith(p))) {
      return next();
    }

    const { enabled, message, scheduledEnd, blockApp } = await getMaintenanceStatus();

    // Only HARD maintenance (enabled + blockApp) blocks the app.
    // Soft maintenance lets everything through (frontend shows a banner).
    if (enabled && blockApp) {
      return res.status(503).json({
        success: false,
        maintenance: true,
        message,
        scheduledEnd,
      });
    }

    return next();
  } catch (error) {
    // Fail-open: do not block the app due to a maintenance-flag lookup error.
    return next();
  }
};
