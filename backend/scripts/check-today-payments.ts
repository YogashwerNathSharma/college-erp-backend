// READ-ONLY: aaj ki saari payments (deleted bhi) dikhata hai. Kuch change nahi karta.
import prisma from "../src/utils/prisma";

(async () => {
  const start = new Date();
  start.setHours(0, 0, 0, 0);
  const payments: any[] = await prisma.payment.findMany({
    where: { createdAt: { gte: start } },
    orderBy: { createdAt: "asc" },
    select: { id: true, tenantId: true, receiptNo: true, amount: true, isDeleted: true, createdAt: true, remarks: true, studentFeeId: true },
  });
  const feeIds = Array.from(new Set(payments.map((p) => p.studentFeeId)));
  const fees: any[] = await prisma.studentFee.findMany({ where: { id: { in: feeIds } }, select: { id: true, enrollmentId: true, installmentNo: true } });
  const feeMap = new Map(fees.map((f) => [f.id, f]));
  for (const p of payments) {
    const f: any = feeMap.get(p.studentFeeId);
    console.log(
      `${p.receiptNo} | Rs ${p.amount} | deleted=${p.isDeleted} | ${p.createdAt.toISOString()} | enr=${f?.enrollmentId} inst#${f?.installmentNo} | ${p.remarks || ""}`
    );
  }
  console.log("Total rows:", payments.length, "| Live total:", payments.filter((p) => !p.isDeleted).reduce((s, p) => s + p.amount, 0));
  process.exit(0);
})();
