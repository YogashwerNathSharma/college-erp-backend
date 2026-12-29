import prisma from "../../utils/prisma";

// ONLY file in this module allowed to import Prisma (Implementation
// Blueprint v1.0 §6 standard).

export const researchRepository = {
  createScholar: (tenantId: string, data: any) =>
    prisma.phdScholar.create({
      data: { tenantId, studentId: data.studentId, supervisorId: data.supervisorId, researchArea: data.researchArea, admittedAt: new Date(data.admittedAt) },
    }),

  findScholars: (tenantId: string, filters: { supervisorId?: string; stage?: string } = {}) =>
    prisma.phdScholar.findMany({ where: { tenantId, isDeleted: false, ...filters }, orderBy: { admittedAt: "desc" } }),

  findScholarById: (tenantId: string, id: string) =>
    prisma.phdScholar.findFirst({ where: { id, tenantId, isDeleted: false } }),

  updateScholar: (id: string, data: any) => prisma.phdScholar.update({ where: { id }, data }),

  // Count how many ACTIVE scholars a supervisor already has, for guide
  // quota enforcement.
  countActiveForSupervisor: (tenantId: string, supervisorId: string) =>
    prisma.phdScholar.count({ where: { tenantId, supervisorId, isDeleted: false, stage: { not: "AWARDED" } } }),

  createGrant: (tenantId: string, data: any) =>
    prisma.researchGrant.create({
      data: { tenantId, agency: data.agency, projectTitle: data.projectTitle, piTeacherId: data.piTeacherId, sanctionedAmt: Number(data.sanctionedAmt) },
    }),

  findGrants: (tenantId: string, filters: { agency?: string; status?: string } = {}) =>
    prisma.researchGrant.findMany({ where: { tenantId, isDeleted: false, ...filters }, orderBy: { createdAt: "desc" } }),

  findGrantById: (tenantId: string, id: string) =>
    prisma.researchGrant.findFirst({ where: { id, tenantId, isDeleted: false } }),

  updateGrant: (id: string, data: any) => prisma.researchGrant.update({ where: { id }, data }),

  studentBelongsToTenant: (tenantId: string, studentId: string) =>
    prisma.student.findFirst({ where: { id: studentId, tenantId, isDeleted: false } }),

  teacherBelongsToTenant: (tenantId: string, teacherId: string) =>
    prisma.teacher.findFirst({ where: { id: teacherId, tenantId, isDeleted: false } }),
};
