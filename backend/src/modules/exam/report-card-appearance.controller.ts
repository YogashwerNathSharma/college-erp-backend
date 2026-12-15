// report-card-appearance.controller.ts
// School-wide report card toolbox settings (logo/photo size & position,
// watermark, school name color/position, fit-to-page...).
// Stored per school (tenant) in the existing DesignerSettings collection
// (type = "reportCardAppearance") — no schema change needed.
// GET: every staff user (they all print with the same settings).
// PUT: only Admin — so teachers / other logins can't change the look.
import { Response } from "express";
import prisma from "../../utils/prisma";

const TYPE = "reportCardAppearance";
const ADMIN_ROLES = ["ADMIN", "SUPER_ADMIN", "TENANT_ADMIN"];

export const getReportCardAppearance = async (req: any, res: Response) => {
  try {
    const tenantId = req.user?.tenantId;
    if (!tenantId) return res.status(400).json({ success: false, message: "Tenant missing" });
    const row = await prisma.designerSettings.findFirst({ where: { tenantId, type: TYPE } });
    return res.json({
      success: true,
      data: (row?.settings as any) || {},
      canEdit: ADMIN_ROLES.includes(String(req.user?.role || "").toUpperCase()),
      updatedAt: row?.updatedAt || null,
    });
  } catch (e: any) {
    return res.status(500).json({ success: false, message: e?.message || "Error loading settings" });
  }
};

export const saveReportCardAppearance = async (req: any, res: Response) => {
  try {
    const tenantId = req.user?.tenantId;
    if (!tenantId) return res.status(400).json({ success: false, message: "Tenant missing" });
    const incoming = req.body?.settings;
    if (!incoming || typeof incoming !== "object" || Array.isArray(incoming)) {
      return res.status(400).json({ success: false, message: "settings object required" });
    }
    // Keep only simple report-card keys (no nested data, nothing else).
    const clean: Record<string, string> = {};
    for (const [k, v] of Object.entries(incoming)) {
      if (!k.startsWith("reportCard") || k.length > 80) continue;
      if (typeof v === "string" || typeof v === "number" || typeof v === "boolean") clean[k] = String(v).slice(0, 40);
    }
    const existing = await prisma.designerSettings.findFirst({ where: { tenantId, type: TYPE } });
    const merged = { ...((existing?.settings as any) || {}), ...clean };
    const row = existing
      ? await prisma.designerSettings.update({ where: { id: existing.id, tenantId }, data: { settings: merged } })
      : await prisma.designerSettings.create({ data: { tenantId, type: TYPE, settings: merged } });
    return res.json({ success: true, data: row.settings, updatedAt: row.updatedAt });
  } catch (e: any) {
    return res.status(500).json({ success: false, message: e?.message || "Error saving settings" });
  }
};
