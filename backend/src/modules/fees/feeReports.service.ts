
/**
 * ═══════════════════════════════════════════════════════════════════════════
 * FEE REPORTS SERVICE — Complete 21 Reports Professional Module
 * ═══════════════════════════════════════════════════════════════════════════
 *
 * Reports:
 * 1.  Daily Collection
 * 2.  Monthly Collection
 * 3.  Head-wise Collection
 * 4.  Category-wise Collection
 * 5.  Pending Fee (Outstanding)
 * 6.  Defaulter Report
 * 7.  Fine Report
 * 8.  Concession/Discount Report
 * 9.  Scholarship Report
 * 10. Transport Fee Report
 * 11. Hostel Fee Report
 * 12. Exam Fee Report
 * 13. Collection Register
 * 14. Receipt Register
 * 15. Student Ledger
 * 16. Class Ledger
 * 17. Cash Book
 * 18. Bank Book
 * 19. Advance Balance Report
 * 20. Refund Report (placeholder)
 * 21. Adjustment Report (placeholder)
 */

import prisma from "../../utils/prisma";

// ═══════════════════════════════════════════════════════════════════════════
// HELPER: Date filters
// ═══════════════════════════════════════════════════════════════════════════

const buildDateFilter = (fromDate?: string, toDate?: string) => {
  const filter: any = {};
  if (fromDate) filter.gte = new Date(fromDate);
  if (toDate) filter.lte = new Date(toDate + "T23:59:59.999Z");
  return Object.keys(filter).length > 0 ? filter : undefined;
};

const paymentAcademicYearScope = (tenantId: string, academicYearId?: string) => {
  if (!academicYearId) throw new Error("Validated academic year is required for fee collection reports");
  return {
    studentFee: {
      tenantId,
      isDeleted: false,
      enrollment: { tenantId, academicYearId, isDeleted: false },
    },
  };
};

// ═══════════════════════════════════════════════════════════════════════════
// 1. DAILY COLLECTION REPORT
// ═══════════════════════════════════════════════════════════════════════════

export const getDailyCollection = async (
  tenantId: string,
  options: { date?: string; fromDate?: string; toDate?: string; academicYearId?: string }
) => {
  // IST day (midnight to midnight), same as the Today Dashboard / receipts page
  const IST_MS = 5.5 * 3600000;
  const targetDate = options.date || new Date(Date.now() + IST_MS).toISOString().split("T")[0];
  const [yy, mm, dd] = targetDate.split("-").map(Number);
  const startOfDay = new Date(Date.UTC(yy, mm - 1, dd) - IST_MS);
  const endOfDay = new Date(startOfDay.getTime() + 86400000 - 1);

  if (!tenantId || !options.academicYearId) throw new Error("Tenant and validated academic year are required");
  const [payments, refunds] = await Promise.all([
    prisma.payment.findMany({
      where: {
        tenantId,
        isDeleted: false,
        paymentDate: { gte: startOfDay, lte: endOfDay },
        ...paymentAcademicYearScope(tenantId, options.academicYearId),
      },
      include: {
        studentFee: { include: { enrollment: { include: {
          student: { select: { firstName: true, lastName: true, admissionNo: true } },
          class: { select: { name: true } },
          section: { select: { name: true } },
        } } } },
      },
      orderBy: { createdAt: "asc" },
    }),
    prisma.feeRefund.findMany({
      where: { tenantId, academicYearId: options.academicYearId, refundDate: { gte: startOfDay, lte: endOfDay } },
      include: {
        studentFee: { include: { enrollment: { include: {
          student: { select: { firstName: true, lastName: true, admissionNo: true } },
          class: { select: { name: true } },
          section: { select: { name: true } },
        } } } },
      },
      orderBy: { refundDate: "asc" },
    }),
  ]);

  const studentName = (student: any) => {
    const first = student?.firstName ?? "";
    const last = student?.lastName ?? "";
    return first.toLowerCase() === last.toLowerCase() ? first : `${first} ${last}`.trim();
  };
  const inflows = payments.map((payment: any) => ({
    date: payment.paymentDate,
    time: payment.createdAt,
    receiptNo: payment.receiptNo,
    studentName: studentName(payment.studentFee.enrollment.student),
    admissionNo: payment.studentFee.enrollment.student.admissionNo,
    class: `${payment.studentFee.enrollment.class.name} ${payment.studentFee.enrollment.section?.name || ""}`.trim(),
    amount: Number(payment.amount),
    method: payment.method,
    reference: payment.reference || "",
    transactionType: "INFLOW",
    debit: 0,
    credit: Number(payment.amount),
  }));
  const outflows = refunds.map((refund: any) => ({
    date: refund.refundDate,
    time: refund.refundDate,
    receiptNo: `REFUND-${refund.id}`,
    studentName: studentName(refund.studentFee.enrollment.student),
    admissionNo: refund.studentFee.enrollment.student.admissionNo,
    class: `${refund.studentFee.enrollment.class.name} ${refund.studentFee.enrollment.section?.name || ""}`.trim(),
    amount: Number(refund.amount),
    method: refund.method,
    reference: refund.reference || refund.reason || "",
    transactionType: "OUTFLOW",
    debit: Number(refund.amount),
    credit: 0,
  }));
  const records = [...inflows, ...outflows]
    .sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime())
    .map((record, index) => ({ sNo: index + 1, ...record }));

  const totalCash = payments.filter((p: any) => p.method === "CASH").reduce((sum: number, p: any) => sum + Number(p.amount), 0);
  const totalOnline = payments.filter((p: any) => p.method !== "CASH").reduce((sum: number, p: any) => sum + Number(p.amount), 0);
  const totalAmount = payments.reduce((sum: number, p: any) => sum + Number(p.amount), 0);
  const totalRefunds = refunds.reduce((sum: number, refund: any) => sum + Number(refund.amount), 0);

  return {
    date: targetDate,
    records,
    summary: {
      totalReceipts: payments.length,
      totalRefunds: refunds.length,
      totalAmount: Math.round(totalAmount * 100) / 100,
      totalRefundAmount: Math.round(totalRefunds * 100) / 100,
      netCollection: Math.round((totalAmount - totalRefunds) * 100) / 100,
      totalCash: Math.round(totalCash * 100) / 100,
      totalOnline: Math.round(totalOnline * 100) / 100,
    },
  };
};

// ═══════════════════════════════════════════════════════════════════════════
// 2. MONTHLY COLLECTION REPORT
// ═══════════════════════════════════════════════════════════════════════════

