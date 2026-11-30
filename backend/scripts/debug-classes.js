
const { PrismaClient } = require("@prisma/client");
const prisma = new PrismaClient();
async function main() {
  const classes = await prisma.class.findMany({ select: { id: true, name: true, tenantId: true } });
  console.log("CLASSES:", JSON.stringify(classes.map(c => c.name), null, 2));
  const tenants = await prisma.tenant.findMany({ select: { id: true, name: true } });
  console.log("TENANTS:", JSON.stringify(tenants, null, 2));
  const years = await prisma.academicYear.findMany({ select: { id: true, name: true, isActive: true } });
  console.log("ACADEMIC YEARS:", JSON.stringify(years, null, 2));
  const studentCount = await prisma.student.count();
  console.log("TOTAL STUDENTS (not-deleted filter applied by middleware):", studentCount);
  await prisma.$disconnect();
}
main().catch(e => { console.error(e); process.exit(1); });
