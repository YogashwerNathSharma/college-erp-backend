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
import { resolveAcademicYear, requireAcademicYear } from "../../middleware/academicYear.middleware";
import { allowRoles } from "../../middleware/role.middleware";
import { requirePermission, requireAnyPermission } from "../../middleware/permission.middleware";
import prisma from "../../utils/prisma";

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
const requireTenantExamYear = (req: any, res: any, next: any) =>
  String(req.user?.role || "").toUpperCase() === "SUPER_ADMIN"
    ? next()
    : requireAcademicYear(req, res, next);

// For ID-based exam/schedule endpoints, ensure the target belongs to the
// currently selected academic year, not merely to the same tenant.
const enforceExamYearScope = async (req: any, res: any, next: any) => {
  try {
    if (String(req.user?.role || "").toUpperCase() === "SUPER_ADMIN") return next();
    const tenantId = req.tenantId || req.user?.tenantId;
    const academicYearId = req.academicYearId;
    const scheduleId = req.params?.scheduleId || req.body?.scheduleId || req.body?.examScheduleId || req.query?.scheduleId;
    const paperId = req.params?.paperId;
    const assignmentId = req.params?.assignmentId;
    const templateId = req.params?.templateId;
    const examId = req.params?.examId || req.params?.id || req.body?.examId || req.query?.examId;
    let targetExamId = examId;

    if (!targetExamId && scheduleId) {
      const schedule = await prisma.examSchedule.findFirst({
        where: { id: scheduleId, tenantId, isDeleted: false },
        select: { examId: true },
      });
      if (!schedule) return res.status(404).json({ success: false, message: "Exam schedule not found" });
      targetExamId = schedule.examId;
    }

    if (!targetExamId && paperId) {
      const paper = await prisma.questionPaper.findFirst({
        where: { id: paperId, tenantId, isDeleted: false },
        select: { examId: true },
      });
      if (!paper) return res.status(404).json({ success: false, message: "Question paper not found" });
      targetExamId = paper.examId;
    }

    if (!targetExamId && assignmentId) {
      const assignment = await prisma.invigilatorAssignment.findFirst({
        where: { id: assignmentId, tenantId, isDeleted: false },
        select: { examSchedule: { select: { examId: true, isDeleted: true } } },
      });
      if (!assignment || assignment.examSchedule.isDeleted) {
        return res.status(404).json({ success: false, message: "Invigilator assignment not found" });
      }
      targetExamId = assignment.examSchedule.examId;
    }

    if (!targetExamId && templateId) {
      const template = await prisma.reportCardTemplate.findFirst({
        where: { id: templateId, tenantId },
        select: { examId: true },
      });
      if (!template) return res.status(404).json({ success: false, message: "Report card template not found" });
      targetExamId = template.examId;
    }

    if (!targetExamId) return next();
    const exam = await prisma.exam.findFirst({
      where: { id: targetExamId, tenantId, isDeleted: false },
      select: { id: true, academicYearId: true },
    });
    if (!exam) return res.status(404).json({ success: false, message: "Exam not found" });
    if (exam.academicYearId !== academicYearId) {
      return res.status(403).json({
        success: false,
        code: "EXAM_ACADEMIC_YEAR_MISMATCH",
        message: "This exam does not belong to the selected academic year.",
      });
    }
    return next();
  } catch (error) {
    return next(error);
  }
};

const enforceSkillMasterYearScope = async (req: any, res: any, next: any) => {
  try {
    if (String(req.user?.role || "").toUpperCase() === "SUPER_ADMIN") return next();
    const skill = await prisma.reportCardSkillMaster.findFirst({
      where: { id: req.params.id, tenantId: req.tenantId || req.user?.tenantId },
      select: { id: true, academicYearId: true },
    });
    if (!skill) return res.status(404).json({ success: false, message: "Report-card skill not found" });
    if (skill.academicYearId !== req.academicYearId) {
      return res.status(403).json({
        success: false,
        code: "SKILL_ACADEMIC_YEAR_MISMATCH",
        message: "This report-card skill does not belong to the selected academic year.",
      });
    }
    return next();
  } catch (error) {
    return next(error);
  }
};

const canViewMarks = requirePermission("marks.view");
const canViewExams = requireAnyPermission("exams.view", "marks.view");