export const getMonthlyCollection = async (
  tenantId: string,
  options: { year?: number; month?: number; academicYearId?: string }
) => {
  if (!options.academicYearId) throw new Error("Validated academic year is required for monthly collection report");
  const academicYear = await prisma.academicYear.findFirst({
    where: { id: options.academicYearId, tenantId, isDeleted: false },
    select: { startDate: true, endDate: true },
  });
  if (!academicYear) throw new Error("Selected academic year does not belong to this institution");

  const month = options.month; // 1-12, if undefined = complete selected academic year
  const startYear = new Date(academicYear.startDate).getFullYear();
  const endYear = new Date(academicYear.endDate).getFullYear();
  const year = options.year || startYear;

  let dateFilter: any = {};
  if (month) {
    const monthYear = options.year || (
      month - 1 >= new Date(academicYear.startDate).getMonth() ? startYear : endYear
    );
    const startOfMonth = new Date(monthYear, month - 1, 1);
    const endOfMonth = new Date(monthYear, month, 0, 23, 59, 59, 999);
    dateFilter = { gte: startOfMonth, lte: endOfMonth };
  } else if (options.year) {
    dateFilter = { gte: new Date(year, 0, 1), lte: new Date(year, 11, 31, 23, 59, 59, 999) };
  } else {
    dateFilter = {
      gte: new Date(academicYear.startDate),
      lte: new Date(academicYear.endDate),
    };
  }

  // Keep report dates inside the selected academic year even when a calendar
  // year/month is explicitly requested.
  const academicStart = new Date(academicYear.startDate);
  const academicEnd = new Date(academicYear.endDate);
  const requestedStart = new Date(dateFilter.gte);
  const requestedEnd = new Date(dateFilter.lte);
  const boundedDateFilter = {
    gte: requestedStart > academicStart ? requestedStart : academicStart,
    lte: requestedEnd < academicEnd ? requestedEnd : academicEnd,
  };

  const [payments, refunds] = await Promise.all([
    prisma.payment.findMany({
      where: {
        tenantId,
        isDeleted: false,
        paymentDate: boundedDateFilter,
        ...paymentAcademicYearScope(tenantId, options.academicYearId),
      },
      select: { amount: true, method: true, paymentDate: true },
    }),
    prisma.feeRefund.findMany({
      where: { tenantId, academicYearId: options.academicYearId, refundDate: boundedDateFilter },
      select: { amount: true, method: true, refundDate: true },
    }),
  ]);

  // Group cash inflows and refund outflows independently; adjustments are
  // non-cash ledger changes and intentionally do not affect collection totals.
  const monthlyData: Record<string, { cash: number; online: number; total: number; count: number; refunds: number; refundCount: number }> = {};
  const monthNames = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  const getMonthBucket = (date: Date) => {
    const key = `${monthNames[date.getMonth()]} ${date.getFullYear()}`;
    if (!monthlyData[key]) monthlyData[key] = { cash: 0, online: 0, total: 0, count: 0, refunds: 0, refundCount: 0 };
    return monthlyData[key];
  };

  for (const payment of payments) {
    const bucket = getMonthBucket(new Date(payment.paymentDate));
    bucket.total += Number(payment.amount);
    bucket.count += 1;
    if (payment.method === "CASH") bucket.cash += Number(payment.amount);
    else bucket.online += Number(payment.amount);
  }
  for (const refund of refunds) {
    const bucket = getMonthBucket(new Date(refund.refundDate));
    bucket.refunds += Number(refund.amount);
    bucket.refundCount += 1;
  }

  const records = Object.entries(monthlyData).map(([month, data], idx) => ({
    sNo: idx + 1,
    month,
    receipts: data.count,
    refunds: data.refundCount,
    cash: Math.round(data.cash * 100) / 100,
    online: Math.round(data.online * 100) / 100,
    total: Math.round(data.total * 100) / 100,
    refundAmount: Math.round(data.refunds * 100) / 100,
    netCollection: Math.round((data.total - data.refunds) * 100) / 100,
  }));

  const grandTotal = payments.reduce((sum: number, payment: any) => sum + Number(payment.amount), 0);
  const totalRefunds = refunds.reduce((sum: number, refund: any) => sum + Number(refund.amount), 0);

  return {
    year,
    records,
    summary: {
      totalReceipts: payments.length,
      totalRefunds: refunds.length,
      totalAmount: Math.round(grandTotal * 100) / 100,
      totalRefundAmount: Math.round(totalRefunds * 100) / 100,
      netCollection: Math.round((grandTotal - totalRefunds) * 100) / 100,
    },
  };
};

// ═══════════════════════════════════════════════════════════════════════════
// 3. HEAD-WISE COLLECTION REPORT
// ═══════════════════════════════════════════════════════════════════════════

export const getHeadWiseCollection = async (
  tenantId: string,
  options: { fromDate?: string; toDate?: string; academicYearId?: string }
) => {
  const dateFilter = buildDateFilter(options.fromDate, options.toDate);

  // Get all payments with their student fee items
  const payments = await prisma.payment.findMany({
    where: {
      tenantId,
      isDeleted: false,
      ...(dateFilter ? { paymentDate: dateFilter } : {}),
      ...paymentAcademicYearScope(tenantId, options.academicYearId),
    },
    include: {
      studentFee: {
        include: {
          items: { include: { feeHead: true } },
          feeStructure: { include: { items: { include: { feeHead: true } } } },
        },
      },
    },
  });

  // Aggregate by fee head
  const headMap: Record<string, { name: string; code: string; category: string; collected: number; count: number }> = {};

  for (const payment of payments) {
    const items = payment.studentFee.items.length > 0
      ? payment.studentFee.items
      : payment.studentFee.feeStructure.items;

    // Proportionally distribute payment amount across fee heads
    const totalItemAmount = items.reduce((s: number, i: any) => s + (i.amount || 0), 0);
    if (totalItemAmount === 0) continue;

    for (const item of items) {
      const proportion = (item.amount || 0) / totalItemAmount;
      const headAmount = payment.amount * proportion;
      const headId = item.feeHeadId || (item as any).feeHead?.id;
      const headName = (item as any).name || (item as any).feeHead?.name || "Unknown";
      const headCode = (item as any).feeHead?.code || "";
      const headCategory = (item as any).feeHead?.category || "Uncategorized";

      if (!headMap[headId]) {
        headMap[headId] = { name: headName, code: headCode, category: headCategory, collected: 0, count: 0 };
      }
      headMap[headId].collected += headAmount;
      headMap[headId].count += 1;
    }
  }

  const records = Object.values(headMap)
    .sort((a, b) => b.collected - a.collected)
    .map((h, idx) => ({
      sNo: idx + 1,
      headName: h.name,
      code: h.code,
      category: h.category,
      collected: Math.round(h.collected),
      receipts: h.count,
    }));

  return {
    records,
    summary: {
      totalHeads: records.length,
      totalCollected: records.reduce((s, r) => s + r.collected, 0),
    },
  };
};

// ═══════════════════════════════════════════════════════════════════════════
// 4. CATEGORY-WISE COLLECTION REPORT
// ═══════════════════════════════════════════════════════════════════════════

export const getCategoryWiseCollection = async (
  tenantId: string,
  options: { fromDate?: string; toDate?: string; academicYearId?: string }
) => {
  const headWise = await getHeadWiseCollection(tenantId, options);

  // Group by category
  const catMap: Record<string, { collected: number; heads: number }> = {};
  for (const r of headWise.records) {
    const cat = r.category || "Uncategorized";
    if (!catMap[cat]) catMap[cat] = { collected: 0, heads: 0 };
    catMap[cat].collected += r.collected;
    catMap[cat].heads += 1;
  }

  const records = Object.entries(catMap)
    .sort((a, b) => b[1].collected - a[1].collected)
    .map(([category, data], idx) => ({
      sNo: idx + 1,
      category,
      heads: data.heads,
      collected: Math.round(data.collected),
    }));

  return {
    records,
    summary: { totalCategories: records.length, totalCollected: records.reduce((s, r) => s + r.collected, 0) },
  };
};

// ═══════════════════════════════════════════════════════════════════════════
// 5. PENDING FEE REPORT (Outstanding)
// ═══════════════════════════════════════════════════════════════════════════

