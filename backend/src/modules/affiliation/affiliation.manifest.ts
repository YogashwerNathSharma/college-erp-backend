// Implementation Blueprint v1.0 §2.4/§5.3/§6 — Affiliation manifest.
// University-ONLY — per blueprint §3 matrix, OFF even for College.
export const AFFILIATION_MANIFEST = {
  slug: "affiliation",
  name: "Affiliated Colleges",
  category: "University",
  icon: "Building2",
  description: "College onboarding, inspection reports, affiliation renewal, intake capacity approvals, bulk enrollment/exam form verification, center fee settlement",
  defaultTenantTypes: ["university"],
  optionalTenantTypes: [],
  roles: ["ADMIN"],
} as const;
