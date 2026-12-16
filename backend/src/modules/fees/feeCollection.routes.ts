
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
import { requirePermission } from "../../middleware/permission.middleware";

const router = Router();

// All routes require authentication
router.use(authMiddleware);

// POST routes
router.post("/assign/student", requirePermission("fees.collect"), assignFeesToStudentController);
router.post("/assign/class", requirePermission("fees.collect"), assignFeesToClassController);
router.post("/collect", requirePermission("fees.collect"), collectPaymentController);
router.post("/collect-auto", requirePermission("fees.collect"), collectAutoSplitPaymentController);
router.post("/discount", requirePermission("fees.edit"), applyDiscountController);
router.post("/item-concession", requirePermission("fees.edit"), setItemConcessionController);
router.post("/item-transport", requirePermission("fees.edit"), setInstallmentTransportController);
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

