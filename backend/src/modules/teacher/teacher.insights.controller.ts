import { Request, Response, NextFunction } from "express";
import prisma from "../../utils/prisma";
import { classSubjects, loadPerf, changeOf, SKILLS, DISCIPLINE, LEVELS, DISC_LEVELS, OVERALL, PERF_MODULE } from "./studentPerformance.shared";

/**
 * TEACHER CLASS INSIGHTS  —  /api/teacher-insights/*
 *  progress · analytics · alerts (for the sections where this teacher is CLASS TEACHER)
 *  lessons · resources (personal to the logged-in teacher)
 *
 * Security
 *  - Only role TEACHER. The teacher record is found from the login (same rule as teacherSelfScope).
 *  - tenantId from the token; academicYearId from resolveAcademicYear (validated).
 *  - A section is served ONLY if Section.classTeacherId === this teacher, in this tenant and year.
 *  - No schema change: lesson plan and resources live in SystemSetting (tenant + module + key = teacherId).
 */
const NONE = "000000000000000000000000";
const OID = /^[a-fA-F0-9]{24}$/;
const DAY = 86400000;
const r1 = (n: number) => Math.round(n * 10) / 10;
const pct = (a: number, b: number) => (b > 0 ? r1((a / b) * 100) : null);
const parse = (v?: string | null) => { try { return v ? JSON.parse(v) : null; } catch { return null; } };
const nameOf = (a?: string | null, b?: string | null) => {
  const x = a ?? "", y = b ?? "";
  return x && y && x.toLowerCase() === y.toLowerCase() ? x : `${x} ${y}`.trim();
};
const PRESENT = new Set(["PRESENT", "LATE", "HALF_DAY"]);
const M_LESSON = "teacher-lessonplan", M_RES = "teacher-resources";

export const teacherOnly = (req: Request, res: Response, next: NextFunction) => {
  if (String((req.user as any)?.role || "").toUpperCase() !== "TEACHER") return res.status(403).json({ success: false, message: "Not allowed" });
  next();
};

const ownTeacherId = async (req: any): Promise<string | null> => {
  const tenantId = req.user?.tenantId, userId = req.user?.userId;
  if (!tenantId || !userId) return null;
  const login = await prisma.user.findFirst({ where: { id: userId, tenantId }, select: { email: true } });
  if (!login?.email) return null;
  const base: any = { email: { equals: login.email, mode: "insensitive" }, tenantId, isDeleted: false };
  const t = (req.academicYearId ? await prisma.teacher.findFirst({ where: { ...base, academicYearId: req.academicYearId }, select: { id: true } }) : null)
    || await prisma.teacher.findFirst({ where: base, select: { id: true } });
  return t?.id || null;
};

/** The sections this teacher is class teacher of (selected academic year). */
const mySections = async (req: any) => {
  const tenantId = req.user?.tenantId as string;
  const yearId = (req.academicYearId as string) || NONE;
  const tid = await ownTeacherId(req);
  if (!tid) return { tid: null as string | null, tenantId, yearId, sections: [] as any[] };
  const secs = await prisma.section.findMany({
    where: { tenantId, academicYearId: yearId, classTeacherId: tid, isActive: true } as any, // same rule as the teacher dashboard
    select: { id: true, name: true, classId: true },
  });
  const cls = secs.length ? await prisma.class.findMany({ where: { tenantId, id: { in: secs.map((s: any) => s.classId) } }, select: { id: true, name: true } }) : [];
  const cn = new Map<string, string>(cls.map((c: any) => [c.id, c.name]));
  return { tid, tenantId, yearId, sections: secs.map((s: any) => ({ id: s.id, name: s.name, classId: s.classId, className: cn.get(s.classId) || "", label: [cn.get(s.classId), s.name].filter(Boolean).join(" - ") })) };
};

