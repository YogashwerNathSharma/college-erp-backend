
/*
 * reset-and-import-students.js
 * ------------------------------------------------------------------
 * FULL RESET + IMPORT for the Student module.
 *
 * What it does:
 *   1. DRY RUN by default: prints exactly what WOULD happen (tenant,
 *      academic year, class/section mapping, delete counts) and does
 *      NOT touch the database.
 *   2. Only when run with --confirm, it PERMANENTLY deletes every
 *      student and everything linked to a student (enrollments, fees,
 *      payments, marks, attendance, results, documents, etc. — tenant
 *      scoped), then imports every row from scripts/students_import.json
 *      as a fresh Student + Enrollment, creating any missing Class /
 *      Section master records as needed.
 *
 * Usage:
 *   node scripts/reset-and-import-students.js                 (dry run)
 *   node scripts/reset-and-import-students.js --confirm       (execute)
 *   node scripts/reset-and-import-students.js --confirm --tenant=<id>   (if multiple tenants)
 */

const fs = require("fs");
const path = require("path");
const { PrismaClient } = require("@prisma/client");
const prisma = new PrismaClient();

const CONFIRM = process.argv.includes("--confirm");
const tenantArg = process.argv.find((a) => a.startsWith("--tenant="));
// RMS ACADEMY — confirmed tenant for this import (multi-tenant system, so this
// is hardcoded rather than auto-picked, to avoid touching any other school's data).
const TENANT_OVERRIDE = tenantArg ? tenantArg.split("=")[1] : "6a6ce593a3dbd852cfddb5ca";

function normGender(g) {
  if (!g) return "OTHER";
  const u = String(g).toUpperCase();
  if (u === "M" || u === "MALE") return "MALE";
  if (u === "F" || u === "FEMALE") return "FEMALE";
  return "OTHER";
}

