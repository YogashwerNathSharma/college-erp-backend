

// ═══════════════════════════════════════════════════════
// exam.service.ts — Full Professional Exam Service (FINAL FIXED)
// ═══════════════════════════════════════════════════════

import prisma from "../../utils/prisma";
import { resolveReportCardTermNames } from "./report-card-print-data.service";
import { validateMarksPayload } from "./marks-validation.service";
import { resolveExamSubjectRows, defaultMaxPassForExam, divisionFor } from "./exam-subject-config.service";
import {
  CreateExamInput,
  UpdateExamInput,
  AddExamSubjectInput,
  EnterMarksInput,
  CustomSeatingInput,
  BulkCreateExamInput,
} from "./exam.types";
import { resolveGradeScaleService as resolveGradeScale, pickEffectiveScale } from "../grade/grade.service";
import { findBy, filterBy, debugLog } from "./lookup";


// ─────────────────────────────────────────────────────
// CONSTANTS
// ─────────────────────────────────────────────────────
const SEATS_PER_BENCH = 3; // Left, Middle, Right

// ─────────────────────────────────────────────────────
// HELPER: make sure a row belongs to this school before changing it by id.
// Without this, an admin of school A could edit/delete school B's exam,
// schedule, question paper or invigilator just by sending its id.
// ─────────────────────────────────────────────────────
async function assertOwned(model: string, id: string, tenantId: string, label: string) {
  const row = await (prisma as any)[model].findFirst({ where: { id, tenantId }, select: { id: true } });
  if (!row) throw new Error(`${label} not found`);
}

// ─────────────────────────────────────────────────────
// HELPER: Build a student's display name without duplication
// If lastName is empty, or equals the firstName (common when the admission
// form copies the first name into last name), show only the first name — so
// we never render "Akash Akash" or "Anil Anil".
// ─────────────────────────────────────────────────────
function formatStudentName(firstName?: string | null, lastName?: string | null): string {
  const first = (firstName || "").trim();
  const last = (lastName || "").trim();
  if (!last) return first;
  if (last.toLowerCase() === first.toLowerCase()) return first;
  return `${first} ${last}`.trim();
}

// ─────────────────────────────────────────────────────
// ATTENDANCE RULE for subject pass/fail (same everywhere: Results, single
// report card, bulk report card):
//   ABSENT          → FAIL in that subject
//   LEAVE / MEDICAL → not counted in pass/fail (status "LEAVE"/"MEDICAL")
//   PRESENT         → PASS if marks >= passing marks, else FAIL
// Old rows that only have isAbsent=true (no status) are treated as ABSENT.
// ─────────────────────────────────────────────────────
function markAttendanceStatus(mark: any): string {
  if (!mark) return "PRESENT";
  const s = String(mark.status || "").toUpperCase();
  if (["ABSENT", "LEAVE", "MEDICAL"].includes(s)) return s;
  return mark.isAbsent ? "ABSENT" : "PRESENT";
}

function subjectResultStatus(mark: any, passingMarks: number): string {
  const att = markAttendanceStatus(mark);
  if (att === "LEAVE" || att === "MEDICAL") return att;
  if (att === "ABSENT") return "FAIL";
  return (mark?.marksObtained ?? 0) >= (passingMarks || 0) ? "PASS" : "FAIL";
}

// ─────────────────────────────────────────────────────
// RESULTS OUT-OF-DATE CHECK
// Marks are saved as delete + fresh insert, so a mark row's createdAt is the
// time it was last saved. If any mark of this exam is newer than the saved
// results, rank/CGPA on Results + report card are stale → show a warning
// ("Marks changed — please Generate Results again"). Rank is NOT
// recalculated silently, so a published rank never changes unnoticed.
// ─────────────────────────────────────────────────────
export const isResultsOutdatedService = async (examId: string, tenantId: string): Promise<boolean> => {
  const [lastMark, lastResult] = await Promise.all([
    prisma.marksEntry.findFirst({
      where: { examId, tenantId, isDeleted: false },
      orderBy: { createdAt: "desc" },
      select: { createdAt: true },
    }),
    prisma.resultSummary.findFirst({
      where: { examId, tenantId, isDeleted: false },
      orderBy: { createdAt: "desc" },
      select: { createdAt: true },
    }),
  ]);
  if (!lastResult || !lastMark) return false; // no results yet → nothing to be stale
  return new Date(lastMark.createdAt).getTime() > new Date(lastResult.createdAt).getTime();
};

// ─────────────────────────────────────────────────────
// SHARED RANK LOGIC (Generate Results, single + bulk consolidated,
// aggregated / half-yearly card all use this, so rank is the same
// everywhere).
//   • Only PRESENT marks of the exam's current subjects count
//     (absent / leave / medical = 0, deleted-subject marks ignored).
//   • Percentage = obtained / the SAME max marks the report shows.
//   • Ties share a rank, standard competition style: 1, 1, 3.
//     Percentages are compared at 2 decimals (what the card prints).
// ─────────────────────────────────────────────────────
function rankPercentForStudent(
  marks: any[],
  examSubjectRows: { examId: string; subjectId: string }[],
  totalMax: number
): number {
  // Only (exam, subject) pairs that are on the report count.
  const allowed = new Set<any>(examSubjectRows.map((es: any) => `${es.examId}|${es.subjectId}`));
  const obtained = (marks || []).reduce((sum: number, m: any) => {
    if (!allowed.has(`${m.examId}|${m.subjectId}`)) return sum;
    if (markAttendanceStatus(m) !== "PRESENT") return sum;
    return sum + (m.marksObtained || 0);
  }, 0);
  return totalMax > 0 ? (obtained / totalMax) * 100 : 0;
}

// SECTION-WISE rank: students are ranked only against their own section
// (VIII A separately from VIII B). Students with no section form one group.
function sectionCompetitionRanks(
  list: { studentId: string; percentage: number }[],
  sectionOf: Map<string, any>
): Map<string, number> {
  const groups = new Map<string, { studentId: string; percentage: number }[]>();
  list.forEach((s) => {
    const key = String(sectionOf.get(s.studentId) || "__none");
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key)!.push(s);
  });
  const out = new Map<string, number>();
  groups.forEach((g) => competitionRanks(g).forEach((r, id) => out.set(id, r)));
  return out;
}

function competitionRanks(list: { studentId: string; percentage: number }[]): Map<string, number> {
  const sorted = [...list].sort((a, b) => b.percentage - a.percentage);
  const ranks = new Map<string, number>();
  let prevPct: number | null = null;
  let prevRank = 0;
  sorted.forEach((s, i) => {
    const pct = Math.round(s.percentage * 100) / 100;
    if (prevPct === null || pct !== prevPct) {
      prevRank = i + 1;
      prevPct = pct;
    }
    ranks.set(s.studentId, prevRank);
  });
  return ranks;
}

// ─────────────────────────────────────────────────────
// SHARED HALF-YEARLY RULE (aggregated card, single consolidated, bulk
// consolidated all use this, so "Half Yearly" means the same everywhere).
//   Order exams by date (startDate, else createdAt); same date → name
//   order FA1, FA2 … SA1, SA2.
//   Half Yearly = every non-SA exam BEFORE the first SA + that first SA
//   (normally FA1, FA2, SA1). SA2 and anything after SA1 → Annual only.
//   No SA exam yet → all FA / non-SA exams (never an empty card).
// ─────────────────────────────────────────────────────
function halfYearlyExamOrderKey(name?: string | null): number {
  const n = (name || "").toUpperCase().replace(/[^A-Z0-9]/g, "");
  const m = n.match(/^(FA|SA)(\d+)/);
  if (m) return (m[1] === "FA" ? 0 : 100) + Number(m[2] || 0);
  return 1000;
}

function isSaExamName(name?: string | null): boolean {
  return /^SA\d+/.test((name || "").toUpperCase().replace(/[^A-Z0-9]/g, ""));
}

function selectHalfYearlyExams<T extends { id: string; name?: string | null; startDate?: any; createdAt?: any }>(exams: T[]): T[] {
  const time = (e: any) => new Date(e.startDate || e.createdAt || 0).getTime();
  const chronological = [...exams].sort((a: any, b: any) => {
    const d = time(a) - time(b);
    return d !== 0 ? d : halfYearlyExamOrderKey(a.name) - halfYearlyExamOrderKey(b.name);
  });
  const firstSaIndex = chronological.findIndex((e) => isSaExamName(e.name));
  const picked =
    firstSaIndex === -1
      ? chronological.filter((e) => !isSaExamName(e.name))
      : [...chronological.slice(0, firstSaIndex).filter((e) => !isSaExamName(e.name)), chronological[firstSaIndex]];
  const ids = new Set<any>(picked.map((e) => e.id));
  return exams.filter((e) => ids.has(e.id)); // keep caller's original order
}

// ─────────────────────────────────────────────────────
// Which exam's Report Card Setup (Life Skills / Health template) the
// consolidated cards use. Before: templateRows[0] = whichever row the DB
// returned first (random when several exams have a template).
// Now: the LAST exam on the card (same order the card prints: sortOrder,
// then FA1, FA2 … SA1, SA2) — SA1 for Half Yearly, SA2 for Annual. If that
// exam has no template, the latest exam that has one. No template at all →
// last exam on the card (extras service falls back to the class skill list).
// ─────────────────────────────────────────────────────
function pickPrintTemplateExamId(exams: any[], templateExamIds: string[]): string {
  const ordered = [...exams].sort((a: any, b: any) => {
    if ((a.sortOrder || 0) !== (b.sortOrder || 0)) return (a.sortOrder || 0) - (b.sortOrder || 0);
    return halfYearlyExamOrderKey(a.name) - halfYearlyExamOrderKey(b.name);
  });
  const withTemplate = new Set(templateExamIds);
  for (let i = ordered.length - 1; i >= 0; i--) {
    if (withTemplate.has(ordered[i].id)) return ordered[i].id;
  }
  return ordered[ordered.length - 1]?.id;
}

// ─────────────────────────────────────────────────────
// RESULT CALCULATION ENGINE
// Automatic mode uses Grade Settings. Manual mode accepts safe arithmetic
// assignments such as: percentage=(totalObtained/totalMaxMarks)*100; cgpa=averageGradePoint
// ─────────────────────────────────────────────────────
function calculateGrade(
  percentage: number,
  gradeSettings: { grade: string; minPercent: number; maxPercent: number }[],
  fallbackSettings?: { grade: string; minPercent: number; maxPercent: number }[]
): string | null {
  // 1. Try the primary scale first (per-exam or whatever is passed in).
  if (gradeSettings && gradeSettings.length > 0) {
    for (const gs of gradeSettings) {
      if (percentage >= gs.minPercent && percentage <= gs.maxPercent) return gs.grade;
    }
  }
  // 2. Primary scale missing or has a gap for this percentage → fall back to
  //    the tenant-wide default scale (configured in Grade Settings, examId=null)
  //    so a grade is still produced without any hardcoded bands.
  if (fallbackSettings && fallbackSettings.length > 0) {
    for (const gs of fallbackSettings) {
      if (percentage >= gs.minPercent && percentage <= gs.maxPercent) return gs.grade;
    }
  }
  // 3. Still nothing → the configured bands have a small gap that doesn't
  //    cover this exact percentage (e.g. band A ends at 89.99 and band A+
  //    starts at 91, leaving 90–90.99 uncovered). Rather than showing a
  //    blank grade, pick whichever configured band (primary + fallback) is
  //    numerically closest to this percentage, so every percentage always
  //    resolves to a sensible grade. No bands are hardcoded here — only the
  //    ones already configured in Grade Settings are considered.
  const allBands = [...(gradeSettings || []), ...(fallbackSettings || [])];
  if (allBands.length > 0) {
    let closest = allBands[0];
    let closestDist = Infinity;
    for (const gs of allBands) {
      const dist =
        percentage < gs.minPercent ? gs.minPercent - percentage
        : percentage > gs.maxPercent ? percentage - gs.maxPercent
        : 0;
      if (dist < closestDist) {
        closestDist = dist;
        closest = gs;
      }
    }
    return closest.grade;
  }
  return null;
}

function calculateGradePoint(
  percentage: number,
  gradeSettings: { grade: string; minPercent: number; maxPercent: number; gradePoint?: number | null }[]
): number | null {
  if (!gradeSettings || gradeSettings.length === 0) return null;
  for (const gs of gradeSettings) {
    if (percentage >= gs.minPercent && percentage <= gs.maxPercent) {
      return gs.gradePoint == null ? null : Number(gs.gradePoint);
    }
  }
  return null;
}

// Safe formula calculator (replaces the old Function(...) eval, which ran the
// admin's formula as real JavaScript = code-injection risk).
// Supports: numbers, variables, + - * / % ** ( ), unary +/-, and the
// functions round/min/max/abs. Anything else is rejected.
const SAFE_FORMULA_FUNCS: Record<string, (...a: number[]) => number> = {
  round: (v: number) => Math.round(v),
  min: (...v: number[]) => Math.min(...v),
  max: (...v: number[]) => Math.max(...v),
  abs: (v: number) => Math.abs(v),
};

function evaluateFormulaExpression(expression: string, variables: Record<string, any>): number {
  const src = (expression || "").trim();
  if (!src || !/^[0-9A-Za-z_+\-*/().,%\s]+$/.test(src)) {
    throw new Error('Invalid formula. Use numbers, variables and + - * / ( ) only.');
  }

  // Tokenize
  const tokens: string[] = [];
  const re = /\s*(\d+\.?\d*|\.\d+|[A-Za-z_][A-Za-z0-9_]*|\*\*|[+\-*/%(),])/y;
  let pos = 0;
  while (pos < src.length) {
    re.lastIndex = pos;
    const m = re.exec(src);
    if (!m) {
      if (/^\s*$/.test(src.slice(pos))) break;
      throw new Error(`Invalid formula near "${src.slice(pos, pos + 10)}"`);
    }
    tokens.push(m[1]);
    pos = re.lastIndex;
  }

  let i = 0;
  const peek = () => tokens[i];
  const take = (expected?: string) => {
    const tk = tokens[i];
    if (expected !== undefined && tk !== expected) throw new Error(`Invalid formula: expected "${expected}"`);
    i++;
    return tk;
  };

  const parseExpr = (): number => {
    let v = parseTerm();
    while (peek() === "+" || peek() === "-") v = take() === "+" ? v + parseTerm() : v - parseTerm();
    return v;
  };
  const parseTerm = (): number => {
    let v = parseUnary();
    while (peek() === "*" || peek() === "/" || peek() === "%") {
      const op = take();
      const r = parseUnary();
      v = op === "*" ? v * r : op === "/" ? v / r : v % r;
    }
    return v;
  };
  const parseUnary = (): number => {
    if (peek() === "-") { take(); return -parseUnary(); }
    if (peek() === "+") { take(); return parseUnary(); }
    return parsePower();
  };
  const parsePower = (): number => {
    const base = parsePrimary();
    if (peek() === "**") { take(); return Math.pow(base, parseUnary()); }
    return base;
  };
  const parsePrimary = (): number => {
    const tk = take();
    if (tk === undefined) throw new Error("Invalid formula: unexpected end");
    if (tk === "(") { const v = parseExpr(); take(")"); return v; }
    if (/^(\d|\.)/.test(tk)) return Number(tk);
    if (/^[A-Za-z_]/.test(tk)) {
      if (peek() === "(") {
        const fn = SAFE_FORMULA_FUNCS[tk];
        if (!fn) throw new Error(`Unknown function "${tk}" in formula`);
        take("(");
        const args: number[] = [];
        if (peek() !== ")") {
          args.push(parseExpr());
          while (peek() === ",") { take(); args.push(parseExpr()); }
        }
        take(")");
        return fn(...args);
      }
      const val = variables[tk];
      if (typeof val !== "number") throw new Error(`Unknown variable "${tk}" in formula`);
      return val;
    }
    throw new Error(`Invalid formula near "${tk}"`);
  };

  const result = parseExpr();
  if (i < tokens.length) throw new Error(`Invalid formula near "${tokens[i]}"`);
  if (!Number.isFinite(result)) throw new Error('Formula returned a non-finite value.');
  return result;
}

function applyManualFormula(formula: string | null | undefined, context: Record<string, number>) {
  const output: { percentage?: number; cgpa?: number } = {};
  if (!formula || !formula.trim()) return output;

  const variables = {
    ...context,
    round: (value: number) => Math.round(value),
    min: Math.min,
    max: Math.max,
    abs: Math.abs,
  } as any;

  for (const statement of formula.split(';').map((s) => s.trim()).filter(Boolean)) {
    const equals = statement.indexOf('=');
    if (equals < 0) {
      output.percentage = evaluateFormulaExpression(statement, variables);
      variables.percentage = output.percentage;
      continue;
    }
    const key = statement.slice(0, equals).trim();
    const expression = statement.slice(equals + 1).trim();
    if (!['percentage', 'cgpa'].includes(key)) {
      throw new Error('Manual formula can set only percentage and cgpa.');
    }
    const value = evaluateFormulaExpression(expression, variables);
    output[key] = value;
    variables[key] = value;
  }
  return output;
}


// ─────────────────────────────────────────────────────
// 1. CREATE EXAM
// ─────────────────────────────────────────────────────
export const createExamService = async (
  data: CreateExamInput,
  tenantId: string
) => {
  return prisma.exam.create({
    data: {
      name: data.name,
      type: data.type || null,
      classId: data.classId,
      sectionId: data.sectionId || null,
      academicYearId: data.academicYearId,
      startDate: data.startDate ? new Date(data.startDate) : null,
      endDate: data.endDate ? new Date(data.endDate) : null,
      resultType: data.resultType || "BOTH",
      tenantId,
    },
  });
};

// ─────────────────────────────────────────────────────
// 2. UPDATE EXAM
// ─────────────────────────────────────────────────────
export const updateExamService = async (
  examId: string,
  data: UpdateExamInput,
  tenantId: string
) => {
  await assertOwned("exam", examId, tenantId, "Exam");
  return prisma.exam.update({
    where: { id: examId },
    data: {
      ...(data.name && { name: data.name }),
      ...(data.type && { type: data.type }),
      ...(data.resultType && { resultType: data.resultType }),
      ...(data.startDate && { startDate: new Date(data.startDate) }),
      ...(data.endDate && { endDate: new Date(data.endDate) }),
    },
  });
};

// ─────────────────────────────────────────────────────
// 3. GET ALL EXAMS (with filters)
// ─────────────────────────────────────────────────────
export const getExamsService = async (
  tenantId: string,
  classId: string | undefined,
  academicYearId: string
) => {
  if (!academicYearId) throw new Error("Academic year context is required");
  const exams = await prisma.exam.findMany({
    where: {
      tenantId,
      isDeleted: false,
      ...(classId && { classId }),
      academicYearId,
    },
    orderBy: [{ sortOrder: "asc" }, { createdAt: "desc" }],
  });
  // Secondary tie-break for exams nobody has reordered yet (sortOrder 0):
  // the same FA1/FA2/.../SA1/SA2 natural order used on the report card, so
  // this list visually matches what "Reorder Terms" (↑/↓) will produce.
  const examOrderKeyForList = (name?: string | null): number => {
    const n = (name || "").toUpperCase().replace(/[^A-Z0-9]/g, "");
    const m = n.match(/^(FA|SA)(\d+)/);
    if (m) return (m[1] === "FA" ? 0 : 100) + Number(m[2] || 0);
    return 1000;
  };
  exams.sort((a: any, b: any) => {
    if ((a.sortOrder || 0) !== (b.sortOrder || 0)) return (a.sortOrder || 0) - (b.sortOrder || 0);
    return examOrderKeyForList(a.name) - examOrderKeyForList(b.name);
  });

  // Resolve class names
  const classIds = [...new Set<any>(exams.map((e) => e.classId))];
  const classes = await prisma.class.findMany({
    where: { tenantId, id: { in: classIds } },
  });

  // Resolve academic-year (session) names so the exam dropdown can show
  // "FA 1 - Class 6 (2026-27)" and users can tell duplicate-named exams apart.
  const yearIds = [...new Set<any>(exams.map((e) => e.academicYearId).filter(Boolean))];
  const years = yearIds.length
    ? await prisma.academicYear.findMany({ where: { id: { in: yearIds } } })
    : [];

  return exams.map((exam) => {
    const cls = findBy(classes, "id", exam.classId);
    const yr = findBy(years, "id", exam.academicYearId);
    return {
      ...exam,
      className: cls?.name || "N/A",
      session: yr?.name || "",
    };
  });
};