/** Resolve the requested section and make sure it is really this teacher's. */
const scoped = async (req: any, res: Response) => {
  const ctx = await mySections(req);
  if (!ctx.tenantId) { res.status(400).json({ success: false, message: "Tenant not found" }); return null; }
  const want = String(req.query.sectionId || "");
  const sec = want ? (OID.test(want) ? ctx.sections.find((s: any) => s.id === want) : null) : ctx.sections[0];
  if (!sec) { res.status(want ? 403 : 404).json({ success: false, message: want ? "This is not your class" : "You are not a class teacher in this academic year" }); return null; }
  const enr = await prisma.enrollment.findMany({
    where: { tenantId: ctx.tenantId, academicYearId: ctx.yearId, sectionId: sec.id, isDeleted: false, status: "active" },
    select: { studentId: true, rollNumber: true }, take: 500,
  });
  const ids = enr.map((e: any) => e.studentId);
  const stu = ids.length ? await prisma.student.findMany({ where: { tenantId: ctx.tenantId, id: { in: ids } }, select: { id: true, firstName: true, lastName: true, admissionNo: true } }) : [];
  const sm = new Map<string, any>(stu.map((s: any) => [s.id, s]));
  const roll = new Map<string, string>(enr.map((e: any) => [e.studentId, e.rollNumber || ""]));
  const students = ids.map((id: string) => ({ id, name: nameOf(sm.get(id)?.firstName, sm.get(id)?.lastName) || "Unknown", admissionNo: sm.get(id)?.admissionNo || "", roll: roll.get(id) || "" }));
  const exams = await prisma.exam.findMany({
    where: { tenantId: ctx.tenantId, academicYearId: ctx.yearId, classId: sec.classId, isPublished: true, isDeleted: false },
    select: { id: true, name: true, endDate: true, startDate: true },
  });
  return { ...ctx, section: sec, ids, students, exams };
};

const attendanceByStudent = async (c: any, from?: Date) => {
  const rows: any[] = c.ids.length ? await (prisma.attendance as any).groupBy({
    by: ["studentId", "status"],
    where: { tenantId: c.tenantId, academicYearId: c.yearId, sectionId: c.section.id, isDeleted: false, studentId: { in: c.ids }, ...(from ? { date: { gte: from } } : {}) },
    _count: { _all: true },
  }) : [];
  const m = new Map<string, { p: number; a: number; t: number }>();
  for (const r of rows) {
    const x = m.get(r.studentId) || { p: 0, a: 0, t: 0 };
    const n = r._count?._all || 0;
    if (r.status === "HOLIDAY") { m.set(r.studentId, x); continue; }
    x.t += n; if (PRESENT.has(r.status)) x.p += n; else if (r.status === "ABSENT") x.a += n;
    m.set(r.studentId, x);
  }
  return m;
};
const resultsByStudent = async (c: any) => {
  const exIds = c.exams.map((e: any) => e.id);
  const rows: any[] = c.ids.length && exIds.length ? await (prisma.resultSummary as any).groupBy({
    by: ["studentId", "status"],
    where: { tenantId: c.tenantId, isDeleted: false, examId: { in: exIds }, studentId: { in: c.ids } },
    _count: { _all: true }, _avg: { percentage: true },
  }) : [];
  const m = new Map<string, { n: number; sum: number; fails: number }>();
  for (const r of rows) {
    const x = m.get(r.studentId) || { n: 0, sum: 0, fails: 0 };
    const n = r._count?._all || 0;
    x.n += n; x.sum += (r._avg?.percentage || 0) * n; if (r.status === "FAIL") x.fails += n;
    m.set(r.studentId, x);
  }
  return m;
};

// ───────────── my classes ─────────────
export const getMyClasses = async (req: any, res: Response) => {
  try {
    const c = await mySections(req);
    if (!c.tenantId) return res.status(400).json({ success: false, message: "Tenant not found" });
    return res.json({ success: true, data: { sections: c.sections } });
  } catch (e: any) { console.error("TEACHER insights classes:", e?.message); return res.status(500).json({ success: false, message: "Could not load your classes" }); }
};

