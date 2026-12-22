import { Response } from "express";
import * as pdfService from "./finance-pdf.service";
import { academicYearFilter } from "../../middleware/academicYear.middleware";

const yearId = (req: any): string | undefined => academicYearFilter(req).academicYearId || req.academicYearId;

const getFilters = (req: any) => ({
  fromDate: req.query.fromDate as string | undefined,
  toDate: req.query.toDate as string | undefined,
});

const send = async (res: Response, buffer: Buffer, filename: string) => {
  res.setHeader("Content-Type", "application/pdf");
  res.setHeader("Content-Disposition", `inline; filename="${filename}"`);
  res.send(buffer);
};

export const incomeStatementPdfHandler = async (req: any, res: Response) => {
  try {
    const buffer = await pdfService.generateIncomeStatementPDF(req.tenantId, yearId(req), getFilters(req));
    await send(res, buffer, "income-statement.pdf");
  } catch (err: any) {
    res.status(500).json({ success: false, message: err.message });
  }
};

export const expenseStatementPdfHandler = async (req: any, res: Response) => {
  try {
    const buffer = await pdfService.generateExpenseStatementPDF(req.tenantId, yearId(req), getFilters(req));
    await send(res, buffer, "expense-statement.pdf");
  } catch (err: any) {
    res.status(500).json({ success: false, message: err.message });
  }
};

export const combinedLedgerPdfHandler = async (req: any, res: Response) => {
  try {
    const buffer = await pdfService.generateCombinedLedgerPDF(req.tenantId, yearId(req), getFilters(req));
    await send(res, buffer, "combined-ledger.pdf");
  } catch (err: any) {
    res.status(500).json({ success: false, message: err.message });
  }
};

export const cashBankBookPdfHandler = async (req: any, res: Response) => {
  try {
    const buffer = await pdfService.generateCashBankBookPDF(req.tenantId, yearId(req), getFilters(req));
    await send(res, buffer, "cash-bank-book.pdf");
  } catch (err: any) {
    res.status(500).json({ success: false, message: err.message });
  }
};

export const duesAgingPdfHandler = async (req: any, res: Response) => {
  try {
    const buffer = await pdfService.generateDuesAgingPDF(req.tenantId, yearId(req));
    await send(res, buffer, "dues-aging-report.pdf");
  } catch (err: any) {
    res.status(500).json({ success: false, message: err.message });
  }
};

export const payrollSummaryPdfHandler = async (req: any, res: Response) => {
  try {
    const buffer = await pdfService.generatePayrollSummaryPDF(req.tenantId, yearId(req));
    await send(res, buffer, "payroll-summary.pdf");
  } catch (err: any) {
    res.status(500).json({ success: false, message: err.message });
  }
};

export const trialBalancePdfHandler = async (req: any, res: Response) => {
  try {
    const buffer = await pdfService.generateTrialBalancePDF(req.tenantId, yearId(req), getFilters(req));
    await send(res, buffer, "trial-balance.pdf");
  } catch (err: any) {
    res.status(500).json({ success: false, message: err.message });
  }
};

export const inventoryValuationPdfHandler = async (req: any, res: Response) => {
  try {
    const buffer = await pdfService.generateInventoryValuationPDF(req.tenantId);
    await send(res, buffer, "inventory-valuation.pdf");
  } catch (err: any) {
    res.status(500).json({ success: false, message: err.message });
  }
};