async function main() {
  const dataPath = path.join(__dirname, "students_import.json");
  const rows = JSON.parse(fs.readFileSync(dataPath, "utf8"));
  console.log(`Loaded ${rows.length} rows from students_import.json`);

  // ───────────────────────────────────────────────────────────
  // 1. Resolve tenant
  // ───────────────────────────────────────────────────────────
  const tenants = await prisma.tenant.findMany({ select: { id: true, name: true } });
  const tenantId = TENANT_OVERRIDE;
  const tenant = tenants.find((t) => t.id === tenantId);
  if (!tenant) throw new Error(`Tenant ${tenantId} not found — check the hardcoded id.`);
  console.log("TENANT:", tenant ? `${tenant.name} (${tenant.id})` : tenantId);

  // ───────────────────────────────────────────────────────────
  // 2. Resolve academic year (active one for this tenant)
  // ───────────────────────────────────────────────────────────
  let academicYear = await prisma.academicYear.findFirst({ where: { tenantId, isActive: true } });
  if (!academicYear) {
    academicYear = await prisma.academicYear.findFirst({ where: { tenantId }, orderBy: { createdAt: "desc" } });
  }
  if (!academicYear) throw new Error("No academic year found for this tenant. Create one first.");
  console.log("ACADEMIC YEAR:", academicYear.name, `(${academicYear.id})`);

  // ───────────────────────────────────────────────────────────
  // 3. Class / Section plan — what exists, what will be created
  // ───────────────────────────────────────────────────────────
  const pairs = [...new Set(rows.filter((r) => r.className && r.sectionName).map((r) => `${r.className}|||${r.sectionName}`))]
    .map((p) => p.split("|||"));
  const existingClasses = await prisma.class.findMany({ where: { tenantId } });
  const existingSections = await prisma.section.findMany({ where: { tenantId, academicYearId: academicYear.id } });

  const classPlan = [];
  for (const [className] of pairs) {
    if (!classPlan.find((c) => c.name === className)) {
      const exists = existingClasses.find((c) => c.name.toLowerCase() === className.toLowerCase());
      classPlan.push({ name: className, exists: !!exists });
    }
  }
  const sectionPlan = pairs.map(([className, sectionName]) => {
    const cls = existingClasses.find((c) => c.name.toLowerCase() === className.toLowerCase());
    const sec = cls ? existingSections.find((s) => s.classId === cls.id && s.name.toLowerCase() === sectionName.toLowerCase()) : null;
    return { className, sectionName, exists: !!sec };
  });

  console.log("\nCLASS PLAN (" + classPlan.length + " distinct classes):");
  classPlan.forEach((c) => console.log(`  ${c.exists ? "exists" : "WILL CREATE"}  ${c.name}`));
  console.log("\nSECTION PLAN (" + sectionPlan.length + " distinct class+section pairs):");
  sectionPlan.forEach((s) => console.log(`  ${s.exists ? "exists" : "WILL CREATE"}  ${s.className} - ${s.sectionName}`));

  const missingAdmissionNo = rows.filter((r) => !r.admissionNo);
  if (missingAdmissionNo.length) {
    console.log(`\n⚠️  ${missingAdmissionNo.length} row(s) have NO admission number — a temporary one will be generated:`);
    missingAdmissionNo.forEach((r) => console.log(`   - ${r.fullName}`));
  }

  // ───────────────────────────────────────────────────────────
  // 4. Count what will be permanently deleted (tenant-scoped)
  // ───────────────────────────────────────────────────────────
  const existingStudentCount = await prisma.student.count({ where: { tenantId } });
  console.log(`\nCurrent students in this tenant: ${existingStudentCount}`);
  console.log(`This run will PERMANENTLY DELETE all ${existingStudentCount} students and everything linked to them`);
  console.log(`(enrollments, marks, attendance, results, fees, payments, documents, etc.),`);
  console.log(`then import the ${rows.length} rows above as brand-new students.`);

  if (!CONFIRM) {
    console.log("\n🟡 DRY RUN ONLY — nothing was changed. Re-run with --confirm to execute.");
    await prisma.$disconnect();
    return;
  }

  console.log("\n🔴 --confirm given. Proceeding with PERMANENT delete + import...\n");

  // ───────────────────────────────────────────────────────────
  // 5. DELETE PHASE (tenant-scoped, permanent)
  // ───────────────────────────────────────────────────────────
  const studentModels = [
    "reportCardLifeSkill", "reportCardHealth", "studentDocument", "studentHistory",
    "promotion", "studentAchievement", "studentDisciplinaryRecord", "studentTimelineEntry",
    "studentSibling", "studentVaccination", "studentCredential", "attendance", "marksEntry",
    "resultSummary", "seatingArrangement", "admitCard", "examResult", "transportAssignment",
    "studentPickupDrop", "emergencyContact", "hostelAllocation", "communicationLog",
    "certificate", "transferCertificate", "onlinePayment", "paymentLink", "parentStudent",
  ];
  for (const model of studentModels) {
    if (!prisma[model]) { console.log(`  (skip, no such model) ${model}`); continue; }
    const res = await prisma[model].deleteMany({ where: { tenantId } });
    console.log(`  deleted ${res.count} from ${model}`);
  }

  // Fee chain: payments -> studentFeeItem/studentFeeDiscount -> studentFee -> enrollment
  const payRes = await prisma.payment.deleteMany({ where: { tenantId } });
  console.log(`  deleted ${payRes.count} from payment`);
  const sfiRes = await prisma.studentFeeItem.deleteMany({ where: { tenantId } }).catch(() => ({ count: 0 }));
  console.log(`  deleted ${sfiRes.count} from studentFeeItem`);
  const sfdRes = await prisma.studentFeeDiscount.deleteMany({ where: { tenantId } }).catch(() => ({ count: 0 }));
  console.log(`  deleted ${sfdRes.count} from studentFeeDiscount`);
  const sfRes = await prisma.studentFee.deleteMany({ where: { tenantId } });
  console.log(`  deleted ${sfRes.count} from studentFee`);

  const enrollRes = await prisma.enrollment.deleteMany({ where: { tenantId } });
  console.log(`  deleted ${enrollRes.count} from enrollment`);

  const studentRes = await prisma.student.deleteMany({ where: { tenantId } });
  console.log(`  deleted ${studentRes.count} from student`);

  // ───────────────────────────────────────────────────────────
  // 6. Ensure Class / Section masters exist
  // ───────────────────────────────────────────────────────────
  const classByName = new Map();
  for (const c of await prisma.class.findMany({ where: { tenantId } })) classByName.set(c.name.toLowerCase(), c);
  for (const plan of classPlan) {
    if (!classByName.has(plan.name.toLowerCase())) {
      const created = await prisma.class.create({ data: { name: plan.name, tenantId } });
      classByName.set(plan.name.toLowerCase(), created);
      console.log(`  created class: ${plan.name}`);
    }
  }

  const sectionByKey = new Map(); // "classId|sectionName" -> section
  for (const s of await prisma.section.findMany({ where: { tenantId, academicYearId: academicYear.id } })) {
    sectionByKey.set(`${s.classId}|${s.name.toLowerCase()}`, s);
  }
  for (const [className, sectionName] of pairs) {
    const cls = classByName.get(className.toLowerCase());
    const key = `${cls.id}|${sectionName.toLowerCase()}`;
    if (!sectionByKey.has(key)) {
      const created = await prisma.section.create({
        data: { name: sectionName, classId: cls.id, tenantId, academicYearId: academicYear.id, isActive: true },
      });
      sectionByKey.set(key, created);
      console.log(`  created section: ${className} - ${sectionName}`);
    }
  }

  // ───────────────────────────────────────────────────────────
  // 7. IMPORT PHASE
  // ───────────────────────────────────────────────────────────
  let created = 0, skipped = 0;
  const skippedRows = [];
  let tempCounter = 1;

  for (const row of rows) {
    try {
      const nameParts = (row.fullName || "").trim().split(/\s+/).filter(Boolean);
      const firstName = nameParts[0] || "Student";
      const lastName = nameParts.slice(1).join(" ") || "";

      let admissionNo = row.admissionNo;
      if (!admissionNo) {
        admissionNo = `TEMP-${String(tempCounter).padStart(4, "0")}`;
        tempCounter++;
      }

      const dob = row.dob ? new Date(row.dob) : new Date("2015-01-01");

      const studentData = {
        firstName,
        lastName,
        fullName: `${firstName} ${lastName}`.trim(),
        gender: normGender(row.gender),
        dob,
        email: null,
        phone: row.phone || null,
        address: row.presentAddress || row.permanentAddress || "N/A",
        admissionNo,
        fatherName: row.fatherName || "N/A",
        motherName: row.motherName || "N/A",
        fatherPhone: row.phone || "N/A",
        rollNumber: row.rollNumber || null,
        admissionDate: new Date(),
        admissionType: "bulk",
        status: "active",
        isDeleted: false,
        tenant: { connect: { id: tenantId } },
        academicYear: { connect: { id: academicYear.id } },
      };

      const student = await prisma.student.create({ data: studentData });

      if (row.className && row.sectionName) {
        const cls = classByName.get(row.className.toLowerCase());
        const sec = sectionByKey.get(`${cls.id}|${row.sectionName.toLowerCase()}`);
        await prisma.enrollment.create({
          data: {
            student: { connect: { id: student.id } },
            class: { connect: { id: cls.id } },
            section: { connect: { id: sec.id } },
            academicYear: { connect: { id: academicYear.id } },
            tenant: { connect: { id: tenantId } },
            rollNumber: row.rollNumber || null,
            status: "active",
          },
        });
      }
      created++;
    } catch (err) {
      skipped++;
      skippedRows.push({ name: row.fullName, admissionNo: row.admissionNo, error: err.message });
    }
  }

  console.log(`\n✅ Import complete: ${created} created, ${skipped} skipped.`);
  if (skippedRows.length) {
    console.log("Skipped rows:", JSON.stringify(skippedRows, null, 2));
  }

  await prisma.$disconnect();
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
