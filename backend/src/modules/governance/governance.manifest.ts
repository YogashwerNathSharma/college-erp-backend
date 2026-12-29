// Implementation Blueprint v1.0 §2.4/§5.3/§6 — Governance manifest.
// NOTE: `Campus` is a pre-existing Prisma model (unused by any backend
// code before this module) — reused here instead of duplicating it.
export const GOVERNANCE_MANIFEST = {
  slug: "governance",
  name: "Governance (Multi-Campus)",
  category: "University",
  icon: "Landmark",
  description: "University -> Campus -> Faculty/School -> Dept hierarchy; BoS, Academic Council, Senate/Syndicate agendas & resolutions; ordinance versioning",
  defaultTenantTypes: ["university"],
  optionalTenantTypes: ["college"],
  roles: ["ADMIN"],
} as const;
