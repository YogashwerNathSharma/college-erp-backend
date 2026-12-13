import express from "express";
import {
  teacherList,
  leave,
  salary,
  performance,
  subjectAssignment,
  workload,
} from "./report.controller";
import { authMiddleware } from "../../middleware/auth.middleware";
import { resolveTenant } from "../../middleware/tenant.middleware";
import { resolveAcademicYear } from "../../middleware/academicYear.middleware";

// Mounted at /api/teacher-report (see app.ts). It used to sit under
// /api/teacher AFTER teacherRoutes, whose catch-all GET /:id swallowed
// /teacher-list, /leave, /salary ... so every report came back empty.
const router = express.Router();
const guard = [authMiddleware, resolveTenant, resolveAcademicYear];

router.get("/teacher-list", ...guard, teacherList);
router.get("/leave", ...guard, leave);
router.get("/salary", ...guard, salary);
router.get("/performance", ...guard, performance);
router.get("/subject-assignment", ...guard, subjectAssignment);
router.get("/workload", ...guard, workload);

export default router;
