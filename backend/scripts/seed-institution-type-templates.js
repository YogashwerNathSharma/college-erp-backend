/**
 * 🌱 Seed Institution Type Module Templates
 *
 * Run: node scripts/seed-institution-type-templates.js
 *
 * Creates/updates one row per institution type (school/coaching/college/
 * university) in `institution_type_module_templates`, used by
 * autoAssignDefaultModulesForNewTenant() when a brand-new tenant is created.
 *
 * Safe to run multiple times — upserts by `type`, never touches
 * TenantModule rows of any EXISTING tenant.
 */

const { PrismaClient } = require("@prisma/client");
const prisma = new PrismaClient();

// Keep this in sync with backend/src/modules/tenant/institution-type.config.ts
// and docs/INSTITUTION_TYPE_MATRIX.md
// 28 Dec 2026 — kept in sync with backend/src/modules/tenant/institution-type.config.ts
// (that file is the single source of truth; see its comments for the
// reasoning behind each type's list).
const TEMPLATES = {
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

async function seed() {
  console.log("🌱 Seeding institution type module templates...\n");

  let created = 0;
  let updated = 0;

  for (const [type, moduleSlugs] of Object.entries(TEMPLATES)) {
    const existing = await prisma.institutionTypeModuleTemplate.findUnique({ where: { type } });

    if (existing) {
      await prisma.institutionTypeModuleTemplate.update({
        where: { type },
        data: { moduleSlugs, isActive: true },
      });
      console.log(`  🔁 ${type} (updated, ${moduleSlugs.length} modules)`);
      updated++;
    } else {
      await prisma.institutionTypeModuleTemplate.create({
        data: { type, moduleSlugs, isActive: true },
      });
      console.log(`  ✅ ${type} (created, ${moduleSlugs.length} modules)`);
      created++;
    }
  }

  console.log(`\n📊 Done! Created: ${created}, Updated: ${updated}, Total types: ${Object.keys(TEMPLATES).length}`);
}

seed()
  .catch((e) => {
    console.error("❌ Seed failed:", e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
