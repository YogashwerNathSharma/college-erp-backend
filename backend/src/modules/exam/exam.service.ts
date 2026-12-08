// @ts-nocheck


// ═══════════════════════════════════════════════════════
// exam.service.ts — Full Professional Exam Service (FINAL FIXED)
// ═══════════════════════════════════════════════════════

import prisma from "../../utils/prisma";
import { getReportCardPrintExtrasService, resolveReportCardTermNames } from "./report-card-print-data.service";
import {
  CreateExamInput,
  UpdateExamInput,
  AddExamSubjectInput,
  EnterMarksInput,
  CustomSeatingInput,
  BulkCreateExamInput,
} from "./exam.types";
import { resolveGradeScaleService as resolveGradeScale } from "../grade/grade.service";

// ─────────────────────────────────────────────────────
// CONSTANTS
// ─────────────────────────────────────────────────────
const SEATS_PER_BENCH = 3; // Left, Middle, Right

// ─────────────────────────────────────────────────────
// HELPER: Build a student's display name without duplication
// If lastName is empty, or equals the firstName (common when the admission
// form copies the first name into last name), show only the first name — so
// we never render "Akash Akash" or "Anil Anil".
// ─────────────────────────────────────────────────────
function formatStudentName(firstName?: string | null, lastName?: string | null): string {
  const first = (firstName || "").trim();
  const last = (lastName || "").trim();
  if (!last) return first;
  if (last.toLowerCase() === first.toLowerCase()) return first;
  return `${first} ${last}`.trim();
}

// ─────────────────────────────────────────────────────
// RESULT CALCULATION ENGINE
// Automatic mode uses Grade Settings. Manual mode accepts safe arithmetic
// assignments such as: percentage=(totalObtained/totalMaxMarks)*100; cgpa=averageGradePoint
// ─────────────────────────────────────────────────────
function calculateGrade(
  percentage: number,
  gradeSettings: { grade: string; minPercent: number; maxPercent: number }[],
  fallbackSettings?: { grade: string; minPercent: number; maxPercent: number }[]
): string | null {
  // 1. Try the primary scale first (per-exam or whatever is passed in).
  if (gradeSettings && gradeSettings.length > 0) {
    for (const gs of gradeSettings) {
      if (percentage >= gs.minPercent && percentage <= gs.maxPercent) return gs.grade;
    }
  }
  // 2. Primary scale missing or has a gap for this percentage → fall back to
  //    the tenant-wide default scale (configured in Grade Settings, examId=null)
  //    so a grade is still produced without any hardcoded bands.
  if (fallbackSettings && fallbackSettings.length > 0) {
    for (const gs of fallbackSettings) {
      if (percentage >= gs.minPercent && percentage <= gs.maxPercent) return gs.grade;
    }
  }
  // 3. Still nothing → the configured bands have a small gap that doesn't
  //    cover this exact percentage (e.g. band A ends at 89.99 and band A+
  //    starts at 91, leaving 90–90.99 uncovered). Rather than showing a
  //    blank grade, pick whichever configured band (primary + fallback) is
  //    numerically closest to this percentage, so every percentage always
  //    resolves to a sensible grade. No bands are hardcoded here — only the
  //    ones already configured in Grade Settings are considered.
  const allBands = [...(gradeSettings || []), ...(fallbackSettings || [])];
  if (allBands.length > 0) {
    let closest = allBands[0];
    let closestDist = Infinity;
    for (const gs of allBands) {
      const dist =
        percentage < gs.minPercent ? gs.minPercent - percentage
        : percentage > gs.maxPercent ? percentage - gs.maxPercent
        : 0;
      if (dist < closestDist) {
        closestDist = dist;
        closest = gs;
      }
    }
    return closest.grade;
  }
  return null;
}

function calculateGradePoint(
  percentage: number,
  gradeSettings: { grade: string; minPercent: number; maxPercent: number; gradePoint?: number | null }[]
): number | null {
  if (!gradeSettings || gradeSettings.length === 0) return null;
  for (const gs of gradeSettings) {
    if (percentage >= gs.minPercent && percentage <= gs.maxPercent) {
      return gs.gradePoint == null ? null : Number(gs.gradePoint);
    }
  }
  return null;
}

function evaluateFormulaExpression(expression: string, variables: Record<string, number>): number {
  const trimmed = expression.trim();
  if (!trimmed || !/^[0-9A-Za-z_+\-*/().,%\s]+$/.test(trimmed)) {
    throw new Error('Invalid formula. Use numbers, variables and + - * / ( ) only.');
  }
  const names = Object.keys(variables);
  const values = names.map((name) => variables[name]);
  const evaluator = Function(...names, '"use strict"; return (' + trimmed + ');');
  const result = Number(evaluator(...values));
  if (!Number.isFinite(result)) throw new Error('Formula returned a non-finite value.');
  return result;
}

function applyManualFormula(formula: string | null | undefined, context: Record<string, number>) {
  const output: { percentage?: number; cgpa?: number } = {};
  if (!formula || !formula.trim()) return output;

  const variables = {
    ...context,
    round: (value: number) => Math.round(value),
    min: Math.min,
    max: Math.max,
    abs: Math.abs,
  } as any;

  for (const statement of formula.split(';').map((s) => s.trim()).filter(Boolean)) {
    const equals = statement.indexOf('=');
    if (equals < 0) {
      output.percentage = evaluateFormulaExpression(statement, variables);
      variables.percentage = output.percentage;
      continue;
    }
    const key = statement.slice(0, equals).trim();
    const expression = statement.slice(equals + 1).trim();
    if (!['percentage', 'cgpa'].includes(key)) {
      throw new Error('Manual formula can set only percentage and cgpa.');
    }
    const value = evaluateFormulaExpression(expression, variables);
    output[key] = value;
    variables[key] = value;
  }
  return output;
}


// ─────────────────────────────────────────────────────
// 1. CREATE EXAM
// ─────────────────────────────────────────────────────
export const createExamService = async (
  data: CreateExamInput,
  tenantId: string
) => {
  return prisma.exam.create({
    data: {
      name: data.name,
      type: data.type || null,
      classId: data.classId,
      sectionId: data.sectionId || null,
      academicYearId: data.academicYearId,
      startDate: data.startDate ? new Date(data.startDate) : null,
      endDate: data.endDate ? new Date(data.endDate) : null,
      resultType: data.resultType || "BOTH",
      tenantId,
    },
  });
};

// ─────────────────────────────────────────────────────
// 2. UPDATE EXAM
// ─────────────────────────────────────────────────────
export const updateExamService = async (
  examId: string,
  data: UpdateExamInput,
  tenantId: string
) => {
  return prisma.exam.update({
    where: { id: examId },
    data: {
      ...(data.name && { name: data.name }),
      ...(data.type && { type: data.type }),
      ...(data.resultType && { resultType: data.resultType }),
      ...(data.startDate && { startDate: new Date(data.startDate) }),
      ...(data.endDate && { endDate: new Date(data.endDate) }),
    },
  });
};

// ─────────────────────────────────────────────────────
// 3. GET ALL EXAMS (with filters)
// ─────────────────────────────────────────────────────
export const getExamsService = async (
  tenantId: string,
  classId?: string,
  academicYearId?: string
) => {
  const exams = await prisma.exam.findMany({
    where: {
      tenantId,
      isDeleted: false,
      ...(classId && { classId }),
      ...(academicYearId && { academicYearId }),
    },
    orderBy: [{ sortOrder: "asc" }, { createdAt: "desc" }],
  });
  // Secondary tie-break for exams nobody has reordered yet (sortOrder 0):
  // the same FA1/FA2/.../SA1/SA2 natural order used on the report card, so
  // this list visually matches what "Reorder Terms" (↑/↓) will produce.
  const examOrderKeyForList = (name?: string | null): number => {
    const n = (name || "").toUpperCase().replace(/[^A-Z0-9]/g, "");
    const m = n.match(/^(FA|SA)(\d+)/);
    if (m) return (m[1] === "FA" ? 0 : 100) + Number(m[2] || 0);
    return 1000;
  };
  exams.sort((a: any, b: any) => {
    if ((a.sortOrder || 0) !== (b.sortOrder || 0)) return (a.sortOrder || 0) - (b.sortOrder || 0);
    return examOrderKeyForList(a.name) - examOrderKeyForList(b.name);
  });

  // Resolve class names
  const classIds = [...new Set(exams.map((e) => e.classId))];
  const classes = await prisma.class.findMany({
    where: { id: { in: classIds } },
  });

  // Resolve academic-year (session) names so the exam dropdown can show
  // "FA 1 - Class 6 (2026-27)" and users can tell duplicate-named exams apart.
  const yearIds = [...new Set(exams.map((e) => e.academicYearId).filter(Boolean))];
  const years = yearIds.length
    ? await prisma.academicYear.findMany({ where: { id: { in: yearIds } } })
    : [];

  return exams.map((exam) => {
    const cls = classes.find((c) => c.id === exam.classId);
    const yr = years.find((y) => y.id === exam.academicYearId);
    return {
      ...exam,
      className: cls?.name || "N/A",
      session: yr?.name || "",
    };
  });
};

// ─────────────────────────────────────────────────────
// 4. GET SINGLE EXAM (with subjects)
// ─────────────────────────────────────────────────────
export const getExamByIdService = async (
  examId: string,
  tenantId: string
) => {
  const exam = await prisma.exam.findFirst({
    where: { id: examId, tenantId, isDeleted: false },
  });

  if (!exam) throw new Error("Exam not found");

  const examSubjects = await prisma.examSubject.findMany({
    where: { examId, isDeleted: false },
  });

  const subjectIds = examSubjects.map((es) => es.subjectId);
  const subjects = await prisma.subject.findMany({
    where: { id: { in: subjectIds } },
  });

  const subjectsWithDetails = examSubjects.map((es) => {
    const subject = subjects.find((s) => s.id === es.subjectId);
    return {
      ...es,
      subjectName: subject?.name || "Unknown",
    };
  });

  return { ...exam, subjects: subjectsWithDetails };
};

// ─────────────────────────────────────────────────────
// 5. DELETE EXAM (soft delete)
// ─────────────────────────────────────────────────────
export const deleteExamService = async (
  examId: string,
  tenantId: string
) => {
  return prisma.exam.update({
    where: { id: examId },
    data: { isDeleted: true, deletedAt: new Date() },
  });
};

// ─────────────────────────────────────────────────────
// 5.5. MOVE EXAM/TERM UP OR DOWN (sets the column order used on every
//      report card / consolidated report for that class + academic year)
// ─────────────────────────────────────────────────────
export const moveExamService = async (
  examId: string,
  direction: "up" | "down",
  tenantId: string
) => {
  const exam = await prisma.exam.findFirst({ where: { id: examId, tenantId, isDeleted: false } });
  if (!exam) throw new Error("Exam not found");

  // Siblings = all exams that appear together on this class+year's
  // consolidated report. Ordered the same way the report orders them today:
  // explicit sortOrder first, then the automatic FA1/FA2/.../SA1/SA2 order.
  const siblings = await prisma.exam.findMany({
    where: { tenantId, classId: exam.classId, academicYearId: exam.academicYearId, isDeleted: false },
  });

  const examOrderKey = (name?: string | null): number => {
    const n = (name || "").toUpperCase().replace(/[^A-Z0-9]/g, "");
    const m = n.match(/^(FA|SA)(\d+)/);
    if (m) {
      const base = m[1] === "FA" ? 0 : 100;
      return base + Number(m[2] || 0);
    }
    return 1000;
  };
  siblings.sort((a, b) => {
    if (a.sortOrder !== b.sortOrder) return a.sortOrder - b.sortOrder;
    return examOrderKey(a.name) - examOrderKey(b.name);
  });

  const index = siblings.findIndex((s) => s.id === examId);
  if (index === -1) throw new Error("Exam not found in its class/year group");

  const swapWith = direction === "up" ? index - 1 : index + 1;
  if (swapWith < 0 || swapWith >= siblings.length) {
    await Promise.all(
      siblings.map((s, i) => prisma.exam.update({ where: { id: s.id }, data: { sortOrder: i + 1 } }))
    );
    return { message: "No change — already at that end" };
  }

  const reordered = [...siblings];
  [reordered[index], reordered[swapWith]] = [reordered[swapWith], reordered[index]];

  await Promise.all(
    reordered.map((s, i) => prisma.exam.update({ where: { id: s.id }, data: { sortOrder: i + 1 } }))
  );

  return { message: "Order updated" };
};

// ─────────────────────────────────────────────────────
// 6. ADD SUBJECTS TO EXAM (Bulk)
// ─────────────────────────────────────────────────────
export const addExamSubjectsService = async (
  data: AddExamSubjectInput,
  tenantId: string
) => {
  const { examId, subjects } = data;

  // Soft delete old subjects
  await prisma.examSubject.updateMany({
    where: { examId, tenantId },
    data: { isDeleted: true, deletedAt: new Date() },
  });

  // Create new
  const subjectData = subjects.map((s) => ({
    examId,
    subjectId: s.subjectId,
    maxMarks: s.maxMarks,
    passingMarks: s.passingMarks,
    tenantId,
  }));

  await prisma.examSubject.createMany({ data: subjectData });

  return { message: "Subjects added successfully", count: subjects.length };
};

// ─────────────────────────────────────────────────────
// 7. GET EXAM SUBJECTS
// ─────────────────────────────────────────────────────
export const getExamSubjectsService = async (
  examId: string,
  tenantId: string
) => {
  const examSubjects = await prisma.examSubject.findMany({
    where: { examId, tenantId, isDeleted: false },
  });

  const subjectIds = examSubjects.map((es) => es.subjectId);
  const subjects = await prisma.subject.findMany({
    where: { id: { in: subjectIds } },
  });

  return examSubjects.map((es) => {
    const subject = subjects.find((s) => s.id === es.subjectId);
    return {
      ...es,
      subjectName: subject?.name || "Unknown",
    };
  });
};

// ─────────────────────────────────────────────────────
// 8. ENTER / UPDATE MARKS (Bulk — Upsert logic)
// ─────────────────────────────────────────────────────
export const enterMarksService = async (
  data: EnterMarksInput,
  tenantId: string
) => {
  const { examId, marks } = data;

  let created = 0;
  let updated = 0;

  // Normalize attendance status. Accepts an explicit status
  // ("PRESENT" | "ABSENT" | "LEAVE" | "MEDICAL") and falls back to the legacy
  // isAbsent flag so older clients keep working. isAbsent is kept in sync:
  // it is true whenever the student did not appear (status != PRESENT).
  const VALID_STATUSES = ["PRESENT", "ABSENT", "LEAVE", "MEDICAL"];
  const resolveStatus = (m: any): string => {
    const raw = (m.status || "").toString().toUpperCase();
    if (VALID_STATUSES.includes(raw)) return raw;
    return m.isAbsent ? "ABSENT" : "PRESENT";
  };

  // Performance: the previous per-mark update/create approach (and even a
  // Promise.all of hundreds of updates) overwhelmed MongoDB — parallel writes
  // collided and aborted the transaction (P2028), taking minutes.
  //
  // Marks entry is a full "replace" of this exam's marks anyway, so the fastest
  // safe approach is just TWO bulk queries, no per-row transactions:
  //   1. Hard-delete all existing marks for this exam (deleteMany).
  //   2. Insert the fresh set in one createMany.
  const cleanMarks = marks.filter((m: any) => m.subjectId && m.studentId);

  const toCreate = cleanMarks.map((m: any) => {
    const status = resolveStatus(m);
    const didNotAppear = status !== "PRESENT";
    return {
      examId,
      studentId: m.studentId,
      subjectId: m.subjectId,
      marksObtained: didNotAppear ? 0 : (m.marksObtained ?? 0),
      isAbsent: didNotAppear,
      status,
      tenantId,
    };
  });

  // 1. Remove this exam's existing marks in one query.
  await prisma.marksEntry.deleteMany({ where: { examId, tenantId } });

  // 2. Insert the fresh set in one query.
  if (toCreate.length > 0) {
    await prisma.marksEntry.createMany({ data: toCreate });
  }
  created = toCreate.length;
  updated = 0;

  return {
    message: "Marks saved successfully",
    created,
    updated,
    total: marks.length,
  };
};

