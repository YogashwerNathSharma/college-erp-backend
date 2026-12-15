
/**
 * ═══════════════════════════════════════════════════════════════════════
 * FEE COLLECTION SERVICE — Complete Overhaul
 * ═══════════════════════════════════════════════════════════════════════
 *
 * Changes from original:
 * 1. assignFeesToStudent: Respects FeeStructureItem.frequency (ONE_TIME vs PER_INSTALLMENT)
 * 2. Transport fee auto-link from TransportAssignment
 * 3. Hostel fee auto-link from HostelAllocation
 * 4. NEW: Creates StudentFeeItem records for per-student fee head breakdown
 * 5. collectPayment: Returns month coverage info + uses StudentFeeItem for receipt
 * 6. getDailyCollection: Includes monthsCovered per payment for receipt printing
 * 7. getStudentFees: Includes items relation for frontend display
 *
 * CRITICAL Prisma rules followed:
 * - Enrollment status is lowercase: status: "active"
 * - No { not: null } in where clauses — filter nulls in JS
 * - No both select and include on same level
 * - Event model does NOT have isDeleted field
 */

import prisma from "../../utils/prisma";
import { createHash } from "crypto";
import { syncTransportFee } from "./feeIntegration.service";


/**
 * Executes a payment operation once per tenant-scoped client key.
 * The request record is created before financial writes; duplicate requests
 * replay the stored response, while a different payload on the same key is rejected.
 */
const executeIdempotentPayment = async (
  tenantId: string,
  idempotencyKey: string | undefined,
  payload: Record<string, unknown>,
  operation: () => Promise<any>
) => {
  if (!idempotencyKey) return operation(); // Backward-compatible; callers should always send a key.
  const key = String(idempotencyKey).trim();
  if (key.length < 8 || key.length > 128) {
    throw new Error("Idempotency-Key must contain between 8 and 128 characters");
  }
  const requestHash = createHash("sha256").update(JSON.stringify(payload)).digest("hex");
  let claim: any;
  try {
    claim = await prisma.paymentRequest.create({
      data: { tenantId, idempotencyKey: key, requestHash, status: "PROCESSING" },
    });
  } catch (error: any) {
    if (error?.code !== "P2002") throw error;
    const existing = await prisma.paymentRequest.findUnique({
      where: { tenantId_idempotencyKey: { tenantId, idempotencyKey: key } },
    });
    if (!existing) throw new Error("Payment request is being processed. Retry with the same idempotency key.");
    if (existing.requestHash !== requestHash) {
      throw new Error("This Idempotency-Key was already used with different payment details");
    }
    if (existing.status === "COMPLETED" && existing.response) return existing.response;
    throw new Error("This payment request is already processing. Retry shortly with the same idempotency key.");
  }

  try {
    const response = await operation();
    await prisma.paymentRequest.update({
      where: { id: claim.id },
      data: { status: "COMPLETED", response: JSON.parse(JSON.stringify(response)) },
    });
    return response;
  } catch (error) {
    await prisma.paymentRequest.deleteMany({
      where: { id: claim.id, status: "PROCESSING" },
    });
    throw error;
  }
};

// ═══════════════════════════════════════════════════════════════════════
// TYPES & INTERFACES
// ═══════════════════════════════════════════════════════════════════════

interface MonthCoverage {
  paidFromMonth: string | null; // e.g., "April 2026"
  paidToMonth: string | null; // e.g., "June 2026"
  partialMonth: string | null; // partially paid current month
  pendingFromMonth: string | null; // next unpaid month
  totalMonthsPaid: number;
  monthlyRate: number; // recurring fee per month equivalent
  totalRecurringPerInstallment: number;
  totalOneTimeCharges: number;
}

interface MonthsCoveredShort {
  from: string | null;
  to: string | null;
  total: number;
}

// ═══════════════════════════════════════════════════════════════════════
// HELPER: Month name formatter
// ═══════════════════════════════════════════════════════════════════════

const MONTH_NAMES = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
];

/**
 * Converts a Date to "Month YYYY" string
 */
const formatMonthYear = (date: Date): string => {
  return `${MONTH_NAMES[date.getMonth()]} ${date.getFullYear()}`;
};

/**
 * Gets the month offset from academic year start date
 * e.g., if academic year starts April 2026, installment #1 = April 2026, #2 = May 2026, etc.
 */
const getMonthForInstallment = (
  academicYearStart: Date,
  installmentNo: number,
  installmentType: string,
  totalInstallments: number
): string => {
  const startDate = new Date(academicYearStart);

  // Calculate how many months each installment covers
  let monthsPerInstallment = 1;
  switch (installmentType) {
    case "MONTHLY":
      monthsPerInstallment = 1;
      break;
    case "QUARTERLY":
      monthsPerInstallment = 3;
      break;
    case "HALF_YEARLY":
      monthsPerInstallment = 6;
      break;
    case "YEARLY":
      monthsPerInstallment = 12;
      break;
    default:
      // For CUSTOM or ONE_TIME, estimate from totalInstallments
      monthsPerInstallment = Math.max(1, Math.floor(12 / totalInstallments));
  }

  // installment #1 covers the first month(s), so offset = (installmentNo - 1) * monthsPerInstallment
  const monthOffset = (installmentNo - 1) * monthsPerInstallment;
  const targetDate = new Date(startDate);
  targetDate.setMonth(targetDate.getMonth() + monthOffset);

  return formatMonthYear(targetDate);
};

// ═══════════════════════════════════════════════════════════════════════
// RECEIPT NUMBER GENERATOR
// ═══════════════════════════════════════════════════════════════════════

/**
 * Generate auto-increment receipt number per tenant: RCP/YYYY/XXXXX
 */
export const generateReceiptNo = async (tenantId: string): Promise<string> => {
  if (!tenantId) throw new Error("Tenant is required to generate a receipt number");

  const year = new Date().getFullYear();
  const prefix = `RCP/${year}/`;
  const counterWhere = { tenantId_year: { tenantId, year } };

  // Bootstrap the counter from legacy receipts exactly once. The unique
  // tenant+year index resolves concurrent first-time initialization; a loser
  // retries and increments the winner's counter.
  for (let attempt = 0; attempt < 4; attempt++) {
    const current = await prisma.receiptCounter.findUnique({
      where: counterWhere,
      select: { id: true, lastNumber: true },
    });

    if (current) {
      const updated = await prisma.receiptCounter.update({
        where: { id: current.id },
        data: { lastNumber: { increment: 1 } },
        select: { lastNumber: true },
      });
      return `${prefix}${String(updated.lastNumber).padStart(5, "0")}`;
    }

    const legacyReceipts = await prisma.payment.findMany({
      where: { tenantId, receiptNo: { startsWith: prefix } },
      select: { receiptNo: true },
    });
    const highestLegacyNumber = legacyReceipts.reduce((highest: number, payment: { receiptNo: string }) => {
      const sequence = Number(payment.receiptNo.split("/")[2]?.split("-")[0]);
      return Number.isSafeInteger(sequence) ? Math.max(highest, sequence) : highest;
    }, 0);

    try {
      const initialized = await prisma.receiptCounter.create({
        data: { tenantId, year, lastNumber: highestLegacyNumber + 1 },
        select: { lastNumber: true },
      });
      return `${prefix}${String(initialized.lastNumber).padStart(5, "0")}`;
    } catch (error: any) {
      // Another request may have initialized the same tenant/year counter.
      if (error?.code !== "P2002" && error?.code !== "P2034") throw error;
    }
  }

  throw new Error("Could not allocate a unique receipt number. Please retry.");
};

// ═══════════════════════════════════════════════════════════════════════
// ASSIGN FEES TO STUDENT — Fixed with frequency awareness + transport + hostel + StudentFeeItem
// ═══════════════════════════════════════════════════════════════════════

/**
 * Assigns fees to a single student based on their class's FeeStructure.
 *
 * KEY LOGIC:
 * - FeeStructureItem with frequency="PER_INSTALLMENT" (tuition, transport) → added to EVERY installment
 * - FeeStructureItem with frequency="ONE_TIME" (exam fee, admission, ID card, belt/tie) → added ONLY to installment #1
 *
 * After creating base installments, checks for TransportAssignment and HostelAllocation
 * and adds transport/hostel fee items to each recurring installment.
 *
 * NEW: Creates StudentFeeItem records for per-student fee head breakdown.
 */
