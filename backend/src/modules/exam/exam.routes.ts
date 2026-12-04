// ═══════════════════════════════════════════════════════
// exam.routes.ts — Full Exam Routes (FIXED + NEW ENDPOINTS)
// ═══════════════════════════════════════════════════════

import express from "express";
import prisma from "../../utils/prisma";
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
  generateInterleavedSeatingService,
  generateWholeExamSeatingService,
  getSeatingWithDetailsService,
  getAttendanceRegisterService,
} from "./seating.service";
import { getBulkAdmitCardsService } from "./bulk-admit-cards.service";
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
import { authMiddleware } from "../../middleware/auth.middleware";
import { resolveTenant } from "../../middleware/tenant.middleware";
import { resolveAcademicYear } from "../../middleware/academicYear.middleware";
import { allowRoles } from "../../middleware/role.middleware";
import { requirePermission } from "../../middleware/permission.middleware";

const router = express.Router();

// Apply auth + tenant + academic year middleware
router.use(authMiddleware, resolveTenant, resolveAcademicYear);

// ═══════════════════════════════════════════════════════
// STATIC ROUTES FIRST (before :id routes)
// ═══════════════════════════════════════════════════════

router.get("/", authMiddleware, requirePermission("marks.view"), getExams);
router.post("/", authMiddleware, allowRoles("ADMIN", "SUPER_ADMIN"), createExam);

router.get("/dashboard", authMiddleware, requirePermission("marks.view"), getExamDashboard);

// Bulk Create Exam (All Classes + Schedule at once)
router.post("/bulk-create", authMiddleware, allowRoles("ADMIN", "SUPER_ADMIN"), bulkCreateExam);
router.get("/reports", authMiddleware, requirePermission("marks.view"), getExamReports);

router.post("/subjects", authMiddleware, allowRoles("ADMIN", "SUPER_ADMIN"), addExamSubjects);
router.post("/marks", authMiddleware, requirePermission("marks.entry"), enterMarks);

router.get("/consolidated-report/:studentId", authMiddleware, requirePermission("marks.view"), getConsolidatedReport);
router.get("/consolidated-report-bulk", authMiddleware, requirePermission("marks.view"), getBulkConsolidatedReport);

// Report card extras: Life Skills + Health (DB-backed, per student per session)
router.get("/report-card-extras/:studentId", authMiddleware, requirePermission("marks.view"), getReportCardExtras);
router.post("/report-card-extras/:studentId/life-skills", authMiddleware, requirePermission("marks.entry"), saveLifeSkills);
router.post("/report-card-extras/:studentId/health", authMiddleware, requirePermission("marks.entry"), saveHealth);

// Skill master (admin-managed list of report card life skills)
router.get("/report-card-skills", authMiddleware, requirePermission("marks.view"), listSkillMasters);
router.post("/report-card-skills", authMiddleware, allowRoles("ADMIN", "SUPER_ADMIN"), createSkillMaster);
router.put("/report-card-skills/:id", authMiddleware, allowRoles("ADMIN", "SUPER_ADMIN"), updateSkillMaster);

// Report card template per exam (layout + ordered skills)
router.get("/:examId/report-card-template", authMiddleware, requirePermission("marks.view"), getTemplateByExam);
router.put("/:examId/report-card-template", authMiddleware, allowRoles("ADMIN", "SUPER_ADMIN"), upsertTemplate);
router.put("/report-card-template/:templateId/skills", authMiddleware, allowRoles("ADMIN", "SUPER_ADMIN"), setTemplateSkills);

// Bulk life-skill entry for a whole exam (class-wide, Marks Entry style)
router.get("/report-card-bulk/:examId", authMiddleware, requirePermission("marks.view"), getBulkLifeSkills);
router.post("/report-card-bulk/:examId", authMiddleware, requirePermission("marks.entry"), saveBulkLifeSkills);

// Save marks for ONE student only (other students are not touched)
router.post("/:id/marks/student", authMiddleware, requirePermission("marks.entry"), saveStudentMarks);

// Exam Schedule
router.post("/schedule", authMiddleware, allowRoles("ADMIN", "SUPER_ADMIN"), createExamSchedule);
router.put("/schedule/:scheduleId", authMiddleware, allowRoles("ADMIN", "SUPER_ADMIN"), updateExamSchedule);
router.delete("/schedule/:scheduleId", authMiddleware, allowRoles("ADMIN", "SUPER_ADMIN"), deleteExamSchedule);

// ─────────────────────────────────────────────────────────────
// SEATING ROUTES
// ─────────────────────────────────────────────────────────────
router.post("/seating/generate", authMiddleware, allowRoles("ADMIN", "SUPER_ADMIN"), generateSeating);
router.post("/seating/generate-custom", authMiddleware, allowRoles("ADMIN", "SUPER_ADMIN"), generateCustomSeating);
router.post("/seating/ai-arrange", authMiddleware, allowRoles("ADMIN", "SUPER_ADMIN"), aiArrangeSeating);

// Single schedule interleaved seating
router.post(
  "/seating/generate-interleaved",
  authMiddleware,
  allowRoles("ADMIN", "SUPER_ADMIN"),
  async (req: any, res: any) => {
    try {
      const tenantId = req.user?.tenantId;
      const result = await generateInterleavedSeatingService({ ...req.body, tenantId });
      res.json({ success: true, data: result });
    } catch (error: any) {
      console.error("INTERLEAVED SEATING ERROR:", error);
      res.status(500).json({ success: false, message: error.message || "Error generating seating" });
    }
  }
);

