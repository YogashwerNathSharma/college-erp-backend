#!/usr/bin/env node
/**
 * READ-ONLY: shows the bcrypt cost of each load-test user's stored password hash.
 * Tells whether the "re-hash to cost 10 on login" change is live on Render.
 * Prints only cost numbers — never hashes or passwords.
 *   node scripts/check-hash-rounds.js
 */
require("dotenv").config();
const fs = require("fs");
const bcrypt = require("bcrypt");
const { PrismaClient } = require("@prisma/client");
const prisma = new PrismaClient();

(async () => {
  try {
    const emails = fs.readFileSync("scripts/load-test-users.csv", "utf-8")
      .split(/\r?\n/).slice(1).map((l) => l.split(",")[0].trim().toLowerCase()).filter(Boolean);
    const users = await prisma.user.findMany({ where: { email: { in: emails } }, select: { email: true, password: true } });
    const count = {};
    for (const u of users) {
      let r = "unknown";
      try { r = bcrypt.getRounds(u.password); } catch {}
      count[r] = (count[r] || 0) + 1;
    }
    console.log(`Users found: ${users.length}/${emails.length}`);
    for (const [r, n] of Object.entries(count)) console.log(`  cost ${r}: ${n} users`);
    if (count[12]) console.log("\n-> cost 12 wale users abhi re-hash nahi hue (naya code Render par live nahi tha / rehash fail).");
    else if (count[10]) console.log("\n-> Sab cost 10 par hain. Rehash kaam kar gaya.");
  } catch (e) {
    console.error("X", e.message);
  } finally {
    await prisma.$disconnect();
  }
})();
