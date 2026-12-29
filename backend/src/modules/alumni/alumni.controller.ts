import { Request, Response } from "express";
import {
  createAlumniService,
  getAlumniService,
  updateAlumniService,
  deleteAlumniService,
} from "./alumni.service";

export const createAlumni = async (req: any, res: Response) => {
  try {
    const tenantId = req.tenantId;
    const record = await createAlumniService(req.body, tenantId);
    return res.status(201).json({ success: true, data: record });
  } catch (error: any) {
    return res.status(400).json({ success: false, message: error.message });
  }
};

export const getAlumni = async (req: any, res: Response) => {
  try {
    const tenantId = req.tenantId;
    const data = await getAlumniService(tenantId, { graduationYear: req.query.graduationYear, search: req.query.search });
    return res.json({ success: true, data });
  } catch (error: any) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

export const updateAlumni = async (req: any, res: Response) => {
  try {
    const tenantId = req.tenantId;
    const record = await updateAlumniService(req.params.id, req.body, tenantId);
    return res.json({ success: true, data: record });
  } catch (error: any) {
    return res.status(400).json({ success: false, message: error.message });
  }
};

export const deleteAlumni = async (req: any, res: Response) => {
  try {
    const tenantId = req.tenantId;
    await deleteAlumniService(req.params.id, tenantId);
    return res.json({ success: true, message: "Alumni record deleted" });
  } catch (error: any) {
    return res.status(400).json({ success: false, message: error.message });
  }
};