// ─────────────────────────────────────────────────────
// 4. GET SINGLE EXAM (with subjects)
// ─────────────────────────────────────────────────────
export const getExamByIdService = async (
  examId: string,
  tenantId: string
) => {
  const exam = await prisma.exam.findFirst({
    where: { id: examId, tenantId, isDeleted: false },
  });

  if (!exam) throw new Error("Exam not found");

  const examSubjects = await prisma.examSubject.findMany({
    where: { examId, tenantId, isDeleted: false },
  });

  const subjectIds = examSubjects.map((es) => es.subjectId);
  const subjects = await prisma.subject.findMany({
    where: { id: { in: subjectIds } },
  });

  const subjectsWithDetails = examSubjects.map((es) => {
    const subject = findBy(subjects, "id", es.subjectId);
    return {
      ...es,
      subjectName: subject?.name || "Unknown",
    };
  });

  return { ...exam, subjects: subjectsWithDetails };
};

// ─────────────────────────────────────────────────────
// 5. DELETE EXAM (soft delete)
// ─────────────────────────────────────────────────────
export const deleteExamService = async (
  examId: string,
  tenantId: string
) => {
  await assertOwned("exam", examId, tenantId, "Exam");
  return prisma.exam.update({
    where: { id: examId },
    data: { isDeleted: true, deletedAt: new Date() },
  });
};

// ─────────────────────────────────────────────────────
// 5.5. MOVE EXAM/TERM UP OR DOWN (sets the column order used on every
//      report card / consolidated report for that class + academic year)
// ─────────────────────────────────────────────────────
export const moveExamService = async (
  examId: string,
  direction: "up" | "down",
  tenantId: string
) => {
  const exam = await prisma.exam.findFirst({ where: { id: examId, tenantId, isDeleted: false } });
  if (!exam) throw new Error("Exam not found");

  // Siblings = all exams that appear together on this class+year's
  // consolidated report. Ordered the same way the report orders them today:
  // explicit sortOrder first, then the automatic FA1/FA2/.../SA1/SA2 order.
  const siblings = await prisma.exam.findMany({
    where: { tenantId, classId: exam.classId, academicYearId: exam.academicYearId, isDeleted: false },
  });

  const examOrderKey = (name?: string | null): number => {
    const n = (name || "").toUpperCase().replace(/[^A-Z0-9]/g, "");
    const m = n.match(/^(FA|SA)(\d+)/);
    if (m) {
      const base = m[1] === "FA" ? 0 : 100;
      return base + Number(m[2] || 0);
    }
    return 1000;
  };
  siblings.sort((a, b) => {
    if (a.sortOrder !== b.sortOrder) return a.sortOrder - b.sortOrder;
    return examOrderKey(a.name) - examOrderKey(b.name);
  });

  const index = siblings.findIndex((s) => s.id === examId);
  if (index === -1) throw new Error("Exam not found in its class/year group");

  const swapWith = direction === "up" ? index - 1 : index + 1;
  if (swapWith < 0 || swapWith >= siblings.length) {
    await Promise.all(
      siblings.map((s, i) => prisma.exam.update({ where: { id: s.id }, data: { sortOrder: i + 1 } }))
    );
    return { message: "No change — already at that end" };
  }

  const reordered = [...siblings];
  [reordered[index], reordered[swapWith]] = [reordered[swapWith], reordered[index]];

  await Promise.all(
    reordered.map((s, i) => prisma.exam.update({ where: { id: s.id }, data: { sortOrder: i + 1 } }))
  );

  return { message: "Order updated" };
};

// ─────────────────────────────────────────────────────
// 6. ADD SUBJECTS TO EXAM (Bulk)
// ─────────────────────────────────────────────────────
export const addExamSubjectsService = async (
  data: AddExamSubjectInput,
  tenantId: string
) => {
  const { examId, subjects } = data;

  // Soft delete old subjects
  await prisma.examSubject.updateMany({
    where: { examId, tenantId },
    data: { isDeleted: true, deletedAt: new Date() },
  });

  // Create new
  const subjectData = subjects.map((s) => ({
    examId,
    subjectId: s.subjectId,
    maxMarks: s.maxMarks,
    passingMarks: s.passingMarks,
    tenantId,
  }));

  await prisma.examSubject.createMany({ data: subjectData });

  return { message: "Subjects added successfully", count: subjects.length };
};

// ─────────────────────────────────────────────────────
// 7. GET EXAM SUBJECTS
// ─────────────────────────────────────────────────────
export const getExamSubjectsService = async (
  examId: string,
  tenantId: string
) => {
  const examSubjects = await prisma.examSubject.findMany({
    where: { examId, tenantId, isDeleted: false },
  });

  const subjectIds = examSubjects.map((es) => es.subjectId);
  const subjects = await prisma.subject.findMany({
    where: { id: { in: subjectIds } },
  });

  return examSubjects.map((es) => {
    const subject = findBy(subjects, "id", es.subjectId);
    return {
      ...es,
      subjectName: subject?.name || "Unknown",
    };
  });
};

// ─────────────────────────────────────────────────────
// 8. ENTER / UPDATE MARKS (Bulk — Upsert logic)
// ─────────────────────────────────────────────────────
export const enterMarksService = async (
  data: EnterMarksInput,
  tenantId: string
) => {
  const { examId, marks } = data;

  // Reject bad rows (negative, above max, wrong subject/student, other
  // tenant's exam) BEFORE anything is deleted. Throws MarksValidationError.
  await validateMarksPayload(examId, marks, tenantId);

  let created = 0;
  let updated = 0;

  // Normalize attendance status. Accepts an explicit status
  // ("PRESENT" | "ABSENT" | "LEAVE" | "MEDICAL") and falls back to the legacy
  // isAbsent flag so older clients keep working. isAbsent is kept in sync:
  // it is true whenever the student did not appear (status != PRESENT).
  const VALID_STATUSES = ["PRESENT", "ABSENT", "LEAVE", "MEDICAL"];
  const resolveStatus = (m: any): string => {
    const raw = (m.status || "").toString().toUpperCase();
    if (VALID_STATUSES.includes(raw)) return raw;
    return m.isAbsent ? "ABSENT" : "PRESENT";
  };

  // Performance: the previous per-mark update/create approach (and even a
  // Promise.all of hundreds of updates) overwhelmed MongoDB — parallel writes
  // collided and aborted the transaction (P2028), taking minutes.
  //
  // Marks entry is a full "replace" of this exam's marks anyway, so the fastest
  // safe approach is just TWO bulk queries, no per-row transactions:
  //   1. Hard-delete all existing marks for this exam (deleteMany).
  //   2. Insert the fresh set in one createMany.
  const cleanMarks = marks.filter((m: any) => m.subjectId && m.studentId);

  const toCreate = cleanMarks.map((m: any) => {
    const status = resolveStatus(m);
    const didNotAppear = status !== "PRESENT";
    return {
      examId,
      studentId: m.studentId,
      subjectId: m.subjectId,
      marksObtained: didNotAppear ? 0 : (Number(m.marksObtained) || 0),
      isAbsent: didNotAppear,
      status,
      tenantId,
    };
  });

  // Nothing valid to save → do NOT touch existing marks. (Previously an
  // empty/invalid payload still ran deleteMany and wiped the whole exam.)
  if (toCreate.length === 0) {
    return { message: "No valid marks to save", created: 0, updated: 0, total: marks.length };
  }

  // Replace ONLY the students present in this payload. A section teacher
  // saving Section A must never delete Section B's marks for the same exam.
  // Admin Marks Entry sends the whole class, so it still replaces everything.
  const payloadStudentIds = [...new Set<any>(toCreate.map((m) => m.studentId))];

  // Delete + insert run together: if the insert fails, the delete is rolled
  // back, so old marks are never lost on a failed save.
  await prisma.$transaction([
    prisma.marksEntry.deleteMany({
      where: { examId, tenantId, studentId: { in: payloadStudentIds } },
    }),
    prisma.marksEntry.createMany({ data: toCreate }),
  ]);
  created = toCreate.length;
  updated = 0;

  return {
    message: "Marks saved successfully",
    created,
    updated,
    total: marks.length,
  };
};

// ─────────────────────────────────────────────────────
// 12.6. BULK REPORT CARDS (same exact output shape as getReportCardService,
//        for MANY students at once) — used by the "Bulk Print" screen.
//
//        getReportCardService was being called once PER STUDENT there,
//        and each call does ~10 sequential DB round trips (exam, student,
//        examSubject, subject, marks, resultSummary, 3x gradeSetting,
//        tenant, class, academicYear, enrollment, section...). For 80
//        students that is 800+ round trips. Here, every one of those
//        exam-level lookups (exam/tenant/class/academicYear/subjects/
//        grade scales) runs exactly ONCE no matter how many students are
//        requested, and the only per-student data (marks, enrollment) is
//        fetched in a single batched query each (`studentId: { in: [...] }`)
//        instead of one query per student. The per-student report is then
//        built in plain JS from that already-loaded data — zero extra DB
//        calls per student. Output for each student is identical to what
//        getReportCardService returns for that student/exam.
// ─────────────────────────────────────────────────────
export const getBulkReportCardsService = async (
  examId: string,
  studentIds: string[],
  tenantId: string
) => {
  const exam = await prisma.exam.findFirst({
    where: { id: examId, tenantId, isDeleted: false },
  });
  if (!exam) throw new Error("Exam not found");

  // Subjects + max/passing marks from the ONE shared resolver (same as Marks Entry / Results).
  let examSubjects: any[] = await resolveExamSubjectRows(exam, tenantId);

  const subjectIds = examSubjects.map((es: any) => es.subjectId);
  const subjects = await prisma.subject.findMany({
    where: { id: { in: subjectIds }, isDeleted: false },
  });

  const subjectSort = new Map<any, any>(subjects.map((s: any) => [s.id, s]));
  examSubjects = [...examSubjects].sort((a: any, b: any) => {
    const sa = subjectSort.get(a.subjectId);
    const sb = subjectSort.get(b.subjectId);
    const oa = sa?.sortOrder || 0;
    const ob = sb?.sortOrder || 0;
    if (oa !== ob) return oa - ob;
    const ca = sa?.createdAt ? new Date(sa.createdAt).getTime() : 0;
    const cb = sb?.createdAt ? new Date(sb.createdAt).getTime() : 0;
    return ca - cb; // older subject first (creation order)
  });

  // Per-exam scale if configured for this exam, else the tenant default —
  // same resolution as the single-student service, just done ONCE here.
  // Speed: all of these are independent → ONE parallel round instead of
  // ~11 sequential DB round trips. Same queries, same results.
  const [
    examScale, tenant, classInfo, academicYear,
    students, enrollments, allMarks, resultSummaries, resultsOutdated, houseNameByStudent, houseCtx,
  ] = await Promise.all([
    resolveGradeScale(tenantId, examId),
    prisma.tenant.findUnique({ where: { id: tenantId }, select: { name: true, logoUrl: true, address: true, phone: true, affiliationNo: true } }),
    prisma.class.findFirst({ where: { tenantId, id: exam.classId } }),
    prisma.academicYear.findFirst({ where: { id: exam.academicYearId, tenantId, isDeleted: false } }),
    prisma.student.findMany({
      where: { tenantId, id: { in: studentIds }, isDeleted: false },
      select: {
        id: true, firstName: true, lastName: true, admissionNo: true,
        fatherName: true, motherName: true, dob: true, rollNumber: true, photoUrl: true,
      },
    }),
    prisma.enrollment.findMany({
      where: { studentId: { in: studentIds }, classId: exam.classId, academicYearId: exam.academicYearId, tenantId, status: "active", isDeleted: false },
    }),
    prisma.marksEntry.findMany({ where: { examId, studentId: { in: studentIds }, tenantId, isDeleted: false } }),
    prisma.resultSummary.findMany({ where: { examId, studentId: { in: studentIds }, tenantId, isDeleted: false } }),
    isResultsOutdatedService(examId, tenantId),
    resolveHouseNames(tenantId, studentIds),
    loadHouseContext(tenantId, exam.classId), // House Master class/section fallback
  ]);
  // ONE scale, same as Marks Entry (/api/grade?examId=) — see pickEffectiveScale.
  const gradeSettings = examScale || [];
  const effectiveFallback: typeof gradeSettings = [];
  const studentById = new Map<any, any>(students.map((s: any) => [s.id, s]));
  const enrollmentByStudent = new Map<any, any>(enrollments.map((e: any) => [e.studentId, e]));

  const sectionIds = [...new Set<any>(enrollments.map((e: any) => e.sectionId).filter(Boolean))];
  const sections = sectionIds.length ? await prisma.section.findMany({ where: { tenantId, id: { in: sectionIds } } }) : [];
  const sectionById = new Map<any, any>(sections.map((s: any) => [s.id, s]));

  const subjectById = new Map<any, any>(subjects.map((x: any) => [x.id, x]));
  const marksByStudent = new Map<string, typeof allMarks>();
  allMarks.forEach((m: any) => {
    if (!marksByStudent.has(m.studentId)) marksByStudent.set(m.studentId, []);
    marksByStudent.get(m.studentId)!.push(m);
  });

  const resultSummaryByStudent = new Map<any, any>(resultSummaries.map((r: any) => [r.studentId, r]));

  // Build each student's report purely in memory — no DB calls in this loop.
  return studentIds
    .map((studentId) => {
      const student = studentById.get(studentId);
      if (!student) return null; // same as "Student not found" — skip silently in bulk

      const marks = marksByStudent.get(studentId) || [];
      const markBySubject = new Map<any, any>(marks.map((m: any) => [m.subjectId, m]));
      const resultSummary = resultSummaryByStudent.get(studentId) || null;
      const enrollment = enrollmentByStudent.get(studentId);
      const sectionId = enrollment?.sectionId || exam.sectionId;
      const sectionName = sectionId ? (sectionById.get(sectionId)?.name || "") : "";

      const subjectMarks = examSubjects.map((es: any) => {
        const subject: any = subjectById.get(es.subjectId);
        const mark = markBySubject.get(es.subjectId);
        const obtained = mark?.marksObtained ?? 0;
        const percent = es.maxMarks > 0 ? (obtained / es.maxMarks) * 100 : 0;
        // Same rule as Marks Entry: AB / L / M for non-present, no grade
        // when marks were never entered, else grade of the subject %.
        const att = markAttendanceStatus(mark);
        const subjectGrade =
          mark && att !== "PRESENT"
            ? (att === "LEAVE" ? "L" : att === "MEDICAL" ? "M" : "AB")
            : mark?.marksObtained === null || mark?.marksObtained === undefined
              ? null
              : calculateGrade(percent, gradeSettings, effectiveFallback);
        return {
          subjectName: subject?.name || "Unknown",
          maxMarks: es.maxMarks,
          passingMarks: es.passingMarks,
          marksObtained: obtained,
          isAbsent: markAttendanceStatus(mark) !== "PRESENT",
          attendanceStatus: markAttendanceStatus(mark),
          percentage: Math.round(percent * 100) / 100,
          grade: subjectGrade,
          status: subjectResultStatus(mark, es.passingMarks),
        };
      });

      const liveTotalObtained = subjectMarks.reduce((sum, s) => sum + (s.isAbsent ? 0 : (s.marksObtained || 0)), 0);
      const liveTotalMax = subjectMarks.reduce((sum, s) => sum + (s.maxMarks || 0), 0);
      const livePct = liveTotalMax > 0 ? (liveTotalObtained / liveTotalMax) * 100 : 0;
      const livePassed = subjectMarks.filter((s) => s.status === "PASS").length;
      const liveFailed = subjectMarks.filter((s) => s.status === "FAIL").length;
      const liveGrade = calculateGrade(livePct, gradeSettings, effectiveFallback);
      const liveStatus = liveFailed === 0 ? "PASS" : "FAIL";
      let liveDivision: string | null = null;
      if (liveStatus === "PASS") liveDivision = divisionFor(livePct);

      return {
        tenant,
        exam: {
          name: exam.name,
          type: exam.type,
          resultType: exam.resultType,
          startDate: exam.startDate,
          endDate: exam.endDate,
          academicYear: academicYear?.name || "",
        },
        student: {
          id: student.id,
          name: formatStudentName(student.firstName, student.lastName),
          admissionNo: student.admissionNo,
          fatherName: student.fatherName,
          className: classInfo?.name || "",
          motherName: student.motherName || "",
          dob: student.dob ? new Date(student.dob).toLocaleDateString("en-IN") : "",
          rollNo: student.rollNumber || "",
          section: sectionName,
          photoUrl: student.photoUrl || "",
          house: houseNameByStudent.get(studentId) || pickHouseName(houseCtx, exam.classId, sectionId),
        },
        subjectMarks,
        summary: {
          totalMarks: Math.round(liveTotalObtained * 100) / 100,
          totalMaxMarks: liveTotalMax,
          percentage: Math.round(livePct * 100) / 100,
          grade: liveGrade,
          cgpa: resultSummary?.cgpa ?? null,
          rank: resultSummary?.rank ?? null,
          resultsOutdated,
          division: liveDivision,
          status: liveStatus,
          totalSubjects: subjectMarks.length,
          passedSubjects: livePassed,
          failedSubjects: liveFailed,
        },
      };
    })
    .filter((r) => r !== null);
};

// ─────────────────────────────────────────────────────
// 12.5. AGGREGATED REPORT CARD (Half Yearly = FA* + first SA, or Full = all
//        terms) — single flat subject list (sum across the included exams),
//        same shape as the single-exam report card above. This is what the
//        "Half Yearly" button and the "Half Yearly" / "Annual" template
//        options actually render — previously they silently showed just the
//        ONE exam passed in the URL, which is why FA2/SA1 never appeared.
// ─────────────────────────────────────────────────────
export const getAggregatedReportService = async (
  examId: string,
  studentId: string,
  tenantId: string,
  scope: "half-yearly" | "full"
) => {
  // A7: ONE code path. The aggregated card (ReportCard page "Half Yearly" /
  // "Annual") is built from the consolidated report — same exams, subjects,
  // max/passing marks, AB/L/ML, grades, section-wise rank and Pass/Fail —
  // just flattened to one row per subject (sum of all exams). Before, this
  // was a separate ~240-line copy that could show a different total.
  const anchorExam = await prisma.exam.findFirst({ where: { id: examId, tenantId, isDeleted: false } });
  if (!anchorExam) throw new Error("Exam not found");

  const c: any = await getConsolidatedReportService(
    studentId, anchorExam.academicYearId, anchorExam.classId, tenantId, scope
  );

  const subjectMarks = (c.subjects || []).map((s: any) => {
    const atts = (s.examMarks || []).map((em: any) => em.attendanceStatus || (em.isAbsent ? "ABSENT" : "PRESENT"));
    const allNotPresent = atts.length > 0 && atts.every((x: string) => x !== "PRESENT");
    const attendanceStatus = !allNotPresent
      ? "PRESENT"
      : atts.every((x: string) => x === "MEDICAL") ? "MEDICAL"
      : atts.every((x: string) => x === "LEAVE" || x === "MEDICAL") ? "LEAVE"
      : "ABSENT";
    const status =
      s.status === "LEAVE" ? (attendanceStatus === "MEDICAL" ? "MEDICAL" : "LEAVE")
      : s.status || (s.totalMarks >= (s.passingMarks || 0) ? "PASS" : "FAIL");
    return {
      subjectName: s.subjectName,
      maxMarks: s.totalMaxMarks,
      passingMarks: s.passingMarks || 0,
      marksObtained: s.totalMarks,
      isAbsent: attendanceStatus !== "PRESENT",
      attendanceStatus,
      percentage: s.percentage,
      grade: s.finalGrade,
      status,
    };
  });

  const g = c.grandTotal || {};
  return {
    tenant: c.tenant,
    exam: {
      name: scope === "half-yearly" ? "Half Yearly Examination" : "Annual Examination",
      type: scope === "half-yearly" ? "HALF_YEARLY" : "ANNUAL",
      resultType: anchorExam.resultType,
      academicYear: c.academicYear || "",
    },
    student: c.student,
    subjectMarks,
    summary: {
      totalMarks: g.totalMarks ?? 0,
      totalMaxMarks: g.totalMaxMarks ?? 0,
      percentage: g.percentage ?? 0,
      grade: g.grade ?? null,
      cgpa: null,
      rank: g.rank ?? null,
      division: g.division ?? null,
      status: g.status || (subjectMarks.some((s: any) => s.status === "FAIL") ? "FAIL" : "PASS"),
      totalSubjects: subjectMarks.length,
      passedSubjects: subjectMarks.filter((s: any) => s.status === "PASS").length,
      failedSubjects: subjectMarks.filter((s: any) => s.status === "FAIL").length,
    },
  };
};

