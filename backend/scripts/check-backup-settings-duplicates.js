// READ-ONLY check: does any school have more than one backup_settings row?
// Run this BEFORE `npx prisma db push` (a unique index cannot be created while duplicates exist).
//   node scripts/check-backup-settings-duplicates.js
try { require("dotenv").config(); } catch (e) { /* env already loaded */ }
const { PrismaClient } = require("@prisma/client");
const prisma = new PrismaClient();
(async () => {
  const rows = await prisma.backupSettings.findMany({ select: { id: true, tenantId: true, updatedAt: true }, orderBy: { updatedAt: "desc" } });
  const by = {};
  for (const r of rows) (by[r.tenantId] ||= []).push(r);
  const dups = Object.entries(by).filter(([, v]) => v.length > 1);
  console.log("backup_settings rows:", rows.length, "| schools:", Object.keys(by).length);
  if (!dups.length) console.log("OK - no duplicates. Safe to run: npx prisma generate && npx prisma db push");
  else {
    console.log("DUPLICATES FOUND - do NOT run db push yet:");
    for (const [t, v] of dups) console.log("  school", t, "->", v.map((x) => x.id).join(", "), "(newest first; keep the first)");
  }
  await prisma.$disconnect();
})().catch((e) => { console.error(e.message); process.exit(1); });
