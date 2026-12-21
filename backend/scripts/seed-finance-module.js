// Registers the new "finance" module in the ErpModule registry and enables
// it for every tenant that already uses module-gating (i.e. already has at
// least one TenantModule assignment — the same rule moduleGate itself uses).
// Tenants with zero assignments are left untouched (they are in the
// "restricted/core-only" mode that applies identically to every other
// non-core module such as fees/inventory, so this script changes nothing
// about that existing behavior).
//
// Run AFTER `npx prisma generate && npx prisma db push`:
//   node scripts/seed-finance-module.js
try { require("dotenv").config(); } catch (e) { /* env already loaded */ }
const { PrismaClient } = require("@prisma/client");
const prisma = new PrismaClient();

(async () => {
  let financeModule = await prisma.erpModule.findFirst({ where: { slug: "finance" } });

  if (!financeModule) {
    financeModule = await prisma.erpModule.create({
      data: {
        name: "Finance",
        slug: "finance",
        description: "Income ledger, expense ledger, combined financial ledger, trial balance and inventory valuation reports.",
        version: "1.0.0",
        category: "Finance",
        icon: "Wallet",
        isCore: false,
        isEnabled: true,
        isInstalled: true,
        features: [
          "Income ledger",
          "Expense ledger",
          "Combined (general) ledger",
          "Trial balance / account-wise summary",
          "Inventory valuation summary",
          "Printable PDF reports",
        ],
      },
    });
    console.log("Created ErpModule 'finance':", financeModule.id);
  } else {
    console.log("ErpModule 'finance' already exists:", financeModule.id);
  }

  // Tenants that use module-gating at all (same condition moduleGate checks)
  const gatedTenantIds = await prisma.tenantModule.findMany({
    select: { tenantId: true },
    distinct: ["tenantId"],
  });

  let enabledCount = 0;
  for (const { tenantId } of gatedTenantIds) {
    const existing = await prisma.tenantModule.findFirst({ where: { tenantId, moduleId: financeModule.id } });
    if (existing) {
      if (!existing.isEnabled) {
        await prisma.tenantModule.update({ where: { id: existing.id }, data: { isEnabled: true } });
        enabledCount++;
      }
      continue;
    }
    await prisma.tenantModule.create({ data: { tenantId, moduleId: financeModule.id, isEnabled: true } });
    enabledCount++;
  }

  console.log(`Finance module enabled for ${enabledCount} tenant(s) (of ${gatedTenantIds.length} gated tenant(s) checked).`);
  console.log("Tenants with zero module assignments were left untouched (same as every other non-core module).");

  await prisma.$disconnect();
})().catch(async (e) => {
  console.error(e);
  await prisma.$disconnect();
  process.exit(1);
});