export const assignFeesToStudent = async (
  enrollmentId: string,
  tenantId: string,
  selectedItems?: Array<{
    feeHeadId: string;
    amount: number;
    feeHeadName?: string;
    frequency?: string;
  }>
) => {
  // 1. Validate enrollment exists
  const enrollment = await prisma.enrollment.findFirst({
    where: { id: enrollmentId, tenantId, isDeleted: false },
    include: { academicYear: true },
  });

  if (!enrollment) throw new Error("Enrollment not found");

  // 2. Check if fees already assigned (prevent duplicates)
  const existingFees = await prisma.studentFee.findFirst({
    where: { enrollmentId, tenantId, isDeleted: false, enrollment: { tenantId, academicYearId: enrollment.academicYearId, isDeleted: false } },
  });

  if (existingFees) throw new Error("Fees already assigned for this enrollment");

  // 3. Get fee structures for this class + academic year (with items + feeHead details)
  const feeStructures = await prisma.feeStructure.findMany({
    where: {
      tenantId,
      classId: enrollment.classId,
      academicYearId: enrollment.academicYearId,
      isDeleted: false,
    },
    include: {
      items: {
        include: {
          feeHead: true,
        },
      },
    },
  });

  if (feeStructures.length === 0) {
    throw new Error("No fee structure found for this class");
  }

  // 4. Check for transport assignment for this student
  //    TransportAssignment.studentId is a plain String (not ObjectId relation)
  //    It stores the student's ID as string
  const transportAssignment = await prisma.transportAssignment.findFirst({
    where: {
      studentId: enrollment.studentId,
      tenantId,
      academicYearId: enrollment.academicYearId,
      status: "ACTIVE",
      isDeleted: false,
    },
  });

  // Transport ab fee assign hone ke BAAD syncTransportFee() se judta hai (start/end month ke hisaab se)
  const transportMonthlyFee = 0;
  const assignedTransportFee = transportAssignment?.monthlyFee || 0;

  // 5. Check for hostel allocation for this student
  let hostelMonthlyFee = 0;
  try {
    const hostelAllocation = await prisma.hostelAllocation.findFirst({
      where: {
        studentId: enrollment.studentId,
        tenantId,
        academicYearId: enrollment.academicYearId,
        status: "ACTIVE",
      },
      include: {
        room: true,
      },
    });
    // Use room's monthly fee if available, otherwise use a default
    if (hostelAllocation) {
      hostelMonthlyFee = (hostelAllocation.room as any)?.monthlyFee || (hostelAllocation.room as any)?.rentPerBed || 0;
    }
  } catch {
    // HostelAllocation model might not have all expected fields — safe to skip
    hostelMonthlyFee = 0;
  }

  const academicYearStart = new Date(enrollment.academicYear.startDate);
  const studentFees: any[] = [];

  // 6. Process each fee structure
  for (const structure of feeStructures) {
    const totalInstallments = structure.totalInstallments || 1;
    const dueDay = structure.dueDay || 10;

    // Separate items by frequency
    const recurringItems = structure.items.filter(
      (item) => item.frequency === "PER_INSTALLMENT"
    );
    const oneTimeItems = structure.items.filter(
      (item) => item.frequency === "ONE_TIME"
    );

    // Calculate amounts
    const recurringTotal = recurringItems.reduce((sum, item) => sum + item.amount, 0);
    const oneTimeTotal = oneTimeItems.reduce((sum, item) => sum + item.amount, 0);

    // 7. Create installments
    for (let i = 1; i <= totalInstallments; i++) {
      // Calculate due date for this installment
      const dueDate = new Date(academicYearStart);
      dueDate.setMonth(dueDate.getMonth() + (i - 1));
      dueDate.setDate(dueDay);

      // Base amount = recurring items (every installment)
      let installmentAmount = recurringTotal;

      // ONE_TIME items only go into installment #1
      if (i === 1) {
        installmentAmount += oneTimeTotal;
      }

      // Add transport fee to EVERY recurring installment (not one-time only)
      // Transport is inherently a monthly/per-installment charge
      if (transportMonthlyFee > 0) {
        installmentAmount += transportMonthlyFee;
      }

      // Add hostel fee to EVERY recurring installment
      if (hostelMonthlyFee > 0) {
        installmentAmount += hostelMonthlyFee;
      }

      studentFees.push({
        tenantId,
        enrollmentId,
        feeStructureId: structure.id,
        totalAmount: installmentAmount,
        discountAmount: 0,
        fineAmount: 0,
        netAmount: installmentAmount,
        paidAmount: 0,
        balanceAmount: installmentAmount,
        installmentNo: i,
        dueDate,
        status: "PENDING",
        // Metadata for StudentFeeItem creation (not stored in DB directly)
        _structureId: structure.id,
        _installmentNo: i,
      });
    }
  }

  // Persist installments and their itemized breakdown atomically. A failure in
  // item creation must roll back the StudentFee records as well.
  const assignmentWrite = await prisma.$transaction(async (tx) => {
    // Remove metadata fields before creating
    const dbData = studentFees.map(({ _structureId, _installmentNo, ...rest }) => rest);
    const created = await tx.studentFee.createMany({ data: dbData });
  
    // 9. Create StudentFeeItem records for each installment
    // Fetch the just-created StudentFee records to get their IDs
    const createdStudentFees = await tx.studentFee.findMany({
      where: { enrollmentId, tenantId, isDeleted: false },
      orderBy: [{ feeStructureId: "asc" }, { installmentNo: "asc" }],
    });
  
    // Build StudentFeeItem records
    const studentFeeItems: any[] = [];
  
    for (const studentFee of createdStudentFees) {
      // Find the matching fee structure
      const structure = feeStructures.find((s) => s.id === studentFee.feeStructureId);
      if (!structure) continue;
  
      const recurringItems = structure.items.filter(
        (item) => item.frequency === "PER_INSTALLMENT"
      );
      const oneTimeItems = structure.items.filter(
        (item) => item.frequency === "ONE_TIME"
      );
  
      // Add PER_INSTALLMENT items to EVERY installment
      for (const item of recurringItems) {
        studentFeeItems.push({
          studentFeeId: studentFee.id,
          feeHeadId: item.feeHeadId,
          name: item.feeHead.name,
          amount: item.amount,
          frequency: "PER_INSTALLMENT",
        });
      }
  
      // Add ONE_TIME items ONLY to installment #1
      if (studentFee.installmentNo === 1) {
        for (const item of oneTimeItems) {
          studentFeeItems.push({
            studentFeeId: studentFee.id,
            feeHeadId: item.feeHeadId,
            name: item.feeHead.name,
            amount: item.amount,
            frequency: "ONE_TIME",
          });
        }
      }
  
      // Add transport fee item if applicable
      if (transportMonthlyFee > 0) {
        // Try to find a "Transport" fee head; create item with feeHeadId from structure or use a lookup
        let transportFeeHeadId: string | null = null;
        try {
          const transportHead = await tx.feeHead.findFirst({
            where: {
              tenantId,
              name: { contains: "transport", mode: "insensitive" },
              isDeleted: false,
            },
          });
          transportFeeHeadId = transportHead?.id || null;
        } catch {
          transportFeeHeadId = null;
        }
  
        if (transportFeeHeadId) {
          studentFeeItems.push({
            studentFeeId: studentFee.id,
            feeHeadId: transportFeeHeadId,
            name: "Transport Fee",
            amount: transportMonthlyFee,
            frequency: "PER_INSTALLMENT",
          });
        }
      }
  
      // Add hostel fee item if applicable
      if (hostelMonthlyFee > 0) {
        let hostelFeeHeadId: string | null = null;
        try {
          const hostelHead = await tx.feeHead.findFirst({
            where: {
              tenantId,
              name: { contains: "hostel", mode: "insensitive" },
              isDeleted: false,
            },
          });
          hostelFeeHeadId = hostelHead?.id || null;
        } catch {
          hostelFeeHeadId = null;
        }
  
        if (hostelFeeHeadId) {
          studentFeeItems.push({
            studentFeeId: studentFee.id,
            feeHeadId: hostelFeeHeadId,
            name: "Hostel Fee",
            amount: hostelMonthlyFee,
            frequency: "PER_INSTALLMENT",
          });
        }
      }
    }
  
    // Bulk create StudentFeeItem records
    if (studentFeeItems.length > 0) {
      await tx.studentFeeItem.createMany({ data: studentFeeItems });
    }
  
  
    return { created, studentFeeItems };
  });
  const { created, studentFeeItems } = assignmentWrite;

  // Transport module se fee jodo (sirf assignment ke start–end mahino me)
  let transportSync: any = null;
  if (transportAssignment && assignedTransportFee > 0) {
    try {
      const tRoute = await prisma.route.findFirst({ where: { id: transportAssignment.routeId }, select: { name: true } });
      transportSync = await syncTransportFee({
        studentId: enrollment.studentId,
        tenantId,
        academicYearId: enrollment.academicYearId,
        monthlyFee: assignedTransportFee,
        routeName: tRoute?.name || "",
        startDate: transportAssignment.startDate,
        endDate: transportAssignment.endDate,
        active: true,
      });
    } catch (err: any) {
      transportSync = { success: false, message: err?.message || "Transport fee sync failed" };
    }
  }

  const warnings = transportSync && transportSync.success === false
    ? [transportSync.message || "Transport fee sync failed"]
    : [];

  return {
    message: warnings.length
      ? `${created.count} fee installments created; transport synchronization needs attention`
      : `${created.count} fee installments assigned successfully`,
    complete: warnings.length === 0,
    warnings,
    count: created.count,
    itemsCreated: studentFeeItems.length,
    breakdown: {
      transportFeeIncluded: !!transportSync && (transportSync.added || 0) > 0,
      transportMonthlyFee: assignedTransportFee,
      transportSync,
      hostelFeeIncluded: hostelMonthlyFee > 0,
      hostelMonthlyFee,
      structures: feeStructures.map((s) => ({
        name: s.name,
        totalInstallments: s.totalInstallments,
        recurringItems: s.items
          .filter((i) => i.frequency === "PER_INSTALLMENT")
          .map((i) => ({ name: i.feeHead.name, amount: i.amount })),
        oneTimeItems: s.items
          .filter((i) => i.frequency === "ONE_TIME")
          .map((i) => ({ name: i.feeHead.name, amount: i.amount })),
      })),
    },
  };
};

// ═══════════════════════════════════════════════════════════════════════
// BULK ASSIGN FEES TO CLASS
// ═══════════════════════════════════════════════════════════════════════

/**
 * Bulk assign fees to ALL active students in a class.
 * Iterates enrollments and calls assignFeesToStudent for each.
 */
export const assignFeesToClass = async (
  classId: string,
  academicYearId: string,
  tenantId: string
) => {
  const enrollments = await prisma.enrollment.findMany({
    where: {
      classId,
      academicYearId,
      tenantId,
      status: "active", // lowercase per Prisma rules
      isDeleted: false,
    },
    select: { id: true },
  });

  if (enrollments.length === 0) {
    throw new Error("No active enrollments found for this class");
  }

  let successCount = 0;
  let skipCount = 0;
  const errors: string[] = [];

  for (const enrollment of enrollments) {
    try {
      await assignFeesToStudent(enrollment.id, tenantId);
      successCount++;
    } catch (error: any) {
      if (error.message === "Fees already assigned for this enrollment") {
        skipCount++;
      } else {
        errors.push(`Enrollment ${enrollment.id}: ${error.message}`);
      }
    }
  }

  return {
    message: `Fees assigned to ${successCount} students. Skipped: ${skipCount}. Errors: ${errors.length}`,
    successCount,
    skipCount,
    errors,
    totalEnrollments: enrollments.length,
  };
};

// ═══════════════════════════════════════════════════════════════════════
// MONTH CALCULATION ENGINE
// ═══════════════════════════════════════════════════════════════════════

/**
 * Calculates months covered by fee payments for a given enrollment.
 *
 * Logic:
 * - Gets all StudentFees for this enrollment, ordered by installmentNo
 * - Identifies recurring fee items (PER_INSTALLMENT) to determine monthly rate
 * - Based on payment status of each installment, calculates:
 *   - paidFromMonth: first month covered (typically academic year start)
 *   - paidToMonth: last month fully paid
 *   - partialMonth: if current installment is partially paid
 *   - pendingFromMonth: next month needing payment
 *   - totalMonthsPaid: total count of fully paid months
 *
 * Edge cases handled:
 * - Partial payments (PARTIAL status)
 * - Zero balance / fully paid
 * - No fees assigned
 * - Overpayment (capped to available installments)
 */
