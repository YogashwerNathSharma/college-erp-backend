import { Response } from "express";
import {
  createKitService, getKitsService, issueKitService, updateDispatchService,
  getInventoryService, getIssuesForKitService,
} from "./study-materials.service";

export const createKit = async (req: any, res: Response) => {
  try { return res.status(201).json({ success: true, data: await createKitService(req.body, req.tenantId) }); }
  catch (error: any) { return res.status(400).json({ success: false, message: error.message }); }
};

export const getKits = async (req: any, res: Response) => {
  try { return res.json({ success: true, data: await getKitsService(req.tenantId) }); }
  catch (error: any) { return res.status(500).json({ success: false, message: error.message }); }
};

export const issueKit = async (req: any, res: Response) => {
  try { return res.status(201).json({ success: true, data: await issueKitService(req.body, req.tenantId) }); }
  catch (error: any) { return res.status(400).json({ success: false, message: error.message }); }
};

export const updateDispatch = async (req: any, res: Response) => {
  try { return res.json({ success: true, data: await updateDispatchService(req.params.issueId, req.body, req.tenantId) }); }
  catch (error: any) { return res.status(400).json({ success: false, message: error.message }); }
};

export const getInventory = async (req: any, res: Response) => {
  try { return res.json({ success: true, data: await getInventoryService(req.tenantId) }); }
  catch (error: any) { return res.status(500).json({ success: false, message: error.message }); }
};

export const getIssuesForKit = async (req: any, res: Response) => {
  try { return res.json({ success: true, data: await getIssuesForKitService(req.tenantId, req.params.kitId) }); }
  catch (error: any) { return res.status(500).json({ success: false, message: error.message }); }
};