// ─────────────────────────────────────────────────────
// 12.6. BULK REPORT CARDS (same exact output shape as getReportCardService,
//        for MANY students at once) — used by the "Bulk Print" screen.
//
//        getReportCardService was being called once PER STUDENT there,
//        and each call does ~10 sequential DB round trips (exam, student,
//        examSubject, subject, marks, resultSummary, 3x gradeSetting,
//        tenant, class, academicYear, enrollment, section...). For 80
//        students that is 800+ round trips. Here, every one of those
//        exam-level lookups (exam/tenant/class/academicYear/subjects/
//        grade scales) runs exactly ONCE no matter how many students are
//        requested, and the only per-student data (marks, enrollment) is
//        fetched in a single batched query each (`studentId: { in: [...] }`)
//        instead of one query per student. The per-student report is then
//        built in plain JS from that already-loaded data — zero extra DB
//        calls per student. Output for each student is identical to what
//        getReportCardService returns for that student/exam.
// ─────────────────────────────────────────────────────
export const getBulkReportCardsService = async (
  examId: string,
  studentIds: string[],
  tenantId: string
) => {
  const exam = await prisma.exam.findFirst({
    where: { id: examId, tenantId, isDeleted: false },
  });
  if (!exam) throw new Error("Exam not found");

  let examSubjects = await prisma.examSubject.findMany({
    where: { examId, tenantId, isDeleted: false },
  });

  if (examSubjects.length > 0) {
    const activeSubjectRows = await prisma.subject.findMany({
      where: { id: { in: examSubjects.map((es: any) => es.subjectId) }, isDeleted: false },
      select: { id: true },
    });
    const activeSubjectIds = new Set(activeSubjectRows.map((s) => s.id));
    examSubjects = examSubjects.filter((es: any) => activeSubjectIds.has(es.subjectId));
  }

  if (examSubjects.length === 0) {
    const schemes = await prisma.markingScheme.findMany({ where: { tenantId, isActive: true } });
    const normName = (v: any) => String(v || "").toLowerCase().replace(/[^a-z0-9]/g, "");
    const examKeyName = normName(exam.name);
    const scheme =
      schemes.find((s: any) => normName(s.name) === examKeyName) ||
      schemes.find((s: any) => examKeyName && normName(s.name).includes(examKeyName)) ||
      null;
    const schemeMax = scheme ? Number(scheme.maxMarks) : 100;
    const schemePass = scheme ? Number(scheme.passingMarks) : 33;
    const classSubjects = await prisma.subject.findMany({
      where: { classId: exam.classId, academicYearId: exam.academicYearId, tenantId, isDeleted: false },
    });
    examSubjects = classSubjects.map((s: any) => ({ subjectId: s.id, maxMarks: schemeMax, passingMarks: schemePass })) as any;
  }

  const subjectIds = examSubjects.map((es: any) => es.subjectId);
  const subjects = await prisma.subject.findMany({
    where: { id: { in: subjectIds }, isDeleted: false },
  });

  const subjectSort = new Map(subjects.map((s: any) => [s.id, s]));
  examSubjects = [...examSubjects].sort((a: any, b: any) => {
    const sa = subjectSort.get(a.subjectId);
    const sb = subjectSort.get(b.subjectId);
    const oa = sa?.sortOrder || 0;
    const ob = sb?.sortOrder || 0;
    if (oa !== ob) return oa - ob;
    const ca = sa?.createdAt ? new Date(sa.createdAt).getTime() : 0;
    const cb = sb?.createdAt ? new Date(sb.createdAt).getTime() : 0;
    return cb - ca;
  });

  // Per-exam scale if configured for this exam, else the tenant default —
  // same resolution as the single-student service, just done ONCE here.
  let gradeSettings = await resolveGradeScale(tenantId, examId);
  if (!gradeSettings || gradeSettings.length === 0) {
    gradeSettings = await prisma.gradeSetting.findMany({
      where: { tenantId, isDeleted: false },
      orderBy: { minPercent: "desc" },
    });
  }
  const fallbackScale = await prisma.gradeSetting.findMany({
    where: { tenantId, isDeleted: false, OR: [{ examId: null }, { examId: { isSet: false } }] },
    orderBy: { minPercent: "desc" },
  });
  const anyScale = await prisma.gradeSetting.findMany({
    where: { tenantId, isDeleted: false },
    orderBy: { minPercent: "desc" },
  });
  const effectiveFallback = fallbackScale.length > 0 ? fallbackScale : (anyScale.length > 0 ? anyScale : gradeSettings);

  const tenant = await prisma.tenant.findUnique({
    where: { id: tenantId },
    select: { name: true, logoUrl: true, address: true, phone: true, affiliationNo: true },
  });
  const classInfo = await prisma.class.findFirst({ where: { id: exam.classId } });
  const academicYear = await prisma.academicYear.findFirst({
    where: { id: exam.academicYearId, tenantId, isDeleted: false },
  });

  // Everything below is per-student, but batched into ONE query each
  // instead of one query PER student.
  const students = await prisma.student.findMany({
    where: { id: { in: studentIds }, isDeleted: false },
    select: {
      id: true, firstName: true, lastName: true, admissionNo: true,
      fatherName: true, motherName: true, dob: true, rollNumber: true, photoUrl: true,
    },
  });
  const studentById = new Map(students.map((s: any) => [s.id, s]));

  const enrollments = await prisma.enrollment.findMany({
    where: {
      studentId: { in: studentIds },
      classId: exam.classId,
      academicYearId: exam.academicYearId,
      tenantId,
      isDeleted: false,
    },
  });
  const enrollmentByStudent = new Map(enrollments.map((e: any) => [e.studentId, e]));

  const sectionIds = [...new Set(enrollments.map((e: any) => e.sectionId).filter(Boolean))];
  const sections = sectionIds.length ? await prisma.section.findMany({ where: { id: { in: sectionIds } } }) : [];
  const sectionById = new Map(sections.map((s: any) => [s.id, s]));

  const allMarks = await prisma.marksEntry.findMany({
    where: { examId, studentId: { in: studentIds }, tenantId, isDeleted: false },
  });
  const marksByStudent = new Map<string, typeof allMarks>();
  allMarks.forEach((m: any) => {
    if (!marksByStudent.has(m.studentId)) marksByStudent.set(m.studentId, []);
    marksByStudent.get(m.studentId)!.push(m);
  });

  const resultSummaries = await prisma.resultSummary.findMany({
    where: { examId, studentId: { in: studentIds }, tenantId, isDeleted: false },
  });
  const resultSummaryByStudent = new Map(resultSummaries.map((r: any) => [r.studentId, r]));

  // Build each student's report purely in memory — no DB calls in this loop.
  return studentIds
    .map((studentId) => {
      const student = studentById.get(studentId);
      if (!student) return null; // same as "Student not found" — skip silently in bulk

      const marks = marksByStudent.get(studentId) || [];
      const resultSummary = resultSummaryByStudent.get(studentId) || null;
      const enrollment = enrollmentByStudent.get(studentId);
      const sectionId = enrollment?.sectionId || exam.sectionId;
      const sectionName = sectionId ? (sectionById.get(sectionId)?.name || "") : "";

      const subjectMarks = examSubjects.map((es: any) => {
        const subject = subjects.find((s: any) => s.id === es.subjectId);
        const mark = marks.find((m: any) => m.subjectId === es.subjectId);
        const obtained = mark?.marksObtained ?? 0;
        const percent = es.maxMarks > 0 ? (obtained / es.maxMarks) * 100 : 0;
        const subjectGrade = calculateGrade(percent, gradeSettings, effectiveFallback);
        return {
          subjectName: subject?.name || "Unknown",
          maxMarks: es.maxMarks,
          passingMarks: es.passingMarks,
          marksObtained: obtained,
          isAbsent: mark?.isAbsent || false,
          percentage: Math.round(percent * 100) / 100,
          grade: subjectGrade,
          status: obtained >= es.passingMarks ? "PASS" : "FAIL",
        };
      });

      const liveTotalObtained = subjectMarks.reduce((sum, s) => sum + (s.isAbsent ? 0 : (s.marksObtained || 0)), 0);
      const liveTotalMax = subjectMarks.reduce((sum, s) => sum + (s.maxMarks || 0), 0);
      const livePct = liveTotalMax > 0 ? (liveTotalObtained / liveTotalMax) * 100 : 0;
      const livePassed = subjectMarks.filter((s) => s.status === "PASS").length;
      const liveFailed = subjectMarks.filter((s) => s.status === "FAIL").length;
      const liveGrade = calculateGrade(livePct, gradeSettings, effectiveFallback);
      const liveStatus = liveFailed === 0 ? "PASS" : "FAIL";
      let liveDivision: string | null = null;
      if (liveStatus === "PASS") {
        if (livePct >= 60) liveDivision = "First";
        else if (livePct >= 45) liveDivision = "Second";
        else liveDivision = "Third";
      }

      return {
        tenant,
        exam: {
          name: exam.name,
          type: exam.type,
          resultType: exam.resultType,
          startDate: exam.startDate,
          endDate: exam.endDate,
          academicYear: academicYear?.name || "",
        },
        student: {
          id: student.id,
          name: formatStudentName(student.firstName, student.lastName),
          admissionNo: student.admissionNo,
          fatherName: student.fatherName,
          className: classInfo?.name || "",
          motherName: student.motherName || "",
          dob: student.dob ? new Date(student.dob).toLocaleDateString("en-IN") : "",
          rollNo: student.rollNumber || "",
          section: sectionName,
          photoUrl: student.photoUrl || "",
        },
        subjectMarks,
        summary: {
          totalMarks: Math.round(liveTotalObtained * 100) / 100,
          totalMaxMarks: liveTotalMax,
          percentage: Math.round(livePct * 100) / 100,
          grade: liveGrade,
          cgpa: resultSummary?.cgpa ?? null,
          rank: resultSummary?.rank ?? null,
          division: liveDivision,
          status: liveStatus,
          totalSubjects: subjectMarks.length,
          passedSubjects: livePassed,
          failedSubjects: liveFailed,
        },
      };
    })
    .filter((r) => r !== null);
};

// ─────────────────────────────────────────────────────
// 12.5. AGGREGATED REPORT CARD (Half Yearly = FA* + first SA, or Full = all
//        terms) — single flat subject list (sum across the included exams),
//        same shape as the single-exam report card above. This is what the
//        "Half Yearly" button and the "Half Yearly" / "Annual" template
//        options actually render — previously they silently showed just the
//        ONE exam passed in the URL, which is why FA2/SA1 never appeared.
// ─────────────────────────────────────────────────────
export const getAggregatedReportService = async (
  examId: string,
  studentId: string,
  tenantId: string,
  scope: "half-yearly" | "full"
) => {
  const anchorExam = await prisma.exam.findFirst({
    where: { id: examId, tenantId, isDeleted: false },
  });
  if (!anchorExam) throw new Error("Exam not found");

  const student = await prisma.student.findFirst({
    where: { id: studentId, isDeleted: false },
  });
  if (!student) throw new Error("Student not found");

  // All exams for this student's class + academic year (same scope the
  // consolidated report uses) — this is the single source of truth for
  // which terms exist, regardless of which one the URL happened to open.
  let exams = await prisma.exam.findMany({
    where: {
      classId: anchorExam.classId,
      academicYearId: anchorExam.academicYearId,
      tenantId,
      isDeleted: false,
    },
  });

  const examOrderKey = (name?: string | null): number => {
    const n = (name || "").toUpperCase().replace(/[^A-Z0-9]/g, "");
    const m = n.match(/^(FA|SA)(\d+)/);
    if (m) return (m[1] === "FA" ? 0 : 100) + Number(m[2] || 0);
    return 1000;
  };
  exams.sort((a: any, b: any) => {
    if ((a.sortOrder || 0) !== (b.sortOrder || 0)) return (a.sortOrder || 0) - (b.sortOrder || 0);
    return examOrderKey(a.name) - examOrderKey(b.name);
  });

  if (scope === "half-yearly") {
    // Half Yearly = every FA term + ONLY the first SA/half-yearly term
    // (e.g. FA1, FA2, SA1) — never SA2 onward, which belongs to Annual.
    const saKeys = exams.map((e: any) => examOrderKey(e.name)).filter((k) => k >= 100 && k < 1000);
    const firstSaKey = saKeys.length ? Math.min(...saKeys) : null;
    exams = exams.filter((e: any) => {
      const key = examOrderKey(e.name);
      return key < 100 || (firstSaKey !== null && key === firstSaKey);
    });
  }
  // scope === "full" → every term for this class + year (same as Annual /
  // Consolidated already use), nothing to filter.

  if (exams.length === 0) throw new Error("No exams found for this class and academic year");
  const examIds = exams.map((e: any) => e.id);

  // Marking schemes (Masters) — same fallback-max resolution the consolidated
  // report uses for exams that never had "Add Subjects" completed.
  const markingSchemes = await prisma.markingScheme.findMany({ where: { tenantId, isActive: true } });
  const normalizeName = (v?: string | null) => (v || "").toLowerCase().replace(/[^a-z0-9]/g, "");
  const schemeMaxForExam = (examName?: string | null): number => {
    const key = normalizeName(examName);
    const ms =
      markingSchemes.find((s: any) => normalizeName(s.name) === key) ||
      markingSchemes.find((s: any) => key && normalizeName(s.name).includes(key));
    return ms ? Number(ms.maxMarks) : 0;
  };

  let allExamSubjects = await prisma.examSubject.findMany({
    where: { examId: { in: examIds }, tenantId, isDeleted: false },
  });
  const examIdsWithSubjects = new Set(allExamSubjects.map((es: any) => es.examId));
  const examsMissingSubjects = exams.filter((e: any) => !examIdsWithSubjects.has(e.id));
  if (examsMissingSubjects.length > 0) {
    const classSubjects = await prisma.subject.findMany({
      where: { classId: anchorExam.classId, academicYearId: anchorExam.academicYearId, tenantId, isDeleted: false },
    });
    const fallbackRows: any[] = [];
    for (const e of examsMissingSubjects) {
      const fbMax = schemeMaxForExam(e.name) || 100;
      for (const s of classSubjects) {
        fallbackRows.push({ examId: e.id, subjectId: s.id, maxMarks: fbMax, passingMarks: Math.round(fbMax * 0.33) });
      }
    }
    allExamSubjects = [...allExamSubjects, ...fallbackRows];
  }

  // Exclude subjects soft-deleted in Subject Master — same rule as every
  // other report in this file.
  let allSubjects = await prisma.subject.findMany({
    where: { id: { in: [...new Set(allExamSubjects.map((es: any) => es.subjectId))] }, isDeleted: false },
    select: { id: true, name: true, sortOrder: true, createdAt: true },
  });
  allSubjects = [...allSubjects].sort((a: any, b: any) => {
    if ((a.sortOrder || 0) !== (b.sortOrder || 0)) return (a.sortOrder || 0) - (b.sortOrder || 0);
    return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
  });
  const activeSubjectIds = new Set(allSubjects.map((s) => s.id));
  allExamSubjects = allExamSubjects.filter((es: any) => activeSubjectIds.has(es.subjectId));

  const allMarks = await prisma.marksEntry.findMany({
    where: { studentId, examId: { in: examIds }, tenantId, isDeleted: false },
  });

  // Grade scale — an aggregate spans multiple exams, so use the tenant
  // default scale (or any configured scale as last resort), same as the
  // consolidated report's grand total / subject-total grade.
  const defaultGradeScale = await prisma.gradeSetting.findMany({
    where: { tenantId, isDeleted: false, OR: [{ examId: null }, { examId: { isSet: false } }] },
    orderBy: { minPercent: "desc" },
  });
  const anyScale = defaultGradeScale.length
    ? defaultGradeScale
    : await prisma.gradeSetting.findMany({ where: { tenantId, isDeleted: false }, orderBy: { minPercent: "desc" } });

  // Build one row per subject, summed across the included exams.
  const subjectMarks = allSubjects.map((subject: any) => {
    const rows = allExamSubjects.filter((es: any) => es.subjectId === subject.id);
    let obtained = 0;
    let maxMarks = 0;
    let passingMarks = 0;
    let anyAbsent = false;
    rows.forEach((es: any) => {
      const mark = allMarks.find((m: any) => m.examId === es.examId && m.subjectId === subject.id);
      maxMarks += es.maxMarks || 0;
      passingMarks += es.passingMarks || 0;
      if (mark?.isAbsent) anyAbsent = true;
      else obtained += mark?.marksObtained ?? 0;
    });
    const percent = maxMarks > 0 ? (obtained / maxMarks) * 100 : 0;
    const grade = maxMarks > 0 ? calculateGrade(percent, anyScale) : null;
    return {
      subjectName: subject.name,
      maxMarks,
      passingMarks,
      marksObtained: obtained,
      isAbsent: anyAbsent,
      percentage: Math.round(percent * 100) / 100,
      grade,
      status: obtained >= passingMarks ? "PASS" : "FAIL",
    };
  });

  const totalObtained = subjectMarks.reduce((sum, s) => sum + (s.isAbsent ? 0 : s.marksObtained || 0), 0);
  const totalMax = subjectMarks.reduce((sum, s) => sum + (s.maxMarks || 0), 0);
  const pct = totalMax > 0 ? (totalObtained / totalMax) * 100 : 0;
  const passedSubjects = subjectMarks.filter((s) => s.status === "PASS").length;
  const failedSubjects = subjectMarks.filter((s) => s.status === "FAIL").length;
  const overallGrade = calculateGrade(pct, anyScale);
  const overallStatus = failedSubjects === 0 ? "PASS" : "FAIL";
  let division: string | null = null;
  if (overallStatus === "PASS") {
    if (pct >= 60) division = "First";
    else if (pct >= 45) division = "Second";
    else division = "Third";
  }

  // Rank among the class, computed over the SAME subset of exams.
  const enrollments = await prisma.enrollment.findMany({
    where: { classId: anchorExam.classId, academicYearId: anchorExam.academicYearId, tenantId, status: "active", isDeleted: false },
  });
  const classStudentIds = enrollments.map((e) => e.studentId);
  const allStudentMarks = await prisma.marksEntry.findMany({
    where: { studentId: { in: classStudentIds }, examId: { in: examIds }, tenantId, isDeleted: false },
  });
  const studentPercentages = classStudentIds.map((sId) => {
    const marks = allStudentMarks.filter((m: any) => m.studentId === sId && !m.isAbsent);
    const obt = marks.reduce((sum: number, m: any) => sum + (m.marksObtained || 0), 0);
    return { studentId: sId, percentage: totalMax > 0 ? (obt / totalMax) * 100 : 0 };
  });
  studentPercentages.sort((a, b) => b.percentage - a.percentage);
  const rank = studentPercentages.findIndex((sp) => sp.studentId === studentId) + 1;

  const tenant = await prisma.tenant.findUnique({
    where: { id: tenantId },
    select: { name: true, logoUrl: true, address: true, phone: true, affiliationNo: true },
  });
  const classInfo = await prisma.class.findFirst({ where: { id: anchorExam.classId } });
  const academicYear = await prisma.academicYear.findFirst({
    where: { id: anchorExam.academicYearId, tenantId, isDeleted: false },
  });
  const enrollment = await prisma.enrollment.findFirst({
    where: { studentId, classId: anchorExam.classId, academicYearId: anchorExam.academicYearId, tenantId, isDeleted: false },
  });
  let sectionName = "";
  const sectionId = enrollment?.sectionId || anchorExam.sectionId;
  if (sectionId) {
    const section = await prisma.section.findFirst({ where: { id: sectionId } });
    sectionName = section?.name || "";
  }

  return {
    tenant,
    exam: {
      name: scope === "half-yearly" ? "Half Yearly Examination" : "Annual Examination",
      type: scope === "half-yearly" ? "HALF_YEARLY" : "ANNUAL",
      resultType: anchorExam.resultType,
      academicYear: academicYear?.name || "",
    },
    student: {
      id: student.id,
      name: formatStudentName(student.firstName, student.lastName),
      admissionNo: student.admissionNo,
      fatherName: student.fatherName,
      className: classInfo?.name || "",
      motherName: student.motherName || "",
      dob: student.dob ? new Date(student.dob).toLocaleDateString("en-IN") : "",
      rollNo: student.rollNumber || "",
      section: sectionName,
      photoUrl: student.photoUrl || "",
    },
    subjectMarks,
    summary: {
      totalMarks: Math.round(totalObtained * 100) / 100,
      totalMaxMarks: totalMax,
      percentage: Math.round(pct * 100) / 100,
      grade: overallGrade,
      cgpa: null,
      rank,
      division,
      status: overallStatus,
      totalSubjects: subjectMarks.length,
      passedSubjects,
      failedSubjects,
    },
  };
};

