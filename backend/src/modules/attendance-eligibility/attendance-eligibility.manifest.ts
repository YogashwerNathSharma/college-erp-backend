// Implementation Blueprint v1.0 §2.3 — Attendance Eligibility Gate manifest.
// College/University ONLY — confirmed by user (28 Dec 2026): School must
// never be affected. Reads the existing Attendance model READ-ONLY.
export const ATTENDANCE_ELIGIBILITY_MANIFEST = {
  slug: "attendance-eligibility",
  name: "Attendance Eligibility Gate",
  category: "College",
  icon: "UserX",
  description: "Subject/lecture-wise attendance, <75% shortage alerts, medical/OD condonation workflow, auto exam debar/detain list",
  defaultTenantTypes: ["college", "university"],
  optionalTenantTypes: [],
  roles: ["ADMIN"],
} as const;
