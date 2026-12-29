import { Response } from "express";
import {
  createScholarService, getScholarsService, updateScholarStageService, recordPlagiarismService,
  createGrantService, getGrantsService, recordUtilizationService,
} from "./research-phd.service";

export const createScholar = async (req: any, res: Response) => {
  try { return res.status(201).json({ success: true, data: await createScholarService(req.body, req.tenantId) }); }
  catch (error: any) { return res.status(400).json({ success: false, message: error.message }); }
};

export const getScholars = async (req: any, res: Response) => {
  try { return res.json({ success: true, data: await getScholarsService(req.tenantId, { supervisorId: req.query.supervisorId, stage: req.query.stage }) }); }
  catch (error: any) { return res.status(500).json({ success: false, message: error.message }); }
};

export const updateScholarStage = async (req: any, res: Response) => {
  try { return res.json({ success: true, data: await updateScholarStageService(req.params.id, req.body.stage, req.tenantId) }); }
  catch (error: any) { return res.status(400).json({ success: false, message: error.message }); }
};

export const recordPlagiarism = async (req: any, res: Response) => {
  try { return res.json({ success: true, data: await recordPlagiarismService(req.params.id, req.body.plagiarismPct, req.tenantId) }); }
  catch (error: any) { return res.status(400).json({ success: false, message: error.message }); }
};

export const createGrant = async (req: any, res: Response) => {
  try { return res.status(201).json({ success: true, data: await createGrantService(req.body, req.tenantId) }); }
  catch (error: any) { return res.status(400).json({ success: false, message: error.message }); }
};

export const getGrants = async (req: any, res: Response) => {
  try { return res.json({ success: true, data: await getGrantsService(req.tenantId, { agency: req.query.agency, status: req.query.status }) }); }
  catch (error: any) { return res.status(500).json({ success: false, message: error.message }); }
};

export const recordUtilization = async (req: any, res: Response) => {
  try { return res.json({ success: true, data: await recordUtilizationService(req.params.id, req.body.amount, req.tenantId) }); }
  catch (error: any) { return res.status(400).json({ success: false, message: error.message }); }
};
