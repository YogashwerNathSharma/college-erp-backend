import { createFeeAdjustment } from "./feeAdjustment.service";

export const createFeeAdjustmentController = async (req: any, res: any) => {
  try {
    const tenantId = req.user?.tenantId;
    const processedBy = req.user?.userId;
    const {
      studentFeeId, type, amount, reason, reference,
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
      return res.status(400).json({ success: false, error: "Validated tenant and academic year context are required" });
    }
    if (!studentFeeId || !type || !amount || !reason) {
      return res.status(400).json({ success: false, error: "studentFeeId, type, amount and reason are required" });
    }
    if (!idempotencyKey) {
      return res.status(400).json({ success: false, error: "Idempotency-Key header is required for adjustments" });
    }

    const result = await createFeeAdjustment({
      tenantId,
      academicYearId,
      studentFeeId: String(studentFeeId),
      type: String(type).toUpperCase() as "CREDIT" | "DEBIT",
      amount: Number(amount),
      reason: String(reason),
      reference: reference ? String(reference) : undefined,
      processedBy,
      idempotencyKey,
    });
    return res.status(result.replayed ? 200 : 201).json({ success: true, data: result });
  } catch (error: any) {
    return res.status(400).json({ success: false, error: error.message || "Fee adjustment failed" });
  }
};
