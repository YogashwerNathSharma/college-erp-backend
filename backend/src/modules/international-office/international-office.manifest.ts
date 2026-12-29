// Implementation Blueprint v1.0 §2.4/§5.3/§6 — International Office
// manifest. FINAL module of the University Suite (blueprint §9 Phase 3).
export const INTERNATIONAL_OFFICE_MANIFEST = {
  slug: "international-office",
  name: "International Office",
  category: "University",
  icon: "Globe2",
  description: "International admissions, visa/FRRO compliance, exchange programs",
  defaultTenantTypes: ["university"],
  optionalTenantTypes: [],
  roles: ["ADMIN"],
} as const;
