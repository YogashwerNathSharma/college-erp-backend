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
  updateStockItemHandler,
  deleteStockItemHandler,
  recordStockTransactionHandler,
  restockStockItemHandler,
  getStockTransactionsHandler,
  getBorrowersHandler,
  issueAssetHandler,
  returnAssetHandler,
  getIssueHistoryHandler,
  getAllSuppliersHandler,
  createSupplierHandler,
  updateSupplierHandler,
  deleteSupplierHandler,
  getInventoryStatsHandler,
} from "./inventory.controller";

const router = Router();

const READ_ROLES = ["ADMIN", "TENANT_ADMIN", "FOUNDER", "ACCOUNTANT", "PRINCIPAL", "SUPER_ADMIN"];
const WRITE_ROLES = ["ADMIN", "TENANT_ADMIN", "ACCOUNTANT", "SUPER_ADMIN"];
const DELETE_ROLES = ["ADMIN", "TENANT_ADMIN", "SUPER_ADMIN"];

router.use(authMiddleware, resolveTenant, resolveAcademicYear);

// Dashboard / Stats
router.get("/stats", allowRoles(...READ_ROLES), getInventoryStatsHandler);
router.get("/dashboard", allowRoles(...READ_ROLES), getInventoryStatsHandler);

// Assets
router.get("/assets", allowRoles(...READ_ROLES), getAllAssetsHandler);
router.get("/assets/:id", allowRoles(...READ_ROLES), getAssetByIdHandler);
router.post("/assets", allowRoles(...WRITE_ROLES), createAssetHandler);
router.put("/assets/:id", allowRoles(...WRITE_ROLES), updateAssetHandler);
router.delete("/assets/:id", allowRoles(...DELETE_ROLES), deleteAssetHandler);

// Stock (static routes BEFORE dynamic /:id)
router.get("/stock/transactions", allowRoles(...READ_ROLES), getStockTransactionsHandler);
router.post("/stock/transaction", allowRoles(...WRITE_ROLES), recordStockTransactionHandler);
router.get("/stock", allowRoles(...READ_ROLES), getAllStockItemsHandler);
router.post("/stock", allowRoles(...WRITE_ROLES), createStockItemHandler);
router.put("/stock/:id/restock", allowRoles(...WRITE_ROLES), restockStockItemHandler);
router.put("/stock/:id", allowRoles(...WRITE_ROLES), updateStockItemHandler);
router.delete("/stock/:id", allowRoles(...DELETE_ROLES), deleteStockItemHandler);

// Issue / Return
router.get("/issues/borrowers", allowRoles(...READ_ROLES), getBorrowersHandler);
router.get("/issues", allowRoles(...READ_ROLES), getIssueHistoryHandler);
router.post("/issues/issue", allowRoles(...WRITE_ROLES), issueAssetHandler);
router.post("/issues", allowRoles(...WRITE_ROLES), (req: any, _res: any, next: any) => {
  const b = req.body || {};
  if (b.expectedReturn && !b.expectedReturnDate) b.expectedReturnDate = b.expectedReturn;
  next();
}, issueAssetHandler);
router.put("/issues/:id/return", allowRoles(...WRITE_ROLES), (req: any, _res: any, next: any) => {
  req.body = { ...(req.body || {}), issueId: req.params.id, returnDate: req.body?.returnDate || new Date().toISOString() };
  next();
}, returnAssetHandler);
router.post("/issues/return", allowRoles(...WRITE_ROLES), returnAssetHandler);

// Suppliers
router.get("/suppliers", allowRoles(...READ_ROLES), getAllSuppliersHandler);
router.post("/suppliers", allowRoles(...WRITE_ROLES), createSupplierHandler);
router.put("/suppliers/:id", allowRoles(...WRITE_ROLES), updateSupplierHandler);
router.delete("/suppliers/:id", allowRoles(...DELETE_ROLES), deleteSupplierHandler);

export default router;
