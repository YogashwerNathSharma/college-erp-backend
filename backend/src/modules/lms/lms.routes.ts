import { Router } from "express";
import {
  createCourse, getCourses, addLecture, recordProgress, askDoubt, getDoubts, answerDoubt,
} from "./lms.controller";
import { authMiddleware } from "../../middleware/auth.middleware";
import { allowRoles } from "../../middleware/role.middleware";
import { resolveTenant } from "../../middleware/tenant.middleware";

// Mounted at /api/lms, gated by moduleGate("lms"). Endpoints match
// Implementation Blueprint v1.0 §6 exactly: GET /courses, POST /courses,
// POST /courses/:id/lectures, POST /lectures/:id/progress, POST /doubts
// (+ the obvious read/answer counterparts).
const router = Router();

router.get("/courses", authMiddleware, resolveTenant, getCourses);
router.post("/courses", authMiddleware, allowRoles("ADMIN", "TEACHER"), resolveTenant, createCourse);
router.post("/courses/:courseId/lectures", authMiddleware, allowRoles("ADMIN", "TEACHER"), resolveTenant, addLecture);
router.post("/lectures/:lectureId/progress", authMiddleware, resolveTenant, recordProgress);
router.post("/lectures/:lectureId/doubts", authMiddleware, resolveTenant, askDoubt);
router.get("/doubts", authMiddleware, resolveTenant, getDoubts);
router.put("/doubts/:doubtId/answer", authMiddleware, allowRoles("ADMIN", "TEACHER"), resolveTenant, answerDoubt);

export default router;
