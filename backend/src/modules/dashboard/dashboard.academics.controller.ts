import { Request, Response } from "express";
import prisma from "../../utils/prisma";

/**
 * ACADEMIC PERFORMANCE ANALYTICS  —  GET /api/dashboard/academics
 * Optional lazy widget. Same pattern as dashboard.health.controller.ts.
 *  - tenantId from the token only; academicYearId from resolveAcademicYear only.
 *  - Exams are filtered by tenant + year FIRST; results/marks are read only for those exam ids.
 *  - Class / subject / attention numbers use PUBLISHED exams only.
 *  - Role gate: ADMIN, TENANT_ADMIN, PRINCIPAL.
 */
const ALLOWED_ROLES = new Set(["ADMIN", "TENANT_ADMIN", "PRINCIPAL", "FOUNDER"]);
const ATTENTION_AVG = 40; // average % below this needs attention (or any FAIL)
const NONE = "000000000000000000000000";
const IST = 5.5 * 60 * 60 * 1000;
const r1 = (n: number) => Math.round(n * 10) / 10;
const pct = (a: number, b: number) => (b > 0 ? r1((a / b) * 100) : null);
const nameOf = (a?: string | null, b?: string | null) => {
  const x = a ?? "", y = b ?? "";
  return x && y && x.toLowerCase() === y.toLowerCase() ? x : `${x} ${y}`.trim();
};
const safe = async <T,>(label: string, p: Promise<T>, fallback: T, warnings: string[]): Promise<T> => {
  try { return await p; } catch (e: any) {
    console.warn(`ACADEMICS DASHBOARD [${label}] failed:`, e?.message?.split("\n").slice(-1)[0] || e);
    warnings.push(label); return fallback;
  }
};

const CACHE_MS = 120_000;
const STALE_MS = 10 * 60_000;
const cache = new Map<string, { at: number; body: any }>();
const inflight = new Map<string, Promise<any>>();

export const getAcademics = async (req: Request, res: Response) => {
  const user: any = req.user || {};
  const tenantId: string | undefined = user.tenantId;
  if (!tenantId) return res.status(400).json({ success: false, message: "Tenant not found" });
  if (!ALLOWED_ROLES.has(String(user.role || "").toUpperCase())) return res.status(403).json({ success: false, message: "Not allowed" });
  const academicYearId: string | undefined = (req as any).academicYearId || undefined;
  const key = `${tenantId}|${academicYearId || "-"}`;
  const hit = cache.get(key);
  const refresh = () => {
    let p = inflight.get(key);
    if (!p) {
      p = build(tenantId, academicYearId)
        .then((body) => {
          cache.set(key, { at: Date.now(), body });
          if (cache.size > 300) cache.delete(cache.keys().next().value as string);
          return body;
        })
        .finally(() => inflight.delete(key));
      inflight.set(key, p);
    }
    return p;
  };
  if (req.query.fresh !== "1" && hit) {
    const age = Date.now() - hit.at;
    if (age < CACHE_MS) return res.json(hit.body);
    if (age < STALE_MS) {
      refresh().catch(() => {});
      return res.json(hit.body);
    }
  }
  try {
    const body = await refresh();
    return res.json(body);
  } catch (err: any) {
    console.error("ACADEMICS DASHBOARD ERROR:", err);
    return res.status(500).json({ success: false, message: "Could not load academic analytics" });
  }
};