export const calculateMonthsCovered = async (
  enrollmentId: string,
  tenantId: string
): Promise<MonthCoverage> => {
  // Get all StudentFees for this enrollment with their fee structure details
  const studentFees = await prisma.studentFee.findMany({
    where: { enrollmentId, tenantId, isDeleted: false },
    include: {
      feeStructure: {
        include: {
          items: {
            include: { feeHead: true },
          },
          academicYear: true,
        },
      },
    },
    orderBy: [{ feeStructureId: "asc" }, { installmentNo: "asc" }],
  });

  // Default return for no fees
  if (studentFees.length === 0) {
    return {
      paidFromMonth: null,
      paidToMonth: null,
      partialMonth: null,
      pendingFromMonth: null,
      totalMonthsPaid: 0,
      monthlyRate: 0,
      totalRecurringPerInstallment: 0,
      totalOneTimeCharges: 0,
    };
  }

  // Get the first fee structure to determine academic year start and installment type
  const firstFee = studentFees[0];
  const academicYearStart = new Date(firstFee.feeStructure.academicYear.startDate);
  const installmentType = firstFee.feeStructure.installmentType;
  const totalInstallments = firstFee.feeStructure.totalInstallments || 1;

  // Calculate recurring and one-time amounts from the structure items
  const recurringItems = firstFee.feeStructure.items.filter(
    (item) => item.frequency === "PER_INSTALLMENT"
  );
  const oneTimeItems = firstFee.feeStructure.items.filter(
    (item) => item.frequency === "ONE_TIME"
  );

  const totalRecurringPerInstallment = recurringItems.reduce(
    (sum, item) => sum + item.amount, 0
  );
  const totalOneTimeCharges = oneTimeItems.reduce(
    (sum, item) => sum + item.amount, 0
  );

  // Check if transport fee was included (compare installment #2 vs structure recurring total)
  // Transport fee = actual installment amount (for inst #2+) - recurring items total
  // For installment #1: amount = recurring + one-time + transport
  // For installment #2+: amount = recurring + transport
  let transportFeePerInstallment = 0;
  if (studentFees.length >= 2) {
    // Installment #2 should be: recurringTotal + transportFee
    const inst2 = studentFees.find((f) => f.installmentNo === 2);
    if (inst2) {
      transportFeePerInstallment = inst2.totalAmount - totalRecurringPerInstallment;
      if (transportFeePerInstallment < 0) transportFeePerInstallment = 0;
    }
  } else if (studentFees.length === 1) {
    // Only 1 installment: can't separate transport from one-time easily
    // Use installment amount - recurring - oneTime
    const singleFee = studentFees[0];
    transportFeePerInstallment =
      singleFee.totalAmount - totalRecurringPerInstallment - totalOneTimeCharges;
    if (transportFeePerInstallment < 0) transportFeePerInstallment = 0;
  }

  // Monthly rate = (recurring items + transport) per installment
  // This represents what is charged each installment for "monthly" services
  const monthlyRate = totalRecurringPerInstallment + transportFeePerInstallment;

  // Calculate months per installment based on installment type
  let monthsPerInstallment = 1;
  switch (installmentType) {
    case "MONTHLY":
      monthsPerInstallment = 1;
      break;
    case "QUARTERLY":
      monthsPerInstallment = 3;
      break;
    case "HALF_YEARLY":
      monthsPerInstallment = 6;
      break;
    case "YEARLY":
      monthsPerInstallment = 12;
      break;
    default:
      monthsPerInstallment = Math.max(1, Math.floor(12 / totalInstallments));
  }

  // Group fees by installment number (in case multiple structures — unlikely but safe)
  // We track paid/partial status per installment
  const installmentMap = new Map<number, { totalPaid: number; totalNet: number; status: string }>();

  for (const fee of studentFees) {
    const existing = installmentMap.get(fee.installmentNo);
    if (existing) {
      existing.totalPaid += fee.paidAmount;
      existing.totalNet += fee.netAmount;
      // Composite status: if any is PENDING, it's not fully paid
      if (fee.status === "PENDING" || fee.status === "OVERDUE") {
        existing.status = existing.status === "PAID" ? "PARTIAL" : existing.status;
      }
    } else {
      installmentMap.set(fee.installmentNo, {
        totalPaid: fee.paidAmount,
        totalNet: fee.netAmount,
        status: fee.status,
      });
    }
  }

  // Sort installments by number
  const sortedInstallments = Array.from(installmentMap.entries()).sort(
    ([a], [b]) => a - b
  );

  // Calculate month coverage
  let totalMonthsPaid = 0;
  let lastFullyPaidInstallment = 0;
  let firstPartialInstallment: number | null = null;

  for (const [instNo, data] of sortedInstallments) {
    if (data.status === "PAID") {
      totalMonthsPaid += monthsPerInstallment;
      lastFullyPaidInstallment = instNo;
    } else if (data.status === "PARTIAL") {
      // Partial: calculate fraction of months covered
      if (data.totalNet > 0) {
        // For installment #1 which includes one-time charges:
        // Consider it partially paid towards recurring portion
        const recurringPortion =
          instNo === 1 ? monthlyRate : data.totalNet;

        if (instNo === 1 && data.totalPaid >= totalOneTimeCharges) {
          // One-time charges are covered, check how much of recurring is paid
          const paidTowardsRecurring = data.totalPaid - totalOneTimeCharges;
          if (recurringPortion > 0 && paidTowardsRecurring >= recurringPortion) {
            totalMonthsPaid += monthsPerInstallment;
            lastFullyPaidInstallment = instNo;
          } else {
            firstPartialInstallment = instNo;
          }
        } else if (instNo > 1) {
          // For later installments, partial means not fully covering the month
          firstPartialInstallment = instNo;
        } else {
          firstPartialInstallment = instNo;
        }
      }
      break; // Stop at first partial — subsequent are pending
    } else {
      // PENDING or OVERDUE — stop here
      break;
    }
  }

  // Determine month labels
  let paidFromMonth: string | null = null;
  let paidToMonth: string | null = null;
  let partialMonth: string | null = null;
  let pendingFromMonth: string | null = null;

  if (totalMonthsPaid > 0) {
    paidFromMonth = formatMonthYear(academicYearStart);

    const lastPaidDate = new Date(academicYearStart);
    lastPaidDate.setMonth(
      lastPaidDate.getMonth() + (totalMonthsPaid - 1)
    );
    paidToMonth = formatMonthYear(lastPaidDate);
  }

  if (firstPartialInstallment !== null) {
    const partialDate = new Date(academicYearStart);
    partialDate.setMonth(
      partialDate.getMonth() + ((firstPartialInstallment - 1) * monthsPerInstallment) + totalMonthsPaid
    );
    // Adjust: if totalMonthsPaid already accounts for previous installments
    const partialMonthOffset = totalMonthsPaid; // months already fully paid
    const pDate = new Date(academicYearStart);
    pDate.setMonth(pDate.getMonth() + partialMonthOffset);
    partialMonth = formatMonthYear(pDate);
  }

  // Pending from month = next month after fully paid (or first month if nothing paid)
  const pendingOffset = totalMonthsPaid + (firstPartialInstallment !== null ? 1 : 0);
  if (pendingOffset < totalInstallments * monthsPerInstallment) {
    const pendingDate = new Date(academicYearStart);
    pendingDate.setMonth(pendingDate.getMonth() + pendingOffset);
    pendingFromMonth = formatMonthYear(pendingDate);
  }

  // If nothing paid at all
  if (totalMonthsPaid === 0 && firstPartialInstallment === null) {
    pendingFromMonth = formatMonthYear(academicYearStart);
  }

  return {
    paidFromMonth,
    paidToMonth,
    partialMonth,
    pendingFromMonth,
    totalMonthsPaid,
    monthlyRate,
    totalRecurringPerInstallment,
    totalOneTimeCharges,
  };
};

/**
 * Compact version of month coverage for payment responses
 */
const getMonthsCoveredShort = (coverage: MonthCoverage): MonthsCoveredShort => ({
  from: coverage.paidFromMonth,
  to: coverage.paidToMonth,
  total: coverage.totalMonthsPaid,
});

// ═══════════════════════════════════════════════════════════════════════
// GET STUDENT FEES — With detailed breakdown + StudentFeeItem
// ═══════════════════════════════════════════════════════════════════════

/**
 * Get all fees for a student with payments, discounts, items, and month coverage included.
 * Now includes StudentFeeItem (per-student fee head breakdown) in the response.
 */
export const getStudentFees = async (enrollmentId: string, tenantId: string) => {
  // 3 query ek saath chalti hain (pehle ek ke baad ek — page slow khulta tha)
  const [enrollment, fees, monthCoverage] = await Promise.all([prisma.enrollment.findFirst({
    where: { id: enrollmentId, tenantId, isDeleted: false },
    include: {
      student: {
        select: {
          firstName: true,
          lastName: true,
          admissionNo: true,
          fatherName: true,
          phone: true,
        },
      },
      class: { select: { name: true } },
      section: { select: { name: true } },
    },
  }), prisma.studentFee.findMany({
    where: { enrollmentId, tenantId, isDeleted: false },
    include: {
      payments: {
        where: { isDeleted: false },
        orderBy: { paymentDate: "desc" },
      },
      discounts: {
        include: { feeDiscount: true },
      },
      feeStructure: {
        include: { items: { include: { feeHead: true } } },
      },
      // NEW: Include per-student fee items
      items: {
        include: { feeHead: true },
      },
    },
    orderBy: [{ feeStructureId: "asc" }, { installmentNo: "asc" }],
  }), calculateMonthsCovered(enrollmentId, tenantId)]);

  if (!enrollment) throw new Error("Enrollment not found");

  return {
    student: {
      name: (() => { const fn = enrollment.student.firstName ?? ""; const ln = enrollment.student.lastName ?? ""; return fn.toLowerCase() === ln.toLowerCase() ? fn : `${fn} ${ln}`.trim(); })(),
      admissionNo: enrollment.student.admissionNo,
      fatherName: enrollment.student.fatherName,
      phone: enrollment.student.phone,
      class: enrollment.class.name,
      section: enrollment.section?.name || "",
      rollNumber: enrollment.rollNumber,
      enrollmentId: enrollment.id,
    },
    fees,
    summary: {
      totalAmount: fees.reduce((sum, f) => sum + f.totalAmount, 0),
      totalDiscount: fees.reduce((sum, f) => sum + f.discountAmount, 0),
      totalFine: fees.reduce((sum, f) => sum + f.fineAmount, 0),
      totalNet: fees.reduce((sum, f) => sum + f.netAmount, 0),
      totalPaid: fees.reduce((sum, f) => sum + f.paidAmount, 0),
      totalBalance: fees.reduce((sum, f) => sum + f.balanceAmount, 0),
    },
    monthCoverage,
  };
};

// ═══════════════════════════════════════════════════════════════════════
// FIND STUDENT BY ADMISSION NUMBER
// ═══════════════════════════════════════════════════════════════════════

export const getStudentFeesByAdmissionNo = async (
  admissionNo: string,
  tenantId: string,
  academicYearId?: string
) => {
  const student = await prisma.student.findFirst({
    where: { admissionNo, tenantId, isDeleted: false },
    select: { id: true },
  });

  if (!student) throw new Error("Student not found with this admission number");

  const enrollmentWhere: any = {
    studentId: student.id,
    tenantId,
    status: "active", // lowercase per Prisma rules
    isDeleted: false,
  };
  if (academicYearId) enrollmentWhere.academicYearId = academicYearId;

  const enrollment = await prisma.enrollment.findFirst({
    where: enrollmentWhere,
    orderBy: { createdAt: "desc" },
  });

  if (!enrollment) throw new Error("No active enrollment found for this student");

  return getStudentFees(enrollment.id, tenantId);
};

// ═══════════════════════════════════════════════════════════════════════
// UNIVERSAL SEARCH
// ═══════════════════════════════════════════════════════════════════════

/**
 * Search students by name, admission number, class, or section
 */
export const searchStudents = async (query: string, tenantId: string, academicYearId?: string) => {
  // Try exact admission number match first
  const exactStudent = await prisma.student.findFirst({
    where: { admissionNo: { equals: query, mode: "insensitive" }, tenantId, isDeleted: false },
    select: { id: true },
  });

  if (exactStudent) {
    const enrollment = await prisma.enrollment.findFirst({
      where: { studentId: exactStudent.id, tenantId, isDeleted: false, ...(academicYearId ? { academicYearId } : {}) },
      orderBy: { createdAt: "desc" },
      select: { id: true },
    });
    if (enrollment) return { type: "single", data: await getStudentFees(enrollment.id, tenantId) };
  }

  // Fuzzy search across multiple fields
  const enrollments = await prisma.enrollment.findMany({
    where: {
      tenantId,
      isDeleted: false,
      ...(academicYearId ? { academicYearId } : {}),
      OR: [
        { student: { firstName: { contains: query, mode: "insensitive" } } },
        { student: { lastName: { contains: query, mode: "insensitive" } } },
        { student: { admissionNo: { contains: query, mode: "insensitive" } } },
        { student: { fatherName: { contains: query, mode: "insensitive" } } },
        { class: { name: { contains: query, mode: "insensitive" } } },
        { section: { name: { contains: query, mode: "insensitive" } } },
      ],
    },
    include: {
      student: { select: { firstName: true, lastName: true, admissionNo: true, fatherName: true, phone: true } },
      class: { select: { name: true } },
      section: { select: { name: true } },
    },
    take: 20,
    orderBy: { student: { firstName: "asc" } },
  });

  if (enrollments.length === 0) throw new Error("No students found matching your search");
  if (enrollments.length === 1) return { type: "single", data: await getStudentFees(enrollments[0].id, tenantId) };

  return {
    type: "multiple",
    results: enrollments.map((e) => ({
      enrollmentId: e.id,
      name: (() => { const fn = e.student.firstName ?? ""; const ln = e.student.lastName ?? ""; return fn.toLowerCase() === ln.toLowerCase() ? fn : `${fn} ${ln}`.trim(); })(),
      admissionNo: e.student.admissionNo,
      fatherName: e.student.fatherName,
      phone: e.student.phone,
      className: e.class.name,
      sectionName: e.section.name,
    })),
  };
};

