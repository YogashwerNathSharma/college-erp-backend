

// ═══════════════════════════════════════════════════════
// exam.controller.ts — Full Exam Controller
// ═══════════════════════════════════════════════════════

import { Response } from "express";
import { cached } from "../../utils/cache";
import {
  createExamService,
  generateCustomSeatingService,
  aiArrangeSeatingService,
  updateExamService,
  getExamsService,
  getExamByIdService,
  deleteExamService,
  moveExamService,
  addExamSubjectsService,
  getExamSubjectsService,
  enterMarksService,
  getMarksService,
  generateResultService,
  getResultsService,
  getReportCardService,
  getBulkReportCardsService,
  getAggregatedReportService,
  getConsolidatedReportService,
  getBulkConsolidatedReportsService,
  isResultsOutdatedService,
  getResultSectionsService,
} from "./exam.service";

/////////////////////////
// GENERATE CUSTOM SEATING
/////////////////////////
export const generateCustomSeating = async (req: any, res: Response) => {
  try {
    const tenantId = req.user?.tenantId;
    const result = await generateCustomSeatingService(req.body, tenantId);
    return res.json({ success: true, data: result });
  } catch (error: any) {
    console.error("GENERATE CUSTOM SEATING ERROR:", error);
    return res.status(500).json({ success: false, message: error.message || "Error generating custom seating" });
  }
};

/////////////////////////
// AI ARRANGE SEATING
/////////////////////////
export const aiArrangeSeating = async (req: any, res: Response) => {
  try {
    const tenantId = req.user?.tenantId;
    const result = await aiArrangeSeatingService(req.body, tenantId);
    return res.json({ success: true, data: result });
  } catch (error: any) {
    console.error("AI ARRANGE SEATING ERROR:", error);
    return res.status(500).json({ success: false, message: error.message || "Error with AI seating arrangement" });
  }
};

/////////////////////////
// CREATE EXAM
/////////////////////////
export const createExam = async (req: any, res: Response) => {
  try {
    const tenantId = req.user?.tenantId;
    // ✅ Ensure academicYearId from middleware is used if not in body
    if (!req.body.academicYearId && req.academicYearId) {
      req.body.academicYearId = req.academicYearId;
    }
    const result = await createExamService(req.body, tenantId);
    return res.status(201).json({ success: true, data: result });
  } catch (error: any) {
    console.error("CREATE EXAM ERROR:", error);
    const bad = /not found|does not belong|required|already assigned/i.test(String(error?.message));
    return res.status(bad ? 400 : 500).json({ success: false, message: error.message || "Error creating exam" });
  }
};

/////////////////////////
// UPDATE EXAM
/////////////////////////
export const updateExam = async (req: any, res: Response) => {
  try {
    const tenantId = req.user?.tenantId;
    const examId = req.params.id;
    const result = await updateExamService(examId, req.body, tenantId);
    return res.json({ success: true, data: result });
  } catch (error: any) {
    console.error("UPDATE EXAM ERROR:", error);
    return res.status(500).json({ success: false, message: error.message || "Error updating exam" });
  }
};

/////////////////////////
// GET ALL EXAMS
/////////////////////////
export const getExams = async (req: any, res: Response) => {
  try {
    const tenantId = req.user?.tenantId;
    const classId = req.query.classId;
    // ✅ Primary: middleware-injected academicYearId, fallback: query param
    const academicYearId = req.academicYearId || req.query.academicYearId;
    const result = await getExamsService(tenantId, classId as string, academicYearId as string);
    return res.json({ success: true, data: result });
  } catch (error: any) {
    console.error("GET EXAMS ERROR:", error);
    return res.status(500).json({ success: false, message: error.message || "Error fetching exams" });
  }
};

/////////////////////////
// GET SINGLE EXAM
/////////////////////////
export const getExamById = async (req: any, res: Response) => {
  try {
    const tenantId = req.user?.tenantId;
    const examId = req.params.id;
    const result = await getExamByIdService(examId, tenantId);
    return res.json({ success: true, data: result });
  } catch (error: any) {
    console.error("GET EXAM ERROR:", error);
    return res.status(500).json({ success: false, message: error.message || "Error fetching exam" });
  }
};

