/**
 * 🧾 Fee Receipt PDF Controller
 *
 * GET /api/fees/receipt/:paymentId/pdf — Generate and return fee receipt PDF
 */

import { Response } from "express";
import { generateFeeReceiptPDF } from "./fee-receipt-pdf.service";

export const getFeeReceiptPDF = async (req: any, res: Response) => {
  try {
    const { paymentId } = req.params;
    const tenantId = req.tenantId || req.user?.tenantId;
    const academicYearId = req.academicYearId as string | undefined;
    if (!tenantId) return res.status(400).json({ success: false, message: "Tenant ID required" });
    if (!academicYearId) return res.status(400).json({ success: false, message: "Validated academic year context is required" });

    const buffer = await generateFeeReceiptPDF(paymentId, tenantId, academicYearId);

    res.setHeader("Content-Type", "application/pdf");
    res.setHeader(
      "Content-Disposition",
      `inline; filename="fee-receipt-${paymentId}.pdf"`
    );
    return res.send(buffer);
  } catch (err: any) {
    console.error("Fee receipt PDF error:", err);
    return res.status(500).json({ success: false, message: err.message });
  }
};
