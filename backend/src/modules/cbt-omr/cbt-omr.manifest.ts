// Implementation Blueprint v1.0 §5.1/§6 — CBT/OMR Test Engine manifest.
export const CBT_OMR_MANIFEST = {
  slug: "cbt-omr",
  name: "CBT & OMR Test Engine",
  category: "Coaching",
  icon: "FileCheck2",
  description: "Question bank, NTA-style CBT UI, offline OMR scan evaluation, negative marking, AIR/percentile, weak-topic heatmap",
  defaultTenantTypes: ["coaching"],
  optionalTenantTypes: ["school", "college", "university"],
  roles: ["ADMIN", "TEACHER"],
} as const;
