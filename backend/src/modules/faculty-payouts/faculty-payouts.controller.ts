import { Response } from "express";
import {
  createRuleService, getRulesService, calculateMonthlyPayoutService,
  getStatementsService, approveStatementService, markStatementPaidService,
} from "./faculty-payouts.service";

export const createRule = async (req: any, res: Response) => {
  try { return res.status(201).json({ success: true, data: await createRuleService(req.body, req.tenantId) }); }
  catch (error: any) { return res.status(400).json({ success: false, message: error.message }); }
};

export const getRules = async (req: any, res: Response) => {
  try { return res.json({ success: true, data: await getRulesService(req.tenantId, req.query.teacherId) }); }
  catch (error: any) { return res.status(500).json({ success: false, message: error.message }); }
};

export const calculateMonthlyPayout = async (req: any, res: Response) => {
  try { return res.json({ success: true, data: await calculateMonthlyPayoutService(req.body, req.tenantId) }); }
  catch (error: any) { return res.status(400).json({ success: false, message: error.message }); }
};

export const getStatements = async (req: any, res: Response) => {
  try { return res.json({ success: true, data: await getStatementsService(req.tenantId, { teacherId: req.query.teacherId, month: req.query.month, status: req.query.status }) }); }
  catch (error: any) { return res.status(500).json({ success: false, message: error.message }); }
};

export const approveStatement = async (req: any, res: Response) => {
  try { return res.json({ success: true, data: await approveStatementService(req.params.id, req.user?.userId || req.user?.id, req.tenantId) }); }
  catch (error: any) { return res.status(400).json({ success: false, message: error.message }); }
};

export const markStatementPaid = async (req: any, res: Response) => {
  try { return res.json({ success: true, data: await markStatementPaidService(req.params.id, req.user?.userId || req.user?.id, req.tenantId) }); }
  catch (error: any) { return res.status(400).json({ success: false, message: error.message }); }
};
