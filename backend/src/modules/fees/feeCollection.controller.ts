

import prisma from "../../utils/prisma";
import {
  assignFeesToStudent,
  assignFeesToClass,
  getStudentFees,
  getStudentFeesByAdmissionNo,
  searchStudents,
  searchStudentsAdvanced,
  collectPayment,
  collectAutoSplitPayment,
  getCombinedReceipt,
  applyDiscount,
  setItemConcessions,
  setInstallmentTransport,
  getDefaulters,
  getDailyCollection,
} from "./feeCollection.service";

const getAcademicYearId = (req: any): string => {
  const id = req.academicYearId as string | undefined;
  if (!id) throw new Error("Validated academic year context is required");
  return id;
};

const assertEnrollmentInYear = async (enrollmentId: string, tenantId: string, academicYearId: string) => {
  const enrollment = await prisma.enrollment.findFirst({
    where: { id: enrollmentId, tenantId, academicYearId, isDeleted: false },
    select: { id: true },
  });
  if (!enrollment) throw new Error("Enrollment not found in the selected academic year");
};

const assertStudentFeeInYear = async (studentFeeId: string, tenantId: string, academicYearId: string) => {
  const fee = await prisma.studentFee.findFirst({
    where: {
      id: studentFeeId,
      tenantId,
      isDeleted: false,
      enrollment: { academicYearId, isDeleted: false },
    },
    select: { id: true },
  });
  if (!fee) throw new Error("Student fee record not found in the selected academic year");
};


// POST /assign/student — Updated to accept selectedItems for per-student fee head selection
export const assignFeesToStudentController = async (req: any, res: any) => {
  try {
    const tenantId = req.user?.tenantId;
    const { enrollmentId, selectedItems } = req.body;

    if (!enrollmentId) {
      return res.status(400).json({ error: "enrollmentId is required" });
    }

    // selectedItems is optional — if provided, only those fee heads are assigned
    // Format: [{ feeHeadId: "...", amount: 2500, feeHeadName?: "Tuition Fee", frequency?: "PER_INSTALLMENT" }]
    await assertEnrollmentInYear(enrollmentId, tenantId, getAcademicYearId(req));
    const result = await assignFeesToStudent(enrollmentId, tenantId, selectedItems || undefined);
    res.status(201).json(result);
  } catch (error: any) {
    res.status(400).json({ error: error.message });
  }
};

// POST /assign/class
export const assignFeesToClassController = async (req: any, res: any) => {
  try {
    const tenantId = req.user?.tenantId;
    // Use body values first, fall back to middleware-resolved academicYearId
    const classId = req.body.classId;
    const academicYearId = getAcademicYearId(req);
    if (req.body.academicYearId && req.body.academicYearId !== academicYearId) return res.status(400).json({ error: "Academic year does not match the validated request context" });

    if (!classId || !academicYearId) {
      return res.status(400).json({ error: "classId and academicYearId are required" });
    }

    const result = await assignFeesToClass(classId, academicYearId, tenantId);
    res.status(201).json(result);
  } catch (error: any) {
    res.status(400).json({ error: error.message });
  }
};

// GET /student/:enrollmentId
export const getStudentFeesController = async (req: any, res: any) => {
  try {
    const tenantId = req.user?.tenantId;
    const { enrollmentId } = req.params;

    await assertEnrollmentInYear(enrollmentId, tenantId, getAcademicYearId(req));
    const result = await getStudentFees(enrollmentId, tenantId);
    res.json(result);
  } catch (error: any) {
    res.status(400).json({ error: error.message });
  }
};

// GET /search?q=name/admNo/class
export const searchStudentFeesController = async (req: any, res: any) => {
  try {
    const tenantId = req.user?.tenantId;
    const { q, admissionNo } = req.query;
    // Use middleware-resolved academicYearId for scoping search results
    const academicYearId = getAcademicYearId(req);

    const query = q || admissionNo;
    if (!query) {
      return res.status(400).json({ error: "Search query (q) is required" });
    }

    const result = await searchStudents(query as string, tenantId, academicYearId);
    res.json(result);
  } catch (error: any) {
    res.status(400).json({ error: error.message });
  }
};

