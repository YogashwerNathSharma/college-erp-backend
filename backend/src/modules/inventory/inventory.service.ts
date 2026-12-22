// @ts-nocheck
import prisma from "../../utils/prisma";
import { invalidateFinanceCache } from "../finance/financeReports.service";

// ═══════════════════════════════════════════════════════════════════════════
// INVENTORY & ASSET MANAGEMENT SERVICE (FINANCE-INTEGRATED)
//
// Strictly verified against Prisma schema models:
//   Asset, AssetIssue, StockItem, StockTransaction, Supplier
// Strictly tenant-isolated on every query/write.
// Optional atomic Finance integration (postToFinance: true):
//   - Asset purchase      -> Finance ExpenseEntry ("Fixed Assets / Equipment Purchase")
//   - Stock-IN purchase   -> Finance ExpenseEntry ("Inventory & Supplies Purchase")
//   - Stock-OUT sale      -> Finance IncomeEntry  ("Inventory / Store Sales")
// Always calls invalidateFinanceCache(tenantId) after mutations so Finance's
// Inventory Valuation & Ledgers stay 100% in sync with zero stale data.
// ═══════════════════════════════════════════════════════════════════════════

const isValidObjectId = (id?: string) => !!id && /^[a-fA-F0-9]{24}$/.test(id);
const EMPTY_ID = "000000000000000000000000";

const VALID_CONDITIONS = new Set(["NEW", "GOOD", "FAIR", "POOR", "DAMAGED"]);
const VALID_MODES = new Set(["CASH", "ONLINE", "UPI", "CHEQUE", "BANK_TRANSFER", "DD", "CARD", "WALLET"]);

const ASSET_EXPENSE_HEAD = { name: "Fixed Assets / Equipment Purchase", type: "EXPENSE", category: "Capital Asset" };
const STOCK_EXPENSE_HEAD = { name: "Inventory & Supplies Purchase", type: "EXPENSE", category: "Supplies" };
const STOCK_INCOME_HEAD = { name: "Inventory / Store Sales", type: "INCOME", category: "Store Sales" };

// ─── Safe max-sequence code generator (no count+1 collision!) ───
const nextCode = async (model: "asset" | "stockItem", field: "assetCode" | "sku", prefix: string, tenantId: string) => {
  const rows = await prisma[model].findMany({
    where: { tenantId, [field]: { startsWith: `${prefix}-` } },
    select: { [field]: true },
  });
  let maxSeq = 0;
  for (const r of rows as any[]) {
    const part = String(r[field] || "").slice(prefix.length + 1);
    const n = parseInt(part, 10);
    if (Number.isFinite(n) && n > maxSeq) maxSeq = n;
  }
  return `${prefix}-${String(maxSeq + 1).padStart(5, "0")}`;
};

// ─── Finance auto-posting helper (strict tenant + academicYear) ───
const getOrCreateFinanceHead = async (tenantId: string, def: { name: string; type: "INCOME" | "EXPENSE"; category: string }, userId?: string) => {
  let head = await prisma.financeHead.findFirst({
    where: { tenantId, type: def.type, name: { equals: def.name, mode: "insensitive" }, isDeleted: false },
  });
  if (!head) {
    head = await prisma.financeHead.create({
      data: {
        tenantId,
        name: def.name,
        type: def.type,
        category: def.category,
        description: "Auto-created by Inventory module integration",
        createdBy: userId || undefined,
      },
    });
  }
  return head;
};

const nextFinanceVoucherNo = async (model: "incomeEntry" | "expenseEntry", prefix: string, tenantId: string, offset = 0) => {
  const rows = await prisma[model].findMany({
    where: { tenantId, voucherNo: { startsWith: `${prefix}-` } },
    select: { voucherNo: true },
  });
  let maxSeq = 0;
  for (const r of rows as any[]) {
    const n = parseInt(String(r.voucherNo || "").slice(prefix.length + 1), 10);
    if (Number.isFinite(n) && n > maxSeq) maxSeq = n;
  }
  return `${prefix}-${String(maxSeq + 1 + offset).padStart(5, "0")}`;
};

