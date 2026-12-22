import { Request, Response } from "express";
import * as enquiryService from "./enquiry.service";

const tid = (req: any) => req.tenantId || req.user?.tenantId;
const uid = (req: any) => req.user?.userId || req.user?.id;

const handle = (fn: (req: any) => Promise<any>, code = 200) => async (req: Request, res: Response) => {
  try {
    const data = await fn(req);
    res.status(code).json({ success: true, data });
  } catch (err: any) {
    console.error("Enquiry module error:", err?.message);
    const isValidation = /required|not found|already/i.test(err?.message || "");
    res.status(isValidation ? 400 : 500).json({ success: false, message: err?.message || "Something went wrong" });
  }
};

export const listEnquiries = handle((req) =>
  enquiryService.listEnquiries(tid(req), {
    status: req.query.status as string,
    source: req.query.source as string,
    assignedTo: req.query.assignedTo as string,
    academicYearId: req.query.academicYearId as string,
    q: req.query.q as string,
  })
);

export const getEnquiry = handle((req) => enquiryService.getEnquiryById(tid(req), req.params.id));

export const createEnquiry = handle((req) => enquiryService.createEnquiry(tid(req), uid(req), req.body), 201);

export const updateEnquiry = handle((req) => enquiryService.updateEnquiry(tid(req), req.params.id, req.body));

export const addFollowUp = handle(
  (req) =>
    enquiryService.addFollowUp(
      tid(req),
      req.params.id,
      uid(req),
      req.body.note,
      req.body.nextAction,
      req.body.nextFollowUpAt
    ),
  201
);

export const markLost = handle((req) => enquiryService.markLost(tid(req), req.params.id, req.body?.lostReason));

export const convertEnquiry = handle(
  (req) => enquiryService.convertEnquiryToAdmission(tid(req), req.params.id, req.body),
  201
);

export const getEnquiryStats = handle((req) => enquiryService.getEnquiryStats(tid(req), req.query.academicYearId as string));
