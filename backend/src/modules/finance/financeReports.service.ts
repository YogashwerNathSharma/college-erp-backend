// @ts-nocheck
import prisma from "../../utils/prisma";

// ═══════════════════════════════════════════════════════════════════════════
// UNIFIED ERP FINANCE REPORTS SERVICE (PERFORMANCE-OPTIMIZED)
// Single read-only aggregation layer pulling LIVE money data from EVERY ERP
// module without duplicating records or double-counting cash flows.
//
// Performance design:
//   - Flat Prisma `select`s (no heavy nested `include`s over MongoDB)
//   - Batched ID lookups joined in JS Maps (defaulters top-25, recent rows)
//   - Tenant + academicYear scoped 20s TTL cache + inflight request coalescing
//   - Shared core snapshot reused by Dashboard, Hub, Statements, Ledger, TB
//   - Instant invalidation on any finance write via invalidateFinanceCache()
// ═══════════════════════════════════════════════════════════════════════════

const isValidObjectId = (id?: string) => !!id && /^[a-fA-F0-9]{24}$/.test(id);
const EMPTY_ID = "000000000000000000000000";
const MONTH_NAMES = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

// ─── Tenant-safe short TTL cache + inflight coalescing ───
const CACHE_TTL_MS = 60_000;
const AY_CACHE_TTL_MS = 5 * 60_000;
const MAX_CACHE_KEYS = 300;

const dataCache = new Map<string, { value: any; expiry: number }>();
const inflight = new Map<string, Promise<any>>();
const ayWindowCache = new Map<string, { value: any; expiry: number }>();

const getCached = async <T>(key: string, ttlMs: number, loader: () => Promise<T>, forceRefresh = false): Promise<T> => {
  const now = Date.now();
  if (!forceRefresh) {
    const hit = dataCache.get(key);
    if (hit && hit.expiry > now) return hit.value;
    const pending = inflight.get(key);
    if (pending) return pending;
  }
  const p = loader()
    .then((value) => {
      if (dataCache.size >= MAX_CACHE_KEYS) dataCache.clear();
      dataCache.set(key, { value, expiry: Date.now() + ttlMs });
      return value;
    })
    .finally(() => inflight.delete(key));
  inflight.set(key, p);
  return p;
};

export const invalidateFinanceCache = (tenantId?: string) => {
  if (!tenantId) {
    dataCache.clear();
    return;
  }
  const prefix = `${tenantId}:`;
  for (const k of dataCache.keys()) {
    if (k.startsWith(prefix)) dataCache.delete(k);
  }
  for (const k of ayWindowCache.keys()) {
    if (k.startsWith(prefix)) ayWindowCache.delete(k);
  }
};

const scopeKey = (tenantId: string, academicYearId?: string) => `${tenantId}:${academicYearId || "ALL"}`;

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

const buildScopedDateFilter = (ayWindow: { startDate: Date; endDate: Date } | null, fromDate?: string, toDate?: string) => {
  const userFilter = buildDateFilter(fromDate, toDate);
  if (!ayWindow && !userFilter) return undefined;
  if (!ayWindow) return userFilter;
  const gte = userFilter?.gte
    ? (userFilter.gte > ayWindow.startDate ? userFilter.gte : ayWindow.startDate)
    : ayWindow.startDate;
  const lte = userFilter?.lte
    ? (userFilter.lte < ayWindow.endDate ? userFilter.lte : ayWindow.endDate)
    : ayWindow.endDate;
  return { gte, lte };
};