export const getPendingFeeReport = async (
  tenantId: string,
  options: { classId?: string; sectionId?: string; academicYearId?: string }
) => {
  const where: any = {
    tenantId,
    isDeleted: false,
    balanceAmount: { gt: 0 },
    enrollment: {
      tenantId,
      isDeleted: false,
      status: "active",
      ...(options.classId ? { classId: options.classId } : {}),
      ...(options.sectionId ? { sectionId: options.sectionId } : {}),
      academicYearId: options.academicYearId,
    },
  };

  const fees = await prisma.studentFee.findMany({
    where,
    include: {
      enrollment: {
        include: {
          student: { select: { firstName: true, lastName: true, admissionNo: true, fatherName: true, phone: true } },
          class: { select: { name: true } },
          section: { select: { name: true } },
        },
      },
    },
    orderBy: { balanceAmount: "desc" },
  });

  // Group by student
  const studentMap: Record<string, any> = {};
  for (const fee of fees) {
    const studentId = fee.enrollment.studentId || fee.enrollmentId;
    if (!studentMap[studentId]) {
      studentMap[studentId] = {
        studentName: (() => { const fn = fee.enrollment.student.firstName ?? ""; const ln = fee.enrollment.student.lastName ?? ""; return fn.toLowerCase() === ln.toLowerCase() ? fn : `${fn} ${ln}`.trim(); })(),
        admissionNo: fee.enrollment.student.admissionNo,
        fatherName: fee.enrollment.student.fatherName || "",
        phone: fee.enrollment.student.phone || "",
        class: `${fee.enrollment.class.name} ${fee.enrollment.section?.name || ""}`.trim(),
        totalDue: 0,
        totalPaid: 0,
        totalBalance: 0,
        pendingInstallments: 0,
      };
    }
    studentMap[studentId].totalDue += fee.netAmount;
    studentMap[studentId].totalPaid += fee.paidAmount;
    studentMap[studentId].totalBalance += fee.balanceAmount;
    studentMap[studentId].pendingInstallments += 1;
  }

  const records = Object.values(studentMap)
    .sort((a: any, b: any) => b.totalBalance - a.totalBalance)
    .map((s: any, idx: number) => ({ sNo: idx + 1, ...s, totalDue: Math.round(s.totalDue), totalPaid: Math.round(s.totalPaid), totalBalance: Math.round(s.totalBalance) }));

  return {
    records,
    summary: {
      totalStudents: records.length,
      totalPending: records.reduce((s, r) => s + r.totalBalance, 0),
    },
  };
};

// ═══════════════════════════════════════════════════════════════════════════
// 6. DEFAULTER REPORT (with filters: class/section/month/transport/hostel/exam)
// ═══════════════════════════════════════════════════════════════════════════

export const getDefaulterReport = async (
  tenantId: string,
  options: {
    classId?: string;
    sectionId?: string;
    academicYearId?: string;
    month?: number;
    year?: number;
    feeCategory?: string; // Transport, Hostel, Examination
  }
) => {
  const where: any = {
    tenantId,
    isDeleted: false,
    status: { in: ["PENDING", "OVERDUE", "PARTIAL"] },
    enrollment: {
      tenantId,
      isDeleted: false,
      status: "active",
      ...(options.classId ? { classId: options.classId } : {}),
      ...(options.sectionId ? { sectionId: options.sectionId } : {}),
      academicYearId: options.academicYearId,
    },
  };

  // Due date filter for specific month
  if (options.month && options.year) {
    const startOfMonth = new Date(options.year, options.month - 1, 1);
    const endOfMonth = new Date(options.year, options.month, 0, 23, 59, 59, 999);
    where.dueDate = { gte: startOfMonth, lte: endOfMonth };
  }

  const fees = await prisma.studentFee.findMany({
    where,
    include: {
      enrollment: {
        include: {
          student: { select: { firstName: true, lastName: true, admissionNo: true, fatherName: true, phone: true } },
          class: { select: { name: true } },
          section: { select: { name: true } },
        },
      },
      items: { include: { feeHead: true } },
    },
    orderBy: { dueDate: "asc" },
  });

  // If feeCategory filter, filter by items
  let filteredFees = fees;
  if (options.feeCategory) {
    filteredFees = fees.filter((f) =>
      f.items.some((item) => (item.feeHead as any)?.category === options.feeCategory)
    );
  }

  const records = filteredFees.map((fee, idx) => ({
    sNo: idx + 1,
    studentName: (() => { const fn = fee.enrollment.student.firstName ?? ""; const ln = fee.enrollment.student.lastName ?? ""; return fn.toLowerCase() === ln.toLowerCase() ? fn : `${fn} ${ln}`.trim(); })(),
    admissionNo: fee.enrollment.student.admissionNo,
    fatherName: fee.enrollment.student.fatherName || "",
    phone: fee.enrollment.student.phone || "",
    class: `${fee.enrollment.class.name} ${fee.enrollment.section?.name || ""}`.trim(),
    installmentNo: fee.installmentNo,
    dueDate: fee.dueDate,
    totalAmount: Math.round(fee.netAmount),
    paidAmount: Math.round(fee.paidAmount),
    balance: Math.round(fee.balanceAmount),
    status: fee.status,
    daysPending: Math.max(0, Math.floor((Date.now() - new Date(fee.dueDate).getTime()) / 86400000)),
  }));

  return {
    records,
    summary: {
      totalDefaulters: records.length,
      totalPending: records.reduce((s, r) => s + r.balance, 0),
    },
  };
};

// ═══════════════════════════════════════════════════════════════════════════
// 7. FINE REPORT
// ═══════════════════════════════════════════════════════════════════════════

export const getFineReport = async (
  tenantId: string,
  options: { fromDate?: string; toDate?: string; classId?: string; academicYearId?: string }
) => {
  const where: any = {
    tenantId,
    isDeleted: false,
    fineAmount: { gt: 0 },
    enrollment: {
      tenantId,
      academicYearId: options.academicYearId,
      isDeleted: false,
      ...(options.classId ? { classId: options.classId } : {}),
    },
  };

  const fees = await prisma.studentFee.findMany({
    where,
    include: {
      enrollment: {
        include: {
          student: { select: { firstName: true, lastName: true, admissionNo: true } },
          class: { select: { name: true } },
          section: { select: { name: true } },
        },
      },
    },
    orderBy: { fineAmount: "desc" },
  });

  const records = fees.map((fee, idx) => ({
    sNo: idx + 1,
    studentName: (() => { const fn = fee.enrollment.student.firstName ?? ""; const ln = fee.enrollment.student.lastName ?? ""; return fn.toLowerCase() === ln.toLowerCase() ? fn : `${fn} ${ln}`.trim(); })(),
    admissionNo: fee.enrollment.student.admissionNo,
    class: `${fee.enrollment.class.name} ${fee.enrollment.section?.name || ""}`.trim(),
    installmentNo: fee.installmentNo,
    fineAmount: Math.round(fee.fineAmount),
    dueDate: fee.dueDate,
  }));

  return {
    records,
    summary: {
      totalFineCollected: records.reduce((s, r) => s + r.fineAmount, 0),
      totalStudents: records.length,
    },
  };
};

// ═══════════════════════════════════════════════════════════════════════════
// 8. CONCESSION / DISCOUNT REPORT
// ═══════════════════════════════════════════════════════════════════════════