// ─────────────────────────────────────────────────────
// 9. GET MARKS FOR AN EXAM (for marks entry page)
// ─────────────────────────────────────────────────────
export const getMarksService = async (
  examId: string,
  tenantId: string
) => {
  const exam = await prisma.exam.findFirst({
    where: { id: examId, tenantId, isDeleted: false },
  });

  if (!exam) throw new Error("Exam not found");

  // Resolve class name + academic-year (session) for the marks register header.
  // The raw exam only stores classId / academicYearId, so we look up the names.
  const [examClass, examYear] = await Promise.all([
    exam.classId
      ? prisma.class.findFirst({ where: { id: exam.classId }, select: { id: true, name: true } })
      : null,
    exam.academicYearId
      ? prisma.academicYear.findFirst({ where: { id: exam.academicYearId }, select: { id: true, name: true } })
      : null,
  ]);

  let examSubjects = await prisma.examSubject.findMany({
    where: { examId, tenantId, isDeleted: false },
  });

  // Resolve a sensible default max/passing for subjects that have no explicit
  // ExamSubject config, instead of a hardcoded 100/33. We match the exam to a
  // Marking Scheme (Masters) by name — case/space-insensitive — so e.g. an
  // exam named "FA 1" picks up the "Fa1" scheme (20 / 7). Falls back to the
  // first active scheme, and only then to 100/33 if nothing is configured.
  const markingSchemes = await prisma.markingScheme.findMany({
    where: { tenantId, isActive: true },
  });
  const normalizeName = (v?: string | null) =>
    (v || "").toLowerCase().replace(/[^a-z0-9]/g, "");
  const examKey = normalizeName(exam.name);
  const matchedScheme =
    markingSchemes.find((ms: any) => normalizeName(ms.name) === examKey) ||
    markingSchemes.find(
      (ms: any) => examKey && normalizeName(ms.name).includes(examKey)
    ) ||
    null;
  const defaultMax = matchedScheme ? Number(matchedScheme.maxMarks) : 100;
  const defaultPass = matchedScheme ? Number(matchedScheme.passingMarks) : 33;

  // Always show ALL subjects of the exam's class (+ academic year) in the
  // marks register. Any subject explicitly configured on the exam keeps its
  // custom max/passing marks; the rest default to 100/33. This way every
  // class subject appears automatically, class & section wise. Inactive
  // subjects (deactivated in Subjects master) are excluded — they should not
  // show up for new marks entry, even if left configured on an older exam.
  const subjects = await prisma.subject.findMany({
    where: {
      classId: exam.classId,
      academicYearId: exam.academicYearId,
      tenantId,
      isDeleted: false,
      isActive: true,
    },
    orderBy: { name: "asc" },
  });

  // Map configured examSubject rows by subjectId for quick lookup of custom marks
  const configuredBySubject = new Map(
    examSubjects.map((es: any) => [es.subjectId, es])
  );

  // Resolve names for ALL configured subjectIds so we can fall back to a NAME
  // match when the configured subject id doesn't line up with the class+year
  // subject id (e.g. the same subject exists under a different academic year
  // with a different id). Without this, saved max/passing marks silently fall
  // back to the 100/33 defaults below.
  const configuredSubjectIds = examSubjects.map((es: any) => es.subjectId);
  const configuredSubjectRows =
    configuredSubjectIds.length > 0
      ? await prisma.subject.findMany({
          where: { id: { in: configuredSubjectIds } },
          select: { id: true, name: true },
        })
      : [];
  const configNameById = new Map(
    configuredSubjectRows.map((s: any) => [s.id, s.name])
  );
  const configuredByName = new Map(
    examSubjects
      .map((es: any) => [configNameById.get(es.subjectId), es])
      .filter(([name]: any) => name)
  );

  // Build the full examSubjects list = every class subject, merged with any
  // configured custom marks (matched by id first, then by name). (Not
  // persisted — marks save by subjectId.)
  examSubjects = subjects.map((s: any) => {
    const cfg: any =
      configuredBySubject.get(s.id) || configuredByName.get(s.name);
    return {
      subjectId: s.id,
      maxMarks: cfg?.maxMarks ?? defaultMax,
      passingMarks: cfg?.passingMarks ?? defaultPass,
    };
  }) as any;

  // Get enrolled students
  const enrollments = await prisma.enrollment.findMany({
    where: {
      classId: exam.classId,
      ...(exam.sectionId && { sectionId: exam.sectionId }),
      academicYearId: exam.academicYearId,
      tenantId,
      status: "active",
      isDeleted: false,
    },
  });

  const studentIds = enrollments.map((e) => e.studentId);
  const students = await prisma.student.findMany({
    where: { id: { in: studentIds }, isDeleted: false },
    orderBy: { firstName: "asc" },
  });

  // Map studentId -> sectionId (from enrollment) so the register can be
  // filtered section-wise on the client.
  const sectionByStudent = new Map(
    enrollments.map((e: any) => [e.studentId, e.sectionId || null])
  );
  // ALL sections of this exam's class (Section master), not just the ones
  // that happen to have an enrolled student right now — so the register's
  // Section filter always offers every section of the class.
  const sectionRows = await prisma.section.findMany({
    where: { classId: exam.classId, tenantId, isActive: true },
    select: { id: true, name: true },
  });
  const sectionNameById = new Map(sectionRows.map((s: any) => [s.id, s.name]));
  const sectionsList = sectionRows
    .map((s: any) => ({ id: s.id, name: s.name }))
    .sort((a: any, b: any) => a.name.localeCompare(b.name));

  // Get existing marks
  const existingMarks = await prisma.marksEntry.findMany({
    where: { examId, tenantId, isDeleted: false },
  });

  // Build subject list
  const subjectList = examSubjects.map((es) => {
    const subject = subjects.find((s) => s.id === es.subjectId);
    return {
      subjectId: es.subjectId,
      subjectName: subject?.name || "Unknown",
      maxMarks: es.maxMarks,
      passingMarks: es.passingMarks,
    };
  });

  // Build student marks matrix
  const studentMarks = students.map((student) => {
    const marks: any = {};
    subjectList.forEach((sub) => {
      const entry = existingMarks.find(
        (m) => m.studentId === student.id && m.subjectId === sub.subjectId
      );
      marks[sub.subjectId] = {
        marksObtained: entry?.marksObtained ?? null,
        isAbsent: entry?.isAbsent ?? false,
        status: (entry as any)?.status ?? (entry?.isAbsent ? "ABSENT" : "PRESENT"),
      };
    });

    return {
      studentId: student.id,
      studentName: formatStudentName(student.firstName, student.lastName),
      admissionNo: student.admissionNo || "",
      sectionId: sectionByStudent.get(student.id) || null,
      sectionName: sectionNameById.get(sectionByStudent.get(student.id)) || "",
      marks,
    };
  });

  return {
    // Enrich exam with populated class + session so the register header can
    // show "Class: X" and "Session: YYYY-YYYY" for the current tenant.
    exam: {
      ...exam,
      class: examClass ? { _id: examClass.id, name: examClass.name } : null,
      className: examClass?.name || "",
      academicYear: examYear ? { _id: examYear.id, name: examYear.name } : null,
      session: examYear?.name || "",
    },
    subjects: subjectList,
    students: studentMarks,
    sections: sectionsList,
  };
};

// ─────────────────────────────────────────────────────
// 10. GENERATE RESULTS
// ─────────────────────────────────────────────────────
export const generateResultService = async (
  examId: string,
  tenantId: string
) => {
  const exam = await prisma.exam.findFirst({
    where: { id: examId, tenantId, isDeleted: false },
  });
  if (!exam) throw new Error("Exam not found");

  let examSubjects = await prisma.examSubject.findMany({
    where: { examId, tenantId, isDeleted: false },
  });
  // Exclude subjects that have since been soft-deleted in Subject Master.
  // MarksEntry history is untouched, but a deleted subject must no longer
  // count toward totals, pass/fail, grade, or rank calculations.
  if (examSubjects.length > 0) {
    const activeSubjectRows = await prisma.subject.findMany({
      where: { id: { in: examSubjects.map((es) => es.subjectId) }, isDeleted: false },
      select: { id: true },
    });
    const activeSubjectIds = new Set(activeSubjectRows.map((s) => s.id));
    examSubjects = examSubjects.filter((es) => activeSubjectIds.has(es.subjectId));
  }
  // Resolve a default max/passing from the Masters marking scheme matching
  // this exam's name (same lookup Marks Entry uses), for any subject with no
  // explicit max configured.
  const schemes = await prisma.markingScheme.findMany({
    where: { tenantId, isActive: true },
  });
  const normName = (v) => String(v || "").toLowerCase().replace(/[^a-z0-9]/g, "");
  const examKeyName = normName(exam.name);
  const scheme =
    schemes.find((s) => normName(s.name) === examKeyName) ||
    schemes.find((s) => examKeyName && normName(s.name).includes(examKeyName)) ||
    null;
  const schemeMax = scheme ? Number(scheme.maxMarks) : 100;
  const schemePass = scheme ? Number(scheme.passingMarks) : 33;

  // If this exam has NO ExamSubject rows configured at all (common when
  // "Add Subjects" was skipped but marks were entered anyway via Marks
  // Entry, which builds its subject list on the fly from the class's
  // subjects), fall back to that same resolution here — otherwise results
  // see an empty subject list and totalMaxMarks stays 0 even though marks
  // exist. Matches the per-class subjects for this exam's class+year.
  if (examSubjects.length === 0) {
    const classSubjects = await prisma.subject.findMany({
      where: { classId: exam.classId, academicYearId: exam.academicYearId, tenantId, isDeleted: false },
    });
    examSubjects = classSubjects.map((s) => ({ subjectId: s.id, maxMarks: schemeMax, passingMarks: schemePass })) as any;
  } else {
    for (const es of examSubjects) {
      if (!es.maxMarks || es.maxMarks <= 0) es.maxMarks = schemeMax;
    }
  }
  const totalMaxMarks = examSubjects.reduce((sum, es) => sum + es.maxMarks, 0);

  // Only students of this exam's class (and section, if the exam is section-specific)
  const enrollWhere = { classId: exam.classId, academicYearId: exam.academicYearId, tenantId, status: "active", isDeleted: false };
  if (exam.sectionId) enrollWhere.sectionId = exam.sectionId;
  const enrollments = await prisma.enrollment.findMany({ where: enrollWhere, select: { studentId: true } });
  const allowedStudentIds = new Set(enrollments.map((e) => e.studentId));

  const allMarks = (await prisma.marksEntry.findMany({
    where: { examId, tenantId, isDeleted: false },
  })).filter((m) => allowedStudentIds.size === 0 || allowedStudentIds.has(m.studentId));


  const studentMarksMap: Record<string, typeof allMarks> = {};
  allMarks.forEach((m) => {
    if (!studentMarksMap[m.studentId]) studentMarksMap[m.studentId] = [];
    studentMarksMap[m.studentId].push(m);
  });

  const gradeSettings = await prisma.gradeSetting.findMany({
    where: { tenantId, isDeleted: false },
    orderBy: { minPercent: "desc" },
  });

  const resultTypeConfig = await prisma.resultType.findFirst({
    where: { tenantId, name: exam.resultType, isDeleted: false },
  });
  const resultType = String(exam.resultType || "BOTH").toUpperCase();
  const calculationMode = String(resultTypeConfig?.calculationMode || "AUTOMATIC").toUpperCase();
  const manualFormula = resultTypeConfig?.formula || null;

  const results: any[] = [];

  for (const [studentId, marks] of Object.entries(studentMarksMap)) {
    const totalObtained = marks.reduce((sum, m) => sum + m.marksObtained, 0);
    let percentage = totalMaxMarks > 0 ? (totalObtained / totalMaxMarks) * 100 : 0;

    let passedSubjects = 0;
    let failedSubjects = 0;
    const subjectGradePoints: number[] = [];

    marks.forEach((m) => {
      const examSubject = examSubjects.find((es) => es.subjectId === m.subjectId);
      if (!examSubject) return;
      if (m.marksObtained >= examSubject.passingMarks && !m.isAbsent) passedSubjects++;
      else if (!m.isAbsent) failedSubjects++;

      if (!m.isAbsent && examSubject.maxMarks > 0) {
        const subjectPercentage = (m.marksObtained / examSubject.maxMarks) * 100;
        const point = calculateGradePoint(subjectPercentage, gradeSettings);
        if (point != null) subjectGradePoints.push(point);
      }
    });

    const averageGradePoint = subjectGradePoints.length
      ? subjectGradePoints.reduce((sum, point) => sum + point, 0) / subjectGradePoints.length
      : null;

    if (calculationMode === "MANUAL" && manualFormula) {
      const manual = applyManualFormula(manualFormula, {
        totalObtained,
        totalMaxMarks,
        percentage,
        averageGradePoint: averageGradePoint ?? 0,
        subjectCount: examSubjects.length,
        passedSubjects,
        failedSubjects,
      });
      if (manual.percentage != null) percentage = manual.percentage;
    }

    const grade = calculateGrade(percentage, gradeSettings);
    let cgpa = averageGradePoint;
    if (calculationMode === "MANUAL" && manualFormula) {
      const manual = applyManualFormula(manualFormula, {
        totalObtained,
        totalMaxMarks,
        percentage,
        averageGradePoint: averageGradePoint ?? 0,
        subjectCount: examSubjects.length,
        passedSubjects,
        failedSubjects,
      });
      if (manual.cgpa != null) cgpa = manual.cgpa;
    }

    const status = failedSubjects === 0 ? "PASS" : "FAIL";
    let division = null;
    if (status === "PASS") {
      if (percentage >= 60) division = "First";
      else if (percentage >= 45) division = "Second";
      else division = "Third";
    }

    const includeMarks = ["MARKS", "BOTH", "MARKS_GRADE_CGPA"].includes(resultType);
    const includeGrade = ["GRADE", "BOTH", "MARKS_GRADE_CGPA"].includes(resultType);
    const includeCgpa = ["CGPA", "MARKS_GRADE_CGPA"].includes(resultType);

    results.push({
      studentId,
      totalMarks: includeMarks ? Math.round(totalObtained * 100) / 100 : 0,
      totalMaxMarks,
      percentage: Math.round(percentage * 100) / 100,
      grade: includeGrade ? grade : null,
      cgpa: includeCgpa && cgpa != null ? Math.round(cgpa * 100) / 100 : null,
      division,
      status,
      totalSubjects: examSubjects.length,
      passedSubjects,
      failedSubjects,
    });
  }

  results.sort((a, b) => b.percentage - a.percentage);
  results.forEach((r, idx) => { r.rank = idx + 1; });

  await prisma.resultSummary.updateMany({
    where: { examId, tenantId },
    data: { isDeleted: true },
  });

  // Performance: one sequential awaited create per student (N DB round
  // trips for an N-student class) was the slow part of "Generate Results"
  // for a bulk/whole-class run. All rows are independent inserts with no
  // relation between them, so a single bulk createMany does the exact same
  // inserts in ONE round trip — same resulting rows, same order preserved
  // in `results` for the caller, just far fewer DB calls.
  if (results.length > 0) {
    await prisma.resultSummary.createMany({
      data: results.map((r) => ({
        examId,
        studentId: r.studentId,
        tenantId,
        totalMarks: r.totalMarks,
        totalMaxMarks: r.totalMaxMarks,
        percentage: r.percentage,
        grade: r.grade,
        cgpa: r.cgpa,
        rank: r.rank,
        division: r.division,
        status: r.status,
        totalSubjects: r.totalSubjects,
        passedSubjects: r.passedSubjects,
        failedSubjects: r.failedSubjects,
      })),
    });
  }

  await prisma.exam.update({
    where: { id: examId },
    data: { isPublished: true },
  });

  return {
    message: "Results generated successfully",
    totalStudents: results.length,
    passed: results.filter((r) => r.status === "PASS").length,
    failed: results.filter((r) => r.status === "FAIL").length,
  };
};

// ─────────────────────────────────────────────────────
// 11. GET RESULTS (Published)
// ─────────────────────────────────────────────────────
export const getResultsService = async (
  examId: string,
  tenantId: string
) => {
  const results = await prisma.resultSummary.findMany({
    where: { examId, tenantId, isDeleted: false },
    orderBy: { rank: "asc" },
  });

  const studentIds = results.map((r) => r.studentId);
  const students = await prisma.student.findMany({
    where: { id: { in: studentIds } },
  });

  // Section of each student (from their enrollment for this exam's academic year)
  const exam = await prisma.exam.findFirst({ where: { id: examId, tenantId }, select: { academicYearId: true, classId: true } });
  // IMPORTANT: filter by classId too, not just academicYearId. Without it, a
  // student who has more than one Enrollment row in the same academic year
  // (e.g. a stale/duplicate row from another class, or a mid-year section
  // change) gets whichever row the DB happens to return last — which can
  // make every student resolve to the SAME section regardless of their real
  // one, hiding the other section(s) from the filter dropdown entirely.
  const enrolls = exam
    ? await prisma.enrollment.findMany({
        where: { studentId: { in: studentIds }, classId: exam.classId, academicYearId: exam.academicYearId, tenantId, isDeleted: false },
        select: { studentId: true, sectionId: true },
      })
    : [];
  const sectionIds = [...new Set(enrolls.map((e) => e.sectionId).filter(Boolean))];
  const sections = sectionIds.length
    ? await prisma.section.findMany({ where: { id: { in: sectionIds } }, select: { id: true, name: true } })
    : [];
  const sectionNameById = new Map(sections.map((s) => [s.id, s.name]));
  const sectionByStudent = new Map(enrolls.map((e) => [e.studentId, e.sectionId]));

  return results.map((r) => {
    const student = students.find((s) => s.id === r.studentId);
    const sid = sectionByStudent.get(r.studentId) || null;
    return {
      ...r,
      studentName: student
        ? formatStudentName(student.firstName, student.lastName)
        : "Unknown",
      admissionNo: student?.admissionNo || "",
      sectionId: sid,
      sectionName: sid ? sectionNameById.get(sid) || "" : "",
    };
  });
};

// ─────────────────────────────────────────────────────
// 12. GET REPORT CARD (Single student — single exam)
//     ✅ FIXED: Added motherName, dob, rollNo, section,
//              photoUrl, academicYear
// ─────────────────────────────────────────────────────
export const getReportCardService = async (
  examId: string,
  studentId: string,
  tenantId: string
) => {
  const exam = await prisma.exam.findFirst({
    where: { id: examId, tenantId, isDeleted: false },
  });
  if (!exam) throw new Error("Exam not found");

  const student = await prisma.student.findFirst({
    where: { id: studentId, isDeleted: false },
  });
  if (!student) throw new Error("Student not found");

  let examSubjects = await prisma.examSubject.findMany({
    where: { examId, tenantId, isDeleted: false },
  });

  // Exclude subjects that have since been soft-deleted in Subject Master —
  // their marks remain in history, but a deleted subject should no longer
  // appear on the printed/consolidated report card.
  if (examSubjects.length > 0) {
    const activeSubjectRows = await prisma.subject.findMany({
      where: { id: { in: examSubjects.map((es: any) => es.subjectId) }, isDeleted: false },
      select: { id: true },
    });
    const activeSubjectIds = new Set(activeSubjectRows.map((s) => s.id));
    examSubjects = examSubjects.filter((es: any) => activeSubjectIds.has(es.subjectId));
  }

  // Same fallback as generateResultService / getMarksService: if this exam
  // never had "Add Subjects" completed (ExamSubject rows = none) but marks
  // were still entered via Marks Entry (which builds its own subject list on
  // the fly), resolve the same class-subjects + Marking Scheme default here —
  // otherwise the report card shows zero subjects despite marks existing.
  if (examSubjects.length === 0) {
    const schemes = await prisma.markingScheme.findMany({ where: { tenantId, isActive: true } });
    const normName = (v: any) => String(v || "").toLowerCase().replace(/[^a-z0-9]/g, "");
    const examKeyName = normName(exam.name);
    const scheme =
      schemes.find((s: any) => normName(s.name) === examKeyName) ||
      schemes.find((s: any) => examKeyName && normName(s.name).includes(examKeyName)) ||
      null;
    const schemeMax = scheme ? Number(scheme.maxMarks) : 100;
    const schemePass = scheme ? Number(scheme.passingMarks) : 33;
    const classSubjects = await prisma.subject.findMany({
      where: { classId: exam.classId, academicYearId: exam.academicYearId, tenantId, isDeleted: false },
    });
    examSubjects = classSubjects.map((s: any) => ({ subjectId: s.id, maxMarks: schemeMax, passingMarks: schemePass })) as any;
  }

  const subjectIds = examSubjects.map((es: any) => es.subjectId);
  const subjects = await prisma.subject.findMany({
    where: { id: { in: subjectIds }, isDeleted: false },
  });

  // Admin-set order (via "Reorder Subjects" in Subject Master) decides the
  // row order on the single-term report card too — same source of truth as
  // the consolidated report. Subjects nobody has reordered yet (sortOrder 0)
  // keep their original creation order.
  const subjectSort = new Map(subjects.map((s: any) => [s.id, s]));
  examSubjects = [...examSubjects].sort((a: any, b: any) => {
    const sa = subjectSort.get(a.subjectId);
    const sb = subjectSort.get(b.subjectId);
    const oa = sa?.sortOrder || 0;
    const ob = sb?.sortOrder || 0;
    if (oa !== ob) return oa - ob;
    const ca = sa?.createdAt ? new Date(sa.createdAt).getTime() : 0;
    const cb = sb?.createdAt ? new Date(sb.createdAt).getTime() : 0;
    return cb - ca;
  });

  const marks = await prisma.marksEntry.findMany({
    where: { examId, studentId, tenantId, isDeleted: false },
  });

  const resultSummary = await prisma.resultSummary.findFirst({
    where: { examId, studentId, tenantId, isDeleted: false },
  });

  // Per-exam scale if configured for this exam, else the tenant default.
  let gradeSettings = await resolveGradeScale(tenantId, examId);
  // Last-resort fallback: if neither the exam's own scale nor the tenant
  // default exists, use ANY configured grade scale for this tenant. Bands are
  // percentage-based so any scale works across FA/SA exams. Nothing hardcoded.
  if (!gradeSettings || gradeSettings.length === 0) {
    gradeSettings = await prisma.gradeSetting.findMany({
      where: { tenantId, isDeleted: false },
      orderBy: { minPercent: "desc" },
    });
  }
  // A separate percentage-based fallback scale: the tenant default plus any
  // other configured scale. Used when the exam's own scale has a gap for a
  // given percentage (e.g. a per-exam scale defined in raw marks), so a
  // subject never shows a blank "-" when a valid percentage scale exists.
  const fallbackScale = await prisma.gradeSetting.findMany({
    where: { tenantId, isDeleted: false, OR: [{ examId: null }, { examId: { isSet: false } }] },
    orderBy: { minPercent: "desc" },
  });
  // If no tenant-default scale exists, fall back to ANY configured scale for
  // this tenant (per-exam scales included) so grades still resolve. Bands are
  // percentage-based, so any scale works. Nothing hardcoded.
  const anyScale = await prisma.gradeSetting.findMany({
    where: { tenantId, isDeleted: false },
    orderBy: { minPercent: "desc" },
  });
  const effectiveFallback = fallbackScale.length > 0 ? fallbackScale : (anyScale.length > 0 ? anyScale : gradeSettings);

  const tenant = await prisma.tenant.findUnique({
    where: { id: tenantId },
    select: { name: true, logoUrl: true, address: true, phone: true, affiliationNo: true },
  });

  const classInfo = await prisma.class.findFirst({
    where: { id: exam.classId },
  });

  // ✅ Get academic year name
  const academicYear = await prisma.academicYear.findFirst({
    where: { id: exam.academicYearId, tenantId, isDeleted: false },
  });

  // ✅ Get enrollment for rollNo & section
  const enrollment = await prisma.enrollment.findFirst({
    where: {
      studentId,
      classId: exam.classId,
      academicYearId: exam.academicYearId,
      tenantId,
      isDeleted: false,
    },
  });

  // ✅ Get section name
  let sectionName = "";
  const sectionId = enrollment?.sectionId || exam.sectionId;
  if (sectionId) {
    const section = await prisma.section.findFirst({
      where: { id: sectionId },
    });
    sectionName = section?.name || "";
  }

  // Build subject-wise marks
  const subjectMarks = examSubjects.map((es) => {
    const subject = subjects.find((s) => s.id === es.subjectId);
    const mark = marks.find((m) => m.subjectId === es.subjectId);

    const obtained = mark?.marksObtained ?? 0;
    const percent = es.maxMarks > 0 ? (obtained / es.maxMarks) * 100 : 0;
    const subjectGrade = calculateGrade(percent, gradeSettings, effectiveFallback);

    return {
      subjectName: subject?.name || "Unknown",
      maxMarks: es.maxMarks,
      passingMarks: es.passingMarks,
      marksObtained: obtained,
      isAbsent: mark?.isAbsent || false,
      percentage: Math.round(percent * 100) / 100,
      grade: subjectGrade,
      status: obtained >= es.passingMarks ? "PASS" : "FAIL",
    };
  });

  return {
    tenant,
    exam: {
      name: exam.name,
      type: exam.type,
      resultType: exam.resultType,
      startDate: exam.startDate,
      endDate: exam.endDate,
      academicYear: academicYear?.name || "", // ✅ NEW
    },
    student: {
      id: student.id,
      name: formatStudentName(student.firstName, student.lastName),
      admissionNo: student.admissionNo,
      fatherName: student.fatherName,
      className: classInfo?.name || "",
      motherName: student.motherName || "",         // ✅ NEW
      dob: student.dob                              // ✅ NEW
        ? new Date(student.dob).toLocaleDateString("en-IN")
        : "",
      rollNo: student.rollNumber || "",             // ✅ NEW
      section: sectionName,                         // ✅ NEW
      photoUrl: student.photoUrl || "",             // ✅ NEW
    },
    subjectMarks,
    // Summary is computed LIVE from the current subject marks, not read from a
    // possibly-stale resultSummary row (which only updates when results are
    // regenerated). This way the report card always reflects the latest saved
    // marks even if "Generate Results" hasn't been re-run.
    summary: (() => {
      const liveTotalObtained = subjectMarks.reduce(
        (sum, s) => sum + (s.isAbsent ? 0 : (s.marksObtained || 0)), 0
      );
      const liveTotalMax = subjectMarks.reduce((sum, s) => sum + (s.maxMarks || 0), 0);
      const livePct = liveTotalMax > 0 ? (liveTotalObtained / liveTotalMax) * 100 : 0;
      const livePassed = subjectMarks.filter((s) => s.status === "PASS").length;
      const liveFailed = subjectMarks.filter((s) => s.status === "FAIL").length;
      const liveGrade = calculateGrade(livePct, gradeSettings, effectiveFallback);
      const liveStatus = liveFailed === 0 ? "PASS" : "FAIL";
      let liveDivision: string | null = null;
      if (liveStatus === "PASS") {
        if (livePct >= 60) liveDivision = "First";
        else if (livePct >= 45) liveDivision = "Second";
        else liveDivision = "Third";
      }
      return {
        totalMarks: Math.round(liveTotalObtained * 100) / 100,
        totalMaxMarks: liveTotalMax,
        percentage: Math.round(livePct * 100) / 100,
        grade: liveGrade,
        cgpa: resultSummary?.cgpa ?? null,
        rank: resultSummary?.rank ?? null,
        division: liveDivision,
        status: liveStatus,
        totalSubjects: subjectMarks.length,
        passedSubjects: livePassed,
        failedSubjects: liveFailed,
      };
    })(),
  };
};

