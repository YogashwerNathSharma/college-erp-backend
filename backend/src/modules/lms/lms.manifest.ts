// Implementation Blueprint v1.0 §5.1/§6 — LMS module manifest.
export const LMS_MANIFEST = {
  slug: "lms",
  name: "Live, VOD & Hybrid LMS",
  category: "Coaching",
  icon: "MonitorPlay",
  description: "Live classes, DRM-watermarked VOD lectures, watch-time tracking, DPP/PDF vault, doubt-solving",
  defaultTenantTypes: ["coaching"],
  optionalTenantTypes: ["school", "college", "university"],
  roles: ["ADMIN", "TEACHER"],
} as const;
