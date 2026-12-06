import { Response } from "express";
import {
  getMyApplicationsService,
  applyApplicationService,
  getTeacherApplicationsService,
  reviewApplicationService,
} from "./application.service";

// ── Student / parent side ──
export const getMyApplicationsController = async (req: any, res: Response) => {
  try {
    const data = await getMyApplicationsService(req.user?.userId, req.tenantId);
    res.json({ success: true, data });
  } catch (error: any) {
    res.status(400).json({ success: false, message: error.message });
  }
};

export const applyApplicationController = async (req: any, res: Response) => {
  try {
    const data = await applyApplicationService(req.user?.userId, req.tenantId, req.body);
    res.json({ success: true, data });
  } catch (error: any) {
    res.status(400).json({ success: false, message: error.message });
  }
};

// ── Teacher side ──
export const getTeacherApplicationsController = async (req: any, res: Response) => {
  try {
    const data = await getTeacherApplicationsService(
      req.user?.userId,
      req.tenantId,
      req.academicYearId,
      req.query?.status as string | undefined
    );
    res.json({ success: true, data });
  } catch (error: any) {
    res.status(400).json({ success: false, message: error.message });
  }
};

export const approveApplicationController = async (req: any, res: Response) => {
  try {
    const data = await reviewApplicationService(
      req.params.id,
      req.tenantId,
      req.user?.userId,
      "APPROVED",
      req.body?.reviewNote
    );
    res.json({ success: true, data });
  } catch (error: any) {
    res.status(400).json({ success: false, message: error.message });
  }
};

export const rejectApplicationController = async (req: any, res: Response) => {
  try {
    const data = await reviewApplicationService(
      req.params.id,
      req.tenantId,
      req.user?.userId,
      "REJECTED",
      req.body?.reviewNote
    );
    res.json({ success: true, data });
  } catch (error: any) {
    res.status(400).json({ success: false, message: error.message });
  }
};