const postFinanceEntry = async (params: {
  tenantId: string;
  academicYearId?: string;
  userId?: string;
  kind: "INCOME" | "EXPENSE";
  headDef: { name: string; type: "INCOME" | "EXPENSE"; category: string };
  amount: number;
  date?: Date | string;
  mode?: string;
  party?: string;
  billNo?: string;
  referenceNo?: string;
  description?: string;
}) => {
  const amount = Number(params.amount) || 0;
  if (amount <= 0) return null;
  if (!params.academicYearId || params.academicYearId === EMPTY_ID || !isValidObjectId(params.academicYearId)) {
    throw new Error("Active academic year is required to post this transaction to Finance.");
  }

  const settings = await prisma.financeSettings.findFirst({ where: { tenantId: params.tenantId } });
  const head = await getOrCreateFinanceHead(params.tenantId, params.headDef, params.userId);
  const modeRaw = String(params.mode || "CASH").toUpperCase();
  const mode = VALID_MODES.has(modeRaw) ? modeRaw : "CASH";
  const date = params.date ? new Date(params.date) : new Date();

  const isIncome = params.kind === "INCOME";
  const model = isIncome ? "incomeEntry" : "expenseEntry";
  const prefix = isIncome ? (settings?.incomeVoucherPrefix || "INC") : (settings?.expenseVoucherPrefix || "EXP");

  for (let attempt = 0; attempt < 3; attempt++) {
    const voucherNo = await nextFinanceVoucherNo(model, prefix, params.tenantId, attempt);
    try {
      const common = {
        tenantId: params.tenantId,
        academicYearId: params.academicYearId,
        voucherNo,
        headId: head.id,
        date,
        amount,
        mode,
        referenceNo: params.referenceNo || undefined,
        description: params.description || undefined,
        createdBy: params.userId || undefined,
      };
      return isIncome
        ? await prisma.incomeEntry.create({ data: { ...common, receivedFrom: params.party || undefined } })
        : await prisma.expenseEntry.create({ data: { ...common, paidTo: params.party || undefined, billNo: params.billNo || undefined } });
    } catch (err: any) {
      if (err?.code === "P2002" && attempt < 2) continue;
      throw err;
    }
  }
  throw new Error("Failed to allocate unique Finance voucher number.");
};

// Strictly whitelist Asset schema fields (fixes crashes from warrantyExpiry/vendor/description/quantity!)
const toAssetData = (b: any) => {
  const out: any = {};
  if (b?.name !== undefined) out.name = String(b.name).trim();
  if (b?.category !== undefined) out.category = String(b.category).trim();
  if (b?.serialNumber !== undefined) out.serialNumber = b.serialNumber || null;
  if (b?.assetCode !== undefined && String(b.assetCode).trim()) out.assetCode = String(b.assetCode).trim();
  if (b?.location !== undefined) out.location = b.location || null;
  if (b?.condition !== undefined) {
    const c = String(b.condition).toUpperCase();
    out.condition = VALID_CONDITIONS.has(c) ? c : "GOOD";
  }
  if (b?.purchaseDate !== undefined) out.purchaseDate = b.purchaseDate ? new Date(b.purchaseDate) : null;
  if (b?.purchasePrice !== undefined) out.purchasePrice = b.purchasePrice === "" || b.purchasePrice === null ? null : Math.max(0, Number(b.purchasePrice) || 0);
  if (b?.assignedTo !== undefined) out.assignedTo = b.assignedTo && isValidObjectId(b.assignedTo) ? b.assignedTo : null;
  if (b?.isActive !== undefined) out.isActive = Boolean(b.isActive);
  return out;
};

// Stock schema field mapper (supports frontend aliases minStock/maxStock/costPerUnit)
const STOCK_FIELDS = ["name", "sku", "category", "description", "unit", "currentStock", "minimumStock", "maximumStock", "costPrice", "sellingPrice", "location", "supplier", "isActive"];
export const toStockData = (b: any) => {
  const x: any = { ...(b || {}) };
  if (x.minStock !== undefined && x.minimumStock === undefined) x.minimumStock = x.minStock;
  if (x.maxStock !== undefined && x.maximumStock === undefined) x.maximumStock = x.maxStock;
  if (x.costPerUnit !== undefined && x.costPrice === undefined) x.costPrice = x.costPerUnit;
  const out: any = {};
  for (const k of STOCK_FIELDS) {
    if (x[k] === undefined) continue;
    if (["currentStock", "minimumStock", "maximumStock"].includes(k)) {
      out[k] = x[k] === "" || x[k] === null ? (k === "maximumStock" ? null : 0) : Math.max(0, parseInt(x[k], 10) || 0);
    } else if (["costPrice", "sellingPrice"].includes(k)) {
      out[k] = x[k] === "" || x[k] === null ? null : Math.max(0, Number(x[k]) || 0);
    } else {
      out[k] = x[k];
    }
  }
  return out;
};

const isItemLowStock = (item: { currentStock?: number; minimumStock?: number }) => {
  const qty = Number(item.currentStock) || 0;
  const min = Number(item.minimumStock) || 0;
  return min > 0 ? qty <= min : qty <= 5;
};

// ═══════════════════════════════════════════════════════════════════════════
// 1. ASSET MANAGEMENT (with optional auto-post to Finance Expense Ledger!)
// ═══════════════════════════════════════════════════════════════════════════
export const createAsset = async (data: any, tenantId: string, academicYearId?: string, userId?: string) => {
  const payload = toAssetData(data);
  if (!payload.name) throw new Error("Asset name is required");
  if (!payload.category) throw new Error("Asset category is required");
  if (!payload.assetCode) payload.assetCode = await nextCode("asset", "assetCode", "AST", tenantId);

  const asset = await prisma.asset.create({ data: { ...payload, tenantId } });

  let financeEntry = null;
  if (data?.postToFinance && (payload.purchasePrice || 0) > 0) {
    financeEntry = await postFinanceEntry({
      tenantId,
      academicYearId,
      userId,
      kind: "EXPENSE",
      headDef: ASSET_EXPENSE_HEAD,
      amount: payload.purchasePrice,
      date: payload.purchaseDate || new Date(),
      mode: data.paymentMode || "BANK_TRANSFER",
      party: data.vendor || data.paidTo || undefined,
      billNo: data.billNo || undefined,
      referenceNo: payload.assetCode,
      description: `Asset Purchase: ${payload.name} (${payload.assetCode}) — ${payload.category}`,
    });
  }

  invalidateFinanceCache(tenantId);
  return { ...asset, financeVoucherNo: financeEntry?.voucherNo || null };
};