export const getConcessionReport = async (
  tenantId: string,
  options: { academicYearId?: string; classId?: string }
) => {
  const discounts = await prisma.studentFeeDiscount.findMany({
    where: {
      studentFee: {
        tenantId,
        isDeleted: false,
        enrollment: {
          tenantId,
          academicYearId: options.academicYearId,
          isDeleted: false,
          ...(options.classId ? { classId: options.classId } : {}),
        },
      },
    },
    include: {
      feeDiscount: { select: { name: true, type: true, value: true } },
      studentFee: {
        include: {
          enrollment: {
            include: {
              student: { select: { firstName: true, lastName: true, admissionNo: true } },
              class: { select: { name: true } },
            },
          },
        },
      },
    },
  });

  const records = discounts.map((d, idx) => ({
    sNo: idx + 1,
    studentName: (() => { const fn = d.studentFee.enrollment.student.firstName ?? ""; const ln = d.studentFee.enrollment.student.lastName ?? ""; return fn.toLowerCase() === ln.toLowerCase() ? fn : `${fn} ${ln}`.trim(); })(),
    admissionNo: d.studentFee.enrollment.student.admissionNo,
    class: d.studentFee.enrollment.class.name,
    discountName: d.feeDiscount.name,
    discountType: d.feeDiscount.type,
    discountValue: d.feeDiscount.value,
    amountGiven: Math.round(d.amount),
  }));

  return {
    records,
    summary: {
      totalConcessions: records.length,
      totalAmount: records.reduce((s, r) => s + r.amountGiven, 0),
    },
  };
};

// ═══════════════════════════════════════════════════════════════════════════
// 9. SCHOLARSHIP REPORT (Discounts with scholarship-type names)
// ═══════════════════════════════════════════════════════════════════════════

export const getScholarshipReport = async (tenantId: string, options: { academicYearId?: string }) => {
  // Scholarships are FeeDiscounts with specific names/types
  const scholarships = await prisma.feeDiscount.findMany({
    where: {
      tenantId,
      isDeleted: false,
      name: { contains: "scholar", mode: "insensitive" },
    },
  });

  const scholarshipIds = scholarships.map((s) => s.id);

  if (scholarshipIds.length === 0) {
    return { records: [], summary: { totalScholarships: 0, totalAmount: 0 } };
  }

  const applied = await prisma.studentFeeDiscount.findMany({
    where: {
      feeDiscountId: { in: scholarshipIds },
      studentFee: {
        tenantId,
        isDeleted: false,
        enrollment: { tenantId, academicYearId: options.academicYearId, isDeleted: false },
      },
    },
    include: {
      feeDiscount: true,
      studentFee: {
        include: {
          enrollment: {
            include: {
              student: { select: { firstName: true, lastName: true, admissionNo: true } },
              class: { select: { name: true } },
            },
          },
        },
      },
    },
  });

  const records = applied.map((a, idx) => ({
    sNo: idx + 1,
    studentName: (() => { const fn = a.studentFee.enrollment.student.firstName ?? ""; const ln = a.studentFee.enrollment.student.lastName ?? ""; return fn.toLowerCase() === ln.toLowerCase() ? fn : `${fn} ${ln}`.trim(); })(),
    admissionNo: a.studentFee.enrollment.student.admissionNo,
    class: a.studentFee.enrollment.class.name,
    scholarshipName: a.feeDiscount.name,
    amount: Math.round(a.amount),
  }));

  return {
    records,
    summary: {
      totalScholarships: records.length,
      totalAmount: records.reduce((s, r) => s + r.amount, 0),
    },
  };
};

// ═══════════════════════════════════════════════════════════════════════════
// 10-12. MODULE-WISE FEE REPORTS (Transport, Hostel, Exam)
// ═══════════════════════════════════════════════════════════════════════════

export const getModuleWiseFeeReport = async (
  tenantId: string,
  moduleCategory: string, // "Transport" | "Hostel" | "Examination"
  options: { classId?: string; academicYearId?: string }
) => {
  // Find fees that have items linked to this module category
  const fees = await prisma.studentFee.findMany({
    where: {
      tenantId,
      isDeleted: false,
      items: {
        some: {
          feeHead: { category: moduleCategory },
        },
      },
      enrollment: {
        tenantId,
        isDeleted: false,
        status: "active",
        ...(options.classId ? { classId: options.classId } : {}),
        academicYearId: options.academicYearId,
      },
    },
    include: {
      enrollment: {
        include: {
          student: { select: { firstName: true, lastName: true, admissionNo: true } },
          class: { select: { name: true } },
          section: { select: { name: true } },
        },
      },
      items: { where: { feeHead: { category: moduleCategory } }, include: { feeHead: true } },
    },
  });

  const records = fees.map((fee, idx) => {
    const moduleItems = fee.items;
    const moduleFee = moduleItems.reduce((s, i) => s + i.amount, 0);
    return {
      sNo: idx + 1,
      studentName: (() => { const fn = fee.enrollment.student.firstName ?? ""; const ln = fee.enrollment.student.lastName ?? ""; return fn.toLowerCase() === ln.toLowerCase() ? fn : `${fn} ${ln}`.trim(); })(),
      admissionNo: fee.enrollment.student.admissionNo,
      class: `${fee.enrollment.class.name} ${fee.enrollment.section?.name || ""}`.trim(),
      installmentNo: fee.installmentNo,
      feeAmount: Math.round(moduleFee),
      paidAmount: Math.round(fee.paidAmount > 0 ? (fee.paidAmount / fee.netAmount) * moduleFee : 0),
      balance: Math.round(fee.balanceAmount > 0 ? (fee.balanceAmount / fee.netAmount) * moduleFee : 0),
      status: fee.status,
    };
  });

  return {
    module: moduleCategory,
    records,
    summary: {
      totalStudents: new Set(fees.map((f) => f.enrollmentId)).size,
      totalFee: records.reduce((s, r) => s + r.feeAmount, 0),
      totalCollected: records.reduce((s, r) => s + r.paidAmount, 0),
      totalPending: records.reduce((s, r) => s + r.balance, 0),
    },
  };
};

// ═══════════════════════════════════════════════════════════════════════════
// 13. COLLECTION REGISTER (All payments chronological)
// ═══════════════════════════════════════════════════════════════════════════

export const getCollectionRegister = async (
  tenantId: string,
  options: { fromDate?: string; toDate?: string; method?: string; academicYearId?: string }
) => {
  const dateFilter = buildDateFilter(options.fromDate, options.toDate);

  const payments = await prisma.payment.findMany({
    where: {
      tenantId,
      isDeleted: false,
      ...(dateFilter ? { paymentDate: dateFilter } : {}),
      ...(options.method ? { method: options.method as any } : {}),
      ...paymentAcademicYearScope(tenantId, options.academicYearId),
    },
    include: {
      studentFee: {
        include: {
          enrollment: {
            include: {
              student: { select: { firstName: true, lastName: true, admissionNo: true } },
              class: { select: { name: true } },
            },
          },
        },
      },
    },
    orderBy: { paymentDate: "asc" },
  });

  const records = payments.map((p, idx) => ({
    sNo: idx + 1,
    date: p.paymentDate,
    receiptNo: p.receiptNo,
    studentName: (() => { const fn = p.studentFee.enrollment.student.firstName ?? ""; const ln = p.studentFee.enrollment.student.lastName ?? ""; return fn.toLowerCase() === ln.toLowerCase() ? fn : `${fn} ${ln}`.trim(); })(),
    admissionNo: p.studentFee.enrollment.student.admissionNo,
    class: p.studentFee.enrollment.class.name,
    amount: Math.round(p.amount),
    method: p.method,
    reference: p.reference || "",
  }));

  return {
    records,
    summary: {
      totalReceipts: records.length,
      totalAmount: records.reduce((s, r) => s + r.amount, 0),
    },
  };
};

// ═══════════════════════════════════════════════════════════════════════════
// 14. RECEIPT REGISTER (All receipts with full details)
// ═══════════════════════════════════════════════════════════════════════════

