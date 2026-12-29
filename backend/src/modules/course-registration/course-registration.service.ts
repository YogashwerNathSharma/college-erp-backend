import prisma from "../../utils/prisma";

// ═══════════════════════════════════════════════════════════════════════
// COURSE REGISTRATION & CREDITS — Multi-Tenant Multi-SaaS Phase T4
// (College/University). Every query is scoped by tenantId.
// ═══════════════════════════════════════════════════════════════════════

export const registerCourseService = async (data: any, tenantId: string) => {
  const { studentId, subjectId, academicYearId } = data;
  if (!studentId || !subjectId || !academicYearId) {
    throw new Error("studentId, subjectId and academicYearId are required");
  }

  // Plain scalar references — verify each belongs to this tenant before
  // storing, so a tenant can never register a course against another
  // tenant's student/subject/academic year.
  const [student, subject, year] = await Promise.all([
    prisma.student.findFirst({ where: { id: studentId, tenantId, isDeleted: false } }),
    prisma.subject.findFirst({ where: { id: subjectId, tenantId } }),
    prisma.academicYear.findFirst({ where: { id: academicYearId, tenantId } }),
  ]);
  if (!student) throw new Error("Student not found for this tenant");
  if (!subject) throw new Error("Subject not found for this tenant");
  if (!year) throw new Error("Academic year not found for this tenant");

  const existing = await prisma.courseRegistration.findFirst({
    where: { tenantId, studentId, subjectId, academicYearId },
  });
  if (existing) {
    if (existing.isDeleted) {
      return prisma.courseRegistration.update({
        where: { id: existing.id },
        data: { isDeleted: false, status: "REGISTERED", semester: data.semester || null, creditHours: Number(data.creditHours) || 0 },
      });
    }
    throw new Error("Student is already registered for this course in this academic year");
  }

  return prisma.courseRegistration.create({
    data: {
      tenantId,
      studentId,
      subjectId,
      academicYearId,
      semester: data.semester || null,
      creditHours: Number(data.creditHours) || 0,
      status: "REGISTERED",
    },
  });
};

export const getCourseRegistrationsService = async (tenantId: string, filters: { studentId?: string; academicYearId?: string } = {}) => {
  const where: any = { tenantId, isDeleted: false };
  if (filters.studentId) where.studentId = filters.studentId;
  if (filters.academicYearId) where.academicYearId = filters.academicYearId;
  return prisma.courseRegistration.findMany({ where, orderBy: { createdAt: "desc" } });
};

export const updateCourseRegistrationService = async (id: string, data: any, tenantId: string) => {
  const existing = await prisma.courseRegistration.findFirst({ where: { id, tenantId, isDeleted: false } });
  if (!existing) throw new Error("Course registration not found");
  return prisma.courseRegistration.update({
    where: { id },
    data: {
      ...(data.status !== undefined && { status: data.status }),
      ...(data.grade !== undefined && { grade: data.grade || null }),
      ...(data.creditHours !== undefined && { creditHours: Number(data.creditHours) }),
      ...(data.semester !== undefined && { semester: data.semester || null }),
    },
  });
};

export const dropCourseRegistrationService = async (id: string, tenantId: string) => {
  const existing = await prisma.courseRegistration.findFirst({ where: { id, tenantId, isDeleted: false } });
  if (!existing) throw new Error("Course registration not found");
  return prisma.courseRegistration.update({ where: { id }, data: { status: "DROPPED" } });
};