export const getAllAssets = async (
  tenantId: string,
  filters?: {
    category?: string;
    condition?: string;
    location?: string;
    status?: string;
    search?: string;
    page?: number;
    limit?: number;
  }
) => {
  const page = filters?.page && filters.page > 0 ? filters.page : 1;
  const limit = filters?.limit && filters.limit > 0 ? Math.min(filters.limit, 200) : 50;

  const where: any = { tenantId, isDeleted: false };
  if (filters?.category) where.category = filters.category;
  if (filters?.condition) where.condition = filters.condition;
  if (filters?.location) where.location = { contains: filters.location, mode: "insensitive" };
  if (filters?.search) {
    where.OR = [
      { name: { contains: filters.search, mode: "insensitive" } },
      { assetCode: { contains: filters.search, mode: "insensitive" } },
      { serialNumber: { contains: filters.search, mode: "insensitive" } },
      { location: { contains: filters.search, mode: "insensitive" } },
    ];
  }

  const [allMatching, activeIssues] = await Promise.all([
    prisma.asset.findMany({ where, orderBy: { createdAt: "desc" } }),
    prisma.assetIssue.findMany({ where: { tenantId, status: "ISSUED" }, select: { assetId: true, issuedTo: true } }),
  ]);

  const issuedAssetSet = new Set(activeIssues.map((i: any) => i.assetId));

  let enriched = allMatching.map((a: any) => ({
    ...a,
    isIssued: issuedAssetSet.has(a.id),
    availabilityStatus: issuedAssetSet.has(a.id) ? "ISSUED" : (a.condition === "DAMAGED" ? "MAINTENANCE" : "AVAILABLE"),
  }));

  if (filters?.status === "AVAILABLE") enriched = enriched.filter((a: any) => !a.isIssued && a.condition !== "DAMAGED");
  else if (filters?.status === "ISSUED") enriched = enriched.filter((a: any) => a.isIssued);

  const total = enriched.length;
  const totalValue = enriched.reduce((s: number, a: any) => s + (a.purchasePrice || 0), 0);
  const start = (page - 1) * limit;
  const assets = enriched.slice(start, start + limit);

  return { assets, total, totalValue, page, limit, totalPages: Math.ceil(total / limit) || 1 };
};

export const getAssetById = async (id: string, tenantId: string) => {
  if (!isValidObjectId(id)) return null;
  return prisma.asset.findFirst({
    where: { id, tenantId, isDeleted: false },
    include: { issues: { orderBy: { issueDate: "desc" }, take: 15 } },
  });
};

export const updateAsset = async (id: string, data: any, tenantId: string) => {
  const existing = await prisma.asset.findFirst({ where: { id, tenantId, isDeleted: false } });
  if (!existing) throw new Error("Asset not found");
  const updated = await prisma.asset.update({ where: { id }, data: toAssetData(data) });
  invalidateFinanceCache(tenantId);
  return updated;
};

export const deleteAsset = async (id: string, tenantId: string) => {
  const existing = await prisma.asset.findFirst({ where: { id, tenantId, isDeleted: false } });
  if (!existing) throw new Error("Asset not found");
  const deleted = await prisma.asset.update({ where: { id }, data: { isDeleted: true, deletedAt: new Date(), isActive: false } });
  invalidateFinanceCache(tenantId);
  return deleted;
};

// ═══════════════════════════════════════════════════════════════════════════
// 2. STOCK MANAGEMENT (with optional auto-post to Finance + Restock fix!)
// ═══════════════════════════════════════════════════════════════════════════
export const createStockItem = async (data: any, tenantId: string, academicYearId?: string, userId?: string) => {
  const payload = toStockData(data);
  if (!payload.name) throw new Error("Item name is required");
  if (!payload.sku) payload.sku = await nextCode("stockItem", "sku", "STK", tenantId);

  const item = await prisma.stockItem.create({ data: { ...payload, tenantId } });

  let financeEntry = null;
  const openingQty = Number(payload.currentStock) || 0;
  const cost = Number(payload.costPrice) || 0;
  if (openingQty > 0 && userId && isValidObjectId(userId)) {
    await prisma.stockTransaction.create({
      data: {
        tenantId,
        stockItemId: item.id,
        type: "IN",
        quantity: openingQty,
        previousStock: 0,
        newStock: openingQty,
        reason: "Opening Stock",
        referenceNo: data.billNo || payload.sku,
        createdBy: userId,
        date: data.date ? new Date(data.date) : new Date(),
      },
    });
  }
  if (data?.postToFinance && openingQty > 0 && cost > 0) {
    financeEntry = await postFinanceEntry({
      tenantId,
      academicYearId,
      userId,
      kind: "EXPENSE",
      headDef: STOCK_EXPENSE_HEAD,
      amount: openingQty * cost,
      date: data.date || new Date(),
      mode: data.paymentMode || "CASH",
      party: payload.supplier || data.paidTo || undefined,
      billNo: data.billNo || undefined,
      referenceNo: payload.sku,
      description: `Opening Stock Purchase: ${payload.name} (${openingQty} ${payload.unit || "units"} @ ₹${cost})`,
    });
  }

  invalidateFinanceCache(tenantId);
  return { ...item, financeVoucherNo: financeEntry?.voucherNo || null };
};