/////////////////////////
// DELETE EXAM
/////////////////////////
export const deleteExam = async (req: any, res: Response) => {
  try {
    const tenantId = req.user?.tenantId;
    const examId = req.params.id;
    await deleteExamService(examId, tenantId);
    return res.json({ success: true, message: "Exam deleted successfully" });
  } catch (error: any) {
    console.error("DELETE EXAM ERROR:", error);
    return res.status(500).json({ success: false, message: error.message || "Error deleting exam" });
  }
};

/////////////////////////
// MOVE EXAM/TERM UP OR DOWN (sets the column order used on every report
// card / consolidated report for that class + academic year)
/////////////////////////
export const moveExam = async (req: any, res: Response) => {
  try {
    const tenantId = req.user?.tenantId;
    const examId = req.params.id;
    const { direction } = req.body;
    if (direction !== "up" && direction !== "down") {
      return res.status(400).json({ success: false, message: "direction must be 'up' or 'down'" });
    }
    const result = await moveExamService(examId, direction, tenantId);
    return res.json({ success: true, message: result.message });
  } catch (error: any) {
    console.error("MOVE EXAM ERROR:", error);
    return res.status(500).json({ success: false, message: error.message || "Error reordering exam" });
  }
};

/////////////////////////
// ADD SUBJECTS TO EXAM
/////////////////////////
export const addExamSubjects = async (req: any, res: Response) => {
  try {
    const tenantId = req.user?.tenantId;
    const result = await addExamSubjectsService(req.body, tenantId);
    return res.json({ success: true, data: result });
  } catch (error: any) {
    console.error("ADD EXAM SUBJECTS ERROR:", error);
    return res.status(500).json({ success: false, message: error.message || "Error adding subjects" });
  }
};

/////////////////////////
// GET EXAM SUBJECTS
/////////////////////////
export const getExamSubjects = async (req: any, res: Response) => {
  try {
    const tenantId = req.user?.tenantId;
    const examId = req.params.id;
    const result = await getExamSubjectsService(examId, tenantId);
    return res.json({ success: true, data: result });
  } catch (error: any) {
    console.error("GET EXAM SUBJECTS ERROR:", error);
    return res.status(500).json({ success: false, message: error.message || "Error fetching subjects" });
  }
};

/////////////////////////
// ENTER MARKS (Bulk)
/////////////////////////
export const enterMarks = async (req: any, res: Response) => {
  try {
    const tenantId = req.user?.tenantId;
    const result = await enterMarksService(req.body, tenantId);
    return res.json({ success: true, data: result });
  } catch (error: any) {
    console.error("ENTER MARKS ERROR:", error);
    return res.status(error?.statusCode || 500).json({
      success: false,
      message: error.message || "Error saving marks",
      ...(error?.errors ? { errors: error.errors } : {}),
    });
  }
};

/////////////////////////
// GET MARKS
/////////////////////////
export const getMarks = async (req: any, res: Response) => {
  try {
    const tenantId = req.user?.tenantId;
    const examId = req.params.id;
    const result: any = await getMarksService(examId, tenantId);
    // Section-only class teacher: only their own section's students.
    const allowed: Set<string> | undefined = req.teacherAllowedStudentIds;
    if (allowed && Array.isArray(result?.students)) {
      result.students = result.students.filter((s: any) => allowed.has(s.studentId));
    }
    return res.json({ success: true, data: result });
  } catch (error: any) {
    console.error("GET MARKS ERROR:", error);
    return res.status(500).json({ success: false, message: error.message || "Error fetching marks" });
  }
};

/////////////////////////
// GENERATE RESULTS
/////////////////////////
export const generateResults = async (req: any, res: Response) => {
  try {
    const tenantId = req.user?.tenantId;
    const examId = req.params.id;
    const result = await generateResultService(examId, tenantId);
    return res.json({ success: true, data: result });
  } catch (error: any) {
    console.error("GENERATE RESULTS ERROR:", error);
    return res.status(500).json({ success: false, message: error.message || "Error generating results" });
  }
};