// ─────────────────────────────────────────────────────
// 9. GET MARKS FOR AN EXAM (for marks entry page)
// ─────────────────────────────────────────────────────
export const getMarksService = async (
  examId: string,
  tenantId: string
) => {
  const exam = await prisma.exam.findFirst({
    where: { id: examId, tenantId, isDeleted: false },
  });

  if (!exam) throw new Error("Exam not found");

  // ⚡ speed: every query below depends only on `exam`, so run them all in ONE
  // parallel round instead of ~8 sequential round-trips. Same queries, same results.
  const [examClass, examYear, examSubjectsRaw, markingSchemes, subjects, enrollments, sectionRows, existingMarks] = await Promise.all([
    exam.classId
      ? prisma.class.findFirst({ where: { tenantId, id: exam.classId }, select: { id: true, name: true } })
      : null,
    exam.academicYearId
      ? prisma.academicYear.findFirst({ where: { id: exam.academicYearId }, select: { id: true, name: true } })
      : null,
    prisma.examSubject.findMany({
      where: { examId, tenantId, isDeleted: false },
    }),
    // Marking Scheme (Masters) default max/passing for subjects without explicit config
    prisma.markingScheme.findMany({
      where: { tenantId, isActive: true },
    }),
    // ALL active subjects of the exam's class + year, in report-card order
    prisma.subject.findMany({
      where: {
        classId: exam.classId,
        academicYearId: exam.academicYearId,
        tenantId,
        isDeleted: false,
        isActive: true,
      },
      orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }],
    }),
    // Enrolled students
    prisma.enrollment.findMany({
      where: {
        classId: exam.classId,
        ...(exam.sectionId && { sectionId: exam.sectionId }),
        academicYearId: exam.academicYearId,
        tenantId,
        status: "active",
        isDeleted: false,
      },
      select: { studentId: true, sectionId: true },
    }),
    // ALL sections of the class (so the Section filter always lists every section)
    prisma.section.findMany({
      where: { classId: exam.classId, tenantId, isActive: true, isDeleted: false },
      select: { id: true, name: true },
    }),
    // Existing marks
    prisma.marksEntry.findMany({
      where: { examId, tenantId, isDeleted: false },
    }),
  ]);
  let examSubjects: any[] = examSubjectsRaw;

  const normalizeName = (v?: string | null) =>
    (v || "").toLowerCase().replace(/[^a-z0-9]/g, "");
  const examKey = normalizeName(exam.name);
  const matchedScheme =
    markingSchemes.find((ms: any) => normalizeName(ms.name) === examKey) ||
    markingSchemes.find(
      (ms: any) => examKey && normalizeName(ms.name).includes(examKey)
    ) ||
    null;
  const { max: defaultMax, pass: defaultPass } = defaultMaxPassForExam(markingSchemes, exam.name);

  // Map configured examSubject rows by subjectId for quick lookup of custom marks
  const configuredBySubject = new Map(
    examSubjects.map((es: any) => [es.subjectId, es])
  );

  // Resolve names for ALL configured subjectIds so we can fall back to a NAME
  // match when the configured subject id doesn't line up with the class+year
  // subject id (e.g. the same subject exists under a different academic year
  // with a different id). Without this, saved max/passing marks silently fall
  // back to the 100/33 defaults below.
  const configuredSubjectIds = examSubjects.map((es: any) => es.subjectId);
  const studentIds = enrollments.map((e: any) => e.studentId);
  const [configuredSubjectRows, students] = await Promise.all([
    configuredSubjectIds.length > 0
      ? prisma.subject.findMany({
          where: { id: { in: configuredSubjectIds } },
          select: { id: true, name: true },
        })
      : Promise.resolve([] as any[]),
    prisma.student.findMany({
      where: { tenantId, id: { in: studentIds }, isDeleted: false },
      select: { id: true, firstName: true, lastName: true, admissionNo: true }, // speed: only what the register needs
      orderBy: { firstName: "asc" },
    }),
  ]);
  const configNameById = new Map(
    configuredSubjectRows.map((s: any) => [s.id, s.name])
  );
  const configuredByName = new Map(
    examSubjects
      .map((es: any) => [configNameById.get(es.subjectId), es] as [any, any])
      .filter(([name]: any) => name)
  );

  // Build the full examSubjects list = every class subject, merged with any
  // configured custom marks (matched by id first, then by name). (Not
  // persisted — marks save by subjectId.)
  examSubjects = subjects.map((s: any) => {
    const cfg: any =
      configuredBySubject.get(s.id) || configuredByName.get(s.name);
    return {
      subjectId: s.id,
      maxMarks: cfg?.maxMarks ?? defaultMax,
      passingMarks: cfg?.passingMarks ?? defaultPass,
    };
  }) as any;


  // Map studentId -> sectionId (from enrollment) so the register can be
  // filtered section-wise on the client.
  const sectionByStudent = new Map(
    enrollments.map((e: any) => [e.studentId, e.sectionId || null])
  );
  // ALL sections of this exam's class (Section master), not just the ones
  // that happen to have an enrolled student right now — so the register's
  // Section filter always offers every section of the class.
  // Also include ACTIVE sections the enrolled students actually sit in
  // (their section may be linked to an equivalent class record).
  const enrolledSecIds = [...new Set<any>(enrollments.map((e: any) => e.sectionId).filter(Boolean))];
  const missingSecIds = enrolledSecIds.filter((id: any) => !sectionRows.some((s: any) => s.id === id));
  const extraSections = missingSecIds.length
    ? await prisma.section.findMany({ where: { tenantId, id: { in: missingSecIds }, isActive: true, isDeleted: false }, select: { id: true, name: true } })
    : [];
  const allSectionRows = [...sectionRows, ...extraSections];
  const sectionNameById = new Map<any, any>(allSectionRows.map((s: any) => [s.id, s.name]));
  const sectionsList = allSectionRows
    .map((s: any) => ({ id: s.id, name: s.name }))
    .sort((a: any, b: any) => a.name.localeCompare(b.name));


  const markByKey = new Map<any, any>(existingMarks.map((m: any) => [`${m.studentId}|${m.subjectId}`, m]));

  // Build subject list
  const subjectList = examSubjects.map((es) => {
    const subject = findBy(subjects, "id", es.subjectId);
    return {
      subjectId: es.subjectId,
      subjectName: subject?.name || "Unknown",
      maxMarks: es.maxMarks,
      passingMarks: es.passingMarks,
    };
  });

  // Build student marks matrix
  const studentMarks = students.map((student) => {
    const marks: any = {};
    subjectList.forEach((sub) => {
      const entry = markByKey.get(`${student.id}|${sub.subjectId}`); // speed: Map, not .find()
      marks[sub.subjectId] = {
        marksObtained: entry?.marksObtained ?? null,
        isAbsent: entry?.isAbsent ?? false,
        status: (entry as any)?.status ?? (entry?.isAbsent ? "ABSENT" : "PRESENT"),
      };
    });

    return {
      studentId: student.id,
      studentName: formatStudentName(student.firstName, student.lastName),
      admissionNo: student.admissionNo || "",
      sectionId: sectionByStudent.get(student.id) || null,
      sectionName: sectionNameById.get(sectionByStudent.get(student.id)) || "",
      marks,
    };
  });

  return {
    // Enrich exam with populated class + session so the register header can
    // show "Class: X" and "Session: YYYY-YYYY" for the current tenant.
    exam: {
      ...exam,
      class: examClass ? { _id: examClass.id, name: examClass.name } : null,
      className: examClass?.name || "",
      academicYear: examYear ? { _id: examYear.id, name: examYear.name } : null,
      session: examYear?.name || "",
    },
    subjects: subjectList,
    students: studentMarks,
    sections: sectionsList,
  };
};

// ─────────────────────────────────────────────────────
// 10. GENERATE RESULTS
// ─────────────────────────────────────────────────────
export const generateResultService = async (
  examId: string,
  tenantId: string
) => {
  const exam = await prisma.exam.findFirst({
    where: { id: examId, tenantId, isDeleted: false },
  });
  if (!exam) throw new Error("Exam not found");

  // Subjects + max/passing marks from the ONE shared resolver (same as report card).
  let examSubjects: any[] = await resolveExamSubjectRows(exam, tenantId);

  const totalMaxMarks = examSubjects.reduce((sum, es) => sum + es.maxMarks, 0);

  // Only students of this exam's class (and section, if the exam is section-specific)
  const enrollWhere: any = { classId: exam.classId, academicYearId: exam.academicYearId, tenantId, status: "active", isDeleted: false };
  if (exam.sectionId) enrollWhere.sectionId = exam.sectionId;
  const enrollments = await prisma.enrollment.findMany({ where: enrollWhere, select: { studentId: true, sectionId: true } });
  if (enrollments.length === 0) {
    throw new Error("No active students are enrolled in this exam's academic year and class. Existing results were not changed.");
  }
  const sectionByStudentForRank = new Map<any, any>(enrollments.map((e: any) => [e.studentId, e.sectionId]));
  const allowedStudentIds = new Set<any>(enrollments.map((e) => e.studentId));

  const allMarks = (await prisma.marksEntry.findMany({
    where: { examId, tenantId, isDeleted: false },
  })).filter((m) => allowedStudentIds.has(m.studentId));


  // Only marks of subjects that are in this exam's subject list (active
  // subjects) count. Marks of deleted/inactive subjects stay in the DB but
  // must not add to the total — totalMaxMarks only covers active subjects,
  // so counting them pushed the percentage too high (even above 100%).
  const examSubjectIdSet = new Set<any>(examSubjects.map((es) => es.subjectId));
  const studentMarksMap: Record<string, typeof allMarks> = {};
  allMarks.forEach((m) => {
    if (!examSubjectIdSet.has(m.subjectId)) return;
    if (!studentMarksMap[m.studentId]) studentMarksMap[m.studentId] = [];
    studentMarksMap[m.studentId].push(m);
  });
  // Every enrolled student gets a result row — even one whose marks were
  // never entered (before, they were silently left off Results with no
  // rank). No marks → 0 total, FAIL, ranked last (0%).
  allowedStudentIds.forEach((sid) => {
    if (!studentMarksMap[sid]) studentMarksMap[sid] = [];
  });

  // Grade scale — SAME resolution as the report card (getReportCardService):
  //   1. this exam's own scale  2. tenant default scale (examId = null)
  //   3. any configured scale. Previously every scale of the school was
  //   mixed together here, so Results and the report card could show
  //   different grades for the same percentage.
  const gradeSettings = (await resolveGradeScale(tenantId, examId)) || [];
  const effectiveFallback: typeof gradeSettings = [];

  const resultTypeConfig = await prisma.resultType.findFirst({
    where: { tenantId, name: exam.resultType, isDeleted: false },
  });
  const resultType = String(exam.resultType || "BOTH").toUpperCase();
  const calculationMode = String(resultTypeConfig?.calculationMode || "AUTOMATIC").toUpperCase();
  const manualFormula = resultTypeConfig?.formula || null;

  const results: any[] = [];

  for (const [studentId, marks] of Object.entries(studentMarksMap)) {
    // Absent / Leave / Medical rows count as 0 obtained (same as report card).
    const totalObtained = marks.reduce(
      (sum, m) => sum + (markAttendanceStatus(m) === "PRESENT" ? (m.marksObtained || 0) : 0), 0
    );
    let percentage = totalMaxMarks > 0 ? (totalObtained / totalMaxMarks) * 100 : 0;

    let passedSubjects = 0;
    let failedSubjects = 0;
    const subjectGradePoints: number[] = [];

    marks.forEach((m) => {
      const examSubject = findBy(examSubjects, "subjectId", m.subjectId);
      if (!examSubject) return;
      const subjStatus = subjectResultStatus(m, examSubject.passingMarks);
      if (subjStatus === "PASS") passedSubjects++;
      else if (subjStatus === "FAIL") failedSubjects++;
      // LEAVE / MEDICAL → not counted either way

      if (markAttendanceStatus(m) === "PRESENT" && examSubject.maxMarks > 0) {
        const subjectPercentage = (m.marksObtained / examSubject.maxMarks) * 100;
        const point = calculateGradePoint(subjectPercentage, gradeSettings) ?? calculateGradePoint(subjectPercentage, effectiveFallback);
        if (point != null) subjectGradePoints.push(point);
      }
    });

    const averageGradePoint = subjectGradePoints.length
      ? subjectGradePoints.reduce((sum, point) => sum + point, 0) / subjectGradePoints.length
      : null;

    // Manual formula runs ONCE; its percentage (if set) feeds the grade,
    // its cgpa (if set) overrides the average grade point.
    let manualCgpa: number | undefined;
    if (calculationMode === "MANUAL" && manualFormula) {
      const manual = applyManualFormula(manualFormula, {
        totalObtained,
        totalMaxMarks,
        percentage,
        averageGradePoint: averageGradePoint ?? 0,
        subjectCount: examSubjects.length,
        passedSubjects,
        failedSubjects,
      });
      if (manual.percentage != null) percentage = manual.percentage;
      if (manual.cgpa != null) manualCgpa = manual.cgpa;
    }

    const grade = calculateGrade(percentage, gradeSettings, effectiveFallback);
    const cgpa = manualCgpa ?? averageGradePoint;

    const status = marks.length === 0 ? "FAIL" : failedSubjects === 0 ? "PASS" : "FAIL";
    let division = null;
    if (status === "PASS") division = divisionFor(percentage);

    const includeMarks = ["MARKS", "BOTH", "MARKS_GRADE_CGPA"].includes(resultType);
    const includeGrade = ["GRADE", "BOTH", "MARKS_GRADE_CGPA"].includes(resultType);
    const includeCgpa = ["CGPA", "MARKS_GRADE_CGPA"].includes(resultType);

    results.push({
      studentId,
      totalMarks: includeMarks ? Math.round(totalObtained * 100) / 100 : 0,
      totalMaxMarks,
      percentage: Math.round(percentage * 100) / 100,
      grade: includeGrade ? grade : null,
      cgpa: includeCgpa && cgpa != null ? Math.round(cgpa * 100) / 100 : null,
      division,
      status,
      totalSubjects: examSubjects.length,
      passedSubjects,
      failedSubjects,
    });
  }

  results.sort((a, b) => b.percentage - a.percentage);
  const resultRanks = sectionCompetitionRanks(results, sectionByStudentForRank); // rank within section
  results.forEach((r) => { r.rank = resultRanks.get(r.studentId) || 0; });

  // Replace this exam's results in ONE transaction:
  //   • old rows (incl. earlier soft-deleted ones) are removed, so rows no
  //     longer pile up on every Generate;
  //   • new rows are inserted in one bulk createMany;
  //   • exam is marked published (same flow as before).
  // If any step fails, everything is rolled back and the previous results
  // stay exactly as they were — the exam is never left with no results.
  const resultRows = results.map((r) => ({
    examId,
    studentId: r.studentId,
    tenantId,
    totalMarks: r.totalMarks,
    totalMaxMarks: r.totalMaxMarks,
    percentage: r.percentage,
    grade: r.grade,
    cgpa: r.cgpa,
    rank: r.rank,
    division: r.division,
    status: r.status,
    totalSubjects: r.totalSubjects,
    passedSubjects: r.passedSubjects,
    failedSubjects: r.failedSubjects,
  }));
  await prisma.$transaction([
    prisma.resultSummary.deleteMany({ where: { examId, tenantId } }),
    ...(resultRows.length ? [prisma.resultSummary.createMany({ data: resultRows })] : []),
    prisma.exam.update({ where: { id: examId }, data: { isPublished: true } }),
  ]);

  return {
    message: "Results generated successfully",
    totalStudents: results.length,
    passed: results.filter((r) => r.status === "PASS").length,
    failed: results.filter((r) => r.status === "FAIL").length,
  };
};

// ─────────────────────────────────────────────────────
// 11. GET RESULTS (Published)
// ─────────────────────────────────────────────────────
export const getResultsService = async (
  examId: string,
  tenantId: string
) => {
  const results = await prisma.resultSummary.findMany({
    where: { examId, tenantId, isDeleted: false },
    orderBy: { rank: "asc" },
  });

  const studentIds = results.map((r) => r.studentId);
  const students = await prisma.student.findMany({
    where: { tenantId, id: { in: studentIds } },
  });

  // Section of each student (from their enrollment for this exam's academic year)
  const exam = await prisma.exam.findFirst({ where: { id: examId, tenantId }, select: { academicYearId: true, classId: true } });
  // IMPORTANT: filter by classId too, not just academicYearId. Without it, a
  // student who has more than one Enrollment row in the same academic year
  // (e.g. a stale/duplicate row from another class, or a mid-year section
  // change) gets whichever row the DB happens to return last — which can
  // make every student resolve to the SAME section regardless of their real
  // one, hiding the other section(s) from the filter dropdown entirely.
  const enrolls = exam
    ? await prisma.enrollment.findMany({
        where: { studentId: { in: studentIds }, classId: exam.classId, academicYearId: exam.academicYearId, tenantId, isDeleted: false },
        select: { studentId: true, sectionId: true },
      })
    : [];
  const sectionIds = [...new Set<any>(enrolls.map((e) => e.sectionId).filter(Boolean))];
  const sections = sectionIds.length
    ? await prisma.section.findMany({ where: { tenantId, academicYearId: exam.academicYearId, id: { in: sectionIds } }, select: { id: true, name: true } })
    : [];
  const sectionNameById = new Map(sections.map((s) => [s.id, s.name]));
  const sectionByStudent = new Map(enrolls.map((e) => [e.studentId, e.sectionId]));

  return results.map((r) => {
    const student = findBy(students, "id", r.studentId);
    const sid = sectionByStudent.get(r.studentId) || null;
    return {
      ...r,
      studentName: student
        ? formatStudentName(student.firstName, student.lastName)
        : "Unknown",
      admissionNo: student?.admissionNo || "",
      sectionId: sid,
      sectionName: sid ? sectionNameById.get(sid) || "" : "",
    };
  });
};

