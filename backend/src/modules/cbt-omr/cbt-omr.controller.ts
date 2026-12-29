import { Response } from "express";
import {
  createExamService, getExamsService, createQuestionService, getQuestionsService,
  addQuestionToExamService, startAttemptService, submitAttemptService,
  recordOmrResultService, getExamAnalyticsService,
  getExamForTakingService, startMyAttemptService, submitMyAttemptService,
} from "./cbt-omr.service";

export const createExam = async (req: any, res: Response) => {
  try { return res.status(201).json({ success: true, data: await createExamService(req.body, req.tenantId) }); }
  catch (error: any) { return res.status(400).json({ success: false, message: error.message }); }
};

export const getExams = async (req: any, res: Response) => {
  try { return res.json({ success: true, data: await getExamsService(req.tenantId) }); }
  catch (error: any) { return res.status(500).json({ success: false, message: error.message }); }
};

export const createQuestion = async (req: any, res: Response) => {
  try { return res.status(201).json({ success: true, data: await createQuestionService(req.body, req.tenantId) }); }
  catch (error: any) { return res.status(400).json({ success: false, message: error.message }); }
};

export const getQuestions = async (req: any, res: Response) => {
  try { return res.json({ success: true, data: await getQuestionsService(req.tenantId, req.query) }); }
  catch (error: any) { return res.status(500).json({ success: false, message: error.message }); }
};

export const addQuestionToExam = async (req: any, res: Response) => {
  try { return res.status(201).json({ success: true, data: await addQuestionToExamService(req.params.examId, req.body, req.tenantId) }); }
  catch (error: any) { return res.status(400).json({ success: false, message: error.message }); }
};

export const startAttempt = async (req: any, res: Response) => {
  try { return res.json({ success: true, data: await startAttemptService(req.params.examId, req.body.studentId, req.tenantId) }); }
  catch (error: any) { return res.status(400).json({ success: false, message: error.message }); }
};

export const submitAttempt = async (req: any, res: Response) => {
  try { return res.json({ success: true, data: await submitAttemptService(req.params.attemptId, req.body.answers, req.tenantId) }); }
  catch (error: any) { return res.status(400).json({ success: false, message: error.message }); }
};

export const scanOmr = async (req: any, res: Response) => {
  try { return res.status(201).json({ success: true, data: await recordOmrResultService(req.body, req.tenantId) }); }
  catch (error: any) { return res.status(400).json({ success: false, message: error.message }); }
};

export const getExamAnalytics = async (req: any, res: Response) => {
  try { return res.json({ success: true, data: await getExamAnalyticsService(req.params.examId, req.tenantId) }); }
  catch (error: any) { return res.status(400).json({ success: false, message: error.message }); }
};

// ─── Student-facing (self-service) endpoints ───

export const getExamForTaking = async (req: any, res: Response) => {
  try { return res.json({ success: true, data: await getExamForTakingService(req.params.examId, req.tenantId) }); }
  catch (error: any) { return res.status(400).json({ success: false, message: error.message }); }
};

export const startMyAttempt = async (req: any, res: Response) => {
  try { return res.json({ success: true, data: await startMyAttemptService(req.params.examId, req.user?.userId || req.user?.id, req.tenantId) }); }
  catch (error: any) { return res.status(400).json({ success: false, message: error.message }); }
};

export const submitMyAttempt = async (req: any, res: Response) => {
  try { return res.json({ success: true, data: await submitMyAttemptService(req.params.attemptId, req.body.answers, req.user?.userId || req.user?.id, req.tenantId) }); }
  catch (error: any) { return res.status(400).json({ success: false, message: error.message }); }
};