// POST /collect — Updated with discount support + 100% discount allowed
export const collectPaymentController = async (req: any, res: any) => {
  try {
    const tenantId = req.user?.tenantId;
    const userId = req.user?.userId;
    const { studentFeeId, amount, method, reference, remarks, discountAmount, discountId, paymentDate, fineAmount, selectedItems, idempotencyKey: bodyIdempotencyKey } = req.body;
    const idempotencyKey = String(req.get?.("Idempotency-Key") || req.headers?.["idempotency-key"] || bodyIdempotencyKey || "").trim() || undefined;

    if (!studentFeeId || !method) {
      return res.status(400).json({ error: "studentFeeId and method are required" });
    }

    // Fee collection only allowed on CURRENT DATE
    if (paymentDate) {
      const inputDate = new Date(paymentDate);
      const today = new Date();
      inputDate.setHours(0, 0, 0, 0);
      today.setHours(0, 0, 0, 0);
      if (inputDate.getTime() !== today.getTime()) {
        return res.status(400).json({ error: "Fee collection is only allowed on the current date. Back-dated or future-dated payments are not permitted." });
      }
    }

    const parsedAmount = parseFloat(amount) || 0;
    const parsedDiscount = parseFloat(discountAmount) || 0;
    const parsedFine = parseFloat(fineAmount) || 0;

    if (parsedAmount <= 0 && parsedDiscount <= 0) {
      return res.status(400).json({ error: "Amount or discount must be greater than zero" });
    }

    if (parsedAmount < 0) {
      return res.status(400).json({ error: "Amount cannot be negative" });
    }

    if (parsedDiscount < 0) {
      return res.status(400).json({ error: "Discount cannot be negative" });
    }

    await assertStudentFeeInYear(studentFeeId, tenantId, getAcademicYearId(req));
    const result = await collectPayment({
      studentFeeId,
      amount: parsedAmount,
      method,
      reference,
      remarks,
      collectedBy: userId,
      tenantId,
      discountAmount: parsedDiscount,
      discountId: discountId || undefined,
      fineAmount: parsedFine,
      selectedItems: selectedItems || undefined,
      academicYearId: getAcademicYearId(req),
      idempotencyKey,
    });

    res.status(201).json(result);
  } catch (error: any) {
    res.status(400).json({ error: error.message });
  }
};

// POST /discount
export const applyDiscountController = async (req: any, res: any) => {
  try {
    const tenantId = req.user?.tenantId;
    const { studentFeeId, feeDiscountId } = req.body;

    if (!studentFeeId || !feeDiscountId) {
      return res.status(400).json({ error: "studentFeeId and feeDiscountId are required" });
    }

    await assertStudentFeeInYear(studentFeeId, tenantId, getAcademicYearId(req));
    const result = await applyDiscount(studentFeeId, feeDiscountId, tenantId);
    res.json(result);
  } catch (error: any) {
    res.status(400).json({ error: error.message });
  }
};

// GET /defaulters?classId=&fromDate=&toDate=
export const getDefaultersController = async (req: any, res: any) => {
  try {
    const tenantId = req.user?.tenantId;
    const { classId, fromDate, toDate } = req.query;
    // Use middleware-resolved academicYearId for scoping
    const academicYearId = getAcademicYearId(req);

    const result = await getDefaulters(tenantId, {
      classId: classId as string,
      fromDate: fromDate as string,
      toDate: toDate as string,
      academicYearId,
    });

    res.json(result);
  } catch (error: any) {
    res.status(400).json({ error: error.message });
  }
};

// GET /daily-collection?date=YYYY-MM-DD
export const getDailyCollectionController = async (req: any, res: any) => {
  try {
    const tenantId = req.user?.tenantId;
    const { date } = req.query;

    if (!date) {
      return res.status(400).json({ error: "date query param is required (YYYY-MM-DD)" });
    }

    const result = await getDailyCollection(tenantId, date as string, getAcademicYearId(req));
    res.json({ success: true, data: result });
  } catch (error: any) {
    res.status(400).json({ error: error.message });
  }
};

