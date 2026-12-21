import { Response } from "express";
import * as expenseService from "./expense.service";
import { academicYearFilter } from "../../middleware/academicYear.middleware";

const resolveYearId = (req: any): string => academicYearFilter(req).academicYearId || req.academicYearId;

export const createExpenseEntryHandler = async (req: any, res: Response) => {
  try {
    const result = await expenseService.createExpenseEntry(req.body, req.tenantId, resolveYearId(req), req.user?.userId);
    res.status(201).json({ success: true, data: result });
  } catch (err: any) {
    res.status(400).json({ success: false, message: err.message });
  }
};

export const getAllExpenseEntriesHandler = async (req: any, res: Response) => {
  try {
    const { headId, mode, fromDate, toDate, search, page, limit } = req.query;
    const result = await expenseService.getAllExpenseEntries(req.tenantId, resolveYearId(req), {
      headId, mode, fromDate, toDate, search,
      page: page ? parseInt(page) : 1,
      limit: limit ? parseInt(limit) : 50,
    });
    res.json({ success: true, data: result });
  } catch (err: any) {
    res.status(500).json({ success: false, message: err.message });
  }
};

export const getExpenseEntryByIdHandler = async (req: any, res: Response) => {
  try {
    const result = await expenseService.getExpenseEntryById(req.params.id, req.tenantId);
    if (!result) return res.status(404).json({ success: false, message: "Expense entry not found" });
    res.json({ success: true, data: result });
  } catch (err: any) {
    res.status(500).json({ success: false, message: err.message });
  }
};

export const updateExpenseEntryHandler = async (req: any, res: Response) => {
  try {
    const result = await expenseService.updateExpenseEntry(req.params.id, req.body, req.tenantId);
    res.json({ success: true, data: result });
  } catch (err: any) {
    res.status(400).json({ success: false, message: err.message });
  }
};

export const deleteExpenseEntryHandler = async (req: any, res: Response) => {
  try {
    await expenseService.softDeleteExpenseEntry(req.params.id, req.tenantId);
    res.json({ success: true, message: "Expense entry deleted successfully" });
  } catch (err: any) {
    res.status(400).json({ success: false, message: err.message });
  }
};
