// ─────────────────────────────────────────────────────────────
// RESOLVE STUDENT FROM LOGGED-IN USER
// Every student-portal service needs to go from the logged-in
// User (req.user.userId) to the matching Student record. The
// original/legacy assumption across the codebase was:
//   User.email === Student.email
// That still works for students who log in with their real email.
//
// Since "Generate Login" (Admin or Class Teacher) now issues an
// email-style LOGIN address such as "ravi1284@tenant.com" as
// User.email — which is NOT the student's real email — a direct
// email match can fail even though the student legitimately has a
// portal account. This resolver adds a fallback: if no Student has
// that exact email, check StudentCredential.username (which IS set
// to that generated login address, 1:1 with a student) and resolve
// through it instead.
//
// This is purely additive — it only kicks in when the primary,
// already-working email match finds nothing.
// ─────────────────────────────────────────────────────────────

import prisma from "./prisma";

export async function resolveStudentIdFromUser(
  userId: string,
  tenantId: string
): Promise<string | null> {
  const user = await prisma.user.findFirst({
    where: { id: userId, tenantId },
    select: { email: true },
  });
  if (!user?.email) return null;

  const direct = await prisma.student.findFirst({
    where: { tenantId, email: user.email, isDeleted: false },
    select: { id: true },
  });
  if (direct) return direct.id;

  const credential = await prisma.studentCredential.findFirst({
    where: { username: user.email, tenantId },
    select: { studentId: true },
  });
  return credential?.studentId || null;
}
