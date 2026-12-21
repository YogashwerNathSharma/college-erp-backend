// @ts-nocheck
import prisma from "../../utils/prisma";

// ═══════════════════════════════════════════════════════════════════════════
// FINANCE REPORTS SERVICE
// Combines:
//  - IncomeEntry / ExpenseEntry (new finance ledgers, tenant + academic-year
//    scoped)
//  - Payment (existing Fees module model) — READ ONLY, never duplicated,
//    always re-queried live so the fees module stays the single source of
//    truth for fee collections.
//  - StockItem / Asset (existing Inventory module models) — READ ONLY, for
//    the inventory valuation tie-in. The inventory module itself is never
//    written to from here.
// ═══════════════════════════════════════════════════════════════════════════

const buildDateFilter = (fromDate?: string, toDate?: string) => {
  if (!fromDate && !toDate) return undefined;
  const filter: any = {};
  if (fromDate) filter.gte = new Date(fromDate);
  if (toDate) {
    const end = new Date(toDate);
    end.setHours(23, 59, 59, 999);
    filter.lte = end;
  }
  return filter;
};

// ─────────────────────────────────────────────────────────────────
// Fee collections (existing Fees module) scoped to tenant + academic year.
// Payment has no academicYearId column directly — it is reached via
// studentFee -> enrollment -> academicYearId, exactly like feeReports
// service's existing cash-book/bank-book queries do.
// ─────────────────────────────────────────────────────────────────
const getFeeCollectionPayments = async (
  tenantId: string,
  academicYearId: string,
  dateFilter?: any
) => {
  return prisma.payment.findMany({
    where: {
      tenantId,
      isDeleted: false,
      ...(dateFilter ? { paymentDate: dateFilter } : {}),
      studentFee: { enrollment: { academicYearId } },
    },
    include: {
      studentFee: {
        include: {
          enrollment: {
            include: {
              student: { select: { firstName: true, lastName: true, admissionNo: true } },
            },
          },
        },
      },
    },
    orderBy: { paymentDate: "asc" },
  });
};

// ═══════════════════════════════════════════════════════════════════════════
// 1. INCOME STATEMENT — head-wise income + fee-collection total
// ═══════════════════════════════════════════════════════════════════════════
export const getIncomeStatement = async (
  tenantId: string,
  academicYearId: string,
  options: { fromDate?: string; toDate?: string }
) => {
  const dateFilter = buildDateFilter(options.fromDate, options.toDate);

  const [incomeEntries, heads, feePayments] = await Promise.all([
    prisma.incomeEntry.findMany({
      where: { tenantId, academicYearId, isDeleted: false, ...(dateFilter ? { date: dateFilter } : {}) },
    }),
    prisma.financeHead.findMany({ where: { tenantId, type: "INCOME" } }),
    getFeeCollectionPayments(tenantId, academicYearId, dateFilter ? { ...dateFilter } : undefined),
  ]);

  const headMap = new Map(heads.map((h: any) => [h.id, h]));
  const byHead = new Map<string, { headId: string; headName: string; category: string; amount: number; count: number }>();

  for (const entry of incomeEntries) {
    const head = headMap.get(entry.headId);
    const key = entry.headId;
    const row = byHead.get(key) || {
      headId: entry.headId,
      headName: head?.name || "Unknown Head",
      category: head?.category || "",
      amount: 0,
      count: 0,
    };
    row.amount += entry.amount;
    row.count += 1;
    byHead.set(key, row);
  }

  const feeCollectionTotal = feePayments.reduce((sum: number, p: any) => sum + (p.amount || 0), 0);

  const headWise = Array.from(byHead.values()).sort((a, b) => b.amount - a.amount);
  const otherIncomeTotal = headWise.reduce((s, r) => s + r.amount, 0);

  return {
    fromDate: options.fromDate || null,
    toDate: options.toDate || null,
    feeCollection: { total: feeCollectionTotal, receiptCount: feePayments.length },
    headWise,
    otherIncomeTotal,
    grandTotal: otherIncomeTotal + feeCollectionTotal,
  };
};

