import { Response } from "express";
import {
  createItemService, getItemsService, updateItemService,
  requestLoanService, getLoansService, approveLoanService, rejectLoanService, dispatchLoanService, returnLoanService,
} from "./digital-repository.service";

const h = (fn: (req: any) => Promise<any>, successStatus = 200) => async (req: any, res: Response) => {
  try { return res.status(successStatus).json({ success: true, data: await fn(req) }); }
  catch (error: any) { return res.status(400).json({ success: false, message: error.message }); }
};

export const createItem = h((req) => createItemService(req.body, req.tenantId), 201);
export const getItems = h((req) => getItemsService(req.tenantId, req.query.itemType, req.query.campusId));
export const updateItem = h((req) => updateItemService(req.params.id, req.body, req.tenantId));
export const requestLoan = h((req) => requestLoanService(req.body, req.tenantId), 201);
export const getLoans = h((req) => getLoansService(req.tenantId, req.query.itemId, req.query.campusId, req.query.status));
export const approveLoan = h((req) => approveLoanService(req.params.id, req.body, req.tenantId));
export const rejectLoan = h((req) => rejectLoanService(req.params.id, req.tenantId));
export const dispatchLoan = h((req) => dispatchLoanService(req.params.id, req.tenantId));
export const returnLoan = h((req) => returnLoanService(req.params.id, req.tenantId));
