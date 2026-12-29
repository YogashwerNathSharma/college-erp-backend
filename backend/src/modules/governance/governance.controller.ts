import { Response } from "express";
import {
  createCampusService, getCampusesService, createFacultyService, getFacultiesService,
  createResolutionService, getResolutionsService, assignDepartmentToFacultyService,
} from "./governance.service";

export const createCampus = async (req: any, res: Response) => {
  try { return res.status(201).json({ success: true, data: await createCampusService(req.body, req.tenantId) }); }
  catch (error: any) { return res.status(400).json({ success: false, message: error.message }); }
};

export const getCampuses = async (req: any, res: Response) => {
  try { return res.json({ success: true, data: await getCampusesService(req.tenantId) }); }
  catch (error: any) { return res.status(500).json({ success: false, message: error.message }); }
};

export const createFaculty = async (req: any, res: Response) => {
  try { return res.status(201).json({ success: true, data: await createFacultyService(req.body, req.tenantId) }); }
  catch (error: any) { return res.status(400).json({ success: false, message: error.message }); }
};

export const getFaculties = async (req: any, res: Response) => {
  try { return res.json({ success: true, data: await getFacultiesService(req.tenantId, req.query.campusId) }); }
  catch (error: any) { return res.status(500).json({ success: false, message: error.message }); }
};

export const createResolution = async (req: any, res: Response) => {
  try { return res.status(201).json({ success: true, data: await createResolutionService(req.body, req.tenantId) }); }
  catch (error: any) { return res.status(400).json({ success: false, message: error.message }); }
};

export const getResolutions = async (req: any, res: Response) => {
  try { return res.json({ success: true, data: await getResolutionsService(req.tenantId, req.query.bodyType) }); }
  catch (error: any) { return res.status(500).json({ success: false, message: error.message }); }
};

export const assignDepartmentToFaculty = async (req: any, res: Response) => {
  try { return res.json({ success: true, data: await assignDepartmentToFacultyService(req.params.departmentGroupId, req.body.facultyId || null, req.tenantId) }); }
  catch (error: any) { return res.status(400).json({ success: false, message: error.message }); }
};
