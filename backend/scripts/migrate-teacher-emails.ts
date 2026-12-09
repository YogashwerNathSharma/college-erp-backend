/**
 * migrate-teacher-emails.ts
 * ─────────────────────────────────────────────────────────────
 * Changes OLD teacher emails to the new login-ID format:
 *     firstname + lastname + year @rms.com   (rameshkumar2026@rms.com)
 * Rules live in src/utils/teacherEmail.ts (same helper the app uses).
 *
 * For every (non-deleted) Teacher:
 *   - year     = starting year of the teacher's academic year
 *   - login    = User in the same tenant, role TEACHER, whose email
 *                equals the teacher's current email (case-insensitive)
 *   - Teacher.email AND login User.email are updated together in one
 *     transaction, so profile <-> login matching keeps working.
 *   - Password is NOT touched.
 *
 * DEFAULT IS DRY-RUN (nothing is written). A CSV report is always
 * created in scripts/output/.
 *
 * Run (from backend/):
 *   npx tsx scripts/migrate-teacher-emails.ts                 # dry-run, all schools
 *   npx tsx scripts/migrate-teacher-emails.ts --tenant=<id>   # dry-run, one school
 *   npx tsx scripts/migrate-teacher-emails.ts --apply         # REALLY update (take DB backup first!)
 *
 * Idempotent: teachers already in the right format are skipped.
 */
import fs from "fs";
import path from "path";
import { PrismaClient } from "@prisma/client";
import { academicStartYear, buildTeacherEmailLocal, generateUniqueTeacherEmail, teacherEmailCandidate } from "../src/utils/teacherEmail";

const prisma: any = new PrismaClient();
const APPLY = process.argv.includes("--apply");
const TENANT = process.argv.find((a) => a.startsWith("--tenant="))?.split("=")[1];

type Row = {
  tenantId: string; teacherId: string; name: string; academicYear: string;
  oldEmail: string; newEmail: string; loginUserId: string; status: string;
};

const csvCell = (v: unknown) => `"${String(v ?? "").replace(/"/g, '""')}"`;

async function main() {
  console.log(`\n=== Teacher email migration — ${APPLY ? "APPLY (writing to DB)" : "DRY-RUN (no changes)"} ===`);
  if (TENANT) console.log(`Tenant filter: ${TENANT}`);

  const teachers = await prisma.teacher.findMany({
    where: { isDeleted: false, ...(TENANT ? { tenantId: TENANT } : {}) },
    select: { id: true, firstName: true, lastName: true, name: true, email: true, tenantId: true, createdAt: true,
      academicYear: { select: { name: true, startDate: true } } },
    orderBy: { createdAt: "asc" }, // older teachers get the un-suffixed email
  });
  console.log(`Teachers found: ${teachers.length}`);

  const reserved = new Set<string>();
  const usedLoginIds = new Set<string>();
  const rows: Row[] = [];
  let changed = 0, alreadyOk = 0, noLogin = 0, failed = 0;

  for (const t of teachers) {
    const year = academicStartYear(t.academicYear);
    const oldEmail = String(t.email || "");
    const row: Row = { tenantId: t.tenantId, teacherId: t.id, name: t.name, academicYear: t.academicYear?.name || "",
      oldEmail, newEmail: "", loginUserId: "", status: "" };
    try {
      const logins = oldEmail
        ? await prisma.user.findMany({
            where: { tenantId: t.tenantId, role: "TEACHER", email: { equals: oldEmail, mode: "insensitive" } },
            select: { id: true, email: true },
          })
        : [];
      if (logins.length > 1) throw new Error(`more than one TEACHER login has email ${oldEmail}`);
      const login = logins[0] || null;
      if (login && usedLoginIds.has(login.id)) throw new Error(`login ${login.id} already linked to another teacher`);
      if (login) usedLoginIds.add(login.id);
      row.loginUserId = login?.id || "";

      // Already in the right format (base or _N suffix)? -> skip
      const local = buildTeacherEmailLocal(t.firstName, t.lastName, year);
      const okPattern = new RegExp(`^${local}(_\\d+)?@rms\\.com$`);
      if (okPattern.test(oldEmail) && (!login || login.email === oldEmail)) {
        reserved.add(oldEmail);
        row.newEmail = oldEmail; row.status = "ALREADY_OK"; alreadyOk++;
        rows.push(row); continue;
      }

      const newEmail = await generateUniqueTeacherEmail(prisma, {
        firstName: t.firstName, lastName: t.lastName, year,
        ignoreTeacherId: t.id, ignoreUserId: login?.id, reserved,
      });
      row.newEmail = newEmail;
      if (newEmail !== teacherEmailCandidate(local, 1)) row.status = "SUFFIXED ";

      if (APPLY) {
        const ops = [prisma.teacher.update({ where: { id: t.id }, data: { email: newEmail } })];
        if (login) ops.push(prisma.user.update({ where: { id: login.id }, data: { email: newEmail } }));
        await prisma.$transaction(ops);
      }
      row.status += login ? (APPLY ? "UPDATED" : "WILL_UPDATE") : (APPLY ? "UPDATED_NO_LOGIN" : "WILL_UPDATE_NO_LOGIN");
      if (!login) noLogin++;
      changed++;
    } catch (e: any) {
      row.status = `ERROR: ${e?.message || e}`; failed++;
    }
    rows.push(row);
  }

  // TEACHER logins that do not belong to any teacher profile (not changed)
  const orphanLogins = await prisma.user.findMany({
    where: { role: "TEACHER", isDeleted: false, ...(TENANT ? { tenantId: TENANT } : {}), id: { notIn: [...usedLoginIds] } },
    select: { id: true, name: true, email: true, tenantId: true },
  });
  for (const u of orphanLogins) {
    rows.push({ tenantId: u.tenantId || "", teacherId: "", name: u.name, academicYear: "", oldEmail: u.email,
      newEmail: "", loginUserId: u.id, status: "LOGIN_WITHOUT_TEACHER_PROFILE (not changed)" });
  }

  const outDir = path.join(__dirname, "output");
  fs.mkdirSync(outDir, { recursive: true });
  const file = path.join(outDir, `teacher-email-migration-${APPLY ? "apply" : "dryrun"}-${new Date().toISOString().replace(/[:.]/g, "-")}.csv`);
  const header = ["tenantId", "teacherId", "name", "academicYear", "oldEmail", "newEmail", "loginUserId", "status"];
  fs.writeFileSync(file, [header.join(","), ...rows.map((r) => header.map((h) => csvCell((r as any)[h])).join(","))].join("\n"), "utf8");

  console.log(`\n${APPLY ? "Updated" : "Will update"}: ${changed}  (of these without login user: ${noLogin})`);
  console.log(`Already OK: ${alreadyOk}   Errors: ${failed}   Logins without teacher profile: ${orphanLogins.length}`);
  console.log(`Report: ${file}`);
  if (!APPLY) console.log(`\nNothing was written. Check the CSV, take a DB backup, then run again with --apply.\n`);
}

main()
  .catch((e) => { console.error(e); process.exitCode = 1; })
  .finally(() => prisma.$disconnect());
