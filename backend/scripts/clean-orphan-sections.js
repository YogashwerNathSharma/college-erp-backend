// Orphan sections = sections whose class record no longer exists (class was removed, sections stayed behind).
// DEFAULT IS A DRY RUN: nothing is written. It only reports.
//   node scripts/clean-orphan-sections.js            -> report only
//   node scripts/clean-orphan-sections.js --apply    -> soft-delete (isDeleted=true, isActive=false) ONLY the orphan
//                                                       sections that no student / attendance / timetable / exam uses
// Nothing is hard-deleted, so every change can be undone by setting isDeleted back to false.
try { require("dotenv").config(); } catch (e) { /* env already loaded */ }
const { PrismaClient } = require("@prisma/client");
const prisma = new PrismaClient();
const APPLY = process.argv.includes("--apply");
const TENANT = (process.argv.find((a) => /^[0-9a-f]{24}$/i.test(a))) || "6a6ce593a3dbd852cfddb5ca"; // R.M.S. ACADEMY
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
  const [sections, classes] = await Promise.all([findAll("sections", { tenantId: t }), findAll("classes", { tenantId: t }, { _id: 1 })]);
  const classIds = new Set(classes.map((c) => oid(c._id)));
  const orphan = sections.filter((s) => !classIds.has(oid(s.classId)));
  console.log(`school ${TENANT}: ${orphan.length} orphan section(s) (${orphan.filter((s) => s.isDeleted).length} already deleted)`);
  if (!orphan.length) return;
  const ids = orphan.map((s) => ({ $oid: oid(s._id) }));
  const idStrs = new Set(orphan.map((s) => oid(s._id)));
  const used = {}; // sectionId -> where it is still used
  const mark = (id, where) => { (used[id] ||= new Set()).add(where); };
  for (const [coll, label] of [["enrollments", "enrollments"], ["attendances", "attendance"], ["timetables", "timetables"], ["timetable_slots", "timetable slots"], ["exams", "exams"], ["exam_results", "exam results"], ["student_portal_chapter_tests", "chapter tests"]]) {
    const rows = await findAll(coll, { tenantId: t, sectionId: { $in: ids } }, { sectionId: 1 }).catch(() => []);
    rows.forEach((r) => mark(oid(r.sectionId), label));
    console.log(`  ${label}: ${rows.length} row(s) point to orphan sections`);
  }
  const tc = await findAll("teacher_classes", { isDeleted: { $ne: true }, sectionIds: { $in: ids } }, { sectionIds: 1 }).catch(() => []);
  tc.forEach((r) => (r.sectionIds || []).forEach((x) => idStrs.has(oid(x)) && mark(oid(x), "teacher assignment")));
  console.log(`  teacher assignments: ${tc.length} row(s) point to orphan sections`);
  orphan.filter((s) => s.classTeacherId).forEach((s) => mark(oid(s._id), "class teacher set"));

  const live = orphan.filter((s) => !s.isDeleted);
  const safe = live.filter((s) => !used[oid(s._id)]);
  const blocked = live.filter((s) => used[oid(s._id)]);
  console.log(`\nlive orphan sections: ${live.length} | safe to remove (not used anywhere): ${safe.length} | still used: ${blocked.length}`);
  blocked.slice(0, 15).forEach((s) => console.log(`  KEEP ${oid(s._id)} (${s.name}) used by: ${[...used[oid(s._id)]].join(", ")}`));

  if (!APPLY) { console.log("\nDRY RUN - nothing was changed. To soft-delete the safe ones run again with --apply"); return; }
  if (!safe.length) { console.log("nothing to change"); return; }
  const r = await prisma.$runCommandRaw({
    update: "sections",
    updates: [{ q: { tenantId: t, _id: { $in: safe.map((s) => ({ $oid: oid(s._id) })) } }, u: { $set: { isDeleted: true, isActive: false, deletedAt: { $date: new Date().toISOString() } } }, multi: true }],
  });
  console.log(`APPLIED: soft-deleted ${r.nModified} section(s). Undo = set isDeleted:false, isActive:true on the same ids.`);
  await prisma.$disconnect();
})().catch((e) => { console.error(e.message); process.exit(1); }).finally(() => prisma.$disconnect());
