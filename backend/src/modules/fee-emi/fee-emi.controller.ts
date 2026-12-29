import { Response } from "express";
import {
  createPlanService, getPlansService, recordPdcService,
  markInstallmentPaidService, sweepOverdueInstallmentsService, isStudentFeeLockedService,
} from "./fee-emi.service";

export const createPlan = async (req: any, res: Response) => {
  try { return res.status(201).json({ success: true, data: await createPlanService(req.body, req.tenantId) }); }
  catch (error: any) { return res.status(400).json({ success: false, message: error.message }); }
};

export const getPlans = async (req: any, res: Response) => {
  try { return res.json({ success: true, data: await getPlansService(req.tenantId, req.query.studentId) }); }
  catch (error: any) { return res.status(500).json({ success: false, message: error.message }); }
};

export const recordPdc = async (req: any, res: Response) => {
  try { return res.json({ success: true, data: await recordPdcService(req.params.installmentId, req.body, req.tenantId) }); }
  catch (error: any) { return res.status(400).json({ success: false, message: error.message }); }
};

export const markInstallmentPaid = async (req: any, res: Response) => {
  try { return res.json({ success: true, data: await markInstallmentPaidService(req.params.installmentId, req.tenantId) }); }
  catch (error: any) { return res.status(400).json({ success: false, message: error.message }); }
};

export const sweepOverdue = async (req: any, res: Response) => {
  try { return res.json({ success: true, data: await sweepOverdueInstallmentsService(req.tenantId) }); }
  catch (error: any) { return res.status(500).json({ success: false, message: error.message }); }
};

export const checkLockStatus = async (req: any, res: Response) => {
  try { return res.json({ success: true, data: { locked: await isStudentFeeLockedService(req.tenantId, req.params.studentId) } }); }
  catch (error: any) { return res.status(400).json({ success: false, message: error.message }); }
};