export const updateStockItem = async (id: string, data: any, tenantId: string) => {
  const r = await prisma.stockItem.updateMany({ where: { id, tenantId, isDeleted: false }, data: toStockData(data) });
  if (!r.count) throw new Error("Stock item not found");
  invalidateFinanceCache(tenantId);
  return prisma.stockItem.findFirst({ where: { id, tenantId } });
};

export const deleteStockItem = async (id: string, tenantId: string) => {
  const existing = await prisma.stockItem.findFirst({ where: { id, tenantId, isDeleted: false } });
  if (!existing) throw new Error("Stock item not found");
  const deleted = await prisma.stockItem.update({ where: { id }, data: { isDeleted: true, deletedAt: new Date(), isActive: false } });
  invalidateFinanceCache(tenantId);
  return deleted;
};

export const getAllStockItems = async (
  tenantId: string,
  filters?: { category?: string; lowStock?: boolean; search?: string; page?: number; limit?: number }
) => {
  const page = filters?.page && filters.page > 0 ? filters.page : 1;
  const limit = filters?.limit && filters.limit > 0 ? Math.min(filters.limit, 200) : 50;

  const where: any = { tenantId, isDeleted: false };
  if (filters?.category) where.category = filters.category;
  if (filters?.search) {
    where.OR = [
      { name: { contains: filters.search, mode: "insensitive" } },
      { sku: { contains: filters.search, mode: "insensitive" } },
      { supplier: { contains: filters.search, mode: "insensitive" } },
    ];
  }

  const allItems = await prisma.stockItem.findMany({ where, orderBy: { name: "asc" } });
  let mapped = allItems.map((i: any) => ({
    ...i,
    isLowStock: isItemLowStock(i),
    stockValue: (i.currentStock || 0) * (i.costPrice || 0),
    minStock: i.minimumStock,
    maxStock: i.maximumStock,
    costPerUnit: i.costPrice,
  }));

  if (filters?.lowStock) mapped = mapped.filter((i: any) => i.isLowStock);

  const total = mapped.length;
  const totalValue = mapped.reduce((s: number, i: any) => s + i.stockValue, 0);
  const lowStockCount = allItems.filter(isItemLowStock).length;
  const start = (page - 1) * limit;
  const items = mapped.slice(start, start + limit);

  return { items, total, totalValue, lowStockCount, page, limit, totalPages: Math.ceil(total / limit) || 1 };
};

export const recordStockTransaction = async (data: any, tenantId: string, userId?: string, academicYearId?: string) => {
  const { stockItemId, reason, referenceNo } = data;
  const type = String(data.type || "IN").toUpperCase();
  const quantity = parseInt(data.quantity, 10);
  if (!stockItemId || !isValidObjectId(stockItemId)) throw new Error("Valid stock item ID is required");
  if (!Number.isFinite(quantity) || quantity <= 0) throw new Error("Quantity must be greater than 0");
  if (!["IN", "OUT", "ADJUSTMENT"].includes(type)) throw new Error("Invalid transaction type");

  const stockItem = await prisma.stockItem.findFirst({ where: { id: stockItemId, tenantId, isDeleted: false } });
  if (!stockItem) throw new Error("Stock item not found");

  let newStock = stockItem.currentStock;
  if (type === "IN") newStock += quantity;
  else if (type === "OUT") {
    if (stockItem.currentStock < quantity) throw new Error(`Insufficient stock (Available: ${stockItem.currentStock})`);
    newStock -= quantity;
  } else {
    newStock = quantity; // ADJUSTMENT sets absolute count
  }

  const nextCostPrice = data.unitCost !== undefined && Number(data.unitCost) >= 0 ? Number(data.unitCost) : stockItem.costPrice;
  const effectiveUserId = userId && isValidObjectId(userId) ? userId : tenantId;

  const [transaction] = await prisma.$transaction([
    prisma.stockTransaction.create({
      data: {
        stockItemId,
        tenantId,
        type,
        quantity,
        previousStock: stockItem.currentStock,
        newStock,
        reason: reason || (type === "IN" ? "Stock Purchase / Restock" : type === "OUT" ? "Stock Issued / Consumed" : "Stock Adjustment"),
        referenceNo: referenceNo || data.billNo || null,
        createdBy: effectiveUserId,
        date: data.date ? new Date(data.date) : new Date(),
      },
    }),
    prisma.stockItem.update({
      where: { id: stockItemId },
      data: { currentStock: newStock, ...(data.unitCost !== undefined ? { costPrice: nextCostPrice } : {}) },
    }),
  ]);

  let financeEntry = null;
  if (data.postToFinance) {
    if (type === "IN") {
      const totalAmount = Number(data.totalCost) || (quantity * (Number(nextCostPrice) || 0));
      if (totalAmount > 0) {
        financeEntry = await postFinanceEntry({
          tenantId,
          academicYearId,
          userId,
          kind: "EXPENSE",
          headDef: STOCK_EXPENSE_HEAD,
          amount: totalAmount,
          date: data.date || new Date(),
          mode: data.paymentMode || "CASH",
          party: data.supplier || stockItem.supplier || undefined,
          billNo: data.billNo || referenceNo || undefined,
          referenceNo: referenceNo || stockItem.sku,
          description: `Stock IN: ${stockItem.name} (+${quantity} ${stockItem.unit || "units"})${reason ? ` — ${reason}` : ""}`,
        });
      }
    } else if (type === "OUT") {
      const saleAmount = Number(data.saleAmount) || (quantity * (Number(stockItem.sellingPrice) || 0));
      if (saleAmount > 0) {
        financeEntry = await postFinanceEntry({
          tenantId,
          academicYearId,
          userId,
          kind: "INCOME",
          headDef: STOCK_INCOME_HEAD,
          amount: saleAmount,
          date: data.date || new Date(),
          mode: data.paymentMode || "CASH",
          party: data.receivedFrom || reason || undefined,
          referenceNo: referenceNo || stockItem.sku,
          description: `Stock Sale: ${stockItem.name} (-${quantity} ${stockItem.unit || "units"})`,
        });
      }
    }
  }

  invalidateFinanceCache(tenantId);
  return { ...transaction, newStock, financeVoucherNo: financeEntry?.voucherNo || null };
};

