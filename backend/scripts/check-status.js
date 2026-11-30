
const { PrismaClient } = require("@prisma/client");
const prisma = new PrismaClient();
async function main() {
  const TENANT_ID = "6a6ce593a3dbd852cfddb5ca";
  const studentCount = await prisma.student.count({ where: { tenantId: TENANT_ID } });
  const enrollCount = await prisma.enrollment.count({ where: { tenantId: TENANT_ID } });
  const feeCount = await prisma.studentFee.count({ where: { tenantId: TENANT_ID } });
  console.log("students:", studentCount, "| enrollments:", enrollCount, "| studentFee rows:", feeCount);
  const sample = await prisma.student.findMany({ where: { tenantId: TENANT_ID }, select: { admissionNo: true, firstName: true }, take: 5 });
  console.log("sample:", JSON.stringify(sample, null, 2));
  await prisma.$disconnect();
}
main().catch(e => { console.error(e); process.exit(1); });
