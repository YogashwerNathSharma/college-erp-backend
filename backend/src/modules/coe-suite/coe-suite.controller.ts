import { Response } from "express";
import {
  createCenterService, getCentersService, createQuestionPaperService, listQuestionPapersService,
  viewQuestionPaperService, moderateQuestionPaperService, sealBundleService, assignEvaluatorService,
  listBundlesForEvaluatorService, submitEvalMarksService, flagUfmService, applyGraceMarksService,
  lockBundleService, reopenBundleService, issueDegreeService, verifyDegreeService,
} from "./coe-suite.service";

const uid = (req: any) => req.user?.userId || req.user?.id;

export const createCenter = async (req: any, res: Response) => {
  try { return res.status(201).json({ success: true, data: await createCenterService(req.body, req.tenantId) }); }
  catch (error: any) { return res.status(400).json({ success: false, message: error.message }); }
};

export const getCenters = async (req: any, res: Response) => {
  try { return res.json({ success: true, data: await getCentersService(req.tenantId) }); }
  catch (error: any) { return res.status(500).json({ success: false, message: error.message }); }
};

export const createQuestionPaper = async (req: any, res: Response) => {
  try { return res.status(201).json({ success: true, data: await createQuestionPaperService({ ...req.body, setterId: req.body.setterId || uid(req) }, req.tenantId) }); }
  catch (error: any) { return res.status(400).json({ success: false, message: error.message }); }
};

export const listQuestionPapers = async (req: any, res: Response) => {
  try { return res.json({ success: true, data: await listQuestionPapersService(req.tenantId, req.query.examSessionId) }); }
  catch (error: any) { return res.status(500).json({ success: false, message: error.message }); }
};

export const viewQuestionPaper = async (req: any, res: Response) => {
  try { return res.json({ success: true, data: await viewQuestionPaperService(req.params.id, req.tenantId) }); }
  catch (error: any) { return res.status(400).json({ success: false, message: error.message }); }
};

export const moderateQuestionPaper = async (req: any, res: Response) => {
  try { return res.json({ success: true, data: await moderateQuestionPaperService(req.params.id, uid(req), req.tenantId) }); }
  catch (error: any) { return res.status(400).json({ success: false, message: error.message }); }
};

export const sealBundle = async (req: any, res: Response) => {
  try { return res.status(201).json({ success: true, data: await sealBundleService(req.body, req.tenantId) }); }
  catch (error: any) { return res.status(400).json({ success: false, message: error.message }); }
};

export const assignEvaluator = async (req: any, res: Response) => {
  try { return res.json({ success: true, data: await assignEvaluatorService(req.params.bundleId, req.body.evaluatorId, req.tenantId) }); }
  catch (error: any) { return res.status(400).json({ success: false, message: error.message }); }
};

export const listMyBundles = async (req: any, res: Response) => {
  try { return res.json({ success: true, data: await listBundlesForEvaluatorService(req.tenantId, uid(req)) }); }
  catch (error: any) { return res.status(500).json({ success: false, message: error.message }); }
};

export const submitEvalMarks = async (req: any, res: Response) => {
  try { return res.json({ success: true, data: await submitEvalMarksService({ ...req.body, evaluatorId: uid(req) }, req.tenantId) }); }
  catch (error: any) { return res.status(400).json({ success: false, message: error.message }); }
};

export const flagUfm = async (req: any, res: Response) => {
  try { return res.json({ success: true, data: await flagUfmService(req.params.bundleId, req.body.studentMapEntryId, req.body.notes, req.tenantId) }); }
  catch (error: any) { return res.status(400).json({ success: false, message: error.message }); }
};

export const applyGraceMarks = async (req: any, res: Response) => {
  try { return res.json({ success: true, data: await applyGraceMarksService(req.params.studentMapEntryId, req.body.graceMarks, req.tenantId, uid(req)) }); }
  catch (error: any) { return res.status(400).json({ success: false, message: error.message }); }
};

export const lockBundle = async (req: any, res: Response) => {
  try { return res.json({ success: true, data: await lockBundleService(req.params.bundleId, req.tenantId) }); }
  catch (error: any) { return res.status(400).json({ success: false, message: error.message }); }
};

export const reopenBundle = async (req: any, res: Response) => {
  try { return res.json({ success: true, data: await reopenBundleService(req.params.bundleId, req.body.approverIds, req.tenantId) }); }
  catch (error: any) { return res.status(400).json({ success: false, message: error.message }); }
};

export const issueDegree = async (req: any, res: Response) => {
  try { return res.status(201).json({ success: true, data: await issueDegreeService(req.body, req.tenantId) }); }
  catch (error: any) { return res.status(400).json({ success: false, message: error.message }); }
};

export const verifyDegree = async (req: any, res: Response) => {
  try { return res.json({ success: true, data: await verifyDegreeService(req.params.degreeCode) }); }
  catch (error: any) { return res.status(500).json({ success: false, message: error.message }); }
};
