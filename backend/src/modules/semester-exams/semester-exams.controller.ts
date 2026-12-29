import { Response } from "express";
import {
  createSessionService, getSessionsService, enterMarksBulkService, computeSgpaService,
  gradeMarksEntryService, getBacklogsService, requestRevaluationService,
  resolveRevaluationService, getHallTicketService,
} from "./semester-exams.service";

export const createSession = async (req: any, res: Response) => {
  try { return res.status(201).json({ success: true, data: await createSessionService(req.body, req.tenantId) }); }
  catch (error: any) { return res.status(400).json({ success: false, message: error.message }); }
};

export const getSessions = async (req: any, res: Response) => {
  try { return res.json({ success: true, data: await getSessionsService(req.tenantId) }); }
  catch (error: any) { return res.status(500).json({ success: false, message: error.message }); }
};

export const enterMarksBulk = async (req: any, res: Response) => {
  try { return res.json({ success: true, data: await enterMarksBulkService(req.params.examSessionId, req.body.rows, req.tenantId) }); }
  catch (error: any) { return res.status(400).json({ success: false, message: error.message }); }
};

export const computeSgpa = async (req: any, res: Response) => {
  try { return res.json({ success: true, data: await computeSgpaService(req.body, req.tenantId) }); }
  catch (error: any) { return res.status(400).json({ success: false, message: error.message }); }
};

export const gradeMarksEntry = async (req: any, res: Response) => {
  try { return res.json({ success: true, data: await gradeMarksEntryService(req.params.marksEntryId, req.tenantId) }); }
  catch (error: any) { return res.status(400).json({ success: false, message: error.message }); }
};

export const getBacklogs = async (req: any, res: Response) => {
  try { return res.json({ success: true, data: await getBacklogsService(req.tenantId, req.params.studentId) }); }
  catch (error: any) { return res.status(400).json({ success: false, message: error.message }); }
};

export const requestRevaluation = async (req: any, res: Response) => {
  try { return res.status(201).json({ success: true, data: await requestRevaluationService(req.params.marksEntryId, req.tenantId) }); }
  catch (error: any) { return res.status(400).json({ success: false, message: error.message }); }
};

export const resolveRevaluation = async (req: any, res: Response) => {
  try { return res.json({ success: true, data: await resolveRevaluationService(req.params.revaluationId, req.body, req.tenantId) }); }
  catch (error: any) { return res.status(400).json({ success: false, message: error.message }); }
};

export const getHallTicket = async (req: any, res: Response) => {
  try { return res.json({ success: true, data: await getHallTicketService(req.params.studentId, req.query.academicYearId, Number(req.query.semesterNo), req.tenantId) }); }
  catch (error: any) { return res.status(400).json({ success: false, message: error.message }); }
};
