import { Response } from "express";
import {
  registerCourseService,
  getCourseRegistrationsService,
  updateCourseRegistrationService,
  dropCourseRegistrationService,
} from "./course-registration.service";

export const registerCourse = async (req: any, res: Response) => {
  try {
    const record = await registerCourseService(req.body, req.tenantId);
    return res.status(201).json({ success: true, data: record });
  } catch (error: any) {
    return res.status(400).json({ success: false, message: error.message });
  }
};

export const getCourseRegistrations = async (req: any, res: Response) => {
  try {
    const data = await getCourseRegistrationsService(req.tenantId, { studentId: req.query.studentId, academicYearId: req.query.academicYearId });
    return res.json({ success: true, data });
  } catch (error: any) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

export const updateCourseRegistration = async (req: any, res: Response) => {
  try {
    const record = await updateCourseRegistrationService(req.params.id, req.body, req.tenantId);
    return res.json({ success: true, data: record });
  } catch (error: any) {
    return res.status(400).json({ success: false, message: error.message });
  }
};

export const dropCourseRegistration = async (req: any, res: Response) => {
  try {
    const record = await dropCourseRegistrationService(req.params.id, req.tenantId);
    return res.json({ success: true, data: record });
  } catch (error: any) {
    return res.status(400).json({ success: false, message: error.message });
  }
};