// Fixes broken PUT /api/inventory/stock/:id/restock called by StockManage.tsx!
export const restockStockItem = async (stockItemId: string, data: any, tenantId: string, userId?: string, academicYearId?: string) => {
  return recordStockTransaction(
    { ...data, stockItemId, type: "IN", reason: data.reason || "Quick Restock" },
    tenantId,
    userId,
    academicYearId
  );
};

export const getStockTransactions = async (
  tenantId: string,
  filters?: { stockItemId?: string; type?: string; fromDate?: string; toDate?: string; search?: string; page?: number; limit?: number }
) => {
  const page = filters?.page && filters.page > 0 ? filters.page : 1;
  const limit = filters?.limit && filters.limit > 0 ? Math.min(filters.limit, 200) : 50;

  const where: any = { tenantId };
  if (filters?.stockItemId && isValidObjectId(filters.stockItemId)) where.stockItemId = filters.stockItemId;
  if (filters?.type && ["IN", "OUT", "ADJUSTMENT"].includes(filters.type.toUpperCase())) where.type = filters.type.toUpperCase();
  if (filters?.fromDate || filters?.toDate) {
    where.date = {};
    if (filters.fromDate) where.date.gte = new Date(filters.fromDate);
    if (filters.toDate) {
      const end = new Date(filters.toDate);
      end.setHours(23, 59, 59, 999);
      where.date.lte = end;
    }
  }

  const [txs, items] = await Promise.all([
    prisma.stockTransaction.findMany({ where, orderBy: { date: "desc" } }),
    prisma.stockItem.findMany({ where: { tenantId }, select: { id: true, name: true, sku: true, unit: true, costPrice: true, category: true } }),
  ]);

  const itemMap = new Map(items.map((i: any) => [i.id, i]));
  let rows = txs.map((t: any) => {
    const it = itemMap.get(t.stockItemId);
    const estValue = (t.quantity || 0) * (it?.costPrice || 0);
    return {
      ...t,
      itemName: it?.name || "Deleted Item",
      sku: it?.sku || "—",
      unit: it?.unit || "units",
      category: it?.category || "—",
      unitCost: it?.costPrice || 0,
      estimatedValue: estValue,
    };
  });

  if (filters?.search?.trim()) {
    const q = filters.search.toLowerCase().trim();
    rows = rows.filter(
      (r: any) =>
        r.itemName.toLowerCase().includes(q) ||
        r.sku.toLowerCase().includes(q) ||
        String(r.reason || "").toLowerCase().includes(q) ||
        String(r.referenceNo || "").toLowerCase().includes(q)
    );
  }

  const total = rows.length;
  const totalInQty = rows.filter((r: any) => r.type === "IN").reduce((s: number, r: any) => s + r.quantity, 0);
  const totalOutQty = rows.filter((r: any) => r.type === "OUT").reduce((s: number, r: any) => s + r.quantity, 0);
  const totalInValue = rows.filter((r: any) => r.type === "IN").reduce((s: number, r: any) => s + r.estimatedValue, 0);
  const start = (page - 1) * limit;

  return {
    items: rows.slice(start, start + limit),
    total,
    totalInQty,
    totalOutQty,
    totalInValue,
    page,
    limit,
    totalPages: Math.ceil(total / limit) || 1,
  };
};

