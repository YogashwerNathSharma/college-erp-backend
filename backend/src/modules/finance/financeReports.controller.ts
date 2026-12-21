import { Response } from "express";
import * as reportsService from "./financeReports.service";
import { academicYearFilter } from "../../middleware/academicYear.middleware";

// Fail-closed fallback: matches nothing instead of silently mixing years.
const yearId = (req: any): string => academicYearFilter(req).academicYearId || req.academicYearId;

const getFilters = (req: any) => ({
  fromDate: req.query.fromDate as string | undefined,
  toDate: req.query.toDate as string | undefined,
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
    const { page, limit } = req.query;
    const data = await reportsService.getCombinedLedger(req.tenantId, yearId(req), {
      ...getFilters(req),
      page: page ? parseInt(page) : undefined,
      limit: limit ? parseInt(limit) : undefined,
    });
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
    const data = await reportsService.getFinanceDashboard(req.tenantId, yearId(req));
    res.json({ success: true, data });
  } catch (err: any) {
    res.status(500).json({ success: false, message: err.message });
  }
};
