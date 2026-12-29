// Implementation Blueprint v1.0 §2.3/§5.2/§6 — Merit Admissions manifest.
export const MERIT_ADMISSIONS_MANIFEST = {
  slug: "merit-admissions",
  name: "Merit Admissions",
  category: "College",
  icon: "GraduationCap",
  description: "Online application portal, entrance/cut-off merit list, category/reservation quota matrix, multi-round counseling, PRN/enrollment generation",
  defaultTenantTypes: ["college", "university"],
  optionalTenantTypes: [],
  roles: ["ADMIN"],
} as const;