export const getReceiptRegister = async (
  tenantId: string,
  options: { fromDate?: string; toDate?: string; academicYearId?: string }
) => {
  return await getCollectionRegister(tenantId, options); // Same data, different frontend view
};

// ═══════════════════════════════════════════════════════════════════════════
// 15. STUDENT LEDGER (Per-student debit/credit/balance timeline)
// ═══════════════════════════════════════════════════════════════════════════

export const getStudentLedger = async (enrollmentId: string, tenantId: string, academicYearId: string) => {
  const fees = await prisma.studentFee.findMany({
    where: { enrollmentId, tenantId, isDeleted: false, enrollment: { tenantId, academicYearId, isDeleted: false } },
    include: {
      payments: { where: { isDeleted: false }, orderBy: { paymentDate: "asc" } },
      refunds: { orderBy: { refundDate: "asc" } },
      adjustments: { orderBy: { adjustmentDate: "asc" } },
      items: { include: { feeHead: true } },
      enrollment: {
        include: {
          student: { select: { firstName: true, lastName: true, admissionNo: true, fatherName: true } },
          class: { select: { name: true } },
          section: { select: { name: true } },
        },
      },
    },
    orderBy: { installmentNo: "asc" },
  });

  if (fees.length === 0) return { student: null, entries: [], summary: null };

  const student = {
    name: (() => { const fn = fees[0].enrollment.student.firstName ?? ""; const ln = fees[0].enrollment.student.lastName ?? ""; return fn.toLowerCase() === ln.toLowerCase() ? fn : `${fn} ${ln}`.trim(); })(),
    admissionNo: fees[0].enrollment.student.admissionNo,
    fatherName: fees[0].enrollment.student.fatherName || "",
    class: `${fees[0].enrollment.class.name} ${fees[0].enrollment.section?.name || ""}`.trim(),
  };

  // Build one chronological ledger from the source records. StudentFee.netAmount
  // already equals totalAmount + fineAmount - discountAmount, so each component
  // is shown exactly once rather than double-counting fine/discount.
  const events: any[] = [];
  for (const fee of fees) {
    events.push({
      date: fee.dueDate,
      sortOrder: 0,
      particular: `Installment #${fee.installmentNo} - Fee Demand`,
      debit: Number(fee.totalAmount || 0),
      credit: 0,
      type: "DEMAND",
      reference: "",
    });
    if (Number(fee.fineAmount || 0) > 0) {
      events.push({
        date: fee.dueDate,
        sortOrder: 1,
        particular: `Fine - Installment #${fee.installmentNo}`,
        debit: Number(fee.fineAmount),
        credit: 0,
        type: "FINE",
        reference: "",
      });
    }
    if (Number(fee.discountAmount || 0) > 0) {
      events.push({
        date: fee.dueDate,
        sortOrder: 2,
        particular: `Discount - Installment #${fee.installmentNo}`,
        debit: 0,
        credit: Number(fee.discountAmount),
        type: "DISCOUNT",
        reference: "",
      });
    }
    for (const adjustment of fee.adjustments || []) {
      const isDebit = adjustment.type === "DEBIT";
      events.push({
        date: adjustment.adjustmentDate,
        sortOrder: 3,
        particular: `Fee Adjustment - ${adjustment.reason}`,
        debit: isDebit ? Number(adjustment.amount) : 0,
        credit: isDebit ? 0 : Number(adjustment.amount),
        type: isDebit ? "ADJUSTMENT_DEBIT" : "ADJUSTMENT_CREDIT",
        reference: adjustment.reference || adjustment.id,
      });
    }
    for (const payment of fee.payments || []) {
      events.push({
        date: payment.paymentDate,
        sortOrder: 4,
        particular: `Payment - ${payment.method}`,
        debit: 0,
        credit: Number(payment.amount || 0),
        type: "PAYMENT",
        reference: payment.receiptNo,
      });
    }
    for (const refund of fee.refunds || []) {
      events.push({
        date: refund.refundDate,
        sortOrder: 5,
        particular: `Refund - ${refund.reason}`,
        debit: Number(refund.amount || 0),
        credit: 0,
        type: "REFUND",
        reference: refund.reference || refund.id,
      });
    }
  }

  events.sort((a, b) => {
    const dateDiff = new Date(a.date).getTime() - new Date(b.date).getTime();
    return dateDiff || a.sortOrder - b.sortOrder;
  });

  let runningBalance = 0;
  const entries = events.map((event) => {
    runningBalance = Math.round((runningBalance + event.debit - event.credit) * 100) / 100;
    return {
      date: event.date,
      particular: event.particular,
      debit: Math.round(event.debit * 100) / 100,
      credit: Math.round(event.credit * 100) / 100,
      balance: runningBalance,
      type: event.type,
      reference: event.reference,
    };
  });

  const totalCharged = entries
    .filter((entry) => ["DEMAND", "FINE", "ADJUSTMENT_DEBIT"].includes(entry.type))
    .reduce((sum, entry) => sum + entry.debit, 0);
  const totalPaid = entries
    .filter((entry) => entry.type === "PAYMENT")
    .reduce((sum, entry) => sum + entry.credit, 0);
  const totalRefunded = entries
    .filter((entry) => entry.type === "REFUND")
    .reduce((sum, entry) => sum + entry.debit, 0);
  const totalDiscount = entries
    .filter((entry) => entry.type === "DISCOUNT")
    .reduce((sum, entry) => sum + entry.credit, 0);
  const netAdjustment = entries
    .filter((entry) => entry.type === "ADJUSTMENT_DEBIT" || entry.type === "ADJUSTMENT_CREDIT")
    .reduce((sum, entry) => sum + entry.debit - entry.credit, 0);

  // Compare the reconstructed chronological ledger with the persisted
  // StudentFee balance. Report mismatches; never auto-correct financial data.
  const storedBalance = fees.reduce((sum: number, fee: any) => sum + Number(fee.balanceAmount || 0), 0);
  const ledgerBalance = Math.round(runningBalance * 100) / 100;
  const balanceDifference = Math.round((ledgerBalance - storedBalance) * 100) / 100;

  return {
    student,
    entries,
    summary: {
      totalCharged: Math.round(totalCharged * 100) / 100,
      totalPaid: Math.round(totalPaid * 100) / 100,
      totalRefunded: Math.round(totalRefunded * 100) / 100,
      totalDiscount: Math.round(totalDiscount * 100) / 100,
      netAdjustment: Math.round(netAdjustment * 100) / 100,
      currentBalance: ledgerBalance,
      storedBalance: Math.round(storedBalance * 100) / 100,
      balanceDifference,
      isReconciled: Math.abs(balanceDifference) < 0.01,
    },
  };
};

// ═══════════════════════════════════════════════════════════════════════════
// 16. CLASS LEDGER (Per-class summary)
// ═══════════════════════════════════════════════════════════════════════════