// GET /all-payments
export const getAllPaymentsController = async (req: any, res: any) => {
  try {
    const tenantId = req.user?.tenantId;
    if (!tenantId) return res.status(401).json({ error: "Unauthorized" });

    // Use middleware-resolved academicYearId for scoping
    const academicYearId = getAcademicYearId(req);

    // Build enrollment filter for academic year scoping
    const enrollmentFilter: any = { isDeleted: false, academicYearId };

    const payments = await prisma.payment.findMany({
      where: {
        tenantId,
        isDeleted: false,
        studentFee: {
          isDeleted: false,
          enrollment: enrollmentFilter,
        },
      },
      orderBy: { paymentDate: "desc" },
      take: 100,
      include: {
        studentFee: {
          include: {
            enrollment: {
              include: {
                student: { select: { firstName: true, lastName: true, admissionNo: true, fatherName: true, rollNumber: true } },
                class: { select: { name: true } },
                section: { select: { name: true } },
                academicYear: { select: { name: true } },
              },
            },
            feeStructure: { select: { name: true } },
            items: true, // ← Include StudentFeeItems
          },
        },
      },
    });

    // ─── Aggregate annual totals per enrollment (across ALL installments) ───
    // Collect unique enrollment IDs from the payments
    const enrollmentIds = [...new Set(payments.map((p: any) => p.studentFee?.enrollmentId).filter(Boolean))];
    const allFeesForEnrollments = await prisma.studentFee.findMany({
      where: { enrollmentId: { in: enrollmentIds }, tenantId, isDeleted: false },
      select: { enrollmentId: true, totalAmount: true, netAmount: true, paidAmount: true, balanceAmount: true },
    });
    // Build per-enrollment aggregate map
    const annualByEnrollment: Record<string, { annualFee: number; totalPaid: number; totalBalance: number }> = {};
    for (const f of allFeesForEnrollments) {
      if (!annualByEnrollment[f.enrollmentId]) {
        annualByEnrollment[f.enrollmentId] = { annualFee: 0, totalPaid: 0, totalBalance: 0 };
      }
      annualByEnrollment[f.enrollmentId].annualFee += (f.netAmount || f.totalAmount || 0);
      annualByEnrollment[f.enrollmentId].totalPaid += (f.paidAmount || 0);
      annualByEnrollment[f.enrollmentId].totalBalance += (f.balanceAmount || 0);
    }

    const data = payments.map((p: any) => ({
      id: p.id,
      studentName: (() => { const fn = p.studentFee?.enrollment?.student?.firstName ?? ""; const ln = p.studentFee?.enrollment?.student?.lastName ?? ""; return fn.toLowerCase() === ln.toLowerCase() ? fn : `${fn} ${ln}`.trim(); })().trim() || "Unknown",
      admissionNo: p.studentFee?.enrollment?.student?.admissionNo || "",
      fatherName: p.studentFee?.enrollment?.student?.fatherName || "—",
      rollNumber: p.studentFee?.enrollment?.student?.rollNumber || p.studentFee?.enrollment?.rollNumber || "—",
      installmentNo: p.studentFee?.installmentNo || 1,
      dueDate: p.studentFee?.dueDate || null,
      balance: annualByEnrollment[p.studentFee?.enrollmentId]?.totalBalance ?? (p.studentFee?.balanceAmount || 0),
      netAmount: p.studentFee?.netAmount || p.studentFee?.totalAmount || 0,
      totalFee: annualByEnrollment[p.studentFee?.enrollmentId]?.annualFee ?? (p.studentFee?.netAmount || p.studentFee?.totalAmount || 0),
      totalPaidTillDate: annualByEnrollment[p.studentFee?.enrollmentId]?.totalPaid ?? (p.studentFee?.paidAmount || 0),
      feeHead: p.studentFee?.feeStructure?.name || "Fee",
      // Use StudentFeeItems if available
      feeItems: p.studentFee?.items?.length > 0
        ? p.studentFee.items.map((item: any) => ({ name: item.name, amount: item.amount }))
        : [],
      session: p.studentFee?.enrollment?.academicYear?.name || (() => { const now = new Date(); const y = now.getMonth() >= 3 ? now.getFullYear() : now.getFullYear() - 1; return `${y}-${String(y + 1).slice(2)}`; })(),
      className: p.studentFee?.enrollment?.class?.name || "—",
      section: p.studentFee?.enrollment?.section?.name || "",
      amount: p.amount,
      paidAmount: p.amount,
      method: p.method,
      receiptNo: p.receiptNo,
      paymentDate: p.paymentDate,
      date: p.paymentDate ? new Date(p.paymentDate).toLocaleDateString("en-IN") : "—",
    }));

    return res.json({ success: true, data });
  } catch (error: any) {
    console.error("All payments error:", error);
    return res.status(500).json({ error: error.message });
  }
};


