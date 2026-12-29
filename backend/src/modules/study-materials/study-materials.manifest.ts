// Implementation Blueprint v1.0 §5.1/§6 — Study Materials & Kits manifest.
export const STUDY_MATERIALS_MANIFEST = {
  slug: "study-materials",
  name: "Study Materials & Kits",
  category: "Coaching",
  icon: "PackageCheck",
  description: "Printed module/book/bag kit BOM per course, barcode issuance per learner, courier/dispatch tracking for distance learning",
  defaultTenantTypes: ["coaching"],
  optionalTenantTypes: [],
  roles: ["ADMIN"],
} as const;
