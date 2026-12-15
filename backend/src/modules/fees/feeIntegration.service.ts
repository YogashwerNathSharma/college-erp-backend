
/**
 * ═══════════════════════════════════════════════════════════════════════════
 * FEE INTEGRATION SERVICE — Auto Fee Demand from External Modules
 * ═══════════════════════════════════════════════════════════════════════════
 *
 * This service allows external modules (Transport, Hostel, Library, Exam)
 * to ADD or REMOVE fee demands for students automatically.
 *
 * ARCHITECTURE:
 *   Transport Module → assignTransportFee() → Fee Demand created
 *   Hostel Module → assignHostelFee() → Fee Demand created
 *   Any Module → removeModuleFee() → Fee Demand stopped
 *
 * Fee Collection shows ALL demands (Academic + Transport + Hostel + Exam)
 * Receipt shows each head with its amount.
 *
 * SOURCE MODULE tracking: Every StudentFeeItem has sourceModule field
 * so reports can filter by source.
 */

import prisma from "../../utils/prisma";

// ═══════════════════════════════════════════════════════════════════════════
// HELPER: Find or create a FeeHead by name
// ═══════════════════════════════════════════════════════════════════════════

const findOrCreateFeeHead = async (
  tenantId: string,
  name: string,
  options?: { code?: string; category?: string; sourceModule?: string },
  db: any = prisma
) => {
  let head = await db.feeHead.findFirst({
    where: { tenantId, name: { equals: name, mode: "insensitive" }, isDeleted: false },
  });

  if (!head) {
    head = await db.feeHead.create({
      data: {
        tenantId,
        name,
        code: options?.code || name.substring(0, 3).toUpperCase(),
        type: "RECURRING",
        category: options?.category || "Transport",
        sourceModule: options?.sourceModule || "Transport",
        isTaxable: false,
        isRefundable: false,
      },
    });
  }

  return head;
};

// ═══════════════════════════════════════════════════════════════════════════
// ADD TRANSPORT FEE — Called when TransportAssignment is created
// ═══════════════════════════════════════════════════════════════════════════

/**
 * Adds transport fee to a student's existing fee records.
 * If fees are already assigned, adds Transport Fee item to each PENDING/PARTIAL installment.
 * If fees are NOT yet assigned, stores it — assignFeesToStudent will pick it up later.
 */
export const addTransportFeeToStudent = async (
  studentId: string,
  tenantId: string,
  monthlyFee: number,
  routeName?: string
) => {
  if (monthlyFee <= 0) return { success: true, message: "No transport fee to add" };

  // Find active enrollment for this student
  const enrollment = await prisma.enrollment.findFirst({
    where: { studentId, tenantId, isDeleted: false, status: "active" },
  });

  if (!enrollment) return { success: false, message: "No active enrollment found" };

  // Get or create Transport Fee head
  const transportHead = await findOrCreateFeeHead(tenantId, "Transport Fee", {
    code: "TRN",
    category: "Transport",
    sourceModule: "Transport",
  });

  // Find student's existing fee records (PENDING or PARTIAL)
  const pendingFees = await db.studentFee.findMany({
    where: {
      enrollmentId: enrollment.id,
      tenantId,
      isDeleted: false,
      status: { in: ["PENDING", "PARTIAL"] },
    },
    orderBy: { installmentNo: "asc" },
  });

  if (pendingFees.length === 0) {
    // No fees assigned yet — transport will be auto-added when fees are assigned
    return { success: true, message: "No pending installments — transport fee will be added when fees are assigned", pending: true };
  }

  // Add transport fee item to each pending installment
  let added = 0;
  for (const fee of pendingFees) {
    // Check if transport already exists for this installment
    const existing = await prisma.studentFeeItem.findFirst({
      where: { studentFeeId: fee.id, feeHeadId: transportHead.id },
    });

    if (existing) continue; // Already has transport fee

    // Add transport fee item
    await prisma.studentFeeItem.create({
      data: {
        studentFeeId: fee.id,
        feeHeadId: transportHead.id,
        name: routeName ? `Transport Fee (${routeName})` : "Transport Fee",
        amount: monthlyFee,
        frequency: "PER_INSTALLMENT",
      },
    });

    // Update StudentFee totals
    await db.studentFee.update({
      where: { id: fee.id },
      data: {
        totalAmount: { increment: monthlyFee },
        netAmount: { increment: monthlyFee },
        balanceAmount: { increment: monthlyFee },
      },
    });

    added++;
  }

  return { success: true, message: `Transport fee ₹${monthlyFee}/month added to ${added} installments`, added };
};