// ═══════════════════════════════════════════════════════════════════════
// COLLECT PAYMENT — Enhanced with month coverage + StudentFeeItem
// ═══════════════════════════════════════════════════════════════════════

/**
 * Collect payment for a student fee installment.
 *
 * After recording payment:
 * - Updates StudentFee amounts and status
 * - Calculates month coverage for the student
 * - Returns month coverage info alongside receipt data
 * - Uses StudentFeeItem (per-student breakdown) for feeItems in response
 *
 * Supports:
 * - Full payment
 * - Partial payment
 * - Payment with discount (discountAmount + discountId)
 * - 100% discount (amount=0, discountAmount > 0)
 */
export const collectPayment = async (data: {
  studentFeeId: string;
  amount: number;
  method: string;
  reference?: string;
  remarks?: string;
  collectedBy?: string;
  tenantId: string;
  academicYearId: string;
  idempotencyKey?: string;
  discountAmount?: number;
  discountId?: string;
  fineAmount?: number;
  selectedItems?: number[];
}) => executeIdempotentPayment(data.tenantId, data.idempotencyKey, {
  operation: "collectPayment", studentFeeId: data.studentFeeId, amount: data.amount, method: data.method,
  reference: data.reference || null, remarks: data.remarks || null,
  academicYearId: data.academicYearId, discountAmount: data.discountAmount || 0,
  discountId: data.discountId || null, fineAmount: data.fineAmount || 0,
  selectedItems: data.selectedItems || null,
}, async () => {
  const {
    studentFeeId,
    amount,
    method,
    reference,
    remarks,
    collectedBy,
    tenantId,
    academicYearId,
    discountAmount = 0,
    discountId,
    fineAmount = 0,
    selectedItems,
  } = data;

  // Lookup discount details for receipt display
  let discountInfo: { name: string; type: string; value: number } | null = null;
  if (discountId) {
    const disc = await prisma.feeDiscount.findFirst({ where: { id: discountId, tenantId } });
    if (disc) discountInfo = { name: disc.name, type: disc.type, value: disc.value };
  }

  // Get the student fee with structure items, per-student items, and enrollment info
  const studentFee = await prisma.studentFee.findFirst({
    where: {
      id: studentFeeId,
      tenantId,
      isDeleted: false,
      enrollment: { tenantId, academicYearId, isDeleted: false },
    },
    include: {
      enrollment: {
        include: {
          student: {
            select: { firstName: true, lastName: true, admissionNo: true, fatherName: true },
          },
          class: { select: { name: true } },
          section: { select: { name: true } },
          academicYear: { select: { name: true, startDate: true, endDate: true } },
        },
      },
      feeStructure: {
        include: { items: { include: { feeHead: true } } },
      },
      // NEW: Include per-student fee items
      items: {
        include: { feeHead: true },
      },
    },
  });

  if (!studentFee) throw new Error("Student fee record not found");
  if (studentFee.status === "PAID") throw new Error("This fee is already fully paid");
  if ((studentFee as any).carriedForward) {
    throw new Error("This balance was carried forward to the new academic year. Collect it from the new year's first installment (Previous Balance).");
  }

  // Validate: amount + discount should not exceed balance
  const totalSettlement = amount + discountAmount;
  if (totalSettlement > studentFee.balanceAmount + 0.01) {
    throw new Error(
      `Payment (${amount}) + Discount (${discountAmount}) exceeds balance (${studentFee.balanceAmount})`
    );
  }

  // Allow amount=0 only if discount > 0 (100% discount case)
  if (amount < 0) throw new Error("Payment amount cannot be negative");
  if (amount === 0 && discountAmount <= 0) {
    throw new Error("Payment amount must be greater than zero");
  }

  // Generate receipt number
  const receiptNo = await generateReceiptNo(tenantId);

  // Transaction: create payment + apply discount + update student fee
  const result = await prisma.$transaction(async (tx) => {
    // Re-read the fee inside the transaction so concurrent collectors cannot
    // overwrite each other's balance using a stale pre-transaction snapshot.
    const currentFee = await tx.studentFee.findFirst({
      where: {
        id: studentFeeId,
        tenantId,
        isDeleted: false,
        enrollment: { tenantId, academicYearId, isDeleted: false },
      },
    });
    if (!currentFee) throw new Error("Student fee record not found in the selected academic year");
    if (currentFee.status === "PAID") throw new Error("This fee is already fully paid");
    if ((currentFee as any).carriedForward) {
      throw new Error("This balance was carried forward to the new academic year. Collect it from the new year's first installment (Previous Balance).");
    }
    if (amount < 0 || discountAmount < 0 || fineAmount < 0) throw new Error("Payment, discount and fine amounts cannot be negative");
    if (amount === 0 && discountAmount <= 0) throw new Error("Payment amount must be greater than zero");
    if (amount + discountAmount > currentFee.balanceAmount + 0.01) {
      throw new Error(`Payment (${amount}) + Discount (${discountAmount}) exceeds balance (${currentFee.balanceAmount})`);
    }

    // Optimistic concurrency guard: update only if the financial snapshot is unchanged.
    const newDiscountAmount = currentFee.discountAmount + discountAmount;
    const newFineAmount = currentFee.fineAmount + fineAmount;
    const newNetAmount = currentFee.totalAmount - newDiscountAmount + newFineAmount;
    const newPaidAmount = currentFee.paidAmount + amount + fineAmount;
    const newBalanceAmount = newNetAmount - newPaidAmount;
    const newStatus = newBalanceAmount <= 0 ? "PAID" : newPaidAmount > 0 ? "PARTIAL" : "PENDING";

    const updatedFee = await tx.studentFee.updateMany({
      where: {
        id: studentFeeId,
        tenantId,
        isDeleted: false,
        balanceAmount: currentFee.balanceAmount,
        paidAmount: currentFee.paidAmount,
        discountAmount: currentFee.discountAmount,
        fineAmount: currentFee.fineAmount,
      },
      data: {
        discountAmount: newDiscountAmount,
        fineAmount: newFineAmount,
        netAmount: newNetAmount,
        paidAmount: newPaidAmount,
        balanceAmount: Math.max(0, newBalanceAmount),
        status: newStatus,
      },
    });
    if (updatedFee.count !== 1) {
      throw new Error("This fee was updated by another collector. Refresh the fee and try again.");
    }

    // 1. Create payment record only after the guarded balance update.
    const payment = await tx.payment.create({
      data: {
        tenantId,
        studentFeeId,
        amount,
        method: method as any,
        reference: reference || null,
        remarks: remarks || null,
        receiptNo,
        collectedBy: collectedBy || null,
        paymentDate: new Date(),
      },
    });

    // 2. Apply the linked discount record atomically.
    if (discountId && discountAmount > 0) {
      const discount = await tx.feeDiscount.findFirst({
        where: { id: discountId, tenantId, isDeleted: false },
      });
      if (!discount) throw new Error("Fee discount not found or inactive");
      const existingDiscount = await tx.studentFeeDiscount.findFirst({
        where: { studentFeeId, feeDiscountId: discountId },
      });
      if (existingDiscount) throw new Error("This discount is already applied to this fee");
      await tx.studentFeeDiscount.create({
        data: { studentFeeId, feeDiscountId: discountId, amount: discountAmount },
      });
    }

    return {
      payment,
      newPaidAmount,
      newBalanceAmount: Math.max(0, newBalanceAmount),
      newStatus,
      newDiscountAmount,
    };
  });

  // 4. Calculate month coverage AFTER payment is recorded
  const monthCoverage = await calculateMonthsCovered(
    studentFee.enrollmentId,
    tenantId
  );

  // Build feeItems array — prefer StudentFeeItem (per-student), fallback to FeeStructure items
  const feeItems =
    (studentFee as any).items && (studentFee as any).items.length > 0
      ? (studentFee as any).items.map((item: any) => ({
          name: item.name || item.feeHead?.name || "Fee",
          code: item.feeHead?.code || "",
          amount: item.amount || 0,
          frequency: item.frequency || "PER_INSTALLMENT",
        }))
      : studentFee.feeStructure.items?.map((item: any) => ({
          name: item.feeHead?.name || "Fee",
          code: item.feeHead?.code || "",
          amount: item.amount || 0,
          frequency: item.frequency || "PER_INSTALLMENT",
        })) || [];

  // If STILL no items found, create a single entry from the structure name & totalAmount
  // This handles legacy assignments where no FeeStructureItems exist
  if (feeItems.length === 0) {
    feeItems.push({
      name: studentFee.feeStructure.name || "Monthly Fee",
      code: "",
      amount: studentFee.totalAmount,
      frequency: "PER_INSTALLMENT",
    });
  }

  // Build feeHead string (comma-separated names)
  const feeHeadStr = feeItems.map((i: any) => i.name).join(", ") || studentFee.feeStructure.name;

  // Calculate remaining balance across ALL installments for this enrollment
  const allFees = await prisma.studentFee.findMany({
    where: { enrollmentId: studentFee.enrollmentId, tenantId, isDeleted: false },
    select: { balanceAmount: true, totalAmount: true, paidAmount: true },
  });
  const totalRemainingBalance = allFees.reduce((sum, f) => sum + f.balanceAmount, 0);
  const totalAnnualFee = allFees.reduce((sum, f) => sum + f.totalAmount, 0);
  const totalPaidTillDate = allFees.reduce((sum, f) => sum + f.paidAmount, 0);

  return {
    receiptNo,
    payment: {
      id: result.payment.id,
      amount: result.payment.amount,
      method: result.payment.method,
      reference: result.payment.reference,
      paymentDate: result.payment.paymentDate,
      discountAmount: discountAmount,
      discountName: discountInfo?.name || null,
      discountType: discountInfo?.type || null,
      discountValue: discountInfo?.value || null,
    },
    studentInfo: {
      name: (() => { const fn = studentFee.enrollment.student.firstName ?? ""; const ln = studentFee.enrollment.student.lastName ?? ""; return fn.toLowerCase() === ln.toLowerCase() ? fn : `${fn} ${ln}`.trim(); })(),
      admissionNo: studentFee.enrollment.student.admissionNo,
      fatherName: studentFee.enrollment.student.fatherName,
      class: studentFee.enrollment.class.name,
      section: studentFee.enrollment.section?.name || "",
      session: (studentFee.enrollment as any).academicYear?.name || "",
    },
    feeInfo: {
      feeHead: feeHeadStr,
      feeItems: feeItems,
      installmentNo: studentFee.installmentNo,
      totalAmount: studentFee.totalAmount,
      discountAmount: result.newDiscountAmount,
      discountName: discountInfo?.name || null,
      discountType: discountInfo?.type || null,
      discountValue: discountInfo?.value || null,
      netAmount: studentFee.totalAmount - result.newDiscountAmount + studentFee.fineAmount,
      paidAmount: result.newPaidAmount,
      balanceAmount: result.newBalanceAmount,
      status: result.newStatus,
    },
    // NEW: Month coverage info for receipt
    monthsCovered: getMonthsCoveredShort(monthCoverage),
    remainingBalance: totalRemainingBalance,
    totalAnnualFee,
    totalPaidTillDate,
    nextDueMonth: monthCoverage.pendingFromMonth,
    monthCoverageDetails: monthCoverage,
  };
});

