// One-time migration: mark the pre-built template library (seeded under the
// placeholder tenantId) as shared defaults, so they show up for EVERY real
// tenant automatically — not just one hardcoded tenantId.
//
// Run: cd yn-udp/server && npx ts-node src/migrate-set-defaults.ts
import { PrismaClient } from "@prisma/client";
const prisma = new PrismaClient();

const PLACEHOLDER_TENANT_ID = "000000000000000000000000";

async function main() {
  const res = await prisma.designTemplate.updateMany({
    where: { tenantId: PLACEHOLDER_TENANT_ID, isDeleted: false },
    data: { isDefault: true },
  });
  console.log(`✅ Marked ${res.count} templates as shared defaults (isDefault: true).`);
  console.log("   Every tenant will now see these in their template library automatically.");
  await prisma.$disconnect();
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