// ─────────────────────────────────────────────────────
// 12. GET REPORT CARD (Single student — single exam)
//     ✅ FIXED: Added motherName, dob, rollNo, section,
//              photoUrl, academicYear
// ─────────────────────────────────────────────────────
// Results page section filter — same list Marks Entry shows (all active
// sections of the exam's class) + enrolled count per section, so the Results
// page no longer loads the whole marks register just for this dropdown.
export const getResultSectionsService = async (examId: string, tenantId: string) => {
  const exam = await prisma.exam.findFirst({ where: { id: examId, tenantId, isDeleted: false }, select: { classId: true, academicYearId: true, sectionId: true } });
  if (!exam) return { sections: [], enrolledCountBySection: {} };
  const [sections, enrollments] = await Promise.all([
    prisma.section.findMany({ where: { classId: exam.classId, academicYearId: exam.academicYearId, tenantId, isActive: true, isDeleted: false }, select: { id: true, name: true } }),
    prisma.enrollment.findMany({
      where: { classId: exam.classId, academicYearId: exam.academicYearId, tenantId, status: "active", isDeleted: false, ...(exam.sectionId ? { sectionId: exam.sectionId } : {}) },
      select: { sectionId: true },
    }),
  ]);
  const enrolledCountBySection: Record<string, number> = {};
  enrollments.forEach((e: any) => { if (e.sectionId) enrolledCountBySection[e.sectionId] = (enrolledCountBySection[e.sectionId] || 0) + 1; });
  return { sections: sections.sort((x: any, y: any) => x.name.localeCompare(y.name)), enrolledCountBySection };
};

export const getReportCardService = async (
  examId: string,
  studentId: string,
  tenantId: string
) => {
  // ONE implementation: the single report card is exactly the bulk report
  // card for one student (same subjects, marks, grades, AB/L/ML, summary,
  // rank, resultsOutdated). Before, ~200 lines were copied in both places.
  const exam = await prisma.exam.findFirst({ where: { id: examId, tenantId, isDeleted: false }, select: { id: true } });
  if (!exam) throw new Error("Exam not found");
  const [report] = await getBulkReportCardsService(examId, [studentId], tenantId);
  if (!report) throw new Error("Student not found");
  return report;
};

// ─────────────────────────────────────────────────────
// 13. CONSOLIDATED REPORT CARD (All terms combined)
//     ✅ FIXED: Added motherName, dob, rollNo, section, photoUrl
// ─────────────────────────────────────────────────────
// ── House resolution (House Master → Assigned Classes / Assigned Sections) ──
// A section listed on a house wins. A class listed on a house applies to the
// whole class only when that house has not picked specific sections of it.
const loadHouseContext = async (tenantId: string, classId: string) => {
  const [houses, classSections] = await Promise.all([
    prisma.house.findMany({
      where: { tenantId, isActive: true },
      select: { name: true, classes: true, sections: true },
    }),
    prisma.section.findMany({ where: { tenantId, classId, isDeleted: false }, select: { id: true } }),
  ]);
  return { houses, classSectionIds: new Set<any>(classSections.map((s: any) => String(s.id))) };
};

const pickHouseName = (
  ctx: { houses: { name: string; classes: string[]; sections: string[] }[]; classSectionIds: Set<string> },
  classId: string,
  sectionId?: string | null
): string => {
  if (sectionId) {
    const bySection = ctx.houses.find((h) => (h.sections || []).map(String).includes(String(sectionId)));
    if (bySection) return bySection.name;
  }
  const byClass = ctx.houses.find(
    (h) =>
      (h.classes || []).map(String).includes(String(classId)) &&
      !(h.sections || []).some((s) => ctx.classSectionIds.has(String(s)))
  );
  return byClass?.name || "";
};

export const getConsolidatedReportService = async (
  studentId: string,
  academicYearId: string,
  classId: string,
  tenantId: string,
  scope: "half-yearly" | "full" = "full"
) => {
  // ONE implementation: the single consolidated card is exactly the bulk
  // consolidated card for one student (same exams, subjects, grades, totals,
  // section-wise rank, house, Life Skills, health). Before, ~400 lines were
  // copied in both places and kept drifting apart.
  const student = await prisma.student.findFirst({
    where: { tenantId, id: studentId, isDeleted: false },
    select: { id: true },
  });
  if (!student) throw new Error("Student not found");
  const [report] = await getBulkConsolidatedReportsService([studentId], academicYearId, classId, tenantId, scope);
  if (!report) throw new Error("Student not found");
  return report;
};



// ─────────────────────────────────────────────────────
// House name per student for report cards. Reads the raw student documents
// so it works for every way a house may have been stored:
//   1. houseId  → House Master name   (Masters > House Master > Assign House)
//   2. older data: "houseName" / "house" text field, or customFields.house
// The House Master name wins; a houseId pointing to a deleted/other-school
// house is ignored. Returns Map<studentId, houseName>.
// ─────────────────────────────────────────────────────
async function resolveHouseNames(tenantId: string, studentIds: string[]): Promise<Map<string, string>> {
  const out = new Map<string, string>();
  if (!studentIds.length) return out;
  const oid = (v: any): string => (v && typeof v === "object" && v.$oid ? v.$oid : v ? String(v) : "");
  let docs: any[] = [];
  try {
    docs = (await (prisma.student as any).findRaw({
      filter: { _id: { $in: studentIds.map((id) => ({ $oid: id })) } },
      options: { projection: { houseId: 1, house: 1, houseName: 1, customFields: 1 } },
    })) as any[];
  } catch (e: any) {
    console.warn("[HOUSE] raw lookup failed:", e?.message);
    return out;
  }
  const houseIds = [...new Set<any>(docs.map((d) => oid(d.houseId)).filter((x) => /^[a-f0-9]{24}$/i.test(x)))];
  const houses = houseIds.length
    ? await prisma.house.findMany({ where: { tenantId, id: { in: houseIds } }, select: { id: true, name: true } })
    : [];
  const nameById = new Map<any, any>(houses.map((h: any) => [h.id, h.name]));
  for (const d of docs) {
    const sid = oid(d._id);
    const cf = d.customFields && typeof d.customFields === "object" ? d.customFields : {};
    const legacy = [d.houseName, typeof d.house === "string" ? d.house : "", cf.house, cf.House, cf.houseName]
      .find((v) => typeof v === "string" && v.trim());
    const name = nameById.get(oid(d.houseId)) || (legacy ? String(legacy).trim() : "");
    if (name) out.set(sid, name);
  }
  return out;
}

// ─────────────────────────────────────────────────────
// 13.5. BULK CONSOLIDATED REPORT CARDS (same exact output shape as
//        getConsolidatedReportService, for MANY students at once) — used
//        by the "Bulk Print" screen so it shows the SAME
//        Half-Yearly/Full-Year, With/Without-Grade report that the single
//        student "Annual/Half Yearly Report Card" button opens, instead of
//        the old one-exam-only flat template.
//
//        This reuses getConsolidatedReportService AS-IS for each student
//        (same scope filtering, grade-scale resolution, rank calculation,
//        subject ordering — all already correct and tested there), just
//        wrapped so the frontend makes ONE request instead of N. A student
//        whose report fails to build (e.g. no enrollment) is skipped rather
//        than failing the whole batch.
// ─────────────────────────────────────────────────────
export const getBulkConsolidatedReportsService = async (
  studentIds: string[],
  academicYearId: string,
  classId: string,
  tenantId: string,
  scope: "half-yearly" | "full" = "full"
) => {
  // Performance (real fix, not just concurrency): getConsolidatedReportService
  // re-fetches a long list of CLASS-LEVEL data (tenant, academic year, class,
  // exams, marking schemes, grade scales, exam subjects, subject ordering) and
  // a CLASS-WIDE rank calculation (every enrolled student's marks) FRESH on
  // every single call — identical results every time for every student in
  // the same class+exam. Calling it once per student (even in parallel
  // batches) still repeats all of that class-wide work N times. Here, every
  // one of those class-level queries runs exactly ONCE no matter how many
  // students are requested, and all per-student data (students, sections,
  // marks, life skills, health) is fetched in ONE batched query each
  // (`in: [...]`) instead of one query per student. Every student's report
  // is then built in memory from that shared data — same algorithm, same
  // output shape, as getConsolidatedReportService — just without repeating
  // the same ~15 queries 81 times.

  // ── 1. Class/exam-level data — fetched ONCE ──────────────────────────
  // Speed: these 4 lookups don't depend on each other → run in parallel.
  let [tenant, academicYear, classInfo, exams, houseCtx] = await Promise.all([
    prisma.tenant.findUnique({
      where: { id: tenantId },
      select: { name: true, address: true, logoUrl: true, phone: true, affiliationNo: true },
    }),
    prisma.academicYear.findFirst({ where: { id: academicYearId, tenantId, isDeleted: false } }),
    prisma.class.findFirst({ where: { tenantId, id: classId } }),
    prisma.exam.findMany({
      where: { classId, academicYearId, tenantId, isDeleted: false },
      orderBy: { createdAt: "asc" },
    }),
    loadHouseContext(tenantId, classId), // House Master class/section fallback
  ]);
  if (!tenant) throw new Error("Tenant not found");
  if (!academicYear) throw new Error("Academic year not found");

  // ── Speed: queries that do NOT depend on the exam list start right now and
  // run IN PARALLEL (before, each one waited for the previous one — ~15 DB
  // round trips back to back). Same queries, same results; only the waiting
  // is removed. bg() keeps an early throw above from leaving an unhandled rejection.
  const t0 = Date.now();
  const bg = function <T>(p: Promise<T>): Promise<T> { p.catch(() => {}); return p; };
  const pMarkingSchemes = bg<any[]>(prisma.markingScheme.findMany({ where: { tenantId, isActive: true } }));
  const pScaleRows = bg<any[]>(prisma.gradeSetting.findMany({
    where: { tenantId, isDeleted: false },
    orderBy: { minPercent: "desc" },
  }));
  const pEnrollments = bg<any[]>(prisma.enrollment.findMany({
    where: { classId, academicYearId, tenantId, status: "active", isDeleted: false },
    select: { studentId: true, sectionId: true },
  }));
  const pStudents = bg<any[]>(prisma.student.findMany({
    where: { tenantId, id: { in: studentIds }, isDeleted: false },
    select: {
      id: true, firstName: true, lastName: true, admissionNo: true,
      fatherName: true, motherName: true, dob: true, rollNumber: true, photoUrl: true, houseId: true,
    },
  }));
  const pHouseNames = bg<any>(resolveHouseNames(tenantId, studentIds));
  const pTermNames = bg<any>(resolveReportCardTermNames(tenantId, academicYearId));
  const pLifeSkills = bg<any[]>(prisma.reportCardLifeSkill.findMany({
    where: { tenantId, studentId: { in: studentIds }, academicYearId },
  }));
  const pHealth = bg<any[]>(prisma.reportCardHealth.findMany({
    where: { tenantId, studentId: { in: studentIds }, academicYearId },
  }));

  if (scope === "half-yearly") {
    // Shared rule — see selectHalfYearlyExams (FA exams before SA1 + SA1).
    exams = selectHalfYearlyExams(exams);
  }

  if (!exams || exams.length === 0) {
    throw new Error("No exams found for this class and academic year");
  }

  const templateRows = await prisma.reportCardTemplate.findMany({
    where: { tenantId, examId: { in: exams.map((e: any) => e.id) } },
    select: { examId: true },
  });
  const printExamId: string = pickPrintTemplateExamId(exams, templateRows.map((r: any) => r.examId));
  // Print-extras lookups depend only on printExamId — start them now, in parallel.
  const pExamForExtras = bg<any>(prisma.exam.findFirst({ where: { id: printExamId, tenantId, isDeleted: false } }));
  const pExtrasTemplate = bg<any>(prisma.reportCardTemplate.findFirst({
    where: { tenantId, examId: printExamId },
    include: { skills: { orderBy: { sortOrder: "asc" } } },
  }));
  const pSchoolReopen = bg<any>(pExamForExtras.then((ex: any) =>
    ex
      ? prisma.schoolReopenMaster.findFirst({
          where: { tenantId, academicYearId: ex.academicYearId, classId: ex.classId, isActive: true },
        })
      : null
  ));

  const examOrderKey = (name?: string | null): number => {
    const n = (name || "").toUpperCase().replace(/[^A-Z0-9]/g, "");
    const m = n.match(/^(FA|SA)(\d+)/);
    if (m) return (m[1] === "FA" ? 0 : 100) + Number(m[2] || 0);
    return 1000;
  };
  exams.sort((a: any, b: any) => {
    if ((a.sortOrder || 0) !== (b.sortOrder || 0)) return (a.sortOrder || 0) - (b.sortOrder || 0);
    return examOrderKey(a.name) - examOrderKey(b.name);
  });

  const markingSchemes = await pMarkingSchemes;
  const normalizeName = (v?: string | null) => (v || "").toLowerCase().replace(/[^a-z0-9]/g, "");
  const schemeMaxForExam = (examName?: string | null): number => {
    const key = normalizeName(examName);
    const ms =
      markingSchemes.find((s: any) => normalizeName(s.name) === key) ||
      markingSchemes.find((s: any) => key && normalizeName(s.name).includes(key));
    return ms ? Number(ms.maxMarks) : 0;
  };

  // Same scale resolution as Marks Entry / single report card.
  const allScaleRows = await pScaleRows;
  const anyConfiguredScale = pickEffectiveScale(allScaleRows as any[], null);
  const scaleCache = new Map<string, typeof anyConfiguredScale>();
  const scaleForExam = (eId: string) => {
    if (!scaleCache.has(eId)) scaleCache.set(eId, pickEffectiveScale(allScaleRows as any[], eId));
    return scaleCache.get(eId)!;
  };

  const examIds = exams.map((e: any) => e.id);

  // A5: subjects + max/passing marks per exam from the ONE shared resolver
  // (same as single report card / Results / Marks Entry): id→name mapping
  // for old-year subject ids, deleted subjects removed, inactive ignored in
  // fallback, and subjects with marks but not in "Add Subjects" included.
  let allExamSubjects: any[] = (
    await Promise.all(exams.map((e: any) => resolveExamSubjectRows(e, tenantId)))
  ).flat();

  const allSubjectIds = [...new Set<any>(allExamSubjects.map((es: any) => es.subjectId))];
  let allSubjects = await prisma.subject.findMany({
    where: { id: { in: allSubjectIds }, isDeleted: false },
    select: { id: true, name: true, sortOrder: true, createdAt: true },
  });
  allSubjects = [...allSubjects].sort((a: any, b: any) => {
    if ((a.sortOrder || 0) !== (b.sortOrder || 0)) return (a.sortOrder || 0) - (b.sortOrder || 0);
    return new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime() /* older first */;
  });
  const orderedSubjectIds = allSubjects.map((s: any) => s.id);

  // Speed: Map lookups instead of .find()/.filter() inside the per-student,
  // per-exam, per-subject loops (was O(students × exams × subjects × rows)).
  const esKey = (examId: string, subjectId: string) => `${examId}|${subjectId}`;
  const esByKey = new Map<any, any>(allExamSubjects.map((es: any) => [esKey(es.examId, es.subjectId), es]));
  const esByExam = new Map<string, any[]>();
  const esBySubject = new Map<string, any[]>();
  allExamSubjects.forEach((es: any) => {
    if (!esByExam.has(es.examId)) esByExam.set(es.examId, []);
    esByExam.get(es.examId)!.push(es);
    if (!esBySubject.has(es.subjectId)) esBySubject.set(es.subjectId, []);
    esBySubject.get(es.subjectId)!.push(es);
  });
  const subjectById = new Map<any, any>(allSubjects.map((x: any) => [x.id, x]));
  const schemeMaxByExam = new Map<any, any>(exams.map((x: any) => [x.id, schemeMaxForExam(x.name)]));

  // Rank's class-wide max (identical for every student within this exam
  // set) — computed once instead of inside a per-student loop.
  let classTotalMaxForRank = 0;
  for (const exam of exams) {
    const examSubs = esByExam.get(exam.id) || [];
    classTotalMaxForRank += examSubs.reduce((sum: number, es: any) => sum + es.maxMarks, 0);
  }

  // ── 2. Rank-related, class-wide data — fetched ONCE ──────────────────
  const enrollments = await pEnrollments;
  // Sections depend only on enrollments — fetch in parallel with the marks query below.
  const enrollSectionIds = [...new Set<any>(enrollments.map((e: any) => e.sectionId).filter(Boolean))];
  const pSections = bg<any[]>(
    (enrollSectionIds.length
      ? prisma.section.findMany({ where: { tenantId, id: { in: enrollSectionIds } } })
      : Promise.resolve([])) as Promise<any[]>
  );
  const classStudentIds = enrollments.map((e: any) => e.studentId);
  const enrollmentByStudent = new Map<any, any>(enrollments.map((e: any) => [e.studentId, e]));
  // A requested student whose enrollment is not "active" (e.g. left/TC) —
  // still pick up their section for this class+year, as the single card did.
  const missingEnroll = studentIds.filter((id) => !enrollmentByStudent.has(id));
  if (missingEnroll.length) {
    const extra = await prisma.enrollment.findMany({
      where: { studentId: { in: missingEnroll }, classId, academicYearId, tenantId, isDeleted: false },
      select: { studentId: true, sectionId: true },
    });
    extra.forEach((e: any) => { if (!enrollmentByStudent.has(e.studentId)) enrollmentByStudent.set(e.studentId, e); });
  }

  // Union with the requested students (covers a requested student who may
  // not be an "active" enrollment, same safety net the single-student
  // version effectively gets by querying marks for that exact studentId).
  const allRelevantStudentIds = [...new Set([...classStudentIds, ...studentIds])];

  const allStudentMarks = await prisma.marksEntry.findMany({
    where: { studentId: { in: allRelevantStudentIds }, examId: { in: examIds }, tenantId, isDeleted: false },
    // This is the single heaviest query in bulk mode (class-wide marks
    // across every exam in scope). Projecting only the fields actually
    // used below cuts the amount of data MongoDB has to serialize and
    // send back, instead of every scalar field on the document.
    select: { studentId: true, examId: true, subjectId: true, marksObtained: true, isAbsent: true, status: true },
  });
  const marksByStudent = new Map<string, typeof allStudentMarks>();
  allStudentMarks.forEach((m: any) => {
    if (!marksByStudent.has(m.studentId)) marksByStudent.set(m.studentId, []);
    marksByStudent.get(m.studentId)!.push(m);
  });

  const studentPercentages = allRelevantStudentIds.map((sId: string) => ({
    studentId: sId,
    percentage: rankPercentForStudent(marksByStudent.get(sId) || [], allExamSubjects, classTotalMaxForRank),
  }));
  // Rank is SECTION-WISE (each section ranked separately).
  const rankByStudent = sectionCompetitionRanks(
    studentPercentages,
    new Map([...enrollmentByStudent.entries()].map(([sid, e]: any) => [sid, e.sectionId]))
  );

  // ── 3. Per-target-student data — each batched into ONE query ─────────
  const students = await pStudents;
  // House names, fetched once for the whole batch (see resolveHouseNames).
  const houseNameByStudent = await pHouseNames;
  const studentById = new Map<any, any>(students.map((s: any) => [s.id, s]));

  const sectionIds = [...new Set<any>(enrollments.map((e: any) => e.sectionId).filter(Boolean))];
  const sections: any[] = await pSections;
  const sectionById = new Map<any, any>(sections.map((s: any) => [s.id, s]));

  // Life Skills + Health print extras — same resolution as
  // getReportCardPrintExtrasService, but the exam/template/skill-master/
  // school-reopen lookups (identical for every student) run ONCE, and the
  // per-student rows (life skills, health) are fetched in one batched query.
  const examForExtras = await pExamForExtras;

  // Class Teacher Evaluation's two term columns use the SAME shared
  // resolution as the single-student page and the printed report card —
  // fetched ONCE here and reused for every student in the batch.
  const bulkTermNames = await pTermNames;
  const extrasTemplate = await pExtrasTemplate;
  let skillNames: string[] = [];
  if (extrasTemplate?.skills?.length) {
    const masters = await prisma.reportCardSkillMaster.findMany({
      where: { tenantId, id: { in: extrasTemplate.skills.map((s: any) => s.skillId) } },
    });
    const byId = new Map<any, any>(masters.map((m: any) => [m.id, m.name]));
    skillNames = extrasTemplate.skills.map((s: any) => byId.get(s.skillId)).filter(Boolean) as string[];
  } else if (examForExtras) {
    const masters = await prisma.reportCardSkillMaster.findMany({
      where: { tenantId, academicYearId: examForExtras.academicYearId, classId: examForExtras.classId, isActive: true },
      orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }],
    });
    skillNames = masters.map((m: any) => m.name);
  }

  const savedLifeSkills = await pLifeSkills;
  const lifeSkillsByStudent = new Map<string, typeof savedLifeSkills>();
  savedLifeSkills.forEach((v: any) => {
    if (!lifeSkillsByStudent.has(v.studentId)) lifeSkillsByStudent.set(v.studentId, []);
    lifeSkillsByStudent.get(v.studentId)!.push(v);
  });

  const healthRowsAll = await pHealth;
  const healthByStudent = new Map<any, any>(healthRowsAll.map((h: any) => [h.studentId, h]));

  const schoolReopenMaster = await pSchoolReopen;
  console.log(`[REPORT-CARD] data for ${studentIds.length} student(s) loaded in ${Date.now() - t0} ms`);

  // ── 4. Build each student's report in memory — zero DB calls here ────
  const results: any[] = [];
  for (const studentId of studentIds) {
    try {
      const student = studentById.get(studentId);
      if (!student) continue;

      const enrollment = enrollmentByStudent.get(studentId);
      const sectionName = enrollment?.sectionId ? (sectionById.get(enrollment.sectionId)?.name || "") : "";
      const allMarks = marksByStudent.get(studentId) || [];
      const markByKey = new Map<any, any>(allMarks.map((m: any) => [esKey(m.examId, m.subjectId), m]));

      const examInfo = exams.map((exam: any) => {
        const subjectsForExam = esByExam.get(exam.id) || [];
        const schemeMax = schemeMaxByExam.get(exam.id) || 0;
        const totalMax = subjectsForExam.length
          ? subjectsForExam.reduce((sum: number, s: any) => sum + (s.maxMarks || schemeMax), 0)
          : 0;
        let examObtained = 0;
        let examMaxForStudent = 0;
        allSubjectIds.forEach((subjectId: any) => {
          const es = esByKey.get(esKey(exam.id, subjectId));
          const mk = markByKey.get(esKey(exam.id, subjectId));
          const mx = es?.maxMarks || schemeMax || 0;
          examMaxForStudent += mx;
          if (mk && !mk.isAbsent && mk.marksObtained !== null) examObtained += mk.marksObtained;
        });
        const examPct = examMaxForStudent > 0 ? (examObtained / examMaxForStudent) * 100 : 0;
        const examGrade = calculateGrade(examPct, scaleForExam(exam.id));
        // Same subject rule as Results (Fix 7): ABSENT = fail, LEAVE/MEDICAL
        // not counted, PRESENT passes at >= passing marks. Exam passes only if
        // no subject failed. Nothing entered for this exam → no result yet.
        let examFailed = 0;
        let examCounted = 0;
        subjectsForExam.forEach((es: any) => {
          const mk = markByKey.get(esKey(exam.id, es.subjectId));
          if (!mk) return;
          const st = subjectResultStatus(mk, es.passingMarks);
          if (st === "PASS" || st === "FAIL") examCounted++;
          if (st === "FAIL") examFailed++;
        });
        const examStatus = examCounted === 0 ? "" : examFailed === 0 ? "PASS" : "FAIL";
        return {
          id: exam.id,
          name: exam.name,
          type: exam.type,
          totalMaxMarks: totalMax,
          obtainedMarks: examObtained,
          percentage: Math.round(examPct * 100) / 100,
          grade: examGrade,
          status: examStatus,
          division: examStatus === "PASS" ? divisionFor(examPct) : null,
        };
      });

      const subjectsReport = orderedSubjectIds.map((subjectId: any) => {
        const subjectInfo: any = subjectById.get(subjectId);
        const subjectName = subjectInfo?.name || "Unknown";
        const examMarks = exams.map((exam: any) => {
          const examSubject = esByKey.get(esKey(exam.id, subjectId));
          const markEntry = markByKey.get(esKey(exam.id, subjectId));
          const maxMarks = examSubject?.maxMarks || schemeMaxByExam.get(exam.id) || 0;
          const marksObtained = markEntry?.marksObtained ?? null;
          // A6: ABSENT / LEAVE / MEDICAL kept apart (was isAbsent only → all "AB").
          const attendanceStatus = markEntry ? markAttendanceStatus(markEntry) : "PRESENT";
          const isAbsent = attendanceStatus !== "PRESENT";
          let grade: string | null = null;
          if (marksObtained !== null && maxMarks > 0 && !isAbsent) {
            const percent = (marksObtained / maxMarks) * 100;
            grade = calculateGrade(percent, scaleForExam(exam.id));
          }
          return { examId: exam.id, marks: marksObtained, maxMarks, grade, isAbsent, attendanceStatus };
        });
        let totalMarks = 0;
        let totalMaxMarks = 0;
        examMarks.forEach((em: any) => {
          if (em.marks !== null && !em.isAbsent) totalMarks += em.marks;
          totalMaxMarks += em.maxMarks;
        });
        const percentage = totalMaxMarks > 0 ? (totalMarks / totalMaxMarks) * 100 : 0;
        const finalGrade = calculateGrade(percentage, anyConfiguredScale);
        // Subject pass/fail over the year: summed marks vs summed passing marks
        // of the exams shown (same as the aggregated card). Subject where the
        // student was on LEAVE/MEDICAL in every exam is not counted.
        const rowsForSubject = esBySubject.get(subjectId) || [];
        const passingTotal = rowsForSubject.reduce((s: number, es: any) => s + (es.passingMarks || 0), 0);
        const atts = rowsForSubject.map((es: any) => {
          const mk = markByKey.get(esKey(es.examId, subjectId));
          return mk ? markAttendanceStatus(mk) : "NONE";
        });
        const anyEntered = atts.some((a) => a !== "NONE");
        const allLeave = anyEntered && atts.every((a) => a === "LEAVE" || a === "MEDICAL" || a === "NONE");
        const subjectStatus = !anyEntered ? "" : allLeave ? "LEAVE" : totalMarks >= passingTotal ? "PASS" : "FAIL";
        return { subjectName, examMarks, totalMarks, totalMaxMarks, passingMarks: passingTotal, percentage: Math.round(percentage * 100) / 100, finalGrade, status: subjectStatus };
      });

      const grandTotalMarks = subjectsReport.reduce((sum, s) => sum + s.totalMarks, 0);
      const grandTotalMaxMarks = subjectsReport.reduce((sum, s) => sum + s.totalMaxMarks, 0);
      const overallPercentage = grandTotalMaxMarks > 0 ? Math.round((grandTotalMarks / grandTotalMaxMarks) * 100 * 100) / 100 : 0;
      const overallGrade = calculateGrade(overallPercentage, anyConfiguredScale);
      const rank = rankByStudent.get(studentId) || 0;
      // Overall result: FAIL if any subject failed (not "% >= 33" as the
      // card showed before). Division only for PASS, from divisionFor().
      const counted = subjectsReport.filter((s: any) => s.status === "PASS" || s.status === "FAIL");
      const overallStatus = counted.length === 0 ? "" : counted.some((s: any) => s.status === "FAIL") ? "FAIL" : "PASS";
      const overallDivision = overallStatus === "PASS" ? divisionFor(overallPercentage) : null;

      const skillValueBySkill = new Map((lifeSkillsByStudent.get(studentId) || []).map((v: any) => [v.skillName, v]));
      const lifeSkills = skillNames.map((name) => ({
        skillName: name,
        term1Value: (skillValueBySkill.get(name) as any)?.term1Value || "",
        term2Value: (skillValueBySkill.get(name) as any)?.term2Value || "",
      }));
      const healthRow: any = healthByStudent.get(studentId);

      results.push({
        tenant: { name: tenant.name, address: tenant.address, logoUrl: tenant.logoUrl, phone: tenant.phone, affiliationNo: tenant.affiliationNo || "" },
        student: {
          id: student.id,
          name: formatStudentName(student.firstName, student.lastName),
          admissionNo: student.admissionNo,
          className: classInfo?.name || "",
          fatherName: student.fatherName,
          motherName: student.motherName || "",
          dob: student.dob ? new Date(student.dob).toLocaleDateString("en-IN") : "",
          rollNo: student.rollNumber || "",
          section: sectionName,
          photoUrl: student.photoUrl || "",
          house: houseNameByStudent.get(studentId) || pickHouseName(houseCtx, classId, enrollment?.sectionId),
        },
        academicYear: academicYear.name,
        reportScope: scope,
        reportTitle: scope === "half-yearly" ? "Progress Report (Half Yearly)" : "Progress Report (Annual)",
        exams: examInfo,
        subjects: subjectsReport,
        grandTotal: { totalMarks: grandTotalMarks, totalMaxMarks: grandTotalMaxMarks, percentage: overallPercentage, grade: overallGrade, rank, status: overallStatus, division: overallDivision },
        lifeSkills,
        termNames: bulkTermNames,
        health: {
          height: healthRow?.height || "",
          weight: healthRow?.weight || "",
          bloodGroup: healthRow?.bloodGroup || "",
          dentalHygiene: healthRow?.dentalHygiene || "",
          passedPromotedToClass: healthRow?.passedPromotedToClass || "",
          schoolReopen: schoolReopenMaster?.name || healthRow?.schoolReopen || "",
          totalWorkingDays: healthRow?.totalWorkingDays || "",
          totalPresents: healthRow?.totalPresents || "",
          classTeacherRemark: healthRow?.classTeacherRemark || "",
        },
      });
    } catch (err: any) {
      // A10: single-student call (consolidated page) shows the REAL error;
      // bulk print skips the student so one bad record can't stop the batch.
      if (studentIds.length === 1) throw err;
      console.error(`Bulk consolidated report skipped for student ${studentId}:`, err?.message || err);
    }
  }
  return results;
};

