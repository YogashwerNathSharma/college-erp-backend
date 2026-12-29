import prisma from "../../utils/prisma";

// ONLY file in this module allowed to import Prisma (Implementation
// Blueprint v1.0 §6 standard).

export const studyMaterialsRepository = {
  createKit: (tenantId: string, data: any) =>
    prisma.studyKit.create({
      data: {
        tenantId, name: data.name, courseTag: data.courseTag || null,
        items: data.items || [], stockQuantity: data.stockQuantity !== undefined ? Number(data.stockQuantity) : 0,
        isActive: data.isActive !== undefined ? !!data.isActive : true,
      },
    }),

  findKits: (tenantId: string) =>
    prisma.studyKit.findMany({ where: { tenantId, isDeleted: false }, orderBy: { createdAt: "desc" } }),

  findKitById: (tenantId: string, id: string) =>
    prisma.studyKit.findFirst({ where: { id, tenantId, isDeleted: false } }),

  decrementStock: (id: string) => prisma.studyKit.update({ where: { id }, data: { stockQuantity: { decrement: 1 } } }),

  createIssue: (tenantId: string, kitId: string, studentId: string, barcodeCode: string) =>
    prisma.studyKitIssue.create({ data: { tenantId, kitId, studentId, barcodeCode } }),

  countIssuesForKit: (tenantId: string, kitId: string) =>
    prisma.studyKitIssue.count({ where: { tenantId, kitId, isDeleted: false } }),

  findIssueById: (tenantId: string, id: string) =>
    prisma.studyKitIssue.findFirst({ where: { id, tenantId, isDeleted: false } }),

  findIssueByBarcode: (tenantId: string, barcodeCode: string) =>
    prisma.studyKitIssue.findFirst({ where: { tenantId, barcodeCode, isDeleted: false } }),

  updateDispatch: (id: string, data: any) => prisma.studyKitIssue.update({ where: { id }, data }),

  findIssuesForKit: (tenantId: string, kitId: string) =>
    prisma.studyKitIssue.findMany({ where: { tenantId, kitId, isDeleted: false }, orderBy: { issuedAt: "desc" } }),

  studentBelongsToTenant: (tenantId: string, studentId: string) =>
    prisma.student.findFirst({ where: { id: studentId, tenantId, isDeleted: false } }),
};