// ═══════════════════════════════════════════════════════════════════════
// AUTO-SPLIT PAYMENT — pay ANY amount, ERP splits it over installments
// ═══════════════════════════════════════════════════════════════════════
/**
 * Parent brings e.g. ₹5000 while the monthly installment is ₹500:
 * the amount is applied to the OLDEST unpaid installments first
 * (as per the Admin's fee structure), month by month, until it runs out.
 * The last installment touched may be PARTIAL.
 *
 * - Uses the same StudentFee / Payment records as collectPayment
 *   (one Payment per installment touched, all in ONE transaction),
 *   so dues, reports, defaulters and old receipts keep working.
 * - Receipt numbers: first row gets the normal number (e.g. RCP/2026/00012),
 *   the other rows of the same receipt get RCP/2026/00012-2, -3 ...
 * - dryRun = true → only returns the split (preview), writes nothing.
 * - Discount / fine are NOT applied here (use the normal single-installment collect).
 */

// ═══════════════════════════════════════════════════════════════════════
// RECEIPT LINES — ek payment ko fee-head wise todna (Tuition, Transport ...)
// Order: items ka order, pehle purana jama (paidBefore) adjust, phir abhi ka (paidNow)
// ═══════════════════════════════════════════════════════════════════════
const r2c = (n: number) => Math.round(n * 100) / 100;
export const splitPaymentOverItems = (fee: any, paidBefore: number, paidNow: number, label: string, partial = false) => {
  const items: any[] = Array.isArray(fee?.items) ? fee.items : [];
  if (!items.length) return [{ name: `${label} - ${fee?.feeStructure?.name || "Fee"}${partial ? " (Partial)" : ""}`, amount: r2c(paidNow) }];
  const rows = items.map((i: any) => ({ name: i.name || i.feeHead?.name || "Fee", payable: Math.max(0, (i.amount || 0) - (i.concession || 0)) }));
  // FeeDiscount (item concession ke alawa) — proportion me baant do
  const own = items.reduce((t: number, i: any) => t + (i.concession || 0), 0);
  let extra = r2c((fee.discountAmount || 0) - own);
  if (extra > 0.009) {
    const base = rows.reduce((t, x) => t + x.payable, 0);
    rows.forEach((x, k) => {
      const cut = k === rows.length - 1 ? extra : Math.min(x.payable, r2c((((fee.discountAmount || 0) - own) * x.payable) / (base || 1)));
      const put = Math.min(cut, x.payable, extra);
      x.payable = r2c(x.payable - put); extra = r2c(extra - put);
    });
  }
  if ((fee.fineAmount || 0) > 0) rows.push({ name: "Late Fine", payable: fee.fineAmount });
  let prev = paidBefore, now = paidNow;
  const out: { name: string; amount: number }[] = [];
  rows.forEach((x, k) => {
    const p = Math.min(prev, x.payable); prev = r2c(prev - p);
    let n = Math.min(now, r2c(x.payable - p));
    if (k === rows.length - 1) n = now; // rounding / bacha hua aakhri line me
    now = r2c(now - n);
    if (n > 0.009) out.push({ name: `${label} - ${x.name}`, amount: r2c(n) });
  });
  if (partial && out.length) out[out.length - 1].name += " (Partial)";
  return out.length ? out : [{ name: `${label} - ${fee?.feeStructure?.name || "Fee"}`, amount: r2c(paidNow) }];
};

// RECEIPT MONTH LINE — receipt ke upar wale hisse ke liye ek mahine ka seedha hisaab:
// Fee (head wise) | Discount | Net Payable | Pehle Jama | Abhi Jama | Baki
const receiptMonthLine = (f: any, paidBefore: number, paidNow: number, month: string) => {
  const items: any[] = Array.isArray(f?.items) ? f.items : [];
  const heads: { name: string; amount: number }[] = items.length
    ? items.map((i: any) => ({ name: i.name || i.feeHead?.name || "Fee", amount: r2c(i.amount || 0) }))
    : [{ name: f?.feeStructure?.name || "Fee", amount: r2c(f?.totalAmount || 0) }];
  const diff = r2c((f?.totalAmount || 0) - heads.reduce((s, h) => s + h.amount, 0));
  if (diff > 0.01) heads.push({ name: "Other", amount: diff });
  if ((f?.fineAmount || 0) > 0) heads.push({ name: "Late Fine", amount: r2c(f.fineAmount) });
  const fee = r2c((f?.totalAmount || 0) + (f?.fineAmount || 0));
  const discount = r2c(f?.discountAmount || 0);
  const net = r2c(Math.max(0, fee - discount));
  const pb = r2c(Math.max(0, paidBefore || 0));
  const pn = r2c(paidNow || 0);
  const balance = r2c(Math.max(0, net - pb - pn));
  return { month, heads, fee, discount, net, paidBefore: pb, paidNow: pn, balance, status: balance <= 0.009 ? "PAID" : "PARTIAL" };
};

export const collectAutoSplitPayment = async (data: {
  enrollmentId: string;
  amount: number;
  method: string;
  reference?: string;
  remarks?: string;
  collectedBy?: string;
  tenantId: string;
  academicYearId: string;
  idempotencyKey?: string;
  dryRun?: boolean;
}) => {
  const { enrollmentId, method, reference, remarks, collectedBy, tenantId, academicYearId, dryRun } = data;
  return executeIdempotentPayment(tenantId, dryRun ? undefined : data.idempotencyKey, {
    operation: "collectAutoSplitPayment", enrollmentId, amount: data.amount, reference: reference || null,
    remarks: remarks || null, academicYearId,
  }, async () => {
  
  const amount = Math.round((Number(data.amount) || 0) * 100) / 100;
  if (!enrollmentId) throw new Error("enrollmentId is required");
  if (!(amount > 0)) throw new Error("Payment amount must be greater than zero");

  const loadFees = (db: any) =>
    db.studentFee.findMany({
      where: { enrollmentId, tenantId, isDeleted: false, enrollment: { tenantId, academicYearId, isDeleted: false } },
      include: {
        feeStructure: { include: { academicYear: { select: { startDate: true } } } },
        items: { include: { feeHead: true } },
      },
      orderBy: [{ dueDate: "asc" }, { installmentNo: "asc" }],
    });

  // Same order the money is applied in: oldest due date first.
  const buildPlan = (fees: any[]) => {
    const open = fees.filter((f: any) => f.status !== "PAID" && (f.balanceAmount || 0) > 0.009);
    const totalDue = open.reduce((s: number, f: any) => s + f.balanceAmount, 0);
    let left = amount;
    const rows: any[] = [];
    for (const f of open) {
      if (left <= 0.009) break;
      const pay = Math.round(Math.min(left, f.balanceAmount) * 100) / 100;
      left = Math.round((left - pay) * 100) / 100;
      const fs = f.feeStructure || {};
      const month = fs.academicYear?.startDate
        ? getMonthForInstallment(new Date(fs.academicYear.startDate), f.installmentNo, fs.installmentType || "MONTHLY", fs.totalInstallments || 12)
        : `Installment #${f.installmentNo}`;
      const balanceAfter = Math.round((f.balanceAmount - pay) * 100) / 100;
      rows.push({
        studentFeeId: f.id,
        installmentNo: f.installmentNo,
        month,
        feeName: fs.name || "Fee",
        installmentAmount: f.netAmount,
        alreadyPaid: f.paidAmount,
        balanceBefore: f.balanceAmount,
        paidNow: pay,
        balanceAfter: Math.max(0, balanceAfter),
        status: balanceAfter <= 0.009 ? "PAID" : "PARTIAL",
      });
    }
    return { rows, totalDue: Math.round(totalDue * 100) / 100 };
  };

  const summarize = (rows: any[]) => {
    const full = rows.filter((r) => r.status === "PAID");
    const partial = rows.find((r) => r.status === "PARTIAL") || null;
    return {
      fullFrom: full[0]?.month || null,
      fullTo: full[full.length - 1]?.month || null,
      fullCount: full.length,
      partialMonth: partial?.month || null,
      partialPaid: partial?.paidNow || 0,
      partialBalance: partial?.balanceAfter || 0,
    };
  };

  const feesNow = await loadFees(prisma);
  if (!feesNow.length) throw new Error("No fees assigned to this student");
  const pre = buildPlan(feesNow);
  if (pre.totalDue <= 0.009) throw new Error("All fees are already fully paid");
  if (amount > pre.totalDue + 0.01) {
    throw new Error(`Amount (${amount}) is more than total pending fees (${pre.totalDue}). Maximum allowed: ${pre.totalDue}`);
  }

  if (dryRun) {
    return { dryRun: true, totalDue: pre.totalDue, allocation: pre.rows, allocationSummary: summarize(pre.rows) };
  }

  const baseReceipt = await generateReceiptNo(tenantId);
  const tag = `[Auto-split receipt ${baseReceipt}]`;

  // Plan is built OUTSIDE the transaction (heavy read with includes). Inside it we
  // only re-check the touched rows (light read) — keeps the transaction short
  // on a remote database (default Prisma limit is 5 s).
  const plan = pre;
  const result = await prisma.$transaction(async (tx: any) => {
    const fresh = await tx.studentFee.findMany({
      where: { id: { in: plan.rows.map((r: any) => r.studentFeeId) }, tenantId, isDeleted: false, enrollment: { tenantId, academicYearId, isDeleted: false } },
      select: { id: true, totalAmount: true, discountAmount: true, fineAmount: true, paidAmount: true, balanceAmount: true },
    });
    for (const r of plan.rows) {
      const f = fresh.find((x: any) => x.id === r.studentFeeId);
      if (!f || Math.abs(f.balanceAmount - r.balanceBefore) > 0.01) {
        throw new Error("Fees changed meanwhile (someone else collected?) — please refresh and try again");
      }
    }
    const fees = fresh;
    const created: any[] = [];
    for (let i = 0; i < plan.rows.length; i++) {
      const r = plan.rows[i];
      const f = fees.find((x: any) => x.id === r.studentFeeId);
      const payment = await tx.payment.create({
        data: {
          tenantId,
          studentFeeId: r.studentFeeId,
          amount: r.paidNow,
          method: method as any,
          reference: reference || null,
          remarks: `${remarks ? remarks + " " : ""}${tag} ${r.month}`.trim(),
          receiptNo: i === 0 ? baseReceipt : `${baseReceipt}-${i + 1}`,
          collectedBy: collectedBy || null,
          paymentDate: new Date(),
        },
      });
      // Same formula as collectPayment
      const netAmount = f.totalAmount - f.discountAmount + f.fineAmount;
      const paidAmount = f.paidAmount + r.paidNow;
      const bal = netAmount - paidAmount;
      const feeUpdate = await tx.studentFee.updateMany({
        where: {
          id: r.studentFeeId,
          tenantId,
          isDeleted: false,
          totalAmount: f.totalAmount,
          discountAmount: f.discountAmount,
          fineAmount: f.fineAmount,
          paidAmount: f.paidAmount,
          balanceAmount: f.balanceAmount,
        },
        data: {
          netAmount,
          paidAmount,
          balanceAmount: Math.max(0, bal),
          status: bal <= 0.009 ? "PAID" : paidAmount > 0 ? "PARTIAL" : "PENDING",
        },
      });
      if (feeUpdate.count !== 1) {
        throw new Error("A fee installment changed during auto-split collection. Refresh and try again.");
      }
      created.push(payment);
    }
    return { plan, created };
  }, { maxWait: 15000, timeout: 60000 });

  const rows = result.plan.rows;
  const first = result.created[0];
  // teeno query ek saath (pehle ek ke baad ek chalti thi — slow)
  const [enr, monthCoverage, allFees] = await Promise.all([
    prisma.enrollment.findFirst({
      where: { id: enrollmentId, tenantId },
      include: {
        student: { select: { firstName: true, lastName: true, admissionNo: true, fatherName: true, rollNumber: true, photoUrl: true } },
        class: { select: { name: true } },
        section: { select: { name: true } },
        academicYear: { select: { name: true } },
      },
    }),
    calculateMonthsCovered(enrollmentId, tenantId),
    prisma.studentFee.findMany({
      where: { enrollmentId, tenantId, isDeleted: false },
      select: { balanceAmount: true, totalAmount: true, paidAmount: true, discountAmount: true },
    }),
  ]);
  const summary = summarize(rows);
  const last = rows[rows.length - 1];
  // Fee-head wise lines (Tuition + Transport alag dikhe)
  const receiptItems = rows.flatMap((r: any) => {
    const f = feesNow.find((x: any) => x.id === r.studentFeeId);
    return splitPaymentOverItems(f, r.alreadyPaid || 0, r.paidNow, r.month, r.status === "PARTIAL");
  });
  const feePeriodParts: string[] = [];
  if (summary.fullCount > 0) feePeriodParts.push(summary.fullFrom === summary.fullTo ? `${summary.fullFrom} (Full)` : `${summary.fullFrom} to ${summary.fullTo} (Full)`);
  if (summary.partialMonth) feePeriodParts.push(`${summary.partialMonth} Partial - Paid Rs ${Number(summary.partialPaid).toLocaleString("en-IN")}, Due Rs ${Number(summary.partialBalance).toLocaleString("en-IN")}`);
  // Print ke liye poora receipt data — frontend ko dobara API call nahi karni padegi
  const receipt = {
    receiptNo: baseReceipt,
    paymentDate: first.paymentDate,
    method: first.method,
    reference: first.reference,
    amount,
    studentName: enr ? [enr.student.firstName, enr.student.lastName].filter(Boolean).join(" ") : "",
    admissionNo: enr?.student?.admissionNo || "",
    fatherName: enr?.student?.fatherName || "",
    rollNumber: (enr as any)?.student?.rollNumber || (enr as any)?.rollNumber || "",
    photoUrl: (enr as any)?.student?.photoUrl || "",
    className: enr?.class?.name || "",
    section: enr?.section?.name || "",
    session: (enr as any)?.academicYear?.name || "",
    feeHead: [...new Set(rows.map((r: any) => r.feeName))].join(", "),
    feeItems: receiptItems,
    feePeriod: feePeriodParts.join(" | "),
    balance: summary.partialBalance,
    annualFee: allFees.reduce((t: number, f: any) => t + f.totalAmount, 0),
    annualDiscount: allFees.reduce((t: number, f: any) => t + (f.discountAmount || 0), 0),
    totalPaidTillDate: allFees.reduce((t: number, f: any) => t + f.paidAmount, 0),
    annualBalance: allFees.reduce((t: number, f: any) => t + f.balanceAmount, 0),
    monthLines: rows.map((r: any) => receiptMonthLine(feesNow.find((x: any) => x.id === r.studentFeeId), r.alreadyPaid || 0, r.paidNow, r.month)),
  };

  return {
    receiptNo: baseReceipt,
    receiptNos: result.created.map((p: any) => p.receiptNo),
    autoSplit: true,
    payment: {
      id: first.id,
      amount,
      method: first.method,
      reference: first.reference,
      paymentDate: first.paymentDate,
      discountAmount: 0,
      discountName: null,
      discountType: null,
      discountValue: null,
    },
    studentInfo: enr
      ? {
          name: [enr.student.firstName, enr.student.lastName].filter(Boolean).join(" "),
          admissionNo: enr.student.admissionNo,
          fatherName: enr.student.fatherName,
          class: enr.class?.name || "",
          section: enr.section?.name || "",
          session: (enr as any).academicYear?.name || "",
        }
      : null,
    feeInfo: {
      feeHead: [...new Set(rows.map((r: any) => r.feeName))].join(", "),
      feeItems: receiptItems,
      installmentNo: last?.installmentNo,
      totalAmount: amount,
      discountAmount: 0,
      netAmount: amount,
      paidAmount: amount,
      balanceAmount: summary.partialBalance,
      status: last?.status,
    },
    allocation: rows,
    allocationSummary: summary,
    receipt,
    monthsCovered: getMonthsCoveredShort(monthCoverage),
    remainingBalance: allFees.reduce((s: number, f: any) => s + f.balanceAmount, 0),
    totalAnnualFee: allFees.reduce((s: number, f: any) => s + f.totalAmount, 0),
    totalPaidTillDate: allFees.reduce((s: number, f: any) => s + f.paidAmount, 0),
    nextDueMonth: monthCoverage.pendingFromMonth,
    monthCoverageDetails: monthCoverage,
  };
  });
};

