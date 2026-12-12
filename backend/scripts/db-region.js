#!/usr/bin/env node
/**
 * READ-ONLY: shows which cloud region your MongoDB Atlas cluster runs in.
 *   node scripts/db-region.js
 */
require("dotenv").config();
const { PrismaClient } = require("@prisma/client");
const prisma = new PrismaClient();

(async () => {
  try {
    const h = await prisma.$runCommandRaw({ hello: 1 });
    const tags = h.tags || {};
    console.log("Atlas node     :", h.me || "-");
    console.log("Provider       :", tags.provider || "-");
    console.log("Region         :", tags.region || "-");
    console.log("Node type      :", tags.nodeType || "-");
    console.log("Max wire ver.  :", h.maxWireVersion);
    if (!tags.region) console.log("\n(Region tag nahi mila — Atlas website par Database -> Clusters me dekhein)");
  } catch (e) {
    console.error("X", e.message);
  } finally {
    await prisma.$disconnect();
  }
})();
