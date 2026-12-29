import { Response } from "express";
import {
  createProgramService, getProgramsService, addCourseService, getCoursesForProgramService,
  registerElectiveService, getStudentCreditsService, recordGradeService,
  setCoPoMappingService, getCoPoMappingsService,
} from "./cbcs-curriculum.service";

export const createProgram = async (req: any, res: Response) => {
  try { return res.status(201).json({ success: true, data: await createProgramService(req.body, req.tenantId) }); }
  catch (error: any) { return res.status(400).json({ success: false, message: error.message }); }
};

export const getPrograms = async (req: any, res: Response) => {
  try { return res.json({ success: true, data: await getProgramsService(req.tenantId) }); }
  catch (error: any) { return res.status(500).json({ success: false, message: error.message }); }
};

export const addCourse = async (req: any, res: Response) => {
  try { return res.status(201).json({ success: true, data: await addCourseService(req.params.programId, req.body, req.tenantId) }); }
  catch (error: any) { return res.status(400).json({ success: false, message: error.message }); }
};

export const getCoursesForProgram = async (req: any, res: Response) => {
  try { return res.json({ success: true, data: await getCoursesForProgramService(req.tenantId, req.params.programId) }); }
  catch (error: any) { return res.status(500).json({ success: false, message: error.message }); }
};

export const registerElective = async (req: any, res: Response) => {
  try { return res.status(201).json({ success: true, data: await registerElectiveService(req.body, req.tenantId) }); }
  catch (error: any) { return res.status(400).json({ success: false, message: error.message }); }
};

export const getStudentCredits = async (req: any, res: Response) => {
  try { return res.json({ success: true, data: await getStudentCreditsService(req.tenantId, req.params.studentId, req.query.academicYearId) }); }
  catch (error: any) { return res.status(400).json({ success: false, message: error.message }); }
};

export const recordGrade = async (req: any, res: Response) => {
  try { return res.json({ success: true, data: await recordGradeService(req.params.registrationId, req.body, req.tenantId) }); }
  catch (error: any) { return res.status(400).json({ success: false, message: error.message }); }
};

export const setCoPoMapping = async (req: any, res: Response) => {
  try { return res.json({ success: true, data: await setCoPoMappingService(req.params.courseId, req.body, req.tenantId) }); }
  catch (error: any) { return res.status(400).json({ success: false, message: error.message }); }
};

export const getCoPoMappings = async (req: any, res: Response) => {
  try { return res.json({ success: true, data: await getCoPoMappingsService(req.tenantId, req.params.courseId) }); }
  catch (error: any) { return res.status(500).json({ success: false, message: error.message }); }
};
