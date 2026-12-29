import { Response } from "express";
import {
  createApplicationService, getApplicationsService, generateMeritListService,
  setSeatMatrixService, getSeatMatrixService, allotSeatService, linkApplicationToStudentService,
} from "./merit-admissions.service";

export const createApplication = async (req: any, res: Response) => {
  try { return res.status(201).json({ success: true, data: await createApplicationService(req.body, req.tenantId) }); }
  catch (error: any) { return res.status(400).json({ success: false, message: error.message }); }
};

export const getApplications = async (req: any, res: Response) => {
  try { return res.json({ success: true, data: await getApplicationsService(req.tenantId, req.query) }); }
  catch (error: any) { return res.status(500).json({ success: false, message: error.message }); }
};

export const generateMeritList = async (req: any, res: Response) => {
  try { return res.json({ success: true, data: await generateMeritListService(req.body, req.tenantId) }); }
  catch (error: any) { return res.status(400).json({ success: false, message: error.message }); }
};

export const setSeatMatrix = async (req: any, res: Response) => {
  try { return res.json({ success: true, data: await setSeatMatrixService(req.body, req.tenantId) }); }
  catch (error: any) { return res.status(400).json({ success: false, message: error.message }); }
};

export const getSeatMatrix = async (req: any, res: Response) => {
  try { return res.json({ success: true, data: await getSeatMatrixService(req.tenantId, req.query.programCode, req.query.academicYearId) }); }
  catch (error: any) { return res.status(500).json({ success: false, message: error.message }); }
};

export const allotSeat = async (req: any, res: Response) => {
  try { return res.json({ success: true, data: await allotSeatService(req.body, req.tenantId) }); }
  catch (error: any) { return res.status(400).json({ success: false, message: error.message }); }
};

export const linkApplicationToStudent = async (req: any, res: Response) => {
  try { return res.json({ success: true, data: await linkApplicationToStudentService(req.params.id, req.body.studentId, req.tenantId) }); }
  catch (error: any) { return res.status(400).json({ success: false, message: error.message }); }
};
