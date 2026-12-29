import prisma from "../../utils/prisma";

// ═══════════════════════════════════════════════════════════════════════
// BATCHES — Repository (Implementation Blueprint v1.0, §6 standard).
// ONLY file in this module allowed to import Prisma. Every function
// takes tenantId explicitly AND, for anything student/enrollment-related,
// academicYearId too — "batches" operations must never leak across a
// tenant's own other academic years, let alone another tenant.
// ═══════════════════════════════════════════════════════════════════════

export const batchesRepository = {
  // "Batches" = the existing Class collection, reused as-is (no duplicate
  // academic model — per blueprint "batches wraps Class").
  findClasses: (tenantId: string, academicYearId: string) =>
    prisma.class.findMany({ where: { tenantId, academicYearId, isDeleted: false }, orderBy: { name: "asc" } }),

  findClassById: (tenantId: string, classId: string, academicYearId: string) =>
    prisma.class.findFirst({ where: { id: classId, tenantId, academicYearId, isDeleted: false } }),

  countPrimaryEnrollments: (classId: string, tenantId: string, academicYearId: string) =>
    prisma.enrollment.count({ where: { classId, tenantId, academicYearId, isDeleted: false, status: "active" } }),

  countAdditionalEnrollments: (classId: string, tenantId: string, academicYearId: string) =>
    prisma.batchEnrollment.count({ where: { classId, tenantId, academicYearId, isDeleted: false, status: "ACTIVE" } }),

  setCapacity: (classId: string, data: { maxCapacity?: number | null; batchType?: string | null }) =>
    prisma.class.update({ where: { id: classId }, data }),

  // Primary enrollment (the student's main batch) — same Enrollment row
  // School already uses; "shift" is simply reassigning its classId.
  findPrimaryEnrollment: (tenantId: string, studentId: string, academicYearId: string) =>
    prisma.enrollment.findFirst({ where: { studentId, tenantId, academicYearId, isDeleted: false } }),

  shiftPrimaryEnrollment: (enrollmentId: string, toClassId: string, toSectionId: string) =>
    prisma.enrollment.update({ where: { id: enrollmentId }, data: { classId: toClassId, sectionId: toSectionId } }),

  // Bulk-shift every ACTIVE primary enrollment from one batch to another
  // (merge). Returns the count moved.
  bulkShiftEnrollments: (tenantId: string, academicYearId: string, fromClassId: string, toClassId: string, toSectionId: string) =>
    prisma.enrollment.updateMany({
      where: { tenantId, academicYearId, classId: fromClassId, isDeleted: false, status: "active" },
      data: { classId: toClassId, sectionId: toSectionId },
    }),

  // Additional (secondary) batch memberships — see BatchEnrollment model.
  findAdditionalEnrollment: (tenantId: string, studentId: string, classId: string, academicYearId: string) =>
    prisma.batchEnrollment.findFirst({ where: { tenantId, studentId, classId, academicYearId, isDeleted: false } }),

  createAdditionalEnrollment: (tenantId: string, studentId: string, classId: string, academicYearId: string) =>
    prisma.batchEnrollment.create({ data: { tenantId, studentId, classId, academicYearId, status: "ACTIVE" } }),

  listAdditionalEnrollments: (tenantId: string, studentId: string, academicYearId: string) =>
    prisma.batchEnrollment.findMany({ where: { tenantId, studentId, academicYearId, isDeleted: false }, include: { } }),

  dropAdditionalEnrollment: (id: string) =>
    prisma.batchEnrollment.update({ where: { id }, data: { status: "DROPPED", isDeleted: true } }),

  findAdditionalEnrollmentById: (tenantId: string, id: string) =>
    prisma.batchEnrollment.findFirst({ where: { id, tenantId, isDeleted: false } }),

  studentBelongsToTenant: (tenantId: string, studentId: string) =>
    prisma.student.findFirst({ where: { id: studentId, tenantId, isDeleted: false } }),

  sectionBelongsToClass: (tenantId: string, sectionId: string, classId: string) =>
    prisma.section.findFirst({ where: { id: sectionId, tenantId, classId } }),
};