const build = async (tenantId: string, academicYearId?: string) => {
  const warnings: string[] = [];
  const today = new Date(); today.setTime(Date.now() + IST); today.setUTCHours(0, 0, 0, 0);
  const todayStart = new Date(today.getTime() - IST);
  const ay: any = { academicYearId: academicYearId || NONE };

  const [exams, classes] = await Promise.all([
    safe("exams", prisma.exam.findMany({ where: { tenantId, isDeleted: false, ...ay }, select: { id: true, name: true, classId: true, isPublished: true, endDate: true } }), [] as any[], warnings),
    safe("classes", prisma.class.findMany({ where: { tenantId }, select: { id: true, name: true } }), [] as any[], warnings),
  ]);
  const classNameById = new Map<string, string>(classes.map((c: any) => [c.id, c.name]));
  const published = exams.filter((e: any) => e.isPublished);
  const pubIds: string[] = published.map((e: any) => e.id);
  const examClass = new Map<string, string>(exams.map((e: any) => [e.id, e.classId]));

  // ── Class-wise (published exams) ──
  const resRows = pubIds.length
    ? await safe("results", prisma.resultSummary.groupBy({ by: ["examId", "status"], where: { tenantId, isDeleted: false, examId: { in: pubIds } }, _count: { _all: true }, _avg: { percentage: true } } as any), [] as any[], warnings)
    : [];
  const perClass = new Map<string, { n: number; sum: number; pass: number }>();
  for (const r of resRows as any[]) {
    const cid = examClass.get(r.examId); if (!cid) continue;
    const n = r._count?._all || 0;
    const c = perClass.get(cid) || { n: 0, sum: 0, pass: 0 };
    c.n += n; c.sum += (r._avg?.percentage || 0) * n; if (r.status === "PASS") c.pass += n;
    perClass.set(cid, c);
  }
  const classRows = Array.from(perClass.entries()).map(([cid, c]) => ({
    classId: cid, name: classNameById.get(cid) || "Class", results: c.n,
    avgPercentage: c.n ? r1(c.sum / c.n) : null, passPercent: pct(c.pass, c.n),
  })).sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }));

  // ── Subject-wise (published exams; absent excluded; pass = marks >= passingMarks) ──
  const examSubjects = pubIds.length
    ? await safe("examSubjects", prisma.examSubject.findMany({ where: { tenantId, isDeleted: false, examId: { in: pubIds } }, select: { id: true, subjectId: true, passingMarks: true, maxMarks: true } }), [] as any[], warnings)
    : [];
  const esById = new Map<string, any>(examSubjects.map((s: any) => [s.id, s]));
  const esIds: string[] = examSubjects.map((s: any) => s.id);
  const marksAgg = esIds.length
    ? await safe("marks", prisma.marksEntry.groupBy({ by: ["examSubjectId"], where: { tenantId, isDeleted: false, isAbsent: false, examSubjectId: { in: esIds } }, _count: { _all: true }, _avg: { marksObtained: true } } as any), [] as any[], warnings)
    : [];
  // pass counts: one grouped query per DISTINCT passing mark (few values), not per subject
  const byPass = new Map<number, string[]>();
  for (const s of examSubjects as any[]) { const a = byPass.get(s.passingMarks) || []; a.push(s.id); byPass.set(s.passingMarks, a); }
  const passAggs = await Promise.all(Array.from(byPass.entries()).map(([pm, ids]) =>
    safe("subjectPass", prisma.marksEntry.groupBy({ by: ["examSubjectId"], where: { tenantId, isDeleted: false, isAbsent: false, examSubjectId: { in: ids }, marksObtained: { gte: pm } }, _count: { _all: true } } as any), [] as any[], warnings)));
  const passByEs = new Map<string, number>();
  for (const g of passAggs) for (const r of g as any[]) passByEs.set(r.examSubjectId, r._count?._all || 0);
  const perSubject = new Map<string, { n: number; pass: number; pctSum: number }>();
  for (const r of marksAgg as any[]) {
    const es = esById.get(r.examSubjectId); if (!es) continue;
    const n = r._count?._all || 0;
    const s = perSubject.get(es.subjectId) || { n: 0, pass: 0, pctSum: 0 };
    s.n += n; s.pass += passByEs.get(r.examSubjectId) || 0;
    s.pctSum += es.maxMarks > 0 ? ((r._avg?.marksObtained || 0) / es.maxMarks) * 100 * n : 0;
    perSubject.set(es.subjectId, s);
  }
  const subjIds = Array.from(perSubject.keys());
  const subjects = subjIds.length ? await safe("subjects", prisma.subject.findMany({ where: { tenantId, id: { in: subjIds } } as any, select: { id: true, name: true } }), [] as any[], warnings) : [];
  const subjName = new Map<string, string>(subjects.map((s: any) => [s.id, s.name]));
  const subjectRows = subjIds.map((id) => { const s = perSubject.get(id)!; return { subjectId: id, name: subjName.get(id) || "Subject", entries: s.n, avgPercentage: s.n ? r1(s.pctSum / s.n) : null, passPercent: pct(s.pass, s.n) }; })
    .sort((a, b) => (a.passPercent ?? 101) - (b.passPercent ?? 101));

  // ── Students requiring attention (published exams): any FAIL or average < threshold ──
  let attention: any[] = []; let attentionTotal = 0;
  if (pubIds.length) {
    const [failG, lowG] = await Promise.all([
      safe("failStudents", prisma.resultSummary.groupBy({ by: ["studentId"], where: { tenantId, isDeleted: false, examId: { in: pubIds }, status: "FAIL" }, _count: { _all: true }, orderBy: { _count: { studentId: "desc" } }, take: 300 } as any), [] as any[], warnings),
      safe("lowAvg", prisma.resultSummary.groupBy({ by: ["studentId"], where: { tenantId, isDeleted: false, examId: { in: pubIds } }, _avg: { percentage: true }, having: { percentage: { _avg: { lt: ATTENTION_AVG } } }, orderBy: { _avg: { percentage: "asc" } }, take: 300 } as any), [] as any[], warnings),
    ]);
    const ids = Array.from(new Set<string>([...(failG as any[]).map((r) => r.studentId), ...(lowG as any[]).map((r) => r.studentId)]));
    attentionTotal = ids.length;
    if (ids.length) {
      const avgG = await safe("attAvg", prisma.resultSummary.groupBy({ by: ["studentId"], where: { tenantId, isDeleted: false, examId: { in: pubIds }, studentId: { in: ids } }, _avg: { percentage: true } } as any), [] as any[], warnings);
      const failCnt = new Map<string, number>((failG as any[]).map((r) => [r.studentId, r._count?._all || 0]));
      const top = (avgG as any[]).map((r) => ({ studentId: r.studentId, avg: r1(r._avg?.percentage || 0), fails: failCnt.get(r.studentId) || 0 })).sort((a, b) => a.avg - b.avg).slice(0, 10);
      const topIds = top.map((t) => t.studentId);
      const [stu, enr] = await Promise.all([
        safe("attStudents", prisma.student.findMany({ where: { tenantId, id: { in: topIds } }, select: { id: true, firstName: true, lastName: true, admissionNo: true } }), [] as any[], warnings),
        safe("attEnr", prisma.enrollment.findMany({ where: { tenantId, studentId: { in: topIds }, status: "active", ...ay }, select: { studentId: true, classId: true } }), [] as any[], warnings),
      ]);
      const sMap = new Map<string, any>(stu.map((s: any) => [s.id, s]));
      const eMap = new Map<string, any>(enr.map((e: any) => [e.studentId, e]));
      attention = top.map((t) => { const s = sMap.get(t.studentId); const e = eMap.get(t.studentId); return { studentId: t.studentId, name: nameOf(s?.firstName, s?.lastName) || "Unknown", admissionNo: s?.admissionNo || "", className: e ? classNameById.get(e.classId) || "" : "", avgPercentage: t.avg, failedExams: t.fails }; });
    }
  }

  // ── Completion + publication ──
  const endedNotPublished = exams.filter((e: any) => !e.isPublished && e.endDate && new Date(e.endDate) < todayStart);
  const pending = exams.filter((e: any) => !e.isPublished).sort((a: any, b: any) => (a.endDate ? +new Date(a.endDate) : Infinity) - (b.endDate ? +new Date(b.endDate) : Infinity)).slice(0, 8)
    .map((e: any) => ({ id: e.id, name: e.name, className: classNameById.get(e.classId) || "", endDate: e.endDate || null, ended: !!(e.endDate && new Date(e.endDate) < todayStart) }));

  return {
    success: true,
    data: {
      generatedAt: new Date().toISOString(), academicYearId: academicYearId || null, warnings,
      exams: { total: exams.length, published: published.length, endedNotPublished: endedNotPublished.length, completionPercent: pct(published.length, exams.length), pending },
      classes: classRows, subjects: subjectRows,
      attention: { threshold: ATTENTION_AVG, total: attentionTotal, students: attention },
      rules: {
        scope: "Class, subject and attention figures use PUBLISHED exams of the selected academic year only.",
        classes: "Average = result-weighted average of ResultSummary percentage. Pass % = results with status PASS ÷ all results.",
        subjects: "Pass % = marks entries with marks ≥ the exam subject's passing marks ÷ entries (absent excluded). Average = marks ÷ max marks.",
        attention: `A student is listed if any published-exam result is FAIL, or the average percentage is below ${ATTENTION_AVG}%. Lowest averages first, top 10.`,
        exams: "Completion % = published exams ÷ all exams. 'Ended, not published' = end date before today and not published.",
      },
    },
  };
};
