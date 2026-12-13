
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
  getStudentFeeCardController,
  applyDiscountController,
  setItemConcessionController,
  setInstallmentTransportController,
  getDefaultersController,
  getDailyCollectionController,
  getAllPaymentsController,
} from "./feeCollection.controller";
import { authMiddleware } from "../../middleware/auth.middleware";

const router = Router();

// All routes require authentication
router.use(authMiddleware);

// POST routes
router.post("/assign/student", assignFeesToStudentController);
router.post("/assign/class", assignFeesToClassController);
router.post("/collect", collectPaymentController);
router.post("/collect-auto", collectAutoSplitPaymentController);
router.post("/discount", applyDiscountController);
router.post("/item-concession", setItemConcessionController);
router.post("/item-transport", setInstallmentTransportController);
router.post("/search-advanced", searchStudentsAdvancedController);

// GET static routes (BEFORE dynamic /:id)
router.get("/search", searchStudentFeesController);
router.get("/defaulters", getDefaultersController);
router.get("/daily-collection", getDailyCollectionController);
router.get("/all-payments", getAllPaymentsController);
router.get("/combined-receipt", getCombinedReceiptController);
router.get("/fee-card", getStudentFeeCardController);

// GET dynamic routes
router.get("/student/:enrollmentId", getStudentFeesController);

export default router;

