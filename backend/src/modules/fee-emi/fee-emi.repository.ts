import prisma from "../../utils/prisma";

// ONLY file in this module allowed to import Prisma (Implementation
// Blueprint v1.0 §6 standard). Reads StudentFee by id (read-only, to
// validate the EMI'd amount) — NEVER writes to it.

export const feeEmiRepository = {
  findStudentFeeById: (tenantId: string, id: string) =>
    prisma.studentFee.findFirst({ where: { id, tenantId } }), // READ-ONLY — never updated by this module

  createPlan: (tenantId: string, data: any) =>
    prisma.feeEmiPlan.create({
      data: {
        tenantId, studentId: data.studentId, studentFeeId: data.studentFeeId,
        totalAmount: Number(data.totalAmount), numberOfInstallments: Number(data.numberOfInstallments),
        startDate: new Date(data.startDate),
      },
    }),

  createInstallments: (rows: any[]) => prisma.feeEmiInstallment.createMany({ data: rows }),

  findPlans: (tenantId: string, studentId?: string) =>
    prisma.feeEmiPlan.findMany({
      where: { tenantId, isDeleted: false, ...(studentId && { studentId }) },
      include: { installments: { orderBy: { installmentNo: "asc" } } },
      orderBy: { createdAt: "desc" },
    }),

  findPlanById: (tenantId: string, id: string) =>
    prisma.feeEmiPlan.findFirst({ where: { id, tenantId, isDeleted: false } }),

  findInstallmentById: (tenantId: string, id: string) =>
    prisma.feeEmiInstallment.findFirst({ where: { id, tenantId } }),

  updateInstallment: (id: string, data: any) => prisma.feeEmiInstallment.update({ where: { id }, data }),

  countOverdueInstallmentsForStudent: (tenantId: string, studentId: string) =>
    prisma.feeEmiInstallment.count({
      where: { tenantId, status: "OVERDUE", plan: { tenantId, studentId, status: "ACTIVE", isDeleted: false } },
    }),

  // Sweeps every ACTIVE plan's PENDING installments whose dueDate has
  // passed and flips them to OVERDUE. Read/write limited entirely to
  // FeeEmiInstallment — never touches StudentFee.
  markPastDueAsOverdue: (tenantId: string) =>
    prisma.feeEmiInstallment.updateMany({
      where: { tenantId, status: "PENDING", dueDate: { lt: new Date() } },
      data: { status: "OVERDUE" },
    }),

  studentBelongsToTenant: (tenantId: string, studentId: string) =>
    prisma.student.findFirst({ where: { id: studentId, tenantId, isDeleted: false } }),
};
