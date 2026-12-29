import prisma from "../../utils/prisma";

// ONLY file in this module allowed to import Prisma (Implementation
// Blueprint v1.0 §6 standard).

export const cbcsRepository = {
  createProgram: (tenantId: string, data: any) =>
    prisma.program.create({
      data: {
        tenantId, departmentId: data.departmentId || null, code: data.code, name: data.name,
        degreeLevel: data.degreeLevel, totalSemesters: Number(data.totalSemesters), totalCredits: Number(data.totalCredits),
      },
    }),

  findPrograms: (tenantId: string) =>
    prisma.program.findMany({ where: { tenantId, isDeleted: false }, orderBy: { name: "asc" } }),

  findProgramById: (tenantId: string, id: string) =>
    prisma.program.findFirst({ where: { id, tenantId, isDeleted: false } }),

  createCourse: (tenantId: string, programId: string, data: any) =>
    prisma.curriculumCourse.create({
      data: {
        tenantId, programId, semesterNo: Number(data.semesterNo), courseCode: data.courseCode, title: data.title,
        category: data.category, credits: Number(data.credits),
        lectureHrs: data.lectureHrs !== undefined ? Number(data.lectureHrs) : 3,
        tutorialHrs: data.tutorialHrs !== undefined ? Number(data.tutorialHrs) : 0,
        practicalHrs: data.practicalHrs !== undefined ? Number(data.practicalHrs) : 0,
        prerequisites: data.prerequisites || [],
      },
    }),

  findCoursesForProgram: (tenantId: string, programId: string) =>
    prisma.curriculumCourse.findMany({ where: { tenantId, programId, isDeleted: false }, orderBy: [{ semesterNo: "asc" }, { courseCode: "asc" }] }),

  findCourseById: (tenantId: string, id: string) =>
    prisma.curriculumCourse.findFirst({ where: { id, tenantId, isDeleted: false } }),

  findRegistration: (tenantId: string, studentId: string, courseId: string, academicYearId: string, attemptType: string) =>
    prisma.studentCourseRegistration.findFirst({ where: { tenantId, studentId, courseId, academicYearId, attemptType } }),

  createRegistration: (tenantId: string, data: any) =>
    prisma.studentCourseRegistration.create({
      data: {
        tenantId, studentId: data.studentId, courseId: data.courseId, academicYearId: data.academicYearId,
        semesterNo: Number(data.semesterNo), attemptType: data.attemptType || "REGULAR",
      },
    }),

  findRegistrationsForStudent: (tenantId: string, studentId: string, academicYearId?: string) =>
    prisma.studentCourseRegistration.findMany({
      where: { tenantId, studentId, isDeleted: false, ...(academicYearId && { academicYearId }) },
      include: { course: true },
      orderBy: { semesterNo: "asc" },
    }),

  findRegistrationById: (tenantId: string, id: string) =>
    prisma.studentCourseRegistration.findFirst({ where: { id, tenantId, isDeleted: false } }),

  updateRegistration: (id: string, data: any) => prisma.studentCourseRegistration.update({ where: { id }, data }),

  upsertCoPoMapping: (tenantId: string, courseId: string, coCode: string, poCode: string, level: number) =>
    prisma.coPoMapping.upsert({
      where: { tenantId_courseId_coCode_poCode: { tenantId, courseId, coCode, poCode } },
      update: { level },
      create: { tenantId, courseId, coCode, poCode, level },
    }),

  findCoPoMappingsForCourse: (tenantId: string, courseId: string) =>
    prisma.coPoMapping.findMany({ where: { tenantId, courseId }, orderBy: [{ coCode: "asc" }, { poCode: "asc" }] }),

  studentBelongsToTenant: (tenantId: string, studentId: string) =>
    prisma.student.findFirst({ where: { id: studentId, tenantId, isDeleted: false } }),
};
