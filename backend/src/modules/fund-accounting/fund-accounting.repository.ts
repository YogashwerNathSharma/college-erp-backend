import prisma from "../../utils/prisma";

// ONLY file in this module allowed to import Prisma (Implementation
// Blueprint v1.0 §6 standard). `grantId`/`scholarId` queries here READ
// the existing ResearchGrant/PhdScholar rows only to verify ownership —
// never write to them.

export const fundRepository = {
  createLedgerEntry: (tenantId: string, data: any) =>
    prisma.fundLedgerEntry.create({
      data: {
        tenantId, grantId: data.grantId || null, campusId: data.campusId || null, entryType: data.entryType,
        category: data.category, amount: Number(data.amount), description: data.description || null,
        entryDate: new Date(data.entryDate), documentUrl: data.documentUrl || null,
      },
    }),

  findLedgerEntries: (tenantId: string, filters: { grantId?: string; campusId?: string } = {}) =>
    prisma.fundLedgerEntry.findMany({ where: { tenantId, isDeleted: false, ...filters }, orderBy: { entryDate: "desc" } }),

  sumUtilizedForGrantInPeriod: async (tenantId: string, grantId: string, periodStart: Date, periodEnd: Date) => {
    const rows = await prisma.fundLedgerEntry.findMany({
      where: { tenantId, grantId, isDeleted: false, entryType: "EXPENSE", entryDate: { gte: periodStart, lte: periodEnd } },
    });
    return rows.reduce((sum, r) => sum + r.amount, 0);
  },

  createUC: (tenantId: string, grantId: string, periodStart: Date, periodEnd: Date, totalUtilized: number) =>
    prisma.utilizationCertificate.create({ data: { tenantId, grantId, periodStart, periodEnd, totalUtilized } }),

  findUCs: (tenantId: string, grantId?: string) =>
    prisma.utilizationCertificate.findMany({ where: { tenantId, ...(grantId && { grantId }) }, orderBy: { generatedAt: "desc" } }),

  updateUC: (id: string, status: string) => prisma.utilizationCertificate.update({ where: { id }, data: { status } }),

  findUCById: (tenantId: string, id: string) => prisma.utilizationCertificate.findFirst({ where: { id, tenantId } }),

  createTender: (tenantId: string, data: any) =>
    prisma.tender.create({ data: { tenantId, title: data.title, estimatedValue: Number(data.estimatedValue) } }),

  findTenders: (tenantId: string, status?: string) =>
    prisma.tender.findMany({ where: { tenantId, isDeleted: false, ...(status && { status }) }, orderBy: { createdAt: "desc" } }),

  findTenderById: (tenantId: string, id: string) => prisma.tender.findFirst({ where: { id, tenantId, isDeleted: false } }),

  updateTender: (id: string, data: any) => prisma.tender.update({ where: { id }, data }),

  createPO: (tenantId: string, data: any) =>
    prisma.purchaseOrder.create({ data: { tenantId, tenderId: data.tenderId || null, vendorName: data.vendorName, amount: Number(data.amount) } }),

  findPOs: (tenantId: string, status?: string) =>
    prisma.purchaseOrder.findMany({ where: { tenantId, isDeleted: false, ...(status && { status }) }, orderBy: { poDate: "desc" } }),

  findPOById: (tenantId: string, id: string) => prisma.purchaseOrder.findFirst({ where: { id, tenantId, isDeleted: false } }),

  updatePO: (id: string, data: any) => prisma.purchaseOrder.update({ where: { id }, data }),

  createStipend: (tenantId: string, data: any) =>
    prisma.stipendPayment.upsert({
      where: { tenantId_scholarId_month: { tenantId, scholarId: data.scholarId, month: data.month } },
      update: { amount: Number(data.amount), stipendType: data.stipendType },
      create: { tenantId, scholarId: data.scholarId, stipendType: data.stipendType, amount: Number(data.amount), month: data.month },
    }),

  findStipends: (tenantId: string, scholarId?: string) =>
    prisma.stipendPayment.findMany({ where: { tenantId, ...(scholarId && { scholarId }) }, orderBy: { month: "desc" } }),

  findStipendById: (tenantId: string, id: string) => prisma.stipendPayment.findFirst({ where: { id, tenantId } }),

  markStipendPaid: (id: string) => prisma.stipendPayment.update({ where: { id }, data: { status: "PAID" } }),

  grantBelongsToTenant: (tenantId: string, grantId: string) => prisma.researchGrant.findFirst({ where: { id: grantId, tenantId, isDeleted: false } }),

  scholarBelongsToTenant: (tenantId: string, scholarId: string) => prisma.phdScholar.findFirst({ where: { id: scholarId, tenantId, isDeleted: false } }),
};
