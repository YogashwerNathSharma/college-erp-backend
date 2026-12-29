import { Response } from "express";
import {
  createScholarshipService,
  getScholarshipsService,
  updateScholarshipService,
  deleteScholarshipService,
  createAwardService,
  updateAwardService,
  deleteAwardService,
  requestCautionRefundService, getCautionRefundsService, updateCautionRefundService,
  requestBonafideLetterService, getBonafideLettersService, issueBonafideLetterService, rejectBonafideLetterService,
  createDepartmentBudgetService, getDepartmentBudgetsService, updateDepartmentBudgetUtilizationService,
} from "./scholarship.service";

const h = (fn: (req: any) => Promise<any>, successStatus = 200) => async (req: any, res: Response) => {
  try { return res.status(successStatus).json({ success: true, data: await fn(req) }); }
  catch (error: any) { return res.status(400).json({ success: false, message: error.message }); }
};

export const createScholarship = async (req: any, res: Response) => {
  try {
    const record = await createScholarshipService(req.body, req.tenantId);
    return res.status(201).json({ success: true, data: record });
  } catch (error: any) {
    return res.status(400).json({ success: false, message: error.message });
  }
};

export const getScholarships = async (req: any, res: Response) => {
  try {
    const data = await getScholarshipsService(req.tenantId);
    return res.json({ success: true, data });
  } catch (error: any) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

export const updateScholarship = async (req: any, res: Response) => {
  try {
    const record = await updateScholarshipService(req.params.id, req.body, req.tenantId);
    return res.json({ success: true, data: record });
  } catch (error: any) {
    return res.status(400).json({ success: false, message: error.message });
  }
};

export const deleteScholarship = async (req: any, res: Response) => {
  try {
    await deleteScholarshipService(req.params.id, req.tenantId);
    return res.json({ success: true, message: "Scholarship deleted" });
  } catch (error: any) {
    return res.status(400).json({ success: false, message: error.message });
  }
};

export const createAward = async (req: any, res: Response) => {
  try {
    const record = await createAwardService(req.params.scholarshipId, req.body, req.tenantId);
    return res.status(201).json({ success: true, data: record });
  } catch (error: any) {
    return res.status(400).json({ success: false, message: error.message });
  }
};

export const updateAward = async (req: any, res: Response) => {
  try {
    const record = await updateAwardService(req.params.awardId, req.body, req.tenantId, req.user?.userId || req.user?.id);
    return res.json({ success: true, data: record });
  } catch (error: any) {
    return res.status(400).json({ success: false, message: error.message });
  }
};

export const requestCautionRefund = h((req) => requestCautionRefundService(req.body, req.tenantId), 201);
export const getCautionRefunds = h((req) => getCautionRefundsService(req.tenantId, req.query.status));
export const updateCautionRefund = h((req) => updateCautionRefundService(req.params.id, req.body, req.tenantId, req.user?.userId || req.user?.id));

export const requestBonafideLetter = h((req) => requestBonafideLetterService(req.body, req.tenantId), 201);
export const getBonafideLetters = h((req) => getBonafideLettersService(req.tenantId, req.query.status));
export const issueBonafideLetter = h((req) => issueBonafideLetterService(req.params.id, req.body, req.tenantId, req.user?.userId || req.user?.id));
export const rejectBonafideLetter = h((req) => rejectBonafideLetterService(req.params.id, req.tenantId));

export const createDepartmentBudget = h((req) => createDepartmentBudgetService(req.body, req.tenantId), 201);
export const getDepartmentBudgets = h((req) => getDepartmentBudgetsService(req.tenantId, req.query.departmentId, req.query.academicYearId));
export const updateDepartmentBudgetUtilization = h((req) => updateDepartmentBudgetUtilizationService(req.params.id, req.body.utilizedDelta, req.tenantId));

export const deleteAward = async (req: any, res: Response) => {
  try {
    await deleteAwardService(req.params.awardId, req.tenantId);
    return res.json({ success: true, message: "Scholarship award deleted" });
  } catch (error: any) {
    return res.status(400).json({ success: false, message: error.message });
  }
};
