// ─────────────────────────────────────────────────────────────
// STUDENT PORTAL — CHAPTER TEST (read-only, subject-wise)
// Shows chapter-test results the class teacher has entered,
// grouped by subject. If the student was marked absent for a
// test, that shows clearly instead of a score.
// ─────────────────────────────────────────────────────────────

import prisma from "../../utils/prisma";
import { resolveStudentIdFromUser } from "../../utils/resolveStudentFromUser";

export const getMyChapterTestsService = async (userId: string, tenantId: string) => {
  const studentId = await resolveStudentIdFromUser(userId, tenantId);
  if (!studentId) throw new Error("Student record not found for this user");

  const rows = await prisma.chapterTest.findMany({
    where: { tenantId, studentId, isDeleted: false },
    orderBy: { testDate: "desc" },
  });

  const subjectIds = Array.from(new Set(rows.map((r) => r.subjectId)));
  const subjects = subjectIds.length
    ? await prisma.subject.findMany({ where: { id: { in: subjectIds } }, select: { id: true, name: true } })
    : [];
  const subjectNameById = new Map<string, string>();
  for (const s of subjects) subjectNameById.set(s.id, s.name);

  // Group subject-wise for the student UI.
  const bySubject = new Map<string, { subjectId: string; subjectName: string; tests: any[] }>();
  for (const r of rows) {
    const key = r.subjectId;
    if (!bySubject.has(key)) {
      bySubject.set(key, { subjectId: key, subjectName: subjectNameById.get(key) || "Subject", tests: [] });
    }
    bySubject.get(key)!.tests.push({
      id: r.id,
      chapterName: r.chapterName,
      testDate: r.testDate,
      marksObtained: r.marksObtained,
      maxMarks: r.maxMarks,
      isAbsent: r.isAbsent,
      remarks: r.remarks,
    });
  }

  return Array.from(bySubject.values());
};