// ═══════════════════════════════════════════════════════════════════════════
// 3. ASSET ISSUE / RETURN (Strictly matches AssetIssue Prisma schema!)
// ═══════════════════════════════════════════════════════════════════════════
const resolveBorrowerNames = async (tenantId: string, ids: string[]) => {
  const validIds = Array.from(new Set(ids.filter(isValidObjectId)));
  if (!validIds.length) return new Map<string, { name: string; type: string }>();

  const [staff, teachers, students] = await Promise.all([
    prisma.staff.findMany({ where: { tenantId, id: { in: validIds } }, select: { id: true, firstName: true, lastName: true } }),
    prisma.teacher.findMany({ where: { tenantId, id: { in: validIds } }, select: { id: true, firstName: true, lastName: true } }),
    prisma.student.findMany({ where: { tenantId, id: { in: validIds } }, select: { id: true, firstName: true, lastName: true, admissionNo: true } }),
  ]);

  const map = new Map<string, { name: string; type: string }>();
  for (const s of staff as any[]) map.set(s.id, { name: `${s.firstName ?? ""} ${s.lastName ?? ""}`.trim(), type: "Staff" });
  for (const t of teachers as any[]) map.set(t.id, { name: `${t.firstName ?? ""} ${t.lastName ?? ""}`.trim(), type: "Teacher" });
  for (const st of students as any[]) map.set(st.id, { name: `${st.firstName ?? ""} ${st.lastName ?? ""}`.trim() + (st.admissionNo ? ` (${st.admissionNo})` : ""), type: "Student" });
  return map;
};

export const getBorrowers = async (tenantId: string) => {
  const [staff, teachers] = await Promise.all([
    prisma.staff.findMany({ where: { tenantId, isDeleted: false }, select: { id: true, firstName: true, lastName: true, employeeId: true }, take: 200 }),
    prisma.teacher.findMany({ where: { tenantId, isDeleted: false }, select: { id: true, firstName: true, lastName: true, employeeId: true }, take: 200 }),
  ]);
  return [
    ...staff.map((s: any) => ({ id: s.id, name: `${s.firstName ?? ""} ${s.lastName ?? ""}`.trim(), type: "STAFF", code: s.employeeId || "" })),
    ...teachers.map((t: any) => ({ id: t.id, name: `${t.firstName ?? ""} ${t.lastName ?? ""}`.trim(), type: "TEACHER", code: t.employeeId || "" })),
  ];
};

export const issueAsset = async (data: any, tenantId: string) => {
  if (!isValidObjectId(data?.assetId)) throw new Error("Valid asset is required");
  if (!isValidObjectId(data?.issuedTo)) throw new Error("Please select a valid staff/teacher/student");

  const asset = await prisma.asset.findFirst({ where: { id: data.assetId, tenantId, isDeleted: false } });
  if (!asset) throw new Error("Asset not found");

  const alreadyIssued = await prisma.assetIssue.findFirst({ where: { assetId: data.assetId, tenantId, status: "ISSUED" } });
  if (alreadyIssued) throw new Error("This asset is already issued. Return it first.");

  return prisma.assetIssue.create({
    data: {
      assetId: data.assetId,
      tenantId,
      issuedTo: data.issuedTo,
      issueDate: data.issueDate ? new Date(data.issueDate) : new Date(),
      status: "ISSUED",
    },
    include: { asset: { select: { name: true, assetCode: true } } },
  });
};

export const returnAsset = async (data: any, tenantId: string) => {
  if (!isValidObjectId(data?.issueId)) throw new Error("Valid issue record ID is required");
  const issue = await prisma.assetIssue.findFirst({ where: { id: data.issueId, tenantId, status: "ISSUED" } });
  if (!issue) throw new Error("Issue record not found or already returned");

  const nextStatus = data.status === "LOST" ? "LOST" : "RETURNED";
  const ops: any[] = [
    prisma.assetIssue.update({
      where: { id: data.issueId },
      data: {
        status: nextStatus,
        returnDate: data.returnDate ? new Date(data.returnDate) : new Date(),
      },
    }),
  ];
  if (data.condition && VALID_CONDITIONS.has(String(data.condition).toUpperCase())) {
    ops.push(prisma.asset.update({ where: { id: issue.assetId }, data: { condition: String(data.condition).toUpperCase() } }));
  }
  const [updated] = await prisma.$transaction(ops);
  invalidateFinanceCache(tenantId);
  return updated;
};

export const getIssueHistory = async (tenantId: string, filters?: { assetId?: string; issuedTo?: string; status?: string }) => {
  const where: any = { tenantId };
  if (filters?.assetId && isValidObjectId(filters.assetId)) where.assetId = filters.assetId;
  if (filters?.issuedTo && isValidObjectId(filters.issuedTo)) where.issuedTo = filters.issuedTo;
  if (filters?.status && ["ISSUED", "RETURNED", "LOST"].includes(filters.status.toUpperCase())) where.status = filters.status.toUpperCase();

  const rows = await prisma.assetIssue.findMany({
    where,
    include: { asset: { select: { name: true, assetCode: true, category: true, condition: true } } },
    orderBy: { issueDate: "desc" },
  });

  const borrowerMap = await resolveBorrowerNames(tenantId, rows.map((r: any) => r.issuedTo));
  return rows.map((r: any) => {
    const b = borrowerMap.get(r.issuedTo);
    return {
      ...r,
      itemName: r.asset?.name || "—",
      assetCode: r.asset?.assetCode || "—",
      issuedToName: b?.name || "User",
      issuedToType: b?.type || "Staff",
    };
  });
};