// ═══════════════════════════════════════════════════════════════════════════
// 2. EXPENSE STATEMENT — head-wise expense
// ═══════════════════════════════════════════════════════════════════════════
export const getExpenseStatement = async (
  tenantId: string,
  academicYearId: string,
  options: { fromDate?: string; toDate?: string }
) => {
  const dateFilter = buildDateFilter(options.fromDate, options.toDate);

  const [expenseEntries, heads] = await Promise.all([
    prisma.expenseEntry.findMany({
      where: { tenantId, academicYearId, isDeleted: false, ...(dateFilter ? { date: dateFilter } : {}) },
    }),
    prisma.financeHead.findMany({ where: { tenantId, type: "EXPENSE" } }),
  ]);

  const headMap = new Map(heads.map((h: any) => [h.id, h]));
  const byHead = new Map<string, { headId: string; headName: string; category: string; amount: number; count: number }>();

  for (const entry of expenseEntries) {
    const head = headMap.get(entry.headId);
    const key = entry.headId;
    const row = byHead.get(key) || {
      headId: entry.headId,
      headName: head?.name || "Unknown Head",
      category: head?.category || "",
      amount: 0,
      count: 0,
    };
    row.amount += entry.amount;
    row.count += 1;
    byHead.set(key, row);
  }

  const headWise = Array.from(byHead.values()).sort((a, b) => b.amount - a.amount);
  const grandTotal = headWise.reduce((s, r) => s + r.amount, 0);

  return {
    fromDate: options.fromDate || null,
    toDate: options.toDate || null,
    headWise,
    grandTotal,
  };
};

// ═══════════════════════════════════════════════════════════════════════════
// 3. COMBINED / GENERAL LEDGER — every income + expense across the ERP,
//    merged chronologically with a running balance.
// ═══════════════════════════════════════════════════════════════════════════
export const getCombinedLedger = async (
  tenantId: string,
  academicYearId: string,
  options: { fromDate?: string; toDate?: string; page?: number; limit?: number }
) => {
  const dateFilter = buildDateFilter(options.fromDate, options.toDate);

  const [incomeEntries, expenseEntries, feePayments, settings, incomeHeads, expenseHeads] = await Promise.all([
    prisma.incomeEntry.findMany({
      where: { tenantId, academicYearId, isDeleted: false, ...(dateFilter ? { date: dateFilter } : {}) },
    }),
    prisma.expenseEntry.findMany({
      where: { tenantId, academicYearId, isDeleted: false, ...(dateFilter ? { date: dateFilter } : {}) },
    }),
    getFeeCollectionPayments(tenantId, academicYearId, dateFilter),
    prisma.financeSettings.findFirst({ where: { tenantId } }),
    prisma.financeHead.findMany({ where: { tenantId, type: "INCOME" }, select: { id: true, name: true } }),
    prisma.financeHead.findMany({ where: { tenantId, type: "EXPENSE" }, select: { id: true, name: true } }),
  ]);

  const incomeHeadMap = new Map(incomeHeads.map((h: any) => [h.id, h.name]));
  const expenseHeadMap = new Map(expenseHeads.map((h: any) => [h.id, h.name]));

  type Row = { date: Date; voucherNo: string; type: "INCOME" | "EXPENSE"; source: string; particulars: string; mode: string; amount: number };
  const rows: Row[] = [];

  for (const e of incomeEntries) {
    rows.push({
      date: e.date,
      voucherNo: e.voucherNo,
      type: "INCOME",
      source: "Finance — Income",
      particulars: `${incomeHeadMap.get(e.headId) || "Income"}${e.receivedFrom ? ` (${e.receivedFrom})` : ""}`,
      mode: e.mode,
      amount: e.amount,
    });
  }

  for (const e of expenseEntries) {
    rows.push({
      date: e.date,
      voucherNo: e.voucherNo,
      type: "EXPENSE",
      source: "Finance — Expense",
      particulars: `${expenseHeadMap.get(e.headId) || "Expense"}${e.paidTo ? ` (${e.paidTo})` : ""}`,
      mode: e.mode,
      amount: e.amount,
    });
  }

  for (const p of feePayments as any[]) {
    const enrollment = p.studentFee?.enrollment;
    const student = enrollment?.student;
    const studentName = student ? `${student.firstName ?? ""} ${student.lastName ?? ""}`.trim() : "";
    rows.push({
      date: p.paymentDate,
      voucherNo: p.receiptNo,
      type: "INCOME",
      source: "Fees — Collection",
      particulars: `Fee Collection${studentName ? ` — ${studentName}` : ""}${student?.admissionNo ? ` (${student.admissionNo})` : ""}`,
      mode: p.method,
      amount: p.amount || 0,
    });
  }

  rows.sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime());

  const openingBalance = (settings?.openingCashBalance || 0) + (settings?.openingBankBalance || 0);
  let running = openingBalance;
  const withBalance = rows.map((r) => {
    running += r.type === "INCOME" ? r.amount : -r.amount;
    return { ...r, balance: running };
  });

  const totalIncome = rows.filter((r) => r.type === "INCOME").reduce((s, r) => s + r.amount, 0);
  const totalExpense = rows.filter((r) => r.type === "EXPENSE").reduce((s, r) => s + r.amount, 0);

  // In-memory pagination over the already date-filtered merged list — this
  // mirrors how the existing fees reports (cash-book/bank-book) return a
  // full period's rows; we additionally support page/limit for very long
  // periods so the UI/PDF can page through without loading everything.
  const page = options.page && options.page > 0 ? options.page : 1;
  const limit = options.limit && options.limit > 0 ? Math.min(options.limit, 500) : withBalance.length || 1;
  const start = (page - 1) * limit;
  const paged = withBalance.slice(start, start + limit);

  return {
    fromDate: options.fromDate || null,
    toDate: options.toDate || null,
    openingBalance,
    entries: paged,
    total: withBalance.length,
    page,
    limit,
    totalPages: Math.ceil(withBalance.length / limit) || 1,
    totalIncome,
    totalExpense,
    closingBalance: running,
  };
};

