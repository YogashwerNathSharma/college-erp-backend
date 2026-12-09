
// ═══════════════════════════════════════════════════════════════════
// grade.service.ts — Grade Settings CRUD (supports per-exam scales)
// ═══════════════════════════════════════════════════════════════════
//
// A GradeSetting row may be scoped to a specific exam (examId set) or
// act as the tenant-wide DEFAULT scale (examId = null).
//
//   • When an exam has its own grade rows  → those are used.
//   • When an exam has NONE                 → the default scale is used.
//
// This lets admins configure a different grading scale for each exam
// while keeping a single fallback scale for everything else.
// ───────────────────────────────────────────────────────────────────

import prisma from "../../utils/prisma";

// Normalize incoming examId: "" / "default" / undefined → null (default scale)
const normalizeExamId = (examId?: string | null): string | null => {
  if (!examId || examId === "default" || examId === "all") return null;
  return examId;
};

// ─────────────────────────────────────────────────────
// CREATE GRADE (single)
// ─────────────────────────────────────────────────────
export const createGradeService = async (
  data: {
    grade: string;
    minPercent: number;
    maxPercent: number;
    gradePoint?: number;
    remarks?: string;
    examId?: string | null;
  },
  tenantId: string
) => {
  const { examId, ...rest } = data;
  return prisma.gradeSetting.create({
    data: {
      ...rest,
      examId: normalizeExamId(examId),
      tenantId,
    },
  });
};

// ─────────────────────────────────────────────────────
// BULK SET GRADES (replace all for the given scope)
//   examId null  → replaces the tenant-wide default scale
//   examId set   → replaces only that exam's scale
// ─────────────────────────────────────────────────────
export const bulkSetGradesService = async (
  grades: {
    grade: string;
    minPercent: number;
    maxPercent: number;
    gradePoint?: number;
    remarks?: string;
  }[],
  tenantId: string,
  examId?: string | null
) => {
  const scopedExamId = normalizeExamId(examId);

  // Soft delete existing rows for THIS scope only
  // For the default scope (scopedExamId === null) we must also catch legacy
  // rows where the examId field is absent, so re-saving the default scale
  // replaces the old rows instead of leaving stale duplicates behind.
  await prisma.gradeSetting.updateMany({
    where: scopedExamId
      ? { tenantId, examId: scopedExamId, isDeleted: false }
      : { tenantId, isDeleted: false, OR: [{ examId: null }, { examId: { isSet: false } }] },
    data: { isDeleted: true },
  });

  // Create new rows for this scope.
  //
  // IMPORTANT: the examId field must ALWAYS be written explicitly — including
  // as `null` for the tenant-wide default scale. Previously default rows
  // omitted examId entirely to dodge a createMany quirk, but then a document
  // had NO examId field at all. The read query (`where: { examId: null }`)
  // did not match those field-missing documents, so the default scale could
  // be saved but never read back — breaking inheritance for every exam.
  //
  // We use individual create() calls so `examId: null` is set reliably on
  // MongoDB (null ObjectId is fine via create, unlike the old createMany path).
  await Promise.all(
    grades.map((g) =>
      prisma.gradeSetting.create({
        data: {
          grade: g.grade,
          minPercent: g.minPercent,
          maxPercent: g.maxPercent,
          gradePoint: g.gradePoint ?? null,
          remarks: g.remarks ?? null,
          tenantId,
          examId: scopedExamId, // null for default scale, real id for per-exam
        },
      })
    )
  );

  return {
    message: "Grade settings saved",
    count: grades.length,
    examId: scopedExamId,
  };
};

// ─────────────────────────────────────────────────────
// SINGLE SOURCE OF TRUTH for "which grade scale applies to this exam".
// Used by Marks Entry (/api/grade?examId=), Report Card, Results and the
// consolidated card so every screen shows the SAME grade.
//   1. this exam's own scale
//   2. tenant default scale (examId = null / missing)
//   3. last resort: ONE other exam's scale (the most recently created one)
//      — never all scales mixed together (that produced overlapping bands
//      and wrong grades).
// ─────────────────────────────────────────────────────
export const pickEffectiveScale = <T extends { examId?: string | null; minPercent: number; createdAt?: Date | string | null }>(
  rows: T[],
  examId?: string | null
): T[] => {
  const scoped = normalizeExamId(examId);
  const sortDesc = (a: T[]) => [...a].sort((x, y) => y.minPercent - x.minPercent);
  if (scoped) {
    const own = rows.filter((r) => r.examId === scoped);
    if (own.length) return sortDesc(own);
  }
  const defaults = rows.filter((r) => !r.examId);
  if (defaults.length) return sortDesc(defaults);
  if (!rows.length) return [];
  const groups = new Map<string, T[]>();
  rows.forEach((r) => {
    const k = String(r.examId);
    if (!groups.has(k)) groups.set(k, []);
    groups.get(k)!.push(r);
  });
  const newest = (a: T[]) => Math.max(...a.map((r) => (r.createdAt ? new Date(r.createdAt).getTime() : 0)));
  const best = [...groups.values()].sort((a, b) => newest(b) - newest(a))[0];
  return sortDesc(best);
};

const loadTenantScaleRows = (tenantId: string) =>
  prisma.gradeSetting.findMany({ where: { tenantId, isDeleted: false }, orderBy: { minPercent: "desc" } });

// ─────────────────────────────────────────────────────
// GET GRADES
//   No examId        → returns the tenant-wide default scale.
//   examId provided  → returns that exam's scale if it has one,
//                      otherwise falls back to the default scale.
//   The response rows carry an `isInherited` flag so the UI can tell
//   whether the exam is using its own scale or the inherited default.
// ─────────────────────────────────────────────────────
export const getGradesService = async (
  tenantId: string,
  examId?: string | null
) => {
  const scopedExamId = normalizeExamId(examId);
  const rows = await loadTenantScaleRows(tenantId);

  // Default scale request (Grade Settings → Default)
  if (!scopedExamId) {
    return rows.filter((r: any) => !r.examId).map((g) => ({ ...g, isInherited: false }));
  }

  // Exam request → exactly the scale the report card will use.
  const effective = pickEffectiveScale(rows as any[], scopedExamId);
  return effective.map((g: any) => ({ ...g, isInherited: g.examId !== scopedExamId }));
};

// ─────────────────────────────────────────────────────
// RESOLVE SCALE (internal helper for report generation)
//   Returns the effective grade rows for an exam:
//   per-exam scale if present, else the tenant default.
// ─────────────────────────────────────────────────────
export const resolveGradeScaleService = async (
  tenantId: string,
  examId?: string | null
) => {
  const rows = await loadTenantScaleRows(tenantId);
  return pickEffectiveScale(rows as any[], examId);
};

// ─────────────────────────────────────────────────────
// DELETE GRADE
// ─────────────────────────────────────────────────────
export const deleteGradeService = async (
  gradeId: string,
  tenantId: string
) => {
  // Only this school's grade row (another school's id → "not found")
  const own = await prisma.gradeSetting.findFirst({ where: { id: gradeId, tenantId }, select: { id: true } });
  if (!own) throw new Error("Grade not found");
  return prisma.gradeSetting.update({
    where: { id: gradeId },
    data: { isDeleted: true },
  });
};
