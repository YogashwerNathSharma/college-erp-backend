import prisma from "../../utils/prisma";

// ONLY file in this module allowed to import Prisma (Implementation
// Blueprint v1.0 §6 standard). CO-PO data itself lives on the EXISTING
// `CoPoMapping` model (cbcs-curriculum) — read/written here, never
// duplicated into a new table.

export const accreditationRepository = {
  findCoPoMappingsForCourse: (tenantId: string, courseId: string) =>
    prisma.coPoMapping.findMany({ where: { tenantId, courseId }, orderBy: [{ coCode: "asc" }, { poCode: "asc" }] }),

  updateAttainment: (id: string, attainment: number) => prisma.coPoMapping.update({ where: { id }, data: { attainment } }),

  courseById: (tenantId: string, id: string) =>
    prisma.curriculumCourse.findFirst({ where: { id, tenantId, isDeleted: false } }),

  findRegistrationsForCourse: (tenantId: string, courseId: string) =>
    prisma.studentCourseRegistration.findMany({ where: { tenantId, courseId, isDeleted: false, attemptType: "REGULAR" } }),

  createEvidence: (tenantId: string, data: any) =>
    prisma.evidenceDocument.create({
      data: {
        tenantId, category: data.category, criteriaCode: data.criteriaCode || null, title: data.title,
        fileUrl: data.fileUrl || null, academicYearId: data.academicYearId || null, uploadedBy: data.uploadedBy || null,
      },
    }),

  findEvidence: (tenantId: string, category?: string) =>
    prisma.evidenceDocument.findMany({ where: { tenantId, isDeleted: false, ...(category && { category }) }, orderBy: { createdAt: "desc" } }),

  createCommittee: (tenantId: string, data: any) =>
    prisma.statutoryCommittee.create({
      data: { tenantId, name: data.name, membersJson: data.membersJson || [], constitutedDate: data.constitutedDate ? new Date(data.constitutedDate) : null },
    }),

  findCommittees: (tenantId: string) =>
    prisma.statutoryCommittee.findMany({ where: { tenantId, isDeleted: false, isActive: true }, orderBy: { name: "asc" } }),

  allPrograms: (tenantId: string) => prisma.program.findMany({ where: { tenantId, isDeleted: false } }),

  allCoursesForProgram: (tenantId: string, programId: string) =>
    prisma.curriculumCourse.findMany({ where: { tenantId, programId, isDeleted: false } }),
};