// ═══════════════════════════════════════════════════════════════════════════
// REMOVE TRANSPORT FEE — Called when TransportAssignment is ended/deleted
// ═══════════════════════════════════════════════════════════════════════════

export const removeTransportFeeFromStudent = async (
  studentId: string,
  tenantId: string
) => {
  const enrollment = await prisma.enrollment.findFirst({
    where: { studentId, tenantId, isDeleted: false, status: "active" },
  });

  if (!enrollment) return { success: false, message: "No active enrollment found" };

  const transportHead = await prisma.feeHead.findFirst({
    where: { tenantId, name: { contains: "transport", mode: "insensitive" }, isDeleted: false },
  });

  if (!transportHead) return { success: true, message: "No transport head found" };

  // Find pending fees with transport items
  const pendingFees = await prisma.studentFee.findMany({
    where: {
      enrollmentId: enrollment.id,
      tenantId,
      isDeleted: false,
      status: { in: ["PENDING"] }, // Only remove from fully PENDING (not PARTIAL — already collecting)
    },
    include: { items: { where: { feeHeadId: transportHead.id } } },
  });

  let removed = 0;
  for (const fee of pendingFees) {
    for (const item of fee.items) {
      // Remove the transport item
      await db.studentFeeItem.delete({ where: { id: item.id } });

      // Update StudentFee totals
      await db.studentFee.update({
        where: { id: fee.id },
        data: {
          totalAmount: { decrement: item.amount },
          netAmount: { decrement: item.amount },
          balanceAmount: { decrement: item.amount },
        },
      });

      removed++;
    }
  }

  return { success: true, message: `Transport fee removed from ${removed} pending installments`, removed };
};

// ═══════════════════════════════════════════════════════════════════════════
// ADD HOSTEL FEE — Called when HostelAllocation is created
// ═══════════════════════════════════════════════════════════════════════════

export const addHostelFeeToStudent = async (
  studentId: string,
  tenantId: string,
  monthlyFee: number,
  hostelName: string | undefined,
  academicYearId: string,
  db: any = prisma
) => {
  if (!academicYearId) return { success: false, message: "Academic year is required" };
  if (monthlyFee <= 0) return { success: true, message: "No hostel fee to add" };

  const enrollment = await db.enrollment.findFirst({
    where: { studentId, tenantId, academicYearId, isDeleted: false },
  });

  if (!enrollment) return { success: false, message: "No enrollment found in selected academic year" };

  const hostelHead = await findOrCreateFeeHead(tenantId, "Hostel Fee", {
    code: "HST",
    category: "Hostel",
    sourceModule: "Hostel",
  }, db);

  const pendingFees = await db.studentFee.findMany({
    where: {
      enrollmentId: enrollment.id,
      tenantId,
      isDeleted: false,
      status: { in: ["PENDING", "PARTIAL"] },
    },
    orderBy: { installmentNo: "asc" },
  });

  if (pendingFees.length === 0) {
    return { success: true, message: "No pending installments — hostel fee will be added when fees are assigned", pending: true };
  }

  let added = 0;
  for (const fee of pendingFees) {
    const existing = await db.studentFeeItem.findFirst({
      where: { studentFeeId: fee.id, feeHeadId: hostelHead.id },
    });

    if (existing) continue;

    await db.studentFeeItem.create({
      data: {
        studentFeeId: fee.id,
        feeHeadId: hostelHead.id,
        name: hostelName ? `Hostel Fee (${hostelName})` : "Hostel Fee",
        amount: monthlyFee,
        frequency: "PER_INSTALLMENT",
      },
    });

    await prisma.studentFee.update({
      where: { id: fee.id },
      data: {
        totalAmount: { increment: monthlyFee },
        netAmount: { increment: monthlyFee },
        balanceAmount: { increment: monthlyFee },
      },
    });

    added++;
  }

  return { success: true, message: `Hostel fee ₹${monthlyFee}/month added to ${added} installments`, added };
};

