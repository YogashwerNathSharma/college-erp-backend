// ═══════════════════════════════════════════════════════════════════════
// BATCHES ADAPTER — Module Manifest (Implementation Blueprint v1.0, §6)
// "batches wraps Class" (§2.2/§3) — no duplicate academic model; this
// module adds Coaching-specific OPERATIONS (capacity, shift, merge,
// multi-batch) on top of the EXISTING Class/Enrollment models.
// ═══════════════════════════════════════════════════════════════════════

export const BATCHES_MANIFEST = {
  slug: "batches",
  name: "Batch & Course Ops",
  category: "Coaching",
  icon: "Layers3",
  description: "Batch capacity, shift/upgrade/merge between batches, foundation vs crash course tagging, multi-batch enrollment",
  defaultTenantTypes: ["coaching"],
  optionalTenantTypes: [],
  roles: ["ADMIN"],
} as const;
