import { Request, Response } from "express";
import {
  createDepartmentService,
  getDepartmentsService,
  updateDepartmentService,
  softDeleteDepartmentService,
  assignClassToDepartmentService,
} from "./department.service";

export const createDepartment = async (req: Request, res: Response) => {
  try {
    const tenantId = (req as any).tenantId;
    const { name } = req.body;
    if (!name) return res.status(400).json({ success: false, message: "name is required" });
    const dept = await createDepartmentService(req.body, tenantId);
    return res.status(201).json({ success: true, data: dept });
  } catch (error: any) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

export const getDepartments = async (req: Request, res: Response) => {
  try {
    const tenantId = (req as any).tenantId;
    const data = await getDepartmentsService(tenantId);
    return res.json({ success: true, data });
  } catch (error: any) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

export const updateDepartment = async (req: Request, res: Response) => {
  try {
    const tenantId = (req as any).tenantId;
    const dept = await updateDepartmentService(req.params.id, req.body, tenantId);
    return res.json({ success: true, data: dept });
  } catch (error: any) {
    return res.status(400).json({ success: false, message: error.message });
  }
};

export const deleteDepartment = async (req: Request, res: Response) => {
  try {
    const tenantId = (req as any).tenantId;
    await softDeleteDepartmentService(req.params.id, tenantId);
    return res.json({ success: true, message: "Department deleted" });
  } catch (error: any) {
    return res.status(400).json({ success: false, message: error.message });
  }
};

export const assignClassToDepartment = async (req: Request, res: Response) => {
  try {
    const tenantId = (req as any).tenantId;
    const { classId, departmentId } = req.body;
    if (!classId) return res.status(400).json({ success: false, message: "classId is required" });
    const result = await assignClassToDepartmentService(classId, departmentId || null, tenantId);
    return res.json({ success: true, data: result });
  } catch (error: any) {
    return res.status(400).json({ success: false, message: error.message });
  }
};