export const getClassLedger = async (
  tenantId: string,
  options: { academicYearId?: string; fromDate?: string; toDate?: string }
) => {
  const classes = await prisma.class.findMany({
    where: { tenantId, academicYearId: options.academicYearId, isDeleted: false },
    select: { id: true, name: true },
    orderBy: { name: "asc" },
  });

  const records: any[] = [];

  for (const cls of classes) {
    const feeAgg = await prisma.studentFee.aggregate({
      where: {
        tenantId,
        isDeleted: false,
        enrollment: {
          classId: cls.id,
          isDeleted: false,
          status: "active",
          tenantId,
          academicYearId: options.academicYearId,
        },
      },
      _sum: { netAmount: true, paidAmount: true, balanceAmount: true, fineAmount: true, discountAmount: true },
      _count: true,
    });

    if (feeAgg._count === 0) continue;

    records.push({
      className: cls.name,
      classId: cls.id,
      totalDemand: Math.round(feeAgg._sum.netAmount || 0),
      totalCollected: Math.round(feeAgg._sum.paidAmount || 0),
      totalPending: Math.round(feeAgg._sum.balanceAmount || 0),
      totalFine: Math.round(feeAgg._sum.fineAmount || 0),
      totalDiscount: Math.round(feeAgg._sum.discountAmount || 0),
      students: feeAgg._count,
    });
  }

  return {
    records,
    summary: {
      totalClasses: records.length,
      totalDemand: records.reduce((s, r) => s + r.totalDemand, 0),
      totalCollected: records.reduce((s, r) => s + r.totalCollected, 0),
      totalPending: records.reduce((s, r) => s + r.totalPending, 0),
    },
  };
};

// ═══════════════════════════════════════════════════════════════════════════
// 17. CASH BOOK (Only CASH payments)
// ═══════════════════════════════════════════════════════════════════════════

// ═══════════════════════════════════════════════════════════════════════════
// 17. CASH BOOK (Cash inflows and cash refund outflows)
// ═══════════════════════════════════════════════════════════════════════════

const buildCashBankBook = async (
  tenantId: string,
  options: { fromDate?: string; toDate?: string; academicYearId?: string },
  methods: string[],
) => {
  if (!tenantId || !options.academicYearId) {
    throw new Error("Tenant and validated academic year are required");
  }
  const dateFilter = buildDateFilter(options.fromDate, options.toDate);
  const yearScope = paymentAcademicYearScope(tenantId, options.academicYearId);
  const [payments, refunds] = await Promise.all([
    prisma.payment.findMany({
      where: {
        tenantId, isDeleted: false, method: { in: methods as any },
        ...(dateFilter ? { paymentDate: dateFilter } : {}),
        ...yearScope,
      },
      include: {
        studentFee: { include: { enrollment: { include: {
          student: { select: { firstName: true, lastName: true, admissionNo: true } },
          class: { select: { name: true } },
        } } } },
      },
      orderBy: { paymentDate: "asc" },
    }),
    prisma.feeRefund.findMany({
      where: {
        tenantId, academicYearId: options.academicYearId, method: { in: methods as any },
        ...(dateFilter ? { refundDate: dateFilter } : {}),
      },
      include: {
        studentFee: { include: { enrollment: { include: {
          student: { select: { firstName: true, lastName: true, admissionNo: true } },
          class: { select: { name: true } },
        } } } },
      },
      orderBy: { refundDate: "asc" },
    }),
  ]);

  const nameOf = (student: any) => {
    const first = student?.firstName ?? "";
    const last = student?.lastName ?? "";
    return first.toLowerCase() === last.toLowerCase() ? first : `${first} ${last}`.trim();
  };
  const inflows = payments.map((payment: any) => ({
    date: payment.paymentDate,
    receiptNo: payment.receiptNo,
    reference: payment.reference || "",
    studentName: nameOf(payment.studentFee.enrollment.student),
    admissionNo: payment.studentFee.enrollment.student.admissionNo,
    class: payment.studentFee.enrollment.class.name,
    amount: Math.round(payment.amount * 100) / 100,
    method: payment.method,
    transactionType: "INFLOW",
    debit: 0,
    credit: Math.round(payment.amount * 100) / 100,
  }));
  const outflows = refunds.map((refund: any) => ({
    date: refund.refundDate,
    receiptNo: `REFUND-${refund.id}`,
    reference: refund.reference || refund.reason || "",
    studentName: nameOf(refund.studentFee.enrollment.student),
    admissionNo: refund.studentFee.enrollment.student.admissionNo,
    class: refund.studentFee.enrollment.class.name,
    amount: Math.round(refund.amount * 100) / 100,
    method: refund.method,
    transactionType: "OUTFLOW",
    debit: Math.round(refund.amount * 100) / 100,
    credit: 0,
  }));
  const records = [...inflows, ...outflows]
    .sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime())
    .map((record, index) => ({ sNo: index + 1, ...record }));
  const totalInflow = inflows.reduce((sum, row) => sum + row.amount, 0);
  const totalOutflow = outflows.reduce((sum, row) => sum + row.amount, 0);
  return {
    records,
    summary: {
      totalReceipts: inflows.length,
      totalRefunds: outflows.length,
      totalInflow: Math.round(totalInflow * 100) / 100,
      totalOutflow: Math.round(totalOutflow * 100) / 100,
      netAmount: Math.round((totalInflow - totalOutflow) * 100) / 100,
      // Backward-compatible alias for existing screens; now represents net cash/bank movement.
      totalAmount: Math.round((totalInflow - totalOutflow) * 100) / 100,
    },
  };
};

export const getCashBook = async (
  tenantId: string,
  options: { fromDate?: string; toDate?: string; academicYearId?: string }
) => buildCashBankBook(tenantId, options, ["CASH"]);

// ═══════════════════════════════════════════════════════════════════════════
// 18. BANK BOOK (Bank inflows and bank refund outflows)
// ═══════════════════════════════════════════════════════════════════════════

export const getBankBook = async (
  tenantId: string,
  options: { fromDate?: string; toDate?: string; academicYearId?: string }
) => buildCashBankBook(tenantId, options, ["ONLINE", "UPI", "BANK_TRANSFER", "CHEQUE", "DD", "CARD", "WALLET"]);

// ═══════════════════════════════════════════════════════════════════════════
// 19. ADVANCE BALANCE REPORT
// ═══════════════════════════════════════════════════════════════════════════

export const getAdvanceBalanceReport = async (tenantId: string, academicYearId: string) => {
  if (!tenantId || !academicYearId) throw new Error("Tenant and validated academic year are required");
  const academicYear = await prisma.academicYear.findFirst({
    where: { id: academicYearId, tenantId, isDeleted: false },
    select: { id: true },
  });
  if (!academicYear) throw new Error("Selected academic year does not belong to this institution");

  // Advance is calculated only within the selected academic year.
  const enrollments = await prisma.enrollment.findMany({
    where: { tenantId, academicYearId, isDeleted: false, status: "active" },
    include: {
      student: { select: { firstName: true, lastName: true, admissionNo: true } },
      class: { select: { name: true } },
      section: { select: { name: true } },
      studentFees: {
        where: { isDeleted: false },
        select: { netAmount: true, paidAmount: true },
      },
    },
  });

  const records: any[] = [];
  for (const enr of enrollments) {
    const totalNet = (enr as any).studentFees.reduce((s: number, f: any) => s + f.netAmount, 0);
    const totalPaid = (enr as any).studentFees.reduce((s: number, f: any) => s + f.paidAmount, 0);
    const advance = totalPaid - totalNet;
    if (advance > 0) {
      records.push({
        studentName: (() => { const fn = enr.student.firstName ?? ""; const ln = enr.student.lastName ?? ""; return fn.toLowerCase() === ln.toLowerCase() ? fn : `${fn} ${ln}`.trim(); })(),
        admissionNo: enr.student.admissionNo,
        class: `${enr.class.name} ${enr.section?.name || ""}`.trim(),
        totalPaid: Math.round(totalPaid),
        totalDue: Math.round(totalNet),
        advanceBalance: Math.round(advance),
      });
    }
  }

  records.sort((a, b) => b.advanceBalance - a.advanceBalance);
  records.forEach((r, idx) => { r.sNo = idx + 1; });

  return {
    records,
    summary: {
      totalStudents: records.length,
      totalAdvance: records.reduce((s, r) => s + r.advanceBalance, 0),
    },
  };
};