/////////////////////////
// GET RESULTS
/////////////////////////
export const getResults = async (req: any, res: Response) => {
  try {
    const tenantId = req.user?.tenantId;
    const examId = req.params.id;
    const [result, resultsOutdated, sectionInfo] = await Promise.all([
      getResultsService(examId, tenantId),
      isResultsOutdatedService(examId, tenantId),
      getResultSectionsService(examId, tenantId),
    ]);
    const allowed: Set<string> | undefined = req.teacherAllowedStudentIds;
    const visible = allowed && Array.isArray(result) ? result.filter((r: any) => allowed.has(r.studentId)) : result;
    // data stays the same array; resultsOutdated is an extra top-level flag
    return res.json({ success: true, data: visible, resultsOutdated, sections: sectionInfo.sections, enrolledCountBySection: sectionInfo.enrolledCountBySection });
  } catch (error: any) {
    console.error("GET RESULTS ERROR:", error);
    return res.status(500).json({ success: false, message: error.message || "Error fetching results" });
  }
};

/////////////////////////
// GET REPORT CARD (Single Student — Single Exam)
/////////////////////////
export const getReportCard = async (req: any, res: Response) => {
  try {
    const tenantId = req.user?.tenantId;
    const { examId, studentId } = req.params;

    // Validate ObjectID format
    if (!examId || !studentId || examId.length !== 24 || studentId.length !== 24) {
      return res.status(400).json({ success: false, message: "Invalid exam or student ID" });
    }

    const result = await getReportCardService(examId, studentId, tenantId);
    return res.json({ success: true, data: result });
  } catch (error: any) {
    console.error("GET REPORT CARD ERROR:", error);
    return res.status(500).json({ success: false, message: error.message || "Error fetching report card" });
  }
};

/////////////////////////
// GET AGGREGATED REPORT CARD (Half Yearly = FA* + first SA, or Full/Annual
// = every term) — this is what the "Half Yearly" action and the
// Half-Yearly/Annual template options actually render on screen.
/////////////////////////
export const getAggregatedReport = async (req: any, res: Response) => {
  try {
    const tenantId = req.user?.tenantId;
    const { examId, studentId } = req.params;
    const scope = req.query.scope === "full" ? "full" : "half-yearly";

    if (!examId || !studentId || examId.length !== 24 || studentId.length !== 24) {
      return res.status(400).json({ success: false, message: "Invalid exam or student ID" });
    }

    const result = await getAggregatedReportService(examId, studentId, tenantId, scope);
    return res.json({ success: true, data: result });
  } catch (error: any) {
    console.error("GET AGGREGATED REPORT ERROR:", error);
    return res.status(500).json({ success: false, message: error.message || "Error fetching aggregated report card" });
  }
};

/////////////////////////
// GET BULK REPORT CARDS (Many Students — One Exam, batched DB access)
// Used by the Bulk Print screen so N students' report cards load with a
// handful of DB round trips total instead of ~10 per student.
/////////////////////////
export const getBulkReportCards = async (req: any, res: Response) => {
  try {
    const tenantId = req.user?.tenantId;
    const { examId } = req.params;
    const studentIdsRaw = req.query.studentIds;
    const studentIds = typeof studentIdsRaw === "string"
      ? studentIdsRaw.split(",").map((s) => s.trim()).filter(Boolean)
      : Array.isArray(studentIdsRaw) ? studentIdsRaw : [];

    if (!examId || studentIds.length === 0) {
      return res.status(400).json({ success: false, message: "examId and studentIds are required" });
    }

    const result = await getBulkReportCardsService(examId, studentIds, tenantId);
    return res.json({ success: true, data: result });
  } catch (error: any) {
    console.error("GET BULK REPORT CARDS ERROR:", error);
    return res.status(500).json({ success: false, message: error.message || "Error fetching bulk report cards" });
  }
};