// ═══════════════════════════════════════════════════════════════════════════
// REMOVE HOSTEL FEE — Called when HostelAllocation is ended/vacated
// ═══════════════════════════════════════════════════════════════════════════

export const removeHostelFeeFromStudent = async (
  studentId: string,
  tenantId: string,
  academicYearId: string,
  db: any = prisma
) => {
  if (!academicYearId) return { success: false, message: "Academic year is required" };
  const enrollment = await db.enrollment.findFirst({
    where: { studentId, tenantId, academicYearId, isDeleted: false },
  });

  if (!enrollment) return { success: false, message: "No enrollment found in selected academic year" };

  const hostelHead = await db.feeHead.findFirst({
    where: { tenantId, name: { contains: "hostel", mode: "insensitive" }, isDeleted: false },
  });

  if (!hostelHead) return { success: true, message: "No hostel head found" };

  const pendingFees = await prisma.studentFee.findMany({
    where: {
      enrollmentId: enrollment.id,
      tenantId,
      isDeleted: false,
      status: { in: ["PENDING"] },
    },
    include: { items: { where: { feeHeadId: hostelHead.id } } },
  });

  let removed = 0;
  for (const fee of pendingFees) {
    for (const item of fee.items) {
      await prisma.studentFeeItem.delete({ where: { id: item.id } });
      await prisma.studentFee.update({
        where: { id: fee.id },
        data: {
          totalAmount: { decrement: item.amount },
          netAmount: { decrement: item.amount },
          balanceAmount: { decrement: item.amount },
        },
      });
      removed++;
    }
  }

  return { success: true, message: `Hostel fee removed from ${removed} pending installments`, removed };
};

// ═══════════════════════════════════════════════════════════════════════════
// GENERIC: Add any module fee to student
// ═══════════════════════════════════════════════════════════════════════════

export const addModuleFeeToStudent = async (
  studentId: string,
  tenantId: string,
  feeHeadName: string,
  amount: number,
  options?: { category?: string; sourceModule?: string; frequency?: string; oneTimeOnly?: boolean }
) => {
  if (amount <= 0) return { success: true, message: "No fee to add" };

  const enrollment = await prisma.enrollment.findFirst({
    where: { studentId, tenantId, isDeleted: false, status: "active" },
  });

  if (!enrollment) return { success: false, message: "No active enrollment found" };

  const head = await findOrCreateFeeHead(tenantId, feeHeadName, {
    category: options?.category || "Miscellaneous",
    sourceModule: options?.sourceModule || "Manual",
  });

  const pendingFees = await prisma.studentFee.findMany({
    where: {
      enrollmentId: enrollment.id,
      tenantId,
      isDeleted: false,
      status: { in: ["PENDING", "PARTIAL"] },
    },
    orderBy: { installmentNo: "asc" },
  });

  if (pendingFees.length === 0) {
    return { success: true, message: "No pending installments", pending: true };
  }

  // One-time: only add to first pending installment
  const feesToUpdate = options?.oneTimeOnly ? [pendingFees[0]] : pendingFees;

  let added = 0;
  for (const fee of feesToUpdate) {
    const existing = await prisma.studentFeeItem.findFirst({
      where: { studentFeeId: fee.id, feeHeadId: head.id },
    });
    if (existing) continue;

    await prisma.studentFeeItem.create({
      data: {
        studentFeeId: fee.id,
        feeHeadId: head.id,
        name: feeHeadName,
        amount,
        frequency: options?.frequency || "PER_INSTALLMENT",
      },
    });

    await prisma.studentFee.update({
      where: { id: fee.id },
      data: {
        totalAmount: { increment: amount },
        netAmount: { increment: amount },
        balanceAmount: { increment: amount },
      },
    });
    added++;
  }

  return { success: true, message: `${feeHeadName} ₹${amount} added to ${added} installments`, added };
};