// ═══════════════════════════════════════════════════════════════════════════
// 20. REFUND REPORT (Placeholder — future module)
// ═══════════════════════════════════════════════════════════════════════════

export const getRefundReport = async (tenantId: string, academicYearId: string) => {
  if (!tenantId || !academicYearId) throw new Error("Tenant and validated academic year are required");
  const academicYear = await prisma.academicYear.findFirst({
    where: { id: academicYearId, tenantId, isDeleted: false },
    select: { id: true, name: true },
  });
  if (!academicYear) throw new Error("Selected academic year does not belong to this institution");

  const refunds = await prisma.feeRefund.findMany({
    where: { tenantId, academicYearId },
    orderBy: { refundDate: "desc" },
    include: {
      payment: { select: { id: true, receiptNo: true, paymentDate: true, method: true } },
      studentFee: {
        include: {
          enrollment: {
            include: {
              student: { select: { firstName: true, lastName: true, admissionNo: true } },
              class: { select: { name: true } },
              section: { select: { name: true } },
            },
          },
        },
      },
    },
  });

  const totalAmount = refunds.reduce((sum: number, refund: any) => sum + Number(refund.amount || 0), 0);
  return {
    academicYear: academicYear.name,
    records: refunds.map((refund: any) => ({
      id: refund.id,
      refundDate: refund.refundDate,
      amount: refund.amount,
      method: refund.method,
      reason: refund.reason,
      reference: refund.reference,
      paymentId: refund.paymentId,
      originalReceiptNo: refund.payment?.receiptNo || null,
      originalPaymentDate: refund.payment?.paymentDate || null,
      studentName: [refund.studentFee?.enrollment?.student?.firstName, refund.studentFee?.enrollment?.student?.lastName].filter(Boolean).join(" "),
      admissionNo: refund.studentFee?.enrollment?.student?.admissionNo || "",
      className: refund.studentFee?.enrollment?.class?.name || "",
      section: refund.studentFee?.enrollment?.section?.name || "",
      processedBy: refund.processedBy,
    })),
    summary: { totalRefunds: refunds.length, totalAmount },
  };
};

// ═══════════════════════════════════════════════════════════════════════════
// 21. ADJUSTMENT REPORT (Placeholder — future module)
// ═══════════════════════════════════════════════════════════════════════════

export const getAdjustmentReport = async (tenantId: string, academicYearId: string) => {
  if (!tenantId || !academicYearId) throw new Error("Tenant and validated academic year are required");
  const academicYear = await prisma.academicYear.findFirst({
    where: { id: academicYearId, tenantId, isDeleted: false },
    select: { id: true, name: true },
  });
  if (!academicYear) throw new Error("Selected academic year does not belong to this institution");

  const adjustments = await prisma.feeAdjustment.findMany({
    where: { tenantId, academicYearId },
    orderBy: { adjustmentDate: "desc" },
    include: {
      studentFee: {
        include: {
          enrollment: {
            include: {
              student: { select: { firstName: true, lastName: true, admissionNo: true } },
              class: { select: { name: true } },
              section: { select: { name: true } },
            },
          },
        },
      },
    },
  });

  const totalDebit = adjustments
    .filter((item: any) => item.type === "DEBIT")
    .reduce((sum: number, item: any) => sum + Number(item.amount || 0), 0);
  const totalCredit = adjustments
    .filter((item: any) => item.type === "CREDIT")
    .reduce((sum: number, item: any) => sum + Number(item.amount || 0), 0);

  return {
    academicYear: academicYear.name,
    records: adjustments.map((item: any) => ({
      id: item.id,
      adjustmentDate: item.adjustmentDate,
      type: item.type,
      amount: item.amount,
      reason: item.reason,
      reference: item.reference,
      studentFeeId: item.studentFeeId,
      studentName: [
        item.studentFee?.enrollment?.student?.firstName,
        item.studentFee?.enrollment?.student?.lastName,
      ].filter(Boolean).join(" "),
      admissionNo: item.studentFee?.enrollment?.student?.admissionNo || "",
      className: item.studentFee?.enrollment?.class?.name || "",
      section: item.studentFee?.enrollment?.section?.name || "",
      processedBy: item.processedBy,
    })),
    summary: {
      totalAdjustments: adjustments.length,
      totalDebit: Math.round(totalDebit * 100) / 100,
      totalCredit: Math.round(totalCredit * 100) / 100,
      netAdjustment: Math.round((totalDebit - totalCredit) * 100) / 100,
    },
  };
};

// ═══════════════════════════════════════════════════════════════════════════
// LEGACY: Class-wise overview report (keep for dashboard)
// ═══════════════════════════════════════════════════════════════════════════

export const getFeeReports = async (
  tenantId: string,
  options: { academicYearId?: string; fromDate?: string; toDate?: string }
) => {
  return await getClassLedger(tenantId, options);
};

// ═══════════════════════════════════════════════════════════════════════════
// 22. CLASS-WISE STUDENT FEE SUMMARY — Printable with all students
// ═══════════════════════════════════════════════════════════════════════════

