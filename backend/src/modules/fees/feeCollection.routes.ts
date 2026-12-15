
import { Router } from "express";
import {
  assignFeesToStudentController,
  assignFeesToClassController,
  getStudentFeesController,
  searchStudentFeesController,
  searchStudentsAdvancedController,
  collectPaymentController,
  collectAutoSplitPaymentController,
  getCombinedReceiptController,
  applyDiscountController,
  setItemConcessionController,
  setInstallmentTransportController,
  getDefaultersController,
  getDailyCollectionController,
  getAllPaymentsController,
} from "./feeCollection.controller";
import { authMiddleware } from "../../middleware/auth.middleware";
import { resolveTenant } from "../../middleware/tenant.middleware";
import { resolveAcademicYear, requireAcademicYear } from "../../middleware/academicYear.middleware";
import { requirePermission } from "../../middleware/permission.middleware";
import { createFeeRefundController } from "./feeRefund.controller";
import { createFeeAdjustmentController } from "./feeAdjustment.controller";

const router = Router();

// All routes require authentication
// Tenant/year context is mandatory. Read-only endpoints use fees.view; mutations use fees.collect.
router.use(authMiddleware, resolveTenant, resolveAcademicYear, requireAcademicYear);

// POST routes
router.post("/assign/student", requirePermission("fees.collect"), assignFeesToStudentController);
router.post("/assign/class", requirePermission("fees.collect"), assignFeesToClassController);
router.post("/collect", requirePermission("fees.collect"), collectPaymentController);
router.post("/collect-auto", requirePermission("fees.collect"), collectAutoSplitPaymentController);
router.post("/refund", requirePermission("fees.collect"), createFeeRefundController);
router.post("/adjustment", requirePermission("fees.collect"), createFeeAdjustmentController);
router.post("/discount", requirePermission("fees.collect"), applyDiscountController);
router.post("/item-concession", requirePermission("fees.collect"), setItemConcessionController);
router.post("/item-transport", requirePermission("fees.collect"), setInstallmentTransportController);
router.post("/search-advanced", requirePermission("fees.view"), searchStudentsAdvancedController);

// GET static routes (BEFORE dynamic /:id)
router.get("/search", requirePermission("fees.view"), searchStudentFeesController);
router.get("/defaulters", requirePermission("fees.view"), getDefaultersController);
router.get("/daily-collection", requirePermission("fees.view"), getDailyCollectionController);
router.get("/all-payments", requirePermission("fees.view"), getAllPaymentsController);
router.get("/combined-receipt", requirePermission("fees.view"), getCombinedReceiptController);

// GET dynamic routes
router.get("/student/:enrollmentId", requirePermission("fees.view"), getStudentFeesController);

export default router;