/////////////////////////
// GET CONSOLIDATED REPORT CARD (All Terms)
/////////////////////////
// 30s cache + inflight dedupe for single-student consolidated report cards.
// Prevents double-load (4702ms + 4173ms) and makes re-opening instant. ?fresh=1 bypasses cache.
const consolidatedCache = new Map<string, { at: number; data: any }>();
const consolidatedInflight = new Map<string, Promise<any>>();
const CONSOLIDATED_TTL_MS = 30_000;

export const getConsolidatedReport = async (req: any, res: Response) => {
  try {
    const tenantId = req.user?.tenantId;
    const { studentId } = req.params;
    // ✅ Primary: middleware-injected academicYearId, fallback: query param
    const academicYearId = req.academicYearId || req.query.academicYearId;
    const classId = req.query.classId;
    const scope = req.query.scope === "half-yearly" ? "half-yearly" : "full";

    if (!studentId || !academicYearId || !classId) {
      return res.status(400).json({
        success: false,
        message: "studentId, academicYearId, and classId are required",
      });
    }

    const cacheKey = `${tenantId}|${academicYearId}|${classId}|${studentId}|${scope}`;
    const fresh = req.query.fresh === "1";
    const hit = consolidatedCache.get(cacheKey);
    if (!fresh && hit && Date.now() - hit.at < CONSOLIDATED_TTL_MS) {
      return res.json({ success: true, data: hit.data });
    }

    let pending = !fresh ? consolidatedInflight.get(cacheKey) : undefined;
    if (!pending) {
      pending = getConsolidatedReportService(
        studentId,
        academicYearId as string,
        classId as string,
        tenantId,
        scope
      )
        .then((data) => {
          consolidatedCache.set(cacheKey, { at: Date.now(), data });
          if (consolidatedCache.size > 300) consolidatedCache.delete(consolidatedCache.keys().next().value as string);
          return data;
        })
        .finally(() => {
          if (!fresh) consolidatedInflight.delete(cacheKey);
        });
      if (!fresh) consolidatedInflight.set(cacheKey, pending);
    }

    const result = await pending;
    return res.json({ success: true, data: result });
  } catch (error: any) {
    console.error("CONSOLIDATED REPORT ERROR:", error);
    return res.status(500).json({ success: false, message: error.message || "Error fetching consolidated report" });
  }
};



/////////////////////////
// GET BULK CONSOLIDATED REPORT CARDS (Many Students — same report as the
// single-student Consolidated/Half-Yearly/Annual report, used by Bulk Print)
/////////////////////////
export const getBulkConsolidatedReport = async (req: any, res: Response) => {
  try {
    const tenantId = req.user?.tenantId;
    // Accepts GET (query) or POST (JSON body). POST is used for big classes
    // so a long student list never hits the URL length limit.
    const src = req.method === "POST" ? { ...req.query, ...(req.body || {}) } : req.query;
    const academicYearId = req.academicYearId || src.academicYearId;
    const classId = src.classId;
    const studentIdsRaw = src.students;
    const studentIds = typeof studentIdsRaw === "string"
      ? studentIdsRaw.split(",").map((s) => s.trim()).filter(Boolean)
      : Array.isArray(studentIdsRaw) ? studentIdsRaw : [];

    if (!academicYearId || !classId || studentIds.length === 0) {
      return res.status(400).json({
        success: false,
        message: "academicYearId, classId, and students are required",
      });
    }

    const result = await getBulkConsolidatedReportsService(
      studentIds,
      academicYearId as string,
      classId as string,
      tenantId,
      src.scope === "half-yearly" ? "half-yearly" : "full"
    );

    return res.json({ success: true, data: result });
  } catch (error: any) {
    console.error("BULK CONSOLIDATED REPORT ERROR:", error);
    return res.status(500).json({ success: false, message: error.message || "Error fetching bulk consolidated reports" });
  }
};


// ═══════════════════════════════════════════════════════════════
// ========= NEW CONTROLLERS (original code above) =========
// ═══════════════════════════════════════════════════════════════