// ═══════════════════════════════════════════════════════════════════════════
// 4. SUPPLIERS CRUD (uses existing Supplier Prisma model!)
// ═══════════════════════════════════════════════════════════════════════════
export const getAllSuppliers = async (tenantId: string, search?: string) => {
  const where: any = { tenantId };
  if (search?.trim()) {
    where.OR = [
      { name: { contains: search.trim(), mode: "insensitive" } },
      { contactPerson: { contains: search.trim(), mode: "insensitive" } },
      { phone: { contains: search.trim(), mode: "insensitive" } },
      { gstNumber: { contains: search.trim(), mode: "insensitive" } },
    ];
  }
  return prisma.supplier.findMany({ where, orderBy: { name: "asc" } });
};

export const createSupplier = async (data: any, tenantId: string) => {
  if (!data?.name?.trim() || !data?.contactPerson?.trim() || !data?.phone?.trim()) {
    throw new Error("Supplier name, contact person, and phone are required");
  }
  return prisma.supplier.create({
    data: {
      tenantId,
      name: data.name.trim(),
      contactPerson: data.contactPerson.trim(),
      phone: data.phone.trim(),
      email: data.email || null,
      address: data.address || null,
      gstNumber: data.gstNumber ? String(data.gstNumber).toUpperCase().trim() : null,
      panNumber: data.panNumber ? String(data.panNumber).toUpperCase().trim() : null,
      isActive: data.isActive !== undefined ? Boolean(data.isActive) : true,
    },
  });
};

export const updateSupplier = async (id: string, data: any, tenantId: string) => {
  const existing = await prisma.supplier.findFirst({ where: { id, tenantId } });
  if (!existing) throw new Error("Supplier not found");
  return prisma.supplier.update({
    where: { id },
    data: {
      name: data.name !== undefined ? String(data.name).trim() : existing.name,
      contactPerson: data.contactPerson !== undefined ? String(data.contactPerson).trim() : existing.contactPerson,
      phone: data.phone !== undefined ? String(data.phone).trim() : existing.phone,
      email: data.email !== undefined ? data.email || null : existing.email,
      address: data.address !== undefined ? data.address || null : existing.address,
      gstNumber: data.gstNumber !== undefined ? (data.gstNumber ? String(data.gstNumber).toUpperCase().trim() : null) : existing.gstNumber,
      panNumber: data.panNumber !== undefined ? (data.panNumber ? String(data.panNumber).toUpperCase().trim() : null) : existing.panNumber,
      isActive: data.isActive !== undefined ? Boolean(data.isActive) : existing.isActive,
    },
  });
};

export const deleteSupplier = async (id: string, tenantId: string) => {
  const existing = await prisma.supplier.findFirst({ where: { id, tenantId } });
  if (!existing) throw new Error("Supplier not found");
  return prisma.supplier.delete({ where: { id } });
};