export const getClassWiseStudentFeeSummary = async (
  tenantId: string,
  options: { classId?: string; sectionId?: string; academicYearId?: string }
) => {
  const academicYearId = options.academicYearId;
  if (!academicYearId) throw new Error("Validated academic year is required for class-wise fee summary");

  const academicYear = await prisma.academicYear.findFirst({
    where: { id: academicYearId, tenantId, isDeleted: false },
    select: { name: true },
  });
  if (!academicYear) throw new Error("Selected academic year does not belong to this institution");

  // Get tenant info for print header
  const tenant = await prisma.tenant.findFirst({
    where: { id: tenantId },
    select: { name: true, address: true, phone: true, email: true, logoUrl: true },
  });

  // Build enrollment filter
  const enrollmentWhere: any = {
    tenantId,
    isDeleted: false,
    status: "active",
    ...(academicYearId ? { academicYearId } : {}),
    ...(options.classId ? { classId: options.classId } : {}),
    ...(options.sectionId ? { sectionId: options.sectionId } : {}),
  };

  // Get all enrollments with student details + fee data
  const enrollments = await prisma.enrollment.findMany({
    where: enrollmentWhere,
    include: {
      student: { select: { firstName: true, lastName: true, admissionNo: true, fatherName: true, phone: true } },
      class: { select: { id: true, name: true } },
      section: { select: { name: true } },
      studentFees: {
        where: { isDeleted: false },
        select: {
          installmentNo: true,
          totalAmount: true,
          discountAmount: true,
          netAmount: true,
          paidAmount: true,
          balanceAmount: true,
          status: true,
          dueDate: true,
        },
        orderBy: { installmentNo: "asc" },
      },
    },
    orderBy: [{ classId: "asc" }, { rollNumber: "asc" }],
  });

  // Group by class
  const classMap: Record<string, any> = {};
  for (const enr of enrollments) {
    const classKey = enr.class.id;
    if (!classMap[classKey]) {
      classMap[classKey] = {
        className: enr.class.name,
        sectionName: enr.section?.name || "",
        students: [],
        classTotalFee: 0,
        classTotalPaid: 0,
        classTotalBalance: 0,
        classTotalDiscount: 0,
      };
    }
    const fn = enr.student.firstName ?? "";
    const ln = enr.student.lastName ?? "";
    const studentName = fn.toLowerCase() === ln.toLowerCase() ? fn : `${fn} ${ln}`.trim();
    const totalFee = enr.studentFees.reduce((s, f) => s + f.totalAmount, 0);
    const totalPaid = enr.studentFees.reduce((s, f) => s + f.paidAmount, 0);
    const totalBalance = enr.studentFees.reduce((s, f) => s + f.balanceAmount, 0);
    const totalDiscount = enr.studentFees.reduce((s, f) => s + f.discountAmount, 0);
    const paidInstallments = enr.studentFees.filter(f => f.status === "PAID").length;
    const totalInstallments = enr.studentFees.length;
    const lastPaidMonth = enr.studentFees.filter(f => f.status === "PAID").pop();

    classMap[classKey].students.push({
      studentName,
      admissionNo: enr.student.admissionNo,
      fatherName: enr.student.fatherName || "",
      phone: enr.student.phone || "",
      rollNumber: enr.rollNumber || "",
      totalFee: Math.round(totalFee),
      totalPaid: Math.round(totalPaid),
      totalBalance: Math.round(totalBalance),
      totalDiscount: Math.round(totalDiscount),
      paidInstallments,
      totalInstallments,
      paidTillMonth: lastPaidMonth?.dueDate ? new Date(lastPaidMonth.dueDate).toLocaleDateString("en-IN", { month: "short", year: "numeric" }) : "—",
      status: totalBalance === 0 ? "PAID" : totalPaid > 0 ? "PARTIAL" : "UNPAID",
      // Installment-wise detail for individual view
      installments: enr.studentFees.map(f => ({
        installmentNo: f.installmentNo,
        dueDate: f.dueDate ? new Date(f.dueDate).toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" }) : "—",
        totalAmount: Math.round(f.totalAmount),
        discount: Math.round(f.discountAmount),
        netAmount: Math.round(f.netAmount),
        paid: Math.round(f.paidAmount),
        balance: Math.round(f.balanceAmount),
        status: f.status,
      })),
    });

    classMap[classKey].classTotalFee += totalFee;
    classMap[classKey].classTotalPaid += totalPaid;
    classMap[classKey].classTotalBalance += totalBalance;
    classMap[classKey].classTotalDiscount += totalDiscount;
  }

  const classes = Object.values(classMap).sort((a: any, b: any) =>
    a.className.localeCompare(b.className, undefined, { numeric: true })
  );

  const grandTotal = {
    totalFee: classes.reduce((s: number, c: any) => s + c.classTotalFee, 0),
    totalPaid: classes.reduce((s: number, c: any) => s + c.classTotalPaid, 0),
    totalBalance: classes.reduce((s: number, c: any) => s + c.classTotalBalance, 0),
    totalDiscount: classes.reduce((s: number, c: any) => s + c.classTotalDiscount, 0),
    totalStudents: enrollments.length,
  };

  // Flatten for table rendering — each student as a record with class info
  let sNo = 0;
  const records = classes.flatMap((cls: any) =>
    cls.students.map((s: any) => ({ sNo: ++sNo, className: cls.className, sectionName: cls.sectionName, ...s }))
  );

  return {
    tenant: { name: tenant?.name || "", address: tenant?.address || "", phone: tenant?.phone || "", email: tenant?.email || "", logoUrl: tenant?.logoUrl || "" },
    session: academicYear?.name || "",
    classes,
    records,
    summary: grandTotal,
    grandTotal,
    generatedAt: new Date().toISOString(),
  };
};

// ═══════════════════════════════════════════════════════════════════════════
// 23. INDIVIDUAL STUDENT FEE REPORT — Full detail for one student (printable)
// ═══════════════════════════════════════════════════════════════════════════

export const getIndividualStudentFeeReport = async (
  enrollmentId: string,
  tenantId: string,
  academicYearId: string
) => {
  const tenant = await prisma.tenant.findFirst({
    where: { id: tenantId },
    select: { name: true, address: true, phone: true, email: true, logoUrl: true },
  });

  const enrollment = await prisma.enrollment.findFirst({
    where: { id: enrollmentId, tenantId, academicYearId, isDeleted: false },
    include: {
      student: { select: { firstName: true, lastName: true, admissionNo: true, fatherName: true, phone: true, dob: true, gender: true } },
      class: { select: { name: true } },
      section: { select: { name: true } },
      academicYear: { select: { name: true } },
      studentFees: {
        where: { isDeleted: false },
        include: {
          payments: { where: { isDeleted: false }, orderBy: { paymentDate: "asc" } },
          discounts: { include: { feeDiscount: true } },
          feeStructure: { include: { items: { include: { feeHead: true } } } },
          items: true,
        },
        orderBy: { installmentNo: "asc" },
      },
    },
  });

  if (!enrollment) throw new Error("Enrollment not found");

  const fn = enrollment.student.firstName ?? "";
  const ln = enrollment.student.lastName ?? "";
  const studentName = fn.toLowerCase() === ln.toLowerCase() ? fn : `${fn} ${ln}`.trim();

  const totalFee = enrollment.studentFees.reduce((s, f) => s + f.totalAmount, 0);
  const totalPaid = enrollment.studentFees.reduce((s, f) => s + f.paidAmount, 0);
  const totalBalance = enrollment.studentFees.reduce((s, f) => s + f.balanceAmount, 0);
  const totalDiscount = enrollment.studentFees.reduce((s, f) => s + f.discountAmount, 0);
  const totalFine = enrollment.studentFees.reduce((s, f) => s + f.fineAmount, 0);

  const installments = enrollment.studentFees.map(fee => ({
    installmentNo: fee.installmentNo,
    dueDate: fee.dueDate ? new Date(fee.dueDate).toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" }) : "—",
    totalAmount: Math.round(fee.totalAmount),
    discount: Math.round(fee.discountAmount),
    discountName: fee.discounts.map(d => d.feeDiscount.name).join(", ") || "",
    fine: Math.round(fee.fineAmount),
    netAmount: Math.round(fee.netAmount),
    paid: Math.round(fee.paidAmount),
    balance: Math.round(fee.balanceAmount),
    status: fee.status,
    feeItems: (fee.items?.length > 0 ? fee.items : fee.feeStructure.items).map((item: any) => ({
      name: item.name || item.feeHead?.name || "Fee",
      amount: item.amount || 0,
    })),
    payments: fee.payments.map(p => ({
      receiptNo: p.receiptNo,
      date: new Date(p.paymentDate).toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" }),
      amount: p.amount,
      method: p.method,
    })),
  }));

  return {
    tenant: { name: tenant?.name || "", address: tenant?.address || "", phone: tenant?.phone || "", email: tenant?.email || "", logoUrl: tenant?.logoUrl || "" },
    session: enrollment.academicYear.name,
    student: {
      name: studentName,
      admissionNo: enrollment.student.admissionNo,
      fatherName: enrollment.student.fatherName || "",
      phone: enrollment.student.phone || "",
      className: enrollment.class.name,
      section: enrollment.section?.name || "",
      rollNumber: enrollment.rollNumber || "",
    },
    summary: {
      totalFee: Math.round(totalFee),
      totalPaid: Math.round(totalPaid),
      totalBalance: Math.round(totalBalance),
      totalDiscount: Math.round(totalDiscount),
      totalFine: Math.round(totalFine),
      paidPercentage: totalFee > 0 ? Math.round((totalPaid / totalFee) * 100) : 0,
    },
    installments,
    generatedAt: new Date().toISOString(),
  };
};
