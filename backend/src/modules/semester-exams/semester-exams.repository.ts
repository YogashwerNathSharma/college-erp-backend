import prisma from "../../utils/prisma";

// ONLY file in this module allowed to import Prisma (Implementation
// Blueprint v1.0 §6 standard). Separate entirely from the existing
// School exam tables (Exam/AdmitCard/ExamResult) — never queried here.

export const semesterExamsRepository = {
  createSession: (tenantId: string, data: any) =>
    prisma.semesterExamSession.create({
      data: {
        tenantId, academicYearId: data.academicYearId, semesterNo: Number(data.semesterNo),
        examName: data.examName, startDate: new Date(data.startDate), endDate: new Date(data.endDate),
      },
    }),

  findSessions: (tenantId: string) =>
    prisma.semesterExamSession.findMany({ where: { tenantId, isDeleted: false }, orderBy: { startDate: "desc" } }),

  findSessionById: (tenantId: string, id: string) =>
    prisma.semesterExamSession.findFirst({ where: { id, tenantId, isDeleted: false } }),

  upsertMarksEntry: (tenantId: string, examSessionId: string, studentId: string, courseId: string, data: any) =>
    prisma.semesterMarksEntry.upsert({
      where: { tenantId_examSessionId_studentId_courseId: { tenantId, examSessionId, studentId, courseId } },
      update: data,
      create: { tenantId, examSessionId, studentId, courseId, ...data },
    }),

  findMarksForSession: (tenantId: string, examSessionId: string, studentId?: string) =>
    prisma.semesterMarksEntry.findMany({ where: { tenantId, examSessionId, ...(studentId && { studentId }) } }),

  findMarksEntryById: (tenantId: string, id: string) =>
    prisma.semesterMarksEntry.findFirst({ where: { id, tenantId } }),

  findRegistration: (tenantId: string, studentId: string, courseId: string, academicYearId: string) =>
    prisma.studentCourseRegistration.findFirst({ where: { tenantId, studentId, courseId, academicYearId, attemptType: "REGULAR" } }),

  updateRegistration: (id: string, data: any) => prisma.studentCourseRegistration.update({ where: { id }, data }),

  findRegistrationsForStudentSemester: (tenantId: string, studentId: string, academicYearId: string, semesterNo: number) =>
    prisma.studentCourseRegistration.findMany({ where: { tenantId, studentId, academicYearId, semesterNo, isDeleted: false }, include: { course: true } }),

  findBacklogs: (tenantId: string, studentId: string) =>
    prisma.studentCourseRegistration.findMany({ where: { tenantId, studentId, status: "ATKT", isDeleted: false }, include: { course: true } }),

  createRevaluation: (tenantId: string, marksEntryId: string, studentId: string, originalTotal: number) =>
    prisma.revaluationRequest.create({ data: { tenantId, marksEntryId, studentId, originalTotal } }),

  findRevaluationById: (tenantId: string, id: string) =>
    prisma.revaluationRequest.findFirst({ where: { id, tenantId } }),

  updateRevaluation: (id: string, data: any) => prisma.revaluationRequest.update({ where: { id }, data }),

  studentBelongsToTenant: (tenantId: string, studentId: string) =>
    prisma.student.findFirst({ where: { id: studentId, tenantId, isDeleted: false } }),

  courseById: (tenantId: string, id: string) =>
    prisma.curriculumCourse.findFirst({ where: { id, tenantId, isDeleted: false } }),
};