// ═══════════════════════════════════════════════════════════════
// ========= NEW FEATURES (ADDED — original code above) =========
// ═══════════════════════════════════════════════════════════════

import {
  ExamScheduleInput,
  UpdateExamScheduleInput,
  SeatingInput,
  AdmitCardInput,
  QuestionPaperInput,
  InvigilatorInput,
} from "./exam.types";

// ─────────────────────────────────────────────────────
// 14. CREATE EXAM SCHEDULE
// ─────────────────────────────────────────────────────
export const createExamScheduleService = async (
  data: ExamScheduleInput,
  tenantId: string
) => {
  const exam = await prisma.exam.findFirst({
    where: { id: data.examId, tenantId, isDeleted: false },
  });
  if (!exam) throw new Error("Exam not found");

  // A schedule may only reference a subject from the same tenant, class
  // and academic year as its exam.
  let subjectId = data.subjectId;
  if (!subjectId && (data as any).subjectName) {
    let subject = await prisma.subject.findFirst({
      where: {
        name: (data as any).subjectName,
        classId: exam.classId,
        academicYearId: exam.academicYearId,
        tenantId,
        isDeleted: false,
      },
    });
    if (!subject) {
      subject = await prisma.subject.create({
        data: {
          name: (data as any).subjectName,
          classId: exam.classId,
          academicYearId: exam.academicYearId,
          tenantId,
        },
      });
    }
    subjectId = subject.id;
  }
  if (!subjectId) throw new Error("A valid subject is required");
  const subject = await prisma.subject.findFirst({
    where: {
      id: subjectId,
      classId: exam.classId,
      academicYearId: exam.academicYearId,
      tenantId,
      isDeleted: false,
    },
    select: { id: true },
  });
  if (!subject) throw new Error("Subject does not belong to this exam's class and academic year");

  let roomId = data.roomId;
  if (roomId) {
    const room = await prisma.examRoom.findFirst({
      where: { id: roomId, tenantId, isDeleted: false },
      select: { id: true },
    });
    if (!room) throw new Error("Room not found for this tenant");
  } else {
    let defaultRoom = await prisma.examRoom.findFirst({
      where: { tenantId, name: "Default", isDeleted: false },
    });
    if (!defaultRoom) {
      defaultRoom = await prisma.examRoom.create({
        data: { name: "Default", capacity: 100, tenantId },
      });
    }
    roomId = defaultRoom.id;
  }

  return prisma.examSchedule.create({
    data: {
      examId: exam.id,
      subjectId,
      tenantId,
      examDate: new Date(data.examDate),
      startTime: data.startTime || "",
      endTime: data.endTime || "",
      roomId,
      isDeleted: false,
    },
  });
};

// ─────────────────────────────────────────────────────
// 15. GET EXAM SCHEDULE
// ─────────────────────────────────────────────────────
export const getExamScheduleService = async (
  examId: string,
  tenantId: string
) => {
  const exam = await prisma.exam.findFirst({
    where: { id: examId, tenantId, isDeleted: false },
    select: { academicYearId: true, classId: true },
  });
  if (!exam) throw new Error("Exam not found");
  const schedules = await prisma.examSchedule.findMany({
    where: { examId, tenantId, isDeleted: false },
    orderBy: { examDate: "asc" },
  });

  const subjectIds = [...new Set<any>(schedules.map((s) => s.subjectId))];
  const roomIds = [...new Set<any>(schedules.map((s) => s.roomId).filter(Boolean))];

  const [subjects, rooms] = await Promise.all([
    subjectIds.length > 0 ? prisma.subject.findMany({ where: { id: { in: subjectIds }, tenantId, academicYearId: exam.academicYearId, classId: exam.classId } }) : [],
    roomIds.length > 0 ? prisma.examRoom.findMany({ where: { id: { in: roomIds }, tenantId } }) : [],
  ]);

  return schedules.map((sch) => {
    const sub = findBy(subjects, "id", sch.subjectId);
    const room = findBy(rooms, "id", sch.roomId);
    return {
      ...sch,
      subjectName: (sub as any)?.name || "Unknown",
      roomName: (room as any)?.name || "Unknown",
      roomCapacity: (room as any)?.capacity || 0,
    };
  });
};

// ─────────────────────────────────────────────────────
// 16. UPDATE EXAM SCHEDULE
// ─────────────────────────────────────────────────────
export const updateExamScheduleService = async (
  scheduleId: string,
  data: UpdateExamScheduleInput,
  tenantId: string
) => {
  await assertOwned("examSchedule", scheduleId, tenantId, "Schedule");
  if (data.roomId) {
    const room = await prisma.examRoom.findFirst({
      where: { id: data.roomId, tenantId, isDeleted: false },
      select: { id: true },
    });
    if (!room) throw new Error("Room not found for this tenant");
  }
  return prisma.examSchedule.update({
    where: { id: scheduleId },
    data: {
      ...(data.examDate && { examDate: new Date(data.examDate) }),
      ...(data.startTime && { startTime: data.startTime }),
      ...(data.endTime && { endTime: data.endTime }),
      ...(data.roomId && { roomId: data.roomId }),
    },
  });
};

// ─────────────────────────────────────────────────────
// 17. DELETE EXAM SCHEDULE (soft)
// ─────────────────────────────────────────────────────
export const deleteExamScheduleService = async (
  scheduleId: string,
  tenantId: string
) => {
  await assertOwned("examSchedule", scheduleId, tenantId, "Schedule");
  await prisma.examSchedule.update({
    where: { id: scheduleId },
    data: { isDeleted: true, deletedAt: new Date() },
  });
  return { message: "Schedule deleted successfully" };
};

// ─────────────────────────────────────────────────────
// 18. GENERATE SEATING ARRANGEMENT (Auto by room capacity)
// ─────────────────────────────────────────────────────
export const generateSeatingService = async (
  data: SeatingInput,
  tenantId: string
) => {
  const { examScheduleId, roomId } = data;

  const schedule = await prisma.examSchedule.findFirst({
    where: { id: examScheduleId, tenantId, isDeleted: false },
  });
  if (!schedule) throw new Error("Schedule not found");

  const room = await prisma.examRoom.findFirst({
    where: { id: roomId, tenantId, isDeleted: false },
  });
  if (!room) throw new Error("Room not found");

  const exam = await prisma.exam.findFirst({
    where: { id: schedule.examId, tenantId, isDeleted: false },
  });
  if (!exam) throw new Error("Exam not found");

  // Get students via enrollment
  const enrollmentWhere: any = {
    classId: exam.classId,
    academicYearId: exam.academicYearId,
    tenantId,
    status: "active",
    isDeleted: false,
  };
  if (exam.sectionId) enrollmentWhere.sectionId = exam.sectionId;

  const enrollments = await prisma.enrollment.findMany({ where: enrollmentWhere });
  const studentIds = enrollments.map((e: any) => e.studentId);

  const students = studentIds.length > 0
    ? await prisma.student.findMany({ where: { tenantId, id: { in: studentIds }, isDeleted: false }, orderBy: { firstName: "asc" } })
    : [];

  if (students.length === 0) throw new Error("No students found");
  if (students.length > (room as any).capacity) {
    throw new Error(`Room capacity (${(room as any).capacity}) is less than students (${students.length})`);
  }

  // Soft delete old seating
  await prisma.seatingArrangement.updateMany({
    where: { examScheduleId, roomId, tenantId },
    data: { isDeleted: true },
  });

  // Auto assign: A1, A2, A3... B1, B2...
  const seatingData = students.map((student: any, index: number) => {
    const benchNum = Math.floor(index / SEATS_PER_BENCH) + 1;
    const seatPositions = ["L", "M", "R"];
    const seatPos = seatPositions[index % SEATS_PER_BENCH];
    return {
      examScheduleId,
      studentId: student.id,
      tenantId,
      seatNo: `B${benchNum}-${seatPos}`,
      roomId,
      isDeleted: false,
    };
  });

  await prisma.seatingArrangement.createMany({ data: seatingData });

  return {
    message: "Seating generated successfully",
    totalSeats: (room as any).capacity,
    assignedSeats: students.length,
    availableSeats: (room as any).capacity - students.length,
  };
};

// ─────────────────────────────────────────────────────
// 19. GET SEATING BY SCHEDULE
// ─────────────────────────────────────────────────────
export const getSeatingByScheduleService = async (
  scheduleId: string,
  tenantId: string
) => {
  const schedule = await prisma.examSchedule.findFirst({
    where: { id: scheduleId, tenantId, isDeleted: false },
    select: { examId: true },
  });
  if (!schedule) throw new Error("Exam schedule not found");
  const exam = await prisma.exam.findFirst({
    where: { id: schedule.examId, tenantId, isDeleted: false },
    select: { academicYearId: true },
  });
  if (!exam) throw new Error("Exam not found");
  const seatings = await prisma.seatingArrangement.findMany({
    where: { examScheduleId: scheduleId, tenantId, isDeleted: false },
    orderBy: { seatNo: "asc" },
  });

  const studentIds = [...new Set<any>(seatings.map((s: any) => s.studentId))];
  const students = studentIds.length > 0
    ? await prisma.student.findMany({ where: { tenantId, id: { in: studentIds } } })
    : [];

  // Get enrollments (filter by academicYear to avoid duplicates from old years)
  const enrollments = studentIds.length > 0
    ? await prisma.enrollment.findMany({
        where: { studentId: { in: studentIds }, tenantId, academicYearId: exam.academicYearId, isDeleted: false, status: "active" },
      })
    : [];

  // Class names
  const classIds = [...new Set<any>(enrollments.map((e: any) => e.classId))];
  const classesData = classIds.length > 0
    ? await prisma.class.findMany({ where: { tenantId, id: { in: classIds } } })
    : [];
  const classNameMap: Record<string, string> = {};
  for (const c of classesData as any[]) {
    classNameMap[c.id] = c.name;
  }

  // Map studentId -> classId (first active enrollment wins)
  const studentClassMap: Record<string, string> = {};
  for (const e of enrollments as any[]) {
    if (!studentClassMap[e.studentId]) {
      studentClassMap[e.studentId] = e.classId;
    }
  }

  // Sections
  const sectionIds = [...new Set<any>(enrollments.map((e: any) => e.sectionId).filter(Boolean))];
  const sectionsData = sectionIds.length > 0
    ? await prisma.section.findMany({ where: { tenantId, id: { in: sectionIds } } })
    : [];
  const sectionNameMap: Record<string, string> = {};
  for (const s of sectionsData as any[]) {
    sectionNameMap[s.id] = s.name;
  }
  const studentSectionMap: Record<string, string> = {};
  for (const e of enrollments as any[]) {
    if (e.sectionId && !studentSectionMap[e.studentId]) {
      studentSectionMap[e.studentId] = e.sectionId;
    }
  }

  // Get all rooms used
  const roomIds = [...new Set<any>(seatings.map((s: any) => s.roomId))];
  const rooms = roomIds.length > 0
    ? await prisma.examRoom.findMany({ where: { id: { in: roomIds } } })
    : [];
  const roomNameMap: Record<string, string> = {};
  for (const r of rooms as any[]) {
    roomNameMap[r.id] = r.name;
  }

  // Build seats array with room info
  const seats = seatings.map((seat: any) => {
    const student = findBy(students, "id", seat.studentId);
    const classId = studentClassMap[seat.studentId] || "";
    const sectionId = studentSectionMap[seat.studentId] || "";
    return {
      seatNumber: seat.seatNo,
      studentId: seat.studentId,
      studentName: student ? formatStudentName((student as any).firstName, (student as any).lastName) : "",
      fatherName: (student as any)?.fatherName || "",
      roomId: seat.roomId,
      roomName: roomNameMap[seat.roomId] || "",
      rollNo: (student as any)?.rollNumber || (student as any)?.admissionNo || "",
      className: classNameMap[classId] || "",
      sectionName: sectionNameMap[sectionId] || "",
      assigned: true,
    };
  });

  return {
    rooms: rooms.map((r: any) => ({ id: r.id, name: r.name })),
    totalAssigned: seatings.length,
    roomCount: roomIds.length,
    seats,
  };
};