// ───────────── 1. Student progress ─────────────
export const getProgress = async (req: any, res: Response) => {
  try {
    const c: any = await scoped(req, res); if (!c) return;
    const [att, resu] = await Promise.all([attendanceByStudent(c), resultsByStudent(c)]);
    const rows = c.students.map((s: any) => {
      const a = att.get(s.id), r = resu.get(s.id);
      return { ...s, attendancePercent: a ? pct(a.p, a.t) : null, daysMarked: a?.t || 0, absentDays: a?.a || 0, avgPercent: r && r.n ? r1(r.sum / r.n) : null, exams: r?.n || 0, failedExams: r?.fails || 0 };
    }).sort((x: any, y: any) => (x.roll || "").localeCompare(y.roll || "", undefined, { numeric: true }) || x.name.localeCompare(y.name));
    return res.json({ success: true, data: { section: c.section, students: rows, publishedExams: c.exams.length, rules: {
      attendance: "Attendance % = (Present + Late + Half-day) ÷ marked days of this academic year. Holidays are ignored.",
      marks: "Average % = average of the student's result percentage over PUBLISHED exams of this class this year.",
      homework: "Homework progress is not shown: homework is saved as a notice, so submissions are not recorded in this system.",
    } } });
  } catch (e: any) { console.error("TEACHER insights progress:", e?.message); return res.status(500).json({ success: false, message: "Could not load progress" }); }
};

// ───────────── 2. Class analytics ─────────────
export const getAnalytics = async (req: any, res: Response) => {
  try {
    const c: any = await scoped(req, res); if (!c) return;
    const [att, resu] = await Promise.all([attendanceByStudent(c), resultsByStudent(c)]);
    const exIds: string[] = c.exams.map((e: any) => e.id);
    const perExamRows: any[] = c.ids.length && exIds.length ? await (prisma.resultSummary as any).groupBy({
      by: ["examId", "status"], where: { tenantId: c.tenantId, isDeleted: false, examId: { in: exIds }, studentId: { in: c.ids } }, _count: { _all: true }, _avg: { percentage: true },
    }) : [];
    const em = new Map<string, { n: number; sum: number; pass: number }>();
    for (const r of perExamRows) {
      const x = em.get(r.examId) || { n: 0, sum: 0, pass: 0 }; const n = r._count?._all || 0;
      x.n += n; x.sum += (r._avg?.percentage || 0) * n; if (r.status === "PASS") x.pass += n; em.set(r.examId, x);
    }
    const trend = [...c.exams].sort((a: any, b: any) => +new Date(a.endDate || a.startDate || 0) - +new Date(b.endDate || b.startDate || 0))
      .map((e: any) => { const x = em.get(e.id); return { examId: e.id, name: e.name, students: x?.n || 0, avgPercent: x && x.n ? r1(x.sum / x.n) : null, passPercent: x ? pct(x.pass, x.n) : null }; })
      .filter((t: any) => t.students > 0);

    // subject-wise: percentage = marks ÷ max marks of that exam subject
    const es: any[] = exIds.length ? await prisma.examSubject.findMany({ where: { tenantId: c.tenantId, isDeleted: false, examId: { in: exIds } }, select: { id: true, subjectId: true, maxMarks: true, passingMarks: true } }) : [];
    const esMap = new Map<string, any>(es.map((x) => [x.id, x]));
    const marks: any[] = c.ids.length && es.length ? await (prisma.marksEntry as any).groupBy({
      by: ["examSubjectId"], where: { tenantId: c.tenantId, isDeleted: false, isAbsent: false, studentId: { in: c.ids }, examSubjectId: { in: es.map((x) => x.id) } }, _count: { _all: true }, _avg: { marksObtained: true },
    }) : [];
    const sj = new Map<string, { n: number; pctSum: number }>();
    for (const m of marks) {
      const e = esMap.get(m.examSubjectId); if (!e || !(e.maxMarks > 0)) continue;
      const x = sj.get(e.subjectId) || { n: 0, pctSum: 0 }; const n = m._count?._all || 0;
      x.n += n; x.pctSum += ((m._avg?.marksObtained || 0) / e.maxMarks) * 100 * n; sj.set(e.subjectId, x);
    }
    const subjIds = Array.from(sj.keys());
    const subjects: any[] = subjIds.length ? await prisma.subject.findMany({ where: { tenantId: c.tenantId, id: { in: subjIds } } as any, select: { id: true, name: true } }) : [];
    const sn = new Map<string, string>(subjects.map((s) => [s.id, s.name]));
    const subjectRows = subjIds.map((id) => { const x = sj.get(id)!; return { subjectId: id, name: sn.get(id) || "Subject", avgPercent: x.n ? r1(x.pctSum / x.n) : null }; })
      .sort((a, b) => (a.avgPercent ?? 101) - (b.avgPercent ?? 101));

    const overall = Array.from(resu.values()).reduce((s, x) => ({ n: s.n + x.n, sum: s.sum + x.sum }), { n: 0, sum: 0 });
    const toppers = c.students.map((s: any) => { const r = resu.get(s.id); return { id: s.id, name: s.name, roll: s.roll, avgPercent: r && r.n ? r1(r.sum / r.n) : null }; })
      .filter((s: any) => s.avgPercent !== null).sort((a: any, b: any) => b.avgPercent - a.avgPercent).slice(0, 5);
    const attVals = c.students.map((s: any) => { const a = att.get(s.id); return a && a.t ? (a.p / a.t) * 100 : null; }).filter((v: any) => v !== null) as number[];
    return res.json({ success: true, data: {
      section: c.section, students: c.students.length, publishedExams: c.exams.length,
      classAverage: overall.n ? r1(overall.sum / overall.n) : null,
      classAttendance: attVals.length ? r1(attVals.reduce((a, b) => a + b, 0) / attVals.length) : null,
      trend, subjects: subjectRows, weakSubjects: subjectRows.slice(0, 3), toppers,
      rules: {
        average: "Class average = average result % of this class over published exams of this year.",
        subjects: "Subject % = marks obtained ÷ maximum marks, averaged over this class (absent students excluded). Lowest first = weak areas.",
        trend: "Trend = average % per published exam, in exam date order.",
      },
    } });
  } catch (e: any) { console.error("TEACHER insights analytics:", e?.message); return res.status(500).json({ success: false, message: "Could not load analytics" }); }
};

