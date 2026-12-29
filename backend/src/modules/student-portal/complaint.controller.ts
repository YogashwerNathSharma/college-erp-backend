import { Response } from "express";
import {
  getMyComplaintsService,
  raiseComplaintService,
  getTeacherComplaintsService,
  raiseTeacherComplaintService,
  updateComplaintService,
} from "./complaint.service";

// ── Student / parent side ──
export const getMyComplaintsController = async (req: any, res: Response) => {
  try {
    const data = await getMyComplaintsService(req.user?.userId, req.tenantId);
    res.json({ success: true, data });
  } catch (error: any) {
    res.status(400).json({ success: false, message: error.message });
  }
};

export const raiseComplaintController = async (req: any, res: Response) => {
  try {
    const data = await raiseComplaintService(req.user?.userId, req.tenantId, req.body);
    res.json({ success: true, data });
  } catch (error: any) {
    res.status(400).json({ success: false, message: error.message });
  }
};

// ── Teacher side ──
export const getTeacherComplaintsController = async (req: any, res: Response) => {
  try {
    const data = await getTeacherComplaintsService(req.user?.userId, req.tenantId, req.academicYearId);
    res.json({ success: true, data });
  } catch (error: any) {
    res.status(400).json({ success: false, message: error.message });
  }
};

export const raiseTeacherComplaintController = async (req: any, res: Response) => {
  try {
    const data = await raiseTeacherComplaintService(req.user?.userId, req.tenantId, req.academicYearId, req.body);
    res.json({ success: true, data });
  } catch (error: any) {
    res.status(400).json({ success: false, message: error.message });
  }
};

export const updateComplaintController = async (req: any, res: Response) => {
  try {
    const data = await updateComplaintService(
      req.params.id,
      req.tenantId,
      req.body,
      req.user?.userId || req.user?.id,
      req.academicYearId
    );
    res.json({ success: true, data });
  } catch (error: any) {
    res.status(error.message?.includes("not the assigned") ? 403 : 400).json({ success: false, message: error.message });
  }
};
