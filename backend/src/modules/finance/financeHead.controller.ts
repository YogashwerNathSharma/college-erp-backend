import { Response } from "express";
import * as financeHeadService from "./financeHead.service";
import { academicYearFilter } from "../../middleware/academicYear.middleware";

export const createFinanceHeadHandler = async (req: any, res: Response) => {
  try {
    const result = await financeHeadService.createFinanceHead(req.body, req.tenantId, req.user?.userId);
    res.status(201).json({ success: true, data: result });
  } catch (err: any) {
    res.status(400).json({ success: false, message: err.message });
  }
};

export const getAllFinanceHeadsHandler = async (req: any, res: Response) => {
  try {
    const { type, isActive, search } = req.query;
    const ayId = academicYearFilter(req).academicYearId || req.academicYearId;
    const result = await financeHeadService.getAllFinanceHeads(req.tenantId, {
      type: type as any,
      isActive: isActive === undefined ? undefined : isActive === "true",
      search: search as string,
      academicYearId: ayId,
    });
    res.json({ success: true, data: result });
  } catch (err: any) {
    res.status(500).json({ success: false, message: err.message });
  }
};

export const getFinanceHeadByIdHandler = async (req: any, res: Response) => {
  try {
    const result = await financeHeadService.getFinanceHeadById(req.params.id, req.tenantId);
    if (!result) return res.status(404).json({ success: false, message: "Finance head not found" });
    res.json({ success: true, data: result });
  } catch (err: any) {
    res.status(500).json({ success: false, message: err.message });
  }
};

export const updateFinanceHeadHandler = async (req: any, res: Response) => {
  try {
    const result = await financeHeadService.updateFinanceHead(req.params.id, req.body, req.tenantId);
    res.json({ success: true, data: result });
  } catch (err: any) {
    res.status(400).json({ success: false, message: err.message });
  }
};

export const deleteFinanceHeadHandler = async (req: any, res: Response) => {
  try {
    await financeHeadService.softDeleteFinanceHead(req.params.id, req.tenantId);
    res.json({ success: true, message: "Finance head deleted successfully" });
  } catch (err: any) {
    res.status(400).json({ success: false, message: err.message });
  }
};
