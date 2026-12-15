// marks-validation.service.ts
// Server-side checks run BEFORE any marks are deleted or saved.
// Shared by the whole-class save (enterMarksService) and the one-student
// save (saveStudentMarksService) so both follow exactly the same rules.
//
// Rules:
//   1. Exam must exist and belong to this tenant.
//   2. Subject must be an active subject of the exam's class + academic year
//      (the same list Marks Entry shows).
//   3. Student must be enrolled in the exam's class + academic year
//      (and the exam's section, if the exam is section-specific).
//   4. For PRESENT rows: marks must be a number, >= 0 and <= the subject max.
//      Max = exam subject config (matched by id, then by name), else the
//      Marking Scheme matching the exam name, else 100 — same resolution as
//      Marks Entry (getMarksService), so the limit the user sees is the limit
//      that is enforced.
// If ANY row fails, the whole save is rejected and nothing is touched.

import prisma from "../../utils/prisma";

export class MarksValidationError extends Error {
  statusCode = 400;
  errors: string[];
  constructor(errors: string[]) {
    const shown = errors.slice(0, 10);
    const more = errors.length > shown.length ? ` (+${errors.length - shown.length} more)` : "";
    super(`Marks not saved. Fix these first: ${shown.join("; ")}${more}`);
    this.errors = errors;
  }
}

const VALID_STATUSES = ["PRESENT", "ABSENT", "LEAVE", "MEDICAL"];

export const resolveMarkStatus = (m: any): string => {
  const raw = (m?.status || "").toString().toUpperCase();
  if (VALID_STATUSES.includes(raw)) return raw;
  return m?.isAbsent ? "ABSENT" : "PRESENT";
};

export const validateMarksPayload = async (examId: string, marks: any[], tenantId: string) => {
  if (!examId) throw new MarksValidationError(["examId is required"]);
  if (!Array.isArray(marks)) throw new MarksValidationError(["marks must be a list"]);

  const exam = await prisma.exam.findFirst({ where: { id: examId, tenantId, isDeleted: false } });
  if (!exam) throw new MarksValidationError(["Exam not found"]);

  // ── Subjects of the exam's class + year, with their max marks ──
  const [classSubjects, examSubjects, markingSchemes] = await Promise.all([
    prisma.subject.findMany({
      where: { classId: exam.classId, academicYearId: exam.academicYearId, tenantId, isDeleted: false, isActive: true },
      select: { id: true, name: true },
    }),
    prisma.examSubject.findMany({ where: { examId, tenantId, isDeleted: false } }),
    prisma.markingScheme.findMany({ where: { tenantId, isActive: true } }),
  ]);

  const norm = (v?: string | null) => (v || "").toLowerCase().replace(/[^a-z0-9]/g, "");
  const examKey = norm(exam.name);
  const scheme =
    markingSchemes.find((s: any) => norm(s.name) === examKey) ||
    markingSchemes.find((s: any) => examKey && norm(s.name).includes(examKey)) ||
    null;
  const defaultMax = scheme ? Number(scheme.maxMarks) : 100;

  const cfgSubjectRows = examSubjects.length
    ? await prisma.subject.findMany({ where: { id: { in: examSubjects.map((es: any) => es.subjectId) }, tenantId }, select: { id: true, name: true } })
    : [];
  const cfgNameById = new Map(cfgSubjectRows.map((s: any) => [s.id, s.name]));
  const cfgById = new Map(examSubjects.map((es: any) => [es.subjectId, es]));
  const cfgByName = new Map(
    examSubjects.map((es: any) => [cfgNameById.get(es.subjectId), es]).filter(([n]: any) => n)
  );

  const subjectById = new Map<string, { name: string; maxMarks: number }>();
  classSubjects.forEach((s: any) => {
    const cfg: any = cfgById.get(s.id) || cfgByName.get(s.name);
    const max = cfg?.maxMarks && cfg.maxMarks > 0 ? Number(cfg.maxMarks) : defaultMax;
    subjectById.set(s.id, { name: s.name, maxMarks: max });
  });

  // ── Students enrolled in the exam's class + year (+ section) ──
  const payloadStudentIds = [...new Set(marks.map((m: any) => m?.studentId).filter(Boolean))];
  const enrollments = payloadStudentIds.length
    ? await prisma.enrollment.findMany({
        where: {
          studentId: { in: payloadStudentIds },
          classId: exam.classId,
          academicYearId: exam.academicYearId,
          tenantId,
          isDeleted: false,
          ...(exam.sectionId ? { sectionId: exam.sectionId } : {}),
        },
        select: { studentId: true },
      })
    : [];
  const enrolledIds = new Set(enrollments.map((e: any) => e.studentId));

  const studentRows = payloadStudentIds.length
    ? await prisma.student.findMany({
        where: { id: { in: payloadStudentIds }, tenantId },
        select: { id: true, firstName: true, lastName: true },
      })
    : [];
  const nameOf = (id: string) => {
    const s: any = studentRows.find((x: any) => x.id === id);
    return s ? `${s.firstName || ""} ${s.lastName || ""}`.trim() || id : id;
  };

  // ── Check every row ──
  const errors: string[] = [];
  marks.forEach((m: any, idx: number) => {
    if (!m || !m.studentId || !m.subjectId) {
      errors.push(`Row ${idx + 1}: studentId and subjectId are required`);
      return;
    }
    const subj = subjectById.get(m.subjectId);
    const who = nameOf(m.studentId);
    if (!enrolledIds.has(m.studentId)) {
      errors.push(`${who}: not enrolled in this exam's class`);
      return;
    }
    if (!subj) {
      errors.push(`${who}: subject is not part of this exam's class`);
      return;
    }
    if (resolveMarkStatus(m) !== "PRESENT") return; // absent/leave/medical are saved as 0
    if (m.marksObtained === null || m.marksObtained === undefined || m.marksObtained === "") return; // blank = 0, as before
    const value = Number(m.marksObtained);
    if (!Number.isFinite(value)) errors.push(`${who} – ${subj.name}: "${m.marksObtained}" is not a number`);
    else if (value < 0) errors.push(`${who} – ${subj.name}: ${value} is below 0`);
    else if (value > subj.maxMarks) errors.push(`${who} – ${subj.name}: ${value} > max ${subj.maxMarks}`);
  });

  if (errors.length) throw new MarksValidationError(errors);
  return { exam };
};
