// ─────────────────────────────────────────────────────────────
// TEACHER COMPLAINTS ROUTES
// Class teacher: view complaints routed to them, reply/resolve,
// and raise a complaint of their own (teacher -> parent direction).
// Additive module — registered separately in app.ts.
// ─────────────────────────────────────────────────────────────

import { Router } from "express";
import { authMiddleware } from "../../middleware/auth.middleware";
import { resolveTenant } from "../../middleware/tenant.middleware";
import { resolveAcademicYear } from "../../middleware/academicYear.middleware";
import { allowRoles } from "../../middleware/role.middleware";
import {
  getTeacherComplaintsController,
  raiseTeacherComplaintController,
  updateComplaintController,
} from "../student-portal/complaint.controller";

const router = Router();

router.use("/complaints", authMiddleware, resolveTenant, resolveAcademicYear, allowRoles("TEACHER"));

router.get("/complaints", getTeacherComplaintsController);
router.post("/complaints", raiseTeacherComplaintController);
router.put("/complaints/:id", updateComplaintController);

export default router;
