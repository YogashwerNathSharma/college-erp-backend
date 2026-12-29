import prisma from "../../utils/prisma";

// ONLY file in this module allowed to import Prisma (Implementation
// Blueprint v1.0 §6 standard).

export const payoutsRepository = {
  createRule: (tenantId: string, data: any) =>
    prisma.facultyPayoutRule.create({
      data: {
        tenantId, teacherId: data.teacherId, model: data.model,
        rateAmount: Number(data.rateAmount), effectiveFrom: new Date(data.effectiveFrom),
        isActive: data.isActive !== undefined ? !!data.isActive : true,
      },
    }),

  findRules: (tenantId: string, teacherId?: string) =>
    prisma.facultyPayoutRule.findMany({ where: { tenantId, ...(teacherId && { teacherId }) }, orderBy: { effectiveFrom: "desc" } }),

  findActiveRuleForTeacher: (tenantId: string, teacherId: string) =>
    prisma.facultyPayoutRule.findFirst({ where: { tenantId, teacherId, isActive: true }, orderBy: { effectiveFrom: "desc" } }),

  deactivateOtherRules: (tenantId: string, teacherId: string, exceptId?: string) =>
    prisma.facultyPayoutRule.updateMany({
      where: { tenantId, teacherId, isActive: true, ...(exceptId && { id: { not: exceptId } }) },
      data: { isActive: false },
    }),

  upsertStatement: (tenantId: string, teacherId: string, month: string, data: any) =>
    prisma.facultyPayoutStatement.upsert({
      where: { tenantId_teacherId_month: { tenantId, teacherId, month } },
      update: data,
      create: { tenantId, teacherId, month, ...data },
    }),

  findStatements: (tenantId: string, filters: { teacherId?: string; month?: string; status?: string } = {}) => {
    const where: any = { tenantId };
    if (filters.teacherId) where.teacherId = filters.teacherId;
    if (filters.month) where.month = filters.month;
    if (filters.status) where.status = filters.status;
    return prisma.facultyPayoutStatement.findMany({ where, orderBy: [{ month: "desc" }, { createdAt: "desc" }] });
  },

  findStatementById: (tenantId: string, id: string) =>
    prisma.facultyPayoutStatement.findFirst({ where: { id, tenantId } }),

  updateStatementStatus: (id: string, status: string, approvedBy: string) =>
    prisma.facultyPayoutStatement.update({ where: { id }, data: { status, approvedBy, approvedAt: new Date() } }),

  teacherBelongsToTenant: (tenantId: string, teacherId: string) =>
    prisma.teacher.findFirst({ where: { id: teacherId, tenantId, isDeleted: false } }),
};
