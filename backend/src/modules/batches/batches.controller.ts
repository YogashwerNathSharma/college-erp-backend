import { Response } from "express";
import {
  getBatchesWithCapacityService,
  setBatchCapacityService,
  shiftStudentBatchService,
  mergeBatchesService,
  enrollAdditionalBatchService,
  listStudentBatchesService,
  dropAdditionalBatchService,
} from "./batches.service";

// HTTP parse/validate + response envelope ONLY (Implementation Blueprint
// v1.0, §6 standard) — business logic lives in batches.service.ts.

export const getBatches = async (req: any, res: Response) => {
  try {
    const data = await getBatchesWithCapacityService(req.tenantId, req.query.academicYearId);
    return res.json({ success: true, data });
  } catch (error: any) {
    return res.status(400).json({ success: false, message: error.message });
  }
};

export const setBatchCapacity = async (req: any, res: Response) => {
  try {
    const record = await setBatchCapacityService(req.params.classId, req.body, req.tenantId, req.body.academicYearId);
    return res.json({ success: true, data: record });
  } catch (error: any) {
    return res.status(400).json({ success: false, message: error.message });
  }
};

export const shiftStudentBatch = async (req: any, res: Response) => {
  try {
    const record = await shiftStudentBatchService(req.body, req.tenantId);
    return res.json({ success: true, data: record });
  } catch (error: any) {
    return res.status(400).json({ success: false, message: error.message });
  }
};

export const mergeBatches = async (req: any, res: Response) => {
  try {
    const result = await mergeBatchesService(req.body, req.tenantId);
    return res.json({ success: true, data: result });
  } catch (error: any) {
    return res.status(400).json({ success: false, message: error.message });
  }
};

export const enrollAdditionalBatch = async (req: any, res: Response) => {
  try {
    const record = await enrollAdditionalBatchService(req.body, req.tenantId);
    return res.status(201).json({ success: true, data: record });
  } catch (error: any) {
    return res.status(400).json({ success: false, message: error.message });
  }
};

export const listStudentBatches = async (req: any, res: Response) => {
  try {
    const data = await listStudentBatchesService(req.tenantId, req.params.studentId, req.query.academicYearId);
    return res.json({ success: true, data });
  } catch (error: any) {
    return res.status(400).json({ success: false, message: error.message });
  }
};

export const dropAdditionalBatch = async (req: any, res: Response) => {
  try {
    await dropAdditionalBatchService(req.params.id, req.tenantId);
    return res.json({ success: true, message: "Additional batch enrollment dropped" });
  } catch (error: any) {
    return res.status(400).json({ success: false, message: error.message });
  }
};
