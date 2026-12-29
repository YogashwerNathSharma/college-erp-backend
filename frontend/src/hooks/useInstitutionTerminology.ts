/**
 * 🏫 useInstitutionTerminology — Multi-Tenant Multi-SaaS Phase T2
 *
 * Returns the current tenant's vocabulary (Class/Section vs Batch vs
 * Semester…) so UI can show the right words for Coaching/College/
 * University, without forking any component or route.
 *
 * IMPORTANT: this reads tenant data straight from localStorage, the SAME
 * way Sidebar.tsx and most other components already do
 * (`JSON.parse(localStorage.getItem("tenant") || "{}")`) — it does NOT use
 * TenantContext's useTenantContext()/TenantProvider. That context exists in
 * the codebase but is never actually mounted anywhere in App.tsx (no
 * <TenantProvider> wraps the app), so calling useTenantContext() from
 * anywhere always throws "must be used within TenantProvider" and crashes
 * the whole app (this broke the Sidebar once terminology was wired into it
 * — every authenticated page renders the Sidebar). Reading localStorage
 * directly avoids depending on that unmounted context entirely.
 *
 * Safety contract:
 *  - Purely additive and read-only. No new network call, no change to
 *    tenant isolation (never reads/writes another tenant's data), no
 *    performance impact on any hot path (render-only, memo-free lookup).
 *  - No existing component is forced to use this. School-type tenants keep
 *    seeing "Class"/"Section"/etc. everywhere nothing has been migrated to
 *    use this hook yet — it only changes a screen once that screen is
 *    explicitly updated to call it.
 *  - Falls back to School wording if the tenant hasn't loaded yet, is
 *    missing/corrupted in localStorage, or is an older cached shape with no
 *    `terminology` field — so a consuming component never crashes.
 */

export interface InstitutionTerminology {
  class: string;
  section: string;
  subject: string;
  student: string;
  admission: string;
  academicYear: string;
  classTeacher: string;
  hasPromotion: boolean;
  hasDepartmentLevel: boolean;

  // Additive capability flags (Implementation Blueprint v1.0, §4). Kept
  // in sync with backend/src/modules/tenant/institution-type.config.ts.
  // Optional — a tenant object logged in before this field existed won't
  // have it, so always check `=== true`, never assume presence.
  hasFacultyLevel?: boolean;
  hasCredits?: boolean;
  hasBacklogs?: boolean;
  hasEmiFees?: boolean;
  hasLeadCrm?: boolean;
  hasPlacement?: boolean;
  hasResearch?: boolean;
  hasAffiliation?: boolean;
  hasFundAccounting?: boolean;
  hasDigitalRepository?: boolean;
  hasInternationalOffice?: boolean;
}

const SCHOOL_FALLBACK: InstitutionTerminology = {
  class: "Class",
  section: "Section",
  subject: "Subject",
  student: "Student",
  admission: "Admission",
  academicYear: "Academic Year",
  classTeacher: "Class Teacher",
  hasPromotion: true,
  hasDepartmentLevel: false,
};

export function useInstitutionTerminology(): InstitutionTerminology {
  try {
    const stored = localStorage.getItem("tenant");
    if (!stored) return SCHOOL_FALLBACK;
    const tenant = JSON.parse(stored);
    return tenant?.terminology || SCHOOL_FALLBACK;
  } catch {
    // Corrupted localStorage value — never let this crash a consuming page.
    return SCHOOL_FALLBACK;
  }
}