// ─────────────────────────────────────────────────────
// 13. CONSOLIDATED REPORT CARD (All terms combined)
//     ✅ FIXED: Added motherName, dob, rollNo, section, photoUrl
// ─────────────────────────────────────────────────────
// ── House resolution (House Master → Assigned Classes / Assigned Sections) ──
// A section listed on a house wins. A class listed on a house applies to the
// whole class only when that house has not picked specific sections of it.
const loadHouseContext = async (tenantId: string, classId: string) => {
  const [houses, classSections] = await Promise.all([
    prisma.house.findMany({
      where: { tenantId, isActive: true },
      select: { name: true, classes: true, sections: true },
    }),
    prisma.section.findMany({ where: { tenantId, classId }, select: { id: true } }),
  ]);
  return { houses, classSectionIds: new Set(classSections.map((s: any) => String(s.id))) };
};

const pickHouseName = (
  ctx: { houses: { name: string; classes: string[]; sections: string[] }[]; classSectionIds: Set<string> },
  classId: string,
  sectionId?: string | null
): string => {
  if (sectionId) {
    const bySection = ctx.houses.find((h) => (h.sections || []).map(String).includes(String(sectionId)));
    if (bySection) return bySection.name;
  }
  const byClass = ctx.houses.find(
    (h) =>
      (h.classes || []).map(String).includes(String(classId)) &&
      !(h.sections || []).some((s) => ctx.classSectionIds.has(String(s)))
  );
  return byClass?.name || "";
};

export const getConsolidatedReportService = async (
  studentId: string,
  academicYearId: string,
  classId: string,
  tenantId: string,
  scope: "half-yearly" | "full" = "full"
) => {
  // 1. Get tenant info
  const tenant = await prisma.tenant.findUnique({
    where: { id: tenantId },
    select: { name: true, address: true, logoUrl: true, phone: true, affiliationNo: true },
  });
  if (!tenant) throw new Error("Tenant not found");

  // 2. Get student
  const student = await prisma.student.findFirst({
    where: { id: studentId, isDeleted: false },
  });
  if (!student) throw new Error("Student not found");

  // 3. Get academic year
  const academicYear = await prisma.academicYear.findFirst({
    where: { id: academicYearId, tenantId, isDeleted: false },
  });
  if (!academicYear) throw new Error("Academic year not found");

  // 4. Get class name
  const classInfo = await prisma.class.findFirst({
    where: { id: classId },
  });

  // ✅ 4.5 Get enrollment for rollNo & section
  const enrollment = await prisma.enrollment.findFirst({
    where: {
      studentId,
      classId,
      academicYearId,
      tenantId,
      isDeleted: false,
    },
  });

  // ✅ Get section name
  let sectionName = "";
  if (enrollment?.sectionId) {
    const section = await prisma.section.findFirst({
      where: { id: enrollment.sectionId },
    });
    sectionName = section?.name || "";
  }

  // 4.6 House (section-wise, falls back to whole class)
  const houseName = pickHouseName(await loadHouseContext(tenantId, classId), classId, enrollment?.sectionId);

  // 5. Get all exams for this class + academic year
  let exams = await prisma.exam.findMany({
    where: {
      classId,
      academicYearId,
  
  
      tenantId,
      isDeleted: false,
    },
    orderBy: { createdAt: "asc" },
  });

  // Half Yearly scope = every FA term + ONLY the first SA/half-yearly term
  // (e.g. FA1, FA2, SA1) — never SA2 onward, which belongs to the Annual/
  // Full report. "full" scope (Annual/Consolidated) keeps every term.
  if (scope === "half-yearly") {
    // IMPORTANT: this must walk exams in their true CHRONOLOGICAL order
    // (by exam date), not "all FAs grouped before all SAs" — otherwise a
    // later FA (e.g. FA3, held after SA1) wrongly gets pulled into Half
    // Yearly just because its name starts with "FA". The academic
    // calendar is FA1 → FA2 → SA1 → FA3 → FA4 → SA2, so Half Yearly must
    // stop as soon as it reaches the first SA/term-type exam — anything
    // after that (FA3 included) belongs to the second half / Annual only.
    const isSaName = (name?: string | null): boolean => {
      const n = (name || "").toUpperCase().replace(/[^A-Z0-9]/g, "");
      return /^SA\d+/.test(n);
    };
    const chronological = [...exams].sort((a: any, b: any) => {
      const da = a.startDate ? new Date(a.startDate).getTime() : new Date(a.createdAt).getTime();
      const db = b.startDate ? new Date(b.startDate).getTime() : new Date(b.createdAt).getTime();
      return da - db;
    });
    const firstSaIndex = chronological.findIndex((e: any) => isSaName(e.name));
    const cutoffIndex = firstSaIndex === -1 ? chronological.length - 1 : firstSaIndex;
    const halfYearlyIds = new Set(chronological.slice(0, cutoffIndex + 1).map((e: any) => e.id));
    exams = exams.filter((e: any) => halfYearlyIds.has(e.id));
  }

  if (!exams || exams.length === 0) {
    throw new Error("No exams found for this class and academic year");
  }

  // Life skills template is per exam: pick the first exam of this class+session
  // that has a template; else fall back to the first exam.
  const templateRows = await prisma.reportCardTemplate.findMany({
    where: { tenantId, examId: { in: exams.map((e: any) => e.id) } },
    select: { examId: true },
  });
  const printExamId: string =
    (templateRows[0] && templateRows[0].examId) || exams[0].id;

  // Order exams in the natural academic sequence: FA1, FA2, FA3, FA4, SA1, SA2
  // (then anything else by name). We derive a sort key from the exam name so
  // the consolidated report always shows FAs before SAs, in numeric order —
  // regardless of the order the exams were created in.
  const examOrderKey = (name?: string | null): number => {
    const n = (name || "").toUpperCase().replace(/[^A-Z0-9]/g, "");
    const m = n.match(/^(FA|SA)(\d+)/);
    if (m) {
      const base = m[1] === "FA" ? 0 : 100; // FAs first, then SAs
      return base + Number(m[2] || 0);
    }
    return 1000; // unknown names go last
  };
  exams.sort((a, b) => examOrderKey(a.name) - examOrderKey(b.name));
  // Admin-set order (via "Reorder Terms") always wins over the automatic
  // name-based guess above; exams nobody has reordered yet (sortOrder 0,
  // the default) simply keep that automatic order relative to each other.
  exams.sort((a: any, b: any) => {
    if ((a.sortOrder || 0) !== (b.sortOrder || 0)) return (a.sortOrder || 0) - (b.sortOrder || 0);
    return examOrderKey(a.name) - examOrderKey(b.name);
  });

  // Marking schemes (Masters) — used to resolve a sensible per-exam max mark
  // when an exam/subject has no explicit ExamSubject config (which otherwise
  // leaves maxMarks = 0 and makes grades impossible to compute).
  const markingSchemes = await prisma.markingScheme.findMany({
    where: { tenantId, isActive: true },
  });
  const normalizeName = (v?: string | null) =>
    (v || "").toLowerCase().replace(/[^a-z0-9]/g, "");
  const schemeMaxForExam = (examName?: string | null): number => {
    const key = normalizeName(examName);
    const ms =
      markingSchemes.find((s: any) => normalizeName(s.name) === key) ||
      markingSchemes.find((s: any) => key && normalizeName(s.name).includes(key));
    return ms ? Number(ms.maxMarks) : 0;
  };

  // 6. Get grade settings
  //    Default (tenant-wide) scale used for cross-exam totals/overall grade.
  const defaultGradeScale = await prisma.gradeSetting.findMany({
    // Match both null examId and legacy rows where the field is absent.
    where: { tenantId, isDeleted: false, OR: [{ examId: null }, { examId: { isSet: false } }] },
    orderBy: { minPercent: "desc" },
  });
  //    All per-exam scales for this tenant, grouped by examId. Each exam
  //    uses its own scale when present, else falls back to the default.
  const examScaleRows = await prisma.gradeSetting.findMany({
    where: { tenantId, examId: { not: null }, isDeleted: false },
    orderBy: { minPercent: "desc" },
  });
  const examScaleMap: Record<string, typeof defaultGradeScale> = {};
  examScaleRows.forEach((row: any) => {
    if (!examScaleMap[row.examId]) examScaleMap[row.examId] = [] as any;
    examScaleMap[row.examId].push(row);
  });
  // Any configured scale (per-exam or default) — used as a last-resort fallback
  // so an exam without its own scale and with no default still gets grades.
  // Grade bands are percentage-based, so any user-configured scale is valid
  // across FA (max 20) and SA (max 60) exams alike. Nothing is hardcoded.
  const anyConfiguredScale =
    defaultGradeScale.length > 0
      ? defaultGradeScale
      : (examScaleRows.length > 0 ? examScaleRows : []);
  const scaleForExam = (eId: string) => {
    if (examScaleMap[eId]?.length) return examScaleMap[eId];      // 1. own scale
    if (defaultGradeScale.length) return defaultGradeScale;        // 2. default
    return anyConfiguredScale;                                     // 3. any scale
  };

  // 7. Get exam subjects for each exam + all marks for this student
  const examIds = exams.map((e) => e.id);

  let allExamSubjects = await prisma.examSubject.findMany({
    where: { examId: { in: examIds }, tenantId, isDeleted: false },
  });

  // Same fallback as generateResultService / getReportCardService: any exam
  // in this list with ZERO ExamSubject rows (subjects were never explicitly
  // added, but marks were entered via Marks Entry) gets a virtual subject
  // list built from this class's subjects + the matching Marking Scheme —
  // otherwise that exam contributes nothing to the consolidated report.
  const examIdsWithSubjects = new Set(allExamSubjects.map((es: any) => es.examId));
  const examsMissingSubjects = exams.filter((e: any) => !examIdsWithSubjects.has(e.id));
  if (examsMissingSubjects.length > 0) {
    const classSubjects = await prisma.subject.findMany({
      where: { classId, academicYearId, tenantId, isDeleted: false },
    });
    const fallbackRows: any[] = [];
    for (const e of examsMissingSubjects) {
      const fbMax = schemeMaxForExam(e.name) || 100;
      for (const s of classSubjects) {
        fallbackRows.push({ examId: e.id, subjectId: s.id, maxMarks: fbMax, passingMarks: Math.round(fbMax * 0.33) });
      }
    }
    allExamSubjects = [...allExamSubjects, ...fallbackRows];
  }

  // Exclude subjects that have since been soft-deleted in Subject Master.
  // MarksEntry history is untouched, but a deleted subject must no longer
  // appear on the consolidated report or count toward totals/rank.
  {
    const activeSubjectRows = await prisma.subject.findMany({
      where: { id: { in: [...new Set(allExamSubjects.map((es: any) => es.subjectId))] }, isDeleted: false },
      select: { id: true },
    });
    const activeSubjectIds = new Set(activeSubjectRows.map((s) => s.id));
    allExamSubjects = allExamSubjects.filter((es: any) => activeSubjectIds.has(es.subjectId));
  }

  const allMarks = await prisma.marksEntry.findMany({
    where: {
      studentId,
      examId: { in: examIds },
      tenantId,
      isDeleted: false,
    },
  });

  // 8. Get all subject names
  const allSubjectIds = [...new Set(allExamSubjects.map((es) => es.subjectId))];
  let allSubjects = await prisma.subject.findMany({
    where: { id: { in: allSubjectIds }, isDeleted: false },
  });
  // Admin-set order (via "Reorder Subjects" in Subject Master) decides the
  // row order on the consolidated report. Subjects nobody has reordered yet
  // (sortOrder 0, the default) keep their original creation order.
  allSubjects = [...allSubjects].sort((a: any, b: any) => {
    if ((a.sortOrder || 0) !== (b.sortOrder || 0)) return (a.sortOrder || 0) - (b.sortOrder || 0);
    return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
  });
  const orderedSubjectIds = allSubjects.map((s) => s.id);

  // 9. Build exam info with maxMarks per exam (sum of all subjects)
  const examInfo = exams.map((exam) => {
    const subjects = allExamSubjects.filter((es) => es.examId === exam.id);
    // Fall back to the marking scheme max × subject count when no per-subject
    // config exists, so the header still shows a real max instead of 0.
    const schemeMax = schemeMaxForExam(exam.name);
    const totalMax = subjects.length
      ? subjects.reduce((sum, s) => sum + (s.maxMarks || schemeMax), 0)
      : 0;
    // Per-exam obtained total (this student) and the overall grade for the exam
    // — so the Total Marks row can show a grade per exam instead of a blank.
    let examObtained = 0;
    let examMaxForStudent = 0;
    allSubjectIds.forEach((subjectId) => {
      const es = allExamSubjects.find((x) => x.examId === exam.id && x.subjectId === subjectId);
      const mk = allMarks.find((m) => m.examId === exam.id && m.subjectId === subjectId);
      const mx = es?.maxMarks || schemeMax || 0;
      examMaxForStudent += mx;
      if (mk && !mk.isAbsent && mk.marksObtained !== null) examObtained += mk.marksObtained;
    });
    const examPct = examMaxForStudent > 0 ? (examObtained / examMaxForStudent) * 100 : 0;
    const examGrade = calculateGrade(examPct, scaleForExam(exam.id), anyConfiguredScale);
    return {
      id: exam.id,
      name: exam.name,
      type: exam.type,
      totalMaxMarks: totalMax,
      obtainedMarks: examObtained,
      percentage: Math.round(examPct * 100) / 100,
      grade: examGrade,
    };
  });

  // 10. Build subjects array — each subject × each exam
  const subjectsReport = orderedSubjectIds.map((subjectId) => {
    const subjectInfo = allSubjects.find((s) => s.id === subjectId);
    const subjectName = subjectInfo?.name || "Unknown";

    // For each exam, get marks + grade
    const examMarks = exams.map((exam) => {
      const examSubject = allExamSubjects.find(
        (es) => es.examId === exam.id && es.subjectId === subjectId
      );
      const markEntry = allMarks.find(
        (m) => m.examId === exam.id && m.subjectId === subjectId
      );

      // Use explicit ExamSubject config; fall back to the exam's marking scheme
      // (Masters) so FA/SA exams without per-subject config still get a max.
      const maxMarks = examSubject?.maxMarks || schemeMaxForExam(exam.name) || 0;
      const marksObtained = markEntry?.marksObtained ?? null;
      const isAbsent = markEntry?.isAbsent || false;

      // Calculate grade for this subject in this exam
      let grade: string | null = null;
      if (marksObtained !== null && maxMarks > 0 && !isAbsent) {
        const percent = (marksObtained / maxMarks) * 100;
        // Use this exam's own scale when configured. If that scale has a gap
        // for this percentage (e.g. a per-exam scale defined in raw marks that
        // doesn't cover the percentage), fall back to any configured
        // percentage-based scale so a grade is still produced.
        grade = calculateGrade(percent, scaleForExam(exam.id), anyConfiguredScale);
      }

      return {
        examId: exam.id,
        marks: marksObtained,
        maxMarks,
        grade,
        isAbsent,
      };
    });

    // Calculate total for this subject across all exams
    let totalMarks = 0;
    let totalMaxMarks = 0;
    examMarks.forEach((em) => {
      if (em.marks !== null && !em.isAbsent) {
        totalMarks += em.marks;
      }
      totalMaxMarks += em.maxMarks;
    });

    const percentage = totalMaxMarks > 0 ? (totalMarks / totalMaxMarks) * 100 : 0;
    // Subject total spans multiple exams → use the default tenant scale.
    const finalGrade = calculateGrade(percentage, anyConfiguredScale);

    return {
      subjectName,
      examMarks,
      totalMarks,
      totalMaxMarks,
      percentage: Math.round(percentage * 100) / 100,
      finalGrade,
    };
  });

  // 11. Grand total
  const grandTotalMarks = subjectsReport.reduce((sum, s) => sum + s.totalMarks, 0);
  const grandTotalMaxMarks = subjectsReport.reduce((sum, s) => sum + s.totalMaxMarks, 0);
  const overallPercentage = grandTotalMaxMarks > 0
    ? Math.round((grandTotalMarks / grandTotalMaxMarks) * 100 * 100) / 100
    : 0;
  // Overall grade spans all exams → use the default tenant scale.
  const overallGrade = calculateGrade(overallPercentage, anyConfiguredScale);

  // 12. Calculate rank (compare with all students in the class)
  const enrollments = await prisma.enrollment.findMany({
    where: { classId, academicYearId, tenantId, status: "active", isDeleted: false },
  });
  const classStudentIds = enrollments.map((e) => e.studentId);

  const allStudentMarks = await prisma.marksEntry.findMany({
    where: {
      studentId: { in: classStudentIds },
      examId: { in: examIds },
      tenantId,
      isDeleted: false,
    },
  });

  // Calculate percentage for each student
  const studentPercentages: { studentId: string; percentage: number }[] = [];
  for (const sId of classStudentIds) {
    const studentMarks = allStudentMarks.filter((m) => m.studentId === sId);
    const sTotalObtained = studentMarks.reduce((sum, m) => sum + m.marksObtained, 0);

    let sTotalMax = 0;
    for (const exam of exams) {
      const examSubs = allExamSubjects.filter((es) => es.examId === exam.id);
      sTotalMax += examSubs.reduce((sum, es) => sum + es.maxMarks, 0);
    }

    const sPercent = sTotalMax > 0 ? (sTotalObtained / sTotalMax) * 100 : 0;
    studentPercentages.push({ studentId: sId, percentage: sPercent });
  }

  studentPercentages.sort((a, b) => b.percentage - a.percentage);
  const rank = studentPercentages.findIndex((sp) => sp.studentId === studentId) + 1;

  // 13. Return response
  return {
    tenant: {
      name: tenant.name,
      address: tenant.address,
      logoUrl: tenant.logoUrl,
      phone: tenant.phone,
      affiliationNo: tenant.affiliationNo || "",
    },
    student: {
      name: formatStudentName(student.firstName, student.lastName),
      admissionNo: student.admissionNo,
      className: classInfo?.name || "",
      fatherName: student.fatherName,
      motherName: student.motherName || "",         // ✅ NEW
      dob: student.dob                              // ✅ NEW
        ? new Date(student.dob).toLocaleDateString("en-IN")
        : "",
      rollNo: student.rollNumber || "",             // ✅ NEW
      section: sectionName,                         // ✅ NEW
      photoUrl: student.photoUrl || "",             // ✅ NEW
      house: houseName,
    },
    academicYear: academicYear.name,
    reportScope: scope,
    reportTitle: scope === "half-yearly" ? "Progress Report (Half Yearly)" : "Progress Report (Annual)",
    exams: examInfo,
    subjects: subjectsReport,
    grandTotal: {
      totalMarks: grandTotalMarks,
      totalMaxMarks: grandTotalMaxMarks,
      percentage: overallPercentage,
      grade: overallGrade,
      rank,
    },
    ...(await getReportCardPrintExtrasService(
      studentId,
      printExamId,
      academicYearId,
      tenantId
    )),
  };
};



