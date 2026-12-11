#!/usr/bin/env node
/**
 * DB latency check — how long ONE query takes from this machine to MongoDB Atlas,
 * and what happens when 40 / 100 / 200 queries hit the DB at the same time.
 * Read-only (ping + small findFirst). Run from backend/:
 *   node scripts/db-latency.js
 */
require("dotenv").config();
const { PrismaClient } = require("@prisma/client");
const prisma = new PrismaClient();

const t = async (fn) => { const s = performance.now(); await fn(); return performance.now() - s; };
const stats = (a) => {
  const s = [...a].sort((x, y) => x - y);
  const p = (q) => Math.round(s[Math.min(s.length - 1, Math.ceil(q * s.length) - 1)]);
  return `min ${Math.round(s[0])}  p50 ${p(0.5)}  p95 ${p(0.95)}  max ${Math.round(s[s.length - 1])} ms`;
};

(async () => {
  try {
    console.log("Connecting...");
    console.log(` First connect      : ${Math.round(await t(() => prisma.$connect()))} ms`);

    const ping = [];
    for (let i = 0; i < 5; i++) ping.push(await t(() => prisma.$runCommandRaw({ ping: 1 })));
    console.log(` Ping x5 (one by one): ${stats(ping)}`);

    const one = [];
    for (let i = 0; i < 5; i++) one.push(await t(() => prisma.user.findFirst({ select: { id: true } })));
    console.log(` 1 query x5 (one by one): ${stats(one)}`);

    for (const n of [40, 100, 200]) {
      const start = performance.now();
      const r = await Promise.all(Array.from({ length: n }, () => t(() => prisma.user.findFirst({ select: { id: true } }))));
      console.log(` ${String(n).padStart(3)} queries together : ${stats(r)}  | total ${Math.round(performance.now() - start)} ms`);
    }
  } catch (e) {
    console.error("❌", e.message);
  } finally {
    await prisma.$disconnect();
  }
})();