// ═══════════════════════════════════════════════════════════════════════
// COMBINED RECEIPT (reprint) — one receipt for one auto-split payment
// ═══════════════════════════════════════════════════════════════════════
/**
 * An auto-split payment is stored as one Payment per month:
 *   RCP/2026/00012, RCP/2026/00012-2, RCP/2026/00012-3 ...
 * This rebuilds the ONE combined receipt (e.g. the full Rs 5000) from those
 * rows, any time later. Pass any of the numbers — the "-N" suffix is ignored.
 * Read-only: nothing is changed.
 */
export const getCombinedReceipt = async (receiptNo: string, tenantId: string, academicYearId: string) => {
  const base = String(receiptNo || "").trim().replace(/-\d+$/, "");
  if (!base) throw new Error("receiptNo is required");
  const payments = await prisma.payment.findMany({
    where: {
      tenantId,
      isDeleted: false,
      OR: [{ receiptNo: base }, { receiptNo: { startsWith: `${base}-` } }],
      studentFee: { isDeleted: false, enrollment: { isDeleted: false, academicYearId } },
    },
    include: {
      studentFee: {
        include: {
          items: { include: { feeHead: true } },
          feeStructure: { include: { academicYear: { select: { startDate: true } } } },
          enrollment: {
            include: {
              student: { select: { firstName: true, lastName: true, admissionNo: true, fatherName: true, rollNumber: true, photoUrl: true } },
              class: { select: { name: true } },
              section: { select: { name: true } },
              academicYear: { select: { name: true } },
            },
          },
        },
      },
    },
  });
  // keep only exact parts of THIS receipt (RCP/2026/00012 and RCP/2026/00012-N)
  const mine = payments.filter((p: any) => p.receiptNo === base || (p.receiptNo.startsWith(`${base}-`) && /^\d+$/.test(p.receiptNo.slice(base.length + 1))));
  if (!mine.length) throw new Error("Receipt not found");
  const partNo = (r: string) => (r === base ? 1 : Number(r.split("-").pop()) || 1);
  mine.sort((a: any, b: any) => partNo(a.receiptNo) - partNo(b.receiptNo));

  // Was the month fully paid right after this receipt? (sum of payments on that installment up to this one)
  const feeIds = [...new Set(mine.map((p: any) => p.studentFeeId))];
  const allPays = await prisma.payment.findMany({
    where: { tenantId, isDeleted: false, studentFeeId: { in: feeIds } },
    select: { studentFeeId: true, amount: true, createdAt: true },
  });

  const rows = mine.map((p: any) => {
    const f = p.studentFee;
    const fs = f.feeStructure || {};
    const month = fs.academicYear?.startDate
      ? getMonthForInstallment(new Date(fs.academicYear.startDate), f.installmentNo, fs.installmentType || "MONTHLY", fs.totalInstallments || 12)
      : `Installment #${f.installmentNo}`;
    const paidUpToNow = allPays
      .filter((x: any) => x.studentFeeId === f.id && new Date(x.createdAt).getTime() <= new Date(p.createdAt).getTime())
      .reduce((s2: number, x: any) => s2 + x.amount, 0);
    const net = f.totalAmount - f.discountAmount + f.fineAmount;
    const dueAfter = Math.max(0, Math.round((net - paidUpToNow) * 100) / 100);
    return {
      receiptNo: p.receiptNo,
      installmentNo: f.installmentNo,
      month,
      feeName: fs.name || "Fee",
      paidNow: p.amount,
      balanceAfter: dueAfter,
      status: dueAfter <= 0.009 ? "PAID" : "PARTIAL",
      lines: splitPaymentOverItems(f, Math.max(0, paidUpToNow - p.amount), p.amount, month, dueAfter > 0.009),
    };
  });

  // Receipt ke upar wala hisaab (is receipt ke time tak). Manual fine paidAmount me judta hai, Payment me nahi.
  const monthLines = mine.map((p: any, k: number) => {
    const f = p.studentFee;
    const onFee = allPays.filter((x: any) => x.studentFeeId === f.id);
    const upToNow = onFee.filter((x: any) => new Date(x.createdAt).getTime() <= new Date(p.createdAt).getTime()).reduce((s2: number, x: any) => s2 + x.amount, 0);
    const outside = Math.max(0, r2c((f.paidAmount || 0) - onFee.reduce((s2: number, x: any) => s2 + x.amount, 0)));
    return receiptMonthLine(f, r2c(upToNow - p.amount) + outside, p.amount, rows[k].month);
  });

  const full = rows.filter((r: any) => r.status === "PAID");
  const partial = rows.find((r: any) => r.status === "PARTIAL") || null;
  const parts: string[] = [];
  if (full.length) parts.push(full.length === 1 ? `${full[0].month} (Full)` : `${full[0].month} to ${full[full.length - 1].month} (Full)`);
  if (partial) parts.push(`${partial.month} Partial - Paid Rs ${partial.paidNow.toLocaleString("en-IN")}, Due Rs ${partial.balanceAfter.toLocaleString("en-IN")}`);

  const first = mine[0];
  const enr = first.studentFee.enrollment;
  const enrollmentFees = await prisma.studentFee.findMany({
    where: { enrollmentId: first.studentFee.enrollmentId, tenantId, isDeleted: false },
    select: { totalAmount: true, discountAmount: true, paidAmount: true, balanceAmount: true },
  });
  const total = rows.reduce((s2: number, r: any) => s2 + r.paidNow, 0);
  return {
    receiptNo: base,
    receiptNos: mine.map((p: any) => p.receiptNo),
    paymentDate: first.paymentDate,
    method: first.method,
    reference: first.reference,
    amount: Math.round(total * 100) / 100,
    studentName: [enr?.student?.firstName, enr?.student?.lastName].filter(Boolean).join(" "),
    admissionNo: enr?.student?.admissionNo || "",
    fatherName: enr?.student?.fatherName || "",
    rollNumber: enr?.student?.rollNumber || "",
    photoUrl: (enr as any)?.student?.photoUrl || "",
    className: enr?.class?.name || "",
    section: enr?.section?.name || "",
    session: enr?.academicYear?.name || "",
    feeHead: [...new Set(rows.map((r: any) => r.feeName))].join(", "),
    feeItems: rows.flatMap((r: any) => r.lines),
    feePeriod: parts.join(" | "),
    allocation: rows,
    monthLines,
    balance: partial ? partial.balanceAfter : 0,
    // Annual figures are as of TODAY (current balance), not as of the payment date
    annualFee: enrollmentFees.reduce((s2: number, f: any) => s2 + f.totalAmount, 0),
    annualDiscount: enrollmentFees.reduce((s2: number, f: any) => s2 + (f.discountAmount || 0), 0),
    totalPaidTillDate: enrollmentFees.reduce((s2: number, f: any) => s2 + f.paidAmount, 0),
    annualBalance: enrollmentFees.reduce((s2: number, f: any) => s2 + f.balanceAmount, 0),
  };
};

