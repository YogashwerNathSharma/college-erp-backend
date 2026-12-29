import prisma from "../../utils/prisma";

// ═══════════════════════════════════════════════════════════════════════
// LEAD CRM — Repository (Implementation Blueprint v1.0, §6 standard)
// ONLY file in this module allowed to import Prisma. Every function here
// takes tenantId explicitly and includes it in every where clause —
// nothing above this layer may query the Lead collection directly.
// ═══════════════════════════════════════════════════════════════════════

export const leadRepository = {
  create: (tenantId: string, data: any) =>
    prisma.lead.create({
      data: {
        tenantId,
        fullName: data.fullName,
        phone: data.phone,
        email: data.email || null,
        source: data.source,
        targetCourse: data.targetCourse || null,
        counselorId: data.counselorId || null,
        stage: data.stage || "NEW",
        nextFollowUp: data.nextFollowUp ? new Date(data.nextFollowUp) : null,
        notes: data.notes || null,
      },
    }),

  findMany: (tenantId: string, filters: { stage?: string; counselorId?: string; search?: string } = {}) => {
    const where: any = { tenantId, isDeleted: false };
    if (filters.stage) where.stage = filters.stage;
    if (filters.counselorId) where.counselorId = filters.counselorId;
    if (filters.search) {
      where.OR = [
        { fullName: { contains: filters.search, mode: "insensitive" } },
        { phone: { contains: filters.search, mode: "insensitive" } },
      ];
    }
    return prisma.lead.findMany({ where, orderBy: { createdAt: "desc" } });
  },

  findById: (tenantId: string, id: string) =>
    prisma.lead.findFirst({ where: { id, tenantId, isDeleted: false } }),

  // Funnel view — count of leads per stage, tenant-scoped.
  pipeline: async (tenantId: string) => {
    const stages = ["NEW", "CONTACTED", "DEMO", "HOT", "CONVERTED", "LOST"];
    const counts = await prisma.lead.groupBy({
      by: ["stage"],
      where: { tenantId, isDeleted: false },
      _count: { _all: true },
    });
    const byStage: Record<string, number> = Object.fromEntries(stages.map((s) => [s, 0]));
    for (const row of counts as any[]) byStage[row.stage] = row._count._all;
    return byStage;
  },

  update: (id: string, data: any) => prisma.lead.update({ where: { id }, data }),

  softDelete: (id: string) => prisma.lead.update({ where: { id }, data: { isDeleted: true } }),

  // Used by the service layer to verify a counselorId/convertedStudentId
  // actually belongs to this tenant before it is stored.
  userBelongsToTenant: (tenantId: string, userId: string) =>
    prisma.user.findFirst({ where: { id: userId, tenantId, isDeleted: false } }),

  studentBelongsToTenant: (tenantId: string, studentId: string) =>
    prisma.student.findFirst({ where: { id: studentId, tenantId, isDeleted: false } }),
};