// ───────────── 3. Smart alerts ─────────────
export const getAlerts = async (req: any, res: Response) => {
  try {
    const c: any = await scoped(req, res); if (!c) return;
    const since = new Date(Date.now() - 14 * DAY);
    const [att, recent, resu, recentRows] = await Promise.all([
      attendanceByStudent(c), attendanceByStudent(c, since), resultsByStudent(c),
      c.ids.length ? prisma.attendance.findMany({ where: { tenantId: c.tenantId, academicYearId: c.yearId, sectionId: c.section.id, isDeleted: false, studentId: { in: c.ids }, date: { gte: new Date(Date.now() - 21 * DAY) } }, orderBy: { date: "desc" }, select: { studentId: true, date: true, status: true }, take: 5000 }) : [],
    ]);
    // current absent streak = latest consecutive ABSENT marks (holidays skipped)
    const streak = new Map<string, number>(); const done = new Set<string>();
    for (const r of recentRows as any[]) {
      if (done.has(r.studentId) || r.status === "HOLIDAY") continue;
      if (r.status === "ABSENT") streak.set(r.studentId, (streak.get(r.studentId) || 0) + 1); else done.add(r.studentId);
    }
    const alerts: any[] = [];
    for (const s of c.students) {
      const a = att.get(s.id), rc = recent.get(s.id), r = resu.get(s.id);
      const reasons: { code: string; text: string }[] = [];
      const ap = a && a.t >= 10 ? pct(a.p, a.t) : null;
      if (ap !== null && ap < 75) reasons.push({ code: "attendance", text: `Attendance ${ap}% (below 75%)` });
      if ((streak.get(s.id) || 0) >= 3) reasons.push({ code: "streak", text: `Absent ${streak.get(s.id)} school days in a row` });
      else if (rc && rc.a >= 3) reasons.push({ code: "recent", text: `Absent ${rc.a} times in the last 14 days` });
      const avg = r && r.n ? r1(r.sum / r.n) : null;
      if (avg !== null && avg < 40) reasons.push({ code: "marks", text: `Average marks ${avg}% (below 40%)` });
      if (r && r.fails > 0) reasons.push({ code: "fail", text: `Failed ${r.fails} exam${r.fails > 1 ? "s" : ""}` });
      if (reasons.length) alerts.push({ id: s.id, name: s.name, roll: s.roll, admissionNo: s.admissionNo, attendancePercent: ap, avgPercent: avg, reasons });
    }
    alerts.sort((x, y) => y.reasons.length - x.reasons.length || x.name.localeCompare(y.name));
    return res.json({ success: true, data: { section: c.section, total: alerts.length, students: alerts, rules: {
      attendance: "Low attendance = below 75% after at least 10 marked days this year.",
      absence: "Frequent absence = absent 3 school days in a row, or 3+ absences in the last 14 days.",
      marks: "Low marks = average below 40% over published exams, or any failed exam.",
    } } });
  } catch (e: any) { console.error("TEACHER insights alerts:", e?.message); return res.status(500).json({ success: false, message: "Could not load alerts" }); }
};