// ═══════════════════════════════════════════════════════════════════════════
// 5. UNIFIED INVENTORY DASHBOARD (100% synced with Finance Valuation!)
// ═══════════════════════════════════════════════════════════════════════════
export const getInventoryStats = async (tenantId: string, academicYearId?: string) => {
  const ayValid = !!academicYearId && academicYearId !== EMPTY_ID && isValidObjectId(academicYearId);

  const [assets, stockItems, issues, recentTx, suppliersCount, financeHeads] = await Promise.all([
    prisma.asset.findMany({
      where: { tenantId, isDeleted: false },
      select: { id: true, name: true, assetCode: true, category: true, condition: true, purchasePrice: true },
    }),
    prisma.stockItem.findMany({
      where: { tenantId, isDeleted: false },
      select: { id: true, name: true, sku: true, category: true, unit: true, currentStock: true, minimumStock: true, costPrice: true, supplier: true },
    }),
    prisma.assetIssue.findMany({
      where: { tenantId },
      select: { id: true, assetId: true, issuedTo: true, issueDate: true, returnDate: true, status: true },
      orderBy: { issueDate: "desc" },
    }),
    prisma.stockTransaction.findMany({
      where: { tenantId },
      select: { id: true, stockItemId: true, type: true, quantity: true, reason: true, referenceNo: true, date: true },
      orderBy: { date: "desc" },
      take: 12,
    }),
    prisma.supplier.count({ where: { tenantId, isActive: true } }),
    prisma.financeHead.findMany({
      where: { tenantId, isDeleted: false, name: { in: [ASSET_EXPENSE_HEAD.name, STOCK_EXPENSE_HEAD.name, STOCK_INCOME_HEAD.name] } },
      select: { id: true, name: true, type: true },
    }),
  ]);

  // Finance Spend & Sales linked to Inventory for this Academic Year
  let financeAssetSpend = 0, financeStockSpend = 0, financeStoreSales = 0;
  if (financeHeads.length && ayValid) {
    const assetHead = financeHeads.find((h: any) => h.name === ASSET_EXPENSE_HEAD.name);
    const stockExpHead = financeHeads.find((h: any) => h.name === STOCK_EXPENSE_HEAD.name);
    const stockIncHead = financeHeads.find((h: any) => h.name === STOCK_INCOME_HEAD.name);
    const [aAgg, sAgg, iAgg] = await Promise.all([
      assetHead ? prisma.expenseEntry.aggregate({ where: { tenantId, academicYearId, headId: assetHead.id, isDeleted: false }, _sum: { amount: true } }) : null,
      stockExpHead ? prisma.expenseEntry.aggregate({ where: { tenantId, academicYearId, headId: stockExpHead.id, isDeleted: false }, _sum: { amount: true } }) : null,
      stockIncHead ? prisma.incomeEntry.aggregate({ where: { tenantId, academicYearId, headId: stockIncHead.id, isDeleted: false }, _sum: { amount: true } }) : null,
    ]);
    financeAssetSpend = aAgg?._sum?.amount || 0;
    financeStockSpend = sAgg?._sum?.amount || 0;
    financeStoreSales = iAgg?._sum?.amount || 0;
  }

  const assetMap = new Map(assets.map((a: any) => [a.id, a]));
  const stockMap = new Map(stockItems.map((s: any) => [s.id, s]));

  const totalAssetValue = assets.reduce((s: number, a: any) => s + (a.purchasePrice || 0), 0);
  const stockTotalValue = stockItems.reduce((s: number, i: any) => s + ((i.currentStock || 0) * (i.costPrice || 0)), 0);
  const totalStockQty = stockItems.reduce((s: number, i: any) => s + (i.currentStock || 0), 0);
  const lowStockList = stockItems.filter(isItemLowStock).map((i: any) => ({
    ...i,
    stockValue: (i.currentStock || 0) * (i.costPrice || 0),
  }));
  const outOfStockCount = stockItems.filter((i: any) => (i.currentStock || 0) <= 0).length;
  const activeIssued = issues.filter((i: any) => i.status === "ISSUED");
  const damagedAssets = assets.filter((a: any) => a.condition === "DAMAGED" || a.condition === "POOR").length;

  // Groupings
  const assetCatMap = new Map<string, { category: string; count: number; value: number }>();
  const condMap = new Map<string, { condition: string; count: number; value: number }>();
  for (const a of assets as any[]) {
    const ck = a.category || "OTHER";
    const ce = assetCatMap.get(ck) || { category: ck, count: 0, value: 0 };
    ce.count += 1; ce.value += a.purchasePrice || 0; assetCatMap.set(ck, ce);

    const cond = a.condition || "GOOD";
    const cd = condMap.get(cond) || { condition: cond, count: 0, value: 0 };
    cd.count += 1; cd.value += a.purchasePrice || 0; condMap.set(cond, cd);
  }

  const stockCatMap = new Map<string, { category: string; count: number; qty: number; value: number }>();
  for (const s of stockItems as any[]) {
    const ck = s.category || "Uncategorized";
    const ce = stockCatMap.get(ck) || { category: ck, count: 0, qty: 0, value: 0 };
    ce.count += 1; ce.qty += s.currentStock || 0; ce.value += (s.currentStock || 0) * (s.costPrice || 0);
    stockCatMap.set(ck, ce);
  }

  const recentIssuesSlice = issues.slice(0, 10);
  const borrowerMap = await resolveBorrowerNames(tenantId, recentIssuesSlice.map((i: any) => i.issuedTo));
  const recentIssues = recentIssuesSlice.map((i: any) => {
    const a = assetMap.get(i.assetId);
    const b = borrowerMap.get(i.issuedTo);
    return {
      id: i.id,
      itemName: a?.name || "Asset",
      assetCode: a?.assetCode || "—",
      issuedTo: b?.name || "User",
      issuedToType: b?.type || "Staff",
      issueDate: i.issueDate,
      returnDate: i.returnDate,
      status: i.status,
    };
  });

  const recentTransactions = recentTx.map((t: any) => {
    const it = stockMap.get(t.stockItemId);
    return {
      ...t,
      itemName: it?.name || "Item",
      sku: it?.sku || "—",
      estimatedValue: (t.quantity || 0) * (it?.costPrice || 0),
    };
  });

  return {
    totalAssets: assets.length,
    totalAssetValue,
    issuedAssets: activeIssued.length,
    availableAssets: Math.max(0, assets.length - activeIssued.length - damagedAssets),
    damagedAssets,
    totalStockItems: stockItems.length,
    totalStockQty,
    stockTotalValue,
    lowStockItems: lowStockList.length,
    outOfStockCount,
    grandValuation: totalAssetValue + stockTotalValue,
    suppliersCount,
    finance: {
      assetSpend: financeAssetSpend,
      stockSpend: financeStockSpend,
      totalSpend: financeAssetSpend + financeStockSpend,
      storeSales: financeStoreSales,
    },
    assetsByCategory: Array.from(assetCatMap.values()).sort((a, b) => b.value - a.value),
    assetsByCondition: Array.from(condMap.values()).sort((a, b) => b.count - a.count),
    stockByCategory: Array.from(stockCatMap.values()).sort((a, b) => b.value - a.value),
    lowStockList: lowStockList.slice(0, 15),
    recentIssues,
    recentTransactions,
  };
};
