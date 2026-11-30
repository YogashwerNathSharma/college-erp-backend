
const { PrismaClient } = require("@prisma/client");
const prisma = new PrismaClient();

async function main() {
  const examId = process.argv[2] || "6ac64b816b10f7b77972d8ea";
  const exam = await prisma.exam.findFirst({ where: { id: examId } });
  console.log("EXAM:", JSON.stringify({ id: exam?.id, name: exam?.name, classId: exam?.classId, sectionId: exam?.sectionId, academicYearId: exam?.academicYearId, resultType: exam?.resultType }, null, 2));

  const examSubjects = await prisma.examSubject.findMany({ where: { examId, isDeleted: false } });
  console.log("examSubjects (raw maxMarks saved):", JSON.stringify(examSubjects.map(s => ({ subjectId: s.subjectId, maxMarks: s.maxMarks, passingMarks: s.passingMarks })), null, 2));

  const schemes = await prisma.markingScheme.findMany({ where: { isActive: true } });
  console.log("markingSchemes (name -> maxMarks):", JSON.stringify(schemes.map(s => ({ name: s.name, maxMarks: s.maxMarks })), null, 2));

  const results = await prisma.resultSummary.findMany({ where: { examId, isDeleted: false }, select: { studentId: true, totalMarks: true, totalMaxMarks: true } });
  console.log("resultSummary count:", results.length, "sample:", JSON.stringify(results.slice(0, 3), null, 2));

  const studentIds = results.map(r => r.studentId);
  const enrollAll = await prisma.enrollment.findMany({
    where: { studentId: { in: studentIds }, academicYearId: exam?.academicYearId, isDeleted: false },
    select: { studentId: true, sectionId: true, classId: true },
  });
  console.log("enrollment rows for these students (exam's academic year):", enrollAll.length);
  const bySection = {};
  for (const e of enrollAll) bySection[e.sectionId || "null"] = (bySection[e.sectionId || "null"] || 0) + 1;
  console.log("sectionId counts among result students:", bySection);

  const sectionIds = [...new Set(enrollAll.map(e => e.sectionId).filter(Boolean))];
  const sections = await prisma.section.findMany({ where: { id: { in: sectionIds } }, select: { id: true, name: true, classId: true } });
  console.log("sections resolved:", JSON.stringify(sections, null, 2));

  const classSections = exam?.classId ? await prisma.section.findMany({ where: { classId: exam.classId }, select: { id: true, name: true, academicYearId: true, isActive: true } }) : [];
  console.log("ALL sections for this exam's classId:", JSON.stringify(classSections, null, 2));

  // How many enrollments exist for this class+year in total (not just result students)
  const allEnrollForClass = exam ? await prisma.enrollment.findMany({ where: { classId: exam.classId, academicYearId: exam.academicYearId, isDeleted: false }, select: { studentId: true, sectionId: true } }) : [];
  const classBySection = {};
  for (const e of allEnrollForClass) classBySection[e.sectionId || "null"] = (classBySection[e.sectionId || "null"] || 0) + 1;
  console.log("ALL enrollments for this class+year, by section:", classBySection, "total:", allEnrollForClass.length);

  await prisma.$disconnect();
}
main().catch((e) => { console.error(e); process.exit(1); });
