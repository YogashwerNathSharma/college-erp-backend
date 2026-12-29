import { Response } from "express";
import {
  createCollegeService, getCollegesService, inspectCollegeService, renewCollegeService,
  submitExamFormBatchService, getExamFormBatchesService, approveExamFormBatchService,
} from "./affiliation.service";

export const createCollege = async (req: any, res: Response) => {
  try { return res.status(201).json({ success: true, data: await createCollegeService(req.body, req.tenantId) }); }
  catch (error: any) { return res.status(400).json({ success: false, message: error.message }); }
};

export const getColleges = async (req: any, res: Response) => {
  try { return res.json({ success: true, data: await getCollegesService(req.tenantId, req.query.status) }); }
  catch (error: any) { return res.status(500).json({ success: false, message: error.message }); }
};

export const inspectCollege = async (req: any, res: Response) => {
  try { return res.status(201).json({ success: true, data: await inspectCollegeService(req.params.id, req.body, req.tenantId) }); }
  catch (error: any) { return res.status(400).json({ success: false, message: error.message }); }
};

export const renewCollege = async (req: any, res: Response) => {
  try { return res.json({ success: true, data: await renewCollegeService(req.params.id, req.body, req.tenantId) }); }
  catch (error: any) { return res.status(400).json({ success: false, message: error.message }); }
};

export const submitExamFormBatch = async (req: any, res: Response) => {
  try { return res.status(201).json({ success: true, data: await submitExamFormBatchService(req.params.id, req.body, req.tenantId) }); }
  catch (error: any) { return res.status(400).json({ success: false, message: error.message }); }
};

export const getExamFormBatches = async (req: any, res: Response) => {
  try { return res.json({ success: true, data: await getExamFormBatchesService(req.tenantId, req.query.collegeId) }); }
  catch (error: any) { return res.status(500).json({ success: false, message: error.message }); }
};

export const approveExamFormBatch = async (req: any, res: Response) => {
  try { return res.json({ success: true, data: await approveExamFormBatchService(req.params.batchId, req.user?.userId || req.user?.id, req.tenantId) }); }
  catch (error: any) { return res.status(400).json({ success: false, message: error.message }); }
};
