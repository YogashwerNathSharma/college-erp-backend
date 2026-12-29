import prisma from "../../utils/prisma";

// ONLY file in this module allowed to import Prisma (Implementation
// Blueprint v1.0 §6 standard).

export const affiliationRepository = {
  createCollege: (tenantId: string, data: any) =>
    prisma.affiliatedCollege.create({
      data: { tenantId, aisheCode: data.aisheCode || null, name: data.name, approvedIntake: data.approvedIntake ? Number(data.approvedIntake) : 0, status: "PENDING" },
    }),

  findColleges: (tenantId: string, status?: string) =>
    prisma.affiliatedCollege.findMany({ where: { tenantId, isDeleted: false, ...(status && { status }) }, orderBy: { name: "asc" } }),

  findCollegeById: (tenantId: string, id: string) =>
    prisma.affiliatedCollege.findFirst({ where: { id, tenantId, isDeleted: false } }),

  updateCollege: (id: string, data: any) => prisma.affiliatedCollege.update({ where: { id }, data }),

  createInspection: (tenantId: string, collegeId: string, data: any) =>
    prisma.affiliationInspection.create({
      data: { tenantId, collegeId, inspectionDate: new Date(data.inspectionDate), inspectorName: data.inspectorName, findings: data.findings || null, recommendation: data.recommendation || "CONDITIONAL", reportUrl: data.reportUrl || null },
    }),

  findInspectionsForCollege: (tenantId: string, collegeId: string) =>
    prisma.affiliationInspection.findMany({ where: { tenantId, collegeId }, orderBy: { inspectionDate: "desc" } }),

  createExamFormBatch: (tenantId: string, collegeId: string, data: any) =>
    prisma.affiliationExamFormBatch.create({ data: { tenantId, collegeId, examSessionLabel: data.examSessionLabel, studentCount: Number(data.studentCount) } }),

  findExamFormBatchById: (tenantId: string, id: string) =>
    prisma.affiliationExamFormBatch.findFirst({ where: { id, tenantId } }),

  findExamFormBatches: (tenantId: string, collegeId?: string) =>
    prisma.affiliationExamFormBatch.findMany({ where: { tenantId, ...(collegeId && { collegeId }) }, orderBy: { submittedAt: "desc" } }),

  updateExamFormBatch: (id: string, data: any) => prisma.affiliationExamFormBatch.update({ where: { id }, data }),
};