// ═══════════════════════════════════════════════════════════════════════
// APPLY DISCOUNT (standalone — without payment)
// ═══════════════════════════════════════════════════════════════════════

export const applyDiscount = async (
  studentFeeId: string,
  feeDiscountId: string,
  tenantId: string
) => {
  const studentFee = await prisma.studentFee.findFirst({
    where: { id: studentFeeId, tenantId, isDeleted: false },
  });

  if (!studentFee) throw new Error("Student fee record not found");

  const feeDiscount = await prisma.feeDiscount.findFirst({
    where: { id: feeDiscountId, tenantId, isDeleted: false },
  });

  if (!feeDiscount) throw new Error("Fee discount not found");

  const existing = await prisma.studentFeeDiscount.findFirst({
    where: { studentFeeId, feeDiscountId },
  });

  if (existing) throw new Error("This discount is already applied to this fee");

  // Calculate discount amount based on type (percentage vs fixed)
  let calcDiscountAmount: number;
  if (feeDiscount.type === "PERCENTAGE") {
    calcDiscountAmount = (studentFee.totalAmount * feeDiscount.value) / 100;
  } else {
    calcDiscountAmount = feeDiscount.value;
  }

  await prisma.studentFeeDiscount.create({
    data: { studentFeeId, feeDiscountId, amount: calcDiscountAmount },
  });

  const newDiscountAmount = studentFee.discountAmount + calcDiscountAmount;
  const newNetAmount = studentFee.totalAmount - newDiscountAmount + studentFee.fineAmount;
  const newBalanceAmount = newNetAmount - studentFee.paidAmount;
  const newStatus =
    newBalanceAmount <= 0 ? "PAID" : studentFee.paidAmount > 0 ? "PARTIAL" : "PENDING";

  const updated = await prisma.studentFee.update({
    where: { id: studentFeeId },
    data: {
      discountAmount: newDiscountAmount,
      netAmount: newNetAmount,
      balanceAmount: Math.max(0, newBalanceAmount),
      status: newStatus,
    },
  });

  return { message: "Discount applied successfully", discountAmount: calcDiscountAmount, updatedFee: updated };
};

// ═══════════════════════════════════════════════════════════════════════
// GET DEFAULTERS
// ═══════════════════════════════════════════════════════════════════════

/**
 * Get students with PENDING/OVERDUE fees, grouped by student
 */
export const getDefaulters = async (
  tenantId: string,
  filters?: { classId?: string; fromDate?: string; toDate?: string; academicYearId?: string }
) => {
  const where: any = {
    tenantId,
    isDeleted: false,
    status: { in: ["PENDING", "OVERDUE"] },
  };

  if (filters?.fromDate || filters?.toDate) {
    where.dueDate = {};
    if (filters.fromDate) where.dueDate.gte = new Date(filters.fromDate);
    if (filters.toDate) where.dueDate.lte = new Date(filters.toDate);
  }

  // Build enrollment filter with academic year scoping
  const enrollmentFilter: any = { isDeleted: false };
  if (filters?.classId) enrollmentFilter.classId = filters.classId;
  if (filters?.academicYearId) enrollmentFilter.academicYearId = filters.academicYearId;
  if (Object.keys(enrollmentFilter).length > 1) {
    where.enrollment = enrollmentFilter;
  }

  const defaulterFees = await prisma.studentFee.findMany({
    where,
    include: {
      enrollment: {
        include: {
          student: {
            select: { firstName: true, lastName: true, admissionNo: true, phone: true, fatherName: true },
          },
          class: { select: { name: true } },
          section: { select: { name: true } },
        },
      },
      feeStructure: { select: { name: true } },
    },
    orderBy: { dueDate: "asc" },
  });

  const groupedByStudent: Record<string, any> = {};
  for (const fee of defaulterFees) {
    const key = fee.enrollmentId;
    if (!groupedByStudent[key]) {
      groupedByStudent[key] = {
        enrollmentId: fee.enrollmentId,
        student: {
          name: (() => { const fn = fee.enrollment.student.firstName ?? ""; const ln = fee.enrollment.student.lastName ?? ""; return fn.toLowerCase() === ln.toLowerCase() ? fn : `${fn} ${ln}`.trim(); })(),
          admissionNo: fee.enrollment.student.admissionNo,
          fatherName: fee.enrollment.student.fatherName,
          phone: fee.enrollment.student.phone,
          class: fee.enrollment.class.name,
          section: fee.enrollment.section?.name || "",
        },
        totalBalance: 0,
        overdueCount: 0,
        fees: [],
      };
    }
    groupedByStudent[key].totalBalance += fee.balanceAmount;
    if (fee.status === "OVERDUE") groupedByStudent[key].overdueCount++;
    groupedByStudent[key].fees.push({
      id: fee.id,
      installmentNo: fee.installmentNo,
      feeStructure: fee.feeStructure.name,
      dueDate: fee.dueDate,
      netAmount: fee.netAmount,
      balanceAmount: fee.balanceAmount,
      status: fee.status,
    });
  }

  const defaulters = Object.values(groupedByStudent).sort(
    (a: any, b: any) => b.totalBalance - a.totalBalance
  );

  return {
    defaulters,
    totalDefaulters: defaulters.length,
    totalOutstanding: defaulters.reduce((sum: number, d: any) => sum + d.totalBalance, 0),
  };
};

// ═══════════════════════════════════════════════════════════════════════
// GET DAILY COLLECTION — Enhanced with monthsCovered per payment + StudentFeeItem
// ═══════════════════════════════════════════════════════════════════════

/**
 * Get daily collection report.
 * Each payment includes monthsCovered info for receipt printing.
 * Uses StudentFeeItem for per-student fee breakdown (with fallback to structure items).
 *
 * NOTE: monthsCovered is calculated per-enrollment (student-level),
 * so it shows the cumulative month status at the time of this report.
 */
export const getDailyCollection = async (tenantId: string, date: string, academicYearId: string) => {
  // Day = IST midnight to midnight (same as the Today Dashboard). The server runs in UTC,
  // so setHours() made the day start at 5:30 AM IST and early-morning receipts fell on the previous date.
  const IST_MS = 5.5 * 3600000;
  const ymd = /^\d{4}-\d{2}-\d{2}$/.test(String(date || "")) ? String(date) : new Date(Date.now() + IST_MS).toISOString().slice(0, 10);
  const [yy, mm, dd] = ymd.split("-").map(Number);
  const startOfDay = new Date(Date.UTC(yy, mm - 1, dd) - IST_MS);
  const endOfDay = new Date(startOfDay.getTime() + 86400000 - 1);

  const payments = await prisma.payment.findMany({
    where: {
      tenantId,
      isDeleted: false,
      paymentDate: { gte: startOfDay, lte: endOfDay },
      studentFee: { isDeleted: false, enrollment: { isDeleted: false, academicYearId } },
    },
    include: {
      studentFee: {
        include: {
          enrollment: {
            include: {
              student: { select: { firstName: true, lastName: true, admissionNo: true, fatherName: true } },
              class: { select: { name: true } },
              section: { select: { name: true } },
            },
          },
          feeStructure: {
            include: { items: { include: { feeHead: { select: { name: true, code: true } } } } },
          },
          // NEW: Include per-student fee items
          items: {
            include: { feeHead: { select: { name: true, code: true } } },
          },
        },
      },
    },
    orderBy: { paymentDate: "desc" },
  });

  // Calculate month coverage for each unique enrollment (cache to avoid repeated queries)
  const enrollmentCoverageCache = new Map<string, MonthsCoveredShort>();

  for (const p of payments) {
    const eid = p.studentFee.enrollmentId;
    if (!enrollmentCoverageCache.has(eid)) {
      try {
        const coverage = await calculateMonthsCovered(eid, tenantId);
        enrollmentCoverageCache.set(eid, getMonthsCoveredShort(coverage));
      } catch {
        // If calculation fails, set null coverage
        enrollmentCoverageCache.set(eid, { from: null, to: null, total: 0 });
      }
    }
  }

  const byMethod: Record<string, { count: number; total: number }> = {};
  let grandTotal = 0;

  for (const p of payments) {
    if (!byMethod[p.method]) byMethod[p.method] = { count: 0, total: 0 };
    byMethod[p.method].count++;
    byMethod[p.method].total += p.amount;
    grandTotal += p.amount;
  }

  // ─── Aggregate annual totals per enrollment (across ALL installments) ───
  const dcEnrollmentIds = [...new Set(payments.map((p) => p.studentFee.enrollmentId).filter(Boolean))];
  const dcAllFees = await prisma.studentFee.findMany({
    where: { enrollmentId: { in: dcEnrollmentIds }, tenantId, isDeleted: false },
    select: { enrollmentId: true, totalAmount: true, netAmount: true, paidAmount: true, balanceAmount: true },
  });
  const dcAnnualByEnrollment: Record<string, { annualFee: number; totalPaid: number; totalBalance: number }> = {};
  for (const f of dcAllFees) {
    if (!dcAnnualByEnrollment[f.enrollmentId]) {
      dcAnnualByEnrollment[f.enrollmentId] = { annualFee: 0, totalPaid: 0, totalBalance: 0 };
    }
    dcAnnualByEnrollment[f.enrollmentId].annualFee += (f.netAmount || f.totalAmount || 0);
    dcAnnualByEnrollment[f.enrollmentId].totalPaid += (f.paidAmount || 0);
    dcAnnualByEnrollment[f.enrollmentId].totalBalance += (f.balanceAmount || 0);
  }

  return {
    date,
    payments: payments.map((p) => {
      // Prefer StudentFeeItem (per-student breakdown), fallback to feeStructure.items
      const perStudentItems = (p.studentFee as any).items || [];
      const feeItems =
        perStudentItems.length > 0
          ? perStudentItems.map((item: any) => ({
              name: item.name || item.feeHead?.name || "Fee",
              amount: item.amount || 0,
              code: item.feeHead?.code || "",
            }))
          : p.studentFee.feeStructure.items?.map((item: any) => ({
              name: item.feeHead?.name || "Fee",
              amount: item.amount || 0,
              code: item.feeHead?.code || "",
            })) || [];

      return {
        receiptNo: p.receiptNo,
        amount: p.amount,
        method: p.method,
        reference: p.reference,
        paymentDate: p.paymentDate,
        student: {
          name: (() => { const fn = p.studentFee.enrollment.student.firstName ?? ""; const ln = p.studentFee.enrollment.student.lastName ?? ""; return fn.toLowerCase() === ln.toLowerCase() ? fn : `${fn} ${ln}`.trim(); })(),
          admissionNo: p.studentFee.enrollment.student.admissionNo,
          fatherName: p.studentFee.enrollment.student.fatherName || "",
          class: p.studentFee.enrollment.class.name,
          section: p.studentFee.enrollment.section?.name || "",
          rollNumber: p.studentFee.enrollment.rollNumber || "",
        },
        feeStructure: p.studentFee.feeStructure.name,
        installmentNo: p.studentFee.installmentNo,
        feeItems,
        // Annual totals (across ALL installments) for receipt printing
        totalFee: dcAnnualByEnrollment[p.studentFee.enrollmentId]?.annualFee ?? (p.studentFee.netAmount || p.studentFee.totalAmount || 0),
        netAmount: p.studentFee.netAmount || p.studentFee.totalAmount || 0,
        balance: dcAnnualByEnrollment[p.studentFee.enrollmentId]?.totalBalance ?? (p.studentFee.balanceAmount || 0),
        totalPaidTillDate: dcAnnualByEnrollment[p.studentFee.enrollmentId]?.totalPaid ?? (p.studentFee.paidAmount || 0),
        dueDate: p.studentFee.dueDate || null,
        // NEW: Month coverage for receipt printing
        monthsCovered: enrollmentCoverageCache.get(p.studentFee.enrollmentId) || {
          from: null,
          to: null,
          total: 0,
        },
      };
    }),
    summary: Object.entries(byMethod).map(([method, data]) => ({
      method,
      count: data.count,
      total: data.total,
    })),
    grandTotal,
    totalReceipts: payments.length,
  };
};

