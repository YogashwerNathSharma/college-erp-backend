
import prisma from "../../utils/prisma";

// Default settings
const DEFAULT_SETTINGS = {
  general: {
    fineAfterDays: 0,
    gracePeriod: 0,
    roundingOff: false,
    defaultPaymentMode: "CASH",
    enableOnlinePayment: false,
    enableSmsReminder: false,
  },
  receipt: {
    receiptPrefix: "RCP",
    showSchoolLogo: true,
    showStudentPhoto: false,
    receiptNote: "This is a computer generated receipt.",
    receiptDesign: "classic", // "classic" | "modern"
    receiptBgLevel: 40, // Modern receipt background: 0 (white) - 100 (full colour)
    // Optional: a YN-UDP custom-designed receipt. Only used when
    // receiptDesign === "custom" — otherwise completely ignored, so
    // existing schools keep getting the exact same classic/modern receipt
    // they always have, unless they explicitly opt into a custom design.
    customTemplateId: null as string | null,
  },
  paymentModes: {
    CASH: true,
    ONLINE: true,
    UPI: true,
    CHEQUE: true,
    BANK_TRANSFER: true,
    DD: true,
  },
};

/**
 * Get fee settings for a tenant
 * Uses Tenant metadata field or falls back to defaults
 */
export const getFeeSettings = async (tenantId: string) => {
  try {
    // Try to get from tenant's metadata/settings
    const tenant = await prisma.tenant.findUnique({
      where: { id: tenantId },
      select: { id: true },
    });

    if (!tenant) throw new Error("Tenant not found");

    // Saved settings (system_settings: module "fees", key "settings")
    const row = await prisma.systemSetting.findFirst({ where: { tenantId, module: "fees", key: "settings" }, select: { value: true } });
    let saved: any = {};
    try { saved = row?.value ? JSON.parse(row.value) : {}; } catch { saved = {}; }
    return {
      general: { ...DEFAULT_SETTINGS.general, ...(saved.general || {}) },
      receipt: { ...DEFAULT_SETTINGS.receipt, ...(saved.receipt || {}) },
      paymentModes: { ...DEFAULT_SETTINGS.paymentModes, ...(saved.paymentModes || {}) },
    };
  } catch (error) {
    return { ...DEFAULT_SETTINGS };
  }
};

/**
 * Update fee settings
 * In production: store in DB. For now: accept and return merged settings.
 */
export const updateFeeSettings = async (tenantId: string, settings: any) => {
  // Merge with defaults
  const merged = {
    general: { ...DEFAULT_SETTINGS.general, ...(settings.general || {}) },
    receipt: { ...DEFAULT_SETTINGS.receipt, ...(settings.receipt || {}) },
    paymentModes: { ...DEFAULT_SETTINGS.paymentModes, ...(settings.paymentModes || {}) },
  };

  if (!["classic", "modern", "custom"].includes(merged.receipt.receiptDesign)) merged.receipt.receiptDesign = "classic";
  // "custom" with no template actually picked yet is meaningless — fall
  // back to classic rather than silently breaking receipt generation.
  if (merged.receipt.receiptDesign === "custom" && !merged.receipt.customTemplateId) {
    merged.receipt.receiptDesign = "classic";
  }
  const bg = Number(merged.receipt.receiptBgLevel);
  merged.receipt.receiptBgLevel = Number.isFinite(bg) ? Math.min(100, Math.max(0, Math.round(bg))) : 40;

  // Save to DB (system_settings) — har computer par same design / settings
  if (tenantId) {
    const value = JSON.stringify(merged);
    await prisma.systemSetting.upsert({
      where: { tenantId_module_key: { tenantId, module: "fees", key: "settings" } },
      create: { tenantId, module: "fees", key: "settings", value, type: "JSON", description: "Fee module settings (receipt design etc.)" },
      update: { value, type: "JSON" },
    });
  }

  console.log(`[FEE SETTINGS] Updated for tenant ${tenantId}:`, JSON.stringify(merged).substring(0, 100));

  return merged;
};

