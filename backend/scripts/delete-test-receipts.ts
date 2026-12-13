/**
 * Delete TEST fee receipts (RCP/2026/00039 .. RCP/2026/00049, incl. -2, -3 ... parts)
 * and put each StudentFee back to what it was before those payments.
 *
 *   npx ts-node scripts/delete-test-receipts.ts            -> PREVIEW only (nothing changes)
 *   npx ts-node scripts/delete-test-receipts.ts --apply    -> backup JSON + delete + fix fees
 *
 * Restore: scripts/output/deleted-payments-<time>.json has every deleted row.
 */
import { PrismaClient } from "@prisma/client";
import fs from "fs";
import path from "path";

const prisma = new PrismaClient();
const APPLY = process.argv.includes("--apply");
const FROM = 39, TO = 49;
const r2 = (n: number) => Math.round(n * 100) / 100;

async function main() {
  const bases = Array.from({ length: TO - FROM + 1 }, (_, i) => `RCP/2026/${String(FROM + i).padStart(5, "0")}`);
  const all = await prisma.payment.findMany({
    where: { OR: bases.flatMap((b) => [{ receiptNo: b }, { receiptNo: { startsWith: b + "-" } }]) },
  });
  const payments = all.filter((p: any) => bases.some((b) => p.receiptNo === b || /^-\d+$/.test(p.receiptNo.slice(b.length)) && p.receiptNo.startsWith(b)));
  console.log(`Payments found: ${payments.length}, total Rs ${r2(payments.reduce((s: number, p: any) => s + p.amount, 0))}`);

  const byFee = new Map<string, any[]>();
  payments.forEach((p: any) => byFee.set(p.studentFeeId, [...(byFee.get(p.studentFeeId) || []), p]));
  const fees = await prisma.studentFee.findMany({ where: { id: { in: [...byFee.keys()] } } });

  const plan = fees.map((f: any) => {
    const sub = r2(byFee.get(f.id)!.reduce((s: number, p: any) => s + p.amount, 0));
    const net = r2(f.totalAmount - f.discountAmount + f.fineAmount);
    const paid = Math.max(0, r2(f.paidAmount - sub));
    const bal = Math.max(0, r2(net - paid));
    const status = bal <= 0.009 ? "PAID" : paid > 0 ? "PARTIAL" : "PENDING";
    return { id: f.id, inst: f.installmentNo, removed: sub, paidBefore: f.paidAmount, paidAfter: paid, balAfter: bal, status };
  });
  console.table(plan);
  console.log("Receipt nos:", payments.map((p: any) => p.receiptNo).sort().join(", "));

  if (!APPLY) { console.log("\nPREVIEW ONLY. Run with --apply to delete."); return; }

  const dir = path.join(__dirname, "output");
  fs.mkdirSync(dir, { recursive: true });
  const file = path.join(dir, `deleted-payments-${Date.now()}.json`);
  fs.writeFileSync(file, JSON.stringify({ payments, fees }, null, 2));
  console.log("Backup saved:", file);

  await prisma.$transaction(async (tx: any) => {
    await tx.payment.deleteMany({ where: { id: { in: payments.map((p: any) => p.id) } } });
    for (const x of plan) {
      await tx.studentFee.update({ where: { id: x.id }, data: { paidAmount: x.paidAfter, balanceAmount: x.balAfter, status: x.status as any } });
    }
  }, { maxWait: 15000, timeout: 60000 });
  console.log("DONE. Deleted", payments.length, "payments; fixed", plan.length, "fees.");
}
main().catch((e) => { console.error(e); process.exit(1); }).finally(() => prisma.$disconnect());
