// @ts-nocheck
import prisma from "../../utils/prisma";
import { invalidateFinanceCache } from "./financeReports.service";

// ============================================
// FINANCE HEAD (chart of accounts master)
// Mirrors inventory/fees master-data CRUD patterns exactly.
// ============================================

export const createFinanceHead = async (data: any, tenantId: string, userId?: string) => {
  const created = await prisma.financeHead.create({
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
  invalidateFinanceCache(tenantId);
  return created;
};

export const getAllFinanceHeads = async (
  tenantId: string,
  filters?: { type?: "INCOME" | "EXPENSE"; isActive?: boolean; search?: string; academicYearId?: string }
) => {
  await ensureDefaultFinanceHeads(tenantId);
  const where: any = { tenantId, isDeleted: false };
  if (filters?.type) where.type = filters.type;
  if (filters?.isActive !== undefined) where.isActive = filters.isActive;
  if (filters?.search) {
    where.OR = [
      { name: { contains: filters.search, mode: "insensitive" } },
      { code: { contains: filters.search, mode: "insensitive" } },
      { category: { contains: filters.search, mode: "insensitive" } },
    ];
  }

  const entryWhere: any = {
    tenantId,
    isDeleted: false,
    ...(filters?.academicYearId ? { academicYearId: filters.academicYearId } : {}),
  };

  const [heads, incomeAgg, expenseAgg] = await Promise.all([
    prisma.financeHead.findMany({ where, orderBy: { name: "asc" } }),
    prisma.incomeEntry.groupBy({ by: ["headId"], where: entryWhere, _sum: { amount: true }, _count: { id: true } }),
    prisma.expenseEntry.groupBy({ by: ["headId"], where: entryWhere, _sum: { amount: true }, _count: { id: true } }),
  ]);

  const statsMap = new Map<string, { totalAmount: number; entryCount: number }>();
  for (const r of [...incomeAgg, ...expenseAgg] as any[]) {
    statsMap.set(r.headId, {
      totalAmount: r._sum?.amount || 0,
      entryCount: r._count?.id || 0,
    });
  }

  return heads.map((h: any) => ({
    ...h,
    totalAmount: statsMap.get(h.id)?.totalAmount || 0,
    entryCount: statsMap.get(h.id)?.entryCount || 0,
  }));
};

export const getFinanceHeadById = async (id: string, tenantId: string) => {
  return prisma.financeHead.findFirst({ where: { id, tenantId, isDeleted: false } });
};

export const updateFinanceHead = async (id: string, data: any, tenantId: string) => {
  const existing = await prisma.financeHead.findFirst({ where: { id, tenantId, isDeleted: false } });
  if (!existing) throw new Error("Finance head not found");

  const updated = await prisma.financeHead.update({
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
  invalidateFinanceCache(tenantId);
  return updated;
};

export const softDeleteFinanceHead = async (id: string, tenantId: string) => {
  const existing = await prisma.financeHead.findFirst({ where: { id, tenantId, isDeleted: false } });
  if (!existing) throw new Error("Finance head not found");

  const deleted = await prisma.financeHead.update({
    where: { id },
    data: { isDeleted: true, deletedAt: new Date(), isActive: false },
  });
  invalidateFinanceCache(tenantId);
  return deleted;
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
