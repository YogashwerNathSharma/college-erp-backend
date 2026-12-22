import prisma from "../../utils/prisma";

/////////////////////////
// CREATE SUBJECT
/////////////////////////
export const createSubjectService = async (data: any, tenantId: string) => {

  //////////////////////////
  // 🔐 VALIDATE CLASS
  //////////////////////////
  const classExists = await prisma.class.findFirst({
    where: {
      id: data.classId,
      tenantId,
    },
  });

  if (!classExists) {
    throw new Error("Invalid class");
  }

  //////////////////////////
  // 🔐 VALIDATE ACADEMIC YEAR
  //////////////////////////
  const yearExists = await prisma.academicYear.findFirst({
    where: {
      id: data.academicYearId,
      tenantId,
    },
  });

  if (!yearExists) {
    throw new Error("Invalid academic year");
  }

  //////////////////////////
  // 🔐 PREVENT DUPLICATE
  //////////////////////////
  const duplicate = await prisma.subject.findFirst({
    where: {
      tenantId,
      name: data.name,
      classId: data.classId,
      academicYearId: data.academicYearId,
    },
  });

  if (duplicate) {
    throw new Error("Subject already exists for this class");
  }

  //////////////////////////
  // ✅ CREATE
  //////////////////////////
  return prisma.subject.create({
    data: {
      name: data.name,
      classId: data.classId,
      academicYearId: data.academicYearId,
      tenantId,
    },
  });
};

/////////////////////////
// GET SUBJECTS
// ✅ FIXED: Added academicYearId filtering — was missing entirely
/////////////////////////
export const getSubjectsService = async (tenantId: string, academicYearId?: string, includeInactive = false) => {
  const where: any = { tenantId, isDeleted: false };
  if (!includeInactive) where.isActive = { not: false };
  if (academicYearId) {
    where.academicYearId = academicYearId;
  }

  const subjects = await prisma.subject.findMany({
    where,
    // Admin-set order (sortOrder) always wins; subjects nobody has reordered
    // yet (sortOrder 0, the default) keep their original creation order
    // relative to each other.
    orderBy: [{ sortOrder: "asc" }, { createdAt: "desc" }],
  });

  // Resolve class names separately to avoid relation errors
  const classIds = [...new Set(subjects.map((s) => s.classId))];
  const classes = classIds.length > 0
    ? await prisma.class.findMany({ where: { id: { in: classIds }, tenantId } })
    : [];

  return subjects.map((s) => ({
    ...s,
    class: classes.find((c) => c.id === s.classId) || { id: s.classId, name: "Unknown" },
  }));
};
// UPDATE SUBJECT
export const updateSubjectService = async (id: string, data: any, tenantId: string) => {
  const existing = await prisma.subject.findFirst({ where: { id, tenantId, isDeleted: false } });
  if (!existing) throw new Error("Subject not found");
  return prisma.subject.update({
    where: { id },
    data: { name: data.name },
  });
};

// TOGGLE SUBJECT ACTIVE/INACTIVE
export const toggleSubjectService = async (id: string, tenantId: string) => {
  const subject = await prisma.subject.findFirst({ where: { id, tenantId } });
  if (!subject) throw new Error("Subject not found");

  return prisma.subject.update({
    where: { id },
    data: { isActive: !subject.isActive },
  });
};

/////////////////////////
// SOFT DELETE SUBJECT (move to recycle bin)
/////////////////////////
export const softDeleteSubjectService = async (id: string, tenantId: string) => {
  const subject = await prisma.subject.findFirst({ where: { id, tenantId } });
  if (!subject) throw new Error("Subject not found");

  return prisma.subject.update({
    where: { id },
    data: { isDeleted: true, deletedAt: new Date() },
  });
};

/////////////////////////
// RESTORE SUBJECT (from recycle bin)
/////////////////////////
export const restoreSubjectService = async (id: string, tenantId: string) => {
  const subject = await prisma.subject.findFirst({ where: { id, tenantId, isDeleted: true } });
  if (!subject) throw new Error("Subject not found in recycle bin");

  return prisma.subject.update({
    where: { id },
    data: { isDeleted: false, deletedAt: null },
  });
};

