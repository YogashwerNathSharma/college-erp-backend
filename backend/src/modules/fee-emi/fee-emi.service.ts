import { feeEmiRepository } from "./fee-emi.repository";

// Implementation Blueprint v1.0 §6 standard — plan-generation math, PDC
// tracking, and the overdue-check used by LMS auto-lock all live here.
// NOTHING in this file writes to StudentFee/FeeStructure/Payment —
// `findStudentFeeById` is read-only, used only to sanity-check the EMI
// amount against what's actually owed.

const VALID_PDC_STATUSES = ["NA", "DEPOSITED", "CLEARED", "BOUNCED"];

// Creates an EMI plan + its installments (equal split, monthly, rounding
// the remainder into the LAST installment so the total always matches
// exactly). Does not touch the underlying StudentFee row at all — it is
// purely a parallel payment-plan/reminder layer.
export const createPlanService = async (data: any, tenantId: string) => {
  const { studentId, studentFeeId, totalAmount, numberOfInstallments, startDate } = data;
  if (!studentId || !studentFeeId || !totalAmount || !numberOfInstallments || !startDate) {
    throw new Error("studentId, studentFeeId, totalAmount, numberOfInstallments and startDate are required");
  }
  if (Number(numberOfInstallments) < 2) throw new Error("An EMI plan needs at least 2 installments (use a direct payment otherwise)");

  const student = await feeEmiRepository.studentBelongsToTenant(tenantId, studentId);
  if (!student) throw new Error("Student not found for this tenant");

  // Read-only sanity check against the existing fee record — never writes to it.
  const studentFee = await feeEmiRepository.findStudentFeeById(tenantId, studentFeeId);
  if (!studentFee) throw new Error("Fee installment not found for this tenant");
  if (Number(totalAmount) > studentFee.balanceAmount + 0.01) {
    throw new Error(`EMI total (₹${totalAmount}) cannot exceed the outstanding balance (₹${studentFee.balanceAmount})`);
  }

  const plan = await feeEmiRepository.createPlan(tenantId, data);

  const n = Number(numberOfInstallments);
  const base = Math.floor((Number(totalAmount) / n) * 100) / 100;
  const rows = [];
  let runningTotal = 0;
  for (let i = 1; i <= n; i++) {
    const due = new Date(startDate);
    due.setMonth(due.getMonth() + (i - 1));
    const amount = i === n ? Math.round((Number(totalAmount) - runningTotal) * 100) / 100 : base;
    runningTotal += amount;
    rows.push({ tenantId, planId: plan.id, installmentNo: i, dueDate: due, amount });
  }
  await feeEmiRepository.createInstallments(rows);

  return feeEmiRepository.findPlanById(tenantId, plan.id);
};

export const getPlansService = (tenantId: string, studentId?: string) => feeEmiRepository.findPlans(tenantId, studentId);

export const recordPdcService = async (installmentId: string, data: any, tenantId: string) => {
  const installment = await feeEmiRepository.findInstallmentById(tenantId, installmentId);
  if (!installment) throw new Error("Installment not found");
  if (data.pdcStatus && !VALID_PDC_STATUSES.includes(data.pdcStatus)) {
    throw new Error(`pdcStatus must be one of: ${VALID_PDC_STATUSES.join(", ")}`);
  }
  const updateData: any = {};
  if (data.pdcChequeNumber !== undefined) updateData.pdcChequeNumber = data.pdcChequeNumber || null;
  if (data.pdcBankName !== undefined) updateData.pdcBankName = data.pdcBankName || null;
  if (data.pdcStatus !== undefined) updateData.pdcStatus = data.pdcStatus;
  if (data.pdcStatus === "CLEARED") { updateData.status = "PAID"; updateData.paidAt = new Date(); }
  return feeEmiRepository.updateInstallment(installmentId, updateData);
};

export const markInstallmentPaidService = async (installmentId: string, tenantId: string) => {
  const installment = await feeEmiRepository.findInstallmentById(tenantId, installmentId);
  if (!installment) throw new Error("Installment not found");
  return feeEmiRepository.updateInstallment(installmentId, { status: "PAID", paidAt: new Date() });
};

// Run periodically (or on-demand from the UI) to flip PENDING
// installments whose due date has passed into OVERDUE.
export const sweepOverdueInstallmentsService = (tenantId: string) => feeEmiRepository.markPastDueAsOverdue(tenantId);

// Used by the LMS module (and anything else that wants an "overdue fee"
// gate) to decide whether to lock a student's access. Read-only —
// changes nothing. A student with zero EMI plans is NEVER locked (no
// plan = nothing to be overdue on), so a School/College/University
// student (which never has a FeeEmiPlan at all) is always unaffected.
export const isStudentFeeLockedService = async (tenantId: string, studentId: string): Promise<boolean> => {
  const overdueCount = await feeEmiRepository.countOverdueInstallmentsForStudent(tenantId, studentId);
  return overdueCount > 0;
};
