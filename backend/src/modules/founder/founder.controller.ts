import { Request, Response, NextFunction } from "express";
import prisma from "../../utils/prisma";
import { classSubjects, loadPerf, summarize, changeOf, SKILLS, DISCIPLINE } from "../teacher/studentPerformance.shared";
import { getEnquiryStats } from "../enquiry/enquiry.service";

/**
 * FOUNDER INSIGHTS  —  /api/founder/*
 *  admissions · finance (income, expenses, budget) · goals · parent feedback
 *
 * Rules
 *  - tenantId comes from the login token only; academicYearId from resolveAcademicYear (validated).
 *  - No schema change: expenses / budgets / goals are stored in SystemSetting (tenant + module + key).
 *  - Every number is calculated from real records; the rule is returned in `rules`.
 */
const READERS = new Set(["FOUNDER", "ADMIN", "TENANT_ADMIN"]);
const WRITERS = new Set(["FOUNDER", "ADMIN"]);
export const readGate = (req: Request, res: Response, next: NextFunction) => {
  if (!READERS.has(String((req.user as any)?.role || "").toUpperCase())) return res.status(403).json({ success: false, message: "Not allowed" });
  next();
};
export const writeGate = (req: Request, res: Response, next: NextFunction) => {
  if (!WRITERS.has(String((req.user as any)?.role || "").toUpperCase())) return res.status(403).json({ success: false, message: "Not allowed" });
  next();
};

