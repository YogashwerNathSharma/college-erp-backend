// ═══════════════════════════════════════════════════════
// exam.routes.ts — Full Exam Routes (FIXED + NEW ENDPOINTS)
// ═══════════════════════════════════════════════════════

import express from "express";
import {
  createExam,
  updateExam,
  getExams,
  getExamById,
  deleteExam,
  moveExam,
  addExamSubjects,
  getExamSubjects,
  enterMarks,
  getMarks,
  generateResults,
  getResults,
  getReportCard,
  getBulkReportCards,
  getAggregatedReport,
  getConsolidatedReport,
  getBulkConsolidatedReport,
  createExamSchedule,
  getExamSchedule,
  updateExamSchedule,
  deleteExamSchedule,
  generateSeating,
  getSeatingBySchedule,
  generateAdmitCards,
  getAdmitCard,
  getAdmitCards,
  uploadQuestionPaper,
  getQuestionPapers,
  deleteQuestionPaper,
  assignInvigilator,
  getInvigilators,
  removeInvigilator,
  getExamDashboard,
  getExamReports,
  generateCustomSeating,
  aiArrangeSeating,
  bulkCreateExam,
} from "./exam.controller";
import {
  getReportCardExtras,
  saveLifeSkills,
  saveHealth,
} from "./report-card-extras.controller";
import {
  listSkillMasters,
  createSkillMaster,
  updateSkillMaster,
} from "./report-card-skill-master.controller";
import {
  getTemplateByExam,
  upsertTemplate,
  setTemplateSkills,
} from "./report-card-template.controller";
import {
  getBulkLifeSkills,
  saveBulkLifeSkills,
} from "./report-card-bulk.controller";
import { saveStudentMarks } from "./marks-student.controller";
import { getReportCardAppearance, saveReportCardAppearance } from "./report-card-appearance.controller";
import {
  generateInterleavedSeating,
  generateWholeExamSeating,
  getSeatingDetail,
  getAttendanceRegister,
  getBulkAdmitCards,
  deleteAdmitCards,
} from "./exam-misc.controller";
import { teacherExamGuard, teacherStudentGuard } from "./exam-teacher-scope.middleware";
import { authMiddleware } from "../../middleware/auth.middleware";
import { resolveTenant } from "../../middleware/tenant.middleware";
import { resolveAcademicYear } from "../../middleware/academicYear.middleware";
import prisma from "../../utils/prisma";
import { allowRoles } from "../../middleware/role.middleware";
import { requirePermission, requireAnyPermission } from "../../middleware/permission.middleware";

const router = express.Router();

// Exam module is staff-only. Students and parents read their OWN marks via
// /api/student-portal/* and /api/parent/child/:id/* — never these routes, so
// blocking them here stops a student opening another student's report card.
const staffOnly = (req: any, res: any, next: any) => {
  const role = String(req.user?.role || "").toUpperCase();
  if (role === "STUDENT" || role === "PARENT") {
    return res.status(403).json({ success: false, message: "Forbidden: exam module is for staff only" });
  }
  next();
};

// Shared permission guards
const canViewMarks = requirePermission("marks.view");
const canViewExams = requireAnyPermission("exams.view", "marks.view");

// Apply auth + tenant + academic year + staff-only ONCE for every route below
// (per-route authMiddleware was running a second time on each request).
router.use(authMiddleware, resolveTenant, resolveAcademicYear, staffOnly);

// Year guard: ID-based endpoints must target an exam of the selected academic year
// (same tenant is not enough). Skipped when no year is resolved.
const enforceExamYearScope = async (req: any, res: any, next: any) => {
  try {
    const tenantId = req.tenantId;
    const yearId = req.academicYearId;
    if (!tenantId || !yearId) return next();
    const p = req.params || {};
    // :id is an exam id everywhere except the skill-master routes
    const idIsExam = !String(req.baseUrl + req.path).includes("/report-card-skills/");
    let examId = p.examId || (idIsExam ? p.id : undefined);
    if (!examId && p.scheduleId) {
      const s = await prisma.examSchedule.findFirst({ where: { id: p.scheduleId, tenantId, isDeleted: false }, select: { examId: true } });
      if (!s) return res.status(404).json({ success: false, message: "Exam schedule not found" });
      examId = s.examId;
    }
    if (!examId && p.paperId) {
      const q = await prisma.questionPaper.findFirst({ where: { id: p.paperId, tenantId, isDeleted: false }, select: { examId: true } });
      if (!q) return res.status(404).json({ success: false, message: "Question paper not found" });
      examId = q.examId;
    }
    if (!examId && p.assignmentId) {
      const a = await prisma.invigilatorAssignment.findFirst({ where: { id: p.assignmentId, tenantId, isDeleted: false }, select: { examSchedule: { select: { examId: true } } } });
      if (!a) return res.status(404).json({ success: false, message: "Invigilator assignment not found" });
      examId = a.examSchedule.examId;
    }
    if (!examId && p.templateId) {
      const tpl = await prisma.reportCardTemplate.findFirst({ where: { id: p.templateId, tenantId }, select: { examId: true } });
      if (!tpl) return res.status(404).json({ success: false, message: "Report card template not found" });
      examId = tpl.examId;
    }
    if (!examId) return next();
    const exam = await prisma.exam.findFirst({ where: { id: examId, tenantId, isDeleted: false }, select: { academicYearId: true } });
    if (!exam) return res.status(404).json({ success: false, message: "Exam not found" });
    if (exam.academicYearId !== yearId) {
      return res.status(403).json({ success: false, message: "This exam does not belong to the selected academic year." });
    }
    return next();
  } catch (error) {
    return next(error);
  }
};