// ───────────── 4. Lesson plan (personal) ─────────────
const loadList = async (tenantId: string, module: string, key: string) => {
  const row = await prisma.systemSetting.findFirst({ where: { tenantId, module, key }, select: { value: true } });
  const v = parse(row?.value);
  return Array.isArray(v?.items) ? v.items : [];
};
const saveList = async (tenantId: string, module: string, key: string, items: any[]) => {
  const value = JSON.stringify({ items });
  await prisma.systemSetting.upsert({
    where: { tenantId_module_key: { tenantId, module, key } },
    update: { value },
    create: { tenantId, module, key, value, type: "JSON", description: module } as any,
  });
};
const str = (v: any, n: number) => String(v ?? "").trim().slice(0, n);
const idOf = (v: any) => (/^[a-z0-9-]{6,40}$/i.test(String(v || "")) ? String(v) : `l-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`);

export const getLessons = async (req: any, res: Response) => {
  try {
    const tid = await ownTeacherId(req); const tenantId = req.user?.tenantId;
    if (!tid) return res.status(404).json({ success: false, message: "Teacher record not found" });
    const items = await loadList(tenantId, M_LESSON, tid);
    const today = new Date().toISOString().slice(0, 10);
    const done = items.filter((i: any) => i.done).length;
    const due = items.filter((i: any) => i.plannedDate && i.plannedDate <= today).length;
    const behind = items.filter((i: any) => !i.done && i.plannedDate && i.plannedDate < today).length;
    return res.json({ success: true, data: { items, summary: { total: items.length, done, due, behind, donePercent: pct(done, items.length), duePercent: pct(due, items.length) },
      rules: { progress: "Completed % = topics marked done ÷ all topics. Planned % = topics whose planned date has arrived ÷ all topics. 'Behind' = planned date passed but not done." } } });
  } catch (e: any) { return res.status(500).json({ success: false, message: "Could not load lesson plan" }); }
};
export const saveLessons = async (req: any, res: Response) => {
  try {
    const tid = await ownTeacherId(req); const tenantId = req.user?.tenantId;
    if (!tid) return res.status(404).json({ success: false, message: "Teacher record not found" });
    const raw: any[] = Array.isArray(req.body?.items) ? req.body.items.slice(0, 300) : [];
    const items = raw.map((i) => ({
      id: idOf(i.id), subject: str(i.subject, 60), topic: str(i.topic, 160),
      plannedDate: /^\d{4}-\d{2}-\d{2}$/.test(String(i.plannedDate || "")) ? String(i.plannedDate) : "",
      done: !!i.done, doneAt: i.done ? (i.doneAt && !Number.isNaN(new Date(i.doneAt).getTime()) ? new Date(i.doneAt).toISOString() : new Date().toISOString()) : null,
    })).filter((i) => i.topic && i.subject);
    await saveList(tenantId, M_LESSON, tid, items);
    return res.json({ success: true });
  } catch (e: any) { return res.status(500).json({ success: false, message: "Could not save lesson plan" }); }
};