// ─────────────────────────────────────────────────────
// 13.5. BULK CONSOLIDATED REPORT CARDS (same exact output shape as
//        getConsolidatedReportService, for MANY students at once) — used
//        by the "Bulk Print" screen so it shows the SAME
//        Half-Yearly/Full-Year, With/Without-Grade report that the single
//        student "Annual/Half Yearly Report Card" button opens, instead of
//        the old one-exam-only flat template.
//
//        This reuses getConsolidatedReportService AS-IS for each student
//        (same scope filtering, grade-scale resolution, rank calculation,
//        subject ordering — all already correct and tested there), just
//        wrapped so the frontend makes ONE request instead of N. A student
//        whose report fails to build (e.g. no enrollment) is skipped rather
//        than failing the whole batch.
// ─────────────────────────────────────────────────────
export const getBulkConsolidatedReportsService = async (
  studentIds: string[],
  academicYearId: string,
  classId: string,
  tenantId: string,
  scope: "half-yearly" | "full" = "full"
) => {
  // Performance (real fix, not just concurrency): getConsolidatedReportService
  // re-fetches a long list of CLASS-LEVEL data (tenant, academic year, class,
  // exams, marking schemes, grade scales, exam subjects, subject ordering) and
  // a CLASS-WIDE rank calculation (every enrolled student's marks) FRESH on
  // every single call — identical results every time for every student in
  // the same class+exam. Calling it once per student (even in parallel
  // batches) still repeats all of that class-wide work N times. Here, every
  // one of those class-level queries runs exactly ONCE no matter how many
  // students are requested, and all per-student data (students, sections,
  // marks, life skills, health) is fetched in ONE batched query each
  // (`in: [...]`) instead of one query per student. Every student's report
  // is then built in memory from that shared data — same algorithm, same
  // output shape, as getConsolidatedReportService — just without repeating
  // the same ~15 queries 81 times.

  // ── 1. Class/exam-level data — fetched ONCE ──────────────────────────
  const tenant = await prisma.tenant.findUnique({
    where: { id: tenantId },
    select: { name: true, address: true, logoUrl: true, phone: true, affiliationNo: true },
  });
  if (!tenant) throw new Error("Tenant not found");

  const academicYear = await prisma.academicYear.findFirst({
    where: { id: academicYearId, tenantId, isDeleted: false },
  });
  if (!academicYear) throw new Error("Academic year not found");

  const classInfo = await prisma.class.findFirst({ where: { id: classId } });

  // House context (House Master → Assigned Classes / Sections) — fetched ONCE
  const houseCtx = await loadHouseContext(tenantId, classId);

  let exams = await prisma.exam.findMany({
    where: { classId, academicYearId, tenantId, isDeleted: false },
    orderBy: { createdAt: "asc" },
  });

  if (scope === "half-yearly") {
    const isSaName = (name?: string | null): boolean => {
      const n = (name || "").toUpperCase().replace(/[^A-Z0-9]/g, "");
      return /^SA\d+/.test(n);
    };
    const chronological = [...exams].sort((a: any, b: any) => {
      const da = a.startDate ? new Date(a.startDate).getTime() : new Date(a.createdAt).getTime();
      const db = b.startDate ? new Date(b.startDate).getTime() : new Date(b.createdAt).getTime();
      return da - db;
    });
    const firstSaIndex = chronological.findIndex((e: any) => isSaName(e.name));
    const cutoffIndex = firstSaIndex === -1 ? chronological.length - 1 : firstSaIndex;
    const halfYearlyIds = new Set(chronological.slice(0, cutoffIndex + 1).map((e: any) => e.id));
    exams = exams.filter((e: any) => halfYearlyIds.has(e.id));
  }

  if (!exams || exams.length === 0) {
    throw new Error("No exams found for this class and academic year");
  }

  const templateRows = await prisma.reportCardTemplate.findMany({
    where: { tenantId, examId: { in: exams.map((e: any) => e.id) } },
    select: { examId: true },
  });
  const printExamId: string = (templateRows[0] && templateRows[0].examId) || exams[0].id;

  const examOrderKey = (name?: string | null): number => {
    const n = (name || "").toUpperCase().replace(/[^A-Z0-9]/g, "");
    const m = n.match(/^(FA|SA)(\d+)/);
    if (m) return (m[1] === "FA" ? 0 : 100) + Number(m[2] || 0);
    return 1000;
  };
  exams.sort((a: any, b: any) => examOrderKey(a.name) - examOrderKey(b.name));
  exams.sort((a: any, b: any) => {
    if ((a.sortOrder || 0) !== (b.sortOrder || 0)) return (a.sortOrder || 0) - (b.sortOrder || 0);
    return examOrderKey(a.name) - examOrderKey(b.name);
  });

  const markingSchemes = await prisma.markingScheme.findMany({ where: { tenantId, isActive: true } });
  const normalizeName = (v?: string | null) => (v || "").toLowerCase().replace(/[^a-z0-9]/g, "");
  const schemeMaxForExam = (examName?: string | null): number => {
    const key = normalizeName(examName);
    const ms =
      markingSchemes.find((s: any) => normalizeName(s.name) === key) ||
      markingSchemes.find((s: any) => key && normalizeName(s.name).includes(key));
    return ms ? Number(ms.maxMarks) : 0;
  };

  const defaultGradeScale = await prisma.gradeSetting.findMany({
    where: { tenantId, isDeleted: false, OR: [{ examId: null }, { examId: { isSet: false } }] },
    orderBy: { minPercent: "desc" },
  });
  const examScaleRows = await prisma.gradeSetting.findMany({
    where: { tenantId, examId: { not: null }, isDeleted: false },
    orderBy: { minPercent: "desc" },
  });
  const examScaleMap: Record<string, typeof defaultGradeScale> = {};
  examScaleRows.forEach((row: any) => {
    if (!examScaleMap[row.examId]) examScaleMap[row.examId] = [] as any;
    examScaleMap[row.examId].push(row);
  });
  const anyConfiguredScale =
    defaultGradeScale.length > 0 ? defaultGradeScale : (examScaleRows.length > 0 ? examScaleRows : []);
  const scaleForExam = (eId: string) => {
    if (examScaleMap[eId]?.length) return examScaleMap[eId];
    if (defaultGradeScale.length) return defaultGradeScale;
    return anyConfiguredScale;
  };

  const examIds = exams.map((e: any) => e.id);

  let allExamSubjects = await prisma.examSubject.findMany({
    where: { examId: { in: examIds }, tenantId, isDeleted: false },
    select: { examId: true, subjectId: true, maxMarks: true, passingMarks: true },
  });
  const examIdsWithSubjects = new Set(allExamSubjects.map((es: any) => es.examId));
  const examsMissingSubjects = exams.filter((e: any) => !examIdsWithSubjects.has(e.id));
  if (examsMissingSubjects.length > 0) {
    const classSubjects = await prisma.subject.findMany({
      where: { classId, academicYearId, tenantId, isDeleted: false },
    });
    const fallbackRows: any[] = [];
    for (const e of examsMissingSubjects) {
      const fbMax = schemeMaxForExam(e.name) || 100;
      for (const s of classSubjects) {
        fallbackRows.push({ examId: e.id, subjectId: s.id, maxMarks: fbMax, passingMarks: Math.round(fbMax * 0.33) });
      }
    }
    allExamSubjects = [...allExamSubjects, ...fallbackRows];
  }

  {
    const activeSubjectRows = await prisma.subject.findMany({
      where: { id: { in: [...new Set(allExamSubjects.map((es: any) => es.subjectId))] }, isDeleted: false },
      select: { id: true },
    });
    const activeSubjectIds = new Set(activeSubjectRows.map((s) => s.id));
    allExamSubjects = allExamSubjects.filter((es: any) => activeSubjectIds.has(es.subjectId));
  }

  const allSubjectIds = [...new Set(allExamSubjects.map((es: any) => es.subjectId))];
  let allSubjects = await prisma.subject.findMany({
    where: { id: { in: allSubjectIds }, isDeleted: false },
    select: { id: true, name: true, sortOrder: true, createdAt: true },
    select: { id: true, name: true, sortOrder: true, createdAt: true },
  });
  allSubjects = [...allSubjects].sort((a: any, b: any) => {
    if ((a.sortOrder || 0) !== (b.sortOrder || 0)) return (a.sortOrder || 0) - (b.sortOrder || 0);
    return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
  });
  const orderedSubjectIds = allSubjects.map((s: any) => s.id);

  // Rank's class-wide max (identical for every student within this exam
  // set) — computed once instead of inside a per-student loop.
  let classTotalMaxForRank = 0;
  for (const exam of exams) {
    const examSubs = allExamSubjects.filter((es: any) => es.examId === exam.id);
    classTotalMaxForRank += examSubs.reduce((sum: number, es: any) => sum + es.maxMarks, 0);
  }

  // ── 2. Rank-related, class-wide data — fetched ONCE ──────────────────
  const enrollments = await prisma.enrollment.findMany({
    where: { classId, academicYearId, tenantId, status: "active", isDeleted: false },
    select: { studentId: true, sectionId: true },
  });
  const classStudentIds = enrollments.map((e: any) => e.studentId);
  const enrollmentByStudent = new Map(enrollments.map((e: any) => [e.studentId, e]));

  // Union with the requested students (covers a requested student who may
  // not be an "active" enrollment, same safety net the single-student
  // version effectively gets by querying marks for that exact studentId).
  const allRelevantStudentIds = [...new Set([...classStudentIds, ...studentIds])];

  const allStudentMarks = await prisma.marksEntry.findMany({
    where: { studentId: { in: allRelevantStudentIds }, examId: { in: examIds }, tenantId, isDeleted: false },
    // This is the single heaviest query in bulk mode (class-wide marks
    // across every exam in scope). Projecting only the fields actually
    // used below cuts the amount of data MongoDB has to serialize and
    // send back, instead of every scalar field on the document.
    select: { studentId: true, examId: true, subjectId: true, marksObtained: true, isAbsent: true },
  });
  const marksByStudent = new Map<string, typeof allStudentMarks>();
  allStudentMarks.forEach((m: any) => {
    if (!marksByStudent.has(m.studentId)) marksByStudent.set(m.studentId, []);
    marksByStudent.get(m.studentId)!.push(m);
  });

  const studentPercentages = classStudentIds.map((sId: string) => {
    const marks = marksByStudent.get(sId) || [];
    const sTotalObtained = marks.reduce((sum: number, m: any) => sum + m.marksObtained, 0);
    const sPercent = classTotalMaxForRank > 0 ? (sTotalObtained / classTotalMaxForRank) * 100 : 0;
    return { studentId: sId, percentage: sPercent };
  });
  studentPercentages.sort((a, b) => b.percentage - a.percentage);
  const rankByStudent = new Map(studentPercentages.map((sp, i) => [sp.studentId, i + 1]));

  // ── 3. Per-target-student data — each batched into ONE query ─────────
  const students = await prisma.student.findMany({
    where: { id: { in: studentIds }, isDeleted: false },
    select: {
      id: true, firstName: true, lastName: true, admissionNo: true,
      fatherName: true, motherName: true, dob: true, rollNumber: true, photoUrl: true,
    },
  });
  const studentById = new Map(students.map((s: any) => [s.id, s]));

  const sectionIds = [...new Set(enrollments.map((e: any) => e.sectionId).filter(Boolean))];
  const sections = sectionIds.length ? await prisma.section.findMany({ where: { id: { in: sectionIds } } }) : [];
  const sectionById = new Map(sections.map((s: any) => [s.id, s]));

  // Life Skills + Health print extras — same resolution as
  // getReportCardPrintExtrasService, but the exam/template/skill-master/
  // school-reopen lookups (identical for every student) run ONCE, and the
  // per-student rows (life skills, health) are fetched in one batched query.
  const examForExtras = await prisma.exam.findFirst({ where: { id: printExamId, tenantId, isDeleted: false } });

  // Class Teacher Evaluation's two term columns use the SAME shared
  // resolution as the single-student page and the printed report card —
  // fetched ONCE here and reused for every student in the batch.
  const bulkTermNames = await resolveReportCardTermNames(tenantId, academicYearId);
  const extrasTemplate = await prisma.reportCardTemplate.findFirst({
    where: { tenantId, examId: printExamId },
    include: { skills: { orderBy: { sortOrder: "asc" } } },
  });
  let skillNames: string[] = [];
  if (extrasTemplate?.skills?.length) {
    const masters = await prisma.reportCardSkillMaster.findMany({
      where: { tenantId, id: { in: extrasTemplate.skills.map((s: any) => s.skillId) } },
    });
    const byId = new Map(masters.map((m: any) => [m.id, m.name]));
    skillNames = extrasTemplate.skills.map((s: any) => byId.get(s.skillId)).filter(Boolean) as string[];
  } else if (examForExtras) {
    const masters = await prisma.reportCardSkillMaster.findMany({
      where: { tenantId, academicYearId: examForExtras.academicYearId, classId: examForExtras.classId, isActive: true },
      orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }],
    });
    skillNames = masters.map((m: any) => m.name);
  }

  const savedLifeSkills = await prisma.reportCardLifeSkill.findMany({
    where: { tenantId, studentId: { in: studentIds }, academicYearId },
  });
  const lifeSkillsByStudent = new Map<string, typeof savedLifeSkills>();
  savedLifeSkills.forEach((v: any) => {
    if (!lifeSkillsByStudent.has(v.studentId)) lifeSkillsByStudent.set(v.studentId, []);
    lifeSkillsByStudent.get(v.studentId)!.push(v);
  });

  const healthRowsAll = await prisma.reportCardHealth.findMany({
    where: { tenantId, studentId: { in: studentIds }, academicYearId },
  });
  const healthByStudent = new Map(healthRowsAll.map((h: any) => [h.studentId, h]));

  const schoolReopenMaster = examForExtras
    ? await prisma.schoolReopenMaster.findFirst({
        where: { tenantId, academicYearId: examForExtras.academicYearId, classId: examForExtras.classId, isActive: true },
      })
    : null;

  // ── 4. Build each student's report in memory — zero DB calls here ────
  const results: any[] = [];
  for (const studentId of studentIds) {
    try {
      const student = studentById.get(studentId);
      if (!student) continue;

      const enrollment = enrollmentByStudent.get(studentId);
      const sectionName = enrollment?.sectionId ? (sectionById.get(enrollment.sectionId)?.name || "") : "";
      const allMarks = marksByStudent.get(studentId) || [];

      const examInfo = exams.map((exam: any) => {
        const subjectsForExam = allExamSubjects.filter((es: any) => es.examId === exam.id);
        const schemeMax = schemeMaxForExam(exam.name);
        const totalMax = subjectsForExam.length
          ? subjectsForExam.reduce((sum: number, s: any) => sum + (s.maxMarks || schemeMax), 0)
          : 0;
        let examObtained = 0;
        let examMaxForStudent = 0;
        allSubjectIds.forEach((subjectId: any) => {
          const es = allExamSubjects.find((x: any) => x.examId === exam.id && x.subjectId === subjectId);
          const mk = allMarks.find((m: any) => m.examId === exam.id && m.subjectId === subjectId);
          const mx = es?.maxMarks || schemeMax || 0;
          examMaxForStudent += mx;
          if (mk && !mk.isAbsent && mk.marksObtained !== null) examObtained += mk.marksObtained;
        });
        const examPct = examMaxForStudent > 0 ? (examObtained / examMaxForStudent) * 100 : 0;
        const examGrade = calculateGrade(examPct, scaleForExam(exam.id), anyConfiguredScale);
        return {
          id: exam.id,
          name: exam.name,
          type: exam.type,
          totalMaxMarks: totalMax,
          obtainedMarks: examObtained,
          percentage: Math.round(examPct * 100) / 100,
          grade: examGrade,
        };
      });

      const subjectsReport = orderedSubjectIds.map((subjectId: any) => {
        const subjectInfo = allSubjects.find((s: any) => s.id === subjectId);
        const subjectName = subjectInfo?.name || "Unknown";
        const examMarks = exams.map((exam: any) => {
          const examSubject = allExamSubjects.find((es: any) => es.examId === exam.id && es.subjectId === subjectId);
          const markEntry = allMarks.find((m: any) => m.examId === exam.id && m.subjectId === subjectId);
          const maxMarks = examSubject?.maxMarks || schemeMaxForExam(exam.name) || 0;
          const marksObtained = markEntry?.marksObtained ?? null;
          const isAbsent = markEntry?.isAbsent || false;
          let grade: string | null = null;
          if (marksObtained !== null && maxMarks > 0 && !isAbsent) {
            const percent = (marksObtained / maxMarks) * 100;
            grade = calculateGrade(percent, scaleForExam(exam.id), anyConfiguredScale);
          }
          return { examId: exam.id, marks: marksObtained, maxMarks, grade, isAbsent };
        });
        let totalMarks = 0;
        let totalMaxMarks = 0;
        examMarks.forEach((em: any) => {
          if (em.marks !== null && !em.isAbsent) totalMarks += em.marks;
          totalMaxMarks += em.maxMarks;
        });
        const percentage = totalMaxMarks > 0 ? (totalMarks / totalMaxMarks) * 100 : 0;
        const finalGrade = calculateGrade(percentage, anyConfiguredScale);
        return { subjectName, examMarks, totalMarks, totalMaxMarks, percentage: Math.round(percentage * 100) / 100, finalGrade };
      });

      const grandTotalMarks = subjectsReport.reduce((sum, s) => sum + s.totalMarks, 0);
      const grandTotalMaxMarks = subjectsReport.reduce((sum, s) => sum + s.totalMaxMarks, 0);
      const overallPercentage = grandTotalMaxMarks > 0 ? Math.round((grandTotalMarks / grandTotalMaxMarks) * 100 * 100) / 100 : 0;
      const overallGrade = calculateGrade(overallPercentage, anyConfiguredScale);
      const rank = rankByStudent.get(studentId) || 0;

      const skillValueBySkill = new Map((lifeSkillsByStudent.get(studentId) || []).map((v: any) => [v.skillName, v]));
      const lifeSkills = skillNames.map((name) => ({
        skillName: name,
        term1Value: (skillValueBySkill.get(name) as any)?.term1Value || "",
        term2Value: (skillValueBySkill.get(name) as any)?.term2Value || "",
      }));
      const healthRow: any = healthByStudent.get(studentId);

      results.push({
        tenant: { name: tenant.name, address: tenant.address, logoUrl: tenant.logoUrl, phone: tenant.phone, affiliationNo: tenant.affiliationNo || "" },
        student: {
          name: formatStudentName(student.firstName, student.lastName),
          admissionNo: student.admissionNo,
          className: classInfo?.name || "",
          fatherName: student.fatherName,
          motherName: student.motherName || "",
          dob: student.dob ? new Date(student.dob).toLocaleDateString("en-IN") : "",
          rollNo: student.rollNumber || "",
          section: sectionName,
          photoUrl: student.photoUrl || "",
          house: pickHouseName(houseCtx, classId, enrollment?.sectionId),
        },
        academicYear: academicYear.name,
        reportScope: scope,
        reportTitle: scope === "half-yearly" ? "Progress Report (Half Yearly)" : "Progress Report (Annual)",
        exams: examInfo,
        subjects: subjectsReport,
        grandTotal: { totalMarks: grandTotalMarks, totalMaxMarks: grandTotalMaxMarks, percentage: overallPercentage, grade: overallGrade, rank },
        lifeSkills,
        termNames: bulkTermNames,
        health: {
          height: healthRow?.height || "",
          weight: healthRow?.weight || "",
          bloodGroup: healthRow?.bloodGroup || "",
          dentalHygiene: healthRow?.dentalHygiene || "",
          passedPromotedToClass: healthRow?.passedPromotedToClass || "",
          schoolReopen: schoolReopenMaster?.name || healthRow?.schoolReopen || "",
          totalWorkingDays: healthRow?.totalWorkingDays || "",
          totalPresents: healthRow?.totalPresents || "",
          classTeacherRemark: healthRow?.classTeacherRemark || "",
        },
      });
    } catch (err: any) {
      console.error(`Bulk consolidated report skipped for student ${studentId}:`, err?.message || err);
    }
  }
  return results;
};