export const CATEGORIES = ["Salaries", "Utilities", "Maintenance", "Transport", "Supplies", "Events", "Marketing", "Other"];
const M_EXP = "founder-expenses", M_BUDGET = "founder-budget", M_GOALS = "founder-goals";
const NONE = "000000000000000000000000";
const DAY = 86400000;
const r1 = (n: number) => Math.round(n * 10) / 10;
const pct = (a: number, b: number) => (b > 0 ? r1((a / b) * 100) : null);
const parse = (v?: string | null) => { try { return v ? JSON.parse(v) : null; } catch { return null; } };
const num = (v: any, max = 1e10) => { const x = Number(v); return Number.isFinite(x) && x >= 0 && x <= max ? x : null; };
const mkey = (d: Date) => `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;

const ctx = (req: any) => ({ tenantId: req.user?.tenantId as string, yearId: (req.academicYearId as string) || "" });

/** Period of the selected academic year (falls back to the last 12 months). */
const periodOf = async (tenantId: string, yearId: string) => {
  const ay: any = yearId ? await prisma.academicYear.findFirst({ where: { id: yearId, tenantId } }) : null;
  const now = new Date();
  let from = ay?.startDate ? new Date(ay.startDate) : new Date(now.getTime() - 365 * DAY);
  let to = ay?.endDate ? new Date(ay.endDate) : now;
  if (to > now) to = now;
  if (from > to) from = new Date(to.getTime() - 365 * DAY);
  const months: { key: string; label: string; from: Date; to: Date }[] = [];
  const c = new Date(Date.UTC(from.getUTCFullYear(), from.getUTCMonth(), 1));
  while (c <= to && months.length < 18) {
    const next = new Date(Date.UTC(c.getUTCFullYear(), c.getUTCMonth() + 1, 1));
    months.push({ key: mkey(c), label: c.toLocaleDateString("en-IN", { month: "short", timeZone: "UTC" }), from: new Date(c), to: next });
    c.setUTCMonth(c.getUTCMonth() + 1);
  }
  return { from, to, months };
};

const loadExpenses = async (tenantId: string) => {
  const rows = await prisma.systemSetting.findMany({ where: { tenantId, module: M_EXP }, select: { key: true, value: true }, take: 5000 });
  return rows.map((r: any) => ({ id: r.key, ...parse(r.value) })).filter((e: any) => e && e.date && typeof e.amount === "number");
};

// ───────────────────────── ADMISSIONS ─────────────────────────
export const getAdmissions = async (req: any, res: Response) => {
  try {
    const { tenantId, yearId } = ctx(req);
    if (!tenantId) return res.status(400).json({ success: false, message: "Tenant not found" });
    const ay = yearId || NONE;
    const p = await periodOf(tenantId, yearId);
    const [byClass, byStatus, students, classes, enquiryFunnel] = await Promise.all([
      prisma.enrollment.groupBy({ by: ["classId"], where: { tenantId, academicYearId: ay, isDeleted: false, status: "active" }, _count: { _all: true } } as any),
      prisma.enrollment.groupBy({ by: ["status"], where: { tenantId, academicYearId: ay, isDeleted: false }, _count: { _all: true } } as any),
      prisma.student.findMany({ where: { tenantId, isDeleted: false, createdAt: { gte: p.from, lte: p.to } }, select: { createdAt: true }, take: 20000 }),
      prisma.class.findMany({ where: { tenantId }, select: { id: true, name: true } }),
      getEnquiryStats(tenantId, yearId || undefined).catch(() => null),
    ]);
    const cn = new Map<string, string>(classes.map((c: any) => [c.id, c.name]));
    const classRows = (byClass as any[]).map((r) => ({ classId: r.classId, name: cn.get(r.classId) || "Class", students: r._count?._all || 0 }))
      .sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }));
    const active = classRows.reduce((s, c) => s + c.students, 0);
    const withdrawn = (byStatus as any[]).filter((s) => String(s.status).toLowerCase() !== "active").reduce((t, s) => t + (s._count?._all || 0), 0);
    const mm = new Map<string, number>();
    for (const s of students as any[]) { const k = mkey(new Date(s.createdAt)); mm.set(k, (mm.get(k) || 0) + 1); }
    const months = p.months.map((m) => ({ label: m.label, admissions: mm.get(m.key) || 0 }));
    return res.json({ success: true, data: {
      activeStudents: active, newAdmissions: (students as any[]).length, withdrawals: withdrawn,
      withdrawalPercent: pct(withdrawn, active + withdrawn), months, classes: classRows,
      statuses: (byStatus as any[]).map((s) => ({ status: s.status, count: s._count?._all || 0 })),
      rules: {
        newAdmissions: "New admissions = students whose record was created inside this academic year's dates.",
        withdrawals: "Withdrawals = enrollments of this year whose status is not 'active'. Withdrawal % = withdrawals ÷ (active + withdrawals).",
        classes: "Class-wise strength = active enrollments of the selected academic year.",
      enquiryFunnel: enquiryFunnel ? { counts: enquiryFunnel.counts, total: enquiryFunnel.total, conversionRate: enquiryFunnel.conversionRate } : null,
        enquiryFunnel: "Enquiry -> admission conversion % = ADMITTED ÷ (ADMITTED + LOST) enquiries, from the Enquiry module. Null until the Enquiry module has decided (admitted/lost) enquiries.",
        notAvailable: "Seat utilization needs class-capacity data, which this system does not store.",
      },
    } });
  } catch (e: any) { console.error("FOUNDER admissions:", e?.message); return res.status(500).json({ success: false, message: "Could not load admissions" }); }
};

// ───────────────────────── PARENT FEEDBACK ─────────────────────────
export const getFeedback = async (req: any, res: Response) => {
  try {
    const { tenantId, yearId } = ctx(req);
    if (!tenantId) return res.status(400).json({ success: false, message: "Tenant not found" });
    const where: any = { tenantId, isDeleted: false, academicYearId: yearId || NONE };
    const [byStatus, recent, active] = await Promise.all([
      prisma.complaint.groupBy({ by: ["status"], where, _count: { _all: true } } as any),
      prisma.complaint.findMany({ where: { ...where, status: { in: ["OPEN", "IN_PROGRESS"] } }, orderBy: { createdAt: "asc" }, take: 8, select: { id: true, title: true, status: true, raisedBy: true, createdAt: true } }),
      prisma.enrollment.count({ where: { tenantId, academicYearId: yearId || NONE, isDeleted: false, status: "active" } }),
    ]);
    const st: Record<string, number> = {};
    let total = 0;
    for (const s of byStatus as any[]) { st[s.status] = s._count?._all || 0; total += s._count?._all || 0; }
    const resolved = (st.RESOLVED || 0) + (st.CLOSED || 0);
    const now = Date.now();
    return res.json({ success: true, data: {
      total, open: st.OPEN || 0, inProgress: st.IN_PROGRESS || 0, resolved, resolutionPercent: pct(resolved, total), activeStudents: active,
      oldestOpen: (recent as any[]).map((c) => ({ id: c.id, title: c.title, status: c.status, raisedBy: c.raisedBy, days: Math.floor((now - new Date(c.createdAt).getTime()) / DAY) })),
      rules: {
        complaints: "Complaints raised by parents/teachers in this academic year. Resolution % = (Resolved + Closed) ÷ all.",
        notAvailable: "Feedback ratings, student retention and communication effectiveness are not stored in this system.",
      },
    } });
  } catch (e: any) { console.error("FOUNDER feedback:", e?.message); return res.status(500).json({ success: false, message: "Could not load feedback" }); }
};

// ───────────────────────── FINANCE ─────────────────────────
export const getFinance = async (req: any, res: Response) => {
  try {
    const { tenantId, yearId } = ctx(req);
    if (!tenantId) return res.status(400).json({ success: false, message: "Tenant not found" });
    const p = await periodOf(tenantId, yearId);
    const [monthIncome, expenses, budgetRow] = await Promise.all([
      Promise.all(p.months.map((m) => prisma.payment.aggregate({ where: { tenantId, isDeleted: false, paymentDate: { gte: m.from < p.from ? p.from : m.from, lt: m.to > p.to ? new Date(p.to.getTime() + 1) : m.to } }, _sum: { amount: true } }))),
      loadExpenses(tenantId),
      prisma.systemSetting.findFirst({ where: { tenantId, module: M_BUDGET, key: yearId || "none" }, select: { value: true } }),
    ]);
    const inYear = expenses.filter((e: any) => { const d = new Date(e.date); return d >= p.from && d <= new Date(p.to.getTime() + DAY); });
    const em = new Map<string, number>(), ec = new Map<string, number>();
    for (const e of inYear as any[]) { em.set(mkey(new Date(e.date)), (em.get(mkey(new Date(e.date))) || 0) + e.amount); ec.set(e.category, (ec.get(e.category) || 0) + e.amount); }
    const budgets: Record<string, number> = parse(budgetRow?.value) || {};
    const months = p.months.map((m, i) => ({ label: m.label, income: Math.round((monthIncome[i] as any)?._sum?.amount || 0), expense: Math.round(em.get(m.key) || 0) }));
    const income = months.reduce((s, m) => s + m.income, 0);
    const spent = months.reduce((s, m) => s + m.expense, 0);
    const byCategory = CATEGORIES.map((c) => ({ category: c, spent: Math.round(ec.get(c) || 0), budget: Math.round(budgets[c] || 0) }));
    const budgetTotal = byCategory.reduce((s, c) => s + c.budget, 0);
    return res.json({ success: true, data: {
      period: { from: p.from, to: p.to }, income, expenses: spent, surplus: income - spent, months, byCategory, budgetTotal,
      budgetUsedPercent: pct(spent, budgetTotal), categories: CATEGORIES, budgets,
      recent: (inYear as any[]).sort((a, b) => +new Date(b.date) - +new Date(a.date)).slice(0, 25),
      rules: {
        income: "Income = fee payments received (not deleted) inside the academic year's dates.",
        expenses: "Expenses = entries recorded in this portal (Add expense). Salaries are included only if you enter them here.",
        surplus: "Net operating surplus = Income − Expenses.",
        budget: "Budget vs actual compares the budget you set for each category with the expenses recorded in that category.",
      },
    } });
  } catch (e: any) { console.error("FOUNDER finance:", e?.message); return res.status(500).json({ success: false, message: "Could not load finance" }); }
};

export const addExpense = async (req: any, res: Response) => {
  try {
    const { tenantId } = ctx(req);
    const b = req.body || {};
    const amount = num(b.amount, 1e9);
    const date = new Date(b.date);
    if (!tenantId || !amount || amount <= 0) return res.status(400).json({ success: false, message: "Enter a valid amount" });
    if (Number.isNaN(date.getTime())) return res.status(400).json({ success: false, message: "Enter a valid date" });
    if (!CATEGORIES.includes(String(b.category))) return res.status(400).json({ success: false, message: "Choose a category" });
    const key = `exp-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    const value = JSON.stringify({ date: date.toISOString(), category: String(b.category), amount, note: String(b.note || "").slice(0, 200), by: req.user?.userId || null });
    await prisma.systemSetting.create({ data: { tenantId, module: M_EXP, key, value, type: "JSON", description: "Founder expense entry" } as any });
    return res.json({ success: true });
  } catch (e: any) { return res.status(500).json({ success: false, message: e?.message || "Could not save" }); }
};
export const deleteExpense = async (req: any, res: Response) => {
  try {
    const { tenantId } = ctx(req);
    const id = String(req.params.id || "");
    if (!tenantId || !/^exp-[a-z0-9-]+$/i.test(id)) return res.status(400).json({ success: false, message: "Invalid expense" });
    await prisma.systemSetting.deleteMany({ where: { tenantId, module: M_EXP, key: id } });
    return res.json({ success: true });
  } catch (e: any) { return res.status(500).json({ success: false, message: e?.message || "Could not delete" }); }
};
export const saveBudget = async (req: any, res: Response) => {
  try {
    const { tenantId, yearId } = ctx(req);
    if (!tenantId || !yearId) return res.status(400).json({ success: false, message: "Select an academic year" });
    const clean: Record<string, number> = {};
    for (const c of CATEGORIES) { const v = num(req.body?.budgets?.[c], 1e10); if (v !== null && v > 0) clean[c] = v; }
    await prisma.systemSetting.upsert({
      where: { tenantId_module_key: { tenantId, module: M_BUDGET, key: yearId } },
      update: { value: JSON.stringify(clean) },
      create: { tenantId, module: M_BUDGET, key: yearId, value: JSON.stringify(clean), type: "JSON", description: "Founder budget" } as any,
    });
    return res.json({ success: true });
  } catch (e: any) { return res.status(500).json({ success: false, message: e?.message || "Could not save budget" }); }
};

