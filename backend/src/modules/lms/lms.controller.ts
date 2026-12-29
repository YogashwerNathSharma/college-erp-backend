import { Response } from "express";
import {
  createCourseService, getCoursesService, addLectureService,
  recordProgressService, askDoubtService, getDoubtsService, answerDoubtService,
} from "./lms.service";

export const createCourse = async (req: any, res: Response) => {
  try { return res.status(201).json({ success: true, data: await createCourseService(req.body, req.tenantId) }); }
  catch (error: any) { return res.status(400).json({ success: false, message: error.message }); }
};

export const getCourses = async (req: any, res: Response) => {
  try { return res.json({ success: true, data: await getCoursesService(req.tenantId) }); }
  catch (error: any) { return res.status(500).json({ success: false, message: error.message }); }
};

export const addLecture = async (req: any, res: Response) => {
  try { return res.status(201).json({ success: true, data: await addLectureService(req.params.courseId, req.body, req.tenantId) }); }
  catch (error: any) { return res.status(400).json({ success: false, message: error.message }); }
};

export const recordProgress = async (req: any, res: Response) => {
  try { return res.json({ success: true, data: await recordProgressService(req.params.lectureId, req.body, req.tenantId) }); }
  catch (error: any) { return res.status(400).json({ success: false, message: error.message }); }
};

export const askDoubt = async (req: any, res: Response) => {
  try { return res.status(201).json({ success: true, data: await askDoubtService(req.params.lectureId, req.body, req.tenantId) }); }
  catch (error: any) { return res.status(400).json({ success: false, message: error.message }); }
};

export const getDoubts = async (req: any, res: Response) => {
  try { return res.json({ success: true, data: await getDoubtsService(req.tenantId, req.query.lectureId, req.query.status) }); }
  catch (error: any) { return res.status(500).json({ success: false, message: error.message }); }
};

export const answerDoubt = async (req: any, res: Response) => {
  try { return res.json({ success: true, data: await answerDoubtService(req.params.doubtId, req.body.answer, req.user?.userId || req.user?.id, req.tenantId) }); }
  catch (error: any) { return res.status(400).json({ success: false, message: error.message }); }
};
