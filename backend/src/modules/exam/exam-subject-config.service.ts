// exam-subject-config.service.ts
// ONE place that decides, for an exam: which subjects it has, each subject's
// max marks and passing marks, and the division rule. Used by the single
// report card, bulk report card, Generate Results, Marks Entry and the
// consolidated / aggregated reports, so the same student never sees
// different max/passing marks on different screens.
//
// Max / passing marks, in this order:
//   1. Exam subject config (Add Subjects), matched by subject id; if that id
//      is not a subject of the exam's class+year (e.g. same subject from an
//      older academic year), it is matched to the class subject by NAME —
//      the same id Marks Entry saves marks under.
//   2. Marking Scheme (Masters) whose name matches the exam name.
//   3. 100 max. Passing = scheme passing marks, else round(max × 0.33).

import prisma from "../../utils/prisma";

// Division thresholds — the only place they are defined.
export const DIVISION_FIRST_MIN = 60;
export const DIVISION_SECOND_MIN = 45;
export const divisionFor = (percentage: number): string =>
  percentage >= DIVISION_FIRST_MIN ? "First" : percentage >= DIVISION_SECOND_MIN ? "Second" : "Third";

const norm = (v?: string | null) => (v || "").toLowerCase().replace(/[^a-z0-9]/g, "");

export const findSchemeForExam = (schemes: any[], examName?: string | null) => {
  const key = norm(examName);
  return (
    schemes.find((s: any) => norm(s.name) === key) ||
    schemes.find((s: any) => key && norm(s.name).includes(key)) ||
    null
  );
};

export const defaultMaxPassForExam = (schemes: any[], examName?: string | null) => {
  const s: any = findSchemeForExam(schemes, examName);
  const max = s && Number(s.maxMarks) > 0 ? Number(s.maxMarks) : 100;
  const pass =
    s && s.passingMarks !== null && s.passingMarks !== undefined && Number(s.passingMarks) >= 0
      ? Number(s.passingMarks)
      : Math.round(max * 0.33);
  return { max, pass };
};

export type ResolvedExamSubject = { examId: string; subjectId: string; maxMarks: number; passingMarks: number };

export const resolveExamSubjectRows = async (exam: any, tenantId: string): Promise<ResolvedExamSubject[]> => {
  const [configured, classSubjects, schemes] = await Promise.all([
    prisma.examSubject.findMany({ where: { examId: exam.id, tenantId, isDeleted: false } }),
    prisma.subject.findMany({
      where: { classId: exam.classId, academicYearId: exam.academicYearId, tenantId, isDeleted: false },
      select: { id: true, name: true, isActive: true },
    }),
    prisma.markingScheme.findMany({ where: { tenantId, isActive: true } }),
  ]);
  const { max: defMax, pass: defPass } = defaultMaxPassForExam(schemes, exam.name);

  // A8: Add Subjects empty → only ACTIVE class subjects (same list Marks
  // Entry shows). Inactive subjects no longer appear on report cards with 0.
  const classFallback = () =>
    classSubjects.filter((s: any) => s.isActive !== false).map((s: any) => ({ examId: exam.id, subjectId: s.id, maxMarks: defMax, passingMarks: defPass }));

  if (configured.length === 0) return classFallback();

  const classIds = new Set<string>(classSubjects.map((s: any) => String(s.id)));
  const classIdByName = new Map<string, string>();
  for (const s of classSubjects as any[]) classIdByName.set(norm(s.name), String(s.id));
  const otherIds = configured.map((es: any) => es.subjectId).filter((id: string) => !classIds.has(id));
  const otherRows = otherIds.length
    ? await prisma.subject.findMany({
        where: { id: { in: otherIds }, tenantId },
        select: { id: true, name: true, isDeleted: true },
      })
    : [];
  const otherById = new Map<string, any>();
  for (const s of otherRows as any[]) otherById.set(String(s.id), s);

  const out: ResolvedExamSubject[] = [];
  const seen = new Set<string>();
  for (const es of configured as any[]) {
    let sid: string = es.subjectId;
    if (!classIds.has(sid)) {
      const other: any = otherById.get(sid);
      const mapped = other ? classIdByName.get(norm(other.name)) : undefined;
      if (mapped) sid = mapped;
      else if (!other || other.isDeleted) continue; // deleted subject → not on reports
    }
    if (seen.has(sid)) continue;
    seen.add(sid);
    out.push({
      examId: exam.id,
      subjectId: sid,
      maxMarks: Number(es.maxMarks) > 0 ? Number(es.maxMarks) : defMax,
      passingMarks: es.passingMarks !== null && es.passingMarks !== undefined ? Number(es.passingMarks) : defPass,
    });
  }
  if (!out.length) return classFallback();

  // Marks Entry shows EVERY active class subject (its UI is unchanged), so a
  // subject not added in "Add Subjects" can still get marks — which then
  // silently never reached the report card / results. Add such subjects
  // here, but ONLY when marks were actually entered for them in this exam,
  // so subjects nobody uses don't suddenly appear as empty rows.
  // Max/passing = same default Marks Entry shows (scheme, else 100/33%).
  const missing = classSubjects.filter((s: any) => s.isActive !== false && !seen.has(s.id));
  if (missing.length) {
    const withMarks = await prisma.marksEntry.findMany({
      where: { examId: exam.id, tenantId, isDeleted: false, subjectId: { in: missing.map((s: any) => s.id) } },
      select: { subjectId: true },
      distinct: ["subjectId"],
    });
    const used = new Set(withMarks.map((m: any) => m.subjectId));
    for (const s of missing as any[]) {
      if (!used.has(s.id)) continue;
      out.push({ examId: exam.id, subjectId: s.id, maxMarks: defMax, passingMarks: defPass });
    }
  }
  return out;
};
