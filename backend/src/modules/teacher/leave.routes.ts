

import express from "express";
import { apply, getAll, stats, approve, remove } from "./leave.controller";
import { authMiddleware } from "../../middleware/auth.middleware";
import { resolveTenant } from "../../middleware/tenant.middleware";
import { resolveAcademicYear } from "../../middleware/academicYear.middleware";
import { allowRoles } from "../../middleware/role.middleware";
import prisma from "../../utils/prisma";
import { teacherSelfScope } from "./teacherSelfScope.middleware";

const router = express.Router();

// APPLY LEAVE
router.post("/", authMiddleware, resolveTenant, resolveAcademicYear, apply);

// GET ALL LEAVES
router.get("/", authMiddleware, resolveTenant, resolveAcademicYear, teacherSelfScope(), getAll);

// LEAVE TYPES (dropdown for Teacher Portal "Apply Leave") - read only, this school's active types
router.get("/types", authMiddleware, resolveTenant, resolveAcademicYear, async (req: any, res) => {
  try {
    const tenantId = req.user?.tenantId;
    if (!tenantId) return res.status(401).json({ success: false, message: "Unauthorized" });
    const data = await prisma.leaveType.findMany({
      where: { tenantId, isActive: true },
      select: { id: true, name: true, code: true, maxDays: true },
      orderBy: { name: "asc" },
    });
    return res.json({ success: true, data });
  } catch (e: any) {
    return res.status(500).json({ success: false, message: e.message });
  }
});

// GET LEAVE STATS
router.get("/stats", authMiddleware, resolveTenant, resolveAcademicYear, teacherSelfScope(), stats);

// APPROVE / REJECT LEAVE
router.put("/:id/approve", authMiddleware, allowRoles("ADMIN"), resolveTenant, resolveAcademicYear, approve);

// CANCEL / DELETE LEAVE
router.delete("/:id", authMiddleware, resolveTenant, resolveAcademicYear, teacherSelfScope({ leaveById: true }), remove);

export default router;