// ═══════════════════════════════════════════════════════════════
// ========= NEW FEATURES (ADDED — original code above) =========
// ═══════════════════════════════════════════════════════════════

import {
  ExamScheduleInput,
  UpdateExamScheduleInput,
  SeatingInput,
  AdmitCardInput,
  QuestionPaperInput,
  InvigilatorInput,
} from "./exam.types";

// ─────────────────────────────────────────────────────
// 14. CREATE EXAM SCHEDULE
// ─────────────────────────────────────────────────────
export const createExamScheduleService = async (
  data: ExamScheduleInput,
  tenantId: string
) => {
  // Resolve subjectId — either from data.subjectId or by finding/creating from subjectName
  let subjectId = data.subjectId;
  if (!subjectId && (data as any).subjectName) {
    // Find the exam to get classId
    const exam = await prisma.exam.findFirst({ where: { id: data.examId, tenantId } });
    if (!exam) throw new Error("Exam not found");

    let subject = await prisma.subject.findFirst({
      where: { name: (data as any).subjectName, classId: exam.classId, tenantId },
    });
    if (!subject) {
      subject = await prisma.subject.create({
        data: {
          name: (data as any).subjectName,
          classId: exam.classId,
          academicYearId: exam.academicYearId,
          tenantId,
        },
      });
    }
    subjectId = subject.id;
  }

  return prisma.examSchedule.create({
    data: {
      examId: data.examId,
      subjectId: subjectId!,
      tenantId,
      examDate: new Date(data.examDate),
      startTime: data.startTime || "",
      endTime: data.endTime || "",
      roomId: data.roomId || await (async () => {
        // Get or create a default room for this tenant
        let defaultRoom = await prisma.examRoom.findFirst({ where: { tenantId, name: "Default" } });
        if (!defaultRoom) {
          defaultRoom = await prisma.examRoom.create({
            data: { name: "Default", capacity: 100, tenantId },
          });
        }
        return defaultRoom.id;
      })(),
      isDeleted: false,
    },
  });
};

// ─────────────────────────────────────────────────────
// 15. GET EXAM SCHEDULE
// ─────────────────────────────────────────────────────
export const getExamScheduleService = async (
  examId: string,
  tenantId: string
) => {
  const schedules = await prisma.examSchedule.findMany({
    where: { examId, tenantId, isDeleted: false },
    orderBy: { examDate: "asc" },
  });

  const subjectIds = [...new Set(schedules.map((s) => s.subjectId))];
  const roomIds = [...new Set(schedules.map((s) => s.roomId).filter(Boolean))];

  const [subjects, rooms] = await Promise.all([
    subjectIds.length > 0 ? prisma.subject.findMany({ where: { id: { in: subjectIds } } }) : [],
    roomIds.length > 0 ? prisma.examRoom.findMany({ where: { id: { in: roomIds } } }) : [],
  ]);

  return schedules.map((sch) => {
    const sub = subjects.find((s: any) => s.id === sch.subjectId);
    const room = rooms.find((r: any) => r.id === sch.roomId);
    return {
      ...sch,
      subjectName: (sub as any)?.name || "Unknown",
      roomName: (room as any)?.name || "Unknown",
      roomCapacity: (room as any)?.capacity || 0,
    };
  });
};

// ─────────────────────────────────────────────────────
// 16. UPDATE EXAM SCHEDULE
// ─────────────────────────────────────────────────────
export const updateExamScheduleService = async (
  scheduleId: string,
  data: UpdateExamScheduleInput,
  tenantId: string
) => {
  return prisma.examSchedule.update({
    where: { id: scheduleId },
    data: {
      ...(data.examDate && { examDate: new Date(data.examDate) }),
      ...(data.startTime && { startTime: data.startTime }),
      ...(data.endTime && { endTime: data.endTime }),
      ...(data.roomId && { roomId: data.roomId }),
    },
  });
};

// ─────────────────────────────────────────────────────
// 17. DELETE EXAM SCHEDULE (soft)
// ─────────────────────────────────────────────────────
export const deleteExamScheduleService = async (
  scheduleId: string,
  tenantId: string
) => {
  await prisma.examSchedule.update({
    where: { id: scheduleId },
    data: { isDeleted: true, deletedAt: new Date() },
  });
  return { message: "Schedule deleted successfully" };
};

// ─────────────────────────────────────────────────────
// 18. GENERATE SEATING ARRANGEMENT (Auto by room capacity)
// ─────────────────────────────────────────────────────
export const generateSeatingService = async (
  data: SeatingInput,
  tenantId: string
) => {
  const { examScheduleId, roomId } = data;

  const schedule = await prisma.examSchedule.findFirst({
    where: { id: examScheduleId, tenantId, isDeleted: false },
  });
  if (!schedule) throw new Error("Schedule not found");

  const room = await prisma.examRoom.findFirst({
    where: { id: roomId, tenantId, isDeleted: false },
  });
  if (!room) throw new Error("Room not found");

  const exam = await prisma.exam.findFirst({
    where: { id: schedule.examId, tenantId, isDeleted: false },
  });
  if (!exam) throw new Error("Exam not found");

  // Get students via enrollment
  const enrollmentWhere: any = {
    classId: exam.classId,
    academicYearId: exam.academicYearId,
    tenantId,
    status: "active",
    isDeleted: false,
  };
  if (exam.sectionId) enrollmentWhere.sectionId = exam.sectionId;

  const enrollments = await prisma.enrollment.findMany({ where: enrollmentWhere });
  const studentIds = enrollments.map((e: any) => e.studentId);

  const students = studentIds.length > 0
    ? await prisma.student.findMany({ where: { id: { in: studentIds }, isDeleted: false }, orderBy: { firstName: "asc" } })
    : [];

  if (students.length === 0) throw new Error("No students found");
  if (students.length > (room as any).capacity) {
    throw new Error(`Room capacity (${(room as any).capacity}) is less than students (${students.length})`);
  }

  // Soft delete old seating
  await prisma.seatingArrangement.updateMany({
    where: { examScheduleId, roomId, tenantId },
    data: { isDeleted: true },
  });

  // Auto assign: A1, A2, A3... B1, B2...
  const seatingData = students.map((student: any, index: number) => {
    const benchNum = Math.floor(index / SEATS_PER_BENCH) + 1;
    const seatPositions = ["L", "M", "R"];
    const seatPos = seatPositions[index % SEATS_PER_BENCH];
    return {
      examScheduleId,
      studentId: student.id,
      tenantId,
      seatNo: `B${benchNum}-${seatPos}`,
      roomId,
      isDeleted: false,
    };
  });

  await prisma.seatingArrangement.createMany({ data: seatingData });

  return {
    message: "Seating generated successfully",
    totalSeats: (room as any).capacity,
    assignedSeats: students.length,
    availableSeats: (room as any).capacity - students.length,
  };
};

// ─────────────────────────────────────────────────────
// 19. GET SEATING BY SCHEDULE
// ─────────────────────────────────────────────────────
export const getSeatingByScheduleService = async (
  scheduleId: string,
  tenantId: string
) => {
  const seatings = await prisma.seatingArrangement.findMany({
    where: { examScheduleId: scheduleId, tenantId, isDeleted: false },
    orderBy: { seatNo: "asc" },
  });

  const studentIds = [...new Set(seatings.map((s: any) => s.studentId))];
  const students = studentIds.length > 0
    ? await prisma.student.findMany({ where: { id: { in: studentIds } } })
    : [];

  // Get enrollments (filter by academicYear to avoid duplicates from old years)
  const enrollments = studentIds.length > 0
    ? await prisma.enrollment.findMany({
        where: { studentId: { in: studentIds }, tenantId, isDeleted: false, status: "active" },
      })
    : [];

  // Class names
  const classIds = [...new Set(enrollments.map((e: any) => e.classId))];
  const classesData = classIds.length > 0
    ? await prisma.class.findMany({ where: { id: { in: classIds } } })
    : [];
  const classNameMap: Record<string, string> = {};
  for (const c of classesData as any[]) {
    classNameMap[c.id] = c.name;
  }

  // Map studentId -> classId (first active enrollment wins)
  const studentClassMap: Record<string, string> = {};
  for (const e of enrollments as any[]) {
    if (!studentClassMap[e.studentId]) {
      studentClassMap[e.studentId] = e.classId;
    }
  }

  // Sections
  const sectionIds = [...new Set(enrollments.map((e: any) => e.sectionId).filter(Boolean))];
  const sectionsData = sectionIds.length > 0
    ? await prisma.section.findMany({ where: { id: { in: sectionIds } } })
    : [];
  const sectionNameMap: Record<string, string> = {};
  for (const s of sectionsData as any[]) {
    sectionNameMap[s.id] = s.name;
  }
  const studentSectionMap: Record<string, string> = {};
  for (const e of enrollments as any[]) {
    if (e.sectionId && !studentSectionMap[e.studentId]) {
      studentSectionMap[e.studentId] = e.sectionId;
    }
  }

  // Get all rooms used
  const roomIds = [...new Set(seatings.map((s: any) => s.roomId))];
  const rooms = roomIds.length > 0
    ? await prisma.examRoom.findMany({ where: { id: { in: roomIds } } })
    : [];
  const roomNameMap: Record<string, string> = {};
  for (const r of rooms as any[]) {
    roomNameMap[r.id] = r.name;
  }

  // Build seats array with room info
  const seats = seatings.map((seat: any) => {
    const student = students.find((s: any) => s.id === seat.studentId);
    const classId = studentClassMap[seat.studentId] || "";
    const sectionId = studentSectionMap[seat.studentId] || "";
    return {
      seatNumber: seat.seatNo,
      studentId: seat.studentId,
      studentName: student ? formatStudentName((student as any).firstName, (student as any).lastName) : "",
      fatherName: (student as any)?.fatherName || "",
      roomId: seat.roomId,
      roomName: roomNameMap[seat.roomId] || "",
      rollNo: (student as any)?.rollNumber || (student as any)?.admissionNo || "",
      className: classNameMap[classId] || "",
      sectionName: sectionNameMap[sectionId] || "",
      assigned: true,
    };
  });

  return {
    rooms: rooms.map((r: any) => ({ id: r.id, name: r.name })),
    totalAssigned: seatings.length,
    roomCount: roomIds.length,
    seats,
  };
};

// ─────────────────────────────────────────────────────
// 20. GENERATE ADMIT CARDS (Bulk)
// ─────────────────────────────────────────────────────
export const generateAdmitCardsService = async (
  data: AdmitCardInput,
  tenantId: string
) => {
  const exam = await prisma.exam.findFirst({
    where: { id: data.examId, tenantId, isDeleted: false },
  });
  if (!exam) throw new Error("Exam not found");

  // Get students via enrollment
  const enrollmentWhere: any = {
    classId: exam.classId,
    academicYearId: exam.academicYearId,
    tenantId,
    status: "active",
    isDeleted: false,
  };
  if (exam.sectionId) enrollmentWhere.sectionId = exam.sectionId;

  const enrollments = await prisma.enrollment.findMany({ where: enrollmentWhere });
  let studentIds = enrollments.map((e: any) => e.studentId);

  if (data.studentIds && data.studentIds.length > 0) {
    studentIds = studentIds.filter((id: string) => data.studentIds!.includes(id));
  }

  const students = studentIds.length > 0
    ? await prisma.student.findMany({ where: { id: { in: studentIds }, isDeleted: false }, orderBy: { firstName: "asc" } })
    : [];

  if (students.length === 0) throw new Error("No students found");

  // Soft delete old admit cards
  await prisma.admitCard.updateMany({
    where: { examId: data.examId, tenantId },
    data: { isDeleted: true },
  });

  // Generate new — use a single createMany instead of N individual create()
  // calls. The per-row Promise.all previously fired 100-250 separate insert
  // round-trips to MongoDB, which made this endpoint take 1-3 MINUTES. A single
  // createMany is one round-trip and completes in well under a second.
  const now = new Date();
  const createData = students.map((student: any, index: number) => ({
    examId: data.examId,
    studentId: student.id,
    tenantId,
    rollNo: student.rollNumber || `${index + 1}`,
    isGenerated: true,
    generatedAt: now,
    isDeleted: false,
  }));

  const result = await prisma.admitCard.createMany({ data: createData });

  return { message: "Admit cards generated successfully", count: result.count ?? createData.length };
};

// ─────────────────────────────────────────────────────
// 21. GET ADMIT CARD (Single Student with full details)
// ─────────────────────────────────────────────────────
export const getAdmitCardService = async (
  examId: string,
  studentId: string,
  tenantId: string
) => {
  const admitCard = await prisma.admitCard.findFirst({
    where: { examId, studentId, tenantId, isDeleted: false },
  });
  if (!admitCard) throw new Error("Admit card not found. Please generate first.");

  const exam = await prisma.exam.findFirst({ where: { id: examId, tenantId, isDeleted: false } });
  const student = await prisma.student.findFirst({ where: { id: studentId, isDeleted: false } });
  const tenant = await prisma.tenant.findUnique({ where: { id: tenantId } });

  if (!exam || !student) throw new Error("Exam or Student not found");

  const cls = await prisma.class.findFirst({ where: { id: exam.classId } });
  const sec = exam.sectionId ? await prisma.section.findFirst({ where: { id: exam.sectionId } }) : null;

  // Get schedule
  const schedules = await prisma.examSchedule.findMany({
    where: { examId, tenantId, isDeleted: false },
    orderBy: { examDate: "asc" },
  });

  // Get allotted room from seating arrangement
  let allottedRoom = "";
  let seatNo = "";
  if (schedules.length > 0) {
    const scheduleIds = schedules.map((s: any) => s.id);
    console.log('[ADMIT-CARD] Looking for seating:', { scheduleIds, studentId, tenantId });
    const seating = await prisma.seatingArrangement.findFirst({
      where: { examScheduleId: { in: scheduleIds }, studentId, tenantId, isDeleted: false },
    });
    console.log('[ADMIT-CARD] Seating found:', seating ? { roomId: seating.roomId, seatNo: seating.seatNo } : 'NONE');
    if (seating) {
      seatNo = seating.seatNo || "";
      const room = await prisma.examRoom.findFirst({ where: { id: seating.roomId } });
      allottedRoom = (room as any)?.name || "";
    }
  }

  const subjectIds = schedules.map((s: any) => s.subjectId);
  const roomIds = schedules.map((s: any) => s.roomId);
  const [subjects, rooms] = await Promise.all([
    subjectIds.length > 0 ? prisma.subject.findMany({ where: { id: { in: subjectIds } } }) : [],
    roomIds.length > 0 ? prisma.examRoom.findMany({ where: { id: { in: roomIds } } }) : [],
  ]);

  const schedule = schedules.map((sch: any) => {
    const sub = subjects.find((s: any) => s.id === sch.subjectId);
    const room = rooms.find((r: any) => r.id === sch.roomId);
    return {
      examDate: sch.examDate,
      startTime: sch.startTime,
      endTime: sch.endTime,
      subject: { name: (sub as any)?.name || "Unknown" },
      room: { name: (room as any)?.name || "Unknown" },
    };
  });

  return {
    admitCard,
    allottedRoom,
    seatNo,
    exam: {
      name: exam.name,
      type: exam.type,
      class: { name: cls?.name || "" },
      section: sec ? { name: sec.name } : null,
    },
    student: {
      name: formatStudentName(student.firstName, student.lastName),
      rollNo: admitCard.rollNo,
      admissionNo: student.admissionNo || "",
      fatherName: student.fatherName || "",
      motherName: student.motherName || "",
      dob: student.dob ? new Date(student.dob).toISOString() : "",
      photoUrl: student.photoUrl || "",
      class: { name: cls?.name || "" },
      section: sec ? { name: sec.name } : null,
    },
    schedule,
    tenant: {
      name: (tenant as any)?.name || "",
      address: (tenant as any)?.address || "",
      phone: (tenant as any)?.phone || "",
      email: (tenant as any)?.email || "",
      logoUrl: (tenant as any)?.logoUrl || "",
    },
  };
};

// ─────────────────────────────────────────────────────
// 22. GET ALL ADMIT CARDS (for an Exam)
// ─────────────────────────────────────────────────────
export const getAdmitCardsService = async (
  examId: string,
  tenantId: string
) => {
  const admitCards = await prisma.admitCard.findMany({
    where: { examId, tenantId, isDeleted: false },
    orderBy: { rollNo: "asc" },
  });

  const studentIds = admitCards.map((ac: any) => ac.studentId);
  const students = studentIds.length > 0
    ? await prisma.student.findMany({
        where: { id: { in: studentIds } },
        include: {
          enrollments: {
            where: { isDeleted: false, status: "active" },
            include: {
              class: { select: { id: true, name: true } },
              section: { select: { id: true, name: true } },
            },
            orderBy: { createdAt: "desc" },
            take: 1,
          },
        },
      })
    : [];

  return admitCards.map((ac: any) => {
    const student = students.find((s: any) => s.id === ac.studentId);
    const enrollment = (student as any)?.enrollments?.[0];
    return {
      ...ac,
      student: {
        id: (student as any)?.id || "",
        name: student ? formatStudentName((student as any).firstName, (student as any).lastName) : "Unknown",
        rollNo: ac.rollNo,
        photoUrl: (student as any)?.photoUrl || "",
        fatherName: (student as any)?.fatherName || "",
        className: enrollment?.class?.name || "",
        sectionName: enrollment?.section?.name || "",
        classId: enrollment?.class?.id || "",
      },
    };
  });
};

// ─────────────────────────────────────────────────────
// 23. UPLOAD QUESTION PAPER
// ─────────────────────────────────────────────────────
export const uploadQuestionPaperService = async (
  data: QuestionPaperInput,
  tenantId: string,
  userId: string
) => {
  return prisma.questionPaper.create({
    data: {
      examId: data.examId,
      subjectId: data.subjectId,
      tenantId,
      title: data.title,
      fileUrl: data.fileUrl,
      uploadedBy: userId,
      isDeleted: false,
    },
  });
};