// POST /collect-auto — pay any amount; split over oldest unpaid installments.
// body: { enrollmentId, amount, method, reference?, remarks?, dryRun? }
export const collectAutoSplitPaymentController = async (req: any, res: any) => {
  try {
    const tenantId = req.user?.tenantId;
    const userId = req.user?.userId;
    const { enrollmentId, amount, method, reference, remarks, dryRun, idempotencyKey: bodyIdempotencyKey } = req.body || {};
    const idempotencyKey = String(req.get?.("Idempotency-Key") || req.headers?.["idempotency-key"] || bodyIdempotencyKey || "").trim() || undefined;
    if (!enrollmentId) return res.status(400).json({ error: "enrollmentId is required" });
    if (!dryRun && !method) return res.status(400).json({ error: "method is required" });
    const parsed = parseFloat(amount) || 0;
    if (parsed <= 0) return res.status(400).json({ error: "Amount must be greater than zero" });
    await assertEnrollmentInYear(enrollmentId, tenantId, getAcademicYearId(req));
    const result = await collectAutoSplitPayment({
      enrollmentId, amount: parsed, method: method || "CASH", reference, remarks,
      collectedBy: userId, tenantId, academicYearId: getAcademicYearId(req), idempotencyKey, dryRun: !!dryRun,
    });
    return res.status(dryRun ? 200 : 201).json(result);
  } catch (error: any) {
    return res.status(400).json({ error: error.message || "Payment failed" });
  }
};


// GET /combined-receipt?receiptNo=RCP/2026/00012 — one receipt for a whole auto-split payment
export const getCombinedReceiptController = async (req: any, res: any) => {
  try {
    const tenantId = req.user?.tenantId;
    const receiptNo = String(req.query.receiptNo || "");
    if (!receiptNo) return res.status(400).json({ error: "receiptNo is required" });
    const data = await getCombinedReceipt(receiptNo, tenantId, getAcademicYearId(req));
    return res.json({ success: true, data });
  } catch (error: any) {
    return res.status(404).json({ error: error.message || "Receipt not found" });
  }
};

// POST /search-advanced  { name?, srNo?, fatherName?, classId?, sectionId?, academicYearId? }
export const searchStudentsAdvancedController = async (req: any, res: any) => {
  try {
    const tenantId = req.user?.tenantId;
    const { name, srNo, fatherName, classId, sectionId, limit } = req.body || {};
    const academicYearId = getAcademicYearId(req);
    if (req.body?.academicYearId && req.body.academicYearId !== academicYearId) return res.status(400).json({ error: "Academic year does not match the validated request context" });
    const result = await searchStudentsAdvanced(tenantId, { name, srNo, fatherName, classId, sectionId, academicYearId, limit });
    res.json(result);
  } catch (error: any) {
    res.status(400).json({ error: error.message });
  }
};

// POST /item-concession — fee type wise concession
export const setItemConcessionController = async (req: any, res: any) => {
  try {
    const tenantId = req.user?.tenantId;
    const { studentFeeId, items } = req.body;
    await assertStudentFeeInYear(studentFeeId, tenantId, getAcademicYearId(req));
    const result = await setItemConcessions(studentFeeId, tenantId, items);
    res.status(200).json(result);
  } catch (error: any) {
    res.status(400).json({ error: error.message });
  }
};

// POST /item-transport — ek mahine me transport fee jodo / hatao
export const setInstallmentTransportController = async (req: any, res: any) => {
  try {
    const tenantId = req.user?.tenantId;
    const { studentFeeId, action, amount, routeName } = req.body || {};
    await assertStudentFeeInYear(studentFeeId, tenantId, getAcademicYearId(req));
    const result = await setInstallmentTransport(studentFeeId, tenantId, action, amount, routeName);
    res.status(200).json(result);
  } catch (error: any) {
    res.status(400).json({ error: error.message });
  }
};
