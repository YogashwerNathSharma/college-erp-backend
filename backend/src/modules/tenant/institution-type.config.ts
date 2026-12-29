/**
 * 🏫 Institution Type Config (Multi-Tenant Multi-SaaS — Phase T1)
 *
 * Single source of truth for:
 *   1. Which ERP modules a BRAND-NEW tenant of a given `type` gets by default.
 *   2. Which vocabulary (Class/Section vs Batch vs Semester…) that type uses.
 *
 * Source of the data: docs/INSTITUTION_TYPE_MATRIX.md (keep both in sync).
 *
 * IMPORTANT — safety contract:
 *   - This file is purely ADDITIVE config. It does not alter any existing
 *     module, route, or Prisma model.
 *   - The "school" template below is a snapshot of modules already shipped
 *     for School tenants today ("✅" column of the matrix). It exists so a
 *     NEW school tenant gets the same default a human admin would normally
 *     assign by hand — it must never be used to retroactively change an
 *     EXISTING tenant's TenantModule rows (see autoAssignDefaultModules()).
 */

export type InstitutionType = "school" | "coaching" | "college" | "university";

export const KNOWN_INSTITUTION_TYPES: InstitutionType[] = [
  "school",
  "coaching",
  "college",
  "university",
];

/** Default-ON module slugs per institution type (✅ column of the matrix). */
// 28 Dec 2026 — properly differentiated per type (previously College and
// University were a byte-for-byte copy of School, and Coaching was just
// missing most of School's list with no thought given to what a real
// coaching institute actually needs). Reasoning:
//  - School (K-12): unchanged — the confirmed-correct baseline.
//  - Coaching: adds what real coaching institutes commonly run (finance,
//    staff/HR, seminars/events, course-completion certificates, batch
//    scheduler, and library/hostel for the many residential coaching
//    institutes e.g. Kota-style). Still excludes transport, inventory,
//    gate-pass, workflow-engine, template-designer and dashboard-builder —
//    heavier/enterprise tooling that a typical coaching business does not
//    need day-to-day. Super Admin can still enable any of these per-tenant.
//  - College / University: identical to School MINUS "gate-pass" — a
//    K-12 safety/parent-pickup feature that doesn't apply to adult
//    students who come and go freely. College and University end up the
//    same here because the module CATALOG itself has no module that is
//    meaningfully University-only vs College-only yet; if you want one
//    (e.g. "Alumni Management", "Research Grants"), it needs to be built
//    as a new ERPModule first — this config can't invent access to a
//    module that doesn't exist.
export const DEFAULT_MODULE_TEMPLATES: Record<InstitutionType, string[]> = {
  school: [
    "dashboard", "settings", "master-data", "notifications",
    "students", "teachers", "attendance", "exams", "timetable",
    "fees", "finance",
    "transport", "library", "hostel", "inventory", "gate-pass",
    "hr",
    "communication", "events",
    "certificates", "file-manager", "id-cards",
    "workflow", "form-builder", "report-builder", "import-export", "scheduler",
    "template-designer", "dashboard-builder",
    "helpdesk",
  ],
  coaching: [
    "dashboard", "settings", "master-data", "notifications",
    "students", "teachers", "attendance", "exams", "timetable",
    "fees", "finance",
    "library", "hostel",
    "hr",
    "communication", "events",
    "certificates", "file-manager", "id-cards",
    "form-builder", "report-builder", "import-export", "scheduler",
    "helpdesk",
    "lead-crm", "batches", "lms", "cbt-omr", "faculty-payouts", "study-materials", "fee-emi",
  ],
  college: [
    "dashboard", "settings", "master-data", "notifications",
    "students", "teachers", "attendance", "exams", "timetable",
    "fees", "finance",
    "transport", "library", "hostel", "inventory",
    "hr",
    "communication", "events",
    "certificates", "file-manager", "id-cards",
    "workflow", "form-builder", "report-builder", "import-export", "scheduler",
    "template-designer", "dashboard-builder",
    "helpdesk",
    "alumni", "research-publications", "placement", "course-registration", "scholarship",
    "merit-admissions", "cbcs-curriculum", "semester-exams", "accreditation", "attendance-eligibility",
  ],
  university: [
    "dashboard", "settings", "master-data", "notifications",
    "students", "teachers", "attendance", "exams", "timetable",
    "fees", "finance",
    "transport", "library", "hostel", "inventory",
    "hr",
    "communication", "events",
    "certificates", "file-manager", "id-cards",
    "workflow", "form-builder", "report-builder", "import-export", "scheduler",
    "template-designer", "dashboard-builder",
    "helpdesk",
    "alumni", "research-publications", "placement", "course-registration", "scholarship",
    "merit-admissions", "cbcs-curriculum", "semester-exams", "accreditation", "attendance-eligibility",
    "governance", "coe-suite", "research-phd", "affiliation", "fund-accounting", "digital-repository", "international-office",
  ],
};