import {
  createExamScheduleService,
  getExamScheduleService,
  updateExamScheduleService,
  deleteExamScheduleService,
  generateSeatingService,
  getSeatingByScheduleService,
  generateAdmitCardsService,
  getAdmitCardService,
  getAdmitCardsService,
  uploadQuestionPaperService,
  getQuestionPapersService,
  deleteQuestionPaperService,
  assignInvigilatorService,
  getInvigilatorsService,
  removeInvigilatorService,
  getExamDashboardService,
  getExamReportsService,
  bulkCreateExamService,
} from "./exam.service";

/////////////////////////
// CREATE EXAM SCHEDULE
/////////////////////////
export const createExamSchedule = async (req: any, res: Response) => {
  try {
    const tenantId = req.user?.tenantId;
    const result = await createExamScheduleService(req.body, tenantId);
    return res.status(201).json({ success: true, data: result, message: "Schedule created successfully" });
  } catch (error: any) {
    console.error("CREATE SCHEDULE ERROR:", error);
    const bad = /not found|does not belong|required|already assigned/i.test(String(error?.message));
    return res.status(bad ? 400 : 500).json({ success: false, message: error.message || "Error creating schedule" });
  }
};

/////////////////////////
// GET EXAM SCHEDULE
/////////////////////////
export const getExamSchedule = async (req: any, res: Response) => {
  try {
    const tenantId = req.user?.tenantId;
    const examId = req.params.id || req.params.examId;
    const result = await getExamScheduleService(examId, tenantId);
    return res.json({ success: true, data: result });
  } catch (error: any) {
    console.error("GET SCHEDULE ERROR:", error);
    return res.status(500).json({ success: false, message: error.message || "Error fetching schedule" });
  }
};

/////////////////////////
// UPDATE EXAM SCHEDULE
/////////////////////////
export const updateExamSchedule = async (req: any, res: Response) => {
  try {
    const tenantId = req.user?.tenantId;
    const scheduleId = req.params.scheduleId;
    const result = await updateExamScheduleService(scheduleId, req.body, tenantId);
    return res.json({ success: true, data: result, message: "Schedule updated" });
  } catch (error: any) {
    console.error("UPDATE SCHEDULE ERROR:", error);
    return res.status(500).json({ success: false, message: error.message || "Error updating schedule" });
  }
};

/////////////////////////
// DELETE EXAM SCHEDULE
/////////////////////////
export const deleteExamSchedule = async (req: any, res: Response) => {
  try {
    const tenantId = req.user?.tenantId;
    const scheduleId = req.params.scheduleId;
    const result = await deleteExamScheduleService(scheduleId, tenantId);
    return res.json({ success: true, data: result });
  } catch (error: any) {
    console.error("DELETE SCHEDULE ERROR:", error);
    return res.status(500).json({ success: false, message: error.message || "Error deleting schedule" });
  }
};

/////////////////////////
// GENERATE SEATING
/////////////////////////
export const generateSeating = async (req: any, res: Response) => {
  try {
    const tenantId = req.user?.tenantId;
    const result = await generateSeatingService(req.body, tenantId);
    return res.json({ success: true, data: result, message: "Seating generated successfully" });
  } catch (error: any) {
    console.error("GENERATE SEATING ERROR:", error);
    return res.status(500).json({ success: false, message: error.message || "Error generating seating" });
  }
};

/////////////////////////
// GET SEATING BY SCHEDULE
/////////////////////////
export const getSeatingBySchedule = async (req: any, res: Response) => {
  try {
    const tenantId = req.user?.tenantId;
    const scheduleId = req.params.scheduleId;
    const result = await getSeatingByScheduleService(scheduleId, tenantId);
    return res.json({ success: true, data: result });
  } catch (error: any) {
    console.error("GET SEATING ERROR:", error);
    return res.status(500).json({ success: false, message: error.message || "Error fetching seating" });
  }
};

/////////////////////////
// GENERATE ADMIT CARDS
/////////////////////////
export const generateAdmitCards = async (req: any, res: Response) => {
  try {
    const tenantId = req.user?.tenantId;
    const result = await generateAdmitCardsService(req.body, tenantId);
    return res.json({ success: true, data: result, message: "Admit cards generated" });
  } catch (error: any) {
    console.error("GENERATE ADMIT CARDS ERROR:", error);
    return res.status(500).json({ success: false, message: error.message || "Error generating admit cards" });
  }
};

