// exam-misc.controller.ts
// Handlers that used to be written inline inside exam.routes.ts (seating,
// attendance register, bulk admit cards, delete admit cards). Same
// behaviour and same responses — just moved out of the routes file.

import prisma from "../../utils/prisma";
import {
  generateInterleavedSeatingService,
  generateWholeExamSeatingService,
  getSeatingWithDetailsService,
  getAttendanceRegisterService,
} from "./seating.service";
import { getBulkAdmitCardsService } from "./bulk-admit-cards.service";

export const generateInterleavedSeating = async (req: any, res: any) => {
  try {
    const tenantId = req.user?.tenantId;
    const result = await generateInterleavedSeatingService({ ...req.body, tenantId });
    res.json({ success: true, data: result });
  } catch (error: any) {
    console.error("INTERLEAVED SEATING ERROR:", error);
    res.status(500).json({ success: false, message: error.message || "Error generating seating" });
  }
};

export const generateWholeExamSeating = async (req: any, res: any) => {
  try {
    const tenantId = req.user?.tenantId;
    const result = await generateWholeExamSeatingService({ ...req.body, tenantId });
    res.json({ success: true, data: result });
  } catch (error: any) {
    console.error("WHOLE EXAM SEATING ERROR:", error);
    res.status(500).json({ success: false, message: error.message || "Error generating whole-exam seating" });
  }
};

export const getSeatingDetail = async (req: any, res: any) => {
  try {
    const tenantId = req.user?.tenantId;
    const seats = await getSeatingWithDetailsService(req.params.scheduleId, tenantId);
    res.json({ success: true, data: seats });
  } catch (error: any) {
    res.status(500).json({ success: false, message: error.message });
  }
};

export const getAttendanceRegister = async (req: any, res: any) => {
  try {
    const tenantId = req.user?.tenantId;
    const data = await getAttendanceRegisterService(req.params.examId, tenantId);
    res.json({ success: true, data });
  } catch (error: any) {
    console.error("ATTENDANCE REGISTER ERROR:", error);
    res.status(500).json({ success: false, message: error.message || "Error fetching attendance register" });
  }
};

export const getBulkAdmitCards = async (req: any, res: any) => {
  try {
    const tenantId = req.user?.tenantId;
    const { examName, examId, classId } = req.query as { examName?: string; examId?: string; classId?: string };
    if (!examName && !examId) return res.status(400).json({ success: false, message: "examId or examName is required" });
    // Old links that send only examName are limited to the current academic year.
    const academicYearId = examId ? undefined : (req.academicYearId || req.query.academicYearId || undefined);
    const data = await getBulkAdmitCardsService({ examName, examId, academicYearId, classId, tenantId });
    res.json({ success: true, data });
  } catch (error: any) {
    console.error("BULK ADMIT CARDS ERROR:", error);
    res.status(500).json({ success: false, message: error.message || "Error fetching bulk admit cards" });
  }
};

export const deleteAdmitCardsService = async (examId: string, tenantId: string) => {
  const result = await prisma.admitCard.deleteMany({ where: { examId, tenantId } });
  return result.count;
};

export const deleteAdmitCards = async (req: any, res: any) => {
  try {
    const count = await deleteAdmitCardsService(req.params.id, req.user?.tenantId);
    res.json({ success: true, message: `Deleted ${count} admit cards`, count });
  } catch (error: any) {
    res.status(500).json({ success: false, message: error.message });
  }
};