// ───────────── 5. Teaching resources (personal) ─────────────
export const getResources = async (req: any, res: Response) => {
  try {
    const tid = await ownTeacherId(req); const tenantId = req.user?.tenantId;
    if (!tid) return res.status(404).json({ success: false, message: "Teacher record not found" });
    return res.json({ success: true, data: { items: await loadList(tenantId, M_RES, tid) } });
  } catch (e: any) { return res.status(500).json({ success: false, message: "Could not load resources" }); }
};
export const saveResources = async (req: any, res: Response) => {
  try {
    const tid = await ownTeacherId(req); const tenantId = req.user?.tenantId;
    if (!tid) return res.status(404).json({ success: false, message: "Teacher record not found" });
    const raw: any[] = Array.isArray(req.body?.items) ? req.body.items.slice(0, 200) : [];
    const items: any[] = [];
    for (const i of raw) {
      const kind = i.kind === "note" ? "note" : "link";
      const title = str(i.title, 120); if (!title) continue;
      const url = str(i.url, 500);
      if (kind === "link" && !/^https?:\/\/[^\s]+$/i.test(url)) continue; // only real web links
      items.push({ id: idOf(i.id), kind, title, subject: str(i.subject, 60), url: kind === "link" ? url : "", note: str(i.note, 1000), createdAt: i.createdAt && !Number.isNaN(new Date(i.createdAt).getTime()) ? new Date(i.createdAt).toISOString() : new Date().toISOString() });
    }
    await saveList(tenantId, M_RES, tid, items);
    return res.json({ success: true });
  } catch (e: any) { return res.status(500).json({ success: false, message: "Could not save resources" }); }
};


// ───────────── 6. My day + 7. Workload (personal timetable) ─────────────
const DAYS = ["SUN", "MON", "TUE", "WED", "THU", "FRI", "SAT"];
const IST = 5.5 * 3600000;
const myTimetable = async (req: any) => {
  const tid = await ownTeacherId(req);
  const tenantId = req.user?.tenantId as string;
  const yearId = (req.academicYearId as string) || NONE;
  if (!tid) return null;
  // Same rule as the timetable module: a row belongs to the selected year through its class.
  const rows: any[] = await prisma.timetable.findMany({
    where: { tenantId, teacherId: tid, isDeleted: false, class: { academicYearId: yearId } } as any,
    select: { classId: true, sectionId: true, subjectId: true, day: true, period: true }, take: 500,
  });
  const mine = rows;
  const secs: any[] = mine.length ? await prisma.section.findMany({ where: { tenantId, id: { in: Array.from(new Set(mine.map((r) => r.sectionId))) } } as any, select: { id: true, name: true } }) : [];
  const [cls, sub] = await Promise.all([
    prisma.class.findMany({ where: { tenantId }, select: { id: true, name: true } }),
    mine.length ? prisma.subject.findMany({ where: { tenantId, id: { in: Array.from(new Set(mine.map((r) => r.subjectId))) } } as any, select: { id: true, name: true } }) : Promise.resolve([] as any[]),
  ]);
  const cn = new Map<string, string>(cls.map((c: any) => [c.id, c.name]));
  const sn = new Map<string, string>(secs.map((s: any) => [s.id, s.name]));
  const sb = new Map<string, string>((sub as any[]).map((s) => [s.id, s.name]));
  const list = mine.map((r) => ({ day: r.day, period: r.period, classId: r.classId, sectionId: r.sectionId, className: [cn.get(r.classId), sn.get(r.sectionId)].filter(Boolean).join(" - "), subject: sb.get(r.subjectId) || "Subject" }));
  return { tid, tenantId, yearId, list };
};

