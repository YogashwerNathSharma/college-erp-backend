import { Router } from "express";
import { authMiddleware } from "../../middleware/auth.middleware";
import { resolveTenant } from "../../middleware/tenant.middleware";
import { resolveAcademicYear } from "../../middleware/academicYear.middleware";
import { allowRoles } from "../../middleware/role.middleware";
import {
  incomeStatementController,
  expenseStatementController,
  combinedLedgerController,
  trialBalanceController,
  inventoryValuationController,
  financeDashboardController,
} from "./financeReports.controller";
import {
  incomeStatementPdfHandler,
  expenseStatementPdfHandler,
  combinedLedgerPdfHandler,
  trialBalancePdfHandler,
  inventoryValuationPdfHandler,
} from "./finance-pdf.controller";

const router = Router();

router.use(authMiddleware, resolveTenant, resolveAcademicYear, allowRoles("ADMIN", "FOUNDER", "SUPER_ADMIN"));

// Dashboard (overview numbers for the Finance landing page)
router.get("/dashboard", financeDashboardController);

// JSON report endpoints (consumed by the frontend tables/print view)
router.get("/income-statement", incomeStatementController);
router.get("/expense-statement", expenseStatementController);
router.get("/combined-ledger", combinedLedgerController);
router.get("/trial-balance", trialBalanceController);
router.get("/inventory-valuation", inventoryValuationController);

// Printable PDF endpoints — same reports, rendered server-side with
// PDFKit (the same library/pattern used by fees/fee-receipt-pdf.service.ts).
router.get("/income-statement/pdf", incomeStatementPdfHandler);
router.get("/expense-statement/pdf", expenseStatementPdfHandler);
router.get("/combined-ledger/pdf", combinedLedgerPdfHandler);
router.get("/trial-balance/pdf", trialBalancePdfHandler);
router.get("/inventory-valuation/pdf", inventoryValuationPdfHandler);

export default router;
