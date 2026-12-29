import { Response } from "express";
import {
  setRuleService, evaluateStudentService, evaluateClassService, getDebarredListService,
  requestCondonationService, resolveCondonationService,
} from "./attendance-eligibility.service";

export const setRule = async (req: any, res: Response) => {
  try { return res.json({ success: true, data: await setRuleService(req.body, req.tenantId) }); }
  catch (error: any) { return res.status(400).json({ success: false, message: error.message }); }
};

export const evaluateStudent = async (req: any, res: Response) => {
  try { return res.json({ success: true, data: await evaluateStudentService(req.body, req.tenantId) }); }
  catch (error: any) { return res.status(400).json({ success: false, message: error.message }); }
};

export const evaluateClass = async (req: any, res: Response) => {
  try { return res.json({ success: true, data: await evaluateClassService(req.body, req.tenantId) }); }
  catch (error: any) { return res.status(400).json({ success: false, message: error.message }); }
};

export const getDebarredList = async (req: any, res: Response) => {
  try { return res.json({ success: true, data: await getDebarredListService(req.tenantId, req.query.classId, req.query.academicYearId, Number(req.query.semesterNo)) }); }
  catch (error: any) { return res.status(400).json({ success: false, message: error.message }); }
};

export const requestCondonation = async (req: any, res: Response) => {
  try { return res.json({ success: true, data: await requestCondonationService(req.params.recordId, req.body.reason, req.tenantId) }); }
  catch (error: any) { return res.status(400).json({ success: false, message: error.message }); }
};

export const resolveCondonation = async (req: any, res: Response) => {
  try { return res.json({ success: true, data: await resolveCondonationService(req.params.recordId, !!req.body.approve, req.tenantId) }); }
  catch (error: any) { return res.status(400).json({ success: false, message: error.message }); }
};
