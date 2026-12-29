// ═══════════════════════════════════════════════════════════════════════
// LEAD CRM — Module Manifest (Implementation Blueprint v1.0, §6 standard)
// Metadata only — no business logic here.
// ═══════════════════════════════════════════════════════════════════════

export const LEAD_CRM_MANIFEST = {
  slug: "lead-crm",
  name: "Lead & Admission CRM",
  category: "Coaching",
  icon: "Target",
  description: "Website/Meta/Google Ads/IVR/walk-in lead capture, counselor pipeline, follow-ups, demo booking, conversion to admission",
  // Default-ON for Coaching; optional add-on for the other 3 types — see
  // DEFAULT_MODULE_TEMPLATES in institution-type.config.ts.
  defaultTenantTypes: ["coaching"],
  optionalTenantTypes: ["school", "college", "university"],
  roles: ["ADMIN", "COUNSELOR"],
} as const;