// ───────────────────────── GOALS ─────────────────────────
export const getGoals = async (req: any, res: Response) => {
  try {
    const { tenantId, yearId } = ctx(req);
    if (!tenantId) return res.status(400).json({ success: false, message: "Tenant not found" });
    const p = await periodOf(tenantId, yearId);
    const [row, students, pay, expenses] = await Promise.all([
      prisma.systemSetting.findFirst({ where: { tenantId, module: M_GOALS, key: yearId || "none" }, select: { value: true } }),
      prisma.enrollment.count({ where: { tenantId, academicYearId: yearId || NONE, isDeleted: false, status: "active" } }),
      prisma.payment.aggregate({ where: { tenantId, isDeleted: false, paymentDate: { gte: p.from, lte: p.to } }, _sum: { amount: true } }),
      loadExpenses(tenantId),
    ]);
    const g = parse(row?.value) || {};
    const spent = (expenses as any[]).filter((e) => { const d = new Date(e.date); return d >= p.from && d <= new Date(p.to.getTime() + DAY); }).reduce((s, e) => s + e.amount, 0);
    const actual = { students, revenue: Math.round(pay._sum?.amount || 0), expenses: Math.round(spent) };
    return res.json({ success: true, data: {
      goals: { students: g.students || 0, revenue: g.revenue || 0, expenses: g.expenses || 0 }, actual,
      progress: { students: pct(actual.students, g.students || 0), revenue: pct(actual.revenue, g.revenue || 0), expenses: pct(actual.expenses, g.expenses || 0) },
      rules: { students: "Student goal vs active enrollments of this year.", revenue: "Revenue goal vs fee payments received in the academic year.", expenses: "Expense limit vs expenses recorded in this portal. Lower is better." },
    } });
  } catch (e: any) { console.error("FOUNDER goals:", e?.message); return res.status(500).json({ success: false, message: "Could not load goals" }); }
};
export const saveGoals = async (req: any, res: Response) => {
  try {
    const { tenantId, yearId } = ctx(req);
    if (!tenantId || !yearId) return res.status(400).json({ success: false, message: "Select an academic year" });
    const b = req.body || {};
    const value = JSON.stringify({ students: num(b.students, 1e7) || 0, revenue: num(b.revenue, 1e11) || 0, expenses: num(b.expenses, 1e11) || 0 });
    await prisma.systemSetting.upsert({
      where: { tenantId_module_key: { tenantId, module: M_GOALS, key: yearId } },
      update: { value },
      create: { tenantId, module: M_GOALS, key: yearId, value, type: "JSON", description: "Founder goals" } as any,
    });
    return res.json({ success: true });
  } catch (e: any) { return res.status(500).json({ success: false, message: e?.message || "Could not save goals" }); }
};