export const getMyDay = async (req: any, res: Response) => {
  try {
    const t = await myTimetable(req);
    if (!t) return res.status(404).json({ success: false, message: "Teacher record not found" });
    const ist = new Date(Date.now() + IST);
    const dayKey = DAYS[ist.getUTCDay()];
    const today = t.list.filter((r) => r.day === dayKey).sort((a, b) => a.period - b.period);
    // pending work
    const ctx = await mySections(req);
    const start = new Date(Date.UTC(ist.getUTCFullYear(), ist.getUTCMonth(), ist.getUTCDate()) - IST);
    const end = new Date(start.getTime() + DAY);
    let unmarked: any[] = [];
    if (ctx.sections.length) {
      const marked: any[] = await (prisma.attendance as any).groupBy({ by: ["sectionId"], where: { tenantId: t.tenantId, academicYearId: t.yearId, isDeleted: false, date: { gte: start, lt: end }, sectionId: { in: ctx.sections.map((s: any) => s.id) } }, _count: { _all: true } });
      const done = new Set<string>(marked.map((m) => m.sectionId));
      unmarked = ctx.sections.filter((s: any) => !done.has(s.id)).map((s: any) => ({ sectionId: s.id, label: s.label }));
    }
    const lessons = await loadList(t.tenantId, M_LESSON, t.tid);
    const todayStr = ist.toISOString().slice(0, 10);
    const behind = lessons.filter((i: any) => !i.done && i.plannedDate && i.plannedDate < todayStr).length;
    const dueToday = lessons.filter((i: any) => !i.done && i.plannedDate === todayStr).map((i: any) => ({ subject: i.subject, topic: i.topic }));
    const openComplaints = await prisma.complaint.count({ where: { tenantId: t.tenantId, academicYearId: t.yearId, classTeacherId: t.tid, isDeleted: false, status: { in: ["OPEN", "IN_PROGRESS"] } } as any });
    return res.json({ success: true, data: {
      day: dayKey, date: todayStr, periods: today, isClassTeacher: ctx.sections.length > 0,
      pending: { attendanceNotMarked: unmarked, lessonsBehind: behind, lessonsDueToday: dueToday, openComplaints },
      rules: { periods: "Periods = your timetable rows for today's weekday in sections of the selected academic year.", pending: "Attendance pending = your class-teacher sections with no attendance record today. Lessons behind = planned date passed, not marked done. Complaints = open/in-progress complaints addressed to you." },
    } });
  } catch (e: any) { console.error("TEACHER insights myday:", e?.message); return res.status(500).json({ success: false, message: "Could not load your day" }); }
};

export const getWorkload = async (req: any, res: Response) => {
  try {
    const t = await myTimetable(req);
    if (!t) return res.status(404).json({ success: false, message: "Teacher record not found" });
    const order = ["MON", "TUE", "WED", "THU", "FRI", "SAT", "SUN"];
    const byDay = order.map((d) => ({ day: d, periods: t.list.filter((r) => r.day === d).length })).filter((d) => d.periods > 0 || d.day !== "SUN");
    const group = (key: "subject" | "className") => {
      const m = new Map<string, number>();
      for (const r of t.list) m.set(r[key], (m.get(r[key]) || 0) + 1);
      return Array.from(m.entries()).map(([name, periods]) => ({ name, periods })).sort((a, b) => b.periods - a.periods);
    };
    const lessons = await loadList(t.tenantId, M_LESSON, t.tid);
    const ctx = await mySections(req);
    return res.json({ success: true, data: {
      weeklyPeriods: t.list.length, byDay, bySubject: group("subject"), byClass: group("className"),
      classTeacherOf: ctx.sections.map((s: any) => s.label),
      lessons: { total: lessons.length, done: lessons.filter((i: any) => i.done).length, pending: lessons.filter((i: any) => !i.done).length },
      rules: { periods: "Weekly periods = number of timetable rows assigned to you in the selected academic year.", note: "Whether each class was actually taught is not recorded in this system, so 'completed classes' is not shown." },
    } });
  } catch (e: any) { console.error("TEACHER insights workload:", e?.message); return res.status(500).json({ success: false, message: "Could not load workload" }); }
};

