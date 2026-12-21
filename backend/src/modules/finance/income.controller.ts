import { Response } from "express";
import * as incomeService from "./income.service";
import { academicYearFilter } from "../../middleware/academicYear.middleware";

// Falls back to the same sentinel academicYearFilter() uses for a missing
// year (matches nothing) so a tenant with no current academic year never
// sees — or writes — cross-year data. SUPER_ADMIN intentionally bypasses
// (see academicYearFilter), exactly like every other module's reports.
const resolveYearId = (req: any): string => academicYearFilter(req).academicYearId || req.academicYearId;

export const createIncomeEntryHandler = async (req: any, res: Response) => {
  try {
    const result = await incomeService.createIncomeEntry(req.body, req.tenantId, resolveYearId(req), req.user?.userId);
    res.status(201).json({ success: true, data: result });
  } catch (err: any) {
    res.status(400).json({ success: false, message: err.message });
  }
};

export const getAllIncomeEntriesHandler = async (req: any, res: Response) => {
  try {
    const { headId, mode, fromDate, toDate, search, page, limit } = req.query;
    const result = await incomeService.getAllIncomeEntries(req.tenantId, resolveYearId(req), {
      headId, mode, fromDate, toDate, search,
      page: page ? parseInt(page) : 1,
      limit: limit ? parseInt(limit) : 50,
    });
    res.json({ success: true, data: result });
  } catch (err: any) {
    res.status(500).json({ success: false, message: err.message });
  }
};

export const getIncomeEntryByIdHandler = async (req: any, res: Response) => {
  try {
    const result = await incomeService.getIncomeEntryById(req.params.id, req.tenantId);
    if (!result) return res.status(404).json({ success: false, message: "Income entry not found" });
    res.json({ success: true, data: result });
  } catch (err: any) {
    res.status(500).json({ success: false, message: err.message });
  }
};

export const updateIncomeEntryHandler = async (req: any, res: Response) => {
  try {
    const result = await incomeService.updateIncomeEntry(req.params.id, req.body, req.tenantId);
    res.json({ success: true, data: result });
  } catch (err: any) {
    res.status(400).json({ success: false, message: err.message });
  }
};

export const deleteIncomeEntryHandler = async (req: any, res: Response) => {
  try {
    await incomeService.softDeleteIncomeEntry(req.params.id, req.tenantId);
    res.json({ success: true, message: "Income entry deleted successfully" });
  } catch (err: any) {
    res.status(400).json({ success: false, message: err.message });
  }
};
