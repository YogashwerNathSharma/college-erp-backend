

import { Request, Response } from "express";
import {
  applyLeave,
  getLeaves,
  getLeaveStats,
  updateLeaveStatus,
  cancelLeave,
} from "./leave.service";
import logger from "../../config/logger";
import prisma from "../../utils/prisma";

// ✅ APPLY LEAVE
export const apply = async (req: any, res: Response) => {
  try {
    const tenantId = req.user?.tenantId;
    if (!tenantId) {
      return res.status(401).json({ success: false, message: "Unauthorized" });
    }

    // Use middleware-injected academicYearId as primary, fallback to body
    const academicYearId = (req as any).academicYearId || req.body.academicYearId;
    const body: any = { ...req.body, academicYearId };

    // Teacher Portal: a logged-in TEACHER can only apply for THEMSELVES.
    // The teacher is found from the login email (same rule as teacher.me.controller),
    // so the body's teacherId (missing from the Portal form) is ignored.
    if (req.user?.role === "TEACHER") {
      const login = await prisma.user.findFirst({ where: { id: req.user.userId, tenantId }, select: { email: true } });
      const me = login?.email
        ? await prisma.teacher.findFirst({
            where: { email: { equals: login.email, mode: "insensitive" }, tenantId, isDeleted: false },
            select: { id: true },
          })
        : null;
      if (!me) return res.status(404).json({ success: false, message: "Teacher record not found for this login" });
      body.teacherId = me.id;
    }

    // Portal sends leaveTypeId; the leave row stores the type name.
    if (!body.leaveType && body.leaveTypeId) {
      const lt = await prisma.leaveType.findFirst({ where: { id: String(body.leaveTypeId), tenantId }, select: { name: true } });
      if (!lt) return res.status(400).json({ success: false, message: "Invalid leave type" });
      body.leaveType = lt.name;
    }
    if (!body.leaveType) return res.status(400).json({ success: false, message: "Leave type is required" });

    const leave = await applyLeave(body, tenantId);
    return res.status(201).json({ success: true, data: leave });
  } catch (e: any) {
    logger.error("APPLY LEAVE ERROR:", e);
    return res.status(400).json({ success: false, message: e.message });
  }
};

// ✅ GET ALL LEAVES
export const getAll = async (req: any, res: Response) => {
  try {
    const tenantId = req.user?.tenantId;
    if (!tenantId) {
      return res.status(401).json({ success: false, message: "Unauthorized" });
    }

    const data = await getLeaves({ ...req.query, ...(req.ownTeacherId ? { teacherId: req.ownTeacherId } : {}), academicYearId: (req as any).academicYearId || req.query.academicYearId }, tenantId);
    return res.json({ success: true, data });
  } catch (e: any) {
    logger.error("GET LEAVES ERROR:", e);
    return res.status(500).json({ success: false, message: e.message });
  }
};

// ✅ GET STATS
export const stats = async (req: any, res: Response) => {
  try {
    const tenantId = req.user?.tenantId;
    if (!tenantId) {
      return res.status(401).json({ success: false, message: "Unauthorized" });
    }

    const teacherId = (req.ownTeacherId || req.query.teacherId) as string | undefined;
    const data = await getLeaveStats(tenantId, teacherId, (req as any).academicYearId);
    return res.json({ success: true, data });
  } catch (e: any) {
    logger.error("LEAVE STATS ERROR:", e);
    return res.status(500).json({ success: false, message: e.message });
  }
};

// ✅ APPROVE / REJECT
export const approve = async (req: any, res: Response) => {
  try {
    const tenantId = req.user?.tenantId;
    const userId = (req.user?.userId || (req.user as any)?.id);
    const { id } = req.params;
    const { status } = req.body;

    if (!tenantId) {
      return res.status(401).json({ success: false, message: "Unauthorized" });
    }

    if (!["APPROVED", "REJECTED"].includes(status)) {
      return res.status(400).json({ success: false, message: "Invalid status" });
    }

    const data = await updateLeaveStatus(id, status, userId, tenantId, (req as any).academicYearId);
    return res.json({ success: true, data });
  } catch (e: any) {
    logger.error("APPROVE LEAVE ERROR:", e);
    return res.status(400).json({ success: false, message: e.message });
  }
};

// ✅ CANCEL / DELETE
export const remove = async (req: any, res: Response) => {
  try {
    const tenantId = req.user?.tenantId;
    const { id } = req.params;

    if (!tenantId) {
      return res.status(401).json({ success: false, message: "Unauthorized" });
    }

    await cancelLeave(id, tenantId, (req as any).academicYearId);
    return res.json({ success: true, message: "Leave cancelled successfully" });
  } catch (e: any) {
    logger.error("CANCEL LEAVE ERROR:", e);
    return res.status(400).json({ success: false, message: e.message });
  }
};

