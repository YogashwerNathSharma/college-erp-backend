// Implementation Blueprint v1.0 §2.3/§6 — Accreditation manifest.
// NOTE (per user clarification, 28 Dec 2026): auto-debar/eligibility-gate
// behavior belongs to College/University ONLY, never School — same
// defaultTenantTypes scoping used here and for every other College Suite
// module today.
export const ACCREDITATION_MANIFEST = {
  slug: "accreditation",
  name: "Accreditation (NAAC/NBA/NIRF)",
  category: "College",
  icon: "ShieldCheck",
  description: "CO-PO-PSO mapping & attainment calculation, NAAC/NBA/NIRF evidence vault, IQAC reports, statutory committees (ICC/anti-ragging)",
  defaultTenantTypes: ["college", "university"],
  optionalTenantTypes: [],
  roles: ["ADMIN"],
} as const;
