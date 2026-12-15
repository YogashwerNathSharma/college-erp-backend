/**
 * 👨👩👧 Parent Portal — Routes
 *
 * All routes are protected by authMiddleware.
 * POST /register is open to any authenticated user (for initial linking).
 * All other routes require PARENT role.
 */

import { Router } from "express";
import { authMiddleware } from "../../middleware/auth.middleware";
import { resolveTenant } from "../../middleware/tenant.middleware";
import { resolveAcademicYear, requireAcademicYear } from "../../middleware/academicYear.middleware";
import { allowRoles } from "../../middleware/role.middleware";
import * as parentController from "./parent.controller";

const router = Router();

// Resolve the authenticated tenant and selected academic year before portal handlers.
router.use(authMiddleware, resolveTenant, resolveAcademicYear);

// ─── Public (auth required, but any role can register as parent) ───
router.post("/register", parentController.register);

// ─── Protected: PARENT + ADMIN (admin can view parent data too) ───
router.get(
  "/my-children",
  requireAcademicYear,
  allowRoles("PARENT", "ADMIN"),
  parentController.getMyChildren
);

router.get(
  "/notices",
  allowRoles("PARENT", "ADMIN"),
  parentController.getNotices
);

router.get(
  "/profile",
  allowRoles("PARENT"),
  parentController.getProfile
);

router.put(
  "/profile",
  allowRoles("PARENT"),
  parentController.updateProfile
);

// ─── Child-specific routes (must come after static routes) ───
router.get(
  "/child/:studentId/attendance",
  requireAcademicYear,
  allowRoles("PARENT", "ADMIN"),
  parentController.getChildAttendance
);

router.get(
  "/child/:studentId/results",
  requireAcademicYear,
  allowRoles("PARENT", "ADMIN"),
  parentController.getChildResults
);

router.get(
  "/child/:studentId/fees",
  requireAcademicYear,
  allowRoles("PARENT", "ADMIN"),
  parentController.getChildFees
);

export default router;
