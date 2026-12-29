import { Router } from "express";
import {
  createSession, getSessions, enterMarksBulk, computeSgpa, gradeMarksEntry,
  getBacklogs, requestRevaluation, resolveRevaluation, getHallTicket,
} from "./semester-exams.controller";
import { authMiddleware } from "../../middleware/auth.middleware";
import { allowRoles } from "../../middleware/role.middleware";
import { resolveTenant } from "../../middleware/tenant.middleware";

// Mounted at /api/semester-exams, gated by moduleGate("semester-exams").
// Endpoints match Implementation Blueprint v1.0 §6: POST /marks-bulk,
// POST /compute-sgpa, GET /backlogs, POST /revaluation,
// GET /hall-ticket/:studentId (+ session management and grading, needed
// to make the above useful).
const router = Router();

router.get("/sessions", authMiddleware, resolveTenant, getSessions);
router.post("/sessions", authMiddleware, allowRoles("ADMIN"), resolveTenant, createSession);
router.post("/sessions/:examSessionId/marks-bulk", authMiddleware, allowRoles("ADMIN", "TEACHER"), resolveTenant, enterMarksBulk);
router.post("/marks/:marksEntryId/grade", authMiddleware, allowRoles("ADMIN", "TEACHER"), resolveTenant, gradeMarksEntry);
router.post("/compute-sgpa", authMiddleware, resolveTenant, computeSgpa);
router.get("/backlogs/:studentId", authMiddleware, resolveTenant, getBacklogs);
router.post("/marks/:marksEntryId/revaluation", authMiddleware, resolveTenant, requestRevaluation);
router.put("/revaluation/:revaluationId", authMiddleware, allowRoles("ADMIN", "TEACHER"), resolveTenant, resolveRevaluation);
router.get("/hall-ticket/:studentId", authMiddleware, resolveTenant, getHallTicket);

export default router;
