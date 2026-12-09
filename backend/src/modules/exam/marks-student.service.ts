// marks-student.service.ts
// Save marks for ONE student of an exam. Only that student's rows are replaced;
// every other student's marks are left untouched.

import prisma from "../../utils/prisma";
import { validateMarksPayload, resolveMarkStatus } from "./marks-validation.service";

export const saveStudentMarksService = async (
  examId: string,
  studentId: string,
  marks: any[],
  tenantId: string
) => {
  // Make sure the exam belongs to this tenant
  const exam = await prisma.exam.findFirst({
    where: { id: examId, tenantId, isDeleted: false },
  });
  if (!exam) throw new Error("Exam not found");

  // Make sure the student is enrolled in this exam's class and academic year
  const enrolled = await prisma.enrollment.findFirst({
    where: {
      studentId,
      classId: exam.classId,
      academicYearId: exam.academicYearId,
      tenantId,
      isDeleted: false,
    },
    select: { id: true },
  });
  if (!enrolled) throw new Error("Student is not enrolled in this exam's class");

  // Same checks as the whole-class save: subject belongs to the class,
  // marks are numbers between 0 and the subject max.
  await validateMarksPayload(
    examId,
    (marks || []).filter((m: any) => m && m.subjectId).map((m: any) => ({ ...m, studentId })),
    tenantId
  );

  const rows = (marks || [])
    .filter((m: any) => m && m.subjectId)
    .map((m: any) => {
      const status = resolveMarkStatus(m);
      const didNotAppear = status !== "PRESENT";
      return {
        examId,
        studentId,
        subjectId: m.subjectId,
        marksObtained: didNotAppear ? 0 : (Number(m.marksObtained) || 0),
        isAbsent: didNotAppear,
        status,
        tenantId,
      };
    });

  // Replace only this student's marks for this exam
  // Nothing valid → leave existing marks alone. Otherwise delete + insert
  // together so a failed insert never loses the old marks.
  if (rows.length === 0) return { saved: 0, studentId };
  await prisma.$transaction([
    prisma.marksEntry.deleteMany({ where: { examId, studentId, tenantId } }),
    prisma.marksEntry.createMany({ data: rows }),
  ]);

  return { saved: rows.length, studentId };
};
