import { Response } from "express";
import {
  createResearchPublicationService,
  getResearchPublicationsService,
  updateResearchPublicationService,
  deleteResearchPublicationService,
} from "./research.service";

export const createResearchPublication = async (req: any, res: Response) => {
  try {
    const record = await createResearchPublicationService(req.body, req.tenantId);
    return res.status(201).json({ success: true, data: record });
  } catch (error: any) {
    return res.status(400).json({ success: false, message: error.message });
  }
};

export const getResearchPublications = async (req: any, res: Response) => {
  try {
    const data = await getResearchPublicationsService(req.tenantId, { teacherId: req.query.teacherId, search: req.query.search });
    return res.json({ success: true, data });
  } catch (error: any) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

export const updateResearchPublication = async (req: any, res: Response) => {
  try {
    const record = await updateResearchPublicationService(req.params.id, req.body, req.tenantId);
    return res.json({ success: true, data: record });
  } catch (error: any) {
    return res.status(400).json({ success: false, message: error.message });
  }
};

export const deleteResearchPublication = async (req: any, res: Response) => {
  try {
    await deleteResearchPublicationService(req.params.id, req.tenantId);
    return res.json({ success: true, message: "Publication deleted" });
  } catch (error: any) {
    return res.status(400).json({ success: false, message: error.message });
  }
};
