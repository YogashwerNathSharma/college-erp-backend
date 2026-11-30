
const { PrismaClient } = require("@prisma/client");
const prisma = new PrismaClient();
async function main() {
  const TENANT_ID = "6a6ce593a3dbd852cfddb5ca";
  const studentCount = await prisma.student.count({ where: { tenantId: TENANT_ID } });
  const enrollCount = await prisma.enrollment.count({ where: { tenantId: TENANT_ID } });
  console.log("students:", studentCount, "enrollments:", enrollCount);

  const jobs = await prisma.importJob.findMany({ where: { tenantId: TENANT_ID }, orderBy: { createdAt: "desc" }, take: 3 });
  for (const j of jobs) {
    console.log("----JOB----", j.id, j.status, j.module, "total:", j.totalRows, "success:", j.successRows, "failed:", j.failedRows);
    console.log("mapping:", JSON.stringify(j.mapping));
    if (j.errors) console.log("errors sample:", JSON.stringify(j.errors).slice(0, 2000));
  }

  const sample = await prisma.student.findMany({ where: { tenantId: TENANT_ID }, select: { admissionNo: true, firstName: true, lastName: true, rollNumber: true }, take: 5 });
  console.log("sample students:", JSON.stringify(sample, null, 2));

  const sampleEnroll = await prisma.enrollment.findMany({ where: { tenantId: TENANT_ID }, select: { studentId: true, classId: true, sectionId: true }, take: 5 });
  console.log("sample enrollments:", JSON.stringify(sampleEnroll, null, 2));

  await prisma.$disconnect();
}
main().catch(e => { console.error(e); process.exit(1); });
