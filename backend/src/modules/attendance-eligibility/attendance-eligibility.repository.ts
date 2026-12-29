import prisma from "../../utils/prisma";

// ONLY file in this module allowed to import Prisma (Implementation
// Blueprint v1.0 §6 standard).
//
// `countAttendanceForStudent` is READ-ONLY against the EXISTING
// Attendance model — it is the ONLY place this module ever touches that
// table, and it never writes to it. Every other function here only
// reads/writes this module's OWN tables (AttendanceEligibilityRule,
// ExamEligibilityRecord).

export const eligibilityRepository = {
  // READ-ONLY lookup against the existing Attendance model.
  countAttendanceForStudent: async (tenantId: string, studentId: string, classId: string, academicYearId: string) => {
    const [total, present] = await Promise.all([
      prisma.attendance.count({ where: { tenantId, studentId, classId, academicYearId, isDeleted: false } }),
      prisma.attendance.count({ where: { tenantId, studentId, classId, academicYearId, isDeleted: false, status: "PRESENT" as any } }),
    ]);
    return { total, present };
  },

  // Returns BOTH the year-specific and the tenant-wide (null) rule, if
  // present — the service layer picks the year-specific one first.
  findRules: (tenantId: string, academicYearId: string) =>
    prisma.attendanceEligibilityRule.findMany({
      where: { tenantId, isActive: true, OR: [{ academicYearId }, { academicYearId: null }] },
    }),

  upsertRule: (tenantId: string, academicYearId: string | null, minAttendancePct: number) =>
    academicYearId
      ? prisma.attendanceEligibilityRule.create({ data: { tenantId, academicYearId, minAttendancePct } })
      : prisma.attendanceEligibilityRule.create({ data: { tenantId, minAttendancePct } }),

  upsertRecord: (tenantId: string, studentId: string, academicYearId: string, semesterNo: number, data: any) =>
    prisma.examEligibilityRecord.upsert({
      where: { tenantId_studentId_academicYearId_semesterNo: { tenantId, studentId, academicYearId, semesterNo } },
      update: data,
      create: { tenantId, studentId, academicYearId, semesterNo, ...data },
    }),

  findRecord: (tenantId: string, studentId: string, academicYearId: string, semesterNo: number) =>
    prisma.examEligibilityRecord.findFirst({ where: { tenantId, studentId, academicYearId, semesterNo } }),

  findDebarredForClass: (tenantId: string, classId: string, academicYearId: string, semesterNo: number) =>
    prisma.examEligibilityRecord.findMany({ where: { tenantId, classId, academicYearId, semesterNo, isEligible: false } }),

  findRecordById: (tenantId: string, id: string) =>
    prisma.examEligibilityRecord.findFirst({ where: { id, tenantId } }),

  updateRecord: (id: string, data: any) => prisma.examEligibilityRecord.update({ where: { id }, data }),

  studentsEnrolledInClass: (tenantId: string, classId: string, academicYearId: string) =>
    prisma.enrollment.findMany({ where: { tenantId, classId, academicYearId, isDeleted: false, status: "active" }, select: { studentId: true } }),

  studentBelongsToTenant: (tenantId: string, studentId: string) =>
    prisma.student.findFirst({ where: { id: studentId, tenantId, isDeleted: false } }),
};
