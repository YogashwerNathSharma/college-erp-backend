// @ts-nocheck
import prisma from "../../utils/prisma";

// ============================================
// FINANCE HEAD (chart of accounts master)
// Mirrors inventory/fees master-data CRUD patterns exactly.
// ============================================

export const createFinanceHead = async (data: any, tenantId: string, userId?: string) => {
  return prisma.financeHead.create({
    data: {
      name: data.name,
      type: data.type,
      code: data.code || undefined,
      category: data.category || undefined,
      description: data.description || undefined,
      tenantId,
      createdBy: userId || undefined,
    },
  });
};

export const getAllFinanceHeads = async (
  tenantId: string,
  filters?: { type?: "INCOME" | "EXPENSE"; isActive?: boolean; search?: string }
) => {
  const where: any = { tenantId, isDeleted: false };
  if (filters?.type) where.type = filters.type;
  if (filters?.isActive !== undefined) where.isActive = filters.isActive;
  if (filters?.search) {
    where.OR = [
      { name: { contains: filters.search, mode: "insensitive" } },
      { code: { contains: filters.search, mode: "insensitive" } },
    ];
  }

  return prisma.financeHead.findMany({ where, orderBy: { name: "asc" } });
};

export const getFinanceHeadById = async (id: string, tenantId: string) => {
  return prisma.financeHead.findFirst({ where: { id, tenantId, isDeleted: false } });
};

export const updateFinanceHead = async (id: string, data: any, tenantId: string) => {
  const existing = await prisma.financeHead.findFirst({ where: { id, tenantId, isDeleted: false } });
  if (!existing) throw new Error("Finance head not found");

  return prisma.financeHead.update({
    where: { id },
    data: {
      name: data.name ?? existing.name,
      type: data.type ?? existing.type,
      code: data.code ?? existing.code,
      category: data.category ?? existing.category,
      description: data.description ?? existing.description,
      isActive: data.isActive ?? existing.isActive,
    },
  });
};

export const softDeleteFinanceHead = async (id: string, tenantId: string) => {
  const existing = await prisma.financeHead.findFirst({ where: { id, tenantId, isDeleted: false } });
  if (!existing) throw new Error("Finance head not found");

  return prisma.financeHead.update({
    where: { id },
    data: { isDeleted: true, deletedAt: new Date(), isActive: false },
  });
};

// Convenience: used by income/expense services to ensure default heads
// exist so a brand-new tenant isn't blocked with an empty dropdown.
export const ensureDefaultFinanceHeads = async (tenantId: string) => {
  const count = await prisma.financeHead.count({ where: { tenantId } });
  if (count > 0) return;

  const defaults = [
    { name: "Donation / Grant", type: "INCOME", category: "Donation" },
    { name: "Rent Income", type: "INCOME", category: "Rent" },
    { name: "Other Income", type: "INCOME", category: "Other" },
    { name: "Salary & Wages", type: "EXPENSE", category: "Salary" },
    { name: "Utilities (Electricity/Water)", type: "EXPENSE", category: "Utility" },
    { name: "Maintenance & Repairs", type: "EXPENSE", category: "Maintenance" },
    { name: "Stationery & Supplies", type: "EXPENSE", category: "Supplies" },
    { name: "Other Expense", type: "EXPENSE", category: "Other" },
  ];

  await prisma.financeHead.createMany({
    data: defaults.map((d) => ({ ...d, tenantId })),
  });
};
