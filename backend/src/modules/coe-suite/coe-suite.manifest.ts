// Implementation Blueprint v1.0 §2.4/§5.3/§6/§8 — CoE Confidential Suite.
export const COE_SUITE_MANIFEST = {
  slug: "coe-suite",
  name: "CoE Confidential Suite",
  category: "University",
  icon: "Lock",
  description: "Exam center allocation, QP setter/moderator panel, encrypted QP delivery, dummy-coded answer bundles, on-screen evaluation, grace marks, UFM, convocation & QR degrees",
  defaultTenantTypes: ["university"],
  optionalTenantTypes: ["college"],
  roles: ["ADMIN"],
} as const;
