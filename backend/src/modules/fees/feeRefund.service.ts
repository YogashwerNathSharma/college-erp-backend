import { createHash } from "crypto";
import prisma from "../../utils/prisma";

type CreateFeeRefundInput = {
  tenantId: string;
  academicYearId: string;
  paymentId: string;
  amount: number;
  method: string;
  reason: string;
  reference?: string;
  processedBy?: string;
  idempotencyKey: string;
};

const buildRefundHash = (input: CreateFeeRefundInput) =>
  createHash("sha256").update(JSON.stringify({
    paymentId: input.paymentId,
    academicYearId: input.academicYearId,
    amount: Math.round(Number(input.amount) * 100) / 100,
    method: input.method,
    reason: input.reason.trim(),
    reference: input.reference?.trim() || null,
  })).digest("hex");

const findExistingRefund = async (tenantId: string, idempotencyKey: string, requestHash: string) => {
  const existing = await prisma.feeRefund.findUnique({
    where: { tenantId_idempotencyKey: { tenantId, idempotencyKey } },
    include: { payment: true, studentFee: true },
  });
  if (!existing) return null;
  if (existing.requestHash !== requestHash) {
    throw new Error("This refund Idempotency-Key was already used with different details");
  }
  return {
    refund: existing,
    payment: existing.payment ? {
      id: existing.payment.id,
      receiptNo: existing.payment.receiptNo,
      amount: existing.payment.amount,
      refundedAmount: existing.payment.refundedAmount || existing.amount,
      status: existing.payment.status,
    } : null,
    fee: existing.studentFee ? {
      id: existing.studentFee.id,
      paidAmount: existing.studentFee.paidAmount,
      balanceAmount: existing.studentFee.balanceAmount,
      status: existing.studentFee.status,
    } : null,
    replayed: true,
  };
};

export const createFeeRefund = async (input: CreateFeeRefundInput) => {
  const amount = Math.round(Number(input.amount) * 100) / 100;
  const key = String(input.idempotencyKey || "").trim();
  const reason = String(input.reason || "").trim();
  if (!input.tenantId || !input.academicYearId || !input.paymentId) {
    throw new Error("Tenant, academic year and original payment are required");
  }
  if (!Number.isFinite(amount) || amount <= 0) throw new Error("Refund amount must be greater than zero");
  if (!reason) throw new Error("Refund reason is required");
  if (key.length < 8 || key.length > 128) {
    throw new Error("Idempotency-Key must contain between 8 and 128 characters");
  }
  const allowedMethods = ["CASH", "ONLINE", "UPI", "CHEQUE", "BANK_TRANSFER", "DD", "CARD", "WALLET"];
  if (!allowedMethods.includes(input.method)) throw new Error("Invalid refund method");

  const normalized = { ...input, amount, reason, idempotencyKey: key };
  const requestHash = buildRefundHash(normalized);
  const previous = await findExistingRefund(input.tenantId, key, requestHash);
  if (previous) return previous;

  try {
    const result = await prisma.$transaction(async (tx: any) => {
      const payment = await tx.payment.findFirst({
        where: { id: input.paymentId, tenantId: input.tenantId, isDeleted: false },
        include: {
          studentFee: {
            include: {
              enrollment: {
                select: { id: true, tenantId: true, academicYearId: true, isDeleted: true },
              },
            },
          },
        },
      });
      if (!payment || !payment.studentFee || payment.studentFee.isDeleted) {
        throw new Error("Original payment not found");
      }
      if (
        payment.studentFee.tenantId !== input.tenantId ||
        payment.studentFee.enrollment?.tenantId !== input.tenantId ||
        payment.studentFee.enrollment?.academicYearId !== input.academicYearId ||
        payment.studentFee.enrollment?.isDeleted
      ) {
        throw new Error("Original payment does not belong to the selected tenant and academic year");
      }

      const alreadyRefunded = Number(payment.refundedAmount || 0);
      const refundable = Math.round((Number(payment.amount) - alreadyRefunded) * 100) / 100;
      if (amount > refundable + 0.001) {
        throw new Error(`Refund exceeds the remaining refundable amount (${refundable.toFixed(2)})`);
      }

      const fee = payment.studentFee;
      if (Number(fee.paidAmount) + 0.001 < amount) {
        throw new Error("Refund amount exceeds the student's recorded paid balance");
      }

      const newRefundedAmount = Math.round((alreadyRefunded + amount) * 100) / 100;
      const newPaidAmount = Math.round((Number(fee.paidAmount) - amount) * 100) / 100;
      const newBalanceAmount = Math.round((Number(fee.balanceAmount) + amount) * 100) / 100;
      const feeStatus = newPaidAmount >= Number(fee.netAmount) - 0.001
        ? "PAID"
        : newPaidAmount > 0.001 ? "PARTIAL" : "PENDING";
      const paymentStatus = newRefundedAmount >= Number(payment.amount) - 0.001
        ? "REFUNDED"
        : "PARTIALLY_REFUNDED";

      const paymentGuard = await tx.payment.updateMany({
        where: {
          id: payment.id,
          tenantId: input.tenantId,
          isDeleted: false,
          refundedAmount: payment.refundedAmount ?? null,
        },
        data: { refundedAmount: newRefundedAmount, status: paymentStatus },
      });
      if (paymentGuard.count !== 1) {
        throw new Error("This payment was refunded by another request. Refresh and try again.");
      }

      const feeGuard = await tx.studentFee.updateMany({
        where: {
          id: fee.id,
          tenantId: input.tenantId,
          isDeleted: false,
          paidAmount: fee.paidAmount,
          balanceAmount: fee.balanceAmount,
        },
        data: {
          paidAmount: newPaidAmount,
          balanceAmount: newBalanceAmount,
          status: feeStatus,
        },
      });
      if (feeGuard.count !== 1) {
        throw new Error("The student's fee balance changed during refund. Refresh and try again.");
      }

      const refund = await tx.feeRefund.create({
        data: {
          tenantId: input.tenantId,
          academicYearId: input.academicYearId,
          paymentId: payment.id,
          studentFeeId: fee.id,
          amount,
          method: input.method as any,
          reason,
          reference: input.reference?.trim() || null,
          processedBy: input.processedBy || null,
          idempotencyKey: key,
          requestHash,
        },
      });
      return {
        refund,
        payment: { id: payment.id, receiptNo: payment.receiptNo, amount: payment.amount, refundedAmount: newRefundedAmount, status: paymentStatus },
        fee: { id: fee.id, paidAmount: newPaidAmount, balanceAmount: newBalanceAmount, status: feeStatus },
        replayed: false,
      };
    });
    return result;
  } catch (error: any) {
    if (error?.code === "P2002") {
      const raced = await findExistingRefund(input.tenantId, key, requestHash);
      if (raced) return raced;
    }
    throw error;
  }
};