// ═══════════════════════════════════════════════════════════════════════════
// 4. TRIAL BALANCE / ACCOUNT-WISE SUMMARY
// ═══════════════════════════════════════════════════════════════════════════
export const getTrialBalance = async (
  tenantId: string,
  academicYearId: string,
  options: { fromDate?: string; toDate?: string }
) => {
  const [incomeStatement, expenseStatement] = await Promise.all([
    getIncomeStatement(tenantId, academicYearId, options),
    getExpenseStatement(tenantId, academicYearId, options),
  ]);

  const creditRows = [
    ...incomeStatement.headWise.map((r: any) => ({ account: r.headName, category: r.category, credit: r.amount, debit: 0 })),
    { account: "Fee Collection", category: "Fees", credit: incomeStatement.feeCollection.total, debit: 0 },
  ].filter((r) => r.credit > 0);

  const debitRows = expenseStatement.headWise
    .map((r: any) => ({ account: r.headName, category: r.category, credit: 0, debit: r.amount }))
    .filter((r) => r.debit > 0);

  const totalCredit = creditRows.reduce((s, r) => s + r.credit, 0);
  const totalDebit = debitRows.reduce((s, r) => s + r.debit, 0);

  return {
    fromDate: options.fromDate || null,
    toDate: options.toDate || null,
    rows: [...creditRows, ...debitRows],
    totalCredit,
    totalDebit,
    netSurplusOrDeficit: totalCredit - totalDebit,
  };
};

// ═══════════════════════════════════════════════════════════════════════════
// 5. INVENTORY VALUATION SUMMARY — READS the existing Inventory module's
//    StockItem + Asset models only. Never writes, never duplicates data.
// ═══════════════════════════════════════════════════════════════════════════
export const getInventoryValuationSummary = async (tenantId: string) => {
  const [stockItems, assets] = await Promise.all([
    prisma.stockItem.findMany({ where: { tenantId, isDeleted: false } }),
    prisma.asset.findMany({ where: { tenantId, isDeleted: false } }),
  ]);

  const stockRows = stockItems.map((s: any) => ({
    id: s.id,
    name: s.name,
    sku: s.sku,
    category: s.category,
    currentStock: s.currentStock,
    costPrice: s.costPrice || 0,
    value: (s.currentStock || 0) * (s.costPrice || 0),
  }));
  const stockTotalValue = stockRows.reduce((s, r) => s + r.value, 0);

  const assetRows = assets.map((a: any) => ({
    id: a.id,
    name: a.name,
    category: a.category,
    condition: a.condition,
    purchasePrice: a.purchasePrice || 0,
  }));
  const assetTotalValue = assetRows.reduce((s, r) => s + r.purchasePrice, 0);

  return {
    stockItems: stockRows,
    stockTotalValue,
    assets: assetRows,
    assetTotalValue,
    grandTotal: stockTotalValue + assetTotalValue,
  };
};

// ═══════════════════════════════════════════════════════════════════════════
// 6. FINANCE DASHBOARD — quick overview tying everything together
// ═══════════════════════════════════════════════════════════════════════════
export const getFinanceDashboard = async (tenantId: string, academicYearId: string) => {
  const [incomeStatement, expenseStatement, inventory] = await Promise.all([
    getIncomeStatement(tenantId, academicYearId, {}),
    getExpenseStatement(tenantId, academicYearId, {}),
    getInventoryValuationSummary(tenantId),
  ]);

  return {
    totalIncome: incomeStatement.grandTotal,
    feeCollectionTotal: incomeStatement.feeCollection.total,
    otherIncomeTotal: incomeStatement.otherIncomeTotal,
    totalExpense: expenseStatement.grandTotal,
    netBalance: incomeStatement.grandTotal - expenseStatement.grandTotal,
    inventoryValue: inventory.grandTotal,
    inventoryStockValue: inventory.stockTotalValue,
    inventoryAssetValue: inventory.assetTotalValue,
  };
};