router.param("examId", (req, res, next) => enforceExamYearScope(req, res, next));
router.param("id", (req, res, next) => enforceExamYearScope(req, res, next));
router.param("scheduleId", (req, res, next) => enforceExamYearScope(req, res, next));
router.param("paperId", (req, res, next) => enforceExamYearScope(req, res, next));
router.param("assignmentId", (req, res, next) => enforceExamYearScope(req, res, next));
router.param("templateId", (req, res, next) => enforceExamYearScope(req, res, next));

// ═══════════════════════════════════════════════════════
// STATIC ROUTES FIRST (before :id routes)
// ═══════════════════════════════════════════════════════

router.get("/", requirePermission("marks.view"), getExams);
router.post("/", allowRoles("ADMIN", "SUPER_ADMIN"), createExam);

router.get("/dashboard", requirePermission("marks.view"), getExamDashboard);

// Bulk Create Exam (All Classes + Schedule at once)
router.post("/bulk-create", allowRoles("ADMIN", "SUPER_ADMIN"), bulkCreateExam);
router.get("/reports", requirePermission("marks.view"), getExamReports);

router.post("/subjects", allowRoles("ADMIN", "SUPER_ADMIN"), addExamSubjects);
router.post("/marks", requirePermission("marks.entry"), teacherExamGuard, enterMarks);

router.get("/consolidated-report/:studentId", requirePermission("marks.view"), teacherStudentGuard, getConsolidatedReport);
router.get("/consolidated-report-bulk", requirePermission("marks.view"), teacherStudentGuard, getBulkConsolidatedReport);
router.post("/consolidated-report-bulk", requirePermission("marks.view"), teacherStudentGuard, getBulkConsolidatedReport);

// Report card extras: Life Skills + Health (DB-backed, per student per session)
router.get("/report-card-extras/:studentId", requirePermission("marks.view"), teacherStudentGuard, getReportCardExtras);
router.post("/report-card-extras/:studentId/life-skills", requirePermission("marks.entry"), teacherStudentGuard, saveLifeSkills);
router.post("/report-card-extras/:studentId/health", requirePermission("marks.entry"), teacherStudentGuard, saveHealth);

// Skill master (admin-managed list of report card life skills)
router.get("/report-card-skills", requirePermission("marks.view"), listSkillMasters);
router.post("/report-card-skills", allowRoles("ADMIN", "SUPER_ADMIN"), createSkillMaster);
router.put("/report-card-skills/:id", allowRoles("ADMIN", "SUPER_ADMIN"), updateSkillMaster);

// Report card template per exam (layout + ordered skills)
router.get("/:examId/report-card-template", requirePermission("marks.view"), teacherExamGuard, getTemplateByExam);
router.put("/:examId/report-card-template", allowRoles("ADMIN", "SUPER_ADMIN"), upsertTemplate);
router.put("/report-card-template/:templateId/skills", allowRoles("ADMIN", "SUPER_ADMIN"), setTemplateSkills);

// Bulk life-skill entry for a whole exam (class-wide, Marks Entry style)
router.get("/report-card-bulk/:examId", requirePermission("marks.view"), teacherExamGuard, getBulkLifeSkills);
router.post("/report-card-bulk/:examId", requirePermission("marks.entry"), teacherExamGuard, saveBulkLifeSkills);

// School-wide report card toolbox settings — everyone reads, only Admin saves.
router.get("/report-card-appearance", getReportCardAppearance);
router.put("/report-card-appearance", allowRoles("ADMIN", "SUPER_ADMIN", "TENANT_ADMIN"), saveReportCardAppearance);

