// Implementation Blueprint v1.0 §2.3/§5.2/§6 — CBCS Curriculum manifest.
export const CBCS_CURRICULUM_MANIFEST = {
  slug: "cbcs-curriculum",
  name: "CBCS & NEP Curriculum",
  category: "College",
  icon: "BookMarked",
  description: "Departments/Programs/Specializations, credit caps, Major/Minor/Open Electives, prerequisites, multi-entry/exit, ABC/APAAR ID",
  defaultTenantTypes: ["college", "university"],
  optionalTenantTypes: [],
  roles: ["ADMIN", "TEACHER"],
} as const;
