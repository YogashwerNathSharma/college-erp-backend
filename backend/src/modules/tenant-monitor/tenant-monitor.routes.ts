import { Router } from "express";
import { authMiddleware } from "../../middleware/auth.middleware";
import { allowRoles } from "../../middleware/role.middleware";
import { verifySuperAdmin } from "../../middleware/superAdmin.middleware";
import {
  getTenantHealth,
  listErrorLogs,
  getErrorLogDetail,
  getErrorCodeContext,
  resolveErrorLog,
  suggestFix,
  applyFix,
  revertFix,
  getFixHistory,
} from "./tenant-monitor.controller";
import { triggerSelfTestError } from "./selftest.controller";

const router = Router();

// YNCMS problem dashboard is Super Admin only — same guard pattern as
// /api/monitoring and /api/database. Mounted additively in app.ts; does
// not alter any existing route.
router.use(authMiddleware, allowRoles("SUPER_ADMIN"), verifySuperAdmin);

// Tenant-wise health rollup (green/yellow/red per tenant)
router.get("/tenants", getTenantHealth);

// Error log list (filter by tenantId/status/severity, paginated)
router.get("/errors", listErrorLogs);

// Single error log detail (full stack trace + file/line)
router.get("/errors/:id", getErrorLogDetail);

// Read-only: real current code around the error line, with line numbers.
// Never writes anything — shows the developer exactly what to look at.
router.get("/errors/:id/code-context", getErrorCodeContext);

// Human-in-the-loop: acknowledge / resolve / ignore. Never auto-patches code.
router.patch("/errors/:id/resolve", resolveErrorLog);

// Developer picks the engine: body { provider: "GEMINI" | "OPENAI" | "ANTIGRAVITY" }.
// Always a suggestion only — never applies/commits code on its own.
router.post("/errors/:id/suggest-fix", suggestFix);

// One-click apply — ONLY works if the stored suggestion has an exact
// structured patch; fix-apply.service re-verifies the file still matches
// before writing a single character. Every apply is instantly revertable.
router.post("/errors/:id/apply-fix", applyFix);
router.get("/errors/:id/fix-history", getFixHistory);

// Revert a previously applied fix back to its exact original content.
router.post("/fixes/:fixId/revert", revertFix);

// Demo/verification only — throws a REAL error from an isolated file so
// you can see the whole capture → dashboard → AI-suggest → resolve
// pipeline work end-to-end. Touches no tenant-facing module or data.
// Safe to remove once you've verified the pipeline.
router.get("/_selftest/trigger-error", triggerSelfTestError);

export default router;
