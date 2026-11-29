import prisma from "../utils/prisma";

//////////////////////////////////////////////////////
// Teacher class scope
// Returns the class IDs assigned to the logged-in TEACHER in the given
// academic year. The JWT carries only userId / tenantId / role, so the
// login email is read from the User table, then matched to Teacher.email.
// Non-teacher roles return null (= no restriction, existing behaviour).
//////////////////////////////////////////////////////
export const getTeacherClassScope = async (
  user: { userId?: string; role?: string; tenantId?: string } | undefined,
  academicYearId: string | undefined
): Promise<string[] | null> => {
  if (!user || user.role !== "TEACHER") return null;
  if (!user.userId || !user.tenantId || !academicYearId) return [];

  const login = await prisma.user.findFirst({
    where: { id: user.userId, tenantId: user.tenantId },
    select: { email: true },
  });
  if (!login?.email) return [];

  const teacher = await prisma.teacher.findFirst({
    where: {
      email: { equals: login.email, mode: "insensitive" },
      tenantId: user.tenantId,
      academicYearId,
      isDeleted: false,
    },
    select: { id: true },
  });
  if (!teacher) return [];

  const links = await prisma.teacherClass.findMany({
    where: { teacherId: teacher.id, isDeleted: false },
    select: { classId: true },
  });
  return links.map((l) => l.classId);
};
