import { Response } from "express";
import * as reportsService from "./financeReports.service";
import { academicYearFilter } from "../../middleware/academicYear.middleware";

// Fail-closed for tenants (sentinel matches nothing); SUPER_ADMIN returns undefined (all years).
const yearId = (req: any): string | undefined => academicYearFilter(req).academicYearId || req.academicYearId;

const getFilters = (req: any) => ({
  fromDate: req.query.fromDate as string | undefined,
  toDate: req.query.toDate as string | undefined,
  refresh: req.query.refresh === "true",
});

export const incomeStatementController = async (req: any, res: Response) => {
  try {
    const data = await reportsService.getIncomeStatement(req.tenantId, yearId(req), getFilters(req));
    res.json({ success: true, data });
  } catch (err: any) {
    res.status(500).json({ success: false, message: err.message });
  }
};

export const expenseStatementController = async (req: any, res: Response) => {
  try {
    const data = await reportsService.getExpenseStatement(req.tenantId, yearId(req), getFilters(req));
    res.json({ success: true, data });
  } catch (err: any) {
    res.status(500).json({ success: false, message: err.message });
  }
};

export const combinedLedgerController = async (req: any, res: Response) => {
  try {
    const { page, limit, type, source, mode, search, sort } = req.query;
    const data = await reportsService.getCombinedLedger(req.tenantId, yearId(req), {
      ...getFilters(req),
      type: type as string | undefined,
      source: source as string | undefined,
      mode: mode as string | undefined,
      search: search as string | undefined,
      sort: sort === "desc" ? "desc" : "asc",
      page: page ? parseInt(page, 10) : undefined,
      limit: limit ? parseInt(limit, 10) : undefined,
    });
    res.json({ success: true, data });
  } catch (err: any) {
    res.status(500).json({ success: false, message: err.message });
  }
};

export const cashBankBookController = async (req: any, res: Response) => {
  try {
    const data = await reportsService.getCashBankBook(req.tenantId, yearId(req), getFilters(req));
    res.json({ success: true, data });
  } catch (err: any) {
    res.status(500).json({ success: false, message: err.message });
  }
};

export const duesAgingController = async (req: any, res: Response) => {
  try {
    const data = await reportsService.getDuesAgingSummary(req.tenantId, yearId(req));
    res.json({ success: true, data });
  } catch (err: any) {
    res.status(500).json({ success: false, message: err.message });
  }
};

export const payrollSummaryController = async (req: any, res: Response) => {
  try {
    const data = await reportsService.getPayrollSummary(req.tenantId, yearId(req));
    res.json({ success: true, data });
  } catch (err: any) {
    res.status(500).json({ success: false, message: err.message });
  }
};

export const gatewaySummaryController = async (req: any, res: Response) => {
  try {
    const data = await reportsService.getGatewaySummary(req.tenantId, yearId(req));
    res.json({ success: true, data });
  } catch (err: any) {
    res.status(500).json({ success: false, message: err.message });
  }
};

export const subscriptionSpendController = async (req: any, res: Response) => {
  try {
    const data = await reportsService.getSubscriptionSpendSummary(req.tenantId);
    res.json({ success: true, data });
  } catch (err: any) {
    res.status(500).json({ success: false, message: err.message });
  }
};

export const erpOverviewController = async (req: any, res: Response) => {
  try {
    const data = await reportsService.getErpMoneyOverview(req.tenantId, yearId(req), req.query.refresh === "true");
    res.json({ success: true, data });
  } catch (err: any) {
    res.status(500).json({ success: false, message: err.message });
  }
};

export const trialBalanceController = async (req: any, res: Response) => {
  try {
    const data = await reportsService.getTrialBalance(req.tenantId, yearId(req), getFilters(req));
    res.json({ success: true, data });
  } catch (err: any) {
    res.status(500).json({ success: false, message: err.message });
  }
};

export const inventoryValuationController = async (req: any, res: Response) => {
  try {
    const data = await reportsService.getInventoryValuationSummary(req.tenantId);
    res.json({ success: true, data });
  } catch (err: any) {
    res.status(500).json({ success: false, message: err.message });
  }
};

export const financeDashboardController = async (req: any, res: Response) => {
  try {
    const data = await reportsService.getFinanceDashboard(req.tenantId, yearId(req), req.query.refresh === "true");
    res.json({ success: true, data });
  } catch (err: any) {
    res.status(500).json({ success: false, message: err.message });
  }
};
