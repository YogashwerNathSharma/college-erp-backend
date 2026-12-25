/**
 * Custom (YN-UDP) Fee Receipt Design — list endpoint
 *
 * GET /api/fees/design-templates?type=receipt
 * Lists this tenant's saved YN-UDP receipt designs (+ the shared default
 * library), proxied server-side exactly the way the certificates module
 * already does it for certificate designs.
 */

import { Response } from "express";
import { listReceiptDesignTemplates } from "./custom-receipt.service";

export const listReceiptDesignTemplatesHandler = async (req: any, res: Response) => {
  try {
    const tenantId = req.tenantId;
    const templates = await listReceiptDesignTemplates(tenantId);
    res.json({ success: true, data: templates });
  } catch (err: any) {
    // The yn-udp service being offline is an operational detail, not a
    // receipt-generation bug — report it plainly so the UI can hide the
    // "custom design" option instead of showing a scary 500.
    res.status(503).json({
      success: false,
      message: "Template Designer service is unavailable. " + (err.message || ""),
    });
  }
};
