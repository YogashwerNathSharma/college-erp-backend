import { Response } from "express";
import {
  createInternationalStudentService, getInternationalStudentsService, updateFrroService,
  createProgramService, getProgramsService, closeProgramService,
  applyToProgramService, getApplicationsService, selectApplicationService, rejectApplicationService, completeApplicationService,
} from "./international-office.service";

const h = (fn: (req: any) => Promise<any>, successStatus = 200) => async (req: any, res: Response) => {
  try { return res.status(successStatus).json({ success: true, data: await fn(req) }); }
  catch (error: any) { return res.status(400).json({ success: false, message: error.message }); }
};

export const createInternationalStudent = h((req) => createInternationalStudentService(req.body, req.tenantId), 201);
export const getInternationalStudents = h((req) => getInternationalStudentsService(req.tenantId, req.query.frroStatus));
export const updateFrro = h((req) => updateFrroService(req.params.id, req.body, req.tenantId));
export const createProgram = h((req) => createProgramService(req.body, req.tenantId), 201);
export const getPrograms = h((req) => getProgramsService(req.tenantId, req.query.status));
export const closeProgram = h((req) => closeProgramService(req.params.id, req.tenantId));
export const applyToProgram = h((req) => applyToProgramService(req.body, req.tenantId), 201);
export const getApplications = h((req) => getApplicationsService(req.tenantId, req.query.programId, req.query.studentId, req.query.status));
export const selectApplication = h((req) => selectApplicationService(req.params.id, req.tenantId));
export const rejectApplication = h((req) => rejectApplicationService(req.params.id, req.tenantId));
export const completeApplication = h((req) => completeApplicationService(req.params.id, req.tenantId));
