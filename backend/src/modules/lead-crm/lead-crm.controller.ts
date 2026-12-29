import { Response } from "express";
import {
  createLeadService,
  getLeadsService,
  getPipelineService,
  updateLeadStageService,
  addFollowUpService,
  convertLeadService,
  deleteLeadService,
} from "./lead-crm.service";

// HTTP parse/validate + response envelope ONLY — business logic lives in
// lead-crm.service.ts (Implementation Blueprint v1.0, §6 standard).

export const createLead = async (req: any, res: Response) => {
  try {
    const record = await createLeadService(req.body, req.tenantId);
    return res.status(201).json({ success: true, data: record });
  } catch (error: any) {
    return res.status(400).json({ success: false, message: error.message });
  }
};

export const getLeads = async (req: any, res: Response) => {
  try {
    const data = await getLeadsService(req.tenantId, { stage: req.query.stage, counselorId: req.query.counselorId, search: req.query.search });
    return res.json({ success: true, data });
  } catch (error: any) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

export const getPipeline = async (req: any, res: Response) => {
  try {
    const data = await getPipelineService(req.tenantId);
    return res.json({ success: true, data });
  } catch (error: any) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

export const updateLeadStage = async (req: any, res: Response) => {
  try {
    const record = await updateLeadStageService(req.params.id, req.body.stage, req.tenantId);
    return res.json({ success: true, data: record });
  } catch (error: any) {
    return res.status(400).json({ success: false, message: error.message });
  }
};

export const addFollowUp = async (req: any, res: Response) => {
  try {
    const record = await addFollowUpService(req.params.id, req.body, req.tenantId);
    return res.json({ success: true, data: record });
  } catch (error: any) {
    return res.status(400).json({ success: false, message: error.message });
  }
};

export const convertLead = async (req: any, res: Response) => {
  try {
    const record = await convertLeadService(req.params.id, req.body.studentId, req.tenantId);
    return res.json({ success: true, data: record });
  } catch (error: any) {
    return res.status(400).json({ success: false, message: error.message });
  }
};

export const deleteLead = async (req: any, res: Response) => {
  try {
    await deleteLeadService(req.params.id, req.tenantId);
    return res.json({ success: true, message: "Lead deleted" });
  } catch (error: any) {
    return res.status(400).json({ success: false, message: error.message });
  }
};
