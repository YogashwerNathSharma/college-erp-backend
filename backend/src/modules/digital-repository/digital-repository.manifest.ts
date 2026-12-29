// Implementation Blueprint v1.0 §2.4/§5.3/§6 — Digital Repository manifest.
export const DIGITAL_REPOSITORY_MANIFEST = {
  slug: "digital-repository",
  name: "Digital Repository",
  category: "University",
  icon: "Library",
  description: "Multi-campus union catalog, inter-library loan, thesis repository (Shodhganga-style)",
  defaultTenantTypes: ["university"],
  optionalTenantTypes: [],
  roles: ["ADMIN"],
} as const;
