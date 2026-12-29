// Implementation Blueprint v1.0 §2.2 — EMI/PDC Fee Engine manifest.
// CRITICAL: this module NEVER imports or modifies anything from
// backend/src/modules/fees/ — it only reads StudentFee.balanceAmount by
// id to validate an EMI plan at creation time, through its own
// repository, never writing to the Fees module's tables.
export const FEE_EMI_MANIFEST = {
  slug: "fee-emi",
  name: "EMI / PDC Fee Plans",
  category: "Coaching",
  icon: "CalendarRange",
  description: "Custom EMI/installment plans, post-dated cheque (PDC) tracking, overdue LMS auto-lock",
  defaultTenantTypes: ["coaching"],
  optionalTenantTypes: [],
  roles: ["ADMIN"],
} as const;
