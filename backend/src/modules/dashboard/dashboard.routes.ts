import express from "express";
import { getDashboardPerformance } from "./dashboard.performance.controller";
import { getTodayDashboard } from "./dashboard.today.controller";
import { getSchoolHealth } from "./dashboard.health.controller";
import { getAcademics } from "./dashboard.academics.controller";
import { getReportsOverview } from "./dashboard.reports-overview.controller";
import { getDashboardCharts } from "./dashboard.charts.controller";
import { authMiddleware } from "../../middleware/auth.middleware";
import { resolveTenant } from "../../middleware/tenant.middleware";
import { resolveAcademicYear } from "../../middleware/academicYear.middleware";
import prisma from "../../utils/prisma";

const router = express.Router();

// Only school leadership may read dashboard data (fees, attendance, approvals). Others get 403.
const DASH_ROLES = new Set(["SUPER_ADMIN", "ADMIN", "TENANT_ADMIN", "PRINCIPAL", "FOUNDER"]);
const dashRoleGate = (req: any, res: any, next: any) => {
  if (!DASH_ROLES.has(String(req.user?.role || "").toUpperCase())) return res.status(403).json({ success: false, message: "Not allowed" });
  next();
};

// Performance controller keeps the same auth/tenant/academic-year middleware
// and response contract as the previous dashboard endpoint.
router.get("/today", authMiddleware, dashRoleGate, resolveTenant, resolveAcademicYear, getTodayDashboard);
router.get("/charts", authMiddleware, dashRoleGate, resolveTenant, resolveAcademicYear, getDashboardCharts);
// School Health Overview (optional widget, lazy-loaded). Tenant + academic-year scoped; admin/principal only.
router.get("/health", authMiddleware, dashRoleGate, resolveTenant, resolveAcademicYear, getSchoolHealth);
router.get("/academics", authMiddleware, dashRoleGate, resolveTenant, resolveAcademicYear, getAcademics);
router.get("/", authMiddleware, resolveTenant, resolveAcademicYear, getDashboardPerformance);
// Shared Reports page overview (Admin + Founder use the SAME endpoint — no duplicate logic).
router.get("/reports-overview", authMiddleware, dashRoleGate, resolveTenant, resolveAcademicYear, getReportsOverview);

// ── Dashboard "Customize" choice — saved per user on the server, so it survives
// logout / login / another device / cleared browser. Stored in SystemSetting
// (tenantId + module "dashboard-prefs" + key = userId) → no schema change.
const PREFS_MODULE = "dashboard-prefs";
router.get("/prefs", authMiddleware, async (req: any, res) => {
  try {
    const { tenantId, userId } = req.user || {};
    if (!tenantId || !userId) return res.json({ success: true, data: null });
    const row = await prisma.systemSetting.findFirst({ where: { tenantId, module: PREFS_MODULE, key: String(userId) }, select: { value: true } });
    let data: any = null;
    try { data = row?.value ? JSON.parse(row.value) : null; } catch { data = null; }
    return res.json({ success: true, data });
  } catch (e: any) {
    return res.status(500).json({ success: false, message: e.message || "Could not load dashboard settings" });
  }
});
router.put("/prefs", authMiddleware, async (req: any, res) => {
  try {
    const { tenantId, userId } = req.user || {};
    if (!tenantId || !userId) return res.status(400).json({ success: false, message: "User not found" });
    const ok = (a: any) => Array.isArray(a) && a.length <= 60 && a.every((x: any) => typeof x === "string" && x.length <= 40);
    const { actions, widgets, layout, dock, style } = req.body || {};
    if (!ok(actions) || !ok(widgets)) return res.status(400).json({ success: false, message: "Invalid dashboard settings" });
    // Widget positions: { widgetId: { x, y, w, h } } — numbers only
    const cleanLayout: Record<string, { x: number; y: number; w: number; h: number }> = {};
    if (layout && typeof layout === "object" && !Array.isArray(layout)) {
      for (const [id, b] of Object.entries<any>(layout).slice(0, 60)) {
        if (id.length > 40 || !b || ![b.x, b.y, b.w, b.h].every((n) => typeof n === "number" && Number.isFinite(n))) continue;
        cleanLayout[id] = { x: b.x, y: b.y, w: b.w, h: b.h };
      }
    }
    const cleanDock = ok(dock) ? dock : [];
    const cleanStyle = typeof style === "string" && /^[a-z0-9_]{1,20}$/.test(style) ? style : undefined;
    const value = JSON.stringify({ actions, widgets, layout: cleanLayout, dock: cleanDock, style: cleanStyle });
    await prisma.systemSetting.upsert({
      where: { tenantId_module_key: { tenantId, module: PREFS_MODULE, key: String(userId) } },
      update: { value },
      create: { tenantId, module: PREFS_MODULE, key: String(userId), value, type: "JSON", description: "Today Dashboard customize (per user)" },
    });
    return res.json({ success: true });
  } catch (e: any) {
    return res.status(500).json({ success: false, message: e.message || "Could not save dashboard settings" });
  }
});

export default router;
