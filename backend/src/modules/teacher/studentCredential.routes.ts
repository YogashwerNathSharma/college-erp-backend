// ─────────────────────────────────────────────────────────────
// TEACHER — MY CLASS STUDENT LOGINS
// Lets the class teacher view and generate/reset login
// credentials for the students in their own section, so Admin's
// manual load is reduced. Scoped strictly to the teacher's own
// class-teacher section (enforced in studentCredential.service.ts).
// Additive module — registered separately in app.ts.
// ─────────────────────────────────────────────────────────────

import { Router } from "express";
import { authMiddleware } from "../../middleware/auth.middleware";
import { resolveTenant } from "../../middleware/tenant.middleware";
import { resolveAcademicYear } from "../../middleware/academicYear.middleware";
import { allowRoles } from "../../middleware/role.middleware";
import {
  getMyClassStudentsCredentialsController,
  teacherGenerateLoginController,
  teacherResetPasswordController,
  teacherRegenerateLoginController,
  teacherBulkGenerateLoginController,
} from "./studentCredential.controller";

const router = Router();

router.use("/my-class-students", authMiddleware, resolveTenant, resolveAcademicYear, allowRoles("TEACHER"));

router.get("/my-class-students/credentials", getMyClassStudentsCredentialsController);
router.post("/my-class-students/:studentId/generate-login", teacherGenerateLoginController);
router.post("/my-class-students/:studentId/reset-password", teacherResetPasswordController);
router.post("/my-class-students/:studentId/regenerate-login", teacherRegenerateLoginController);
router.post("/my-class-students/generate-login-bulk", teacherBulkGenerateLoginController);

export default router;