// Apply auth + tenant + academic year + staff-only ONCE for every route below
// (per-route authMiddleware was running a second time on each request).
router.use(authMiddleware, resolveTenant, resolveAcademicYear, staffOnly);

// ═══════════════════════════════════════════════════════
// STATIC ROUTES FIRST (before :id routes)
// ═══════════════════════════════════════════════════════

router.get("/", requirePermission("marks.view"), getExams);
router.post("/", allowRoles("ADMIN", "SUPER_ADMIN"), createExam);

router.get("/dashboard", requirePermission("marks.view"), getExamDashboard);

// Bulk Create Exam (All Classes + Schedule at once)
router.post("/bulk-create", allowRoles("ADMIN", "SUPER_ADMIN"), bulkCreateExam);
router.get("/reports", requireTenantExamYear, enforceExamYearScope, requirePermission("marks.view"), getExamReports);

router.post("/subjects", requireTenantExamYear, enforceExamYearScope, allowRoles("ADMIN", "SUPER_ADMIN"), addExamSubjects);
router.post("/marks", requireTenantExamYear, enforceExamYearScope, requirePermission("marks.entry"), teacherExamGuard, enterMarks);

router.get("/consolidated-report/:studentId", requireTenantExamYear, requirePermission("marks.view"), teacherStudentGuard, getConsolidatedReport);
router.get("/consolidated-report-bulk", requireTenantExamYear, requirePermission("marks.view"), teacherStudentGuard, getBulkConsolidatedReport);
router.post("/consolidated-report-bulk", requireTenantExamYear, requirePermission("marks.view"), teacherStudentGuard, getBulkConsolidatedReport);

// Report card extras: Life Skills + Health (DB-backed, per student per session)
router.get("/report-card-extras/:studentId", requireTenantExamYear, requirePermission("marks.view"), teacherStudentGuard, getReportCardExtras);
router.post("/report-card-extras/:studentId/life-skills", requireTenantExamYear, requirePermission("marks.entry"), teacherStudentGuard, saveLifeSkills);
router.post("/report-card-extras/:studentId/health", requireTenantExamYear, requirePermission("marks.entry"), teacherStudentGuard, saveHealth);

// Skill master (admin-managed list of report card life skills)
router.get("/report-card-skills", requireTenantExamYear, requirePermission("marks.view"), listSkillMasters);
router.post("/report-card-skills", requireTenantExamYear, allowRoles("ADMIN", "SUPER_ADMIN"), createSkillMaster);
router.put("/report-card-skills/:id", requireTenantExamYear, enforceSkillMasterYearScope, allowRoles("ADMIN", "SUPER_ADMIN"), updateSkillMaster);

// Report card template per exam (layout + ordered skills)
router.get("/:examId/report-card-template", requireTenantExamYear, enforceExamYearScope, requirePermission("marks.view"), teacherExamGuard, getTemplateByExam);
router.put("/:examId/report-card-template", requireTenantExamYear, enforceExamYearScope, allowRoles("ADMIN", "SUPER_ADMIN"), upsertTemplate);
router.put("/report-card-template/:templateId/skills", requireTenantExamYear, enforceExamYearScope, allowRoles("ADMIN", "SUPER_ADMIN"), setTemplateSkills);

// Bulk life-skill entry for a whole exam (class-wide, Marks Entry style)
router.get("/report-card-bulk/:examId", requireTenantExamYear, enforceExamYearScope, requirePermission("marks.view"), teacherExamGuard, getBulkLifeSkills);
router.post("/report-card-bulk/:examId", requireTenantExamYear, enforceExamYearScope, requirePermission("marks.entry"), teacherExamGuard, saveBulkLifeSkills);

// School-wide report card toolbox settings — everyone reads, only Admin saves.
router.get("/report-card-appearance", getReportCardAppearance);
router.put("/report-card-appearance", allowRoles("ADMIN", "SUPER_ADMIN", "TENANT_ADMIN"), saveReportCardAppearance);

// Every route registered below is exam/year data, unlike tenant-level skill and appearance settings.
router.use(requireTenantExamYear, enforceExamYearScope);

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
  requireTenantExamYear,
  enforceExamYearScope,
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
