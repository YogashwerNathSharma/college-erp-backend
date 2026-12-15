// ─────────────────────────────────────────────────────────────
// TEACHER — CHAPTER TEST (bulk marks entry, subject-wise)
// Flow: a subject teacher gives chapter-test marks to the CLASS
// TEACHER (offline/paper), who enters them here for their own
// section, one subject + chapter + date at a time, for the whole
// class in one screen. Saved marks show up immediately on each
// student's own portal (StudentChapterTestPage).
//
// Scoped strictly to the teacher's own class-teacher section
// (same getTeacherStudentScope pattern as studentCredential.service.ts).
// Additive module — registered separately in app.ts.
// ─────────────────────────────────────────────────────────────

import prisma from "../../utils/prisma";
import { getTeacherStudentScope } from "../../utils/teacherStudentScope";

type TeacherUser = { userId?: string; role?: string; tenantId?: string };

async function getMySectionContext(user: TeacherUser, academicYearId: string) {
  const scope = await getTeacherStudentScope(user, academicYearId);
  if (!scope || scope.sectionIds.length === 0) {
    throw new Error("You are not currently set as class teacher for any section");
  }
  // A teacher is class teacher of at most one section (enforced elsewhere).
  const sectionId = scope.sectionIds[0];
  const section = await prisma.section.findFirst({
    where: { id: sectionId, tenantId: user.tenantId, academicYearId },
    select: { id: true, name: true, classId: true, class: { select: { id: true, name: true } } },
  });
  if (!section) throw new Error("Your class section could not be resolved");
  return section;
}

// ── Subjects available for the teacher's class (for the subject dropdown) ──
export const getMyClassSubjectsService = async (user: TeacherUser, academicYearId: string) => {
  const section = await getMySectionContext(user, academicYearId);
  const subjects = await prisma.subject.findMany({
    where: { classId: section.classId, tenantId: user.tenantId, academicYearId, isDeleted: false },
    select: { id: true, name: true },
    orderBy: { name: "asc" },
  });
  return {
    section: { id: section.id, name: section.name, classId: section.classId, className: section.class?.name },
    subjects,
  };
};

// ── History summary: for the teacher's section, every chapter test done
//    so far, grouped by subject with a count + the list of chapters/dates
//    (shown above the entry form so the teacher knows what's already done) ──
export const getMyChapterTestHistoryService = async (user: TeacherUser, academicYearId: string) => {
  const section = await getMySectionContext(user, academicYearId);

  const rows = await prisma.chapterTest.findMany({
    where: { tenantId: user.tenantId, classId: section.classId, sectionId: section.id, academicYearId, isDeleted: false },
    select: { subjectId: true, chapterName: true, testDate: true, maxMarks: true },
    orderBy: { testDate: "desc" },
  });

  const subjectIds = Array.from(new Set(rows.map((r) => r.subjectId)));
  const subjects = subjectIds.length
    ? await prisma.subject.findMany({ where: { id: { in: subjectIds }, tenantId: user.tenantId }, select: { id: true, name: true } })
    : [];
  // Explicit generic + loop (not `.map()` into `new Map()`) — avoids the
  // tuple-inference issue where `.get()` returns `unknown` on this
  // project's TypeScript/tsconfig combination.
  const subjectNameById = new Map<string, string>();
  for (const s of subjects) {
    subjectNameById.set(s.id, s.name);
  }

  // De-dupe to one entry per (subject, chapter, date) — the raw rows are
  // one per STUDENT, not per test, so without this every test would be
  // counted once per student instead of once overall.
  const seen = new Set<string>();
  const bySubject = new Map<string, { subjectId: string; subjectName: string; tests: { chapterName: string; testDate: Date; maxMarks: number }[] }>();

  for (const r of rows) {
    const dayKey = new Date(r.testDate).toISOString().slice(0, 10);
    const dedupeKey = `${r.subjectId}|${r.chapterName}|${dayKey}`;
    if (seen.has(dedupeKey)) continue;
    seen.add(dedupeKey);

    if (!bySubject.has(r.subjectId)) {
      bySubject.set(r.subjectId, { subjectId: r.subjectId, subjectName: subjectNameById.get(r.subjectId) || "Subject", tests: [] });
    }
    bySubject.get(r.subjectId)!.tests.push({ chapterName: r.chapterName, testDate: r.testDate, maxMarks: r.maxMarks });
  }

  return Array.from(bySubject.values());
};

