import express from "express";
import { getDashboardPerformance } from "./dashboard.performance.controller";
import { getTodayDashboard } from "./dashboard.today.controller";
import { authMiddleware } from "../../middleware/auth.middleware";
import { resolveTenant } from "../../middleware/tenant.middleware";
import { resolveAcademicYear } from "../../middleware/academicYear.middleware";
import prisma from "../../utils/prisma";

const router = express.Router();

// Performance controller keeps the same auth/tenant/academic-year middleware
// and response contract as the previous dashboard endpoint.
router.get("/today", authMiddleware, resolveTenant, resolveAcademicYear, getTodayDashboard);
router.get("/", authMiddleware, resolveTenant, resolveAcademicYear, getDashboardPerformance);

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
    const { actions, widgets } = req.body || {};
    if (!ok(actions) || !ok(widgets)) return res.status(400).json({ success: false, message: "Invalid dashboard settings" });
    const value = JSON.stringify({ actions, widgets });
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