/////////////////////////
// PERMANENT DELETE SUBJECT (only from recycle bin)
// Blocked while the subject is still used anywhere (timetable, exam, marks,
// teacher assignment ...), so no report / mark list is ever left half-empty.
/////////////////////////
export const permanentDeleteSubjectService = async (id: string, tenantId: string) => {
  const subject = await prisma.subject.findFirst({ where: { id, tenantId, isDeleted: true } });
  if (!subject) throw new Error("Subject not found in recycle bin");

  const db: any = prisma;
  // [label, delegate, where for rows that still count as "in use"]
  const inUse: Array<[string, string, any]> = [
    ["Timetable", "timetable", { subjectId: id, isDeleted: false }],
    ["Teacher assignment", "teacherSubject", { subjectId: id, isDeleted: false }],
    ["Exam subject", "examSubject", { subjectId: id }],
    ["Exam schedule", "examSchedule", { subjectId: id }],
    ["Marks", "marksEntry", { subjectId: id }],
    ["Exam result", "examResult", { subjectId: id }],
    ["Question paper", "questionPaper", { subjectId: id }],
    ["Chapter test", "chapterTest", { subjectId: id }],
    ["Syllabus", "syllabus", { subjectId: id }],
    ["Elective subject", "electiveSubject", { subjectId: id }],
    ["Timetable slot", "timetableSlot", { subjectId: id }],
  ];

  const used: string[] = [];
  for (const [label, delegate, where] of inUse) {
    if (!db[delegate]?.count) continue;
    const n = await db[delegate].count({ where });
    if (n > 0) used.push(`${label} (${n})`);
  }
  if (used.length) {
    throw new Error(`Cannot delete permanently - still used in: ${used.join(", ")}`);
  }

  // Only already-removed (soft deleted) links are left: clear them with the subject.
  await prisma.$transaction([
    db.teacherSubject.deleteMany({ where: { subjectId: id } }),
    db.timetable.deleteMany({ where: { subjectId: id, tenantId } }),
    db.subject.deleteMany({ where: { id, tenantId, isDeleted: true } }),
  ]);

  return { id, name: subject.name };
};

/////////////////////////
// GET DELETED SUBJECTS (Recycle Bin)
/////////////////////////
export const getDeletedSubjectsService = async (tenantId: string) => {
  const subjects = await prisma.subject.findMany({
    where: { tenantId, isDeleted: true },
    orderBy: { deletedAt: "desc" },
  });

  const classIds = [...new Set(subjects.map((s) => s.classId))];
  const classes = classIds.length > 0
    ? await prisma.class.findMany({ where: { id: { in: classIds }, tenantId } })
    : [];

  return subjects.map((s) => ({
    ...s,
    class: classes.find((c) => c.id === s.classId) || { id: s.classId, name: "Unknown" },
  }));
};

/////////////////////////
// BULK CREATE SUBJECTS (All classes at once)
/////////////////////////
export const bulkCreateSubjectsService = async (
  data: { names: string[]; classIds: string[]; academicYearId: string },
  tenantId: string
) => {
  console.log("BULK CREATE SUBJECTS:", { names: data.names, classIds: data.classIds, academicYearId: data.academicYearId, tenantId });
  const { names, classIds, academicYearId } = data;

  if (!names || names.length === 0) throw new Error("At least one subject name is required");
  if (!classIds || classIds.length === 0) throw new Error("At least one class is required");
  if (!academicYearId) throw new Error("Academic year is required");

  let created = 0;
  let skipped = 0;

  for (const classId of classIds) {
    for (const name of names) {
      const trimmed = name.trim();
      if (!trimmed) continue;

      // Check duplicate
      const existing = await prisma.subject.findFirst({
        where: { tenantId, name: trimmed, classId, academicYearId },
      });
      if (existing) {
        skipped++;
        continue;
      }

  await prisma.subject.create({
        data: { name: trimmed, classId, academicYearId, tenantId },
      });
      created++;
    }
  }

  return { created, skipped, total: names.length * classIds.length };
};

/////////////////////////
// REORDER SUBJECT (move up/down within its class + academic year)
// This is the single place that decides subject order for every report
// card / mark list of that class+year — moving a subject here changes it
// everywhere it is printed, no per-report-card setting needed.
/////////////////////////
export const moveSubjectService = async (
  id: string,
  direction: "up" | "down",
  tenantId: string
) => {
  const subject = await prisma.subject.findFirst({ where: { id, tenantId, isDeleted: false } });
  if (!subject) throw new Error("Subject not found");

  // All siblings that would appear together on the same report card: same
  // class + same academic year, active subjects only.
  const siblings = await prisma.subject.findMany({
    where: {
      tenantId,
      classId: subject.classId,
      academicYearId: subject.academicYearId,
      isDeleted: false,
    },
    orderBy: [{ sortOrder: "asc" }, { createdAt: "desc" }],
  });

  const index = siblings.findIndex((s) => s.id === id);
  if (index === -1) throw new Error("Subject not found in its class/year group");

  const swapWith = direction === "up" ? index - 1 : index + 1;
  if (swapWith < 0 || swapWith >= siblings.length) {
    // Already at the top/bottom — nothing to do, but still normalize so
    // sortOrder is sequential (handles the very first reorder action).
    await Promise.all(
      siblings.map((s, i) => prisma.subject.updateMany({ where: { id: s.id, tenantId }, data: { sortOrder: i + 1 } }))
    );
    return { message: "No change — already at that end" };
  }

  // Swap the two subjects' positions, then persist sequential sortOrder
  // (1..N) for the WHOLE group so a mix of "never reordered" (0) and
  // "explicitly ordered" subjects never collide.
  const reordered = [...siblings];
  [reordered[index], reordered[swapWith]] = [reordered[swapWith], reordered[index]];

  await Promise.all(
    reordered.map((s, i) => prisma.subject.updateMany({ where: { id: s.id, tenantId }, data: { sortOrder: i + 1 } }))
  );

  return { message: "Order updated" };
};