// ── Roster for bulk entry: every student in the section, plus any existing
//    chapter-test row for this exact subject+chapter+date (so re-opening
//    the form to edit shows previously-saved marks instead of blanks) ──
export const getMyClassRosterForChapterTestService = async (
  user: TeacherUser,
  academicYearId: string,
  subjectId: string,
  chapterName?: string,
  testDate?: string
) => {
  if (!subjectId) throw new Error("subjectId is required");
  const section = await getMySectionContext(user, academicYearId);

  const enrollments = await prisma.enrollment.findMany({
    where: { sectionId: section.id, academicYearId, tenantId: user.tenantId, isDeleted: false, status: "active" },
    select: { studentId: true, rollNumber: true },
  });
  const studentIds = enrollments.map((e) => e.studentId);
  if (studentIds.length === 0) return { section, students: [] };

  const students = await prisma.student.findMany({
    where: { id: { in: studentIds }, tenantId: user.tenantId, isDeleted: false },
    select: { id: true, firstName: true, lastName: true, rollNumber: true },
    orderBy: { firstName: "asc" },
  });
  const rollByEnrollment = new Map<string, string | null>();
  for (const e of enrollments) rollByEnrollment.set(e.studentId, e.rollNumber);

  type ExistingRow = {
    studentId: string;
    marksObtained: number | null;
    isAbsent: boolean;
    remarks: string | null;
  };
  let existing: ExistingRow[] = [];
  const existingByStudent = new Map<string, ExistingRow>();

  if (chapterName && testDate) {
    const day = new Date(testDate);
    const dayStart = new Date(day.getFullYear(), day.getMonth(), day.getDate(), 0, 0, 0);
    const dayEnd = new Date(day.getFullYear(), day.getMonth(), day.getDate(), 23, 59, 59, 999);
    existing = await prisma.chapterTest.findMany({
      where: {
        tenantId: user.tenantId,
        subjectId,
        classId: section.classId,
        sectionId: section.id,
        academicYearId,
        chapterName,
        testDate: { gte: dayStart, lte: dayEnd },
        studentId: { in: studentIds },
        isDeleted: false,
      },
      select: { studentId: true, marksObtained: true, isAbsent: true, remarks: true },
    });
    for (const row of existing) existingByStudent.set(row.studentId, row);
  }

  return {
    section,
    students: students.map((s) => {
      const prior = existingByStudent.get(s.id);
      return {
        studentId: s.id,
        name: `${s.firstName} ${s.lastName}`,
        rollNumber: rollByEnrollment.get(s.id) || s.rollNumber || null,
        marksObtained: prior?.marksObtained ?? null,
        isAbsent: prior?.isAbsent ?? false,
        remarks: prior?.remarks ?? "",
      };
    }),
  };
};

// ── Bulk save: one subject + chapter + date + maxMarks, marks for every
//    student in the section in a single call (upsert per student) ──
export const bulkSaveChapterTestService = async (
  user: TeacherUser,
  academicYearId: string,
  data: {
    subjectId: string;
    chapterName: string;
    testDate: string;
    maxMarks: number;
    entries: Array<{ studentId: string; marksObtained?: number | null; isAbsent?: boolean; remarks?: string }>;
  }
) => {
  const { subjectId, chapterName, testDate, maxMarks, entries } = data;
  if (!subjectId) throw new Error("subjectId is required");
  if (!chapterName?.trim()) throw new Error("chapterName is required");
  if (!testDate) throw new Error("testDate is required");
  if (!maxMarks || maxMarks <= 0) throw new Error("maxMarks must be a positive number");
  if (!Array.isArray(entries) || entries.length === 0) throw new Error("At least one student entry is required");

  const section = await getMySectionContext(user, academicYearId);

  // Make sure every targeted student is actually in this teacher's section.
  const enrollments = await prisma.enrollment.findMany({
    where: { sectionId: section.id, academicYearId, tenantId: user.tenantId, isDeleted: false, status: "active" },
    select: { studentId: true },
  });
  const validIds = new Set(enrollments.map((e) => e.studentId));

  const parsedDate = new Date(testDate);
  const dayStart = new Date(parsedDate.getFullYear(), parsedDate.getMonth(), parsedDate.getDate(), 0, 0, 0);
  const dayEnd = new Date(parsedDate.getFullYear(), parsedDate.getMonth(), parsedDate.getDate(), 23, 59, 59, 999);

  // Fetch ALL existing rows for this subject+chapter+day in ONE query
  // (instead of one findFirst per student) so we know up-front which
  // students need an update vs. a create.
  const targetIds = entries.filter((e) => validIds.has(e.studentId)).map((e) => e.studentId);
  const existingRows = targetIds.length
    ? await prisma.chapterTest.findMany({
        where: {
          tenantId: user.tenantId,
          studentId: { in: targetIds },
          subjectId,
          chapterName,
          testDate: { gte: dayStart, lte: dayEnd },
          isDeleted: false,
        },
        select: { id: true, studentId: true },
      })
    : [];
  const existingIdByStudent = new Map<string, string>();
  for (const r of existingRows) {
    existingIdByStudent.set(r.studentId, r.id);
  }

  // Run every student's save in PARALLEL (not one-at-a-time) — this is
  // what actually cuts save time for a full class down from seconds to
  // a fraction of a second.
  const savePromises = entries.map(async (entry) => {
    if (!validIds.has(entry.studentId)) {
      return { studentId: entry.studentId, ok: false, error: "Student not in your section" };
    }
    try {
      const isAbsent = !!entry.isAbsent;
      const marksObtained = isAbsent ? null : entry.marksObtained ?? null;
      const existingId = existingIdByStudent.get(entry.studentId);

      if (existingId) {
        await prisma.chapterTest.update({
          where: { id: existingId, tenantId: user.tenantId },
          data: {
            marksObtained: marksObtained ?? undefined,
            isAbsent,
            maxMarks,
            remarks: entry.remarks || null,
          },
        });
      } else {
        await prisma.chapterTest.create({
          data: {
            tenantId: user.tenantId!,
            studentId: entry.studentId,
            subjectId,
            classId: section.classId,
            sectionId: section.id,
            academicYearId,
            chapterName,
            testDate: parsedDate,
            marksObtained: marksObtained ?? undefined,
            maxMarks,
            isAbsent,
            remarks: entry.remarks || null,
            uploadedBy: user.userId!,
          },
        });
      }
      return { studentId: entry.studentId, ok: true };
    } catch (err: any) {
      return { studentId: entry.studentId, ok: false, error: err.message };
    }
  });

  const results = await Promise.all(savePromises);

  return { saved: results.filter((r) => r.ok).length, failed: results.filter((r) => !r.ok).length, results };
};