// ───────────── 8. Student performance (entered by the CLASS TEACHER, one student at a time) ─────────────
export const getPerformance = async (req: any, res: Response) => {
  try {
    const c: any = await scoped(req, res); if (!c) return;
    const [subjects, doc] = await Promise.all([classSubjects(c.tenantId, c.section.classId, c.yearId), loadPerf(c.tenantId, c.yearId, c.section.id)]);
    const subjName = new Map<string, string>(subjects.map((s) => [s.id, s.name]));
    const students = c.students.map((s: any) => {
      const e = doc.students[s.id];
      return { id: s.id, name: s.name, roll: s.roll, admissionNo: s.admissionNo, filled: !!e?.values, updatedAt: e?.updatedAt || null, values: e?.values || null, change: e ? changeOf(e, subjName) : null };
    }).sort((a: any, b: any) => (a.roll || "").localeCompare(b.roll || "", undefined, { numeric: true }) || a.name.localeCompare(b.name));
    return res.json({ success: true, data: {
      section: c.section, subjects, skills: SKILLS, discipline: DISCIPLINE, levels: LEVELS, disciplineLevels: DISC_LEVELS, overallLevels: OVERALL,
      students, filled: students.filter((s: any) => s.filled).length,
      rules: { entry: "Pick a student, set the level for each subject of your class, the skills and the discipline items, add a remark, then save. The Founder sees the same card.", improvement: "Improvement compares the student's levels with the previous time you saved." },
    } });
  } catch (e: any) { console.error("TEACHER insights performance:", e?.message); return res.status(500).json({ success: false, message: "Could not load student performance" }); }
};
export const savePerformance = async (req: any, res: Response) => {
  try {
    const c: any = await scoped(req, res); if (!c) return;
    const studentId = String(req.body?.studentId || "");
    if (!(c.ids as string[]).includes(studentId)) return res.status(403).json({ success: false, message: "This student is not in your class" });
    const subjects = await classSubjects(c.tenantId, c.section.classId, c.yearId);
    const allowed = new Set(subjects.map((s) => s.id));
    const v = req.body?.values && typeof req.body.values === "object" ? req.body.values : {};
    const values: any = { overall: OVERALL.includes(v.overall) ? v.overall : "", subjects: {}, skills: {}, discipline: {}, remark: String(v.remark || "").trim().slice(0, 300) };
    for (const id of Object.keys(v.subjects || {})) if (allowed.has(id) && LEVELS.includes(v.subjects[id])) values.subjects[id] = v.subjects[id];
    for (const k of SKILLS) if (LEVELS.includes(v.skills?.[k])) values.skills[k] = v.skills[k];
    for (const k of DISCIPLINE) if (DISC_LEVELS.includes(v.discipline?.[k])) values.discipline[k] = v.discipline[k];
    const doc = await loadPerf(c.tenantId, c.yearId, c.section.id);
    const old = doc.students[studentId];
    const history: any[] = Array.isArray(old?.history) ? old.history.slice() : [];
    if (old?.values && JSON.stringify(old.values) !== JSON.stringify(values)) history.push({ at: old.updatedAt || null, values: old.values });
    doc.students[studentId] = { values, history: history.slice(-5), updatedAt: new Date().toISOString(), by: req.user?.userId || null };
    const key = `${c.yearId}:${c.section.id}`;
    const value = JSON.stringify({ students: doc.students });
    await prisma.systemSetting.upsert({
      where: { tenantId_module_key: { tenantId: c.tenantId, module: PERF_MODULE, key } },
      update: { value },
      create: { tenantId: c.tenantId, module: PERF_MODULE, key, value, type: "JSON", description: "Student performance (class teacher)" } as any,
    });
    return res.json({ success: true });
  } catch (e: any) { console.error("TEACHER insights performance save:", e?.message); return res.status(500).json({ success: false, message: "Could not save student performance" }); }
};
