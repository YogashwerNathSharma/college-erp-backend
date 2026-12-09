// ─────────────────────────────────────────────────────────────
// TEACHER APPLICATIONS ROUTES
// Class teacher: view pending student applications, approve/reject.
// Additive module — registered separately in app.ts.
// ─────────────────────────────────────────────────────────────

import { Router } from "express";
import { authMiddleware } from "../../middleware/auth.middleware";
import { resolveTenant } from "../../middleware/tenant.middleware";
import { resolveAcademicYear } from "../../middleware/academicYear.middleware";
import { allowRoles } from "../../middleware/role.middleware";
import {
  getTeacherApplicationsController,
  approveApplicationController,
  rejectApplicationController,
} from "../student-portal/application.controller";

const router = Router();

router.use("/applications", authMiddleware, resolveTenant, resolveAcademicYear, allowRoles("TEACHER"));

router.get("/applications", getTeacherApplicationsController);
router.put("/applications/:id/approve", approveApplicationController);
router.put("/applications/:id/reject", rejectApplicationController);

export default router;