// Save marks for ONE student only (other students are not touched)
router.post("/:id/marks/student", requirePermission("marks.entry"), teacherExamGuard, saveStudentMarks);

// Exam Schedule
router.post("/schedule", allowRoles("ADMIN", "SUPER_ADMIN"), createExamSchedule);
router.put("/schedule/:scheduleId", allowRoles("ADMIN", "SUPER_ADMIN"), updateExamSchedule);
router.delete("/schedule/:scheduleId", allowRoles("ADMIN", "SUPER_ADMIN"), deleteExamSchedule);

// ─────────────────────────────────────────────────────────────
// SEATING ROUTES
// ─────────────────────────────────────────────────────────────
router.post("/seating/generate", allowRoles("ADMIN", "SUPER_ADMIN"), generateSeating);
router.post("/seating/generate-custom", allowRoles("ADMIN", "SUPER_ADMIN"), generateCustomSeating);
router.post("/seating/ai-arrange", allowRoles("ADMIN", "SUPER_ADMIN"), aiArrangeSeating);

// Single schedule interleaved seating
router.post(
  "/seating/generate-interleaved",
  allowRoles("ADMIN", "SUPER_ADMIN"),
  generateInterleavedSeating
);

// Whole-exam seating — generates same plan for ALL subject schedules at once
router.post(
  "/seating/generate-whole-exam",
  allowRoles("ADMIN", "SUPER_ADMIN"),
  generateWholeExamSeating
);

// Get seating with full student details (enriched — includes fatherName, sectionName)
router.get(
  "/seating-detail/:scheduleId",
  canViewExams,
  getSeatingDetail
);

router.get("/seating/:scheduleId", canViewExams, getSeatingBySchedule);

// Attendance register — room-wise list with all subject dates as columns
router.get(
  "/attendance-register/:examId",
  canViewExams,
  teacherExamGuard,
  getAttendanceRegister
);

// ─────────────────────────────────────────────────────────────
// ADMIT CARD ROUTES
// ─────────────────────────────────────────────────────────────
router.post("/admit-cards/generate", allowRoles("ADMIN", "SUPER_ADMIN"), generateAdmitCards);

router.get(
  "/admit-cards/bulk",
  canViewExams,
  getBulkAdmitCards
);

// Question Papers
router.post("/question-papers", allowRoles("ADMIN", "TEACHER", "SUPER_ADMIN"), uploadQuestionPaper);
router.delete("/question-papers/:paperId", allowRoles("ADMIN", "SUPER_ADMIN"), deleteQuestionPaper);

// Invigilators
router.post("/invigilators", allowRoles("ADMIN", "SUPER_ADMIN"), assignInvigilator);
router.get("/invigilators/:scheduleId", canViewExams, getInvigilators);
router.delete("/invigilators/:assignmentId", allowRoles("ADMIN", "SUPER_ADMIN"), removeInvigilator);

// ═══════════════════════════════════════════════════════
// DYNAMIC :id ROUTES (AFTER all static routes)
// ═══════════════════════════════════════════════════════

router.get("/:id", canViewExams, teacherExamGuard, getExamById);
router.put("/:id", allowRoles("ADMIN", "SUPER_ADMIN"), updateExam);
router.delete("/:id", allowRoles("ADMIN", "SUPER_ADMIN"), deleteExam);
router.patch("/:id/move", allowRoles("ADMIN", "SUPER_ADMIN"), moveExam);

router.get("/:id/subjects", canViewExams, teacherExamGuard, getExamSubjects);
router.get("/:id/marks", canViewMarks, teacherExamGuard, getMarks);
router.post("/:id/generate-results", allowRoles("ADMIN", "SUPER_ADMIN"), generateResults);
router.get("/:id/results", canViewMarks, teacherExamGuard, getResults);
router.get("/:examId/report-card/:studentId", canViewMarks, teacherExamGuard, getReportCard);
router.get("/:examId/report-cards-bulk", canViewMarks, teacherExamGuard, getBulkReportCards);
router.get("/:examId/aggregated-report/:studentId", canViewMarks, teacherExamGuard, getAggregatedReport);
router.get("/:id/schedule", canViewExams, teacherExamGuard, getExamSchedule);

router.get("/:id/admit-cards", canViewExams, teacherExamGuard, getAdmitCards);
router.get("/:examId/admit-card/:studentId", canViewExams, teacherExamGuard, getAdmitCard);

router.delete("/:id/admit-cards", allowRoles("ADMIN", "SUPER_ADMIN"), deleteAdmitCards);

router.get("/:id/question-papers", canViewExams, teacherExamGuard, getQuestionPapers);

export default router;
