import { Response } from "express";
import {
  createLedgerEntryService, getLedgerEntriesService, generateUcService, getUcsService, submitUcService, approveUcService,
  createTenderService, getTendersService, publishTenderService, awardTenderService,
  createPoService, getPosService, recordGrnService, closePoService,
  createStipendService, getStipendsService, payStipendService,
} from "./fund-accounting.service";

const h = (fn: (req: any) => Promise<any>, successStatus = 200) => async (req: any, res: Response) => {
  try { return res.status(successStatus).json({ success: true, data: await fn(req) }); }
  catch (error: any) { return res.status(400).json({ success: false, message: error.message }); }
};

export const createLedgerEntry = h((req) => createLedgerEntryService(req.body, req.tenantId), 201);
export const getLedgerEntries = h((req) => getLedgerEntriesService(req.tenantId, req.query.grantId, req.query.campusId));
export const generateUc = h((req) => generateUcService(req.body, req.tenantId), 201);
export const getUcs = h((req) => getUcsService(req.tenantId, req.query.grantId));
export const submitUc = h((req) => submitUcService(req.params.id, req.tenantId));
export const approveUc = h((req) => approveUcService(req.params.id, req.tenantId));
export const createTender = h((req) => createTenderService(req.body, req.tenantId), 201);
export const getTenders = h((req) => getTendersService(req.tenantId, req.query.status));
export const publishTender = h((req) => publishTenderService(req.params.id, req.tenantId));
export const awardTender = h((req) => awardTenderService(req.params.id, req.tenantId));
export const createPo = h((req) => createPoService(req.body, req.tenantId), 201);
export const getPos = h((req) => getPosService(req.tenantId, req.query.status));
export const recordGrn = h((req) => recordGrnService(req.params.id, req.body, req.tenantId));
export const closePo = h((req) => closePoService(req.params.id, req.tenantId));
export const createStipend = h((req) => createStipendService(req.body, req.tenantId), 201);
export const getStipends = h((req) => getStipendsService(req.tenantId, req.query.scholarId));
export const payStipend = h((req) => payStipendService(req.params.id, req.tenantId));