// Whole-exam seating — generates same plan for ALL subject schedules at once
router.post(
  "/seating/generate-whole-exam",
  authMiddleware,
  allowRoles("ADMIN", "SUPER_ADMIN"),
  async (req: any, res: any) => {
    try {
      const tenantId = req.user?.tenantId;
      const result = await generateWholeExamSeatingService({ ...req.body, tenantId });
      res.json({ success: true, data: result });
    } catch (error: any) {
      console.error("WHOLE EXAM SEATING ERROR:", error);
      res.status(500).json({ success: false, message: error.message || "Error generating whole-exam seating" });
    }
  }
);

// Get seating with full student details (enriched — includes fatherName, sectionName)
router.get(
  "/seating-detail/:scheduleId",
  authMiddleware,
  async (req: any, res: any) => {
    try {
      const tenantId = req.user?.tenantId;
      const { scheduleId } = req.params;
      const seats = await getSeatingWithDetailsService(scheduleId, tenantId);
      res.json({ success: true, data: seats });
    } catch (error: any) {
      res.status(500).json({ success: false, message: error.message });
    }
  }
);

router.get("/seating/:scheduleId", authMiddleware, getSeatingBySchedule);

// Attendance register — room-wise list with all subject dates as columns
router.get(
  "/attendance-register/:examId",
  authMiddleware,
  async (req: any, res: any) => {
    try {
      const tenantId = req.user?.tenantId;
      const { examId } = req.params;
      const data = await getAttendanceRegisterService(examId, tenantId);
      res.json({ success: true, data });
    } catch (error: any) {
      console.error("ATTENDANCE REGISTER ERROR:", error);
      res.status(500).json({ success: false, message: error.message || "Error fetching attendance register" });
    }
  }
);

// ─────────────────────────────────────────────────────────────
// ADMIT CARD ROUTES
// ─────────────────────────────────────────────────────────────
router.post("/admit-cards/generate", authMiddleware, allowRoles("ADMIN", "SUPER_ADMIN"), generateAdmitCards);

router.get(
  "/admit-cards/bulk",
  authMiddleware,
  async (req: any, res: any) => {
    try {
      const tenantId = req.user?.tenantId;
      const { examName, classId } = req.query as { examName: string; classId?: string };
      if (!examName) return res.status(400).json({ success: false, message: "examName is required" });
      const data = await getBulkAdmitCardsService({ examName, classId, tenantId });
      res.json({ success: true, data });
    } catch (error: any) {
      console.error("BULK ADMIT CARDS ERROR:", error);
      res.status(500).json({ success: false, message: error.message || "Error fetching bulk admit cards" });
    }
  }
);

// Question Papers
router.post("/question-papers", authMiddleware, allowRoles("ADMIN", "TEACHER", "SUPER_ADMIN"), uploadQuestionPaper);
router.delete("/question-papers/:paperId", authMiddleware, allowRoles("ADMIN", "SUPER_ADMIN"), deleteQuestionPaper);

// Invigilators
router.post("/invigilators", authMiddleware, allowRoles("ADMIN", "SUPER_ADMIN"), assignInvigilator);
router.get("/invigilators/:scheduleId", authMiddleware, getInvigilators);
router.delete("/invigilators/:assignmentId", authMiddleware, allowRoles("ADMIN", "SUPER_ADMIN"), removeInvigilator);

// ═══════════════════════════════════════════════════════
// DYNAMIC :id ROUTES (AFTER all static routes)
// ═══════════════════════════════════════════════════════

router.get("/:id", authMiddleware, getExamById);
router.put("/:id", authMiddleware, allowRoles("ADMIN", "SUPER_ADMIN"), updateExam);
router.delete("/:id", authMiddleware, allowRoles("ADMIN", "SUPER_ADMIN"), deleteExam);
router.patch("/:id/move", authMiddleware, allowRoles("ADMIN", "SUPER_ADMIN"), moveExam);

router.get("/:id/subjects", authMiddleware, getExamSubjects);
router.get("/:id/marks", authMiddleware, getMarks);
router.post("/:id/generate-results", authMiddleware, allowRoles("ADMIN", "SUPER_ADMIN"), generateResults);
router.get("/:id/results", authMiddleware, getResults);
router.get("/:examId/report-card/:studentId", authMiddleware, getReportCard);
router.get("/:examId/report-cards-bulk", authMiddleware, getBulkReportCards);
router.get("/:examId/aggregated-report/:studentId", authMiddleware, getAggregatedReport);
router.get("/:id/schedule", authMiddleware, getExamSchedule);

router.get("/:id/admit-cards", authMiddleware, getAdmitCards);
router.get("/:examId/admit-card/:studentId", authMiddleware, getAdmitCard);

router.delete("/:id/admit-cards", authMiddleware, allowRoles("ADMIN", "SUPER_ADMIN"), async (req: any, res: any) => {
  try {
    const tenantId = req.user?.tenantId;
    const examId = req.params.id;
    const result = await prisma.admitCard.deleteMany({ where: { examId, tenantId } });
    res.json({ success: true, message: `Deleted ${result.count} admit cards`, count: result.count });
  } catch (error: any) {
    res.status(500).json({ success: false, message: error.message });
  }
});

router.get("/:id/question-papers", authMiddleware, getQuestionPapers);

export default router;
