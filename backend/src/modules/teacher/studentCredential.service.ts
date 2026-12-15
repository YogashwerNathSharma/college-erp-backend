// ─────────────────────────────────────────────────────────────
// TEACHER-SIDE STUDENT LOGIN MANAGEMENT
// Lets a CLASS TEACHER generate/reset portal login credentials
// for the students in the ONE section where they are class teacher
// — reducing Admin's manual work. Admin should now only be needed
// when a student forgets their ID/password and the class teacher's
// own section scope doesn't cover the case (e.g. teacher changed).
//
// Reuses the EXISTING, already-working generateLogin/resetPassword
// logic from student-status.service.ts as-is (same username/password
// format, same bcrypt hashing) — nothing about that logic is changed,
// we only add a scoped, teacher-facing entry point in front of it.
// ─────────────────────────────────────────────────────────────

import prisma from "../../utils/prisma";
import { getTeacherStudentScope } from "../../utils/teacherStudentScope";
import { generateLogin, resetPassword, regenerateLogin } from "../students/student-status.service";

async function getTeacherSectionStudentIds(
  user: { userId?: string; role?: string; tenantId?: string },
  academicYearId: string
): Promise<string[]> {
  const scope = await getTeacherStudentScope(user, academicYearId);
  if (!scope || scope.sectionIds.length === 0) return [];

  const enrollments = await prisma.enrollment.findMany({
    where: {
      sectionId: { in: scope.sectionIds },
      academicYearId,
      tenantId: user.tenantId,
      isDeleted: false,
      status: "active",
    },
    select: { studentId: true },
  });
  return Array.from(new Set(enrollments.map((e) => e.studentId)));
}

async function assertStudentInTeacherScope(
  user: { userId?: string; role?: string; tenantId?: string },
  academicYearId: string,
  studentId: string
) {
  const ids = await getTeacherSectionStudentIds(user, academicYearId);
  if (!ids.includes(studentId)) {
    throw new Error("You are not the class teacher for this student");
  }
}

// ── List: all students in teacher's class, with login status ──
export const getMyClassStudentsCredentialsService = async (
  user: { userId?: string; role?: string; tenantId?: string },
  academicYearId: string
) => {
  const studentIds = await getTeacherSectionStudentIds(user, academicYearId);
  if (studentIds.length === 0) return [];

  const [students, credentials] = await Promise.all([
    prisma.student.findMany({
      where: { id: { in: studentIds }, tenantId: user.tenantId, isDeleted: false },
      select: { id: true, firstName: true, lastName: true, admissionNo: true, rollNumber: true },
      orderBy: { firstName: "asc" },
    }),
    prisma.studentCredential.findMany({
      where: { studentId: { in: studentIds }, tenantId: user.tenantId },
      select: { studentId: true, username: true, isActive: true, updatedAt: true },
    }),
  ]);

  // Explicit generic + loop (not `.map()` into `new Map()`) — avoids any
  // TypeScript tuple-inference ambiguity that previously made `.get()`
  // return `unknown` on this project's compiler settings.
  const credMap = new Map<string, (typeof credentials)[number]>();
  for (const c of credentials) {
    credMap.set(c.studentId, c);
  }

  return students.map((s) => {
    const cred = credMap.get(s.id);
    return {
      studentId: s.id,
      name: `${s.firstName} ${s.lastName}`,
      admissionNo: s.admissionNo,
      rollNumber: s.rollNumber,
      hasLogin: !!cred,
      username: cred?.username || null,
      isActive: cred?.isActive ?? null,
      lastUpdated: cred?.updatedAt || null,
    };
  });
};

// ── Generate login for ONE student in teacher's class ──
export const teacherGenerateLoginService = async (
  user: { userId?: string; role?: string; tenantId?: string },
  academicYearId: string,
  studentId: string
) => {
  await assertStudentInTeacherScope(user, academicYearId, studentId);
  return generateLogin(user.tenantId!, studentId, user.userId!);
};

// ── Reset password for ONE student in teacher's class ──
export const teacherResetPasswordService = async (
  user: { userId?: string; role?: string; tenantId?: string },
  academicYearId: string,
  studentId: string
) => {
  await assertStudentInTeacherScope(user, academicYearId, studentId);
  return resetPassword(user.tenantId!, studentId, user.userId!);
};

// ── Regenerate login (new email-style username) for ONE student ──
// Use for students whose login was created before the username format
// changed (old short usernames like "1284" that don't work as a login).
export const teacherRegenerateLoginService = async (
  user: { userId?: string; role?: string; tenantId?: string },
  academicYearId: string,
  studentId: string
) => {
  await assertStudentInTeacherScope(user, academicYearId, studentId);
  return regenerateLogin(user.tenantId!, studentId, user.userId!);
};

// ── Bulk generate for the WHOLE class (students with no login yet) ──
export const teacherBulkGenerateLoginService = async (
  user: { userId?: string; role?: string; tenantId?: string },
  academicYearId: string
) => {
  const studentIds = await getTeacherSectionStudentIds(user, academicYearId);
  if (studentIds.length === 0) return [];

  const existing = await prisma.studentCredential.findMany({
    where: { studentId: { in: studentIds }, tenantId: user.tenantId },
    select: { studentId: true },
  });
  const existingSet = new Set(existing.map((e) => e.studentId));
  const pendingIds = studentIds.filter((id) => !existingSet.has(id));

  const results: Array<{ studentId: string; name: string; username: string; password: string } | { studentId: string; error: string }> = [];

  for (const studentId of pendingIds) {
    try {
      const result = await generateLogin(user.tenantId!, studentId, user.userId!);
      const student = await prisma.student.findFirst({
        where: { id: studentId, tenantId: user.tenantId },
        select: { firstName: true, lastName: true },
      });
      results.push({
        studentId,
        name: student ? `${student.firstName} ${student.lastName}` : studentId,
        username: result.username,
        password: result.password,
      });
    } catch (err: any) {
      results.push({ studentId, error: err.message });
    }
  }

  return results;
};
