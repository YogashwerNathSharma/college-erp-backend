//////////////////////////////////////////////////////
// Migrate OLD teacher emails of ONE tenant to the login-ID format
//   firstname + lastname + year @rms.com
// Teacher.email and its TEACHER login User.email are changed together.
// Passwords are not touched. Safe to run again (correct ones are skipped).
//////////////////////////////////////////////////////
import prisma from "../../utils/prisma";
import { academicStartYear, buildTeacherEmailLocal, generateUniqueTeacherEmail } from "../../utils/teacherEmail";

export interface TeacherEmailMigrationRow {
  teacherId: string; name: string; academicYear: string;
  oldEmail: string; newEmail: string; hasLogin: boolean; status: string;
}

export const migrateTeacherEmails = async (tenantId: string, apply: boolean) => {
  const teachers = await prisma.teacher.findMany({
    where: { tenantId, isDeleted: false },
    select: { id: true, firstName: true, lastName: true, name: true, email: true, createdAt: true,
      academicYear: { select: { name: true, startDate: true } } },
    orderBy: { createdAt: "asc" },
  });

  const reserved = new Set<string>();
  const usedLogins = new Set<string>();
  const rows: TeacherEmailMigrationRow[] = [];
  let changed = 0, alreadyOk = 0, failed = 0;

  for (const t of teachers) {
    const year = academicStartYear(t.academicYear);
    const oldEmail = String(t.email || "");
    const row: TeacherEmailMigrationRow = { teacherId: t.id, name: t.name, academicYear: t.academicYear?.name || "",
      oldEmail, newEmail: "", hasLogin: false, status: "" };
    try {
      const logins = oldEmail
        ? await prisma.user.findMany({
            where: { tenantId, role: "TEACHER", email: { equals: oldEmail, mode: "insensitive" } },
            select: { id: true, email: true },
          })
        : [];
      if (logins.length > 1) throw new Error("more than one login with this email");
      const login = logins[0] || null;
      if (login && usedLogins.has(login.id)) throw new Error("login already linked to another teacher");
      if (login) usedLogins.add(login.id);
      row.hasLogin = !!login;

      const local = buildTeacherEmailLocal(t.firstName, t.lastName, year);
      if (new RegExp(`^${local}(_\\d+)?@rms\\.com$`).test(oldEmail) && (!login || login.email === oldEmail)) {
        reserved.add(oldEmail);
        row.newEmail = oldEmail; row.status = "ALREADY_OK"; alreadyOk++;
        rows.push(row); continue;
      }

      const newEmail = await generateUniqueTeacherEmail(prisma, {
        firstName: t.firstName, lastName: t.lastName, year,
        ignoreTeacherId: t.id, ignoreUserId: login?.id, reserved,
      });
      row.newEmail = newEmail;
      if (apply) {
        const ops: any[] = [prisma.teacher.update({ where: { id: t.id, tenantId: t.tenantId }, data: { email: newEmail } })];
        if (login) ops.push(prisma.user.update({ where: { id: login.id, tenantId: t.tenantId }, data: { email: newEmail } }));
        await prisma.$transaction(ops);
      }
      row.status = apply ? "UPDATED" : "WILL_UPDATE";
      changed++;
    } catch (e: any) {
      row.status = `ERROR: ${e?.message || e}`; failed++;
    }
    rows.push(row);
  }

  return { apply, total: teachers.length, changed, alreadyOk, failed, rows };
};
