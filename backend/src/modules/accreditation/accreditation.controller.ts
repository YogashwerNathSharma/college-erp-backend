import { Response } from "express";
import {
  computeAttainmentService, createEvidenceService, getEvidenceService,
  createCommitteeService, getCommitteesService, getNaacExportService, getNirfSummaryService,
} from "./accreditation.service";

export const computeAttainment = async (req: any, res: Response) => {
  try { return res.json({ success: true, data: await computeAttainmentService(req.params.courseId, req.tenantId) }); }
  catch (error: any) { return res.status(400).json({ success: false, message: error.message }); }
};

export const createEvidence = async (req: any, res: Response) => {
  try { return res.status(201).json({ success: true, data: await createEvidenceService({ ...req.body, uploadedBy: req.user?.userId || req.user?.id }, req.tenantId) }); }
  catch (error: any) { return res.status(400).json({ success: false, message: error.message }); }
};

export const getEvidence = async (req: any, res: Response) => {
  try { return res.json({ success: true, data: await getEvidenceService(req.tenantId, req.query.category) }); }
  catch (error: any) { return res.status(500).json({ success: false, message: error.message }); }
};

export const createCommittee = async (req: any, res: Response) => {
  try { return res.status(201).json({ success: true, data: await createCommitteeService(req.body, req.tenantId) }); }
  catch (error: any) { return res.status(400).json({ success: false, message: error.message }); }
};

export const getCommittees = async (req: any, res: Response) => {
  try { return res.json({ success: true, data: await getCommitteesService(req.tenantId) }); }
  catch (error: any) { return res.status(500).json({ success: false, message: error.message }); }
};

export const getNaacExport = async (req: any, res: Response) => {
  try { return res.json({ success: true, data: await getNaacExportService(req.tenantId) }); }
  catch (error: any) { return res.status(500).json({ success: false, message: error.message }); }
};

export const getNirfSummary = async (req: any, res: Response) => {
  try { return res.json({ success: true, data: await getNirfSummaryService(req.tenantId) }); }
  catch (error: any) { return res.status(500).json({ success: false, message: error.message }); }
};
