// Implementation Blueprint v1.0 §5.1/§6 — Faculty Payouts manifest.
export const FACULTY_PAYOUTS_MANIFEST = {
  slug: "faculty-payouts",
  name: "Faculty Payouts",
  category: "Coaching",
  icon: "Wallet2",
  description: "Salaried, per-lecture, or hourly pay models; monthly payout calculation and approval",
  defaultTenantTypes: ["coaching"],
  optionalTenantTypes: ["university"],
  roles: ["ADMIN"],
} as const;
