import { Response } from "express";
import {
  createDriveService,
  getDrivesService,
  updateDriveService,
  deleteDriveService,
  addRecordService,
  updateRecordService,
  deleteRecordService,
  upsertResumeService, getResumeService, checkEligibilityService,
  createRoundService, getRoundsService, setRoundResultService, getRoundResultsService,
  createOfferService, getOffersService, updateOfferStatusService,
  createInternshipService, getInternshipsService, updateInternshipService,
  getPlacementAnalyticsService,
} from "./placement.service";

const h = (fn: (req: any) => Promise<any>, successStatus = 200) => async (req: any, res: Response) => {
  try { return res.status(successStatus).json({ success: true, data: await fn(req) }); }
  catch (error: any) { return res.status(400).json({ success: false, message: error.message }); }
};

export const createDrive = async (req: any, res: Response) => {
  try {
    const record = await createDriveService(req.body, req.tenantId);
    return res.status(201).json({ success: true, data: record });
  } catch (error: any) {
    return res.status(400).json({ success: false, message: error.message });
  }
};

export const getDrives = async (req: any, res: Response) => {
  try {
    const data = await getDrivesService(req.tenantId);
    return res.json({ success: true, data });
  } catch (error: any) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

export const updateDrive = async (req: any, res: Response) => {
  try {
    const record = await updateDriveService(req.params.id, req.body, req.tenantId);
    return res.json({ success: true, data: record });
  } catch (error: any) {
    return res.status(400).json({ success: false, message: error.message });
  }
};

export const deleteDrive = async (req: any, res: Response) => {
  try {
    await deleteDriveService(req.params.id, req.tenantId);
    return res.json({ success: true, message: "Placement drive deleted" });
  } catch (error: any) {
    return res.status(400).json({ success: false, message: error.message });
  }
};

export const addRecord = async (req: any, res: Response) => {
  try {
    const record = await addRecordService(req.params.driveId, req.body, req.tenantId);
    return res.status(201).json({ success: true, data: record });
  } catch (error: any) {
    return res.status(400).json({ success: false, message: error.message });
  }
};

export const updateRecord = async (req: any, res: Response) => {
  try {
    const record = await updateRecordService(req.params.recordId, req.body, req.tenantId);
    return res.json({ success: true, data: record });
  } catch (error: any) {
    return res.status(400).json({ success: false, message: error.message });
  }
};

export const upsertResume = h((req) => upsertResumeService(req.body, req.tenantId), 201);
export const getResume = h((req) => getResumeService(req.params.studentId, req.tenantId));
export const checkEligibility = h((req) => checkEligibilityService(req.params.driveId, req.params.studentId, req.tenantId));

export const createRound = h((req) => createRoundService(req.params.driveId, req.body, req.tenantId), 201);
export const getRounds = h((req) => getRoundsService(req.params.driveId, req.tenantId));
export const setRoundResult = h((req) => setRoundResultService(req.params.recordId, req.params.roundId, req.body, req.tenantId));
export const getRoundResults = h((req) => getRoundResultsService(req.params.recordId, req.tenantId));

export const createOffer = h((req) => createOfferService(req.body, req.tenantId), 201);
export const getOffers = h((req) => getOffersService(req.tenantId, req.query.studentId));
export const updateOfferStatus = h((req) => updateOfferStatusService(req.params.id, req.body.status, req.tenantId));

export const createInternship = h((req) => createInternshipService(req.body, req.tenantId), 201);
export const getInternships = h((req) => getInternshipsService(req.tenantId, req.query.studentId));
export const updateInternship = h((req) => updateInternshipService(req.params.id, req.body, req.tenantId));

export const getPlacementAnalytics = h((req) => getPlacementAnalyticsService(req.tenantId));

export const deleteRecord = async (req: any, res: Response) => {
  try {
    await deleteRecordService(req.params.recordId, req.tenantId);
    return res.json({ success: true, message: "Placement record deleted" });
  } catch (error: any) {
    return res.status(400).json({ success: false, message: error.message });
  }
};