// ─────────────────────────────────────────────────────
// 20. GENERATE ADMIT CARDS (Bulk)
// ─────────────────────────────────────────────────────
export const generateAdmitCardsService = async (
  data: AdmitCardInput,
  tenantId: string
) => {
  const exam = await prisma.exam.findFirst({
    where: { id: data.examId, tenantId, isDeleted: false },
  });
  if (!exam) throw new Error("Exam not found");

  // Get students via enrollment
  const enrollmentWhere: any = {
    classId: exam.classId,
    academicYearId: exam.academicYearId,
    tenantId,
    status: "active",
    isDeleted: false,
  };
  if (exam.sectionId) enrollmentWhere.sectionId = exam.sectionId;

  const enrollments = await prisma.enrollment.findMany({ where: enrollmentWhere });
  let studentIds = enrollments.map((e: any) => e.studentId);

  if (data.studentIds && data.studentIds.length > 0) {
    studentIds = studentIds.filter((id: string) => data.studentIds!.includes(id));
  }

  const students = studentIds.length > 0
    ? await prisma.student.findMany({ where: { tenantId, id: { in: studentIds }, isDeleted: false }, orderBy: { firstName: "asc" } })
    : [];

  if (students.length === 0) throw new Error("No students found");

  // Soft delete old admit cards
  await prisma.admitCard.updateMany({
    where: { examId: data.examId, tenantId },
    data: { isDeleted: true },
  });

  // Generate new — use a single createMany instead of N individual create()
  // calls. The per-row Promise.all previously fired 100-250 separate insert
  // round-trips to MongoDB, which made this endpoint take 1-3 MINUTES. A single
  // createMany is one round-trip and completes in well under a second.
  const now = new Date();
  const createData = students.map((student: any, index: number) => ({
    examId: data.examId,
    studentId: student.id,
    tenantId,
    rollNo: student.rollNumber || `${index + 1}`,
    isGenerated: true,
    generatedAt: now,
    isDeleted: false,
  }));

  const result = await prisma.admitCard.createMany({ data: createData });

  return { message: "Admit cards generated successfully", count: result.count ?? createData.length };
};

// ─────────────────────────────────────────────────────
// 21. GET ADMIT CARD (Single Student with full details)
// ─────────────────────────────────────────────────────
export const getAdmitCardService = async (
  examId: string,
  studentId: string,
  tenantId: string
) => {
  const admitCard = await prisma.admitCard.findFirst({
    where: { examId, studentId, tenantId, isDeleted: false },
  });
  if (!admitCard) throw new Error("Admit card not found. Please generate first.");

  const exam = await prisma.exam.findFirst({ where: { id: examId, tenantId, isDeleted: false } });
  const student = await prisma.student.findFirst({ where: { tenantId, id: studentId, isDeleted: false } });
  const tenant = await prisma.tenant.findUnique({ where: { id: tenantId } });

  if (!exam || !student) throw new Error("Exam or Student not found");

  const studentEnrollment = await prisma.enrollment.findFirst({
    where: {
      studentId,
      classId: exam.classId,
      academicYearId: exam.academicYearId,
      tenantId,
      isDeleted: false,
      status: "active",
      ...(exam.sectionId ? { sectionId: exam.sectionId } : {}),
    },
  });
  if (!studentEnrollment) throw new Error("Student is not enrolled in this exam's academic year and class");
  const cls = await prisma.class.findFirst({ where: { tenantId, id: exam.classId, academicYearId: exam.academicYearId } });
  const sec = exam.sectionId ? await prisma.section.findFirst({ where: { tenantId, id: exam.sectionId, academicYearId: exam.academicYearId } }) : null;

  // Get schedule
  const schedules = await prisma.examSchedule.findMany({
    where: { examId, tenantId, isDeleted: false },
    orderBy: { examDate: "asc" },
  });

  // Get allotted room from seating arrangement
  let allottedRoom = "";
  let seatNo = "";
  if (schedules.length > 0) {
    const scheduleIds = schedules.map((s: any) => s.id);
    debugLog('[ADMIT-CARD] Looking for seating:', { scheduleIds, studentId, tenantId });
    const seating = await prisma.seatingArrangement.findFirst({
      where: { examScheduleId: { in: scheduleIds }, studentId, tenantId, isDeleted: false },
    });
    debugLog('[ADMIT-CARD] Seating found:', seating ? { roomId: seating.roomId, seatNo: seating.seatNo } : 'NONE');
    if (seating) {
      seatNo = seating.seatNo || "";
      const room = await prisma.examRoom.findFirst({ where: { id: seating.roomId, tenantId, isDeleted: false } });
      allottedRoom = (room as any)?.name || "";
    }
  }

  const subjectIds = schedules.map((s: any) => s.subjectId);
  const roomIds = schedules.map((s: any) => s.roomId);
  const [subjects, rooms] = await Promise.all([
    subjectIds.length > 0 ? prisma.subject.findMany({ where: { id: { in: subjectIds }, tenantId, academicYearId: exam.academicYearId, classId: exam.classId, isDeleted: false, isActive: true } }) : [],
    roomIds.length > 0 ? prisma.examRoom.findMany({ where: { id: { in: roomIds }, tenantId, isDeleted: false } }) : [],
  ]);

  // The validated enrollment above is authoritative for this exam.
  const wantClassId = exam.classId;
  const okSubject = (sub: any) => !!sub && sub.isActive !== false && sub.isDeleted !== true && (!wantClassId || String(sub.classId) === wantClassId);

  const schedule = schedules.filter((sch: any) => okSubject(findBy(subjects, "id", sch.subjectId))).map((sch: any) => {
    const sub = findBy(subjects, "id", sch.subjectId);
    const room = findBy(rooms, "id", sch.roomId);
    return {
      examDate: sch.examDate,
      startTime: sch.startTime,
      endTime: sch.endTime,
      subject: { name: (sub as any)?.name || "Unknown" },
      room: { name: (room as any)?.name || "Unknown" },
    };
  });

  return {
    admitCard,
    allottedRoom,
    seatNo,
    exam: {
      name: exam.name,
      type: exam.type,
      class: { name: cls?.name || "" },
      section: sec ? { name: sec.name } : null,
    },
    student: {
      name: formatStudentName(student.firstName, student.lastName),
      rollNo: admitCard.rollNo,
      admissionNo: student.admissionNo || "",
      fatherName: student.fatherName || "",
      motherName: student.motherName || "",
      dob: student.dob ? new Date(student.dob).toISOString() : "",
      photoUrl: student.photoUrl || "",
      class: { name: cls?.name || "" },
      section: sec ? { name: sec.name } : null,
    },
    schedule,
    tenant: {
      name: (tenant as any)?.name || "",
      address: (tenant as any)?.address || "",
      phone: (tenant as any)?.phone || "",
      email: (tenant as any)?.email || "",
      logoUrl: (tenant as any)?.logoUrl || "",
      affiliationNo: (tenant as any)?.affiliationNo || "",
    },
  };
};

// ─────────────────────────────────────────────────────
// 22. GET ALL ADMIT CARDS (for an Exam)
// ─────────────────────────────────────────────────────
export const getAdmitCardsService = async (
  examId: string,
  tenantId: string
) => {
  const exam = await prisma.exam.findFirst({
    where: { id: examId, tenantId, isDeleted: false },
    select: { classId: true, academicYearId: true, sectionId: true },
  });
  if (!exam) throw new Error("Exam not found");
  const admitCards = await prisma.admitCard.findMany({
    where: { examId, tenantId, isDeleted: false },
    orderBy: { rollNo: "asc" },
  });

  const studentIds = admitCards.map((ac: any) => ac.studentId);
  const students = studentIds.length > 0
    ? await prisma.student.findMany({
        where: { tenantId, id: { in: studentIds } },
        include: {
          enrollments: {
            where: {
              tenantId,
              classId: exam.classId,
              academicYearId: exam.academicYearId,
              ...(exam.sectionId ? { sectionId: exam.sectionId } : {}),
              isDeleted: false,
              status: "active",
            },
            include: {
              class: { select: { id: true, name: true } },
              section: { select: { id: true, name: true } },
            },
            orderBy: { createdAt: "desc" },
            take: 1,
          },
        },
      })
    : [];

  return admitCards.map((ac: any) => {
    const student = findBy(students, "id", ac.studentId);
    const enrollment = (student as any)?.enrollments?.[0];
    return {
      ...ac,
      student: {
        id: (student as any)?.id || "",
        name: student ? formatStudentName((student as any).firstName, (student as any).lastName) : "Unknown",
        rollNo: ac.rollNo,
        admissionNo: (student as any)?.admissionNo || "",
        photoUrl: (student as any)?.photoUrl || "",
        fatherName: (student as any)?.fatherName || "",
        className: enrollment?.class?.name || "",
        sectionName: enrollment?.section?.name || "",
        classId: enrollment?.class?.id || "",
      },
    };
  });
};

// ─────────────────────────────────────────────────────
// 23. UPLOAD QUESTION PAPER
// ─────────────────────────────────────────────────────
export const uploadQuestionPaperService = async (
  data: QuestionPaperInput,
  tenantId: string,
  userId: string
) => {
  const exam = await prisma.exam.findFirst({
    where: { id: data.examId, tenantId, isDeleted: false },
    select: { classId: true, academicYearId: true },
  });
  if (!exam) throw new Error("Exam not found");
  const subject = await prisma.subject.findFirst({
    where: {
      id: data.subjectId,
      classId: exam.classId,
      academicYearId: exam.academicYearId,
      tenantId,
      isDeleted: false,
      isActive: true,
    },
    select: { id: true },
  });
  if (!subject) throw new Error("Subject does not belong to this exam's class and academic year");
  return prisma.questionPaper.create({
    data: {
      examId: data.examId,
      subjectId: data.subjectId,
      tenantId,
      title: data.title,
      fileUrl: data.fileUrl,
      uploadedBy: userId,
      isDeleted: false,
    },
  });
};

// ─────────────────────────────────────────────────────
// 24. GET QUESTION PAPERS
// ─────────────────────────────────────────────────────
export const getQuestionPapersService = async (
  examId: string,
  tenantId: string
) => {
  const papers = await prisma.questionPaper.findMany({
    where: { examId, tenantId, isDeleted: false },
    orderBy: { uploadedAt: "desc" },
  });

  const exam = await prisma.exam.findFirst({
    where: { id: examId, tenantId, isDeleted: false },
    select: { classId: true, academicYearId: true },
  });
  if (!exam) throw new Error("Exam not found");
  const subjectIds = papers.map((p: any) => p.subjectId);
  const subjects = subjectIds.length > 0
    ? await prisma.subject.findMany({
        where: { id: { in: subjectIds }, classId: exam.classId, academicYearId: exam.academicYearId, tenantId },
      })
    : [];

  return papers.map((p: any) => {
    const sub = findBy(subjects, "id", p.subjectId);
    return { ...p, subjectName: (sub as any)?.name || "Unknown" };
  });
};

// ─────────────────────────────────────────────────────
// 25. DELETE QUESTION PAPER
// ─────────────────────────────────────────────────────
export const deleteQuestionPaperService = async (
  paperId: string,
  tenantId: string
) => {
  await assertOwned("questionPaper", paperId, tenantId, "Question paper");
  await prisma.questionPaper.update({
    where: { id: paperId },
    data: { isDeleted: true, deletedAt: new Date() },
  });
  return { message: "Question paper deleted successfully" };
};

// ─────────────────────────────────────────────────────
// 26. ASSIGN INVIGILATOR
// ─────────────────────────────────────────────────────
export const assignInvigilatorService = async (
  data: InvigilatorInput,
  tenantId: string
) => {
  const schedule = await prisma.examSchedule.findFirst({
    where: { id: data.examScheduleId, tenantId, isDeleted: false },
    select: { examId: true },
  });
  if (!schedule) throw new Error("Exam schedule not found");
  const teacher = await prisma.teacher.findFirst({
    where: { id: data.teacherId, tenantId, isDeleted: false },
    select: { id: true },
  });
  if (!teacher) throw new Error("Teacher not found for this tenant");
  const existing = await prisma.invigilatorAssignment.findFirst({
    where: {
      examScheduleId: data.examScheduleId,
      teacherId: data.teacherId,
      tenantId,
      isDeleted: false,
    },
  });
  if (existing) throw new Error("Teacher already assigned to this schedule");

  return prisma.invigilatorAssignment.create({
    data: {
      examScheduleId: data.examScheduleId,
      teacherId: data.teacherId,
      tenantId,
      role: data.role,
      isDeleted: false,
    },
  });
};

// ─────────────────────────────────────────────────────
// 27. GET INVIGILATORS
// ─────────────────────────────────────────────────────
export const getInvigilatorsService = async (
  scheduleId: string,
  tenantId: string
) => {
  const assignments = await prisma.invigilatorAssignment.findMany({
    where: { examScheduleId: scheduleId, tenantId, isDeleted: false },
  });

  const teacherIds = assignments.map((a: any) => a.teacherId);
  const teachers = teacherIds.length > 0
    ? await prisma.teacher.findMany({ where: { id: { in: teacherIds }, tenantId, isDeleted: false } })
    : [];

  return assignments.map((a: any) => {
    const teacher = findBy(teachers, "id", a.teacherId);
    return { ...a, teacherName: (teacher as any)?.name || "Unknown" };
  });
};

// ─────────────────────────────────────────────────────
// 28. REMOVE INVIGILATOR
// ─────────────────────────────────────────────────────
export const removeInvigilatorService = async (
  assignmentId: string,
  tenantId: string
) => {
  await assertOwned("invigilatorAssignment", assignmentId, tenantId, "Invigilator assignment");
  await prisma.invigilatorAssignment.update({
    where: { id: assignmentId },
    data: { isDeleted: true },
  });
  return { message: "Invigilator removed successfully" };
};

