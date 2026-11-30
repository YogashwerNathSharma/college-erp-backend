
/*
 * finish-reset-and-import.js
 * ------------------------------------------------------------------
 * Continuation of reset-and-import-students.js. The previous run already
 * deleted marks/attendance/results/admit-cards/payments for this tenant,
 * but stopped before deleting StudentFee (and its children) because those
 * models have no tenantId field — they only link via studentFeeId to
 * StudentFee, which is tenant-scoped. This script finishes the delete
 * (fee chain -> enrollment -> student) and then imports the fresh list.
 *
 * Usage:
 *   node scripts/finish-reset-and-import.js            (dry run)
 *   node scripts/finish-reset-and-import.js --confirm   (execute)
 */

const fs = require("fs");
const path = require("path");
const { PrismaClient } = require("@prisma/client");
const prisma = new PrismaClient();

const CONFIRM = process.argv.includes("--confirm");
const TENANT_ID = "6a6ce593a3dbd852cfddb5ca"; // RMS ACADEMY
const ACADEMIC_YEAR_ID = "6a70c516d7cd612558e6094b"; // 2026-27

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

  const existingStudentCount = await prisma.student.count({ where: { tenantId: TENANT_ID } });
  console.log(`Students still present for this tenant: ${existingStudentCount}`);

  // Fee chain is scoped via studentFee.tenantId, not directly on the child tables
  const feeIds = (await prisma.studentFee.findMany({ where: { tenantId: TENANT_ID }, select: { id: true } })).map((f) => f.id);
  console.log(`StudentFee rows for this tenant: ${feeIds.length}`);

  const enrollCount = await prisma.enrollment.count({ where: { tenantId: TENANT_ID } });
  console.log(`Enrollment rows for this tenant: ${enrollCount}`);

  if (!CONFIRM) {
    console.log("\n🟡 DRY RUN ONLY — nothing was changed. Re-run with --confirm to execute.");
    await prisma.$disconnect();
    return;
  }

  console.log("\n🔴 --confirm given. Finishing delete, then importing...\n");

  if (feeIds.length) {
    const sfiRes = await prisma.studentFeeItem.deleteMany({ where: { studentFeeId: { in: feeIds } } });
    console.log(`  deleted ${sfiRes.count} from studentFeeItem`);
    const sfdRes = await prisma.studentFeeDiscount.deleteMany({ where: { studentFeeId: { in: feeIds } } });
    console.log(`  deleted ${sfdRes.count} from studentFeeDiscount`);
  }
  const sfRes = await prisma.studentFee.deleteMany({ where: { tenantId: TENANT_ID } });
  console.log(`  deleted ${sfRes.count} from studentFee`);

  const enrollRes = await prisma.enrollment.deleteMany({ where: { tenantId: TENANT_ID } });
  console.log(`  deleted ${enrollRes.count} from enrollment`);

  const studentRes = await prisma.student.deleteMany({ where: { tenantId: TENANT_ID } });
  console.log(`  deleted ${studentRes.count} from student`);

  // Class / Section should already exist (confirmed in the earlier dry run), but ensure anyway.
  const pairs = [...new Set(rows.filter((r) => r.className && r.sectionName).map((r) => `${r.className}|||${r.sectionName}`))]
    .map((p) => p.split("|||"));

  const classByName = new Map();
  for (const c of await prisma.class.findMany({ where: { tenantId: TENANT_ID } })) classByName.set(c.name.toLowerCase(), c);
  for (const [className] of pairs) {
    if (!classByName.has(className.toLowerCase())) {
      const created = await prisma.class.create({ data: { name: className, tenantId: TENANT_ID } });
      classByName.set(className.toLowerCase(), created);
      console.log(`  created class: ${className}`);
    }
  }

  const sectionByKey = new Map();
  for (const s of await prisma.section.findMany({ where: { tenantId: TENANT_ID, academicYearId: ACADEMIC_YEAR_ID } })) {
    sectionByKey.set(`${s.classId}|${s.name.toLowerCase()}`, s);
  }
  for (const [className, sectionName] of pairs) {
    const cls = classByName.get(className.toLowerCase());
    const key = `${cls.id}|${sectionName.toLowerCase()}`;
    if (!sectionByKey.has(key)) {
      const created = await prisma.section.create({
        data: { name: sectionName, classId: cls.id, tenantId: TENANT_ID, academicYearId: ACADEMIC_YEAR_ID, isActive: true },
      });
      sectionByKey.set(key, created);
      console.log(`  created section: ${className} - ${sectionName}`);
    }
  }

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

      const student = await prisma.student.create({
        data: {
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
          status: "active",
          isDeleted: false,
          tenant: { connect: { id: TENANT_ID } },
          academicYear: { connect: { id: ACADEMIC_YEAR_ID } },
        },
      });

      if (row.className && row.sectionName) {
        const cls = classByName.get(row.className.toLowerCase());
        const sec = sectionByKey.get(`${cls.id}|${row.sectionName.toLowerCase()}`);
        await prisma.enrollment.create({
          data: {
            student: { connect: { id: student.id } },
            class: { connect: { id: cls.id } },
            section: { connect: { id: sec.id } },
            academicYear: { connect: { id: ACADEMIC_YEAR_ID } },
            tenant: { connect: { id: TENANT_ID } },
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
  if (skippedRows.length) console.log("Skipped rows:", JSON.stringify(skippedRows, null, 2));

  await prisma.$disconnect();
}

main().catch((e) => { console.error(e); process.exit(1); });
