import { createFeeRefund } from "./feeRefund.service";

export const createFeeRefundController = async (req: any, res: any) => {
  try {
    const tenantId = req.user?.tenantId;
    const processedBy = req.user?.userId;
    const {
      paymentId, amount, method, reason, reference,
      idempotencyKey: bodyIdempotencyKey,
    } = req.body || {};
    const idempotencyKey = String(
      req.get?.("Idempotency-Key") ||
      req.headers?.["idempotency-key"] ||
      bodyIdempotencyKey ||
      ""
    ).trim();

    const academicYearId = req.academicYearId as string | undefined;
    if (!tenantId || !academicYearId) {
      return res.status(400).json({ error: "Validated tenant and academic year context are required" });
    }
    if (!paymentId || !amount || !method || !reason) {
      return res.status(400).json({ error: "paymentId, amount, method and reason are required" });
    }
    if (!idempotencyKey) {
      return res.status(400).json({ error: "Idempotency-Key header is required for refunds" });
    }

    const result = await createFeeRefund({
      tenantId,
      academicYearId,
      paymentId: String(paymentId),
      amount: Number(amount),
      method: String(method),
      reason: String(reason),
      reference: reference ? String(reference) : undefined,
      processedBy,
      idempotencyKey,
    });
    return res.status(result.replayed ? 200 : 201).json({ success: true, data: result });
  } catch (error: any) {
    return res.status(400).json({ success: false, error: error.message || "Refund failed" });
  }
};
