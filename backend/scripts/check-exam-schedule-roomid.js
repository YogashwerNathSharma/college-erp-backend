// READ-ONLY check: which exam_schedules rows have no room (roomId null / missing)?
// Nothing is changed. Run:  node scripts/check-exam-schedule-roomid.js
try { require("dotenv").config(); } catch (e) { /* env already loaded */ }
const { PrismaClient } = require("@prisma/client");
const prisma = new PrismaClient();
const oid = (v) => (v && v.$oid) || String(v);
(async () => {
  const run = (pipeline, coll) => prisma.$runCommandRaw({ aggregate: coll, pipeline, cursor: {} }).then((r) => r.cursor.firstBatch || []);

  const bad = await run([
    { $match: { $or: [{ roomId: null }, { roomId: { $exists: false } }] } },
    { $group: { _id: { t: "$tenantId", del: "$isDeleted" }, n: { $sum: 1 }, firstId: { $first: "$_id" } } },
  ], "exam_schedules");
  const total = await run([{ $group: { _id: "$tenantId", n: { $sum: 1 } } }], "exam_schedules");
  const rooms = await run([{ $match: { isDeleted: { $ne: true } } }, { $group: { _id: "$tenantId", n: { $sum: 1 } } }], "exam_rooms");
  const named = await run([{ $match: { name: "Default", isDeleted: { $ne: true } } }, { $group: { _id: "$tenantId", n: { $sum: 1 } } }], "exam_rooms");

  const by = (rows) => Object.fromEntries(rows.map((r) => [oid(r._id), r.n]));
  const T = by(total), R = by(rooms), D = by(named);
  console.log("exam_schedules total:", Object.values(T).reduce((a, b) => a + b, 0));
  if (!bad.length) console.log("OK - no schedule without a room.");
  for (const x of bad) {
    const t = oid(x._id.t);
    console.log(`school ${t}: ${x.n} schedule(s) with NO room ${x._id.del ? "(already deleted rows)" : "(live rows)"} | sample id ${oid(x.firstId)}`
      + ` | this school has ${R[t] || 0} room(s), \"Default\" room: ${D[t] ? "yes" : "no"}`);
  }
  await prisma.$disconnect();
})().catch((e) => { console.error(e.message); process.exit(1); });
