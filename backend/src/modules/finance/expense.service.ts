// @ts-nocheck
import prisma from "../../utils/prisma";
import { ensureDefaultFinanceHeads } from "./financeHead.service";
import { invalidateFinanceCache } from "./financeReports.service";

const nextVoucherNo = async (tenantId: string, prefix: string, offset = 0) => {
  // Scan existing tenant voucher numbers starting with prefix (voucherNo is unique per tenant)
  const existing = await prisma.expenseEntry.findMany({
    where: { tenantId, voucherNo: { startsWith: `${prefix}-` } },
    select: { voucherNo: true },
  });
  let maxSeq = 0;
  for (const row of existing) {
    const part = String(row.voucherNo || "").slice(prefix.length + 1);
    const n = parseInt(part, 10);
    if (Number.isFinite(n) && n > maxSeq) maxSeq = n;
  }
  return `${prefix}-${String(maxSeq + 1 + offset).padStart(5, "0")}`;
};

const getPrefix = async (tenantId: string) => {
  const settings = await prisma.financeSettings.findFirst({ where: { tenantId } });
  return settings?.expenseVoucherPrefix || "EXP";
};

export const createExpenseEntry = async (
  data: any,
  tenantId: string,
  academicYearId: string,
  userId?: string
) => {
  await ensureDefaultFinanceHeads(tenantId);

  const head = await prisma.financeHead.findFirst({
    where: { id: data.headId, tenantId, isDeleted: false },
  });
  if (!head) throw new Error("Expense head not found");
  if (head.type !== "EXPENSE") throw new Error("Selected head is not an Expense head");

  const prefix = await getPrefix(tenantId);
  for (let attempt = 0; attempt < 3; attempt++) {
    const voucherNo = await nextVoucherNo(tenantId, prefix, attempt);
    try {
      return await prisma.expenseEntry.create({
        data: {
          tenantId,
          academicYearId,
          voucherNo,
          headId: data.headId,
          date: new Date(data.date),
          amount: data.amount,
          mode: data.mode || "CASH",
          referenceNo: data.referenceNo,
          paidTo: data.paidTo,
          billNo: data.billNo,
          description: data.description,
          attachmentUrl: data.attachmentUrl,
          approvedBy: data.approvedBy,
          createdBy: userId,
        },
      }).then((r) => { invalidateFinanceCache(tenantId); return r; });
    } catch (err: any) {
      if (err?.code === "P2002" && attempt < 2) continue;
      throw err;
    }
  }
  throw new Error("Could not allocate a unique voucher number. Please try again.");
};

export const getAllExpenseEntries = async (
  tenantId: string,
  academicYearId: string,
  filters?: {
    headId?: string;
    mode?: string;
    fromDate?: string;
    toDate?: string;
    search?: string;
    page?: number;
    limit?: number;
  }
) => {
  const page = filters?.page && filters.page > 0 ? filters.page : 1;
  const limit = filters?.limit && filters.limit > 0 ? Math.min(filters.limit, 200) : 50;
  const skip = (page - 1) * limit;

  const where: any = { tenantId, academicYearId, isDeleted: false };
  if (filters?.headId) where.headId = filters.headId;
  if (filters?.mode) where.mode = filters.mode;
  if (filters?.fromDate || filters?.toDate) {
    where.date = {};
    if (filters.fromDate) where.date.gte = new Date(filters.fromDate);
    if (filters.toDate) {
      const end = new Date(filters.toDate);
      end.setHours(23, 59, 59, 999);
      where.date.lte = end;
    }
  }
  if (filters?.search) {
    where.OR = [
      { voucherNo: { contains: filters.search, mode: "insensitive" } },
      { paidTo: { contains: filters.search, mode: "insensitive" } },
      { billNo: { contains: filters.search, mode: "insensitive" } },
      { referenceNo: { contains: filters.search, mode: "insensitive" } },
      { description: { contains: filters.search, mode: "insensitive" } },
    ];
  }

  const [entries, total, heads] = await Promise.all([
    prisma.expenseEntry.findMany({ where, orderBy: { date: "desc" }, skip, take: limit }),
    prisma.expenseEntry.count({ where }),
    prisma.financeHead.findMany({ where: { tenantId, type: "EXPENSE" }, select: { id: true, name: true, category: true } }),
  ]);

  const headMap = new Map(heads.map((h: any) => [h.id, h]));
  const items = entries.map((e: any) => ({
    ...e,
    headName: headMap.get(e.headId)?.name || "—",
    headCategory: headMap.get(e.headId)?.category || "",
  }));

  const totalAmount = await prisma.expenseEntry.aggregate({ where, _sum: { amount: true } });

  return {
    items,
    total,
    page,
    limit,
    totalPages: Math.ceil(total / limit) || 1,
    totalAmount: totalAmount._sum.amount || 0,
  };
};

export const getExpenseEntryById = async (id: string, tenantId: string) => {
  const entry = await prisma.expenseEntry.findFirst({ where: { id, tenantId, isDeleted: false } });
  if (!entry) return null;
  const head = await prisma.financeHead.findFirst({ where: { id: entry.headId, tenantId } });
  return { ...entry, headName: head?.name || "—" };
};

export const updateExpenseEntry = async (id: string, data: any, tenantId: string) => {
  const existing = await prisma.expenseEntry.findFirst({ where: { id, tenantId, isDeleted: false } });
  if (!existing) throw new Error("Expense entry not found");

  if (data.headId) {
    const head = await prisma.financeHead.findFirst({ where: { id: data.headId, tenantId, isDeleted: false } });
    if (!head) throw new Error("Expense head not found");
    if (head.type !== "EXPENSE") throw new Error("Selected head is not an Expense head");
  }

  const updated = await prisma.expenseEntry.update({
    where: { id },
    data: {
      headId: data.headId ?? existing.headId,
      date: data.date ? new Date(data.date) : existing.date,
      amount: data.amount ?? existing.amount,
      mode: data.mode ?? existing.mode,
      referenceNo: data.referenceNo ?? existing.referenceNo,
      paidTo: data.paidTo ?? existing.paidTo,
      billNo: data.billNo ?? existing.billNo,
      description: data.description ?? existing.description,
      attachmentUrl: data.attachmentUrl ?? existing.attachmentUrl,
      approvedBy: data.approvedBy ?? existing.approvedBy,
    },
  });
  invalidateFinanceCache(tenantId);
  return updated;
};

export const softDeleteExpenseEntry = async (id: string, tenantId: string) => {
  const existing = await prisma.expenseEntry.findFirst({ where: { id, tenantId, isDeleted: false } });
  if (!existing) throw new Error("Expense entry not found");

  const deleted = await prisma.expenseEntry.update({
    where: { id },
    data: { isDeleted: true, deletedAt: new Date() },
  });
  invalidateFinanceCache(tenantId);
  return deleted;
};
