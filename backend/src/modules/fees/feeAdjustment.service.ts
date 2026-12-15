import { createHash } from "crypto";
import prisma from "../../utils/prisma";

type FeeAdjustmentInput = {
  tenantId: string;
  academicYearId: string;
  studentFeeId: string;
  type: "CREDIT" | "DEBIT";
  amount: number;
  reason: string;
  reference?: string;
  processedBy?: string;
  idempotencyKey: string;
};

const adjustmentHash = (input: FeeAdjustmentInput) =>
  createHash("sha256").update(JSON.stringify({
    academicYearId: input.academicYearId,
    studentFeeId: input.studentFeeId,
    type: input.type,
    amount: Math.round(Number(input.amount) * 100) / 100,
    reason: input.reason.trim(),
    reference: input.reference?.trim() || null,
  })).digest("hex");

const findExistingAdjustment = async (tenantId: string, idempotencyKey: string, requestHash: string) => {
  const existing = await prisma.feeAdjustment.findUnique({
    where: { tenantId_idempotencyKey: { tenantId, idempotencyKey } },
    include: { studentFee: true },
  });
  if (!existing) return null;
  if (existing.requestHash !== requestHash) {
    throw new Error("This adjustment Idempotency-Key was already used with different details");
  }
  return {
    adjustment: existing,
    fee: existing.studentFee ? {
      id: existing.studentFee.id,
      totalAmount: existing.studentFee.totalAmount,
      netAmount: existing.studentFee.netAmount,
      paidAmount: existing.studentFee.paidAmount,
      balanceAmount: existing.studentFee.balanceAmount,
      status: existing.studentFee.status,
    } : null,
    replayed: true,
  };
};

export const createFeeAdjustment = async (input: FeeAdjustmentInput) => {
  const amount = Math.round(Number(input.amount) * 100) / 100;
  const idempotencyKey = String(input.idempotencyKey || "").trim();
  const reason = String(input.reason || "").trim();

  if (!input.tenantId || !input.academicYearId || !input.studentFeeId) {
    throw new Error("Tenant, academic year and student fee are required");
  }
  if (input.type !== "CREDIT" && input.type !== "DEBIT") {
    throw new Error("Adjustment type must be CREDIT or DEBIT");
  }
  if (!Number.isFinite(amount) || amount <= 0) {
    throw new Error("Adjustment amount must be greater than zero");
  }
  if (!reason) throw new Error("Adjustment reason is required");
  if (idempotencyKey.length < 8 || idempotencyKey.length > 128) {
    throw new Error("Idempotency-Key must contain between 8 and 128 characters");
  }

  const normalized = { ...input, amount, reason, idempotencyKey };
  const requestHash = adjustmentHash(normalized);
  const previous = await findExistingAdjustment(input.tenantId, idempotencyKey, requestHash);
  if (previous) return previous;

  try {
    return await prisma.$transaction(async (tx: any) => {
      const fee = await tx.studentFee.findFirst({
        where: { id: input.studentFeeId, tenantId: input.tenantId, isDeleted: false },
        include: {
          enrollment: {
            select: { id: true, tenantId: true, academicYearId: true, isDeleted: true },
          },
        },
      });
      if (!fee || !fee.enrollment || fee.enrollment.isDeleted) {
        throw new Error("Student fee record not found");
      }
      if (
        fee.enrollment.tenantId !== input.tenantId ||
        fee.enrollment.academicYearId !== input.academicYearId
      ) {
        throw new Error("Student fee does not belong to the selected tenant and academic year");
      }

      const totalAmount = Number(fee.totalAmount);
      const netAmount = Number(fee.netAmount);
      const paidAmount = Number(fee.paidAmount);
      const balanceAmount = Number(fee.balanceAmount);
      const delta = input.type === "DEBIT" ? amount : -amount;

      if (input.type === "CREDIT" && amount > balanceAmount + 0.001) {
        throw new Error("Credit adjustment cannot exceed the outstanding balance");
      }

      const nextTotal = Math.round((totalAmount + delta) * 100) / 100;
      const nextNet = Math.round((netAmount + delta) * 100) / 100;
      const nextBalance = Math.round((balanceAmount + delta) * 100) / 100;
      if (nextNet < paidAmount - 0.001 || nextBalance < -0.001 || nextTotal < 0) {
        throw new Error("Adjustment would reduce the fee below the amount already paid");
      }

      const nextStatus = paidAmount >= nextNet - 0.001
        ? "PAID"
        : paidAmount > 0.001 ? "PARTIAL" : "PENDING";

      const guard = await tx.studentFee.updateMany({
        where: {
          id: fee.id,
          tenantId: input.tenantId,
          isDeleted: false,
          totalAmount: fee.totalAmount,
          netAmount: fee.netAmount,
          paidAmount: fee.paidAmount,
          balanceAmount: fee.balanceAmount,
        },
        data: {
          totalAmount: nextTotal,
          netAmount: nextNet,
          balanceAmount: nextBalance,
          status: nextStatus,
        },
      });
      if (guard.count !== 1) {
        throw new Error("Student fee changed during adjustment. Refresh and try again.");
      }

      const adjustment = await tx.feeAdjustment.create({
        data: {
          tenantId: input.tenantId,
          academicYearId: input.academicYearId,
          studentFeeId: fee.id,
          type: input.type,
          amount,
          reason,
          reference: input.reference?.trim() || null,
          processedBy: input.processedBy || null,
          idempotencyKey,
          requestHash,
        },
      });

      return {
        adjustment,
        fee: {
          id: fee.id,
          totalAmount: nextTotal,
          netAmount: nextNet,
          paidAmount,
          balanceAmount: nextBalance,
          status: nextStatus,
        },
        replayed: false,
      };
    });
  } catch (error: any) {
    if (error?.code === "P2002") {
      const raced = await findExistingAdjustment(input.tenantId, idempotencyKey, requestHash);
      if (raced) return raced;
    }
    throw error;
  }
};