// ───────────────────────── CLASS STATUS (read-only) ─────────────────────────
// Current status of one class: attendance, marks, weak / smart students, plus the performance card the
// CLASS TEACHER fills in the Teacher Portal (subjects of that class, skills, discipline, remark).
const PRES = new Set(["PRESENT", "LATE", "HALF_DAY"]);
const OIDX = /^[a-fA-F0-9]{24}$/;
export const getClassStatus = async (req: any, res: Response) => {
  try {
    const { tenantId, yearId } = ctx(req);
    if (!tenantId) return res.status(400).json({ success: false, message: "Tenant not found" });
    const ay = yearId || NONE;
    const secs: any[] = await prisma.section.findMany({ where: { tenantId, academicYearId: ay, isActive: true } as any, select: { id: true, name: true, classId: true, classTeacherId: true } });
    const cls: any[] = await prisma.class.findMany({ where: { tenantId }, select: { id: true, name: true } });
    const cn = new Map<string, string>(cls.map((c) => [c.id, c.name]));
    const sections = secs.map((s) => ({ id: s.id, classId: s.classId, label: [cn.get(s.classId), s.name].filter(Boolean).join(" - ") }))
      .sort((a, b) => a.label.localeCompare(b.label, undefined, { numeric: true }));
    const want = String(req.query.sectionId || "");
    const sec = want ? (OIDX.test(want) ? secs.find((s) => s.id === want) : null) : secs.find((s) => s.id === sections[0]?.id);
    if (!sec) return res.json({ success: true, data: { sections, selected: null } });
    const label = sections.find((s) => s.id === sec.id)?.label || "";
    const teacher: any = sec.classTeacherId ? await prisma.teacher.findFirst({ where: { id: sec.classTeacherId, tenantId }, select: { name: true } }) : null;

    const enr: any[] = await prisma.enrollment.findMany({ where: { tenantId, academicYearId: ay, sectionId: sec.id, isDeleted: false, status: "active" }, select: { studentId: true, rollNumber: true }, take: 500 });
    const ids: string[] = enr.map((e) => e.studentId);
    const stu: any[] = ids.length ? await prisma.student.findMany({ where: { tenantId, id: { in: ids } }, select: { id: true, firstName: true, lastName: true, admissionNo: true } }) : [];
    const sm = new Map<string, any>(stu.map((s) => [s.id, s]));
    const roll = new Map<string, string>(enr.map((e) => [e.studentId, e.rollNumber || ""]));
    const nm = (a?: string, b?: string) => (a && b && a.toLowerCase() === b.toLowerCase() ? a : `${a || ""} ${b || ""}`.trim());

    const exams: any[] = await prisma.exam.findMany({ where: { tenantId, academicYearId: ay, classId: sec.classId, isPublished: true, isDeleted: false }, select: { id: true } });
    const exIds = exams.map((e) => e.id);
    const [attRows, resRows, subjects, doc]: any[] = await Promise.all([
      ids.length ? (prisma.attendance as any).groupBy({ by: ["studentId", "status"], where: { tenantId, academicYearId: ay, sectionId: sec.id, isDeleted: false, studentId: { in: ids } }, _count: { _all: true } }) : [],
      ids.length && exIds.length ? (prisma.resultSummary as any).groupBy({ by: ["studentId", "status"], where: { tenantId, isDeleted: false, examId: { in: exIds }, studentId: { in: ids } }, _count: { _all: true }, _avg: { percentage: true } }) : [],
      classSubjects(tenantId, sec.classId, ay),
      loadPerf(tenantId, ay, sec.id),
    ]);
    const att = new Map<string, { p: number; t: number; a: number }>();
    for (const r of attRows) { const x = att.get(r.studentId) || { p: 0, t: 0, a: 0 }; const n = r._count?._all || 0; if (r.status !== "HOLIDAY") { x.t += n; if (PRES.has(r.status)) x.p += n; else if (r.status === "ABSENT") x.a += n; } att.set(r.studentId, x); }
    const rs = new Map<string, { n: number; sum: number; fails: number }>();
    for (const r of resRows) { const x = rs.get(r.studentId) || { n: 0, sum: 0, fails: 0 }; const n = r._count?._all || 0; x.n += n; x.sum += (r._avg?.percentage || 0) * n; if (r.status === "FAIL") x.fails += n; rs.set(r.studentId, x); }

    const students = ids.map((id) => {
      const a = att.get(id), r = rs.get(id);
      return { id, name: nm(sm.get(id)?.firstName, sm.get(id)?.lastName) || "Unknown", admissionNo: sm.get(id)?.admissionNo || "", roll: roll.get(id) || "",
        attendancePercent: a && a.t ? r1((a.p / a.t) * 100) : null, absentDays: a?.a || 0, avgPercent: r && r.n ? r1(r.sum / r.n) : null, failedExams: r?.fails || 0 };
    }).sort((x, y) => (x.roll || "").localeCompare(y.roll || "", undefined, { numeric: true }) || x.name.localeCompare(y.name));

    const needs = students.map((s) => {
      const why: string[] = [];
      if (s.attendancePercent !== null && s.attendancePercent < 75) why.push(`Attendance ${s.attendancePercent}%`);
      if (s.avgPercent !== null && s.avgPercent < 40) why.push(`Average marks ${s.avgPercent}%`);
      if (s.failedExams > 0) why.push(`Failed ${s.failedExams} exam${s.failedExams > 1 ? "s" : ""}`);
      return { ...s, why };
    }).filter((s) => s.why.length).sort((a, b) => b.why.length - a.why.length || (a.avgPercent ?? 101) - (b.avgPercent ?? 101));
    const smart = students.filter((s) => s.avgPercent !== null).sort((a, b) => (b.avgPercent as number) - (a.avgPercent as number)).slice(0, 5);

    const sum = summarize(doc, students.map((s) => ({ id: s.id, name: s.name })), subjects);
    const subjName = new Map<string, string>(subjects.map((s: any) => [s.id, s.name]));
    const cards: Record<string, any> = {};
    for (const s of students) { const e = doc.students[s.id]; if (e?.values) cards[s.id] = { values: e.values, updatedAt: e.updatedAt || null, change: changeOf(e, subjName) }; }

    const attVals = students.map((s) => s.attendancePercent).filter((v) => v !== null) as number[];
    const resAll = Array.from(rs.values()).reduce((t, x) => ({ n: t.n + x.n, sum: t.sum + x.sum }), { n: 0, sum: 0 });
    return res.json({ success: true, data: {
      sections, selected: { id: sec.id, label, classTeacher: teacher?.name || null },
      summary: { students: students.length, classAttendance: attVals.length ? r1(attVals.reduce((a, b) => a + b, 0) / attVals.length) : null, classAverage: resAll.n ? r1(resAll.sum / resAll.n) : null, publishedExams: exams.length, needAttention: needs.length },
      needsAttention: needs.slice(0, 15), needsAttentionTotal: needs.length, smart, students,
      perf: { subjects, skills: SKILLS, discipline: DISCIPLINE, entered: sum.entered, weakBy: sum.weakBy, disciplineConcerns: sum.disciplineConcerns, overall: sum.overall, improved: sum.improved, declined: sum.declined, same: sum.same, cards },
      rules: {
        attendance: "Attendance % = (Present + Late + Half-day) ÷ marked days this academic year; holidays ignored.",
        marks: "Average % = average result % over PUBLISHED exams of this class this year.",
        weak: "Needs attention = attendance below 75%, or average marks below 40%, or any failed exam.",
        smart: "Smart students = the 5 highest average marks.",
        performance: "Subjects, skills, discipline and remarks are entered by the class teacher in the Teacher Portal (Class Insights → Student performance). The subjects are the ones set for this class. Improvement compares with the previous save. Nothing here changes report cards.",
      },
    } });
  } catch (e: any) { console.error("FOUNDER class status:", e?.message); return res.status(500).json({ success: false, message: "Could not load class status" }); }
};