// ─────────────────────────────────────────────────────
// 24. GET QUESTION PAPERS
// ─────────────────────────────────────────────────────
export const getQuestionPapersService = async (
  examId: string,
  tenantId: string
) => {
  const papers = await prisma.questionPaper.findMany({
    where: { examId, tenantId, isDeleted: false },
    orderBy: { uploadedAt: "desc" },
  });

  const subjectIds = papers.map((p: any) => p.subjectId);
  const subjects = subjectIds.length > 0
    ? await prisma.subject.findMany({ where: { id: { in: subjectIds } } })
    : [];

  return papers.map((p: any) => {
    const sub = subjects.find((s: any) => s.id === p.subjectId);
    return { ...p, subjectName: (sub as any)?.name || "Unknown" };
  });
};

// ─────────────────────────────────────────────────────
// 25. DELETE QUESTION PAPER
// ─────────────────────────────────────────────────────
export const deleteQuestionPaperService = async (
  paperId: string,
  tenantId: string
) => {
  await prisma.questionPaper.update({
    where: { id: paperId },
    data: { isDeleted: true, deletedAt: new Date() },
  });
  return { message: "Question paper deleted successfully" };
};

// ─────────────────────────────────────────────────────
// 26. ASSIGN INVIGILATOR
// ─────────────────────────────────────────────────────
export const assignInvigilatorService = async (
  data: InvigilatorInput,
  tenantId: string
) => {
  const existing = await prisma.invigilatorAssignment.findFirst({
    where: {
      examScheduleId: data.examScheduleId,
      teacherId: data.teacherId,
      tenantId,
      isDeleted: false,
    },
  });
  if (existing) throw new Error("Teacher already assigned to this schedule");

  return prisma.invigilatorAssignment.create({
    data: {
      examScheduleId: data.examScheduleId,
      teacherId: data.teacherId,
      tenantId,
      role: data.role,
      isDeleted: false,
    },
  });
};

// ─────────────────────────────────────────────────────
// 27. GET INVIGILATORS
// ─────────────────────────────────────────────────────
export const getInvigilatorsService = async (
  scheduleId: string,
  tenantId: string
) => {
  const assignments = await prisma.invigilatorAssignment.findMany({
    where: { examScheduleId: scheduleId, tenantId, isDeleted: false },
  });

  const teacherIds = assignments.map((a: any) => a.teacherId);
  const teachers = teacherIds.length > 0
    ? await prisma.teacher.findMany({ where: { id: { in: teacherIds } } })
    : [];

  return assignments.map((a: any) => {
    const teacher = teachers.find((t: any) => t.id === a.teacherId);
    return { ...a, teacherName: (teacher as any)?.name || "Unknown" };
  });
};

// ─────────────────────────────────────────────────────
// 28. REMOVE INVIGILATOR
// ─────────────────────────────────────────────────────
export const removeInvigilatorService = async (
  assignmentId: string,
  tenantId: string
) => {
  await prisma.invigilatorAssignment.update({
    where: { id: assignmentId },
    data: { isDeleted: true },
  });
  return { message: "Invigilator removed successfully" };
};

// ─────────────────────────────────────────────────────
// 29. EXAM DASHBOARD STATS
// ─────────────────────────────────────────────────────
export const getExamDashboardService = async (
  tenantId: string,
  academicYearId?: string,
  classId?: string
) => {
  const examWhere: any = { tenantId, isDeleted: false };
  if (academicYearId) examWhere.academicYearId = academicYearId;
  if (classId) examWhere.classId = classId;

  const [totalExams, totalStudents, totalSubjects, publishedResults] = await Promise.all([
    prisma.exam.count({ where: examWhere }),
    prisma.student.count({ where: { tenantId, isDeleted: false } }),
    prisma.subject.count({ where: { tenantId, isDeleted: false } }),
    prisma.exam.count({ where: { ...examWhere, isPublished: true } }),
  ]);

  // Upcoming exams
  const upcomingExams = await prisma.exam.findMany({
    where: { ...examWhere, startDate: { gte: new Date() } },
    orderBy: { startDate: "asc" },
    take: 5,
  });

  const classIds = [...new Set(upcomingExams.map((e) => e.classId))];
  const classes = await prisma.class.findMany({ where: { id: { in: classIds } } });

  const enrichedUpcoming = upcomingExams.map((exam) => {
    const cls = classes.find((c: any) => c.id === exam.classId);
    return { ...exam, className: cls?.name || "N/A" };
  });

  // ── Real results data (from ResultSummary / ExamResult / GradeSetting) ──
  const resultWhere: any = { tenantId, isDeleted: false, exam: { ...examWhere } };
  // Summaries for exams in scope
  const summaries = await prisma.resultSummary.findMany({
    where: { tenantId, isDeleted: false, exam: { is: examWhere } },
    select: { examId: true, percentage: true, grade: true, status: true, passedSubjects: true, failedSubjects: true, totalSubjects: true },
  });

  const examIdsInScope = [...new Set(summaries.map((s) => s.examId))];
  const examsInScope = examIdsInScope.length
    ? await prisma.exam.findMany({
        where: { id: { in: examIdsInScope }, tenantId, isDeleted: false },
        select: { id: true, name: true, classId: true, isPublished: true },
      })
    : [];
  const classNamesInScope = await prisma.class.findMany({
    where: { id: { in: [...new Set(examsInScope.map((e) => e.classId))] } },
    select: { id: true, name: true },
  });
  const classNameById = new Map(classNamesInScope.map((c) => [c.id, c.name]));

  // Pass vs fail per exam
  const examResults = examsInScope.map((exam) => {
    const rows = summaries.filter((s) => s.examId === exam.id);
    const pass = rows.filter((r) => r.status === "PASS").length;
    const fail = rows.length - pass;
    const total = rows.length || 1;
    const className = classNameById.get(exam.classId);
    return {
      name: className ? `${exam.name} · ${className}` : exam.name,
      pass: Math.round((pass / total) * 100),
      fail: Math.round((fail / total) * 100),
    };
  });

  // Grade distribution
  const gradeCount = new Map<string, number>();
  summaries.forEach((s) => {
    const g = s.grade || "N/A";
    gradeCount.set(g, (gradeCount.get(g) || 0) + 1);
  });
  const gradeDistribution = [...gradeCount.entries()].map(([name, value]) => ({
    name,
    value,
    color: "#6366f1",
  }));

  // Average percentage per exam (used as subject-like bars)
  const subjectPerformance = examsInScope.map((exam) => {
    const rows = summaries.filter((s) => s.examId === exam.id);
    const avg = rows.length ? rows.reduce((sum, r) => sum + r.percentage, 0) / rows.length : 0;
    return { subject: exam.name, avgScore: Math.round(avg), fullMark: 100 };
  });

  // Average pass % across all in-scope summaries
  const averagePassPercent = summaries.length
    ? Math.round((summaries.filter((s) => s.status === "PASS").length / summaries.length) * 100)
    : 0;

  // Recent results (latest published exams in scope)
  const recentResults = examsInScope
    .filter((e) => e.isPublished)
    .slice(0, 5)
    .map((exam) => {
      const rows = summaries.filter((s) => s.examId === exam.id);
      const pass = rows.filter((r) => r.status === "PASS").length;
      const avgMarks = rows.length ? rows.reduce((sum, r) => sum + r.percentage, 0) / rows.length : 0;
      return {
        id: exam.id,
        examName: exam.name,
        className: classNameById.get(exam.classId) || "N/A",
        passPercent: rows.length ? Math.round((pass / rows.length) * 100) : 0,
        topScorer: "",
        avgMarks: Math.round(avgMarks),
      };
    });

  const completedExams = examsInScope.filter((e) => e.isPublished).length;

  // Top scorer across the WHOLE school for this academic year (all classes).
  // Only students whose every subject has a mark count, so a partly-filled
  // result cannot show a misleading 100%.
  const schoolSummaries = await prisma.resultSummary.findMany({
    where: {
      tenantId,
      isDeleted: false,
      exam: { is: { tenantId, isDeleted: false, ...(academicYearId && { academicYearId }) } },
    },
    select: {
      studentId: true,
      percentage: true,
      totalMarks: true,
      totalSubjects: true,
      passedSubjects: true,
      failedSubjects: true,
      exam: { select: { classId: true } },
    },
  });
  const completeSummaries = schoolSummaries.filter(
    (r) => r.totalSubjects > 0 && r.passedSubjects + r.failedSubjects === r.totalSubjects
  );
  let topScorer: { name: string; className: string; percentage: number } | null = null;
  if (completeSummaries.length > 0) {
    const best = completeSummaries.reduce((a, b) =>
      b.percentage > a.percentage || (b.percentage === a.percentage && b.totalMarks > a.totalMarks) ? b : a
    );
    const student = await prisma.student.findUnique({
      where: { id: best.studentId },
      select: { firstName: true, lastName: true },
    });
    const cls = await prisma.class.findUnique({
      where: { id: best.exam.classId },
      select: { name: true },
    });
    topScorer = {
      name: student ? `${student.firstName} ${student.lastName}`.trim() : "—",
      className: cls?.name || "",
      percentage: Math.round(best.percentage * 100) / 100,
    };
  }

  // Topper of EACH class (best complete result per class, for the same year)
  const classToppers: { className: string; name: string; percentage: number }[] = [];
  {
    const byClass = new Map<string, typeof completeSummaries>();
    completeSummaries.forEach((r) => {
      const cid = r.exam.classId;
      if (!byClass.has(cid)) byClass.set(cid, []);
      byClass.get(cid)!.push(r);
    });
    for (const [cid, rows] of byClass.entries()) {
      const top = rows.reduce((a, b) =>
        b.percentage > a.percentage || (b.percentage === a.percentage && b.totalMarks > a.totalMarks) ? b : a
      );
      const st = await prisma.student.findUnique({
        where: { id: top.studentId },
        select: { firstName: true, lastName: true },
      });
      const cl = await prisma.class.findUnique({ where: { id: cid }, select: { name: true } });
      classToppers.push({
        className: cl?.name || "—",
        name: st ? `${st.firstName} ${st.lastName}`.trim() : "—",
        percentage: Math.round(top.percentage * 100) / 100,
      });
    }
  }

  return {
    stats: {
      totalExams,
      totalStudents,
      totalSubjects,
      publishedResults,
      completedExams,
      averagePassPercent,
      topScorer,
      classToppers,
    },
    upcomingExams: enrichedUpcoming,
    examResults,
    gradeDistribution,
    subjectPerformance,
    recentResults,
  };
};

// ─────────────────────────────────────────────────────
// 30. EXAM REPORTS
// ─────────────────────────────────────────────────────
// ─────────────────────────────────────────────────────
// HELPER: Resolve each student's section for an exam, so result/topper
// reports can be filtered section-wise on the client. Returns two maps:
//   sectionByStudent: studentId -> sectionId
//   sectionNameById : sectionId  -> section name
// Uses the exam's class + academic year to look up active enrollments.
// ─────────────────────────────────────────────────────
const buildSectionMaps = async (
  examId: string,
  tenantId: string,
  studentIds: string[]
) => {
  const empty = {
    sectionByStudent: new Map<string, string | null>(),
    sectionNameById: new Map<string, string>(),
  };
  if (!studentIds.length) return empty;

  const exam = await prisma.exam.findFirst({ where: { id: examId, tenantId } });
  if (!exam) return empty;

  const enrollments = await prisma.enrollment.findMany({
    where: {
      studentId: { in: studentIds },
      classId: exam.classId,
      academicYearId: exam.academicYearId,
      tenantId,
      isDeleted: false,
    },
    select: { studentId: true, sectionId: true },
  });

  const sectionByStudent = new Map<string, string | null>();
  for (const e of enrollments as any[]) {
    if (!sectionByStudent.has(e.studentId)) {
      sectionByStudent.set(e.studentId, e.sectionId || null);
    }
  }

  const sectionIds = [...new Set(enrollments.map((e: any) => e.sectionId).filter(Boolean))];
  const sectionRows = sectionIds.length
    ? await prisma.section.findMany({ where: { id: { in: sectionIds } }, select: { id: true, name: true } })
    : [];
  const sectionNameById = new Map<string, string>(
    sectionRows.map((r: any) => [r.id, r.name])
  );

  return { sectionByStudent, sectionNameById };
};

export const getExamReportsService = async (
  tenantId: string,
  examId: string,
  reportType: string,
  options?: { subjectId?: string }
) => {
  switch (reportType) {
    case "result_summary": {
      const results = await prisma.resultSummary.findMany({
        where: { examId, tenantId, isDeleted: false },
        orderBy: { rank: "asc" },
      });
      const studentIds = results.map((r) => r.studentId);
      const students = await prisma.student.findMany({ where: { id: { in: studentIds } } });
      // Resolve each student's section (from enrollment) so the report can be
      // filtered section-wise on the client.
      const secMaps = await buildSectionMaps(examId, tenantId, studentIds);
      return results.map((r) => {
        const s = students.find((st: any) => st.id === r.studentId);
        const secId = secMaps.sectionByStudent.get(r.studentId) || null;
        return {
          ...r,
          studentName: s ? formatStudentName((s as any).firstName, (s as any).lastName) : "",
          admissionNo: (s as any)?.admissionNo || "",
          sectionId: secId,
          sectionName: secId ? (secMaps.sectionNameById.get(secId) || "") : "",
        };
      });
    }

    case "topper_list": {
      const results = await prisma.resultSummary.findMany({
        where: { examId, tenantId, isDeleted: false, status: "PASS" },
        orderBy: { percentage: "desc" },
        take: 10,
      });
      const studentIds = results.map((r) => r.studentId);
      const students = await prisma.student.findMany({ where: { id: { in: studentIds } } });
      const secMaps = await buildSectionMaps(examId, tenantId, studentIds);
      return results.map((r, i) => {
        const s = students.find((st: any) => st.id === r.studentId);
        const { rank: _oldRank, ...rest } = r;
        const secId = secMaps.sectionByStudent.get(r.studentId) || null;
        return {
          ...rest,
          rank: i + 1,
          studentName: s ? formatStudentName((s as any).firstName, (s as any).lastName) : "",
          admissionNo: (s as any)?.admissionNo || "",
          sectionId: secId,
          sectionName: secId ? (secMaps.sectionNameById.get(secId) || "") : "",
        };
      });
    }

    case "pass_fail": {
      const results = await prisma.resultSummary.findMany({
        where: { examId, tenantId, isDeleted: false },
      });
      const total = results.length;
      const passed = results.filter((r) => r.status === "PASS").length;
      return { total, passed, failed: total - passed, passPercentage: total > 0 ? parseFloat(((passed / total) * 100).toFixed(2)) : 0 };
    }

    case "subject_wise": {
      const examSubjects = await prisma.examSubject.findMany({ where: { examId, tenantId, isDeleted: false } });
      const subIds = examSubjects.map((es) => es.subjectId);
      const subjects = await prisma.subject.findMany({ where: { id: { in: subIds } } });
      const marks = await prisma.marksEntry.findMany({ where: { examId, tenantId, isDeleted: false } });

      return examSubjects.map((es) => {
        const sub = subjects.find((s: any) => s.id === es.subjectId);
        const subMarks = marks.filter((m) => m.subjectId === es.subjectId);
        const totalStudents = subMarks.length;
        const passed = subMarks.filter((m) => !m.isAbsent && m.marksObtained >= es.passingMarks).length;
        const highest = subMarks.length > 0 ? Math.max(...subMarks.map((m) => m.marksObtained)) : 0;
        const avg = subMarks.length > 0 ? subMarks.reduce((sum, m) => sum + m.marksObtained, 0) / subMarks.length : 0;
        return {
          subjectName: (sub as any)?.name || "Unknown",
          maxMarks: es.maxMarks,
          totalStudents,
          passed,
          failed: totalStudents - passed,
          passPercentage: totalStudents > 0 ? parseFloat(((passed / totalStudents) * 100).toFixed(2)) : 0,
          highest,
          average: parseFloat(avg.toFixed(2)),
        };
      });
    }

    case "grade_report": {
      const results = await prisma.resultSummary.findMany({ where: { examId, tenantId, isDeleted: false } });
      const gradeMap: Record<string, number> = {};
      results.forEach((r) => { gradeMap[r.grade || "Ungraded"] = (gradeMap[r.grade || "Ungraded"] || 0) + 1; });
      return Object.entries(gradeMap).map(([grade, count]) => ({ grade, count }));
    }

    case "attendance": {
      const marks = await prisma.marksEntry.findMany({ where: { examId, tenantId, isDeleted: false } });
      const studentIds = [...new Set(marks.map((m) => m.studentId))];
      const students = await prisma.student.findMany({ where: { id: { in: studentIds } } });
      const examSubjects = await prisma.examSubject.findMany({ where: { examId, tenantId, isDeleted: false } });

      return studentIds.map((sid) => {
        const student = students.find((s: any) => s.id === sid);
        const studentMarks = marks.filter((m) => m.studentId === sid);
        const absentCount = studentMarks.filter((m) => m.isAbsent).length;
        const presentCount = examSubjects.length - absentCount;
        return {
          studentName: student ? formatStudentName((student as any).firstName, (student as any).lastName) : "Unknown",
          admissionNo: (student as any)?.admissionNo || "",
          totalSubjects: examSubjects.length,
          present: presentCount,
          absent: absentCount,
          attendancePercentage: examSubjects.length > 0 ? parseFloat(((presentCount / examSubjects.length) * 100).toFixed(2)) : 0,
        };
      });
    }

    case "marks": {
      const marks = await prisma.marksEntry.findMany({
        where: { examId, tenantId, isDeleted: false, ...(options?.subjectId && { subjectId: options.subjectId }) },
      });
      const studentIds = [...new Set(marks.map((m) => m.studentId))];
      const subIds = [...new Set(marks.map((m) => m.subjectId))];
      const [students, subjects] = await Promise.all([
        prisma.student.findMany({ where: { id: { in: studentIds } } }),
        prisma.subject.findMany({ where: { id: { in: subIds } } }),
      ]);
      return marks.map((m) => {
        const student = students.find((s: any) => s.id === m.studentId);
        const sub = subjects.find((s: any) => s.id === m.subjectId);
        return {
          studentName: student ? formatStudentName((student as any).firstName, (student as any).lastName) : "Unknown",
          admissionNo: (student as any)?.admissionNo || "",
          subjectName: (sub as any)?.name || "Unknown",
          marksObtained: m.marksObtained,
          isAbsent: m.isAbsent,
        };
      });
    }

    default:
      throw new Error("Invalid report type");
  }
};

// ═══════════════════════════════════════════════════════════════
// CUSTOM SEATING ARRANGEMENT — Multi-class, Configurable
// ═══════════════════════════════════════════════════════════════

//
// Interleave students from different classes so no two from same class are adjacent

// ═══════════════════════════════════════════════════════════════════════════
// BENCH-AWARE SEATING ENGINE v2
// ═══════════════════════════════════════════════════════════════════════════
// Rules:
//   1. Each bench has 3 seats: Left (col 0), Middle (col 1), Right (col 2)
//   2. No bench may have 2 students from the same class
//   3. Adjacent benches (front/back) must not have the same class in ANY seat
//   4. One student = one seat only (no duplicates)
//   5. Continuous allocation: exhaust current class, then seamlessly move to next
//   6. Sequential room fill: fill rooms one after another
//   7. Backtracking when constraints cannot be satisfied
// ═══════════════════════════════════════════════════════════════════════════

