import { Router } from "express";
import { authMiddleware } from "../../middleware/auth.middleware";
import { resolveTenant } from "../../middleware/tenant.middleware";
import { resolveAcademicYear } from "../../middleware/academicYear.middleware";
import { allowRoles } from "../../middleware/role.middleware";
import {
  createAssetHandler,
  getAllAssetsHandler,
  getAssetByIdHandler,
  updateAssetHandler,
  deleteAssetHandler,
  createStockItemHandler,
  getAllStockItemsHandler,
  recordStockTransactionHandler,
  issueAssetHandler,
  returnAssetHandler,
  getIssueHistoryHandler,
  getInventoryStatsHandler, updateStockItemHandler } from "./inventory.controller";

const router = Router();

router.use(authMiddleware, resolveTenant, resolveAcademicYear);

// ============================================
// DASHBOARD / STATS
// ============================================
router.get("/stats", allowRoles("ADMIN", "FOUNDER"), getInventoryStatsHandler);
router.get("/dashboard", allowRoles("ADMIN", "FOUNDER"), getInventoryStatsHandler); // Frontend alias

// ============================================
// ASSET ROUTES
// ============================================
router.get("/assets", getAllAssetsHandler);
router.get("/assets/:id", getAssetByIdHandler);
router.post("/assets", allowRoles("ADMIN"), createAssetHandler);
router.put("/assets/:id", allowRoles("ADMIN"), updateAssetHandler);
router.delete("/assets/:id", allowRoles("ADMIN"), deleteAssetHandler);

// ============================================
// STOCK ROUTES
// ============================================
router.get("/stock", getAllStockItemsHandler);
router.post("/stock", allowRoles("ADMIN"), createStockItemHandler);
router.put("/stock/:id", allowRoles("ADMIN"), updateStockItemHandler);
router.post("/stock/transaction", allowRoles("ADMIN"), recordStockTransactionHandler);

// ============================================
// ISSUE / RETURN ROUTES
// ============================================
router.get("/issues", getIssueHistoryHandler);
router.post("/issues/issue", allowRoles("ADMIN"), issueAssetHandler);
// Asset Issue page: POST /issues (field expectedReturn) and PUT /issues/:id/return
router.post("/issues", allowRoles("ADMIN"), (req: any, _res: any, next: any) => {
  const b = req.body || {};
  if (b.expectedReturn && !b.expectedReturnDate) b.expectedReturnDate = b.expectedReturn;
  next();
}, issueAssetHandler);
router.put("/issues/:id/return", allowRoles("ADMIN"), (req: any, _res: any, next: any) => {
  req.body = { ...(req.body || {}), issueId: req.params.id, returnDate: req.body?.returnDate || new Date().toISOString() };
  next();
}, returnAssetHandler);
router.post("/issues/return", allowRoles("ADMIN"), returnAssetHandler);

export default router;
