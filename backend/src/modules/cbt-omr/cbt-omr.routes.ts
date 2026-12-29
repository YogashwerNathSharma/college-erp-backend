import { Router } from "express";
import {
  createExam, getExams, createQuestion, getQuestions, addQuestionToExam,
  startAttempt, submitAttempt, scanOmr, getExamAnalytics,
  getExamForTaking, startMyAttempt, submitMyAttempt,
} from "./cbt-omr.controller";
import { authMiddleware } from "../../middleware/auth.middleware";
import { allowRoles } from "../../middleware/role.middleware";
import { resolveTenant } from "../../middleware/tenant.middleware";

// Mounted at /api/cbt, gated by moduleGate("cbt-omr"). Endpoints match
// Implementation Blueprint v1.0 §6: GET /exams, POST /exams,
// POST /questions, POST /exams/:id/start, POST /exams/:id/submit,
// POST /omr/scan, GET /exams/:id/analytics.
const router = Router();

router.get("/exams", authMiddleware, resolveTenant, getExams);
router.post("/exams", authMiddleware, allowRoles("ADMIN", "TEACHER"), resolveTenant, createExam);
router.post("/questions", authMiddleware, allowRoles("ADMIN", "TEACHER"), resolveTenant, createQuestion);
router.get("/questions", authMiddleware, resolveTenant, getQuestions);
router.post("/exams/:examId/questions", authMiddleware, allowRoles("ADMIN", "TEACHER"), resolveTenant, addQuestionToExam);
router.post("/exams/:examId/start", authMiddleware, resolveTenant, startAttempt);
router.post("/attempts/:attemptId/submit", authMiddleware, resolveTenant, submitAttempt);
router.post("/omr/scan", authMiddleware, allowRoles("ADMIN", "TEACHER"), resolveTenant, scanOmr);
router.get("/exams/:examId/analytics", authMiddleware, resolveTenant, getExamAnalytics);

// Student-facing (self-service) — studentId is NEVER taken from the
// client here; it's resolved server-side from the logged-in user via
// resolveStudentIdFromUser, same convention as student-portal.
router.get("/exams/:examId/take", authMiddleware, resolveTenant, getExamForTaking);
router.post("/exams/:examId/my-start", authMiddleware, resolveTenant, startMyAttempt);
router.post("/attempts/:attemptId/my-submit", authMiddleware, resolveTenant, submitMyAttempt);

export default router;