export interface InstitutionTerminology {
  // Existing fields — keep exact names, zero breaking change for School.
  class: string;
  section: string;
  subject: string;
  student: string;
  admission: string;
  academicYear: string;
  classTeacher: string;
  hasPromotion: boolean;
  hasDepartmentLevel: boolean;

  // Additive capability flags (Implementation Blueprint v1.0, §4).
  // Optional so nothing that reads an older cached `tenant.terminology`
  // object (before this field existed) ever crashes — always check with
  // `=== true`, never assume presence.
  hasFacultyLevel?: boolean;  // University: Campus -> Faculty -> Department
  hasCredits?: boolean;       // College & University: CBCS / SGPA / CGPA
  hasBacklogs?: boolean;      // College & University: ATKT / Supplementary
  hasEmiFees?: boolean;       // Coaching: Installment + PDC + overdue LMS lock
  hasLeadCrm?: boolean;       // Coaching: Leads, demo booking, counselor funnel
  hasPlacement?: boolean;     // College & University: TPO company drives
  hasResearch?: boolean;      // University: PhD, RAC, thesis, grants, IPR
  hasAffiliation?: boolean;   // University: Affiliated college onboarding & exams
  hasFundAccounting?: boolean; // University: Grant ledgers, UC, e-tendering, JRF/SRF stipends
  hasDigitalRepository?: boolean; // University: Multi-campus union catalog, ILL, thesis repository
  hasInternationalOffice?: boolean; // University: International admissions, visa/FRRO, exchange programs
}

export const TERMINOLOGY_MAP: Record<InstitutionType, InstitutionTerminology> = {
  school: {
    class: "Class",
    section: "Section",
    subject: "Subject",
    student: "Student",
    admission: "Admission",
    academicYear: "Academic Year",
    classTeacher: "Class Teacher",
    hasPromotion: true,
    hasDepartmentLevel: false,
    hasFacultyLevel: false,
    hasCredits: false,
    hasBacklogs: false,
    hasEmiFees: false,
    hasLeadCrm: false,
    hasPlacement: false,
    hasResearch: false,
    hasAffiliation: false,
    hasFundAccounting: false,
    hasDigitalRepository: false,
    hasInternationalOffice: false,
  },
  coaching: {
    class: "Batch",
    section: "Group",
    subject: "Course",
    student: "Learner",
    admission: "Enrollment",
    academicYear: "Session",
    classTeacher: "Batch Mentor",
    hasPromotion: false,
    hasDepartmentLevel: false,
    hasFacultyLevel: false,
    hasCredits: false,
    hasBacklogs: false,
    hasEmiFees: true,
    hasLeadCrm: true,
    hasPlacement: false,
    hasResearch: false,
    hasAffiliation: false,
    hasFundAccounting: false,
    hasDigitalRepository: false,
    hasInternationalOffice: false,
  },
  college: {
    class: "Semester",
    section: "Division",
    subject: "Course",
    student: "Student",
    admission: "Admission",
    academicYear: "Academic Year",
    classTeacher: "Mentor",
    hasPromotion: true,
    hasDepartmentLevel: true,
    hasFacultyLevel: false,
    hasCredits: true,
    hasBacklogs: true,
    hasEmiFees: false,
    hasLeadCrm: false,
    hasPlacement: true,
    hasResearch: false,
    hasAffiliation: false,
    hasFundAccounting: false,
    hasDigitalRepository: false,
    hasInternationalOffice: false,
  },
  university: {
    class: "Semester",
    section: "Division",
    subject: "Course",
    student: "Student",
    admission: "Admission",
    academicYear: "Academic Year",
    classTeacher: "Faculty Advisor",
    hasPromotion: true,
    hasDepartmentLevel: true,
    hasFacultyLevel: true,
    hasCredits: true,
    hasBacklogs: true,
    hasEmiFees: false,
    hasLeadCrm: false,
    hasPlacement: true,
    hasResearch: true,
    hasAffiliation: true,
    hasFundAccounting: true,
    hasDigitalRepository: true,
    hasInternationalOffice: true,
  },
};

/** Normalizes an arbitrary tenant.type string to a known type, defaulting to "school". */
export const normalizeInstitutionType = (type?: string | null): InstitutionType => {
  const t = (type || "").toLowerCase().trim();
  return (KNOWN_INSTITUTION_TYPES as string[]).includes(t)
    ? (t as InstitutionType)
    : "school";
};

/** Default module slugs for a tenant type (falls back to the school template). */
export const getDefaultModuleSlugsForType = (type?: string | null): string[] => {
  return DEFAULT_MODULE_TEMPLATES[normalizeInstitutionType(type)];
};

/** Vocabulary for a tenant type (falls back to school wording). */
export const getInstitutionTerminology = (type?: string | null): InstitutionTerminology => {
  return TERMINOLOGY_MAP[normalizeInstitutionType(type)];
};
