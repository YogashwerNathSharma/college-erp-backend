import prisma from "../../utils/prisma";

export const createSectionService = async (
  data: any,
  tenantId: string
) => {
  const { name, classId, academicYearId } = data;

  //////////////////////////////
  // 🔒 VALIDATE CLASS (tenant safe)
  //////////////////////////////
  const existingClass = await prisma.class.findFirst({
    where: {
      id: classId,
      tenantId,
    },
  });

  if (!existingClass) {
    throw new Error("Class not found");
  }

  //////////////////////////////
  // 🔒 PREVENT DUPLICATE SECTION
  //////////////////////////////
  const existingSection = await prisma.section.findFirst({
    where: {
      name,
      classId,
      tenantId,
      academicYearId,
    },
  });

  if (existingSection) {
    throw new Error("Section already exists for this class");
  }

  //////////////////////////////
  // ✅ CREATE
  //////////////////////////////
  return prisma.section.create({
    data: {
      name,
      classId,
      academicYearId,
      tenantId,
    },
  });
};

// GET ALL SECTIONS
export const getSectionsService = async (tenantId: string, academicYearId?: string, classId?: string, includeInactive = false) => {
  const where: any = { tenantId };
  if (!includeInactive) where.isActive = { not: false };
  if (academicYearId) where.academicYearId = academicYearId;
  if (classId) where.classId = classId;

  // ⚡ FIX: Only fetch sections with valid (non-deleted) classes
  // to prevent "Field class is required to return data, got null" crash
  const validClasses = await prisma.class.findMany({
    where: { tenantId, isDeleted: false, ...(academicYearId ? { academicYearId } : {}) },
    select: { id: true },
  });
  const validClassIds = validClasses.map((c: any) => c.id);
  if (validClassIds.length > 0) {
    where.classId = where.classId ? where.classId : { in: validClassIds };
  }

  return prisma.section.findMany({
    where,
    orderBy: { createdAt: "desc" },
    include: {
      class: { select: { name: true } },
    },
  });
};

// UPDATE SECTION
export const updateSectionService = async (id: string, data: any, tenantId: string) => {
  return prisma.section.update({
    where: { id },
    data: { name: data.name },
  });
};

// TOGGLE SECTION ACTIVE/INACTIVE
export const toggleSectionService = async (id: string, tenantId: string) => {
  const section = await prisma.section.findFirst({ where: { id, tenantId } });
  if (!section) throw new Error("Section not found");
  return prisma.section.update({
    where: { id },
    data: { isActive: !section.isActive },
  });
};

//////////////////////////////
// SET / REMOVE CLASS TEACHER
// Rule: one teacher can be class teacher of only ONE section.
// classTeacherId = null removes the class teacher.
//////////////////////////////
export const setSectionClassTeacherService = async (
  sectionId: string,
  classTeacherId: string | null,
  tenantId: string,
  academicYearId: string
) => {
  const section = await prisma.section.findFirst({
    where: { id: sectionId, tenantId, academicYearId },
  });
  if (!section) throw new Error("Section not found for this academic year");

  if (classTeacherId) {
    const teacher = await prisma.teacher.findFirst({
      where: { id: classTeacherId, tenantId, isDeleted: false },
    });
    if (!teacher) throw new Error("Teacher not found");

    // Enforce: teacher may be class teacher of only one section
    const alreadyClassTeacher = await prisma.section.findFirst({
      where: {
        tenantId,
        academicYearId,
        classTeacherId,
        id: { not: sectionId },
      },
      select: { id: true, name: true },
    });
    if (alreadyClassTeacher) {
      throw new Error(
        `This teacher is already class teacher of section ${alreadyClassTeacher.name}. A teacher can handle only one section.`
      );
    }
  }

  return prisma.section.update({
    where: { id: sectionId },
    data: { classTeacherId },
  });
};
