/**
 * 🌱 Seed ERP Modules
 * 
 * Run: node scripts/seed-erp-modules.js
 * 
 * Creates all standard ERP modules in the erp_modules collection.
 * Safe to run multiple times — skips existing slugs.
 */

const { PrismaClient } = require("@prisma/client");
const prisma = new PrismaClient();

const ERP_MODULES = [
  // CORE (always available — cannot be disabled per tenant)
  { slug: "dashboard", name: "Dashboard", category: "Core", icon: "LayoutDashboard", isCore: true, description: "Main dashboard with analytics and overview" },
  { slug: "settings", name: "Settings", category: "Core", icon: "Settings", isCore: true, description: "System settings, user management, roles & permissions" },
  { slug: "master-data", name: "Master Data", category: "Core", icon: "Database", isCore: true, description: "Academic setup, classes, sections, subjects" },
  { slug: "notifications", name: "Notifications", category: "Core", icon: "Bell", isCore: true, description: "System notifications and alerts" },

  // ACADEMIC
  { slug: "students", name: "Students", category: "Academic", icon: "Users", description: "Student management, admissions, promotions, transfers" },
  { slug: "teachers", name: "Teachers", category: "Academic", icon: "UserCog", description: "Teacher management, attendance, salary, performance" },
  { slug: "attendance", name: "Attendance", category: "Academic", icon: "ClipboardCheck", description: "Student and staff attendance tracking" },
  { slug: "exams", name: "Examinations", category: "Academic", icon: "FileText", description: "Exam management, grading, report cards" },
  { slug: "timetable", name: "Time Table", category: "Academic", icon: "Clock", description: "Class timetable scheduling" },

  // FINANCE
  { slug: "fees", name: "Fees & Billing", category: "Finance", icon: "IndianRupee", description: "Fee collection, structures, discounts, receipts" },
  // 'finance' is mounted at /api/finance (app.ts) and listed in every
  // DEFAULT_MODULE_TEMPLATES entry (institution-type.config.ts), but was
  // missing from this catalog seed — module-gating couldn't actually
  // resolve it for module-assignment purposes (a separate
  // scripts/seed-finance-module.js self-enables it for already-gated
  // tenants, but it belongs in the main catalog seed too).
  { slug: "finance", name: "Finance", category: "Finance", icon: "Wallet", description: "Income ledger, expense ledger, trial balance and inventory valuation reports" },

  // OPERATIONS
  { slug: "transport", name: "Transport", category: "Operations", icon: "Bus", description: "Vehicle & route management, tracking" },
  { slug: "library", name: "Library", category: "Operations", icon: "Library", description: "Book management, issue/return, cataloging" },
  { slug: "hostel", name: "Hostel", category: "Operations", icon: "BedDouble", description: "Room allocation, hostel fees, mess management" },
  { slug: "inventory", name: "Inventory", category: "Operations", icon: "Package", description: "Asset management, stock tracking" },
  { slug: "gate-pass", name: "Gate Pass", category: "Operations", icon: "DoorOpen", description: "Visitor log, gate pass approvals" },

  // HR
  { slug: "hr", name: "HR & Payroll", category: "HR", icon: "UserCog", description: "Staff management, payroll, leave" },

  // COMMUNICATION
  { slug: "communication", name: "Communication", category: "Communication", icon: "MessageSquare", description: "Notices, SMS, WhatsApp, circulars" },
  { slug: "events", name: "Events & Calendar", category: "Communication", icon: "CalendarDays", description: "Event management, academic calendar" },

  // CERTIFICATES & DOCS
  { slug: "certificates", name: "Certificates", category: "Documents", icon: "Award", description: "TC, Character, Migration certificates" },
  { slug: "file-manager", name: "File Manager", category: "Documents", icon: "FileArchive", description: "Centralized document storage" },
  { slug: "id-cards", name: "ID Cards & QR", category: "Documents", icon: "IdCard", description: "Student & staff ID card generation" },

  // TOOLS
  { slug: "workflow", name: "Workflow Engine", category: "Tools", icon: "Activity", description: "Automated workflow management" },
  { slug: "form-builder", name: "Form Builder", category: "Tools", icon: "ClipboardEdit", description: "Custom form creation" },
  { slug: "report-builder", name: "Report Builder", category: "Tools", icon: "BarChart3", description: "Custom report generation" },
  { slug: "import-export", name: "Import / Export", category: "Tools", icon: "FolderOpen", description: "Bulk data import and export" },
  { slug: "scheduler", name: "Scheduler", category: "Tools", icon: "CalendarClock", description: "Task scheduling and automation" },

  // DESIGN
  { slug: "template-designer", name: "Template Designer", category: "Design", icon: "Brush", description: "Certificate and document template design" },
  { slug: "dashboard-builder", name: "Dashboard Builder", category: "Design", icon: "LayoutDashboard", description: "Custom dashboard creation" },

  // SUPPORT
  { slug: "helpdesk", name: "Help Desk", category: "Support", icon: "HelpCircle", description: "Support ticket management" },

  // HIGHER-ED ADVANCED (College/University only — Multi-Tenant Multi-SaaS Phase T4, 28 Dec 2026)
  { slug: "alumni", name: "Alumni Management", category: "Higher-Ed", icon: "Users", description: "Alumni directory, graduation batches, employment tracking" },
  { slug: "research-publications", name: "Research & Publications", category: "Higher-Ed", icon: "BookOpen", description: "Faculty research papers, journals, publication tracking" },
  { slug: "placement", name: "Placement / Career Services", category: "Higher-Ed", icon: "Briefcase", description: "Campus placement drives, companies, student placement records" },
  { slug: "course-registration", name: "Course Registration & Credits", category: "Higher-Ed", icon: "ClipboardEdit", description: "Credit-based course/elective registration per semester" },
  { slug: "scholarship", name: "Scholarship Management", category: "Higher-Ed", icon: "Award", description: "Merit/need-based scholarships and student awards" },

  // COACHING SUITE (Phase 1 — Implementation Blueprint v1.0, §3/§5.1)
  { slug: "lead-crm", name: "Lead & Admission CRM", category: "Coaching", icon: "Target", description: "Lead capture, counselor pipeline, follow-ups, demo booking, conversion to admission" },
  { slug: "batches", name: "Batch & Course Ops", category: "Coaching", icon: "Layers3", description: "Batch capacity, shift/upgrade/merge between batches, foundation vs crash course tagging, multi-batch enrollment" },
  { slug: "lms", name: "Live, VOD & Hybrid LMS", category: "Coaching", icon: "MonitorPlay", description: "Live classes, DRM-watermarked VOD lectures, watch-time tracking, DPP/PDF vault, doubt-solving" },
  { slug: "cbt-omr", name: "CBT & OMR Test Engine", category: "Coaching", icon: "FileCheck2", description: "Question bank, NTA-style CBT UI, offline OMR scan evaluation, negative marking, AIR/percentile, weak-topic heatmap" },
  { slug: "faculty-payouts", name: "Faculty Payouts", category: "Coaching", icon: "Wallet2", description: "Salaried, per-lecture, or hourly pay models; monthly payout calculation and approval" },
  { slug: "study-materials", name: "Study Materials & Kits", category: "Coaching", icon: "PackageCheck", description: "Printed module/book/bag kit BOM per course, barcode issuance per learner, courier/dispatch tracking" },
  { slug: "fee-emi", name: "EMI / PDC Fee Plans", category: "Coaching", icon: "CalendarRange", description: "Custom EMI/installment plans, post-dated cheque (PDC) tracking, overdue LMS auto-lock" },

  // COLLEGE SUITE (Phase 2 — Implementation Blueprint v1.0, §3/§5.2)
  { slug: "merit-admissions", name: "Merit Admissions", category: "College", icon: "GraduationCap", description: "Online application portal, entrance/cut-off merit list, category/reservation quota matrix, multi-round counseling, PRN/enrollment generation" },
  { slug: "cbcs-curriculum", name: "CBCS & NEP Curriculum", category: "College", icon: "BookMarked", description: "Departments/Programs/Specializations, credit caps, Major/Minor/Open Electives, prerequisites, multi-entry/exit, ABC/APAAR ID" },
  { slug: "semester-exams", name: "Semester Exams", category: "College", icon: "FileSpreadsheet", description: "CIA/mid-sem/practical/viva/external marks, SGPA/CGPA/credit calculation, backlog/ATKT/supplementary, revaluation, QR hall ticket, transcripts" },
  { slug: "accreditation", name: "Accreditation (NAAC/NBA/NIRF)", category: "College", icon: "ShieldCheck", description: "CO-PO-PSO mapping & attainment calculation, NAAC/NBA/NIRF evidence vault, IQAC reports, statutory committees (ICC/anti-ragging)" },
  { slug: "attendance-eligibility", name: "Attendance Eligibility Gate", category: "College", icon: "UserX", description: "Subject/lecture-wise attendance, <75% shortage alerts, medical/OD condonation workflow, auto exam debar/detain list — College/University only" },

  // UNIVERSITY SUITE (Phase 3 — Implementation Blueprint v1.0, §3/§5.3)
  { slug: "governance", name: "Governance (Multi-Campus)", category: "University", icon: "Landmark", description: "University -> Campus -> Faculty/School -> Dept hierarchy; BoS, Academic Council, Senate/Syndicate agendas & resolutions; ordinance versioning" },
  { slug: "coe-suite", name: "CoE Confidential Suite", category: "University", icon: "Lock", description: "Exam center allocation, QP setter/moderator panel, encrypted QP delivery, dummy-coded answer bundles, on-screen evaluation, grace marks, UFM, convocation & QR degrees" },
  { slug: "research-phd", name: "Research & PhD", category: "University", icon: "FlaskConical", description: "PhD admissions, guide quota allocation, coursework, RAC/DRC reviews, synopsis/thesis, plagiarism API, Shodhganga export, sponsored grants, patents & Scopus/WoS sync" },
  { slug: "affiliation", name: "Affiliated Colleges", category: "University", icon: "Building2", description: "College onboarding, inspection reports, affiliation renewal, intake capacity approvals, bulk enrollment/exam form verification, center fee settlement" },
  { slug: "fund-accounting", name: "Fund Accounting & Tenders", category: "University", icon: "Landmark", description: "Grant-based ledgers (UGC/DST/CSR), Utilization Certificates (UC), multi-campus chart of accounts, e-tendering/PR/PO/GRN, JRF/SRF stipends" },
  { slug: "digital-repository", name: "Digital Repository", category: "University", icon: "Library", description: "Multi-campus union catalog, inter-library loan, thesis repository (Shodhganga-style)" },
  { slug: "international-office", name: "International Office", category: "University", icon: "Globe2", description: "International admissions, visa/FRRO compliance, exchange programs" },
];

async function seed() {
  console.log("🌱 Seeding ERP modules...\n");

  let created = 0;
  let skipped = 0;

  for (const mod of ERP_MODULES) {
    const existing = await prisma.erpModule.findFirst({
      where: { slug: mod.slug, isDeleted: false },
    });

    if (existing) {
      console.log(`  ⏭️  ${mod.slug} (already exists)`);
      skipped++;
      continue;
    }

    await prisma.erpModule.create({
      data: {
        name: mod.name,
        slug: mod.slug,
        description: mod.description || "",
        version: "1.0.0",
        category: mod.category,
        icon: mod.icon || "Package",
        author: "Core Team",
        license: "Standard",
        isCore: mod.isCore || false,
        isEnabled: true,
        isInstalled: true,
        price: 0,
        features: [],
        healthStatus: "healthy",
        lastHealthCheck: new Date(),
      },
    });

    console.log(`  ✅ ${mod.slug} (${mod.name})`);
    created++;
  }

  console.log(`\n📊 Done! Created: ${created}, Skipped: ${skipped}, Total: ${ERP_MODULES.length}`);
}

seed()
  .catch((e) => {
    console.error("❌ Seed failed:", e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