// ═══════════════════════════════════════════════════════════════════════════
// SYNC TRANSPORT FEE — month-range aware (Transport module ka main connector)
// ═══════════════════════════════════════════════════════════════════════════
/**
 * Transport assignment ke hisaab se student ki fee installments ko sync karta hai:
 *  • startDate se endDate (ya session end) tak ke har UNPAID mahine me
 *    "Transport Fee (Route)" item jodta / amount update karta hai
 *  • range ke bahar wale mahino (ya transport band hone par aage ke mahino) se hata deta hai
 *  • PAID mahine kabhi nahi badalta; jama ho chuke amount se kam nahi karta (locked)
 * Baar-baar chalane par safe hai (idempotent).
 */
const monthStart = (d: Date) => new Date(d.getFullYear(), d.getMonth(), 1);
const monthEnd = (d: Date) => new Date(d.getFullYear(), d.getMonth() + 1, 0, 23, 59, 59, 999);
const r2 = (n: number) => Math.round(n * 100) / 100;
const feeStatusFor = (paid: number, balance: number, current: string) => {
  if (balance <= 0.001 && paid > 0) return "PAID";
  if (paid > 0) return "PARTIAL";
  return current === "OVERDUE" ? "OVERDUE" : "PENDING";
};

const findTransportEnrollment = async (studentId: string, tenantId: string, academicYearId: string, db: any = prisma) => {
  if (!academicYearId) throw new Error("Academic year is required for transport fee integration");
  return db.enrollment.findFirst({
    where: { studentId, tenantId, academicYearId, isDeleted: false },
  });
};