function gridPlaceNoAdjacent(
  students: any[],
  rows: number,
  cols: number
): { placed: any[]; overflow: any[] } {
  const maxBenches = rows;
  const gridSize = maxBenches * SEATS_PER_BENCH;

  if (students.length === 0) return { placed: [], overflow: [] };

  // Build class queues in order of appearance (continuous allocation)
  const classOrder: string[] = [];
  const classQueues: Record<string, any[]> = {};
  for (const s of students) {
    const cid = s._classId || "unknown";
    if (!classQueues[cid]) {
      classQueues[cid] = [];
      classOrder.push(cid);
    }
    classQueues[cid].push(s);
  }

  const totalClasses = classOrder.length;

  // If only 1 class, no mixing possible — fill sequentially
  if (totalClasses === 1) {
    return { placed: students.slice(0, gridSize), overflow: students.slice(gridSize) };
  }

  // Grid: benches[benchIdx][seatIdx]
  const benches: (any | null)[][] = Array.from({ length: maxBenches }, () => Array(SEATS_PER_BENCH).fill(null));
  const benchClasses: (string | null)[][] = Array.from({ length: maxBenches }, () => Array(SEATS_PER_BENCH).fill(null));
  const assignedIds = new Set<string>();

  // Stagger class pointers per column for maximum diversity
  const colClassPointer: number[] = [];
  for (let col = 0; col < SEATS_PER_BENCH; col++) {
    colClassPointer.push(col % totalClasses);
  }

  function pullFromClass(classId: string): any | null {
    const queue = classQueues[classId];
    if (!queue) return null;
    while (queue.length > 0) {
      const student = queue.shift()!;
      if (!assignedIds.has(student.id)) return student;
    }
    return null;
  }

  // Constraint check: no same class on bench + no same class on adjacent benches
  function canPlaceClass(benchIdx: number, seatIdx: number, classId: string): boolean {
    // Same bench check
    for (let s = 0; s < SEATS_PER_BENCH; s++) {
      if (s !== seatIdx && benchClasses[benchIdx][s] === classId) return false;
    }
    // Previous bench (front) — same seat position only (directly in front)
    if (benchIdx > 0) {
      if (benchClasses[benchIdx - 1][seatIdx] === classId) return false;
    }
    // Next bench (back) — same seat position only (directly behind)
    if (benchIdx < maxBenches - 1) {
      if (benchClasses[benchIdx + 1][seatIdx] === classId) return false;
    }
    return true;
  }

  function findNextClass(benchIdx: number, seatIdx: number): string | null {
    const startPointer = colClassPointer[seatIdx];
    for (let attempt = 0; attempt < totalClasses; attempt++) {
      const classIdx = (startPointer + attempt) % totalClasses;
      const classId = classOrder[classIdx];
      if (!classQueues[classId] || classQueues[classId].length === 0) continue;
      if (canPlaceClass(benchIdx, seatIdx, classId)) {
        // Advance pointer to NEXT class for this column (ensures rotation across benches)
        colClassPointer[seatIdx] = (classIdx + 1) % totalClasses;
        return classId;
      }
    }
    return null;
  }

  let totalPlaced = 0;
  let backtrackCount = 0;
  const MAX_BACKTRACKS = 5000;

  for (let bench = 0; bench < maxBenches; bench++) {
    const remainingTotal = Object.values(classQueues).reduce((sum, q) => sum + q.length, 0);
    if (remainingTotal === 0) break;

    let benchDone = false;
    let benchAttempts = 0;

    while (!benchDone && benchAttempts < totalClasses * 3) {
      benchAttempts++;
      let allOk = true;

      for (let seat = 0; seat < SEATS_PER_BENCH; seat++) {
        if (benches[bench][seat] !== null) continue;

        const remaining = Object.values(classQueues).reduce((sum, q) => sum + q.length, 0);
        if (remaining === 0) { allOk = true; break; }

        const classId = findNextClass(bench, seat);
        if (classId) {
          const student = pullFromClass(classId);
          if (student) {
            benches[bench][seat] = student;
            benchClasses[bench][seat] = classId;
            assignedIds.add(student.id);
            totalPlaced++;
          } else {
            allOk = false; break;
          }
        } else {
          // Backtrack or fallback
          allOk = false;
          if (backtrackCount < MAX_BACKTRACKS && seat > 0) {
            backtrackCount++;
            const prev = seat - 1;
            const prevStudent = benches[bench][prev];
            if (prevStudent) {
              const prevCid = benchClasses[bench][prev]!;
              classQueues[prevCid].unshift(prevStudent);
              assignedIds.delete(prevStudent.id);
              benches[bench][prev] = null;
              benchClasses[bench][prev] = null;
              totalPlaced--;
              colClassPointer[prev] = (colClassPointer[prev] + 1) % totalClasses;
            }
          } else {
            // Fallback 1: try same-bench + vertical constraint (full rules)
            let placed = false;
            for (const cid of classOrder) {
              if (!classQueues[cid] || classQueues[cid].length === 0) continue;
              if (canPlaceClass(bench, seat, cid)) {
                const student = pullFromClass(cid);
                if (student) {
                  benches[bench][seat] = student;
                  benchClasses[bench][seat] = cid;
                  assignedIds.add(student.id);
                  totalPlaced++;
                  placed = true; break;
                }
              }
            }
            // Fallback 2: relax vertical, keep same-bench only
            if (!placed) {
             for (const cid of classOrder) {
              if (!classQueues[cid] || classQueues[cid].length === 0) continue;
              let sameBench = false;
              for (let s = 0; s < SEATS_PER_BENCH; s++) {
                if (s !== seat && benchClasses[bench][s] === cid) { sameBench = true; break; }
              }
              if (sameBench) continue;
              const student = pullFromClass(cid);
              if (student) {
                benches[bench][seat] = student;
                benchClasses[bench][seat] = cid;
                assignedIds.add(student.id);
                totalPlaced++;
                placed = true; break;
              }
              }
            }
            // Fallback 3 (ultimate): any student at all
            if (!placed) {
              for (const cid of classOrder) {
                if (!classQueues[cid] || classQueues[cid].length === 0) continue;
                const student = pullFromClass(cid);
                if (student) {
                  benches[bench][seat] = student;
                  benchClasses[bench][seat] = cid;
                  assignedIds.add(student.id);
                  totalPlaced++;
                  placed = true; break;
                }
              }
            }
            if (!placed) { allOk = true; break; }
          }
          break;
        }
      }
      if (allOk) benchDone = true;
    }
  }

  // Collect in bench-row order
  const placed: any[] = [];
  for (let b = 0; b < maxBenches; b++) {
    for (let s = 0; s < SEATS_PER_BENCH; s++) {
      if (benches[b][s] !== null) placed.push(benches[b][s]);
    }
  }

  // Overflow: remaining students
  const overflow: any[] = [];
  for (const cid of classOrder) {
    if (classQueues[cid]) overflow.push(...classQueues[cid]);
  }

  return { placed, overflow };
}


function interleaveByClass(students: any[]): any[] {
  const groups: Record<string, any[]> = {};
  const classOrder: string[] = [];
  for (const s of students) {
    const key = s._classId || "unknown";
    if (!groups[key]) { groups[key] = []; classOrder.push(key); }
    groups[key].push(s);
  }
  if (classOrder.length <= 1) return students;

  const result: any[] = [];
  let hasMore = true;
  let safety = 0;
  while (hasMore) {
    hasMore = false;
    for (const key of classOrder) {
      if (groups[key].length > 0) { result.push(groups[key].shift()!); hasMore = true; }
    }
    safety++;
    if (safety > 500000) break;
  }
  return result;
}


function shuffleArray(arr: any[]): any[] {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/**
 * Custom Seating Generation — Admin chooses capacity, classes, mixing rules
 */
export const generateCustomSeatingService = async (
  data: CustomSeatingInput,
  tenantId: string
) => {
  const { examScheduleId, roomId, rows, cols, classIds, mixClasses, aiInstruction, roomIds } = data;

  // Rooms to use
  const allRoomIds = (roomIds && roomIds.length > 0) ? roomIds : [roomId];

  console.log("\n🪑 [SEATING] Rooms:", allRoomIds.length, "| Classes:", classIds.length);

  // Validate schedule
  const schedule = await prisma.examSchedule.findFirst({
    where: { id: examScheduleId, tenantId, isDeleted: false },
  });

  // Validate rooms
  const roomsData = await prisma.examRoom.findMany({
    where: { id: { in: allRoomIds }, tenantId, isDeleted: false },
  });
  if (roomsData.length === 0) throw new Error("No valid rooms found");

  // Get exam — try from schedule, fallback to examScheduleId being an exam ID directly (no schedules case)
  let exam: any = null;
  let actualScheduleId = examScheduleId;

  if (schedule) {
    exam = await prisma.exam.findFirst({
      where: { id: schedule.examId, tenantId, isDeleted: false },
    });
  }
  if (!exam) {
    // Fallback: examScheduleId might be the exam ID itself (when no schedules exist)
    exam = await prisma.exam.findFirst({
      where: { id: examScheduleId, tenantId, isDeleted: false },
    });
    if (exam) {
      // Create a temp schedule so we can store seating (FK constraint requires valid examScheduleId)
      // Get a valid subjectId from ANY of the selected classes (not just exam's class)
      let firstSubject = await prisma.subject.findFirst({
        where: { classId: { in: classIds }, tenantId },
      });
      if (!firstSubject) {
        // Fallback: try exam's own class
        firstSubject = await prisma.subject.findFirst({
          where: { classId: exam.classId, tenantId },
        });
      }
      if (!firstSubject) throw new Error("No subjects found for selected classes. Please add subjects first.");

      const tempSchedule = await prisma.examSchedule.create({
        data: {
          examId: exam.id,
          subjectId: firstSubject.id,
          tenantId,
          examDate: new Date(),
          startTime: "09:00",
          endTime: "12:00",
          roomId: allRoomIds[0],
        },
      });
      actualScheduleId = tempSchedule.id;
      console.log("🪑 [SEATING] Created temp schedule:", tempSchedule.id, "for exam:", exam.id);
    }
  }
  if (!exam) throw new Error("Exam not found. Please create an exam schedule first.");

  // Fetch students from selected classes
  // Try with exam's academic year first; if no results, try current active year
  let enrollments = await prisma.enrollment.findMany({
    where: {
      classId: { in: classIds },
      academicYearId: exam.academicYearId,
      tenantId,
      status: "active",
      isDeleted: false,
    },
  });

  // Fallback: if no enrollments found, try with current active academic year
  if (enrollments.length === 0) {
    const activeYear = await prisma.academicYear.findFirst({
      where: { tenantId, isDeleted: false, OR: [{ isCurrent: true }, { isActive: true }] },
    });
    if (activeYear && activeYear.id !== exam.academicYearId) {
      enrollments = await prisma.enrollment.findMany({
        where: {
          classId: { in: classIds },
          academicYearId: activeYear.id,
          tenantId,
          status: "active",
          isDeleted: false,
        },
      });
      console.log("🪑 [SEATING] Used active year fallback:", activeYear.id, "| Enrollments:", enrollments.length);
    }
  }

  // Deduplicate students (one per studentId)
  const studentIds = [...new Set(enrollments.map((e: any) => e.studentId))];
  if (studentIds.length === 0) throw new Error("No students found in selected classes");

  const students = await prisma.student.findMany({
    where: { id: { in: studentIds }, isDeleted: false },
    orderBy: { firstName: "asc" },
  });

  console.log("🪑 [SEATING] Enrollments:", enrollments.length, "| Unique studentIds:", studentIds.length, "| Students found:", students.length);
  
  // Extra safety: check for duplicate student names (debug)
  const nameCount: Record<string, number> = {};
  students.forEach((s: any) => {
    const name = formatStudentName(s.firstName, s.lastName);
    nameCount[name] = (nameCount[name] || 0) + 1;
  });
  const dupes = Object.entries(nameCount).filter(([_, c]) => c > 1);
  if (dupes.length > 0) console.log("⚠️ [SEATING] Duplicate names:", dupes.map(([n, c]) => n + ":" + c).join(", "));

  // Map student → classId
  const enrollmentMap: Record<string, string> = {};
  for (const e of enrollments as any[]) {
    if (!enrollmentMap[e.studentId]) {
      enrollmentMap[e.studentId] = e.classId;
    }
  }

  // Class names
  const classesDataList = await prisma.class.findMany({ where: { id: { in: classIds } } });
  const classNameMap: Record<string, string> = {};
  for (const c of classesDataList as any[]) {
    classNameMap[c.id] = c.name;
  }

  // Augment students
  let augmented = students.map((s: any) => ({
    ...s,
    _classId: enrollmentMap[s.id] || "",
    _className: classNameMap[enrollmentMap[s.id] || ""] || "",
  }));

  // Shuffle if requested
  if (aiInstruction && aiInstruction.toLowerCase().includes("random")) {
    augmented = shuffleArray(augmented);
  }

  // *** HARD DELETE all old seating for this schedule (no soft-delete bloat) ***
  await prisma.seatingArrangement.deleteMany({
    where: { examScheduleId: actualScheduleId, tenantId },
  });

  // Fill rooms one by one with grid-aware placement
  let remainingStudents = [...augmented];
  let totalAssigned = 0;
  const roomAssignments: { roomId: string; roomName: string; count: number }[] = [];

  for (let roomIndex = 0; roomIndex < allRoomIds.length; roomIndex++) {
    if (remainingStudents.length === 0) break;

    const currentRoomId = allRoomIds[roomIndex];
    const roomInfo = roomsData.find((r: any) => r.id === currentRoomId);
    // Use actual room capacity from DB; fallback to frontend-provided rows
    const roomCapacity = (roomInfo as any)?.capacity || (rows * SEATS_PER_BENCH);
    const roomBenches = Math.ceil(roomCapacity / SEATS_PER_BENCH);
    const gridSize = roomBenches * SEATS_PER_BENCH;

    let placed: any[];
    let overflow: any[];

    if (mixClasses && classIds.length > 1) {
      // Grid placement with no-adjacent-same-class rule
      const result = gridPlaceNoAdjacent(remainingStudents, roomBenches, SEATS_PER_BENCH);
      placed = result.placed;
      overflow = result.overflow;
    } else {
      // Sequential fill (no mixing needed for single class)
      placed = remainingStudents.slice(0, gridSize);
      overflow = remainingStudents.slice(gridSize);
    }

    // STRICT: never exceed grid capacity
    if (placed.length > gridSize) {
      overflow = [...placed.slice(gridSize), ...overflow];
      placed = placed.slice(0, gridSize);
    }

    // Create seating records
    const seatingData = placed.map((student: any, index: number) => {
      const benchNum = Math.floor(index / SEATS_PER_BENCH) + 1;
      const seatPositions = ["L", "M", "R"];
      const seatPos = seatPositions[index % SEATS_PER_BENCH];
      return {
        examScheduleId: actualScheduleId,
        studentId: student.id,
        tenantId,
        seatNo: `B${benchNum}-${seatPos}`,
        roomId: currentRoomId,
        isDeleted: false,
      };
    });

    if (seatingData.length > 0) {
      await prisma.seatingArrangement.createMany({ data: seatingData });
    }

    totalAssigned += seatingData.length;
    remainingStudents = overflow;

    roomAssignments.push({
      roomId: currentRoomId,
      roomName: (roomInfo as any)?.name || `Room ${roomIndex + 1}`,
      count: seatingData.length,
    });

    console.log(`🪑 [SEATING] Room ${roomIndex + 1} (${(roomInfo as any)?.name}): ${seatingData.length}/${gridSize} seats filled`);
  }

  const unassigned = remainingStudents.length;
  console.log("🪑 [SEATING] DONE! Assigned:", totalAssigned, "| Unassigned:", unassigned);

  // If copyToScheduleIds provided, duplicate same seating to other schedules
  const { copyToScheduleIds } = data;
  if (copyToScheduleIds && copyToScheduleIds.length > 0) {
    console.log("🪑 [SEATING] Copying to", copyToScheduleIds.length, "other schedules...");

    // Get all seating records just created for the primary schedule
    const primaryRecords = await prisma.seatingArrangement.findMany({
      where: { examScheduleId: actualScheduleId, tenantId, isDeleted: false },
    });

    for (const targetScheduleId of copyToScheduleIds) {
      // Hard delete old records for target schedule
      await prisma.seatingArrangement.deleteMany({
        where: { examScheduleId: targetScheduleId, tenantId },
      });

      // Copy all records with new examScheduleId
      const copyData = primaryRecords.map((r: any) => ({
        examScheduleId: targetScheduleId,
        studentId: r.studentId,
        tenantId: r.tenantId,
        seatNo: r.seatNo,
        roomId: r.roomId,
        isDeleted: false,
      }));

      if (copyData.length > 0) {
        await prisma.seatingArrangement.createMany({ data: copyData });
      }
    }
    console.log("🪑 [SEATING] Copied to all schedules! Total records:", primaryRecords.length, "x", (copyToScheduleIds.length + 1));
  }

  return {
    message: unassigned > 0
      ? `${totalAssigned} students assigned. ${unassigned} students remaining — select more rooms to assign them.`
      : `All ${totalAssigned} students assigned successfully across ${roomAssignments.length} room(s).`,
    total: totalAssigned,
    unassigned,
    rows,
    cols,
    gridSize,
    mixClasses,
    classesUsed: classIds.length,
    totalStudents: augmented.length,
    roomsUsed: roomAssignments.length,
    roomAssignments,
  };
};


function applyAiInstruction(
  students: any[],
  instruction: string,
  classNameMap: Record<string, string>,
  rows: number,
  cols: number
): any[] {
  const lower = instruction.toLowerCase();

  // Pattern: "random" — shuffle students before bench placement
  if (lower.includes("random")) {
    return shuffleArray(students);
  }

  // Pattern: "alternate" — interleave classes for better distribution
  if (lower.includes("alternate") || lower.includes("alternating")) {
    return interleaveByClass(students);
  }

  // Pattern: "reverse" — reverse order
  if (lower.includes("reverse")) {
    return [...students].reverse();
  }

  // Default: interleave for maximum constraint satisfaction
  return interleaveByClass(students);
}

/**
 * AI Auto-Arrange (same logic, separate endpoint for future LLM integration)
 */
export const aiArrangeSeatingService = async (
  data: CustomSeatingInput,
  tenantId: string
) => {
  // For now, same as custom with AI instruction enforced
  if (!data.aiInstruction) {
    data.aiInstruction = "alternate classes randomly ensuring no same-class adjacent";
  }
  return generateCustomSeatingService(data, tenantId);
};

// ═══════════════════════════════════════════════════════════════════
// BULK CREATE EXAM — Create exam for ALL selected classes + schedule
// ═══════════════════════════════════════════════════════════════════

export const bulkCreateExamService = async (
  data: BulkCreateExamInput,
  tenantId: string
) => {
  const { classIds, schedules, ...examBase } = data;

  if (!classIds || classIds.length === 0) {
    throw new Error("At least one class must be selected");
  }

  const createdExams: any[] = [];
  let schedulesCreated = 0;

  for (const classId of classIds) {
    // 1. Create Exam for this class
    const exam = await prisma.exam.create({
      data: {
        name: examBase.name,
        type: examBase.type || null,
        classId,
        sectionId: null,
        academicYearId: examBase.academicYearId,
        startDate: examBase.startDate ? new Date(examBase.startDate) : null,
        endDate: examBase.endDate ? new Date(examBase.endDate) : null,
        resultType: examBase.resultType || "BOTH",
        tenantId,
      },
    });

    // 2. If schedules provided, create ExamSchedule entries for this exam
    if (schedules && schedules.length > 0) {
      for (const sched of schedules) {
        // Resolve subject by name — find existing or create new for this class
        let subject = await prisma.subject.findFirst({
          where: { name: sched.subjectName, classId, tenantId },
        });
        if (!subject) {
          subject = await prisma.subject.create({
            data: {
              name: sched.subjectName,
              classId,
              academicYearId: examBase.academicYearId,
              tenantId,
            },
          });
        }

        await prisma.examSchedule.create({
          data: {
            examId: exam.id,
            subjectId: subject.id,
            tenantId,
            examDate: new Date(sched.examDate),
            startTime: sched.startTime || "",
            endTime: sched.endTime || "",
            roomId: await (async () => {
              let defaultRoom = await prisma.examRoom.findFirst({ where: { tenantId, name: "Default" } });
              if (!defaultRoom) {
                defaultRoom = await prisma.examRoom.create({
                  data: { name: "Default", capacity: 100, tenantId },
                });
              }
              return defaultRoom.id;
            })(),
            isDeleted: false,
          },
        });
        schedulesCreated++;
      }
    }

    createdExams.push(exam);
  }

  return {
    examsCreated: createdExams.length,
    schedulesCreated,
    exams: createdExams,
  };
};
