// Repairs enrollments whose class belongs to a DIFFERENT academic year than the enrollment itself
// (e.g. promoted to year 2027-28 but pointing at the 2026-27 "IX" class).
//
//   node fix-enrollment-year.js            -> DRY RUN: only prints what would change
//   node fix-enrollment-year.js --apply    -> actually updates the records
//
// For each wrong enrollment it finds the class with the SAME NAME in the enrollment's own year
// (same school) and the section with the SAME NAME in that class. If either is missing it is
// skipped and reported - nothing is guessed. Safe to delete after use.
const { PrismaClient } = require("@prisma/client");
const p = new PrismaClient();
const APPLY = process.argv.includes("--apply");

(async () => {
  const enrollments = await p.enrollment.findMany({
    where: { isDeleted: false, status: "active" },
    select: { id: true, tenantId: true, studentId: true, academicYearId: true, classId: true, sectionId: true },
  });
  const classes = await p.class.findMany({ select: { id: true, name: true, tenantId: true, academicYearId: true, isDeleted: true } });
  const classById = new Map(classes.map((c) => [c.id, c]));

  let wrong = 0, fixable = 0, fixed = 0;
  for (const e of enrollments) {
    const cls = classById.get(e.classId);
    if (!cls || cls.academicYearId === e.academicYearId) continue;
    wrong++;
    const rightClass = classes.find(
      (c) => c.tenantId === e.tenantId && c.academicYearId === e.academicYearId && c.name === cls.name && !c.isDeleted
    );
    const oldSection = await p.section.findFirst({ where: { id: e.sectionId }, select: { name: true } });
    const rightSection = rightClass && oldSection
      ? await p.section.findFirst({ where: { tenantId: e.tenantId, classId: rightClass.id, name: oldSection.name } })
      : null;
    const info = {
      enrollment: e.id, student: e.studentId,
      from: { class: cls.name, classId: e.classId, section: oldSection && oldSection.name },
      to: rightClass ? { classId: rightClass.id, sectionId: rightSection && rightSection.id } : null,
    };
    if (!rightClass || !rightSection) {
      console.log("SKIP (no matching class/section in that year):", JSON.stringify(info));
      continue;
    }
    fixable++;
    console.log(APPLY ? "FIX:" : "WOULD FIX:", JSON.stringify(info));
    if (APPLY) {
      await p.enrollment.updateMany({
        where: { id: e.id, tenantId: e.tenantId },
        data: { classId: rightClass.id, sectionId: rightSection.id },
      });
      fixed++;
    }
  }
  console.log(`\nWrong enrollments: ${wrong} | fixable: ${fixable} | ${APPLY ? "fixed: " + fixed : "dry run, nothing changed"}`);
  process.exit(0);
})().catch((err) => {
  console.error("ERROR:", err.message);
  process.exit(1);
});
