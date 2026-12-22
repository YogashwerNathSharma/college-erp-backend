import { Router } from "express";
import { authMiddleware } from "../../middleware/auth.middleware";
import { resolveTenant } from "../../middleware/tenant.middleware";
import { resolveAcademicYear } from "../../middleware/academicYear.middleware";
import { requirePermission } from "../../middleware/permission.middleware";
import {
  createAssignment,
  listAssignments,
  getAssignment,
  updateAssignment,
  deleteAssignment,
  listMyAssignments,
  submitAssignment,
  gradeSubmission,
} from "./assignment.controller";

const router = Router();

router.use(authMiddleware);
router.use(resolveTenant, resolveAcademicYear);

// ---- Student/parent side: "my homework" ----
// GET /api/assignment/my — logged-in student's assignments + their own submission status
router.get("/my", requirePermission("homework.view"), listMyAssignments);
// POST /api/assignment/:id/submit — student submits (text and/or file URL already uploaded)
router.post("/:id/submit", requirePermission("homework.view"), submitAssignment);

// ---- Teacher side ----
// GET /api/assignment — list (filters: classId, sectionId, subjectId, teacherId, academicYearId)
router.get("/", requirePermission("homework.view"), listAssignments);
// GET /api/assignment/:id — single + every student's submission (grading view)
router.get("/:id", requirePermission("homework.view"), getAssignment);
// POST /api/assignment — create homework for a class/section
router.post("/", requirePermission("homework.create"), createAssignment);
// PUT /api/assignment/:id — edit title/description/attachment/due date
router.put("/:id", requirePermission("homework.create"), updateAssignment);
// DELETE /api/assignment/:id — soft delete
router.delete("/:id", requirePermission("homework.create"), deleteAssignment);
// POST /api/assignment/submission/:submissionId/grade — grade one student's submission
router.post("/submission/:submissionId/grade", requirePermission("homework.create"), gradeSubmission);

export default router;
