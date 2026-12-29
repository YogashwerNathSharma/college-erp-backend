// Implementation Blueprint v1.0 §2.3/§6 — Semester Exams manifest.
export const SEMESTER_EXAMS_MANIFEST = {
  slug: "semester-exams",
  name: "Semester Exams",
  category: "College",
  icon: "FileSpreadsheet",
  description: "CIA/mid-sem/practical/viva/external marks, SGPA/CGPA/credit calculation, backlog/ATKT/supplementary, revaluation, QR hall ticket, transcripts",
  defaultTenantTypes: ["college", "university"],
  optionalTenantTypes: [],
  roles: ["ADMIN", "TEACHER"],
} as const;