/////////////////////////
// GET ADMIT CARD (Single)
/////////////////////////
export const getAdmitCard = async (req: any, res: Response) => {
  try {
    const tenantId = req.user?.tenantId;
    const { examId, studentId } = req.params;
    const result = await getAdmitCardService(examId, studentId, tenantId);
    return res.json({ success: true, data: result });
  } catch (error: any) {
    console.error("GET ADMIT CARD ERROR:", error);
    return res.status(500).json({ success: false, message: error.message || "Error fetching admit card" });
  }
};

/////////////////////////
// GET ALL ADMIT CARDS
/////////////////////////
export const getAdmitCards = async (req: any, res: Response) => {
  try {
    const tenantId = req.user?.tenantId;
    const examId = req.params.examId || req.params.id;
    const result = await getAdmitCardsService(examId, tenantId);
    return res.json({ success: true, data: result });
  } catch (error: any) {
    console.error("GET ADMIT CARDS ERROR:", error);
    return res.status(500).json({ success: false, message: error.message || "Error fetching admit cards" });
  }
};

/////////////////////////
// UPLOAD QUESTION PAPER
/////////////////////////
export const uploadQuestionPaper = async (req: any, res: Response) => {
  try {
    const tenantId = req.user?.tenantId;
    const userId = req.user?.userId;
    const result = await uploadQuestionPaperService(req.body, tenantId, userId);
    return res.status(201).json({ success: true, data: result, message: "Question paper uploaded" });
  } catch (error: any) {
    console.error("UPLOAD QP ERROR:", error);
    const bad = /not found|does not belong|required|already assigned/i.test(String(error?.message));
    return res.status(bad ? 400 : 500).json({ success: false, message: error.message || "Error uploading question paper" });
  }
};

/////////////////////////
// GET QUESTION PAPERS
/////////////////////////
export const getQuestionPapers = async (req: any, res: Response) => {
  try {
    const tenantId = req.user?.tenantId;
    const examId = req.params.examId || req.params.id;
    const result = await getQuestionPapersService(examId, tenantId);
    return res.json({ success: true, data: result });
  } catch (error: any) {
    console.error("GET QP ERROR:", error);
    return res.status(500).json({ success: false, message: error.message || "Error fetching question papers" });
  }
};

/////////////////////////
// DELETE QUESTION PAPER
/////////////////////////
export const deleteQuestionPaper = async (req: any, res: Response) => {
  try {
    const tenantId = req.user?.tenantId;
    const paperId = req.params.paperId;
    const result = await deleteQuestionPaperService(paperId, tenantId);
    return res.json({ success: true, data: result });
  } catch (error: any) {
    console.error("DELETE QP ERROR:", error);
    return res.status(500).json({ success: false, message: error.message || "Error deleting question paper" });
  }
};

/////////////////////////
// ASSIGN INVIGILATOR
/////////////////////////
export const assignInvigilator = async (req: any, res: Response) => {
  try {
    const tenantId = req.user?.tenantId;
    const result = await assignInvigilatorService(req.body, tenantId);
    return res.status(201).json({ success: true, data: result, message: "Invigilator assigned" });
  } catch (error: any) {
    console.error("ASSIGN INVIGILATOR ERROR:", error);
    const bad = /not found|does not belong|required|already assigned/i.test(String(error?.message));
    return res.status(bad ? 400 : 500).json({ success: false, message: error.message || "Error assigning invigilator" });
  }
};

/////////////////////////
// GET INVIGILATORS
/////////////////////////
export const getInvigilators = async (req: any, res: Response) => {
  try {
    const tenantId = req.user?.tenantId;
    const scheduleId = req.params.scheduleId;
    const result = await getInvigilatorsService(scheduleId, tenantId);
    return res.json({ success: true, data: result });
  } catch (error: any) {
    console.error("GET INVIGILATORS ERROR:", error);
    return res.status(500).json({ success: false, message: error.message || "Error fetching invigilators" });
  }
};

