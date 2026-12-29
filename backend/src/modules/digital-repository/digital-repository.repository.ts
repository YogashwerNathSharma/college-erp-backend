import prisma from "../../utils/prisma";

// ONLY file in this module allowed to import Prisma (Implementation
// Blueprint v1.0 §6 standard).

export const digitalRepoRepository = {
  createItem: (tenantId: string, data: any) =>
    prisma.digitalRepositoryItem.create({
      data: {
        tenantId, title: data.title, author: data.author, itemType: data.itemType,
        campusId: data.campusId || null, isbnOrDoi: data.isbnOrDoi || null, fileUrl: data.fileUrl || null,
        abstractText: data.abstractText || null, plagiarismPct: data.plagiarismPct !== undefined ? Number(data.plagiarismPct) : null,
        visibility: data.visibility || "RESTRICTED",
      },
    }),

  findItems: (tenantId: string, filters: { itemType?: string; campusId?: string } = {}) =>
    prisma.digitalRepositoryItem.findMany({ where: { tenantId, isDeleted: false, ...filters }, orderBy: { createdAt: "desc" } }),

  findItemById: (tenantId: string, id: string) => prisma.digitalRepositoryItem.findFirst({ where: { id, tenantId, isDeleted: false } }),

  updateItem: (id: string, data: any) => prisma.digitalRepositoryItem.update({ where: { id }, data }),

  createLoan: (tenantId: string, itemId: string, requestingCampusId: string) =>
    prisma.interLibraryLoan.create({ data: { tenantId, itemId, requestingCampusId } }),

  findLoanById: (tenantId: string, id: string) => prisma.interLibraryLoan.findFirst({ where: { id, tenantId } }),

  findLoans: (tenantId: string, filters: { itemId?: string; requestingCampusId?: string; status?: string } = {}) =>
    prisma.interLibraryLoan.findMany({ where: { tenantId, ...filters }, orderBy: { requestedAt: "desc" } }),

  updateLoan: (id: string, data: any) => prisma.interLibraryLoan.update({ where: { id }, data }),

  campusBelongsToTenant: (tenantId: string, campusId: string) => prisma.campus.findFirst({ where: { id: campusId, tenantId } }),
};
