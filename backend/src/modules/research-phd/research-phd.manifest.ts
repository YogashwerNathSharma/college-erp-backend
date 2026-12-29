// Implementation Blueprint v1.0 §2.4/§5.3/§6 — Research & PhD manifest.
export const RESEARCH_PHD_MANIFEST = {
  slug: "research-phd",
  name: "Research & PhD",
  category: "University",
  icon: "FlaskConical",
  description: "PhD admissions, guide quota allocation, coursework, RAC/DRC reviews, synopsis/thesis, plagiarism API, Shodhganga export, sponsored grants, patents & Scopus/WoS sync",
  defaultTenantTypes: ["university"],
  optionalTenantTypes: ["college"],
  roles: ["ADMIN", "TEACHER"],
} as const;
