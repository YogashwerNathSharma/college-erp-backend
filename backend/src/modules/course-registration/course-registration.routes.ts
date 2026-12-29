import { Router } from "express";
import {
  registerCourse, getCourseRegistrations, updateCourseRegistration, dropCourseRegistration,
} from "./course-registration.controller";
import { authMiddleware } from "../../middleware/auth.middleware";
import { allowRoles } from "../../middleware/role.middleware";
import { resolveTenant } from "../../middleware/tenant.middleware";

// Mounted at /api/course-registrations, gated by moduleGate("course-registration").
const router = Router();

router.get("/", authMiddleware, resolveTenant, getCourseRegistrations);
router.post("/", authMiddleware, allowRoles("ADMIN"), resolveTenant, registerCourse);
router.put("/:id", authMiddleware, allowRoles("ADMIN"), resolveTenant, updateCourseRegistration);
router.patch("/:id/drop", authMiddleware, allowRoles("ADMIN"), resolveTenant, dropCourseRegistration);

export default router;
