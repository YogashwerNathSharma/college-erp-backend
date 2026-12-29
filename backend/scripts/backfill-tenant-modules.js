/**
 * 🔧 Backfill: assign type-specific default modules to tenants that have
 * ZERO TenantModule rows (created via the Super Admin panel before the
 * 28 Dec 2026 fix wired autoAssignDefaultModulesForNewTenant() into that
 * flow — see Session_Summary_2026-12-28.md, item 8a).
 *
 * Run: node scripts/backfill-tenant-modules.js
 *
 * Safe to run more than once: it ONLY touches a tenant that currently has
 * zero TenantModule rows. A tenant that already has ANY module assignment
 * (from this script, a previous manual assignment, or the working
 * self-register flows) is left completely untouched — same safety
 * contract as autoAssignDefaultModulesForNewTenant() itself.
 *
 * Resolution order per tenant (same as the live function):
 *   1. Super-Admin-editable InstitutionTypeModuleTemplate row for its type
 *      (if active and non-empty)
 *   2. Falls back to the in-code DEFAULT_MODULE_TEMPLATES snapshot below
 *      (kept in sync with institution-type.config.ts)
 */

const { PrismaClient } = require("@prisma/client");
const prisma = new PrismaClient();

// Keep in sync with backend/src/modules/tenant/institution-type.config.ts
const DEFAULT_MODULE_TEMPLATES = {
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

const normalizeType = (type) => {
  const t = (type || "").toLowerCase().trim();
  return ["school", "coaching", "college", "university"].includes(t) ? t : "school";
};

const resolveSlugsForType = async (type) => {
  const normalized = normalizeType(type);
  try {
    const templateRow = await prisma.institutionTypeModuleTemplate?.findUnique?.({
      where: { type: normalized },
    });
    if (templateRow?.isActive && Array.isArray(templateRow.moduleSlugs) && templateRow.moduleSlugs.length > 0) {
      return templateRow.moduleSlugs;
    }
  } catch {
    // Table/model may not exist yet in this DB — fall back silently.
  }
  return DEFAULT_MODULE_TEMPLATES[normalized];
};

(async () => {
  const tenants = await prisma.tenant.findMany({
    where: { isDeleted: false },
    select: { id: true, name: true, type: true },
  });

  let fixed = 0, skipped = 0, failed = 0;

  for (const tenant of tenants) {
    try {
      const existingCount = await prisma.tenantModule.count({ where: { tenantId: tenant.id } });
      if (existingCount > 0) {
        console.log(`SKIP (already has ${existingCount} modules): ${tenant.name} [${tenant.type}]`);
        skipped++;
        continue;
      }

      const slugs = await resolveSlugsForType(tenant.type);
      const modules = await prisma.erpModule.findMany({
        where: { slug: { in: slugs }, isDeleted: false },
      });

      if (modules.length === 0) {
        console.log(`WARN (no matching ERPModule rows found for slugs): ${tenant.name} [${tenant.type}]`);
        failed++;
        continue;
      }

      await Promise.all(
        modules.map((m) =>
          prisma.tenantModule.create({ data: { tenantId: tenant.id, moduleId: m.id, isEnabled: true } })
        )
      );

      console.log(`FIXED: ${tenant.name} [${tenant.type}] -> ${modules.length} modules assigned`);
      fixed++;
    } catch (err) {
      console.error(`ERROR on tenant ${tenant.name} (${tenant.id}):`, err.message);
      failed++;
    }
  }

  console.log(`\nDone. Fixed: ${fixed}, already-had-modules (skipped): ${skipped}, failed/warned: ${failed}, total tenants checked: ${tenants.length}`);
  process.exit(0);
})().catch((err) => {
  console.error("FATAL:", err.message);
  process.exit(1);
});