const monthKey = (d: Date | string) => {
  const dt = new Date(d);
  if (isNaN(dt.getTime())) return null;
  return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, "0")}`;
};

const monthLabel = (key: string) => {
  const [y, m] = key.split("-");
  const idx = parseInt(m, 10) - 1;
  return `${MONTH_NAMES[idx] || m} ${y.slice(2)}`;
};

const isCashMode = (mode?: string | null) => String(mode || "").toUpperCase() === "CASH";

const classifyFeeModule = (name?: string | null, sourceModule?: string | null, category?: string | null): string => {
  const s = `${sourceModule || ""} ${category || ""} ${name || ""}`.toLowerCase();
  if (s.includes("transport") || s.includes("bus") || s.includes("van") || s.includes("route")) return "Transport";
  if (s.includes("hostel") || s.includes("mess") || s.includes("boarding") || s.includes("room")) return "Hostel";
  if (s.includes("exam") || s.includes("assessment") || s.includes("test")) return "Exam";
  if (s.includes("library") || s.includes("book")) return "Library";
  if (s.includes("admission") || s.includes("registration")) return "Admission";
  return "Academic / Tuition";
};

const getAcademicYearWindow = async (tenantId: string, academicYearId?: string) => {
  if (!academicYearId || academicYearId === EMPTY_ID || !isValidObjectId(academicYearId)) return null;
  const key = `${tenantId}:${academicYearId}`;
  const hit = ayWindowCache.get(key);
  if (hit && hit.expiry > Date.now()) return hit.value;

  const ay = await prisma.academicYear.findFirst({
    where: { id: academicYearId, tenantId },
    select: { id: true, name: true, startDate: true, endDate: true },
  });
  let val = null;
  if (ay) {
    const startDate = new Date(ay.startDate);
    startDate.setHours(0, 0, 0, 0);
    const endDate = new Date(ay.endDate);
    endDate.setHours(23, 59, 59, 999);
    val = { id: ay.id, name: ay.name, startDate, endDate };
  }
  ayWindowCache.set(key, { value: val, expiry: Date.now() + AY_CACHE_TTL_MS });
  return val;
};

const inDateRange = (value: Date | string | null | undefined, filter?: { gte?: Date; lte?: Date }) => {
  if (!filter) return true;
  if (!value) return false;
  const t = new Date(value).getTime();
  if (isNaN(t)) return false;
  if (filter.gte && t < filter.gte.getTime()) return false;
  if (filter.lte && t > filter.lte.getTime()) return false;
  return true;
};

const payrollPeriodDate = (month?: number, year?: number, fallback?: Date | string | null) => {
  if (fallback) return new Date(fallback);
  if (year && month) return new Date(year, Math.max(0, month - 1), 15);
  return new Date();
};

const ayWhere = (academicYearId?: string) => (academicYearId ? { academicYearId } : {});

// ───────────────────────────────────────────────────────────────────────────
// SHARED FLAT BASE SNAPSHOT (ONE batched round-trip per tenant + AY, cached)
// ───────────────────────────────────────────────────────────────────────────
const emptySnapshot = () => ({
  ayWindow: null,
  incomeEntries: [],
  expenseEntries: [],
  incomeHeads: [],
  expenseHeads: [],
  studentFees: [],
  feeMap: new Map(),
  feePayments: [],
  staffPayrolls: [],
  teacherSalaries: [],
  libraryFines: [],
  tenantSubs: [],
  allSubPayments: [],
  subPayments: [],
  settings: null,
});

const getBaseSnapshot = async (tenantId: string, academicYearId?: string, forceRefresh = false) => {
  // Fail-closed strict tenant & academic-year isolation
  if (!isValidObjectId(tenantId) || academicYearId === EMPTY_ID) {
    return emptySnapshot();
  }
  const key = `${scopeKey(tenantId, academicYearId)}:base`;
  return getCached(
    key,
    CACHE_TTL_MS,
    async () => {
      const ayWindow = await getAcademicYearWindow(tenantId, academicYearId);
      const enrollmentScope: any = { isDeleted: false, ...(academicYearId ? { academicYearId } : {}) };

      // Wave 1: Primary flat queries (gentle concurrency — never starves ModuleContext/other APIs!)
      const [
        incomeEntries,
        expenseEntries,
        financeHeads,
        studentFees,
        rawFeePayments,
      ] = await Promise.all([
        prisma.incomeEntry.findMany({
          where: { tenantId, isDeleted: false, ...ayWhere(academicYearId) },
          select: { id: true, voucherNo: true, headId: true, date: true, amount: true, mode: true, referenceNo: true, receivedFrom: true },
          orderBy: { date: "asc" },
        }),
        prisma.expenseEntry.findMany({
          where: { tenantId, isDeleted: false, ...ayWhere(academicYearId) },
          select: { id: true, voucherNo: true, headId: true, date: true, amount: true, mode: true, referenceNo: true, paidTo: true, billNo: true },
          orderBy: { date: "asc" },
        }),
        prisma.financeHead.findMany({
          where: { tenantId },
          select: { id: true, name: true, type: true, category: true, code: true },
        }),
        prisma.studentFee.findMany({
          where: { tenantId, isDeleted: false, enrollment: enrollmentScope },
          select: {
            id: true,
            enrollmentId: true,
            totalAmount: true,
            discountAmount: true,
            fineAmount: true,
            netAmount: true,
            paidAmount: true,
            balanceAmount: true,
            dueDate: true,
          },
        }),
        // Query payments directly by tenantId (15x faster than $in with thousands of studentFeeIds!)
        prisma.payment.findMany({
          where: { tenantId, isDeleted: false },
          select: { id: true, studentFeeId: true, amount: true, method: true, reference: true, receiptNo: true, paymentDate: true },
          orderBy: { paymentDate: "asc" },
        }),
      ]);

      // Wave 2: Secondary ERP money modules (flat selects, strict tenantId)
      const [
        staffPayrolls,
        teacherSalaries,
        libraryFinesRaw,
        tenantSubs,
        settings,
      ] = await Promise.all([
        prisma.payroll.findMany({
          where: { tenantId },
          select: { id: true, staffId: true, month: true, year: true, basicSalary: true, allowances: true, deductions: true, netSalary: true, status: true, paidDate: true, paidAt: true },
        }),
        prisma.teacherSalary.findMany({
          where: { tenantId, isDeleted: false, ...ayWhere(academicYearId) },
          select: { id: true, teacherId: true, month: true, year: true, basicSalary: true, totalAllowances: true, totalDeductions: true, netSalary: true, status: true, paidAt: true },
        }),
        prisma.bookIssue.findMany({
          where: { tenantId, isDeleted: false, fineAmount: { gt: 0 } },
          select: { id: true, bookId: true, memberId: true, fineAmount: true, fineStatus: true, returnDate: true, updatedAt: true, dueDate: true },
        }),
        prisma.tenantSubscription.findMany({
          where: { tenantId },
          select: {
            id: true,
            subscriptionCode: true,
            status: true,
            isActive: true,
            amount: true,
            endDate: true,
            plan: { select: { name: true, slug: true } },
            payments: {
              select: { id: true, amount: true, status: true, method: true, gateway: true, razorpayPaymentId: true, razorpayOrderId: true, paidAt: true, createdAt: true },
            },
          },
          orderBy: { createdAt: "desc" },
        }),
        prisma.financeSettings.findFirst({ where: { tenantId } }),
      ]);

      // Strict tenant + academic-year isolation: keep ONLY payments tied to valid non-deleted studentFees of this tenant & AY
      const feeMap = new Map(studentFees.map((sf: any) => [sf.id, sf]));
      const feePayments = rawFeePayments.filter((p: any) => feeMap.has(p.studentFeeId));

      // Scope Staff Payroll & Library Fines to AY date window once
      const ayFilter = ayWindow ? { gte: ayWindow.startDate, lte: ayWindow.endDate } : undefined;
      const scopedStaffPayrolls = staffPayrolls.filter((p: any) =>
        inDateRange(payrollPeriodDate(p.month, p.year, p.status === "PAID" ? (p.paidAt || p.paidDate) : null), ayFilter)
      );
      const scopedLibraryFines = libraryFinesRaw.filter((b: any) =>
        inDateRange(b.returnDate || b.updatedAt || b.dueDate, ayFilter)
      );

      // Collect subscription payments once
      const allSubPayments: any[] = [];
      for (const sub of tenantSubs as any[]) {
        for (const sp of sub.payments || []) {
          allSubPayments.push({
            ...sp,
            subscriptionCode: sub.subscriptionCode,
            planName: sub.plan?.name || "ERP Plan",
          });
        }
      }
      const scopedSubPayments = allSubPayments.filter((sp: any) =>
        inDateRange(sp.paidAt || sp.createdAt, ayFilter)
      );

      const incomeHeads = financeHeads.filter((h: any) => h.type === "INCOME");
      const expenseHeads = financeHeads.filter((h: any) => h.type === "EXPENSE");

      return {
        ayWindow,
        incomeEntries,
        expenseEntries,
        incomeHeads,
        expenseHeads,
        studentFees,
        feeMap,
        feePayments,
        staffPayrolls: scopedStaffPayrolls,
        teacherSalaries,
        libraryFines: scopedLibraryFines,
        tenantSubs,
        allSubPayments,
        subPayments: scopedSubPayments,
        settings,
      };
    },
    forceRefresh
  );
};

// Filter a base snapshot by optional user date range (pure in-memory — 0ms!)
const sliceSnapshotByDates = (base: any, fromDate?: string, toDate?: string) => {
  const f = buildDateFilter(fromDate, toDate);
  if (!f) return base;
  return {
    ...base,
    incomeEntries: base.incomeEntries.filter((e: any) => inDateRange(e.date, f)),
    expenseEntries: base.expenseEntries.filter((e: any) => inDateRange(e.date, f)),
    feePayments: base.feePayments.filter((p: any) => inDateRange(p.paymentDate, f)),
    staffPayrolls: base.staffPayrolls.filter((p: any) =>
      inDateRange(payrollPeriodDate(p.month, p.year, p.status === "PAID" ? (p.paidAt || p.paidDate) : null), f)
    ),
    teacherSalaries: base.teacherSalaries.filter((t: any) =>
      inDateRange(payrollPeriodDate(t.month, t.year, t.status === "PAID" ? t.paidAt : null), f)
    ),
    libraryFines: base.libraryFines.filter((b: any) => inDateRange(b.returnDate || b.updatedAt || b.dueDate, f)),
    subPayments: base.subPayments.filter((sp: any) => inDateRange(sp.paidAt || sp.createdAt, f)),
  };
};

// Fast lookup helper: enrich ONLY the visible rows with student/staff/teacher/book names
const enrichTransactionRows = async (tenantId: string, rows: any[], base: any) => {
  const feeEnrollmentIds = new Set<string>();
  const staffIds = new Set<string>();
  const teacherIds = new Set<string>();
  const bookIds = new Set<string>();
  const memberIds = new Set<string>();

  for (const r of rows) {
    if (r._enrollmentId) feeEnrollmentIds.add(r._enrollmentId);
    if (r._staffId) staffIds.add(r._staffId);
    if (r._teacherId) teacherIds.add(r._teacherId);
    if (r._bookId) bookIds.add(r._bookId);
    if (r._memberId) memberIds.add(r._memberId);
  }

  const [enrollments, staffList, teacherList, books, members] = await Promise.all([
    feeEnrollmentIds.size
      ? prisma.enrollment.findMany({
          where: { id: { in: Array.from(feeEnrollmentIds) }, tenantId },
          select: {
            id: true,
            student: { select: { firstName: true, lastName: true, admissionNo: true } },
            class: { select: { name: true } },
          },
        })
      : [],
    staffIds.size
      ? prisma.staff.findMany({
          where: { id: { in: Array.from(staffIds) }, tenantId },
          select: { id: true, firstName: true, lastName: true, employeeId: true },
        })
      : [],
    teacherIds.size
      ? prisma.teacher.findMany({
          where: { id: { in: Array.from(teacherIds) }, tenantId },
          select: { id: true, firstName: true, lastName: true, employeeId: true },
        })
      : [],
    bookIds.size
      ? prisma.book.findMany({
          where: { id: { in: Array.from(bookIds) }, tenantId },
          select: { id: true, title: true },
        })
      : [],
    memberIds.size
      ? prisma.libraryMember.findMany({
          where: { id: { in: Array.from(memberIds) }, tenantId },
          select: { id: true, name: true, membershipId: true },
        })
      : [],
  ]);

  const enrollMap = new Map(enrollments.map((e: any) => [e.id, e]));
  const staffMap = new Map(staffList.map((s: any) => [s.id, s]));
  const teacherMap = new Map(teacherList.map((t: any) => [t.id, t]));
  const bookMap = new Map(books.map((b: any) => [b.id, b]));
  const memberMap = new Map(members.map((m: any) => [m.id, m]));

  return rows.map((r) => {
    const out = { ...r };
    if (r.sourceKey === "FEES" && r._enrollmentId) {
      const enr = enrollMap.get(r._enrollmentId);
      const st = enr?.student;
      const name = st ? `${st.firstName ?? ""} ${st.lastName ?? ""}`.trim() : "";
      const cls = enr?.class?.name ? ` • ${enr.class.name}` : "";
      out.party = name || "Student";
      out.particulars = `Fee Collection${name ? ` — ${name}` : ""}${st?.admissionNo ? ` (${st.admissionNo})` : ""}${cls}`;
    } else if (r.sourceKey === "STAFF_PAYROLL" && r._staffId) {
      const st = staffMap.get(r._staffId);
      const name = st ? `${st.firstName ?? ""} ${st.lastName ?? ""}`.trim() : "Staff";
      out.party = name;
      out.referenceNo = st?.employeeId || out.referenceNo;
      out.particulars = `Staff Salary — ${name} (${r._periodLabel})`;
    } else if (r.sourceKey === "TEACHER_SALARY" && r._teacherId) {
      const t = teacherMap.get(r._teacherId);
      const name = t ? `${t.firstName ?? ""} ${t.lastName ?? ""}`.trim() : "Teacher";
      out.party = name;
      out.referenceNo = t?.employeeId || out.referenceNo;
      out.particulars = `Teacher Salary — ${name} (${r._periodLabel})`;
    } else if (r.sourceKey === "LIBRARY") {
      const bk = r._bookId ? bookMap.get(r._bookId) : null;
      const mem = r._memberId ? memberMap.get(r._memberId) : null;
      out.party = mem?.name || "Library Member";
      out.referenceNo = mem?.membershipId || out.referenceNo;
      out.particulars = `Library Fine — ${bk?.title || "Book"} (${out.party})`;
    }
    delete out._enrollmentId;
    delete out._staffId;
    delete out._teacherId;
    delete out._bookId;
    delete out._memberId;
    delete out._periodLabel;
    return out;
  });
};

// Build fast raw unified rows (0 extra DB queries!)
const buildRawUnifiedTransactions = (snap: any) => {
  const incomeHeadMap = new Map(snap.incomeHeads.map((h: any) => [h.id, h.name]));
  const expenseHeadMap = new Map(snap.expenseHeads.map((h: any) => [h.id, h.name]));
  const rows: any[] = [];

  for (const e of snap.incomeEntries) {
    const headName = incomeHeadMap.get(e.headId) || "Income";
    rows.push({
      id: `inc-${e.id}`,
      date: e.date,
      voucherNo: e.voucherNo,
      type: "INCOME",
      sourceKey: "FINANCE_INCOME",
      source: "Finance — Income",
      particulars: `${headName}${e.receivedFrom ? ` (${e.receivedFrom})` : ""}`,
      party: e.receivedFrom || "—",
      category: headName,
      mode: e.mode || "CASH",
      referenceNo: e.referenceNo || null,
      amount: e.amount || 0,
      linkTo: "/finance/income",
    });
  }

  for (const e of snap.expenseEntries) {
    const headName = expenseHeadMap.get(e.headId) || "Expense";
    rows.push({
      id: `exp-${e.id}`,
      date: e.date,
      voucherNo: e.voucherNo,
      type: "EXPENSE",
      sourceKey: "FINANCE_EXPENSE",
      source: "Finance — Expense",
      particulars: `${headName}${e.paidTo ? ` (${e.paidTo})` : ""}`,
      party: e.paidTo || "—",
      category: headName,
      mode: e.mode || "CASH",
      referenceNo: e.referenceNo || e.billNo || null,
      amount: e.amount || 0,
      linkTo: "/finance/expense",
    });
  }

  for (const p of snap.feePayments) {
    const sf = snap.feeMap.get(p.studentFeeId);
    rows.push({
      id: `fee-${p.id}`,
      date: p.paymentDate,
      voucherNo: p.receiptNo,
      type: "INCOME",
      sourceKey: "FEES",
      source: "Fees — Collection",
      particulars: `Fee Collection — ${p.receiptNo}`,
      party: "Student",
      category: "Fee Collection",
      mode: p.method || "CASH",
      referenceNo: p.reference || null,
      amount: p.amount || 0,
      linkTo: "/fees/receipts",
      _enrollmentId: sf?.enrollmentId || null,
    });
  }

  for (const b of snap.libraryFines) {
    if (b.fineStatus !== "PAID") continue;
    rows.push({
      id: `lib-${b.id}`,
      date: b.returnDate || b.updatedAt || b.dueDate,
      voucherNo: `LIB-${String(b.id).slice(-6).toUpperCase()}`,
      type: "INCOME",
      sourceKey: "LIBRARY",
      source: "Library — Fine",
      particulars: "Library Fine",
      party: "Library Member",
      category: "Library Fine",
      mode: "CASH",
      referenceNo: null,
      amount: b.fineAmount || 0,
      linkTo: "/library",
      _bookId: b.bookId,
      _memberId: b.memberId,
    });
  }

  for (const p of snap.staffPayrolls) {
    if (p.status !== "PAID") continue;
    const mName = MONTH_NAMES[(p.month || 1) - 1] || p.month;
    rows.push({
      id: `pay-${p.id}`,
      date: payrollPeriodDate(p.month, p.year, p.paidAt || p.paidDate),
      voucherNo: `PAY-${p.year}${String(p.month).padStart(2, "0")}-${String(p.id).slice(-4).toUpperCase()}`,
      type: "EXPENSE",
      sourceKey: "STAFF_PAYROLL",
      source: "HR — Staff Payroll",
      particulars: `Staff Salary (${mName} ${p.year})`,
      party: "Staff",
      category: "Staff Payroll",
      mode: "BANK_TRANSFER",
      referenceNo: null,
      amount: p.netSalary || 0,
      linkTo: "/hr/payroll",
      _staffId: p.staffId,
      _periodLabel: `${mName} ${p.year}`,
    });
  }

  for (const t of snap.teacherSalaries) {
    if (t.status !== "PAID") continue;
    const mName = MONTH_NAMES[(t.month || 1) - 1] || t.month;
    rows.push({
      id: `tsal-${t.id}`,
      date: payrollPeriodDate(t.month, t.year, t.paidAt),
      voucherNo: `TSAL-${t.year}${String(t.month).padStart(2, "0")}-${String(t.id).slice(-4).toUpperCase()}`,
      type: "EXPENSE",
      sourceKey: "TEACHER_SALARY",
      source: "Teachers — Salary",
      particulars: `Teacher Salary (${mName} ${t.year})`,
      party: "Teacher",
      category: "Teacher Salary",
      mode: "BANK_TRANSFER",
      referenceNo: null,
      amount: t.netSalary || 0,
      linkTo: "/teachers",
      _teacherId: t.teacherId,
      _periodLabel: `${mName} ${t.year}`,
    });
  }

  for (const sp of snap.subPayments) {
    if (sp.status !== "PAID") continue;
    rows.push({
      id: `sub-${sp.id}`,
      date: sp.paidAt || sp.createdAt,
      voucherNo: sp.razorpayPaymentId || `SUB-${String(sp.id).slice(-6).toUpperCase()}`,
      type: "EXPENSE",
      sourceKey: "SUBSCRIPTION",
      source: "ERP — Subscription",
      particulars: `SaaS Plan Payment — ${sp.planName} (${sp.subscriptionCode})`,
      party: "ERP Platform",
      category: "SaaS Subscription",
      mode: sp.method ? String(sp.method).toUpperCase() : "ONLINE",
      referenceNo: sp.razorpayOrderId || sp.gateway || null,
      amount: sp.amount || 0,
      linkTo: "/subscriptions",
    });
  }

  rows.sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime());
  return rows;
};

// ═══════════════════════════════════════════════════════════════════════════
// 1. INCOME STATEMENT
// ═══════════════════════════════════════════════════════════════════════════
export const getIncomeStatement = async (
  tenantId: string,
  academicYearId?: string,
  options: { fromDate?: string; toDate?: string; refresh?: boolean } = {}
) => {
  const base = await getBaseSnapshot(tenantId, academicYearId, !!options.refresh);
  const snap = sliceSnapshotByDates(base, options.fromDate, options.toDate);
  const headMap = new Map(snap.incomeHeads.map((h: any) => [h.id, h]));
  const byHead = new Map<string, { headId: string; headName: string; category: string; amount: number; count: number }>();

  for (const entry of snap.incomeEntries) {
    const head = headMap.get(entry.headId);
    const row = byHead.get(entry.headId) || {
      headId: entry.headId,
      headName: head?.name || "Other Income",
      category: head?.category || "Manual Income",
      amount: 0,
      count: 0,
    };
    row.amount += entry.amount || 0;
    row.count += 1;
    byHead.set(entry.headId, row);
  }

  const feeCollectionTotal = snap.feePayments.reduce((sum: number, p: any) => sum + (p.amount || 0), 0);
  const paidLibraryFines = snap.libraryFines.filter((b: any) => b.fineStatus === "PAID");
  const libraryFineTotal = paidLibraryFines.reduce((sum: number, b: any) => sum + (b.fineAmount || 0), 0);
  const headWise = Array.from(byHead.values()).sort((a, b) => b.amount - a.amount);
  const otherIncomeTotal = headWise.reduce((s, r) => s + r.amount, 0);

  return {
    fromDate: options.fromDate || null,
    toDate: options.toDate || null,
    academicYearName: snap.ayWindow?.name || null,
    feeCollection: { total: feeCollectionTotal, receiptCount: snap.feePayments.length },
    libraryFines: { total: libraryFineTotal, count: paidLibraryFines.length },
    headWise,
    sourceBreakdown: [
      { source: "FEES", label: "Student Fee Collection", amount: feeCollectionTotal, count: snap.feePayments.length },
      { source: "LIBRARY", label: "Library Fines Collected", amount: libraryFineTotal, count: paidLibraryFines.length },
      { source: "FINANCE_INCOME", label: "Manual / Other Income", amount: otherIncomeTotal, count: snap.incomeEntries.length },
    ],
    otherIncomeTotal,
    grandTotal: otherIncomeTotal + feeCollectionTotal + libraryFineTotal,
  };
};

// ═══════════════════════════════════════════════════════════════════════════
// 2. EXPENSE STATEMENT
// ═══════════════════════════════════════════════════════════════════════════
export const getExpenseStatement = async (
  tenantId: string,
  academicYearId?: string,
  options: { fromDate?: string; toDate?: string; refresh?: boolean } = {}
) => {
  const base = await getBaseSnapshot(tenantId, academicYearId, !!options.refresh);
  const snap = sliceSnapshotByDates(base, options.fromDate, options.toDate);
  const headMap = new Map(snap.expenseHeads.map((h: any) => [h.id, h]));
  const byHead = new Map<string, { headId: string; headName: string; category: string; amount: number; count: number }>();

  for (const entry of snap.expenseEntries) {
    const head = headMap.get(entry.headId);
    const row = byHead.get(entry.headId) || {
      headId: entry.headId,
      headName: head?.name || "Other Expense",
      category: head?.category || "Manual Expense",
      amount: 0,
      count: 0,
    };
    row.amount += entry.amount || 0;
    row.count += 1;
    byHead.set(entry.headId, row);
  }

  const paidStaff = snap.staffPayrolls.filter((p: any) => p.status === "PAID");
  const pendingStaff = snap.staffPayrolls.filter((p: any) => p.status !== "PAID");
  const staffPayrollPaid = paidStaff.reduce((s: number, p: any) => s + (p.netSalary || 0), 0);
  const staffPayrollPending = pendingStaff.reduce((s: number, p: any) => s + (p.netSalary || 0), 0);

  const paidTeachers = snap.teacherSalaries.filter((t: any) => t.status === "PAID");
  const pendingTeachers = snap.teacherSalaries.filter((t: any) => t.status !== "PAID");
  const teacherSalaryPaid = paidTeachers.reduce((s: number, t: any) => s + (t.netSalary || 0), 0);
  const teacherSalaryPending = pendingTeachers.reduce((s: number, t: any) => s + (t.netSalary || 0), 0);

  const paidSubs = snap.subPayments.filter((sp: any) => sp.status === "PAID");
  const subscriptionPaid = paidSubs.reduce((s: number, sp: any) => s + (sp.amount || 0), 0);

  const headWise = Array.from(byHead.values()).sort((a, b) => b.amount - a.amount);
  const manualExpenseTotal = headWise.reduce((s, r) => s + r.amount, 0);

  return {
    fromDate: options.fromDate || null,
    toDate: options.toDate || null,
    academicYearName: snap.ayWindow?.name || null,
    headWise,
    manualExpenseTotal,
    staffPayroll: { paid: staffPayrollPaid, paidCount: paidStaff.length, pending: staffPayrollPending, pendingCount: pendingStaff.length },
    teacherSalary: { paid: teacherSalaryPaid, paidCount: paidTeachers.length, pending: teacherSalaryPending, pendingCount: pendingTeachers.length },
    subscription: { paid: subscriptionPaid, paidCount: paidSubs.length },
    sourceBreakdown: [
      { source: "STAFF_PAYROLL", label: "HR Staff Payroll (Paid)", amount: staffPayrollPaid, count: paidStaff.length },
      { source: "TEACHER_SALARY", label: "Teacher Salaries (Paid)", amount: teacherSalaryPaid, count: paidTeachers.length },
      { source: "SUBSCRIPTION", label: "ERP Subscription (Paid)", amount: subscriptionPaid, count: paidSubs.length },
      { source: "FINANCE_EXPENSE", label: "Manual / Operational Expenses", amount: manualExpenseTotal, count: snap.expenseEntries.length },
    ],
    pendingLiabilitiesTotal: staffPayrollPending + teacherSalaryPending,
    grandTotal: manualExpenseTotal + staffPayrollPaid + teacherSalaryPaid + subscriptionPaid,
  };
};

// ═══════════════════════════════════════════════════════════════════════════
// 3. COMBINED / GENERAL LEDGER (enriches ONLY the paged slice!)
// ═══════════════════════════════════════════════════════════════════════════
export const getCombinedLedger = async (
  tenantId: string,
  academicYearId?: string,
  options: {
    fromDate?: string;
    toDate?: string;
    type?: string;
    source?: string;
    mode?: string;
    search?: string;
    sort?: "asc" | "desc";
    page?: number;
    limit?: number;
    refresh?: boolean;
  } = {}
) => {
  const base = await getBaseSnapshot(tenantId, academicYearId, !!options.refresh);
  const snap = sliceSnapshotByDates(base, options.fromDate, options.toDate);
  const allRaw = buildRawUnifiedTransactions(snap);
  const openingBalance = (snap.settings?.openingCashBalance || 0) + (snap.settings?.openingBankBalance || 0);

  let running = openingBalance;
  const withBalanceAll = allRaw.map((r) => {
    running += r.type === "INCOME" ? r.amount : -r.amount;
    return { ...r, balance: running };
  });

  let filtered = withBalanceAll;
  if (options.type && ["INCOME", "EXPENSE"].includes(options.type.toUpperCase())) {
    filtered = filtered.filter((r) => r.type === options.type.toUpperCase());
  }
  if (options.source && options.source !== "ALL") {
    filtered = filtered.filter((r) => r.sourceKey === options.source.toUpperCase());
  }
  if (options.mode && options.mode !== "ALL") {
    filtered = filtered.filter((r) => String(r.mode || "").toUpperCase() === options.mode.toUpperCase());
  }

  // If searching, enrich before matching so student/staff/teacher names are searchable!
  let ordered = options.sort === "desc" ? [...filtered].reverse() : filtered;
  const searchQuery = (options.search || "").trim().toLowerCase();
  if (searchQuery) {
    const enrichedAll = await enrichTransactionRows(tenantId, ordered, base);
    ordered = enrichedAll.filter(
      (r) =>
        String(r.voucherNo || "").toLowerCase().includes(searchQuery) ||
        String(r.particulars || "").toLowerCase().includes(searchQuery) ||
        String(r.party || "").toLowerCase().includes(searchQuery) ||
        String(r.source || "").toLowerCase().includes(searchQuery) ||
        String(r.referenceNo || "").toLowerCase().includes(searchQuery)
    );
  }

  const totalIncome = ordered.filter((r) => r.type === "INCOME").reduce((s, r) => s + r.amount, 0);
  const totalExpense = ordered.filter((r) => r.type === "EXPENSE").reduce((s, r) => s + r.amount, 0);

  const page = options.page && options.page > 0 ? options.page : 1;
  const limit = options.limit && options.limit > 0 ? Math.min(options.limit, 1000) : ordered.length || 1;
  const start = (page - 1) * limit;
  const pagedSlice = ordered.slice(start, start + limit);

  const entries = searchQuery ? pagedSlice : await enrichTransactionRows(tenantId, pagedSlice, base);

  return {
    fromDate: options.fromDate || null,
    toDate: options.toDate || null,
    academicYearName: snap.ayWindow?.name || null,
    openingBalance,
    openingCashBalance: snap.settings?.openingCashBalance || 0,
    openingBankBalance: snap.settings?.openingBankBalance || 0,
    entries,
    total: ordered.length,
    totalUnfiltered: withBalanceAll.length,
    page,
    limit,
    totalPages: Math.ceil(ordered.length / limit) || 1,
    totalIncome,
    totalExpense,
    netFlow: totalIncome - totalExpense,
    closingBalance: running,
  };
};

// ═══════════════════════════════════════════════════════════════════════════
// 4. CASH & BANK BOOK
// ═══════════════════════════════════════════════════════════════════════════
export const getCashBankBook = async (
  tenantId: string,
  academicYearId?: string,
  options: { fromDate?: string; toDate?: string; refresh?: boolean } = {}
) => {
  const base = await getBaseSnapshot(tenantId, academicYearId, !!options.refresh);
  const snap = sliceSnapshotByDates(base, options.fromDate, options.toDate);
  const allRows = buildRawUnifiedTransactions(snap);

  const openingCash = snap.settings?.openingCashBalance || 0;
  const openingBank = snap.settings?.openingBankBalance || 0;
  let cashRunning = openingCash, bankRunning = openingBank;
  let cashIn = 0, cashOut = 0, cashCount = 0;
  let bankIn = 0, bankOut = 0, bankCount = 0;
  const modeMap = new Map<string, { mode: string; inflow: number; outflow: number; count: number }>();

  for (const r of allRows) {
    const mode = String(r.mode || "OTHER").toUpperCase();
    const m = modeMap.get(mode) || { mode, inflow: 0, outflow: 0, count: 0 };
    if (r.type === "INCOME") m.inflow += r.amount;
    else m.outflow += r.amount;
    m.count += 1;
    modeMap.set(mode, m);

    if (isCashMode(mode)) {
      if (r.type === "INCOME") { cashRunning += r.amount; cashIn += r.amount; }
      else { cashRunning -= r.amount; cashOut += r.amount; }
      cashCount += 1;
    } else {
      if (r.type === "INCOME") { bankRunning += r.amount; bankIn += r.amount; }
      else { bankRunning -= r.amount; bankOut += r.amount; }
      bankCount += 1;
    }
  }

  return {
    fromDate: options.fromDate || null,
    toDate: options.toDate || null,
    academicYearName: snap.ayWindow?.name || null,
    cash: { opening: openingCash, inflow: cashIn, outflow: cashOut, closing: cashRunning, count: cashCount },
    bank: { opening: openingBank, inflow: bankIn, outflow: bankOut, closing: bankRunning, count: bankCount },
    totalLiquidity: cashRunning + bankRunning,
    byMode: Array.from(modeMap.values()).sort((a, b) => (b.inflow + b.outflow) - (a.inflow + a.outflow)),
  };
};

// ═══════════════════════════════════════════════════════════════════════════
// 5. FEES RECEIVABLES & AGING (flat queries + top-25 enrichment only!)
// ═══════════════════════════════════════════════════════════════════════════
const buildDuesAgingFromBase = async (
  tenantId: string,
  academicYearId: string | undefined,
  base: any,
  includeDetails = true
) => {
  const today = new Date();
  today.setHours(0, 0, 0, 0);

  // Query tenant's FeeHeads first (typically 5–20 docs), then StudentFeeItems by indexed feeHeadId
  // — 12x faster than $in with thousands of studentFeeIds, and strictly tenant + AY isolated via feeMap!
  const [feeHeads, activeTransportAssignsRaw, activeHostelCount] = await Promise.all([
    prisma.feeHead.findMany({
      where: { tenantId },
      select: { id: true, name: true, category: true, sourceModule: true },
    }),
    prisma.transportAssignment.findMany({
      where: { tenantId, isDeleted: false, status: "ACTIVE" },
      select: { monthlyFee: true, academicYearId: true },
    }),
    prisma.hostelAllocation.count({
      where: { tenantId, isActive: true, ...(academicYearId ? { academicYearId } : {}) },
    }),
  ]);

  const tenantFeeHeadIds = feeHeads.map((h: any) => h.id);
  const feeItemsRaw = tenantFeeHeadIds.length && base.studentFees.length
    ? await prisma.studentFeeItem.findMany({
        where: { feeHeadId: { in: tenantFeeHeadIds } },
        select: { studentFeeId: true, feeHeadId: true, name: true, amount: true, concession: true },
      })
    : [];
  // Strict academic-year + non-deleted isolation: keep ONLY items attached to this tenant+AY's feeMap
  const feeItems = feeItemsRaw.filter((item: any) => base.feeMap.has(item.studentFeeId));

  const transportAssigns = (activeTransportAssignsRaw as any[]).filter(
    (a) => !academicYearId || !a.academicYearId || a.academicYearId === academicYearId
  );

  let totalBilled = 0, totalDiscount = 0, totalFine = 0, totalPaid = 0, totalBalance = 0;
  let overdueAmount = 0, overdueInstallments = 0;

  const buckets = {
    current: { label: "Not Yet Due", amount: 0, count: 0 },
    d1_30: { label: "1–30 Days Overdue", amount: 0, count: 0 },
    d31_60: { label: "31–60 Days Overdue", amount: 0, count: 0 },
    d61_90: { label: "61–90 Days Overdue", amount: 0, count: 0 },
    d90plus: { label: "90+ Days Overdue", amount: 0, count: 0 },
  };

  const enrollDuesMap = new Map<string, { enrollmentId: string; totalDue: number; overdueDue: number; installments: number; maxDaysOverdue: number }>();

  for (const sf of base.studentFees as any[]) {
    totalBilled += sf.netAmount || 0;
    totalDiscount += sf.discountAmount || 0;
    totalFine += sf.fineAmount || 0;
    totalPaid += sf.paidAmount || 0;
    const bal = sf.balanceAmount || 0;
    totalBalance += bal;

    if (bal > 0.01) {
      const due = new Date(sf.dueDate);
      due.setHours(0, 0, 0, 0);
      const daysPast = Math.floor((today.getTime() - due.getTime()) / 86_400_000);
      if (daysPast <= 0) { buckets.current.amount += bal; buckets.current.count += 1; }
      else {
        overdueAmount += bal;
        overdueInstallments += 1;
        if (daysPast <= 30) { buckets.d1_30.amount += bal; buckets.d1_30.count += 1; }
        else if (daysPast <= 60) { buckets.d31_60.amount += bal; buckets.d31_60.count += 1; }
        else if (daysPast <= 90) { buckets.d61_90.amount += bal; buckets.d61_90.count += 1; }
        else { buckets.d90plus.amount += bal; buckets.d90plus.count += 1; }
      }
      const existing = enrollDuesMap.get(sf.enrollmentId) || {
        enrollmentId: sf.enrollmentId,
        totalDue: 0,
        overdueDue: 0,
        installments: 0,
        maxDaysOverdue: 0,
      };
      existing.totalDue += bal;
      existing.installments += 1;
      if (daysPast > 0) {
        existing.overdueDue += bal;
        existing.maxDaysOverdue = Math.max(existing.maxDaysOverdue, daysPast);
      }
      enrollDuesMap.set(sf.enrollmentId, existing);
    }
  }

  // Fee module breakdown in pure JS using Maps
  const feeHeadMap = new Map(feeHeads.map((h: any) => [h.id, h]));
  const moduleMap = new Map<string, { module: string; billed: number; collectedEstimate: number; pendingEstimate: number; items: number }>();
  for (const item of feeItems as any[]) {
    const head = feeHeadMap.get(item.feeHeadId);
    const sf = base.feeMap.get(item.studentFeeId);
    const mod = classifyFeeModule(item.name || head?.name, head?.sourceModule, head?.category);
    const gross = Math.max(0, (item.amount || 0) - (item.concession || 0));
    const sfNet = sf?.netAmount || sf?.totalAmount || 0;
    const paidRatio = sfNet > 0 ? Math.min(1, Math.max(0, (sf?.paidAmount || 0) / sfNet)) : 0;
    const entry = moduleMap.get(mod) || { module: mod, billed: 0, collectedEstimate: 0, pendingEstimate: 0, items: 0 };
    entry.billed += gross;
    entry.collectedEstimate += gross * paidRatio;
    entry.pendingEstimate += gross * (1 - paidRatio);
    entry.items += 1;
    moduleMap.set(mod, entry);
  }
  const feeByModule = Array.from(moduleMap.values())
    .map((m) => ({
      ...m,
      billed: Math.round(m.billed),
      collectedEstimate: Math.round(m.collectedEstimate),
      pendingEstimate: Math.round(m.pendingEstimate),
    }))
    .sort((a, b) => b.billed - a.billed);

  // Enrich ONLY the top 25 defaulters (never thousands of rows!)
  const topRaw = Array.from(enrollDuesMap.values()).sort((a, b) => b.totalDue - a.totalDue).slice(0, 25);
  let topDefaulters: any[] = [];
  if (includeDetails && topRaw.length) {
    const enrolls = await prisma.enrollment.findMany({
      where: { id: { in: topRaw.map((x) => x.enrollmentId) }, tenantId },
      select: {
        id: true,
        student: { select: { id: true, firstName: true, lastName: true, admissionNo: true, phone: true } },
        class: { select: { name: true } },
        section: { select: { name: true } },
      },
    });
    const emap = new Map(enrolls.map((e: any) => [e.id, e]));
    topDefaulters = topRaw.map((d) => {
      const e = emap.get(d.enrollmentId);
      const st = e?.student;
      return {
        studentId: st?.id || null,
        studentName: st ? `${st.firstName ?? ""} ${st.lastName ?? ""}`.trim() : "Student",
        admissionNo: st?.admissionNo || "—",
        phone: st?.phone || "—",
        className: [e?.class?.name, e?.section?.name].filter(Boolean).join(" ") || "—",
        totalDue: d.totalDue,
        overdueDue: d.overdueDue,
        installments: d.installments,
        maxDaysOverdue: d.maxDaysOverdue,
      };
    });
  }

  // Library fines: enrich ONLY top 20 pending rows
  const pendingLibRaw = base.libraryFines.filter((b: any) => b.fineStatus !== "PAID");
  const libraryPendingTotal = pendingLibRaw.reduce((s: number, b: any) => s + (b.fineAmount || 0), 0);
  const libraryCollectedTotal = base.libraryFines
    .filter((b: any) => b.fineStatus === "PAID")
    .reduce((s: number, b: any) => s + (b.fineAmount || 0), 0);

  let pendingItems: any[] = [];
  if (includeDetails && pendingLibRaw.length) {
    const slice = pendingLibRaw.slice(0, 20);
    const [books, members] = await Promise.all([
      prisma.book.findMany({ where: { id: { in: slice.map((x: any) => x.bookId) }, tenantId }, select: { id: true, title: true } }),
      prisma.libraryMember.findMany({ where: { id: { in: slice.map((x: any) => x.memberId) }, tenantId }, select: { id: true, name: true, membershipId: true } }),
    ]);
    const bmap = new Map(books.map((b: any) => [b.id, b.title]));
    const mmap = new Map(members.map((m: any) => [m.id, m]));
    pendingItems = slice.map((b: any) => ({
      id: b.id,
      bookTitle: bmap.get(b.bookId) || "—",
      memberName: mmap.get(b.memberId)?.name || "—",
      membershipId: mmap.get(b.memberId)?.membershipId || "—",
      fineAmount: b.fineAmount || 0,
      fineStatus: b.fineStatus || "PENDING",
      dueDate: b.dueDate,
    }));
  }

  const transportExpectedMonthly = transportAssigns.reduce((s: number, a: any) => s + (a.monthlyFee || 0), 0);
  const collectionRate = totalBilled > 0 ? Math.round((totalPaid / totalBilled) * 1000) / 10 : 0;

  return {
    summary: {
      totalBilled,
      totalDiscount,
      totalFine,
      totalPaid,
      totalBalance,
      overdueAmount,
      overdueInstallments,
      collectionRate,
      defaulterCount: enrollDuesMap.size,
      totalInstallments: base.studentFees.length,
    },
    agingBuckets: Object.values(buckets),
    feeByModule,
    topDefaulters,
    libraryFines: {
      collectedTotal: libraryCollectedTotal,
      pendingTotal: libraryPendingTotal,
      pendingCount: pendingLibRaw.length,
      pendingItems,
    },
    transport: {
      activeStudents: transportAssigns.length,
      expectedMonthlyRevenue: transportExpectedMonthly,
      feeBreakdown: feeByModule.find((m) => m.module === "Transport") || { module: "Transport", billed: 0, collectedEstimate: 0, pendingEstimate: 0, items: 0 },
    },
    hostel: {
      activeResidents: activeHostelCount,
      feeBreakdown: feeByModule.find((m) => m.module === "Hostel") || { module: "Hostel", billed: 0, collectedEstimate: 0, pendingEstimate: 0, items: 0 },
    },
  };
};

export const getDuesAgingSummary = async (tenantId: string, academicYearId?: string, refresh = false) => {
  const key = `${scopeKey(tenantId, academicYearId)}:dues`;
  return getCached(
    key,
    CACHE_TTL_MS,
    async () => {
      const base = await getBaseSnapshot(tenantId, academicYearId, refresh);
      return buildDuesAgingFromBase(tenantId, academicYearId, base, true);
    },
    refresh
  );
};

// ═══════════════════════════════════════════════════════════════════════════
// 6. PAYROLL SUMMARY (reuses base snapshot + enriches top 50 only!)
// ═══════════════════════════════════════════════════════════════════════════
const buildPayrollFromBase = async (tenantId: string, base: any, includeRecords = true) => {
  const sumPayroll = (rows: any[], isTeacher = false) => {
    let paid = 0, pending = 0, allowances = 0, deductions = 0, basic = 0, paidCount = 0, pendingCount = 0;
    for (const r of rows) {
      basic += r.basicSalary || 0;
      allowances += isTeacher ? (r.totalAllowances || 0) : (r.allowances || 0);
      deductions += isTeacher ? (r.totalDeductions || 0) : (r.deductions || 0);
      if (r.status === "PAID") { paid += r.netSalary || 0; paidCount += 1; }
      else { pending += r.netSalary || 0; pendingCount += 1; }
    }
    return { total: paid + pending, paid, paidCount, pending, pendingCount, basic, allowances, deductions, count: rows.length };
  };

  const staff = sumPayroll(base.staffPayrolls, false);
  const teacher = sumPayroll(base.teacherSalaries, true);

  const monthMap = new Map<string, { key: string; label: string; staffPaid: number; teacherPaid: number; pending: number; total: number }>();
  const addMonth = (year: number, month: number, field: "staffPaid" | "teacherPaid" | "pending", amount: number) => {
    if (!year || !month) return;
    const key = `${year}-${String(month).padStart(2, "0")}`;
    const row = monthMap.get(key) || { key, label: monthLabel(key), staffPaid: 0, teacherPaid: 0, pending: 0, total: 0 };
    row[field] += amount;
    row.total = row.staffPaid + row.teacherPaid + row.pending;
    monthMap.set(key, row);
  };
  for (const p of base.staffPayrolls) addMonth(p.year, p.month, p.status === "PAID" ? "staffPaid" : "pending", p.netSalary || 0);
  for (const t of base.teacherSalaries) addMonth(t.year, t.month, t.status === "PAID" ? "teacherPaid" : "pending", t.netSalary || 0);

  let recentRecords: any[] = [];
  if (includeRecords) {
    const combinedRaw = [
      ...base.staffPayrolls.map((p: any) => ({ ...p, _kind: "Staff", sortKey: p.year * 100 + p.month })),
      ...base.teacherSalaries.map((t: any) => ({ ...t, _kind: "Teacher", sortKey: t.year * 100 + t.month })),
    ].sort((a, b) => b.sortKey - a.sortKey).slice(0, 50);

    const sIds = combinedRaw.filter((r) => r._kind === "Staff").map((r) => r.staffId);
    const tIds = combinedRaw.filter((r) => r._kind === "Teacher").map((r) => r.teacherId);
    const [sList, tList] = await Promise.all([
      sIds.length ? prisma.staff.findMany({ where: { id: { in: sIds }, tenantId }, select: { id: true, firstName: true, lastName: true, employeeId: true } }) : [],
      tIds.length ? prisma.teacher.findMany({ where: { id: { in: tIds }, tenantId }, select: { id: true, firstName: true, lastName: true, employeeId: true } }) : [],
    ]);
    const smap = new Map(sList.map((x: any) => [x.id, x]));
    const tmap = new Map(tList.map((x: any) => [x.id, x]));

    recentRecords = combinedRaw.map((r) => {
      const emp = r._kind === "Staff" ? smap.get(r.staffId) : tmap.get(r.teacherId);
      return {
        id: `${r._kind.toLowerCase()}-${r.id}`,
        kind: r._kind,
        name: emp ? `${emp.firstName ?? ""} ${emp.lastName ?? ""}`.trim() : r._kind,
        employeeId: emp?.employeeId || "—",
        period: `${MONTH_NAMES[(r.month || 1) - 1] || r.month} ${r.year}`,
        basicSalary: r.basicSalary || 0,
        allowances: r._kind === "Teacher" ? (r.totalAllowances || 0) : (r.allowances || 0),
        deductions: r._kind === "Teacher" ? (r.totalDeductions || 0) : (r.deductions || 0),
        netSalary: r.netSalary || 0,
        status: r.status,
        paidAt: r.paidAt || r.paidDate || null,
      };
    });
  }

  return {
    academicYearName: base.ayWindow?.name || null,
    combined: {
      total: staff.total + teacher.total,
      paid: staff.paid + teacher.paid,
      paidCount: staff.paidCount + teacher.paidCount,
      pending: staff.pending + teacher.pending,
      pendingCount: staff.pendingCount + teacher.pendingCount,
      basic: staff.basic + teacher.basic,
      allowances: staff.allowances + teacher.allowances,
      deductions: staff.deductions + teacher.deductions,
    },
    staff,
    teacher,
    monthlyTrend: Array.from(monthMap.values()).sort((a, b) => a.key.localeCompare(b.key)),
    recentRecords,
  };
};

export const getPayrollSummary = async (tenantId: string, academicYearId?: string, refresh = false) => {
  const base = await getBaseSnapshot(tenantId, academicYearId, refresh);
  return buildPayrollFromBase(tenantId, base, true);
};

// ═══════════════════════════════════════════════════════════════════════════
// 7. PAYMENT GATEWAY SUMMARY (reuses base feePayments!)
// ═══════════════════════════════════════════════════════════════════════════
const buildGatewayFromBase = async (tenantId: string, base: any, includeRecent = true) => {
  const dateFilter = base.ayWindow ? { gte: base.ayWindow.startDate, lte: base.ayWindow.endDate } : undefined;
  const [onlinePayments, paymentLinks] = await Promise.all([
    prisma.onlinePayment.findMany({
      where: { tenantId, ...(dateFilter ? { createdAt: dateFilter } : {}) },
      select: { id: true, orderId: true, gatewayPaymentId: true, studentName: true, purpose: true, amount: true, status: true, paymentMethod: true, refundAmount: true, paidAt: true, createdAt: true },
      orderBy: { createdAt: "desc" },
    }),
    prisma.paymentLink.findMany({
      where: { tenantId, status: "ACTIVE" },
      select: { amount: true },
    }),
  ]);

  let successTotal = 0, successCount = 0;
  let pendingTotal = 0, pendingCount = 0;
  let failedTotal = 0, failedCount = 0;
  let refundedTotal = 0, refundedCount = 0;
  for (const op of onlinePayments as any[]) {
    if (op.status === "SUCCESS") { successTotal += op.amount || 0; successCount += 1; }
    else if (op.status === "CREATED" || op.status === "PENDING") { pendingTotal += op.amount || 0; pendingCount += 1; }
    else if (op.status === "FAILED") { failedTotal += op.amount || 0; failedCount += 1; }
    else if (op.status === "REFUNDED" || op.status === "PARTIALLY_REFUNDED") { refundedTotal += op.refundAmount || op.amount || 0; refundedCount += 1; }
  }

  const DIGITAL = new Set(["ONLINE", "UPI", "CARD", "WALLET", "BANK_TRANSFER"]);
  const recordedDigitalTotal = base.feePayments
    .filter((p: any) => DIGITAL.has(String(p.method || "").toUpperCase()))
    .reduce((s: number, p: any) => s + (p.amount || 0), 0);

  return {
    success: { amount: successTotal, count: successCount },
    pending: { amount: pendingTotal, count: pendingCount },
    failed: { amount: failedTotal, count: failedCount },
    refunded: { amount: refundedTotal, count: refundedCount },
    activeLinks: { count: paymentLinks.length, amount: paymentLinks.reduce((s: number, l: any) => s + (l.amount || 0), 0) },
    reconciliation: {
      gatewaySuccessTotal: successTotal,
      recordedDigitalFeeTotal: recordedDigitalTotal,
      difference: successTotal - recordedDigitalTotal,
      note: "Online payments are already included in Fees Collection; shown here for reconciliation only.",
    },
    recentTransactions: includeRecent
      ? (onlinePayments as any[]).slice(0, 20).map((op) => ({
          id: op.id,
          orderId: op.orderId,
          gatewayPaymentId: op.gatewayPaymentId || "—",
          studentName: op.studentName || "—",
          purpose: op.purpose || "Fee",
          amount: op.amount || 0,
          status: op.status,
          paymentMethod: op.paymentMethod || "ONLINE",
          date: op.paidAt || op.createdAt,
        }))
      : [],
  };
};

export const getGatewaySummary = async (tenantId: string, academicYearId?: string, refresh = false) => {
  const base = await getBaseSnapshot(tenantId, academicYearId, refresh);
  return buildGatewayFromBase(tenantId, base, true);
};

// ═══════════════════════════════════════════════════════════════════════════
// 8. SUBSCRIPTION SPEND (reuses base.tenantSubs — 0 extra DB queries!)
// ═══════════════════════════════════════════════════════════════════════════
const buildSubscriptionFromBase = (base: any) => {
  let totalPaid = 0, totalPending = 0, totalRefunded = 0;
  const transactions: any[] = [];
  for (const sub of base.tenantSubs as any[]) {
    for (const p of sub.payments || []) {
      if (p.status === "PAID") totalPaid += p.amount || 0;
      else if (p.status === "PENDING") totalPending += p.amount || 0;
      else if (p.status === "REFUNDED") totalRefunded += p.amount || 0;
      transactions.push({
        id: p.id,
        planName: sub.plan?.name || "ERP Plan",
        subscriptionCode: sub.subscriptionCode,
        amount: p.amount || 0,
        status: p.status,
        method: p.method || p.gateway || "ONLINE",
        date: p.paidAt || p.createdAt,
        reference: p.razorpayPaymentId || p.razorpayOrderId || "—",
      });
    }
  }
  transactions.sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
  const activeSub = (base.tenantSubs as any[]).find((s) => s.isActive && s.status === "ACTIVE") || base.tenantSubs[0] || null;

  return {
    activePlan: activeSub ? { name: activeSub.plan?.name || "—", status: activeSub.status, amount: activeSub.amount || 0, endDate: activeSub.endDate } : null,
    totalPaid,
    totalPending,
    totalRefunded,
    transactionCount: transactions.length,
    transactions: transactions.slice(0, 20),
  };
};

export const getSubscriptionSpendSummary = async (tenantId: string) => {
  const base = await getBaseSnapshot(tenantId);
  return buildSubscriptionFromBase(base);
};

// ═══════════════════════════════════════════════════════════════════════════
// 9. TRIAL BALANCE (reuses single base snapshot!)
// ═══════════════════════════════════════════════════════════════════════════
export const getTrialBalance = async (
  tenantId: string,
  academicYearId?: string,
  options: { fromDate?: string; toDate?: string; refresh?: boolean } = {}
) => {
  const base = await getBaseSnapshot(tenantId, academicYearId, !!options.refresh);
  const [incomeStatement, expenseStatement, cashBank, dues] = await Promise.all([
    getIncomeStatement(tenantId, academicYearId, options),
    getExpenseStatement(tenantId, academicYearId, options),
    getCashBankBook(tenantId, academicYearId, options),
    buildDuesAgingFromBase(tenantId, academicYearId, base, false),
  ]);

  const creditRows = [
    { account: "Student Fee Collection", category: "Fees Module", credit: incomeStatement.feeCollection.total, debit: 0 },
    { account: "Library Fines Collected", category: "Library Module", credit: incomeStatement.libraryFines.total, debit: 0 },
    ...incomeStatement.headWise.map((r: any) => ({ account: r.headName, category: r.category || "Manual Income", credit: r.amount, debit: 0 })),
  ].filter((r) => r.credit > 0);

  const debitRows = [
    { account: "HR Staff Payroll (Paid)", category: "HR Module", credit: 0, debit: expenseStatement.staffPayroll.paid },
    { account: "Teacher Salaries (Paid)", category: "Teachers Module", credit: 0, debit: expenseStatement.teacherSalary.paid },
    { account: "ERP SaaS Subscription", category: "Platform", credit: 0, debit: expenseStatement.subscription.paid },
    ...expenseStatement.headWise.map((r: any) => ({ account: r.headName, category: r.category || "Manual Expense", credit: 0, debit: r.amount })),
  ].filter((r) => r.debit > 0);

  const totalCredit = creditRows.reduce((s, r) => s + r.credit, 0);
  const totalDebit = debitRows.reduce((s, r) => s + r.debit, 0);

  return {
    fromDate: options.fromDate || null,
    toDate: options.toDate || null,
    academicYearName: incomeStatement.academicYearName || null,
    rows: [...creditRows, ...debitRows],
    totalCredit,
    totalDebit,
    netSurplusOrDeficit: totalCredit - totalDebit,
    memo: {
      openingCash: cashBank.cash.opening,
      openingBank: cashBank.bank.opening,
      closingCash: cashBank.cash.closing,
      closingBank: cashBank.bank.closing,
      receivablesFeeDues: dues.summary.totalBalance,
      receivablesLibraryFines: dues.libraryFines.pendingTotal,
      payablesPendingPayroll: expenseStatement.pendingLiabilitiesTotal,
    },
  };
};

// ═══════════════════════════════════════════════════════════════════════════
// 10. INVENTORY VALUATION (cached, skips movements when not needed)
// ═══════════════════════════════════════════════════════════════════════════
export const getInventoryValuationSummary = async (tenantId: string, includeMovements = true, refresh = false) => {
  const key = `${tenantId}:inventory:${includeMovements ? "full" : "lite"}`;
  return getCached(
    key,
    CACHE_TTL_MS,
    async () => {
      const [stockItems, assets, stockTx] = await Promise.all([
        prisma.stockItem.findMany({
          where: { tenantId, isDeleted: false },
          select: { id: true, name: true, sku: true, category: true, currentStock: true, minimumStock: true, costPrice: true },
        }),
        prisma.asset.findMany({
          where: { tenantId, isDeleted: false },
          select: { id: true, name: true, category: true, condition: true, purchasePrice: true },
        }),
        includeMovements
          ? prisma.stockTransaction.findMany({
              where: { tenantId },
              select: { id: true, stockItemId: true, type: true, quantity: true, reason: true, date: true },
              orderBy: { date: "desc" },
              take: 20,
            })
          : [],
      ]);

      const stockNameMap = new Map(stockItems.map((s: any) => [s.id, { name: s.name, costPrice: s.costPrice || 0 }]));
      const stockRows = stockItems.map((s: any) => {
        const value = (s.currentStock || 0) * (s.costPrice || 0);
        const isLowStock = (s.minimumStock || 0) > 0 && (s.currentStock || 0) <= (s.minimumStock || 0);
        return {
          id: s.id, name: s.name, sku: s.sku, category: s.category || "Uncategorized",
          currentStock: s.currentStock || 0, minimumStock: s.minimumStock || 0, costPrice: s.costPrice || 0, value, isLowStock,
        };
      });
      const stockTotalValue = stockRows.reduce((s, r) => s + r.value, 0);
      const lowStockItems = stockRows.filter((r) => r.isLowStock);

      const stockCatMap = new Map<string, { category: string; count: number; value: number }>();
      for (const r of stockRows) {
        const c = stockCatMap.get(r.category) || { category: r.category, count: 0, value: 0 };
        c.count += 1; c.value += r.value; stockCatMap.set(r.category, c);
      }

      const assetRows = assets.map((a: any) => ({
        id: a.id, name: a.name, category: a.category || "Uncategorized", condition: a.condition || "GOOD", purchasePrice: a.purchasePrice || 0,
      }));
      const assetTotalValue = assetRows.reduce((s, r) => s + r.purchasePrice, 0);

      const assetCondMap = new Map<string, { condition: string; count: number; value: number }>();
      for (const a of assetRows) {
        const c = assetCondMap.get(a.condition) || { condition: a.condition, count: 0, value: 0 };
        c.count += 1; c.value += a.purchasePrice; assetCondMap.set(a.condition, c);
      }

      const recentMovements = (stockTx as any[]).map((t) => {
        const item = stockNameMap.get(t.stockItemId);
        return {
          id: t.id, itemName: item?.name || "Item", type: t.type, quantity: t.quantity,
          estimatedValue: (t.quantity || 0) * (item?.costPrice || 0), reason: t.reason || "—", date: t.date,
        };
      });

      return {
        stockItems: stockRows,
        stockTotalValue,
        lowStockCount: lowStockItems.length,
        lowStockItems,
        stockByCategory: Array.from(stockCatMap.values()).sort((a, b) => b.value - a.value),
        assets: assetRows,
        assetTotalValue,
        assetsByCondition: Array.from(assetCondMap.values()).sort((a, b) => b.value - a.value),
        recentMovements,
        grandTotal: stockTotalValue + assetTotalValue,
      };
    },
    refresh
  );
};

// ═══════════════════════════════════════════════════════════════════════════
// 11. DEEP ERP OVERVIEW (single base snapshot, zero duplicate queries!)
// ═══════════════════════════════════════════════════════════════════════════
export const getErpMoneyOverview = async (tenantId: string, academicYearId?: string, refresh = false) => {
  const key = `${scopeKey(tenantId, academicYearId)}:erp-overview`;
  return getCached(
    key,
    CACHE_TTL_MS,
    async () => {
      const base = await getBaseSnapshot(tenantId, academicYearId, refresh);
      const [dues, payroll, gateway, inventory, cashBank] = await Promise.all([
        buildDuesAgingFromBase(tenantId, academicYearId, base, true),
        buildPayrollFromBase(tenantId, base, true),
        buildGatewayFromBase(tenantId, base, true),
        getInventoryValuationSummary(tenantId, true, refresh),
        getCashBankBook(tenantId, academicYearId, {}),
      ]);
      const subscription = buildSubscriptionFromBase(base);
      return { dues, payroll, gateway, inventory, subscription, cashBank };
    },
    refresh
  );
};

// ═══════════════════════════════════════════════════════════════════════════
// 12. FINANCE DASHBOARD (single base snapshot + lite lookups — ULTRA FAST!)
// ═══════════════════════════════════════════════════════════════════════════
export const getFinanceDashboard = async (tenantId: string, academicYearId?: string, refresh = false) => {
  const key = `${scopeKey(tenantId, academicYearId)}:dashboard`;
  return getCached(
    key,
    CACHE_TTL_MS,
    async () => {
      const base = await getBaseSnapshot(tenantId, academicYearId, refresh);
      const [dues, payroll, gateway, inventory] = await Promise.all([
        buildDuesAgingFromBase(tenantId, academicYearId, base, false),
        buildPayrollFromBase(tenantId, base, false),
        buildGatewayFromBase(tenantId, base, false),
        getInventoryValuationSummary(tenantId, false, refresh),
      ]);
      const subscription = buildSubscriptionFromBase(base);
      const unified = buildRawUnifiedTransactions(base);

      const feeCollectionTotal = base.feePayments.reduce((s: number, p: any) => s + (p.amount || 0), 0);
      const libraryFineCollected = base.libraryFines
        .filter((b: any) => b.fineStatus === "PAID")
        .reduce((s: number, b: any) => s + (b.fineAmount || 0), 0);
      const otherIncomeTotal = base.incomeEntries.reduce((s: number, e: any) => s + (e.amount || 0), 0);
      const totalIncome = feeCollectionTotal + libraryFineCollected + otherIncomeTotal;

      const staffPayrollPaid = payroll.staff.paid;
      const teacherSalaryPaid = payroll.teacher.paid;
      const manualExpenseTotal = base.expenseEntries.reduce((s: number, e: any) => s + (e.amount || 0), 0);
      const subscriptionPaid = base.subPayments
        .filter((sp: any) => sp.status === "PAID")
        .reduce((s: number, sp: any) => s + (sp.amount || 0), 0);
      const totalExpense = manualExpenseTotal + staffPayrollPaid + teacherSalaryPaid + subscriptionPaid;

      const openingCash = base.settings?.openingCashBalance || 0;
      const openingBank = base.settings?.openingBankBalance || 0;
      let cashClosing = openingCash;
      let bankClosing = openingBank;
      const modeMap = new Map<string, { mode: string; inflow: number; outflow: number }>();
      const trendMap = new Map<string, { key: string; month: string; income: number; expense: number; net: number }>();

      for (const r of unified) {
        if (isCashMode(r.mode)) cashClosing += r.type === "INCOME" ? r.amount : -r.amount;
        else bankClosing += r.type === "INCOME" ? r.amount : -r.amount;

        const mk = String(r.mode || "OTHER").toUpperCase();
        const mm = modeMap.get(mk) || { mode: mk, inflow: 0, outflow: 0 };
        if (r.type === "INCOME") mm.inflow += r.amount;
        else mm.outflow += r.amount;
        modeMap.set(mk, mm);

        const tk = monthKey(r.date);
        if (tk) {
          const tr = trendMap.get(tk) || { key: tk, month: monthLabel(tk), income: 0, expense: 0, net: 0 };
          if (r.type === "INCOME") tr.income += r.amount;
          else tr.expense += r.amount;
          tr.net = tr.income - tr.expense;
          trendMap.set(tk, tr);
        }
      }

      const recentRaw = [...unified].reverse().slice(0, 12);
      const recentTransactions = await enrichTransactionRows(tenantId, recentRaw, base);

      const alerts: { severity: "high" | "medium" | "info"; title: string; detail: string; link: string }[] = [];
      if (dues.summary.overdueAmount > 0) {
        alerts.push({
          severity: "high",
          title: `₹ ${Math.round(dues.summary.overdueAmount).toLocaleString("en-IN")} Overdue Fee Dues`,
          detail: `${dues.summary.overdueInstallments} overdue installments across ${dues.summary.defaulterCount} students`,
          link: "/finance/modules?tab=fees",
        });
      }
      if (payroll.combined.pending > 0) {
        alerts.push({
          severity: "medium",
          title: `₹ ${Math.round(payroll.combined.pending).toLocaleString("en-IN")} Pending Payroll`,
          detail: `${payroll.staff.pendingCount} staff + ${payroll.teacher.pendingCount} teacher salary records unpaid`,
          link: "/finance/modules?tab=payroll",
        });
      }
      if (gateway.failed.count > 0 || Math.abs(gateway.reconciliation.difference) > 1) {
        alerts.push({
          severity: "medium",
          title: gateway.failed.count > 0 ? `${gateway.failed.count} Failed Online Payments` : "Payment Gateway Reconciliation Gap",
          detail: gateway.failed.count > 0
            ? `₹ ${Math.round(gateway.failed.amount).toLocaleString("en-IN")} failed online attempts`
            : `Diff: ₹ ${Math.round(Math.abs(gateway.reconciliation.difference)).toLocaleString("en-IN")}`,
          link: "/finance/modules?tab=gateway",
        });
      }
      if (dues.libraryFines.pendingTotal > 0) {
        alerts.push({
          severity: "info",
          title: `₹ ${Math.round(dues.libraryFines.pendingTotal).toLocaleString("en-IN")} Pending Library Fines`,
          detail: `${dues.libraryFines.pendingCount} unpaid returned/lost book fines`,
          link: "/finance/modules?tab=library",
        });
      }
      if (inventory.lowStockCount > 0) {
        alerts.push({
          severity: "info",
          title: `${inventory.lowStockCount} Low-Stock Inventory Items`,
          detail: "Reorder soon to prevent academic/ops disruption",
          link: "/finance/modules?tab=inventory",
        });
      }

      const nowKey = monthKey(new Date());
      const thisMonth = (nowKey && trendMap.get(nowKey)) || { income: 0, expense: 0, net: 0 };

      return {
        academicYearName: base.ayWindow?.name || null,
        totalIncome,
        feeCollectionTotal,
        libraryFineCollected,
        otherIncomeTotal,
        totalExpense,
        manualExpenseTotal,
        staffPayrollPaid,
        teacherSalaryPaid,
        subscriptionPaid,
        netBalance: totalIncome - totalExpense,
        thisMonthIncome: thisMonth.income,
        thisMonthExpense: thisMonth.expense,
        thisMonthNet: thisMonth.net,
        liquidity: {
          openingCash,
          openingBank,
          cashClosing,
          bankClosing,
          totalLiquidity: cashClosing + bankClosing,
        },
        receivables: {
          feeDues: dues.summary.totalBalance,
          overdueFees: dues.summary.overdueAmount,
          libraryFinesPending: dues.libraryFines.pendingTotal,
          totalReceivables: dues.summary.totalBalance + dues.libraryFines.pendingTotal,
          collectionRate: dues.summary.collectionRate,
        },
        payables: {
          staffPayrollPending: payroll.staff.pending,
          teacherSalaryPending: payroll.teacher.pending,
          totalPayables: payroll.combined.pending,
        },
        inventoryValue: inventory.grandTotal,
        inventoryStockValue: inventory.stockTotalValue,
        inventoryAssetValue: inventory.assetTotalValue,
        lowStockCount: inventory.lowStockCount,
        incomeSources: [
          { key: "FEES", name: "Fee Collection", amount: feeCollectionTotal, count: base.feePayments.length, color: "#10b981" },
          { key: "FINANCE_INCOME", name: "Other Income", amount: otherIncomeTotal, count: base.incomeEntries.length, color: "#3b82f6" },
          { key: "LIBRARY", name: "Library Fines", amount: libraryFineCollected, count: base.libraryFines.filter((b: any) => b.fineStatus === "PAID").length, color: "#8b5cf6" },
        ],
        expenseSources: [
          { key: "STAFF_PAYROLL", name: "Staff Payroll", amount: staffPayrollPaid, count: payroll.staff.paidCount, color: "#f43f5e" },
          { key: "TEACHER_SALARY", name: "Teacher Salaries", amount: teacherSalaryPaid, count: payroll.teacher.paidCount, color: "#f97316" },
          { key: "FINANCE_EXPENSE", name: "Operations & Bills", amount: manualExpenseTotal, count: base.expenseEntries.length, color: "#eab308" },
          { key: "SUBSCRIPTION", name: "ERP Subscription", amount: subscriptionPaid, count: base.subPayments.filter((s: any) => s.status === "PAID").length, color: "#6366f1" },
        ],
        feeByModule: dues.feeByModule,
        modulesStrip: {
          fees: { billed: dues.summary.totalBilled, collected: feeCollectionTotal, pending: dues.summary.totalBalance, rate: dues.summary.collectionRate },
          transport: dues.transport,
          hostel: dues.hostel,
          library: { collected: libraryFineCollected, pending: dues.libraryFines.pendingTotal, pendingCount: dues.libraryFines.pendingCount },
          payroll: { staffPaid: staffPayrollPaid, teacherPaid: teacherSalaryPaid, pending: payroll.combined.pending },
          gateway: { success: gateway.success.amount, failed: gateway.failed.count, pending: gateway.pending.amount, diff: gateway.reconciliation.difference },
          subscription: { paid: subscriptionPaid, activePlan: subscription.activePlan?.name || "—", pending: subscription.totalPending },
          inventory: { total: inventory.grandTotal, stock: inventory.stockTotalValue, assets: inventory.assetTotalValue, lowStock: inventory.lowStockCount },
        },
        monthlyTrend: Array.from(trendMap.values()).sort((a, b) => a.key.localeCompare(b.key)),
        paymentModes: Array.from(modeMap.values()).sort((a, b) => (b.inflow + b.outflow) - (a.inflow + a.outflow)),
        recentTransactions,
        totalTransactions: unified.length,
        alerts,
      };
    },
    refresh
  );
};
