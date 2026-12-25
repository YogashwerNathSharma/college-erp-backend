/**
 * 🧾 Fee Receipt PDF Controller
 *
 * GET /api/fees/receipt/:paymentId/pdf — Generate and return fee receipt PDF
 */

import { Response } from "express";
import { generateFeeReceiptPDF } from "./fee-receipt-pdf.service";
import { getFeeSettings } from "./feeSettings.service";
import { generateCustomReceiptPDF } from "./custom-receipt.service";

export const getFeeReceiptPDF = async (req: any, res: Response) => {
  try {
    const { paymentId } = req.params;
    const tenantId = req.user?.tenantId || req.tenantId;
    if (!tenantId) return res.status(400).json({ success: false, message: "Tenant ID required" });

    // Only diverge from the classic/modern PDF this tenant has always
    // gotten if they explicitly opted into a custom YN-UDP design AND
    // picked one (see feeSettings.service.ts's fallback-to-classic guard).
    // Everyone else's receipts are generated exactly as before.
    let buffer: Buffer;
    try {
      const settings = await getFeeSettings(tenantId);
      if (settings?.receipt?.receiptDesign === "custom" && settings.receipt.customTemplateId) {
        const result = await generateCustomReceiptPDF(paymentId, tenantId, settings.receipt.customTemplateId);
        buffer = result.pdfBuffer;
      } else {
        buffer = await generateFeeReceiptPDF(paymentId, tenantId);
      }
    } catch (customErr) {
      // If the custom design/service is unavailable for any reason, fail
      // safe to the classic/modern generator rather than breaking receipt
      // printing entirely.
      console.error("Custom receipt design failed, falling back to classic/modern:", customErr);
      buffer = await generateFeeReceiptPDF(paymentId, tenantId);
    }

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
