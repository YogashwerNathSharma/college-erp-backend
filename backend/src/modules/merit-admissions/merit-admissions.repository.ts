import prisma from "../../utils/prisma";

// ONLY file in this module allowed to import Prisma (Implementation
// Blueprint v1.0 §6 standard).

export const meritRepository = {
  createApplication: (tenantId: string, data: any) =>
    prisma.meritApplication.create({
      data: {
        tenantId, applicantName: data.applicantName, email: data.email || null, phone: data.phone,
        programCode: data.programCode, category: data.category || "GENERAL", entranceScore: Number(data.entranceScore),
      },
    }),

  findApplications: (tenantId: string, filters: { programCode?: string; category?: string; status?: string } = {}) => {
    const where: any = { tenantId, isDeleted: false };
    if (filters.programCode) where.programCode = filters.programCode;
    if (filters.category) where.category = filters.category;
    if (filters.status) where.status = filters.status;
    return prisma.meritApplication.findMany({ where, orderBy: { entranceScore: "desc" } });
  },

  findApplicationById: (tenantId: string, id: string) =>
    prisma.meritApplication.findFirst({ where: { id, tenantId, isDeleted: false } }),

  updateApplication: (id: string, data: any) => prisma.meritApplication.update({ where: { id }, data }),

  // Bulk-rank every APPLIED/MERIT_LISTED application within one
  // programCode+category by entranceScore descending.
  findForMeritList: (tenantId: string, programCode: string, category: string) =>
    prisma.meritApplication.findMany({
      where: { tenantId, programCode, category, isDeleted: false, status: { in: ["APPLIED", "MERIT_LISTED"] } },
      orderBy: { entranceScore: "desc" },
    }),

  bulkSetRankAndStatus: (ids: string[], rankMap: Record<string, number>) =>
    Promise.all(ids.map((id) => prisma.meritApplication.update({ where: { id }, data: { meritRank: rankMap[id], status: "MERIT_LISTED" } }))),

  upsertSeatMatrix: (tenantId: string, programCode: string, academicYearId: string, category: string, totalSeats: number) =>
    prisma.seatMatrixEntry.upsert({
      where: { tenantId_programCode_academicYearId_category: { tenantId, programCode, academicYearId, category } },
      update: { totalSeats },
      create: { tenantId, programCode, academicYearId, category, totalSeats },
    }),

  findSeatMatrix: (tenantId: string, programCode?: string, academicYearId?: string) =>
    prisma.seatMatrixEntry.findMany({
      where: { tenantId, ...(programCode && { programCode }), ...(academicYearId && { academicYearId }) },
      orderBy: [{ programCode: "asc" }, { category: "asc" }],
    }),

  findSeatMatrixEntry: (tenantId: string, programCode: string, academicYearId: string, category: string) =>
    prisma.seatMatrixEntry.findFirst({ where: { tenantId, programCode, academicYearId, category } }),

  incrementFilledSeats: (id: string) => prisma.seatMatrixEntry.update({ where: { id }, data: { filledSeats: { increment: 1 } } }),

  createRound: (tenantId: string, programCode: string, roundNo: number) =>
    prisma.counselingRound.create({ data: { tenantId, programCode, roundNo } }),

  findRound: (tenantId: string, programCode: string, roundNo: number) =>
    prisma.counselingRound.findFirst({ where: { tenantId, programCode, roundNo } }),

  studentBelongsToTenant: (tenantId: string, studentId: string) =>
    prisma.student.findFirst({ where: { id: studentId, tenantId, isDeleted: false } }),
};
