// ─────────────────────────────────────────────────────────────
// STUDENT APPLICATION SERVICE
// Leave-like applications: student/parent apply, class teacher
// approve/reject. Mirrors backend/src/modules/teacher/leave.service.ts
// pattern, but for the StudentApplication model.
// ─────────────────────────────────────────────────────────────

import prisma from "../../utils/prisma";
import { resolveStudentIdFromUser } from "../../utils/resolveStudentFromUser";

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
  if (!enrollment.section?.classTeacherId) {
    throw new Error("No class teacher assigned to your section yet");
  }
  return { student, enrollment };
}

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

export const getMyApplicationsService = async (userId: string, tenantId: string) => {
  const { student } = await findStudentByUserId(userId, tenantId);
  return prisma.studentApplication.findMany({
    where: { tenantId, studentId: student.id, isDeleted: false },
    orderBy: { createdAt: "desc" },
  });
};

export const applyApplicationService = async (
  userId: string,
  tenantId: string,
  data: { type?: string; reason: string; fromDate?: string; toDate?: string; attachmentUrl?: string }
) => {
  const { student, enrollment } = await findStudentByUserId(userId, tenantId);

  if (!data.reason?.trim()) throw new Error("Reason is required");

  const fromDate = data.fromDate ? new Date(data.fromDate) : undefined;
  const toDate = data.toDate ? new Date(data.toDate) : undefined;
  if (fromDate && toDate && toDate < fromDate) {
    throw new Error("To date cannot be before from date");
  }

  return prisma.studentApplication.create({
    data: {
      tenantId,
      studentId: student.id,
      classTeacherId: enrollment.section!.classTeacherId!,
      academicYearId: enrollment.academicYear.id,
      type: data.type?.trim() || "LEAVE",
      reason: data.reason.trim(),
      fromDate,
      toDate,
      attachmentUrl: data.attachmentUrl,
      status: "PENDING",
    },
  });
};

// ═════════════════════════════════════════════════════════════
// TEACHER SIDE (class teacher)
// ═════════════════════════════════════════════════════════════

export const getTeacherApplicationsService = async (
  userId: string,
  tenantId: string,
  academicYearId: string,
  status?: string
) => {
  const teacher = await findTeacherByUserId(userId, tenantId, academicYearId);

  const applications = await prisma.studentApplication.findMany({
    where: { tenantId, classTeacherId: teacher.id, isDeleted: false, ...(status ? { status } : {}) },
    orderBy: { createdAt: "desc" },
  });

  const studentIds = Array.from(new Set(applications.map((a) => a.studentId)));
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

  return applications.map((a) => ({
    ...a,
    student: studentMap.get(a.studentId) || null,
  }));
};

export const reviewApplicationService = async (
  id: string,
  tenantId: string,
  userId: string,
  status: "APPROVED" | "REJECTED",
  reviewNote?: string
) => {
  const application = await prisma.studentApplication.findFirst({ where: { id, tenantId, isDeleted: false } });
  if (!application) throw new Error("Application not found");
  if (application.status !== "PENDING") throw new Error("Application already processed");

  return prisma.studentApplication.update({
    where: { id },
    data: { status, reviewedBy: userId, reviewNote },
  });
};
