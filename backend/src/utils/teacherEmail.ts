//////////////////////////////////////////////////////
// TEACHER LOGIN EMAIL — single source of truth
//
// Format:  firstname + lastname + year @rms.com
//   Ramesh Kumar, academic year 2026-27  ->  rameshkumar2026@rms.com
//
// Rules (keep in sync with scripts/migrate-teacher-emails.ts):
//  - lowercase, only a-z and 0-9 (spaces, dots, titles like
//    "Dr."/"Mrs.", accents and non-latin letters are removed)
//  - year = starting year of the teacher's academic year, and it is
//    FIXED: the email is generated once on create and never changed on
//    update, because Teacher <-> User login matching is done by email.
//  - name part max 50 chars; empty name -> "teacher"
//  - Teacher.email and User.email are globally @unique, so on clash a
//    suffix is added: rameshkumar2026_2@rms.com, _3, ...
//
// This file has NO prisma import on purpose: callers pass their own
// client (app's extended client, a transaction, or a script's client).
//////////////////////////////////////////////////////

export const TEACHER_EMAIL_DOMAIN = "rms.com";
const MAX_NAME_PART = 50;
const MAX_SUFFIX_TRIES = 500;

const TITLE_PREFIX = /^\s*(dr|mr|mrs|ms|miss|prof|smt|shri|sri|km|kumari)\s*\.?\s+/i;

/** "Dr. R.K. Sharma" -> "rksharma" */
export const slugNamePart = (value: unknown): string =>
  String(value ?? "")
    .replace(TITLE_PREFIX, "")
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]/g, "");

/**
 * Starting year of an academic year.
 * Prefers the name ("2026-27" -> 2026) because startDate can shift a day
 * across timezones; falls back to startDate, then the current year.
 */
export const academicStartYear = (
  ay?: { name?: string | null; startDate?: Date | string | null } | null
): number => {
  const fromName = String(ay?.name ?? "").match(/(19|20)\d{2}/);
  if (fromName) return Number(fromName[0]);
  if (ay?.startDate) {
    const d = new Date(ay.startDate);
    if (!Number.isNaN(d.getTime())) return d.getFullYear();
  }
  return new Date().getFullYear();
};

/** Local part without suffix: "rameshkumar2026" */
export const buildTeacherEmailLocal = (firstName: unknown, lastName: unknown, year: number): string => {
  const namePart = (slugNamePart(firstName) + slugNamePart(lastName)).slice(0, MAX_NAME_PART) || "teacher";
  return `${namePart}${year}`;
};

/** Candidate n: 1 -> base@rms.com, 2 -> base_2@rms.com */
export const teacherEmailCandidate = (local: string, n: number): string =>
  `${n <= 1 ? local : `${local}_${n}`}@${TEACHER_EMAIL_DOMAIN}`;

export interface UniqueTeacherEmailOptions {
  firstName: unknown;
  lastName: unknown;
  year: number;
  /** Teacher record that may already own the email (update / migration). */
  ignoreTeacherId?: string | null;
  /** Login User that may already own the email (migration). */
  ignoreUserId?: string | null;
  /** Emails already handed out in this run (dry-run / bulk import). */
  reserved?: Set<string>;
}

/**
 * Returns the first free email for this teacher. Uses findUnique on the
 * @unique email columns so soft-deleted rows (which still hold the unique
 * index) are counted too — the app's prisma extension only filters
 * findFirst/findMany.
 */
export const generateUniqueTeacherEmail = async (db: any, opts: UniqueTeacherEmailOptions): Promise<string> => {
  const local = buildTeacherEmailLocal(opts.firstName, opts.lastName, opts.year);
  for (let n = 1; n <= MAX_SUFFIX_TRIES; n++) {
    const email = teacherEmailCandidate(local, n);
    if (opts.reserved?.has(email)) continue;
    const [teacher, user] = await Promise.all([
      db.teacher.findUnique({ where: { email }, select: { id: true } }),
      db.user.findUnique({ where: { email }, select: { id: true } }),
    ]);
    const teacherTaken = !!teacher && teacher.id !== opts.ignoreTeacherId;
    const userTaken = !!user && user.id !== opts.ignoreUserId;
    if (!teacherTaken && !userTaken) {
      opts.reserved?.add(email);
      return email;
    }
  }
  throw new Error(`Could not generate a unique teacher email for "${local}"`);
};
