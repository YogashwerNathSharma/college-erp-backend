// READ-ONLY check: shows where the latest promotions went. Safe to delete after running.
// Run from the backend folder:  node check-promo.js
const { PrismaClient } = require("@prisma/client");
const p = new PrismaClient();

(async () => {
  const promos = await p.promotion.findMany({ orderBy: { promotedAt: "desc" }, take: 5 });
  console.log("Latest promotions:", promos.length);
  for (const x of promos) {
    const en = await p.enrollment.findMany({
      where: { studentId: x.studentId, academicYearId: x.toAcademicYearId },
    });
    const toClass = await p.class.findFirst({ where: { id: x.toClassId } });
    const toYear = await p.academicYear.findFirst({ where: { id: x.toAcademicYearId } });
    console.log({
      student: x.studentId,
      type: x.promotionType,
      toClass: toClass && [toClass.id, toClass.name, toClass.academicYearId, "deleted:" + toClass.isDeleted, "active:" + toClass.isActive],
      toYear: toYear && [toYear.name, "deleted:" + toYear.isDeleted],
      enrollmentsInThatYear: en.map((e) => [e.classId, e.status, "deleted:" + e.isDeleted]),
    });
  }
  const ix = await p.class.findMany({
    where: { name: "IX" },
    select: { id: true, academicYearId: true, isDeleted: true, isActive: true },
  });
  console.log("IX classes:", ix);
  process.exit(0);
})().catch((e) => {
  console.error("ERROR:", e.message);
  process.exit(1);
});