// ═══════════════════════════════════════════════════════════════════════
// ADVANCED SEARCH for Fee Collection — Name / Sr No / Father Name / Class / Section
// Enrollment-based, so results are always openable via /student/:enrollmentId
// ═══════════════════════════════════════════════════════════════════════
export const searchStudentsAdvanced = async (
  tenantId: string,
  filters: { name?: string; srNo?: string; fatherName?: string; classId?: string; sectionId?: string; academicYearId?: string; limit?: number }
) => {
  const name = (filters.name || "").trim();
  const srNo = (filters.srNo || "").trim();
  const fatherName = (filters.fatherName || "").trim();
  const { classId, sectionId, academicYearId } = filters;

  if (!name && !srNo && !fatherName && !classId) {
    throw new Error("Name, Sr No, Father Name ya Class me se kam se kam ek filter dein");
  }

  const studentWhere: any = { isDeleted: false };
  const AND: any[] = [];
  if (name) {
    AND.push({
      OR: [
        { firstName: { contains: name, mode: "insensitive" } },
        { lastName: { contains: name, mode: "insensitive" } },
        { fullName: { contains: name, mode: "insensitive" } },
      ],
    });
  }
  if (srNo) AND.push({ admissionNo: { contains: srNo, mode: "insensitive" } });
  if (fatherName) AND.push({ fatherName: { contains: fatherName, mode: "insensitive" } });
  if (AND.length) studentWhere.AND = AND;

  const limit = Math.min(Math.max(Number(filters.limit) || 500, 1), 1000);

  const enrollments = await prisma.enrollment.findMany({
    where: {
      tenantId,
      isDeleted: false,
      ...(academicYearId ? { academicYearId } : {}),
      ...(classId ? { classId } : {}),
      ...(sectionId ? { sectionId } : {}),
      student: studentWhere,
    },
    include: {
      student: { select: { firstName: true, lastName: true, admissionNo: true, fatherName: true, phone: true } },
      class: { select: { name: true } },
      section: { select: { name: true } },
    },
    take: limit,
    orderBy: { student: { firstName: "asc" } },
  });

  return {
    success: true,
    total: enrollments.length,
    results: enrollments.map((e: any) => {
      const fn = e.student?.firstName ?? "";
      const ln = e.student?.lastName ?? "";
      return {
        enrollmentId: e.id,
        studentId: e.studentId,
        name: fn.toLowerCase() === ln.toLowerCase() ? fn : `${fn} ${ln}`.trim(),
        admissionNo: e.student?.admissionNo || "",
        fatherName: e.student?.fatherName || "",
        phone: e.student?.phone || "",
        rollNumber: e.rollNumber || "",
        className: e.class?.name || "",
        sectionName: e.section?.name || "",
      };
    }),
  };
};

// ═══════════════════════════════════════════════════════════════════════
// FEE-TYPE WISE CONCESSION (Transport / Tuition / Hostel ... alag-alag)
// ═══════════════════════════════════════════════════════════════════════
export const setItemConcessions = async (
  studentFeeId: string,
  tenantId: string,
  items: Array<{ itemId: string; concession: number }>
) => {
  if (!studentFeeId || !Array.isArray(items) || items.length === 0) throw new Error("studentFeeId aur items zaroori hain");
  const fee = await prisma.studentFee.findFirst({
    where: { id: studentFeeId, tenantId, isDeleted: false },
    include: { items: true },
  });
  if (!fee) throw new Error("Fee record nahi mila");
  if (fee.status === "PAID") throw new Error("Paid mahine me concession nahi badal sakte");

  const r2 = (n: number) => Math.round(n * 100) / 100;
  let concDelta = 0;
  const updates: Array<{ id: string; concession: number }> = [];
  for (const it of items) {
    const item: any = fee.items.find((x: any) => x.id === it.itemId);
    if (!item) throw new Error("Fee item is mahine ka nahi hai");
    const val = r2(Number(it.concession) || 0);
    if (val < 0 || val > item.amount + 0.001) throw new Error(`${item.name}: concession 0 se ${item.amount} ke beech hona chahiye`);
    concDelta += val - (item.concession || 0);
    updates.push({ id: item.id, concession: val });
  }
  concDelta = r2(concDelta);

  const discountAmount = r2(Math.max(0, (fee.discountAmount || 0) + concDelta));
  const netAmount = r2(fee.totalAmount - discountAmount + (fee.fineAmount || 0));
  const balanceAmount = r2(netAmount - (fee.paidAmount || 0));
  if (balanceAmount < -0.001) throw new Error(`Itna concession nahi de sakte — ₹${fee.paidAmount} pehle se jama hai`);
  const status = balanceAmount <= 0.001 ? (fee.paidAmount > 0 || netAmount <= 0 ? "PAID" : "PENDING") : fee.paidAmount > 0 ? "PARTIAL" : fee.status === "OVERDUE" ? "OVERDUE" : "PENDING";

  await prisma.$transaction([
    ...updates.map((u) => prisma.studentFeeItem.update({ where: { id: u.id }, data: { concession: u.concession } as any })),
    prisma.studentFee.update({
      where: { id: fee.id },
      data: { discountAmount, netAmount, balanceAmount: Math.max(0, balanceAmount), status: status as any },
    }),
  ]);

  return { success: true, message: `Concession save hua — ab payable ₹${netAmount}`, discountAmount, netAmount, balanceAmount: Math.max(0, balanceAmount) };
};


// ═══════════════════════════════════════════════════════════════════════
// INSTALLMENT TRANSPORT — ek mahine me transport fee jodo / hatao
// body: { studentFeeId, action: "add" | "remove", amount?, routeName? }
// ═══════════════════════════════════════════════════════════════════════
const isTransportHead = (n?: string) => /transport|bus|van|vehicle|conveyance/i.test(n || "");
export const setInstallmentTransport = async (
  studentFeeId: string,
  tenantId: string,
  action: "add" | "remove",
  amountIn?: number,
  routeNameIn?: string
) => {
  if (!studentFeeId || (action !== "add" && action !== "remove")) throw new Error("studentFeeId aur action (add/remove) zaroori hain");
  const fee: any = await prisma.studentFee.findFirst({
    where: { id: studentFeeId, tenantId, isDeleted: false },
    include: { items: { include: { feeHead: true } }, enrollment: { select: { studentId: true } } },
  });
  if (!fee) throw new Error("Fee record nahi mila");
  const tItems = fee.items.filter((i: any) => isTransportHead(i.name) || isTransportHead(i.feeHead?.name));

  let totalDelta = 0, concDelta = 0;
  const ops: any[] = [];
  if (action === "add") {
    if (tItems.length) throw new Error("Is mahine me transport fee pehle se hai");
    // Amount hamesha Transport module me set ki gayi fee se aata hai — haath se badla nahi ja sakta
    void amountIn; void routeNameIn;
    const ta: any = await prisma.transportAssignment.findFirst({
      where: { tenantId, studentId: fee.enrollment?.studentId, isDeleted: false, status: "ACTIVE" as any },
      include: { route: { select: { name: true } } },
      orderBy: { createdAt: "desc" },
    });
    if (!ta) throw new Error("Student ko koi transport route assign nahi hai — pehle Transport module me route assign karein");
    const amount = r2c(ta.monthlyFee || 0);
    const routeName = ta.route?.name;
    if (!(amount > 0)) throw new Error("Assign kiye route ki transport fee ₹0 hai — Transport module me fee set karein");
    let head = await prisma.feeHead.findFirst({ where: { tenantId, name: { equals: "Transport Fee", mode: "insensitive" }, isDeleted: false } });
    if (!head) head = await prisma.feeHead.findFirst({ where: { tenantId, name: { contains: "transport", mode: "insensitive" }, isDeleted: false } });
    if (!head) head = await prisma.feeHead.create({ data: { tenantId, name: "Transport Fee", code: "TRN", type: "RECURRING", category: "Transport", sourceModule: "Transport", isTaxable: false, isRefundable: false } as any });
    ops.push(prisma.studentFeeItem.create({ data: { studentFeeId: fee.id, feeHeadId: head.id, name: routeName ? `Transport Fee (${routeName})` : "Transport Fee", amount, frequency: "PER_INSTALLMENT" } }));
    totalDelta = amount;
  } else {
    if (!tItems.length) throw new Error("Is mahine me transport fee nahi hai");
    for (const it of tItems) {
      totalDelta -= it.amount || 0;
      concDelta -= it.concession || 0;
      ops.push(prisma.studentFeeItem.delete({ where: { id: it.id } }));
    }
  }
  const totalAmount = r2c(fee.totalAmount + totalDelta);
  const discountAmount = r2c(Math.max(0, (fee.discountAmount || 0) + concDelta));
  const netAmount = r2c(totalAmount - discountAmount + (fee.fineAmount || 0));
  const bal = r2c(netAmount - (fee.paidAmount || 0));
  if (bal < -0.009) throw new Error(`Transport nahi hata sakte — is mahine me ₹${fee.paidAmount} pehle se jama hai`);
  const status = bal <= 0.009 ? (fee.paidAmount > 0 || netAmount <= 0 ? "PAID" : "PENDING") : fee.paidAmount > 0 ? "PARTIAL" : fee.status === "OVERDUE" ? "OVERDUE" : "PENDING";
  ops.push(prisma.studentFee.update({ where: { id: fee.id }, data: { totalAmount, discountAmount, netAmount, balanceAmount: Math.max(0, bal), status: status as any } }));
  await prisma.$transaction(ops);
  return {
    success: true,
    message: action === "add" ? `Transport ₹${r2c(totalDelta)} jod diya — ab payable ₹${netAmount}` : `Transport hata diya — ab payable ₹${netAmount}`,
    netAmount, balanceAmount: Math.max(0, bal),
  };
};