// ─────────────────────────────────────────────────────
// 29. EXAM DASHBOARD STATS
// One call → everything the Exam Dashboard shows, scoped to tenant +
// academic year (+ optional class).
// A student's result is:
//   FAIL    → failed at least one entered subject
//   PASS    → passed every subject of the exam
//   PENDING → marks not complete yet (NOT counted as fail)
// ─────────────────────────────────────────────────────
export const getExamDashboardService = async (
  tenantId: string,
  academicYearId: string,
  classId?: string
) => {
  if (!academicYearId) throw new Error("Academic year context is required");
  const now = new Date();
  const DAY = 86400000;
  const examWhere: any = { tenantId, isDeleted: false, academicYearId };
  if (classId) examWhere.classId = classId;
  const enrWhere: any = { tenantId, isDeleted: false, status: "active", academicYearId };
  if (classId) enrWhere.classId = classId;

  const [exams, enrollGroups, totalSubjects] = await Promise.all([
    prisma.exam.findMany({
      where: examWhere,
      select: { id: true, name: true, type: true, classId: true, sectionId: true, startDate: true, endDate: true, isPublished: true, createdAt: true },
      orderBy: [{ startDate: "asc" }, { createdAt: "asc" }],
    }),
    (prisma.enrollment as any).groupBy({ by: ["classId", "sectionId"], where: enrWhere, _count: { _all: true } }) as Promise<any[]>,
    prisma.subject.count({ where: { tenantId, academicYearId, isDeleted: false } }),
  ]);

  const examIds: string[] = exams.map((e: any) => e.id);
  const classIds: string[] = [...new Set<string>(exams.map((e: any) => e.classId))];
  const sectionIds: string[] = [...new Set<string>(exams.map((e: any) => e.sectionId).filter(Boolean))];

  const [classRows, sectionRows, summaries, markPairs, gradeRows] = await Promise.all([
    classIds.length ? prisma.class.findMany({ where: { tenantId, id: { in: classIds } }, select: { id: true, name: true } }) : Promise.resolve([] as any[]),
    sectionIds.length ? prisma.section.findMany({ where: { tenantId, academicYearId, id: { in: sectionIds } }, select: { id: true, name: true } }) : Promise.resolve([] as any[]),
    examIds.length
      ? prisma.resultSummary.findMany({
          where: { tenantId, isDeleted: false, examId: { in: examIds } },
          select: { examId: true, studentId: true, percentage: true, totalMarks: true, grade: true, totalSubjects: true, passedSubjects: true, failedSubjects: true },
        })
      : Promise.resolve([] as any[]),
    examIds.length
      ? ((prisma.marksEntry as any).groupBy({ by: ["examId", "studentId"], where: { tenantId, isDeleted: false, examId: { in: examIds } } }) as Promise<any[]>)
      : Promise.resolve([] as any[]),
    prisma.gradeSetting.findMany({ where: { tenantId, isDeleted: false }, select: { grade: true, minPercent: true } }),
  ]);

  const className = new Map<string, string>(classRows.map((c: any) => [c.id, c.name] as [string, string]));
  const sectionName = new Map<string, string>(sectionRows.map((c: any) => [c.id, c.name] as [string, string]));

  // Active students per class / section (this year)
  const studentsInClass = new Map<string, number>();
  const studentsInSection = new Map<string, number>();
  let totalStudents = 0;
  for (const g of enrollGroups) {
    const n = Number(g?._count?._all || 0);
    totalStudents += n;
    studentsInClass.set(g.classId, (studentsInClass.get(g.classId) || 0) + n);
    studentsInSection.set(g.sectionId, (studentsInSection.get(g.sectionId) || 0) + n);
  }

  // Students with at least one mark entered, per exam
  const marksStudents = new Map<string, number>();
  for (const p of markPairs) marksStudents.set(p.examId, (marksStudents.get(p.examId) || 0) + 1);

  const outcome = (r: any): "PASS" | "FAIL" | "PENDING" => {
    if ((r.failedSubjects || 0) > 0) return "FAIL";
    if ((r.totalSubjects || 0) > 0 && (r.passedSubjects || 0) >= r.totalSubjects) return "PASS";
    return "PENDING";
  };
  const isComplete = (r: any) => r.totalSubjects > 0 && r.passedSubjects + r.failedSubjects === r.totalSubjects;

  const rowsByExam = new Map<string, any[]>();
  for (const r of summaries) {
    if (!rowsByExam.has(r.examId)) rowsByExam.set(r.examId, []);
    rowsByExam.get(r.examId)!.push(r);
  }
  const better = (a: any, b: any) =>
    b.percentage > a.percentage || (b.percentage === a.percentage && b.totalMarks > a.totalMarks) ? b : a;
  const round1 = (n: number) => Math.round(n * 10) / 10;
  const round2 = (n: number) => Math.round(n * 100) / 100;

  // ── Per-exam status ──
  const examRows = exams.map((e: any) => {
    const rows = rowsByExam.get(e.id) || [];
    let pass = 0, fail = 0, pending = 0, pctSum = 0;
    for (const r of rows) {
      const o = outcome(r);
      if (o === "PASS") pass++;
      else if (o === "FAIL") fail++;
      else pending++;
      if (o !== "PENDING") pctSum += r.percentage || 0;
    }
    const decided = pass + fail;
    const students = e.sectionId ? studentsInSection.get(e.sectionId) || 0 : studentsInClass.get(e.classId) || 0;
    const marksEntered = marksStudents.get(e.id) || 0;
    const start = e.startDate ? new Date(e.startDate) : null;
    const end = e.endDate ? new Date(e.endDate) : start;
    const endOfEnd = end ? new Date(end.getTime() + DAY - 1) : null;

    let status: string;
    if (e.isPublished) status = "PUBLISHED";
    else if (start && start > now) status = "UPCOMING";
    else if (start && endOfEnd && endOfEnd >= now) status = "ONGOING";
    else if (rows.length > 0) status = pending > 0 ? "MARKS_INCOMPLETE" : "READY_TO_PUBLISH";
    else if (marksEntered > 0) status = "RESULT_PENDING";
    else if (!start) status = "NOT_SCHEDULED";
    else status = "MARKS_PENDING";

    const best = rows.filter(isComplete).reduce((a: any, b: any) => (a ? better(a, b) : b), null as any);
    return {
      id: e.id,
      name: e.name,
      type: e.type || "",
      classId: e.classId,
      className: className.get(e.classId) || "—",
      sectionName: e.sectionId ? sectionName.get(e.sectionId) || "" : "",
      startDate: e.startDate,
      endDate: e.endDate,
      isPublished: !!e.isPublished,
      status,
      daysLeft: start ? Math.ceil((start.getTime() - now.getTime()) / DAY) : null,
      students,
      marksEntered,
      resultCount: rows.length,
      pass,
      fail,
      pending,
      passPercent: decided ? Math.round((pass / decided) * 100) : null,
      avgPercent: decided ? round1(pctSum / decided) : null,
      _best: best,
    };
  });

  // ── Student names for toppers (one query) ──
  const complete = summaries.filter(isComplete);
  const examClass = new Map<string, string>(exams.map((e: any) => [e.id, e.classId] as [string, string]));
  const topOverall = complete.reduce((a: any, b: any) => (a ? better(a, b) : b), null as any);
  const bestByClass = new Map<string, any>();
  for (const r of complete) {
    const cid = examClass.get(r.examId);
    if (!cid) continue;
    const cur = bestByClass.get(cid);
    bestByClass.set(cid, cur ? better(cur, r) : r);
  }
  const nameIds = new Set<string>();
  if (topOverall) nameIds.add(topOverall.studentId);
  bestByClass.forEach((r) => nameIds.add(r.studentId));
  examRows.forEach((x: any) => x._best && nameIds.add(x._best.studentId));
  const people = nameIds.size
    ? await prisma.student.findMany({ where: { tenantId, id: { in: [...nameIds] } }, select: { id: true, firstName: true, lastName: true } })
    : [];
  const nameOf = new Map<string, string>(people.map((s: any) => [s.id, `${s.firstName || ""} ${s.lastName || ""}`.trim()] as [string, string]));
  const examName = new Map<string, string>(exams.map((e: any) => [e.id, e.name] as [string, string]));

  const topScorer = topOverall
    ? {
        name: nameOf.get(topOverall.studentId) || "—",
        className: className.get(examClass.get(topOverall.examId) || "") || "",
        examName: examName.get(topOverall.examId) || "",
        percentage: round2(topOverall.percentage),
      }
    : null;
  const classToppers = [...bestByClass.entries()]
    .map(([cid, r]) => ({
      className: className.get(cid) || "—",
      name: nameOf.get(r.studentId) || "—",
      examName: examName.get(r.examId) || "",
      percentage: round2(r.percentage),
    }))
    .sort((a, b) => a.className.localeCompare(b.className, undefined, { numeric: true }));

  const exams_ = examRows.map(({ _best, ...x }: any) => ({ ...x, topScorer: _best ? nameOf.get(_best.studentId) || "" : "" }));

  // ── KPIs ──
  const count = (st: string) => exams_.filter((x: any) => x.status === st).length;
  let allPass = 0, allFail = 0, allPending = 0;
  exams_.forEach((x: any) => { allPass += x.pass; allFail += x.fail; allPending += x.pending; });
  const averagePassPercent = allPass + allFail ? Math.round((allPass / (allPass + allFail)) * 100) : null;
  const publishedCount = count("PUBLISHED");

  // ── Charts ──
  const examResults = exams_
    .filter((x: any) => x.pass + x.fail > 0)
    .slice(-12)
    .map((x: any) => ({
      id: x.id,
      name: `${x.name} · ${x.className}`,
      pass: x.passPercent ?? 0,
      fail: 100 - (x.passPercent ?? 0),
      passCount: x.pass,
      failCount: x.fail,
      pending: x.pending,
    }));

  const gradeOrder = new Map<string, number>();
  for (const g of gradeRows) {
    const k = String(g.grade || "").trim();
    if (k) gradeOrder.set(k, Math.max(gradeOrder.get(k) ?? -1, Number(g.minPercent) || 0));
  }
  const PALETTE = ["#16a34a", "#22c55e", "#84cc16", "#0ea5e9", "#6366f1", "#a855f7", "#f59e0b", "#f97316", "#ef4444", "#64748b"];
  const gradeCount = new Map<string, number>();
  for (const r of complete) {
    const g = String(r.grade || "").trim() || "No grade";
    gradeCount.set(g, (gradeCount.get(g) || 0) + 1);
  }
  const gradeTotal = complete.length || 1;
  const gradeDistribution = [...gradeCount.entries()]
    .sort((a, b) => (gradeOrder.get(b[0]) ?? -1) - (gradeOrder.get(a[0]) ?? -1) || a[0].localeCompare(b[0]))
    .map(([name, value], i) => ({
      name,
      value,
      percent: Math.round((value / gradeTotal) * 100),
      color: name === "No grade" ? "#94a3b8" : PALETTE[i % PALETTE.length],
    }));

  // ── Lists ──
  const upcomingExams = exams_
    .filter((x: any) => x.status === "UPCOMING" || x.status === "ONGOING")
    .sort((a: any, b: any) => new Date(a.startDate).getTime() - new Date(b.startDate).getTime())
    .slice(0, 8);

  const PRIORITY: Record<string, number> = { MARKS_PENDING: 1, RESULT_PENDING: 2, MARKS_INCOMPLETE: 3, READY_TO_PUBLISH: 4, NOT_SCHEDULED: 5 };
  const actionItems = exams_
    .filter((x: any) => PRIORITY[x.status])
    .sort((a: any, b: any) => PRIORITY[a.status] - PRIORITY[b.status] || new Date(a.startDate || 0).getTime() - new Date(b.startDate || 0).getTime())
    .slice(0, 20);

  const recentResults = exams_
    .filter((x: any) => x.isPublished)
    .sort((a: any, b: any) => new Date(b.endDate || b.startDate || 0).getTime() - new Date(a.endDate || a.startDate || 0).getTime())
    .slice(0, 6)
    .map((x: any) => ({
      id: x.id,
      examName: x.name,
      className: x.className,
      passPercent: x.passPercent ?? 0,
      topScorer: x.topScorer,
      avgMarks: x.avgPercent ?? 0,
    }));

  return {
    stats: {
      totalExams: exams_.length,
      totalStudents,
      totalSubjects,
      upcomingExams: count("UPCOMING"),
      ongoingExams: count("ONGOING"),
      marksPending: count("MARKS_PENDING") + count("RESULT_PENDING") + count("MARKS_INCOMPLETE"),
      readyToPublish: count("READY_TO_PUBLISH"),
      notScheduled: count("NOT_SCHEDULED"),
      publishedResults: publishedCount,
      completedExams: publishedCount,
      averagePassPercent,
      passCount: allPass,
      failCount: allFail,
      pendingCount: allPending,
      topScorer,
      classToppers,
    },
    exams: exams_,
    upcomingExams,
    actionItems,
    examResults,
    gradeDistribution,
    recentResults,
    generatedAt: now.toISOString(),
  };
};

// ─────────────────────────────────────────────────────
// 30. EXAM REPORTS
// ─────────────────────────────────────────────────────
// ─────────────────────────────────────────────────────
// HELPER: Resolve each student's section for an exam, so result/topper
// reports can be filtered section-wise on the client. Returns two maps:
//   sectionByStudent: studentId -> sectionId
//   sectionNameById : sectionId  -> section name
// Uses the exam's class + academic year to look up active enrollments.
// ─────────────────────────────────────────────────────
const buildSectionMaps = async (
  examId: string,
  tenantId: string,
  studentIds: string[]
) => {
  const empty = {
    sectionByStudent: new Map<string, string | null>(),
    sectionNameById: new Map<string, string>(),
  };
  if (!studentIds.length) return empty;

  const exam = await prisma.exam.findFirst({ where: { id: examId, tenantId } });
  if (!exam) return empty;

  const enrollments = await prisma.enrollment.findMany({
    where: {
      studentId: { in: studentIds },
      classId: exam.classId,
      academicYearId: exam.academicYearId,
      tenantId,
      isDeleted: false,
    },
    select: { studentId: true, sectionId: true },
  });

  const sectionByStudent = new Map<string, string | null>();
  for (const e of enrollments as any[]) {
    if (!sectionByStudent.has(e.studentId)) {
      sectionByStudent.set(e.studentId, e.sectionId || null);
    }
  }

  const sectionIds = [...new Set<any>(enrollments.map((e: any) => e.sectionId).filter(Boolean))];
  const sectionRows = sectionIds.length
    ? await prisma.section.findMany({ where: { tenantId, id: { in: sectionIds } }, select: { id: true, name: true } })
    : [];
  const sectionNameById = new Map<string, string>(
    sectionRows.map((r: any) => [r.id, r.name])
  );

  return { sectionByStudent, sectionNameById };
};

export const getExamReportsService = async (
  tenantId: string,
  examId: string,
  reportType: string,
  options?: { subjectId?: string }
) => {
  switch (reportType) {
    case "result_summary": {
      const results = await prisma.resultSummary.findMany({
        where: { examId, tenantId, isDeleted: false },
        orderBy: { rank: "asc" },
      });
      const studentIds = results.map((r) => r.studentId);
      const students = await prisma.student.findMany({ where: { tenantId, id: { in: studentIds } } });
      // Resolve each student's section (from enrollment) so the report can be
      // filtered section-wise on the client.
      const secMaps = await buildSectionMaps(examId, tenantId, studentIds);
      return results.map((r) => {
        const s = findBy(students, "id", r.studentId);
        const secId = secMaps.sectionByStudent.get(r.studentId) || null;
        return {
          ...r,
          studentName: s ? formatStudentName((s as any).firstName, (s as any).lastName) : "",
          admissionNo: (s as any)?.admissionNo || "",
          sectionId: secId,
          sectionName: secId ? (secMaps.sectionNameById.get(secId) || "") : "",
        };
      });
    }

    case "topper_list": {
      const results = await prisma.resultSummary.findMany({
        where: { examId, tenantId, isDeleted: false, status: "PASS" },
        orderBy: { percentage: "desc" },
        take: 10,
      });
      const studentIds = results.map((r) => r.studentId);
      const students = await prisma.student.findMany({ where: { tenantId, id: { in: studentIds } } });
      const secMaps = await buildSectionMaps(examId, tenantId, studentIds);
      return results.map((r, i) => {
        const s = findBy(students, "id", r.studentId);
        const { rank: _oldRank, ...rest } = r;
        const secId = secMaps.sectionByStudent.get(r.studentId) || null;
        return {
          ...rest,
          rank: i + 1,
          studentName: s ? formatStudentName((s as any).firstName, (s as any).lastName) : "",
          admissionNo: (s as any)?.admissionNo || "",
          sectionId: secId,
          sectionName: secId ? (secMaps.sectionNameById.get(secId) || "") : "",
        };
      });
    }

    case "pass_fail": {
      const results = await prisma.resultSummary.findMany({
        where: { examId, tenantId, isDeleted: false },
      });
      const total = results.length;
      const passed = results.filter((r) => r.status === "PASS").length;
      return { total, passed, failed: total - passed, passPercentage: total > 0 ? parseFloat(((passed / total) * 100).toFixed(2)) : 0 };
    }

    case "subject_wise": {
      const examSubjects = await prisma.examSubject.findMany({ where: { examId, tenantId, isDeleted: false } });
      const subIds = examSubjects.map((es) => es.subjectId);
      const subjects = await prisma.subject.findMany({ where: { id: { in: subIds } } });
      const marks = await prisma.marksEntry.findMany({ where: { examId, tenantId, isDeleted: false } });

      return examSubjects.map((es) => {
        const sub = findBy(subjects, "id", es.subjectId);
        const subMarks = filterBy(marks, "subjectId", es.subjectId);
        const totalStudents = subMarks.length;
        const passed = subMarks.filter((m) => !m.isAbsent && m.marksObtained >= es.passingMarks).length;
        const highest = subMarks.length > 0 ? Math.max(...subMarks.map((m) => m.marksObtained)) : 0;
        const avg = subMarks.length > 0 ? subMarks.reduce((sum, m) => sum + m.marksObtained, 0) / subMarks.length : 0;
        return {
          subjectName: (sub as any)?.name || "Unknown",
          maxMarks: es.maxMarks,
          totalStudents,
          passed,
          failed: totalStudents - passed,
          passPercentage: totalStudents > 0 ? parseFloat(((passed / totalStudents) * 100).toFixed(2)) : 0,
          highest,
          average: parseFloat(avg.toFixed(2)),
        };
      });
    }

    case "grade_report": {
      const results = await prisma.resultSummary.findMany({ where: { examId, tenantId, isDeleted: false } });
      const gradeMap: Record<string, number> = {};
      results.forEach((r) => { gradeMap[r.grade || "Ungraded"] = (gradeMap[r.grade || "Ungraded"] || 0) + 1; });
      return Object.entries(gradeMap).map(([grade, count]) => ({ grade, count }));
    }

    case "attendance": {
      const marks = await prisma.marksEntry.findMany({ where: { examId, tenantId, isDeleted: false } });
      const studentIds = [...new Set<any>(marks.map((m) => m.studentId))];
      const students = await prisma.student.findMany({ where: { tenantId, id: { in: studentIds } } });
      const examSubjects = await prisma.examSubject.findMany({ where: { examId, tenantId, isDeleted: false } });

      return studentIds.map((sid) => {
        const student = findBy(students, "id", sid);
        const studentMarks = filterBy(marks, "studentId", sid);
        const absentCount = studentMarks.filter((m) => m.isAbsent).length;
        const presentCount = examSubjects.length - absentCount;
        return {
          studentName: student ? formatStudentName((student as any).firstName, (student as any).lastName) : "Unknown",
          admissionNo: (student as any)?.admissionNo || "",
          totalSubjects: examSubjects.length,
          present: presentCount,
          absent: absentCount,
          attendancePercentage: examSubjects.length > 0 ? parseFloat(((presentCount / examSubjects.length) * 100).toFixed(2)) : 0,
        };
      });
    }

    case "marks": {
      const marks = await prisma.marksEntry.findMany({
        where: { examId, tenantId, isDeleted: false, ...(options?.subjectId && { subjectId: options.subjectId }) },
      });
      const studentIds = [...new Set<any>(marks.map((m) => m.studentId))];
      const subIds = [...new Set<any>(marks.map((m) => m.subjectId))];
      const [students, subjects] = await Promise.all([
        prisma.student.findMany({ where: { tenantId, id: { in: studentIds } } }),
        prisma.subject.findMany({ where: { id: { in: subIds } } }),
      ]);
      return marks.map((m) => {
        const student = findBy(students, "id", m.studentId);
        const sub = findBy(subjects, "id", m.subjectId);
        return {
          studentName: student ? formatStudentName((student as any).firstName, (student as any).lastName) : "Unknown",
          admissionNo: (student as any)?.admissionNo || "",
          subjectName: (sub as any)?.name || "Unknown",
          marksObtained: m.marksObtained,
          isAbsent: m.isAbsent,
        };
      });
    }

    default:
      throw new Error("Invalid report type");
  }
};

// ═══════════════════════════════════════════════════════════════
// CUSTOM SEATING ARRANGEMENT — Multi-class, Configurable
// ═══════════════════════════════════════════════════════════════

//
// Interleave students from different classes so no two from same class are adjacent

// ═══════════════════════════════════════════════════════════════════════════
// BENCH-AWARE SEATING ENGINE v2
// ═══════════════════════════════════════════════════════════════════════════
// Rules:
//   1. Each bench has 3 seats: Left (col 0), Middle (col 1), Right (col 2)
//   2. No bench may have 2 students from the same class
//   3. Adjacent benches (front/back) must not have the same class in ANY seat
//   4. One student = one seat only (no duplicates)
//   5. Continuous allocation: exhaust current class, then seamlessly move to next
//   6. Sequential room fill: fill rooms one after another
//   7. Backtracking when constraints cannot be satisfied
// ═══════════════════════════════════════════════════════════════════════════

