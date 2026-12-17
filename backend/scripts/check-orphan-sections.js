// READ-ONLY: why does the dashboard say "N sections ki class delete ho chuki hai"?
// Nothing is changed. Run:  node scripts/check-orphan-sections.js [tenantId]
try { require("dotenv").config(); } catch (e) { /* env already loaded */ }
const { PrismaClient } = require("@prisma/client");
const prisma = new PrismaClient();
const TENANT = process.argv[2] || "6a6ce593a3dbd852cfddb5ca"; // R.M.S. ACADEMY
const oid = (v) => (v && v.$oid) || (v == null ? "null" : String(v));
const findAll = async (coll, filter, projection) => {
  const out = [];
  for (let skip = 0; ; skip += 2000) {
    const r = await prisma.$runCommandRaw({ find: coll, filter, projection, sort: { _id: 1 }, skip, limit: 2000, batchSize: 2000 });
    const b = (r.cursor && r.cursor.firstBatch) || [];
    out.push(...b);
    if (b.length < 2000) break;
  }
  return out;
};
(async () => {
  const t = { $oid: TENANT };
  const [sections, classes, years] = await Promise.all([
    findAll("sections", { tenantId: t }),
    findAll("classes", { tenantId: t }),
    findAll("academic_years", { tenantId: t }, { name: 1, isCurrent: 1, isDeleted: 1 }).catch(() => []),
  ]);
  const yearName = Object.fromEntries(years.map((y) => [oid(y._id), y.name + (y.isCurrent ? " (current)" : "") + (y.isDeleted ? " [deleted]" : "")]));
  const classById = new Map(classes.map((c) => [oid(c._id), c]));
  console.log(`school ${TENANT}: ${sections.length} sections, ${classes.length} classes (${classes.filter((c) => c.isDeleted).length} soft-deleted)`);

  // exactly what the dashboard does: classList has NO isDeleted filter, so only a MISSING class counts as orphan
  const orphan = sections.filter((s) => !classById.has(oid(s.classId)));
  console.log(`orphan sections (class record missing): ${orphan.length}`);
  const rows = {};
  for (const s of orphan) {
    const k = `${yearName[oid(s.academicYearId)] || oid(s.academicYearId)} | section isDeleted=${!!s.isDeleted}`;
    rows[k] = (rows[k] || 0) + 1;
  }
  console.log("by year / deleted flag:", rows);

  const missingClassIds = [...new Set(orphan.map((s) => oid(s.classId)))];
  console.log(`they point to ${missingClassIds.length} different missing classId(s):`);
  for (const cid of missingClassIds.slice(0, 15)) {
    const secs = orphan.filter((s) => oid(s.classId) === cid);
    console.log(`  class ${cid}: ${secs.length} section(s) e.g. ${secs.slice(0, 6).map((s) => s.name).join(", ")}`);
  }
  // does that class exist in ANOTHER school? (would mean data from a different tenant)
  if (missingClassIds.length) {
    const other = await findAll("classes", { _id: { $in: missingClassIds.slice(0, 50).map((x) => ({ $oid: x })) } }, { tenantId: 1, name: 1 });
    console.log("those classIds found in some other school:", other.length ? other.map((c) => `${c.name} (school ${oid(c.tenantId)})`) : "none");
  }
  // are the orphan sections still used by students?
  if (orphan.length) {
    const ids = orphan.map((s) => ({ $oid: oid(s._id) }));
    const enr = await findAll("enrollments", { tenantId: t, sectionId: { $in: ids }, isDeleted: { $ne: true } }, { status: 1, sectionId: 1 });
    const active = enr.filter((e) => e.status === "active").length;
    console.log(`enrollments (not deleted) still attached to orphan sections: ${enr.length} (active: ${active})`);
  }
  // sections of live classes that are deleted, so you can see where "deleted sections" are
  const deletedOk = sections.filter((s) => s.isDeleted && classById.has(oid(s.classId)));
  console.log(`soft-deleted sections whose class still exists (NOT counted as orphan): ${deletedOk.length}`);
  const liveOk = sections.filter((s) => !s.isDeleted && classById.has(oid(s.classId)));
  console.log(`healthy live sections: ${liveOk.length}`);
  await prisma.$disconnect();
})().catch((e) => { console.error(e.message); process.exit(1); });