export const syncTransportFee = async (params: {
  studentId: string;
  tenantId: string;
  academicYearId?: string | null;
  monthlyFee: number;
  routeName?: string | null;
  startDate?: Date | string | null;
  endDate?: Date | string | null;
  active: boolean;
}, db: any = prisma) => {
  const { studentId, tenantId } = params;
  const result = { success: true, enrollmentId: "" as string, added: 0, updated: 0, removed: 0, locked: 0, months: [] as string[], message: "" };
  if (!params.academicYearId) {
    return { ...result, success: false, message: "Academic year is required — transport fee was not synchronized" };
  }

  const enrollment = await findTransportEnrollment(studentId, tenantId, params.academicYearId, db);
  if (!enrollment) {
    return { ...result, success: false, message: "Student enrollment not found — transport was not added to fee" };
  }
  result.enrollmentId = enrollment.id;

  const head = await findOrCreateFeeHead(tenantId, "Transport Fee", { code: "TRN", category: "Transport", sourceModule: "Transport" }, db);
  const fees = await db.studentFee.findMany({
    where: { enrollmentId: enrollment.id, tenantId, isDeleted: false },
    include: { items: true },
    orderBy: [{ dueDate: "asc" }, { installmentNo: "asc" }],
  });

  if (fees.length === 0) {
    return { ...result, message: "No fee assigned yet — transport will be added automatically once fee is assigned" };
  }

  const from = params.startDate ? monthStart(new Date(params.startDate)) : null;
  const to = params.endDate ? monthEnd(new Date(params.endDate)) : null;
  const amount = Math.max(0, Number(params.monthlyFee) || 0);
  const itemName = params.routeName ? `Transport Fee (${params.routeName})` : "Transport Fee";
  const isTransportItem = (it: any) => it.feeHeadId === head.id || /^transport fee/i.test(it.name || "");
  const label = (d: Date) => d.toLocaleDateString("en-IN", { month: "short", year: "numeric" });

  for (const fee of fees) {
    const due = new Date(fee.dueDate);
    const existing = (fee.items || []).filter(isTransportItem);
    const currentAmt = existing.reduce((s: number, i: any) => s + (i.amount || 0), 0);
    const inRange = params.active && amount > 0 && (!from || due >= from) && (!to || due <= to);
    const target = inRange ? amount : 0;
    const delta = r2(target - currentAmt);
    // Transport item par diya concession: amount ghatne par utna hi rahe, hatane par khatam
    const oldConc = existing.reduce((s: number, i: any) => s + (i.concession || 0), 0);
    const newConc = target > 0 ? Math.min(oldConc, target) : 0;
    const concDelta = r2(newConc - oldConc);
    const netDelta = r2(delta - concDelta);

    if (fee.status === "PAID") {
      if (Math.abs(delta) >= 0.001) result.locked++;
      else if (inRange) result.months.push(label(due));
      continue;
    }
    if (target === 0 && existing.length === 0) continue;
    if (target > 0 && existing.length === 1 && Math.abs(delta) < 0.001) {
      if (existing[0].name !== itemName) {
        await db.studentFeeItem.update({ where: { id: existing[0].id }, data: { name: itemName } });
      }
      result.months.push(label(due));
      continue;
    }
    // Jama ho chuke paise se kam nahi kar sakte
    if (netDelta < 0 && fee.balanceAmount + netDelta < -0.001) {
      result.locked++;
      continue;
    }

    if (target > 0) {
      if (existing.length > 0) {
        await db.studentFeeItem.update({ where: { id: existing[0].id }, data: { amount: target, name: itemName, feeHeadId: head.id, concession: newConc } as any });
        for (const extra of existing.slice(1)) await db.studentFeeItem.delete({ where: { id: extra.id } });
        result.updated++;
      } else {
        await db.studentFeeItem.create({
          data: { studentFeeId: fee.id, feeHeadId: head.id, name: itemName, amount: target, frequency: "PER_INSTALLMENT" },
        });
        result.added++;
      }
      result.months.push(label(due));
    } else {
      for (const it of existing) await db.studentFeeItem.delete({ where: { id: it.id } });
      result.removed++;
    }

    if (Math.abs(delta) >= 0.001 || Math.abs(concDelta) >= 0.001) {
      const balanceAmount = r2(Math.max(0, fee.balanceAmount + netDelta));
      await db.studentFee.updateMany({
        where: { id: fee.id, tenantId },
        data: {
          totalAmount: r2(fee.totalAmount + delta),
          discountAmount: r2(Math.max(0, (fee.discountAmount || 0) + concDelta)),
          netAmount: r2(fee.netAmount + netDelta),
          balanceAmount,
          status: feeStatusFor(fee.paidAmount || 0, balanceAmount, fee.status) as any,
        },
      });
    }
  }

  const parts: string[] = [];
  if (result.added) parts.push(`added to ${result.added} month(s)`);
  if (result.updated) parts.push(`updated in ${result.updated} month(s)`);
  if (result.removed) parts.push(`removed from ${result.removed} month(s)`);
  if (result.locked) parts.push(`${result.locked} paid/partial month(s) not changed`);
  result.message = parts.length
    ? `Transport fee ₹${amount}/month: ${parts.join(", ")}`
    : "Fee is already correct — no change";
  return result;
};

// ═══════════════════════════════════════════════════════════════════════════
// TRANSPORT FEE STATUS — kis mahine me kitna transport fee juda hai
// ═══════════════════════════════════════════════════════════════════════════
export const getTransportFeeStatus = async (studentId: string, tenantId: string, academicYearId: string) => {
  if (!academicYearId) throw new Error("Academic year is required for transport fee status");
  const enrollment = await findTransportEnrollment(studentId, tenantId, academicYearId);
  if (!enrollment) return { enrollmentId: null, months: [], totalTransport: 0 };
  const fees = await prisma.studentFee.findMany({
    where: { enrollmentId: enrollment.id, tenantId, isDeleted: false },
    include: { items: true },
    orderBy: [{ dueDate: "asc" }, { installmentNo: "asc" }],
  });
  const months = fees.map((f: any) => {
    const t = (f.items || []).filter((i: any) => /^transport fee/i.test(i.name || "")).reduce((s: number, i: any) => s + (i.amount || 0), 0);
    return {
      studentFeeId: f.id,
      month: new Date(f.dueDate).toLocaleDateString("en-IN", { month: "short", year: "numeric" }),
      dueDate: f.dueDate,
      transport: t,
      netAmount: f.netAmount,
      paidAmount: f.paidAmount,
      balanceAmount: f.balanceAmount,
      status: f.status,
    };
  });
  return { enrollmentId: enrollment.id, months, totalTransport: months.reduce((s, m) => s + m.transport, 0) };
};
