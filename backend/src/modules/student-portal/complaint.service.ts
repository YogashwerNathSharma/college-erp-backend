// ─────────────────────────────────────────────────────────────
// COMPLAINT SERVICE
// Parent/Student <-> Class Teacher complaint system.
// Follows the same findStudent/findTeacher-by-userId pattern used
// in studentPortal.service.ts and teacherStudentScope.ts.
// ─────────────────────────────────────────────────────────────

import prisma from "../../utils/prisma";
import { resolveStudentIdFromUser } from "../../utils/resolveStudentFromUser";

// ── Resolve current student (by logged-in user) ──
async function findStudentByUserId(userId: string, tenantId: string) {
  const studentId = await resolveStudentIdFromUser(userId, tenantId);
  if (!studentId) throw new Error("Student record not found for this user");

  const student = await prisma.student.findFirst({
    where: { id: studentId, tenantId, isDeleted: false },
    include: {
      enrollments: {
        where: { isDeleted: false, status: "active" },
        orderBy: { createdAt: "desc" },
        take: 1,
        include: {
          section: { select: { id: true, classTeacherId: true } },
          academicYear: { select: { id: true } },
        },
      },
    },
  });
  if (!student) throw new Error("Student record not found for this user");
  const enrollment = student.enrollments[0];
  if (!enrollment) throw new Error("No active enrollment found");
  return { student, enrollment };
}

// ── Resolve current teacher (by logged-in user) ──
async function findTeacherByUserId(userId: string, tenantId: string, academicYearId: string) {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { email: true },
  });
  if (!user) throw new Error("User not found");

  const teacher = await prisma.teacher.findFirst({
    where: { email: { equals: user.email, mode: "insensitive" }, tenantId, academicYearId, isDeleted: false },
    select: { id: true },
  });
  if (!teacher) throw new Error("Teacher record not found for this user");
  return teacher;
}

// ═════════════════════════════════════════════════════════════
// STUDENT / PARENT SIDE
// ═════════════════════════════════════════════════════════════

export const getMyComplaintsService = async (userId: string, tenantId: string) => {
  const { student, enrollment } = await findStudentByUserId(userId, tenantId);
  const complaints = await prisma.complaint.findMany({
    where: { tenantId, studentId: student.id, isDeleted: false },
    orderBy: { createdAt: "desc" },
  });
  return complaints;
};

export const raiseComplaintService = async (
  userId: string,
  tenantId: string,
  data: { title: string; description: string }
) => {
  const { student, enrollment } = await findStudentByUserId(userId, tenantId);
  const classTeacherId = enrollment.section?.classTeacherId || null;

  if (!data.title?.trim() || !data.description?.trim()) {
    throw new Error("Title and description are required");
  }

  return prisma.complaint.create({
    data: {
      tenantId,
      studentId: student.id,
      raisedBy: "PARENT",
      raisedById: userId,
      classTeacherId,
      academicYearId: enrollment.academicYear.id,
      title: data.title.trim(),
      description: data.description.trim(),
      status: "OPEN",
    },
  });
};

// ═════════════════════════════════════════════════════════════
// TEACHER SIDE (class teacher)
// ═════════════════════════════════════════════════════════════

export const getTeacherComplaintsService = async (
  userId: string,
  tenantId: string,
  academicYearId: string
) => {
  const teacher = await findTeacherByUserId(userId, tenantId, academicYearId);
  const complaints = await prisma.complaint.findMany({
    where: { tenantId, classTeacherId: teacher.id, isDeleted: false },
    orderBy: { createdAt: "desc" },
  });

  // Attach minimal student display info
  const studentIds = Array.from(new Set(complaints.map((c) => c.studentId)));
  const students = studentIds.length
    ? await prisma.student.findMany({
        where: { id: { in: studentIds } },
        select: { id: true, firstName: true, lastName: true, rollNumber: true },
      })
    : [];
  const studentMap = new Map<string, (typeof students)[number]>();
  for (const s of students) {
    studentMap.set(s.id, s);
  }

  return complaints.map((c) => ({
    ...c,
    student: studentMap.get(c.studentId) || null,
  }));
};

export const raiseTeacherComplaintService = async (
  userId: string,
  tenantId: string,
  academicYearId: string,
  data: { studentId: string; title: string; description: string }
) => {
  const teacher = await findTeacherByUserId(userId, tenantId, academicYearId);

  if (!data.studentId) throw new Error("studentId is required");
  if (!data.title?.trim() || !data.description?.trim()) {
    throw new Error("Title and description are required");
  }

  const student = await prisma.student.findFirst({
    where: { id: data.studentId, tenantId, isDeleted: false },
    select: { id: true },
  });
  if (!student) throw new Error("Student not found");

  return prisma.complaint.create({
    data: {
      tenantId,
      studentId: data.studentId,
      raisedBy: "TEACHER",
      raisedById: teacher.id,
      classTeacherId: teacher.id,
      academicYearId,
      title: data.title.trim(),
      description: data.description.trim(),
      status: "OPEN",
    },
  });
};

export const updateComplaintService = async (
  id: string,
  tenantId: string,
  data: { status?: string; response?: string },
  requestingUserId?: string,
  academicYearId?: string
) => {
  const complaint = await prisma.complaint.findFirst({ where: { id, tenantId, isDeleted: false } });
  if (!complaint) throw new Error("Complaint not found");

  // IDOR guard: only the complaint's OWN assigned class teacher may
  // resolve/respond to it — not just any teacher in the tenant.
  if (requestingUserId) {
    const teacher = await findTeacherByUserId(requestingUserId, tenantId, academicYearId || "");
    if (!teacher || teacher.id !== complaint.classTeacherId) {
      throw new Error("You are not the assigned class teacher for this complaint");
    }
  }

  return prisma.complaint.update({
    where: { id },
    data: {
      ...(data.status ? { status: data.status } : {}),
      ...(data.response !== undefined ? { response: data.response } : {}),
    },
  });
};
