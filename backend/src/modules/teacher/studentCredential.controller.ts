import { Response } from "express";
import {
  getMyClassStudentsCredentialsService,
  teacherGenerateLoginService,
  teacherResetPasswordService,
  teacherRegenerateLoginService,
  teacherBulkGenerateLoginService,
} from "./studentCredential.service";

export const getMyClassStudentsCredentialsController = async (req: any, res: Response) => {
  try {
    const data = await getMyClassStudentsCredentialsService(req.user, req.academicYearId);
    res.json({ success: true, data });
  } catch (error: any) {
    res.status(400).json({ success: false, message: error.message });
  }
};

export const teacherGenerateLoginController = async (req: any, res: Response) => {
  try {
    const data = await teacherGenerateLoginService(req.user, req.academicYearId, req.params.studentId);
    res.json({ success: true, data });
  } catch (error: any) {
    res.status(400).json({ success: false, message: error.message });
  }
};

export const teacherResetPasswordController = async (req: any, res: Response) => {
  try {
    const data = await teacherResetPasswordService(req.user, req.academicYearId, req.params.studentId);
    res.json({ success: true, data });
  } catch (error: any) {
    res.status(400).json({ success: false, message: error.message });
  }
};

export const teacherRegenerateLoginController = async (req: any, res: Response) => {
  try {
    const data = await teacherRegenerateLoginService(req.user, req.academicYearId, req.params.studentId);
    res.json({ success: true, data });
  } catch (error: any) {
    res.status(400).json({ success: false, message: error.message });
  }
};

export const teacherBulkGenerateLoginController = async (req: any, res: Response) => {
  try {
    const data = await teacherBulkGenerateLoginService(req.user, req.academicYearId);
    res.json({ success: true, data });
  } catch (error: any) {
    res.status(400).json({ success: false, message: error.message });
  }
};