/////////////////////////
// REMOVE INVIGILATOR
/////////////////////////
export const removeInvigilator = async (req: any, res: Response) => {
  try {
    const tenantId = req.user?.tenantId;
    const assignmentId = req.params.assignmentId;
    const result = await removeInvigilatorService(assignmentId, tenantId);
    return res.json({ success: true, data: result });
  } catch (error: any) {
    console.error("REMOVE INVIGILATOR ERROR:", error);
    return res.status(500).json({ success: false, message: error.message || "Error removing invigilator" });
  }
};

/////////////////////////
// EXAM DASHBOARD
// 🚀 CACHED (20s TTL) — instant on repeat clicks/navigation
/////////////////////////
// Stale-while-revalidate cache for Exam Dashboard (instant repeat loads, background refresh)
const examDashCache = new Map<string, { at: number; data: any }>();
const examDashInflight = new Map<string, Promise<any>>();
const EXAM_DASH_FRESH_MS = 60_000;
const EXAM_DASH_STALE_MS = 10 * 60_000;

export const getExamDashboard = async (req: any, res: Response) => {
  try {
    const tenantId = req.user?.tenantId;
    // ✅ Primary: middleware-injected academicYearId, fallback: query param
    const academicYearId = req.academicYearId || req.query.academicYearId;
    const classId = req.query.classId;
    const cacheKey = `exam-dash:${tenantId}:${academicYearId || "all"}:${classId || "all"}`;
    const run = () => {
      let p = examDashInflight.get(cacheKey);
      if (!p) {
        p = getExamDashboardService(tenantId, academicYearId as string, classId as string)
          .then((data) => {
            examDashCache.set(cacheKey, { at: Date.now(), data });
            if (examDashCache.size > 300) examDashCache.delete(examDashCache.keys().next().value as string);
            return data;
          })
          .finally(() => examDashInflight.delete(cacheKey));
        examDashInflight.set(cacheKey, p);
      }
      return p;
    };
    const hit = examDashCache.get(cacheKey);
    if (!req.query.fresh && hit) {
      const age = Date.now() - hit.at;
      if (age < EXAM_DASH_FRESH_MS) return res.json({ success: true, data: hit.data });
      if (age < EXAM_DASH_STALE_MS) {
        run().catch(() => {});
        return res.json({ success: true, data: hit.data });
      }
    }
    const result = await run();
    return res.json({ success: true, data: result });
  } catch (error: any) {
    console.error("EXAM DASHBOARD ERROR:", error);
    return res.status(500).json({ success: false, message: error.message || "Error fetching exam dashboard" });
  }
};

/////////////////////////
// EXAM REPORTS
/////////////////////////
export const getExamReports = async (req: any, res: Response) => {
  try {
    const tenantId = req.user?.tenantId;
    const examId = req.query.examId as string;
    const reportType = req.query.reportType as string || "result_summary";
    const subjectId = req.query.subjectId as string | undefined;

    if (!examId) {
      return res.status(400).json({ success: false, message: "examId is required" });
    }

    const result = await getExamReportsService(tenantId, examId, reportType, { subjectId });
    return res.json({ success: true, data: result });
  } catch (error: any) {
    console.error("EXAM REPORTS ERROR:", error);
    return res.status(500).json({ success: false, message: error.message || "Error fetching exam reports" });
  }
};

/////////////////////////
// BULK CREATE EXAM
/////////////////////////
export const bulkCreateExam = async (req: any, res: Response) => {
  try {
    const tenantId = req.user?.tenantId;
    // ✅ Use middleware academicYearId if not in body
    if (!req.body.academicYearId && (req as any).academicYearId) {
      req.body.academicYearId = (req as any).academicYearId;
    }
    const result = await bulkCreateExamService(req.body, tenantId);
    return res.json({ success: true, data: result });
  } catch (error: any) {
    console.error("BULK CREATE EXAM ERROR:", error);
    return res.status(500).json({ success: false, message: error.message || "Error bulk creating exams" });
  }
};
