import { Router } from "express";
import { authMiddleware } from "../../middleware/auth.middleware";
import { resolveTenant } from "../../middleware/tenant.middleware";
import { resolveAcademicYear } from "../../middleware/academicYear.middleware";
import { allowRoles } from "../../middleware/role.middleware";
import {
  incomeStatementController,
  expenseStatementController,
  combinedLedgerController,
  cashBankBookController,
  duesAgingController,
  payrollSummaryController,
  gatewaySummaryController,
  subscriptionSpendController,
  erpOverviewController,
  trialBalanceController,
  inventoryValuationController,
  financeDashboardController,
} from "./financeReports.controller";
import {
  incomeStatementPdfHandler,
  expenseStatementPdfHandler,
  combinedLedgerPdfHandler,
  cashBankBookPdfHandler,
  duesAgingPdfHandler,
  payrollSummaryPdfHandler,
  trialBalancePdfHandler,
  inventoryValuationPdfHandler,
} from "./finance-pdf.controller";

const router = Router();

const READ_ROLES = ["ADMIN", "TENANT_ADMIN", "FOUNDER", "ACCOUNTANT", "PRINCIPAL", "SUPER_ADMIN"];

router.use(authMiddleware, resolveTenant, resolveAcademicYear, allowRoles(...READ_ROLES));

// Command Center & Deep ERP Hub
router.get("/dashboard", financeDashboardController);
router.get("/erp-overview", erpOverviewController);

// JSON report endpoints
router.get("/income-statement", incomeStatementController);
router.get("/expense-statement", expenseStatementController);
router.get("/combined-ledger", combinedLedgerController);
router.get("/cash-bank-book", cashBankBookController);
router.get("/dues-aging", duesAgingController);
router.get("/payroll-summary", payrollSummaryController);
router.get("/gateway-summary", gatewaySummaryController);
router.get("/subscription-spend", subscriptionSpendController);
router.get("/trial-balance", trialBalanceController);
router.get("/inventory-valuation", inventoryValuationController);

// Printable PDF endpoints (PDFKit)
router.get("/income-statement/pdf", incomeStatementPdfHandler);
router.get("/expense-statement/pdf", expenseStatementPdfHandler);
router.get("/combined-ledger/pdf", combinedLedgerPdfHandler);
router.get("/cash-bank-book/pdf", cashBankBookPdfHandler);
router.get("/dues-aging/pdf", duesAgingPdfHandler);
router.get("/payroll-summary/pdf", payrollSummaryPdfHandler);
router.get("/trial-balance/pdf", trialBalancePdfHandler);
router.get("/inventory-valuation/pdf", inventoryValuationPdfHandler);

export default router;
