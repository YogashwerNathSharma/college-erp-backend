import prisma from "../../utils/prisma";

export type TeacherAssignment = { classId: string; subjectId: string };

/** Dedicated, year-scoped subject assignment write path. */
export const saveTeacherAssignments = async (
  teacherId: string,
  tenantId: string,
  academicYearId: string,
  assignments: TeacherAssignment[],
  extraClassIds: string[] = [],
  classSections: Record<string, string[]> = {}
) => {
  if (!academicYearId) throw new Error("Academic year is required");

  const teacher = await prisma.teacher.findFirst({
    where: { id: teacherId, tenantId, isDeleted: false },
    select: { id: true },
  });
  if (!teacher) throw new Error("Teacher not found");

  const uniqueAssignments = Array.from(
    new Map(
      (assignments || [])
        .filter((a) => a?.classId && a?.subjectId)
        .map((a) => [
          `${a.classId}:${a.subjectId}`,
          { classId: String(a.classId), subjectId: String(a.subjectId) },
        ])
    ).values()
  );

  // Classes can be assigned WITHOUT a subject (extraClassIds).
  const onlyClassIds = (extraClassIds || []).filter(Boolean).map(String);
  if (!uniqueAssignments.length && !onlyClassIds.length) throw new Error("Please assign at least one class");

  const subjectIds = [...new Set(uniqueAssignments.map((a) => a.subjectId))];
  const classIds = [...new Set([...uniqueAssignments.map((a) => a.classId), ...onlyClassIds])];

  // Subject/Class in the active Prisma schema use academicYearId as the
  // authoritative year boundary. TeacherSubject also stores classId, so the
  // exact class-subject pair must be persisted rather than inferred only at read time.
  const subjects = await prisma.subject.findMany({
    where: { id: { in: subjectIds }, tenantId, academicYearId },
    select: { id: true, classId: true },
  });
  if (subjects.length !== subjectIds.length) {
    throw new Error("One or more selected subjects do not belong to the selected academic year");
  }

  const subjectMap = new Map<string, { id: string; classId: string }>(
    subjects.map((s: { id: string; classId: string }) => [s.id, s])
  );
  for (const assignment of uniqueAssignments) {
    const subject = subjectMap.get(assignment.subjectId);
    if (!subject || subject.classId !== assignment.classId) {
      throw new Error("Selected subject does not belong to the selected class");
    }
  }

  const classes = await prisma.class.findMany({
    where: { id: { in: classIds }, tenantId, academicYearId },
    select: { id: true },
  });
  if (classes.length !== classIds.length) {
    throw new Error("One or more selected classes are invalid for the selected academic year");
  }

  const current = await prisma.teacherSubject.findMany({
    where: { teacherId, isDeleted: false },
    include: { subject: { select: { id: true, academicYearId: true } } },
  });
  const desiredSubjectIds = new Set(subjectIds);

  for (const rel of current) {
    if (rel.subject?.academicYearId === academicYearId && !desiredSubjectIds.has(rel.subjectId)) {
      // TeacherSubject has no tenantId of its own — tie this to `teacherId`
      // (the already-scoped id this function was called with) instead of
      // trusting bare `id`, for defense-in-depth.
      await prisma.teacherSubject.updateMany({
        where: { id: rel.id, teacherId },
        data: { isDeleted: true, deletedAt: new Date() },
      });
    }
  }

  for (const assignment of uniqueAssignments) {
    const existing = await prisma.teacherSubject.findFirst({
      where: { teacherId, subjectId: assignment.subjectId },
    });
    if (existing) {
      await prisma.teacherSubject.updateMany({
        where: { id: existing.id, teacherId },
        data: {
          classId: assignment.classId,
          isDeleted: false,
          deletedAt: null,
        },
      });
    } else {
      await prisma.teacherSubject.create({
        data: {
          teacherId,
          subjectId: assignment.subjectId,
          classId: assignment.classId,
        },
      });
    }
  }

  const currentClasses = await prisma.teacherClass.findMany({
    where: { teacherId, isDeleted: false },
    include: { class: { select: { id: true, academicYearId: true } } },
  });
  const desiredClassIds = new Set(classIds);

  for (const rel of currentClasses) {
    if (rel.class?.academicYearId === academicYearId && !desiredClassIds.has(rel.classId)) {
      // Same defense-in-depth as above: TeacherClass has no tenantId.
      await prisma.teacherClass.updateMany({
        where: { id: rel.id, teacherId },
        data: { isDeleted: true, deletedAt: new Date() },
      });
    }
  }

  // Sections per class (empty = whole class). Only sections that really
  // belong to that class in this academic year are kept.
  const wantedSectionIds = [...new Set(Object.values(classSections || {}).flat().filter(Boolean).map(String))];
  const validSections = wantedSectionIds.length
    ? await prisma.section.findMany({
        where: { id: { in: wantedSectionIds }, tenantId, academicYearId },
        select: { id: true, classId: true },
      })
    : [];
  const sectionsFor = (classId: string) => {
    const wanted = new Set((classSections?.[classId] || []).map(String));
    return validSections.filter((s: any) => s.classId === classId && wanted.has(s.id)).map((s: any) => s.id);
  };

  for (const classId of desiredClassIds) {
    const sectionIds = sectionsFor(classId);
    const existing = await prisma.teacherClass.findFirst({ where: { teacherId, classId } });
    if (existing) {
      await prisma.teacherClass.updateMany({
        where: { id: existing.id, teacherId },
        data: { isDeleted: false, deletedAt: null, sectionIds },
      });
    } else {
      await prisma.teacherClass.create({ data: { teacherId, classId, sectionIds } });
    }
  }

  return {
    teacherId,
    academicYearId,
    assignments: uniqueAssignments,
    count: uniqueAssignments.length,
  };
};