function gridPlaceNoAdjacent(
  students: any[],
  rows: number,
  cols: number
): { placed: any[]; overflow: any[] } {
  const maxBenches = rows;
  const gridSize = maxBenches * SEATS_PER_BENCH;

  if (students.length === 0) return { placed: [], overflow: [] };

  // Build class queues in order of appearance (continuous allocation)
  const classOrder: string[] = [];
  const classQueues: Record<string, any[]> = {};
  for (const s of students) {
    const cid = s._classId || "unknown";
    if (!classQueues[cid]) {
      classQueues[cid] = [];
      classOrder.push(cid);
    }
    classQueues[cid].push(s);
  }

  const totalClasses = classOrder.length;

  // If only 1 class, no mixing possible — fill sequentially
  if (totalClasses === 1) {
    return { placed: students.slice(0, gridSize), overflow: students.slice(gridSize) };
  }

  // Grid: benches[benchIdx][seatIdx]
  const benches: (any | null)[][] = Array.from({ length: maxBenches }, () => Array(SEATS_PER_BENCH).fill(null));
  const benchClasses: (string | null)[][] = Array.from({ length: maxBenches }, () => Array(SEATS_PER_BENCH).fill(null));
  const assignedIds = new Set<string>();

  // Stagger class pointers per column for maximum diversity
  const colClassPointer: number[] = [];
  for (let col = 0; col < SEATS_PER_BENCH; col++) {
    colClassPointer.push(col % totalClasses);
  }

  function pullFromClass(classId: string): any | null {
    const queue = classQueues[classId];
    if (!queue) return null;
    while (queue.length > 0) {
      const student = queue.shift()!;
      if (!assignedIds.has(student.id)) return student;
    }
    return null;
  }

  // Constraint check: no same class on bench + no same class on adjacent benches
  function canPlaceClass(benchIdx: number, seatIdx: number, classId: string): boolean {
    // Same bench check
    for (let s = 0; s < SEATS_PER_BENCH; s++) {
      if (s !== seatIdx && benchClasses[benchIdx][s] === classId) return false;
    }
    // Previous bench (front) — same seat position only (directly in front)
    if (benchIdx > 0) {
      if (benchClasses[benchIdx - 1][seatIdx] === classId) return false;
    }
    // Next bench (back) — same seat position only (directly behind)
    if (benchIdx < maxBenches - 1) {
      if (benchClasses[benchIdx + 1][seatIdx] === classId) return false;
    }
    return true;
  }

  function findNextClass(benchIdx: number, seatIdx: number): string | null {
    const startPointer = colClassPointer[seatIdx];
    for (let attempt = 0; attempt < totalClasses; attempt++) {
      const classIdx = (startPointer + attempt) % totalClasses;
      const classId = classOrder[classIdx];
      if (!classQueues[classId] || classQueues[classId].length === 0) continue;
      if (canPlaceClass(benchIdx, seatIdx, classId)) {
        // Advance pointer to NEXT class for this column (ensures rotation across benches)
        colClassPointer[seatIdx] = (classIdx + 1) % totalClasses;
        return classId;
      }
    }
    return null;
  }

  let totalPlaced = 0;
  let backtrackCount = 0;
  const MAX_BACKTRACKS = 5000;

  for (let bench = 0; bench < maxBenches; bench++) {
    const remainingTotal = Object.values(classQueues).reduce((sum, q) => sum + q.length, 0);
    if (remainingTotal === 0) break;

    let benchDone = false;
    let benchAttempts = 0;

    while (!benchDone && benchAttempts < totalClasses * 3) {
      benchAttempts++;
      let allOk = true;

      for (let seat = 0; seat < SEATS_PER_BENCH; seat++) {
        if (benches[bench][seat] !== null) continue;

        const remaining = Object.values(classQueues).reduce((sum, q) => sum + q.length, 0);
        if (remaining === 0) { allOk = true; break; }

        const classId = findNextClass(bench, seat);
        if (classId) {
          const student = pullFromClass(classId);
          if (student) {
            benches[bench][seat] = student;
            benchClasses[bench][seat] = classId;
            assignedIds.add(student.id);
            totalPlaced++;
          } else {
            allOk = false; break;
          }
        } else {
          // Backtrack or fallback
          allOk = false;
          if (backtrackCount < MAX_BACKTRACKS && seat > 0) {
            backtrackCount++;
            const prev = seat - 1;
            const prevStudent = benches[bench][prev];
            if (prevStudent) {
              const prevCid = benchClasses[bench][prev]!;
              classQueues[prevCid].unshift(prevStudent);
              assignedIds.delete(prevStudent.id);
              benches[bench][prev] = null;
              benchClasses[bench][prev] = null;
              totalPlaced--;
              colClassPointer[prev] = (colClassPointer[prev] + 1) % totalClasses;
            }
          } else {
            // Fallback 1: try same-bench + vertical constraint (full rules)
            let placed = false;
            for (const cid of classOrder) {
              if (!classQueues[cid] || classQueues[cid].length === 0) continue;
              if (canPlaceClass(bench, seat, cid)) {
                const student = pullFromClass(cid);
                if (student) {
                  benches[bench][seat] = student;
                  benchClasses[bench][seat] = cid;
                  assignedIds.add(student.id);
                  totalPlaced++;
                  placed = true; break;
                }
              }
            }
            // Fallback 2: relax vertical, keep same-bench only
            if (!placed) {
             for (const cid of classOrder) {
              if (!classQueues[cid] || classQueues[cid].length === 0) continue;
              let sameBench = false;
              for (let s = 0; s < SEATS_PER_BENCH; s++) {
                if (s !== seat && benchClasses[bench][s] === cid) { sameBench = true; break; }
              }
              if (sameBench) continue;
              const student = pullFromClass(cid);
              if (student) {
                benches[bench][seat] = student;
                benchClasses[bench][seat] = cid;
                assignedIds.add(student.id);
                totalPlaced++;
                placed = true; break;
              }
              }
            }
            // Fallback 3 (ultimate): any student at all
            if (!placed) {
              for (const cid of classOrder) {
                if (!classQueues[cid] || classQueues[cid].length === 0) continue;
                const student = pullFromClass(cid);
                if (student) {
                  benches[bench][seat] = student;
                  benchClasses[bench][seat] = cid;
                  assignedIds.add(student.id);
                  totalPlaced++;
                  placed = true; break;
                }
              }
            }
            if (!placed) { allOk = true; break; }
          }
          break;
        }
      }
      if (allOk) benchDone = true;
    }
  }

  // Collect in bench-row order
  const placed: any[] = [];
  for (let b = 0; b < maxBenches; b++) {
    for (let s = 0; s < SEATS_PER_BENCH; s++) {
      if (benches[b][s] !== null) placed.push(benches[b][s]);
    }
  }

  // Overflow: remaining students
  const overflow: any[] = [];
  for (const cid of classOrder) {
    if (classQueues[cid]) overflow.push(...classQueues[cid]);
  }

  return { placed, overflow };
}


function interleaveByClass(students: any[]): any[] {
  const groups: Record<string, any[]> = {};
  const classOrder: string[] = [];
  for (const s of students) {
    const key = s._classId || "unknown";
    if (!groups[key]) { groups[key] = []; classOrder.push(key); }
    groups[key].push(s);
  }
  if (classOrder.length <= 1) return students;

  const result: any[] = [];
  let hasMore = true;
  let safety = 0;
  while (hasMore) {
    hasMore = false;
    for (const key of classOrder) {
      if (groups[key].length > 0) { result.push(groups[key].shift()!); hasMore = true; }
    }
    safety++;
    if (safety > 500000) break;
  }
  return result;
}


function shuffleArray(arr: any[]): any[] {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/**
 * Custom Seating Generation — Admin chooses capacity, classes, mixing rules
 */
export const generateCustomSeatingService = async (
  data: CustomSeatingInput,
  tenantId: string
) => {
  const { examScheduleId, roomId, rows, cols, classIds, mixClasses, aiInstruction, roomIds } = data;

  // Rooms to use
  const allRoomIds = (roomIds && roomIds.length > 0) ? roomIds : [roomId];

  debugLog("\n🪑 [SEATING] Rooms:", allRoomIds.length, "| Classes:", classIds.length);

  // Validate schedule
  const schedule = await prisma.examSchedule.findFirst({
    where: { id: examScheduleId, tenantId, isDeleted: false },
  });

  // Validate rooms
  const roomsData = await prisma.examRoom.findMany({
    where: { id: { in: allRoomIds }, tenantId, isDeleted: false },
  });
  if (roomsData.length === 0) throw new Error("No valid rooms found");

  // Get exam — try from schedule, fallback to examScheduleId being an exam ID directly (no schedules case)
  let exam: any = null;
  let actualScheduleId = examScheduleId;

  if (schedule) {
    exam = await prisma.exam.findFirst({
      where: { id: schedule.examId, tenantId, isDeleted: false },
    });
  }
  if (!exam) {
    // Fallback: examScheduleId might be the exam ID itself (when no schedules exist)
    exam = await prisma.exam.findFirst({
      where: { id: examScheduleId, tenantId, isDeleted: false },
    });
    if (exam) {
      // Create a temp schedule so we can store seating (FK constraint requires valid examScheduleId)
      // Get a valid subjectId from ANY of the selected classes (not just exam's class)
      let firstSubject = await prisma.subject.findFirst({
        where: {
          classId: { in: classIds },
          tenantId,
          academicYearId: exam.academicYearId,
          isDeleted: false,
        },
      });
      if (!firstSubject) {
        firstSubject = await prisma.subject.findFirst({
          where: {
            classId: exam.classId,
            tenantId,
            academicYearId: exam.academicYearId,
            isDeleted: false,
          },
        });
      }
      if (!firstSubject) throw new Error("No subjects found for selected classes. Please add subjects first.");

      const tempSchedule = await prisma.examSchedule.create({
        data: {
          examId: exam.id,
          subjectId: firstSubject.id,
          tenantId,
          examDate: new Date(),
          startTime: "09:00",
          endTime: "12:00",
          roomId: allRoomIds[0],
        },
      });
      actualScheduleId = tempSchedule.id;
      debugLog("🪑 [SEATING] Created temp schedule:", tempSchedule.id, "for exam:", exam.id);
    }
  }
  if (!exam) throw new Error("Exam not found. Please create an exam schedule first.");

  // Seating must use the exam's own academic year. Never substitute the
  // tenant's current year when an older exam has no matching enrollments.
  const selectedClasses = await prisma.class.findMany({
    where: {
      id: { in: classIds },
      tenantId,
      academicYearId: exam.academicYearId,
      isDeleted: false,
    },
    select: { id: true },
  });
  if (selectedClasses.length !== new Set(classIds).size) {
    throw new Error("All selected classes must belong to the exam's academic year.");
  }
  const enrollments = await prisma.enrollment.findMany({
    where: {
      classId: { in: classIds },
      academicYearId: exam.academicYearId,
      tenantId,
      status: "active",
      isDeleted: false,
    },
  });

  // Deduplicate students (one per studentId)
  const studentIds = [...new Set<any>(enrollments.map((e: any) => e.studentId))];
  if (studentIds.length === 0) throw new Error("No students found in selected classes");

  const students = await prisma.student.findMany({
    where: { tenantId, id: { in: studentIds }, isDeleted: false },
    orderBy: { firstName: "asc" },
  });

  debugLog("🪑 [SEATING] Enrollments:", enrollments.length, "| Unique studentIds:", studentIds.length, "| Students found:", students.length);
  
  // Extra safety: check for duplicate student names (debug)
  const nameCount: Record<string, number> = {};
  students.forEach((s: any) => {
    const name = formatStudentName(s.firstName, s.lastName);
    nameCount[name] = (nameCount[name] || 0) + 1;
  });
  const dupes = Object.entries(nameCount).filter(([_, c]) => c > 1);
  if (dupes.length > 0) debugLog("⚠️ [SEATING] Duplicate names:", dupes.map(([n, c]) => n + ":" + c).join(", "));

  // Map student → classId
  const enrollmentMap: Record<string, string> = {};
  for (const e of enrollments as any[]) {
    if (!enrollmentMap[e.studentId]) {
      enrollmentMap[e.studentId] = e.classId;
    }
  }

  // Class names
  const classesDataList = await prisma.class.findMany({ where: { tenantId, id: { in: classIds } } });
  const classNameMap: Record<string, string> = {};
  for (const c of classesDataList as any[]) {
    classNameMap[c.id] = c.name;
  }

  // Augment students
  let augmented = students.map((s: any) => ({
    ...s,
    _classId: enrollmentMap[s.id] || "",
    _className: classNameMap[enrollmentMap[s.id] || ""] || "",
  }));

  // Shuffle if requested
  if (aiInstruction && aiInstruction.toLowerCase().includes("random")) {
    augmented = shuffleArray(augmented);
  }

  // *** HARD DELETE all old seating for this schedule (no soft-delete bloat) ***
  await prisma.seatingArrangement.deleteMany({
    where: { examScheduleId: actualScheduleId, tenantId },
  });

  // Fill rooms one by one with grid-aware placement
  let remainingStudents = [...augmented];
  let totalAssigned = 0;
  const roomAssignments: { roomId: string; roomName: string; count: number }[] = [];

  let lastGridSize = 0; // seats in the last room (returned below; was out of scope)
  for (let roomIndex = 0; roomIndex < allRoomIds.length; roomIndex++) {
    if (remainingStudents.length === 0) break;

    const currentRoomId = allRoomIds[roomIndex];
    const roomInfo = findBy(roomsData, "id", currentRoomId);
    // Use actual room capacity from DB; fallback to frontend-provided rows
    const roomCapacity = (roomInfo as any)?.capacity || (rows * SEATS_PER_BENCH);
    const roomBenches = Math.ceil(roomCapacity / SEATS_PER_BENCH);
    const gridSize = roomBenches * SEATS_PER_BENCH; lastGridSize = gridSize;

    let placed: any[];
    let overflow: any[];

    if (mixClasses && classIds.length > 1) {
      // Grid placement with no-adjacent-same-class rule
      const result = gridPlaceNoAdjacent(remainingStudents, roomBenches, SEATS_PER_BENCH);
      placed = result.placed;
      overflow = result.overflow;
    } else {
      // Sequential fill (no mixing needed for single class)
      placed = remainingStudents.slice(0, gridSize);
      overflow = remainingStudents.slice(gridSize);
    }

    // STRICT: never exceed grid capacity
    if (placed.length > gridSize) {
      overflow = [...placed.slice(gridSize), ...overflow];
      placed = placed.slice(0, gridSize);
    }

    // Create seating records
    const seatingData = placed.map((student: any, index: number) => {
      const benchNum = Math.floor(index / SEATS_PER_BENCH) + 1;
      const seatPositions = ["L", "M", "R"];
      const seatPos = seatPositions[index % SEATS_PER_BENCH];
      return {
        examScheduleId: actualScheduleId,
        studentId: student.id,
        tenantId,
        seatNo: `B${benchNum}-${seatPos}`,
        roomId: currentRoomId,
        isDeleted: false,
      };
    });

    if (seatingData.length > 0) {
      await prisma.seatingArrangement.createMany({ data: seatingData });
    }

    totalAssigned += seatingData.length;
    remainingStudents = overflow;

    roomAssignments.push({
      roomId: currentRoomId,
      roomName: (roomInfo as any)?.name || `Room ${roomIndex + 1}`,
      count: seatingData.length,
    });

    debugLog(`🪑 [SEATING] Room ${roomIndex + 1} (${(roomInfo as any)?.name}): ${seatingData.length}/${gridSize} seats filled`);
  }

  const unassigned = remainingStudents.length;
  debugLog("🪑 [SEATING] DONE! Assigned:", totalAssigned, "| Unassigned:", unassigned);

  // If copyToScheduleIds provided, duplicate same seating to other schedules
  const { copyToScheduleIds } = data;
  if (copyToScheduleIds && copyToScheduleIds.length > 0) {
    debugLog("🪑 [SEATING] Copying to", copyToScheduleIds.length, "other schedules...");

    // Get all seating records just created for the primary schedule
    const primaryRecords = await prisma.seatingArrangement.findMany({
      where: { examScheduleId: actualScheduleId, tenantId, isDeleted: false },
    });

    // Speed: ONE delete for all target schedules + ONE bulk insert
    // (was 2 queries per subject schedule).
    await prisma.seatingArrangement.deleteMany({
      where: { examScheduleId: { in: copyToScheduleIds }, tenantId },
    });
    const copyData = copyToScheduleIds.flatMap((targetScheduleId: string) =>
      primaryRecords.map((r: any) => ({
        examScheduleId: targetScheduleId,
        studentId: r.studentId,
        tenantId: r.tenantId,
        seatNo: r.seatNo,
        roomId: r.roomId,
        isDeleted: false,
      }))
    );
    if (copyData.length > 0) {
      await prisma.seatingArrangement.createMany({ data: copyData });
    }
    debugLog("🪑 [SEATING] Copied to all schedules! Total records:", primaryRecords.length, "x", (copyToScheduleIds.length + 1));
  }

  return {
    message: unassigned > 0
      ? `${totalAssigned} students assigned. ${unassigned} students remaining — select more rooms to assign them.`
      : `All ${totalAssigned} students assigned successfully across ${roomAssignments.length} room(s).`,
    total: totalAssigned,
    unassigned,
    rows,
    cols,
    gridSize: lastGridSize,
    mixClasses,
    classesUsed: classIds.length,
    totalStudents: augmented.length,
    roomsUsed: roomAssignments.length,
    roomAssignments,
  };
};


function applyAiInstruction(
  students: any[],
  instruction: string,
  classNameMap: Record<string, string>,
  rows: number,
  cols: number
): any[] {
  const lower = instruction.toLowerCase();

  // Pattern: "random" — shuffle students before bench placement
  if (lower.includes("random")) {
    return shuffleArray(students);
  }

  // Pattern: "alternate" — interleave classes for better distribution
  if (lower.includes("alternate") || lower.includes("alternating")) {
    return interleaveByClass(students);
  }

  // Pattern: "reverse" — reverse order
  if (lower.includes("reverse")) {
    return [...students].reverse();
  }

  // Default: interleave for maximum constraint satisfaction
  return interleaveByClass(students);
}

/**
 * AI Auto-Arrange (same logic, separate endpoint for future LLM integration)
 */
export const aiArrangeSeatingService = async (
  data: CustomSeatingInput,
  tenantId: string
) => {
  // For now, same as custom with AI instruction enforced
  if (!data.aiInstruction) {
    data.aiInstruction = "alternate classes randomly ensuring no same-class adjacent";
  }
  return generateCustomSeatingService(data, tenantId);
};

// ═══════════════════════════════════════════════════════════════════
// BULK CREATE EXAM — Create exam for ALL selected classes + schedule
// ═══════════════════════════════════════════════════════════════════

export const bulkCreateExamService = async (
  data: BulkCreateExamInput,
  tenantId: string
) => {
  const { classIds, schedules, ...examBase } = data;

  if (!classIds || classIds.length === 0) {
    throw new Error("At least one class must be selected");
  }

  const createdExams: any[] = [];
  let schedulesCreated = 0;
  const hasSchedules = Array.isArray(schedules) && schedules.length > 0;
  const norm = (v?: string | null) => (v || "").trim().toLowerCase();

  // Speed: everything that was looked up inside the class × subject loops
  // is fetched ONCE: the "Default" room and all existing subjects of the
  // selected classes. Subject match is now limited to the SAME academic
  // year and non-deleted subjects (before it could pick a deleted subject or
  // last year's subject with the same name).
  let defaultRoomId: string | null = null;
  const subjectByClassName = new Map<string, string>();
  if (hasSchedules) {
    let defaultRoom = await prisma.examRoom.findFirst({ where: { tenantId, name: "Default" } });
    if (!defaultRoom) {
      defaultRoom = await prisma.examRoom.create({ data: { name: "Default", capacity: 100, tenantId } });
    }
    defaultRoomId = defaultRoom.id;
    const existing = await prisma.subject.findMany({
      where: { tenantId, classId: { in: classIds }, academicYearId: examBase.academicYearId, isDeleted: false },
      select: { id: true, name: true, classId: true },
    });
    existing.forEach((s: any) => {
      const k = `${s.classId}|${norm(s.name)}`;
      if (!subjectByClassName.has(k)) subjectByClassName.set(k, s.id);
    });
  }

  for (const classId of classIds) {
    // 1. Create Exam for this class
    const exam = await prisma.exam.create({
      data: {
        name: examBase.name,
        type: examBase.type || null,
        classId,
        sectionId: null,
        academicYearId: examBase.academicYearId,
        startDate: examBase.startDate ? new Date(examBase.startDate) : null,
        endDate: examBase.endDate ? new Date(examBase.endDate) : null,
        resultType: examBase.resultType || "BOTH",
        tenantId,
      },
    });

    // 2. Schedules for this exam — subjects resolved from the map; only
    //    truly missing subjects are created; all schedule rows inserted in
    //    ONE createMany per class.
    if (hasSchedules) {
      const rows: any[] = [];
      for (const sched of schedules) {
        const k = `${classId}|${norm(sched.subjectName)}`;
        let subjectId = subjectByClassName.get(k);
        if (!subjectId) {
          const created = await prisma.subject.create({
            data: { name: sched.subjectName, classId, academicYearId: examBase.academicYearId, tenantId },
          });
          subjectId = created.id;
          subjectByClassName.set(k, subjectId);
        }
        rows.push({
          examId: exam.id,
          subjectId,
          tenantId,
          examDate: new Date(sched.examDate),
          startTime: sched.startTime || "",
          endTime: sched.endTime || "",
          roomId: defaultRoomId,
          isDeleted: false,
        });
      }
      if (rows.length) {
        await prisma.examSchedule.createMany({ data: rows });
        schedulesCreated += rows.length;
      }
    }

    createdExams.push(exam);
  }

  return {
    examsCreated: createdExams.length,
    schedulesCreated,
    exams: createdExams,
  };
};
