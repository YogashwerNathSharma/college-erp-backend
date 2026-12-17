//////////////////////////////////////////////////////
// PRINCIPAL PORTAL API  (/api/principal/*)
// Allowed roles: PRINCIPAL (and ADMIN for preview).
// Every data endpoint is guarded by the SAME permission the tenant admin
// toggles on Settings -> Roles & Permissions (RolePermission table):
//   students   -> canViewStudents  (students.view)
//   attendance -> canViewAttendance (attendance.view)
//   fees       -> canViewFees      (fees.view)
//   results    -> canViewResults   (marks.view)
//   leaves     -> canViewLeave     (leave.view), approve -> canApproveLeave (leave.approve)
//////////////////////////////////////////////////////
import express from "express";
import prisma from "../../utils/prisma";
import { authMiddleware } from "../../middleware/auth.middleware";
import { resolveTenant } from "../../middleware/tenant.middleware";
import { resolveAcademicYear } from "../../middleware/academicYear.middleware";
import { allowRoles } from "../../middleware/role.middleware";
import { requirePermission } from "../../middleware/permission.middleware";
import { makeTenantGuard } from "./principal.guard";

const router = express.Router();
// Tenant isolation guard (see principal.guard.ts + principal.guard.test.ts)
const tenantGuard = makeTenantGuard(prisma as any);
const base = [authMiddleware, allowRoles("PRINCIPAL", "ADMIN"), resolveTenant, resolveAcademicYear, tenantGuard];

const ctx = (req: any) => ({
  tenantId: String(req.tenantId || req.user?.tenantId || ""),
  academicYearId: String(req.academicYearId || req.query.academicYearId || req.headers["x-academic-year-id"] || ""),
});
const dayRange = (d?: string) => {
  const start = d ? new Date(d) : new Date();
  start.setHours(0, 0, 0, 0);
  const end = new Date(start);
  end.setDate(end.getDate() + 1);
  return { start, end };
};
const fail = (res: any, e: any) => { console.error("[principal]", e); return res.status(500).json({ success: false, message: "Something went wrong" }); };

// ── OVERVIEW (dashboard counts) ─────────────────────────
router.get("/overview", ...base, async (req: any, res) => {
  try {
    const { tenantId, academicYearId } = ctx(req);
    const yearWhere = academicYearId ? { academicYearId } : {};
    const { start, end } = dayRange();
    const [students, teachers, classes, sections, attToday, pendingLeaves] = await Promise.all([
      prisma.enrollment.count({ where: { tenantId, isDeleted: false, ...yearWhere } }),
      prisma.teacher.count({ where: { tenantId, isDeleted: false, ...yearWhere } }),
      prisma.class.count({ where: { tenantId, ...yearWhere } }),
      prisma.section.count({ where: { tenantId, isActive: true, ...yearWhere } }),
      prisma.attendance.groupBy({ by: ["status"], where: { tenantId, isDeleted: false, date: { gte: start, lt: end }, ...yearWhere }, _count: { _all: true } }),
      prisma.leave.count({ where: { tenantId, isDeleted: false, status: "PENDING" } }),
    ]);
    const att: Record<string, number> = {};
    for (const r of attToday as any[]) att[r.status] = r._count._all;
    const sectionsWithClassTeacher = await prisma.section.count({ where: { tenantId, isActive: true, classTeacherId: { not: null }, ...yearWhere } });
    return res.json({ success: true, data: {
      students, teachers, classes, sections, sectionsWithClassTeacher, pendingLeaves,
      attendanceToday: { present: (att.PRESENT || 0) + (att.LATE || 0) + (att.HALF_DAY || 0), absent: att.ABSENT || 0, leave: att.LEAVE || 0, marked: Object.values(att).reduce((a, b) => a + b, 0) },
    } });
  } catch (e) { return fail(res, e); }
});

// ── CLASSES + SECTIONS (filters) ────────────────────────
router.get("/classes", ...base, async (req: any, res) => {
  try {
    const { tenantId, academicYearId } = ctx(req);
    const yearWhere = academicYearId ? { academicYearId } : {};
    const [classes, sections] = await Promise.all([
      prisma.class.findMany({ where: { tenantId, ...yearWhere }, select: { id: true, name: true }, orderBy: { name: "asc" } }),
      prisma.section.findMany({ where: { tenantId, isActive: true, ...yearWhere }, select: { id: true, name: true, classId: true, classTeacherId: true }, orderBy: { name: "asc" } }),
    ]);
    return res.json({ success: true, data: { classes, sections } });
  } catch (e) { return fail(res, e); }
});

// ── STUDENTS ────────────────────────────────────────────
router.get("/students", ...base, requirePermission("students.view"), async (req: any, res) => {
  try {
    const { tenantId, academicYearId } = ctx(req);
    const page = Math.max(1, Number(req.query.page) || 1);
    const limit = Math.min(100, Math.max(1, Number(req.query.limit) || 50));
    const search = String(req.query.search || "").trim();
    const where: any = { tenantId, isDeleted: false, ...(academicYearId ? { academicYearId } : {}) };
    if (req.query.classId) where.classId = String(req.query.classId);
    if (req.query.sectionId) where.sectionId = String(req.query.sectionId);
    if (search) where.student = { is: { OR: [
      { firstName: { contains: search, mode: "insensitive" } }, { lastName: { contains: search, mode: "insensitive" } },
      { admissionNo: { contains: search, mode: "insensitive" } }, { fatherName: { contains: search, mode: "insensitive" } },
    ] } };
    const [total, rows] = await Promise.all([
      prisma.enrollment.count({ where }),
      prisma.enrollment.findMany({
        where, skip: (page - 1) * limit, take: limit, orderBy: { createdAt: "asc" },
        select: { id: true, rollNumber: true, classId: true, sectionId: true,
          class: { select: { name: true } }, section: { select: { name: true } },
          student: { select: { id: true, firstName: true, lastName: true, admissionNo: true, gender: true, fatherName: true, fatherPhone: true, phone: true, status: true } } },
      }),
    ]);
    return res.json({ success: true, data: { rows, meta: { total, page, limit, totalPages: Math.ceil(total / limit) } } });
  } catch (e) { return fail(res, e); }
});

// ── TEACHERS (with class-teacher section) ───────────────
router.get("/teachers", ...base, async (req: any, res) => {
  try {
    const { tenantId, academicYearId } = ctx(req);
    const yearWhere = academicYearId ? { academicYearId } : {};
    const [teachers, sections] = await Promise.all([
      prisma.teacher.findMany({ where: { tenantId, isDeleted: false, ...yearWhere }, select: { id: true, name: true, email: true, phone: true, employeeId: true,
        classes: { where: { isDeleted: false }, select: { class: { select: { name: true } } } } }, orderBy: { name: "asc" } }),
      prisma.section.findMany({ where: { tenantId, isActive: true, classTeacherId: { not: null }, ...yearWhere }, select: { name: true, classTeacherId: true, class: { select: { name: true } } } }),
    ]);
    const ct = new Map<string, string>();
    for (const s of sections as any[]) ct.set(String(s.classTeacherId), `${s.class?.name || ""} - ${s.name}`);
    const rows = teachers.map((t: any) => ({ id: t.id, name: t.name, email: t.email, phone: t.phone, employeeId: t.employeeId,
      classes: (t.classes || []).map((c: any) => c.class?.name).filter(Boolean), classTeacherOf: ct.get(String(t.id)) || "" }));
    return res.json({ success: true, data: rows });
  } catch (e) { return fail(res, e); }
});

// ── ATTENDANCE (section-wise for one day) ───────────────
router.get("/attendance", ...base, requirePermission("attendance.view"), async (req: any, res) => {
  try {
    const { tenantId, academicYearId } = ctx(req);
    const yearWhere = academicYearId ? { academicYearId } : {};
    const { start, end } = dayRange(req.query.date ? String(req.query.date) : undefined);
    const [sections, strength, marks] = await Promise.all([
      prisma.section.findMany({ where: { tenantId, isActive: true, ...yearWhere }, select: { id: true, name: true, classTeacherId: true, class: { select: { name: true } } } }),
      prisma.enrollment.groupBy({ by: ["sectionId"], where: { tenantId, isDeleted: false, ...yearWhere }, _count: { _all: true } }),
      prisma.attendance.groupBy({ by: ["sectionId", "status"], where: { tenantId, isDeleted: false, date: { gte: start, lt: end }, ...yearWhere }, _count: { _all: true } }),
    ]);
    const total = new Map<string, number>();
    for (const r of strength as any[]) total.set(String(r.sectionId), r._count._all);
    const by = new Map<string, Record<string, number>>();
    for (const r of marks as any[]) { const k = String(r.sectionId); const o = by.get(k) || {}; o[r.status] = r._count._all; by.set(k, o); }
    const rows = (sections as any[]).map((s) => {
      const o = by.get(String(s.id)) || {};
      const present = (o.PRESENT || 0) + (o.LATE || 0) + (o.HALF_DAY || 0);
      const marked = Object.values(o).reduce((a, b) => a + b, 0);
      return { sectionId: s.id, label: `${s.class?.name || ""} - ${s.name}`, strength: total.get(String(s.id)) || 0, present, absent: o.ABSENT || 0, leave: o.LEAVE || 0, marked };
    }).sort((a, b) => a.label.localeCompare(b.label, undefined, { numeric: true }));
    return res.json({ success: true, data: rows });
  } catch (e) { return fail(res, e); }
});

// ── FEES (collection summary) ───────────────────────────
router.get("/fees", ...base, requirePermission("fees.view"), async (req: any, res) => {
  try {
    const { tenantId } = ctx(req);
    const { start, end } = dayRange();
    const monthStart = new Date(start.getFullYear(), start.getMonth(), 1);
    const sum = (where: any) => prisma.payment.aggregate({ where: { tenantId, isDeleted: false, ...where }, _sum: { amount: true }, _count: { _all: true } });
    const [today, month, dues, dueStudents] = await Promise.all([
      sum({ paymentDate: { gte: start, lt: end } }),
      sum({ paymentDate: { gte: monthStart, lt: end } }),
      prisma.studentFee.aggregate({ where: { tenantId, isDeleted: false, balanceAmount: { gt: 0 } }, _sum: { balanceAmount: true } }).catch(() => null),
      prisma.studentFee.groupBy({ by: ["enrollmentId"], where: { tenantId, isDeleted: false, balanceAmount: { gt: 0 } } }).catch(() => []),
    ]);
    return res.json({ success: true, data: {
      today: { amount: today._sum.amount || 0, receipts: today._count._all },
      month: { amount: month._sum.amount || 0, receipts: month._count._all },
      pending: { amount: (dues as any)?._sum?.balanceAmount || 0, count: (dueStudents as any[]).length },
    } });
  } catch (e) { return fail(res, e); }
});

// ── LEAVES (teachers + staff) ───────────────────────────
router.get("/leaves", ...base, requirePermission("leave.view"), async (req: any, res) => {
  try {
    const { tenantId } = ctx(req);
    const status = String(req.query.status || "PENDING").toUpperCase();
    const rows = await prisma.leave.findMany({
      where: { tenantId, isDeleted: false, ...(status !== "ALL" ? { status } : {}) },
      orderBy: { createdAt: "desc" }, take: 200,
      select: { id: true, leaveType: true, startDate: true, endDate: true, days: true, reason: true, status: true, remarks: true, createdAt: true,
        teacher: { select: { name: true } }, staff: { select: { firstName: true, lastName: true } } },
    });
    const data = rows.map((l: any) => ({ ...l, applicant: l.teacher?.name || `${l.staff?.firstName || ""} ${l.staff?.lastName || ""}`.trim() || "-", applicantType: l.teacher ? "Teacher" : "Staff" }));
    return res.json({ success: true, data });
  } catch (e) { return fail(res, e); }
});

router.put("/leaves/:id", ...base, requirePermission("leave.approve"), async (req: any, res) => {
  try {
    const { tenantId } = ctx(req);
    const status = String(req.body?.status || "").toUpperCase();
    if (!["APPROVED", "REJECTED"].includes(status)) return res.status(400).json({ success: false, message: "status must be APPROVED or REJECTED" });
    const leave = await prisma.leave.findFirst({ where: { id: String(req.params.id), tenantId, isDeleted: false } });
    if (!leave) return res.status(404).json({ success: false, message: "Leave not found" });
    if (leave.status !== "PENDING") return res.status(400).json({ success: false, message: `Leave already ${leave.status}` });
    const upd = await prisma.leave.updateMany({ where: { id: leave.id, tenantId, status: "PENDING" }, data: { status, approvedBy: req.user?.userId || null, approvedAt: new Date(), remarks: req.body?.remarks ? String(req.body.remarks) : leave.remarks } });
    if (!upd.count) return res.status(409).json({ success: false, message: "Leave already processed" });
    const updated = await prisma.leave.findFirst({ where: { id: leave.id, tenantId } });
    return res.json({ success: true, data: updated });
  } catch (e) { return fail(res, e); }
});

// ── EXAMS (for Results filter) ──────────────────────────
router.get("/exams", ...base, requirePermission("marks.view"), async (req: any, res) => {
  try {
    const { tenantId, academicYearId } = ctx(req);
    const where: any = { tenantId, isDeleted: false, ...(academicYearId ? { academicYearId } : {}) };
    if (req.query.classId) where.classId = String(req.query.classId);
    const exams = await prisma.exam.findMany({ where, select: { id: true, name: true, classId: true, sectionId: true, isPublished: true, startDate: true, sortOrder: true },
      orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }] });
    return res.json({ success: true, data: exams });
  } catch (e) { return fail(res, e); }
});

// ── RESULTS of one exam (computed from MarksEntry) ──────
// Pass rule: every subject >= passingMarks (default 33% of max); absent = fail.
router.get("/results", ...base, requirePermission("marks.view"), async (req: any, res) => {
  try {
    const { tenantId, academicYearId } = ctx(req);
    const examId = String(req.query.examId || "");
    if (!examId) return res.status(400).json({ success: false, message: "examId required" });
    const exam = await prisma.exam.findFirst({ where: { id: examId, tenantId, isDeleted: false }, select: { id: true, name: true, classId: true, academicYearId: true, isPublished: true } });
    if (!exam) return res.status(404).json({ success: false, message: "Exam not found" });
    const yearId = exam.academicYearId || academicYearId;

    const [examSubjects, marks, enrolls] = await Promise.all([
      prisma.examSubject.findMany({ where: { tenantId, examId, isDeleted: false }, select: { id: true, subjectId: true, maxMarks: true, passingMarks: true } }),
      prisma.marksEntry.findMany({ where: { tenantId, examId, isDeleted: false }, select: { studentId: true, subjectId: true, examSubjectId: true, marksObtained: true, isAbsent: true, status: true } }),
      prisma.enrollment.findMany({ where: { tenantId, classId: exam.classId, academicYearId: yearId, isDeleted: false, ...(req.query.sectionId ? { sectionId: String(req.query.sectionId) } : {}) },
        select: { studentId: true, sectionId: true, rollNumber: true, section: { select: { name: true } }, student: { select: { firstName: true, lastName: true, admissionNo: true } } } }),
    ]);

    const subjIds = [...new Set([...examSubjects.map((x: any) => String(x.subjectId)), ...marks.map((m: any) => String(m.subjectId))])];
    const subjects = subjIds.length ? await prisma.subject.findMany({ where: { id: { in: subjIds }, tenantId }, select: { id: true, name: true } }) : [];
    const subjName = new Map<string, string>();
    for (const x of subjects as any[]) subjName.set(String(x.id), String(x.name || ""));
    const cfg = new Map<string, { max: number; pass: number }>();
    for (const es of examSubjects as any[]) {
      const max = Number(es.maxMarks) || 100;
      cfg.set(String(es.subjectId), { max, pass: Number(es.passingMarks) || Math.ceil(max * 0.33) });
    }
    const subjCfg = (id: string) => cfg.get(id) || { max: 100, pass: 33 };

    const byStudent = new Map<string, Map<string, { m: number; absent: boolean }>>();
    for (const m of marks as any[]) {
      const sid = String(m.studentId); const map = byStudent.get(sid) || new Map(); byStudent.set(sid, map);
      map.set(String(m.subjectId), { m: Number(m.marksObtained) || 0, absent: !!m.isAbsent || (m.status && m.status !== "PRESENT") });
    }

    const subjStats = new Map<string, { sum: number; n: number; pass: number; high: number; highName: string }>();
    const students = (enrolls as any[]).map((e) => {
      const sid = String(e.studentId); const name = `${e.student?.firstName || ""} ${e.student?.lastName || ""}`.trim();
      const sm = byStudent.get(sid);
      if (!sm || !sm.size) return { studentId: sid, name, admissionNo: e.student?.admissionNo, rollNumber: e.rollNumber, section: e.section?.name || "", appeared: false, total: 0, max: 0, percentage: 0, result: "NOT_ENTERED", failedIn: [] as string[], rank: null as number | null };
      let total = 0, max = 0; const failedIn: string[] = [];
      for (const [subId, v] of sm) {
        const c = subjCfg(subId); total += v.absent ? 0 : v.m; max += c.max;
        const ok = !v.absent && v.m >= c.pass;
        if (!ok) failedIn.push(subjName.get(subId) || "Subject");
        const st = subjStats.get(subId) || { sum: 0, n: 0, pass: 0, high: -1, highName: "" };
        if (!v.absent) { st.sum += (v.m / c.max) * 100; st.n++; if (v.m > st.high) { st.high = v.m; st.highName = name; } }
        if (ok) st.pass++;
        subjStats.set(subId, st);
      }
      return { studentId: sid, name, admissionNo: e.student?.admissionNo, rollNumber: e.rollNumber, section: e.section?.name || "", appeared: true, total, max,
        percentage: max ? Math.round((total / max) * 1000) / 10 : 0, result: failedIn.length ? "FAIL" : "PASS", failedIn, rank: null as number | null };
    });

    const appeared = students.filter((x) => x.appeared).sort((a, b) => b.percentage - a.percentage);
    let rank = 0, prev = -1;
    appeared.forEach((x, i) => { if (x.percentage !== prev) { rank = i + 1; prev = x.percentage; } x.rank = rank; });
    const passed = appeared.filter((x) => x.result === "PASS").length;
    const subjectWise = [...subjStats.entries()].map(([id, st]) => ({
      subjectId: id, subject: subjName.get(id) || "Subject", maxMarks: subjCfg(id).max,
      average: st.n ? Math.round((st.sum / st.n) * 10) / 10 : 0, passCount: st.pass, appeared: st.n,
      passPercent: st.n ? Math.round((st.pass / st.n) * 1000) / 10 : 0, highest: st.high < 0 ? 0 : st.high, topper: st.highName,
    })).sort((a, b) => a.subject.localeCompare(b.subject));

    return res.json({ success: true, data: {
      exam: { id: exam.id, name: exam.name, isPublished: exam.isPublished },
      summary: { strength: students.length, appeared: appeared.length, notEntered: students.length - appeared.length, passed, failed: appeared.length - passed,
        passPercent: appeared.length ? Math.round((passed / appeared.length) * 1000) / 10 : 0,
        average: appeared.length ? Math.round((appeared.reduce((a, x) => a + x.percentage, 0) / appeared.length) * 10) / 10 : 0 },
      toppers: appeared.slice(0, 5),
      subjectWise,
      students: [...appeared, ...students.filter((x) => !x.appeared)],
    } });
  } catch (e) { return fail(res, e); }
});

// ── TRENDS (dashboard charts) ──────────────────────────
const lastDays = (n: number) => { const out: Date[] = []; const t = new Date(); t.setHours(0, 0, 0, 0); for (let i = n - 1; i >= 0; i--) { const d = new Date(t); d.setDate(d.getDate() - i); out.push(d); } return out; };
const dayKey = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

router.get("/attendance-trend", ...base, requirePermission("attendance.view"), async (req: any, res) => {
  try {
    const { tenantId, academicYearId } = ctx(req);
    const days = Math.min(30, Math.max(3, Number(req.query.days) || 7));
    const list = lastDays(days);
    const end = new Date(list[list.length - 1]); end.setDate(end.getDate() + 1);
    const rows = await prisma.attendance.groupBy({ by: ["date", "status"], where: { tenantId, isDeleted: false, date: { gte: list[0], lt: end }, ...(academicYearId ? { academicYearId } : {}) }, _count: { _all: true } });
    const m = new Map<string, { present: number; absent: number }>();
    for (const r of rows as any[]) {
      const k = dayKey(new Date(r.date)); const o = m.get(k) || { present: 0, absent: 0 };
      if (["PRESENT", "LATE", "HALF_DAY"].includes(r.status)) o.present += r._count._all; else if (r.status === "ABSENT") o.absent += r._count._all;
      m.set(k, o);
    }
    return res.json({ success: true, data: list.map((d) => { const o = m.get(dayKey(d)) || { present: 0, absent: 0 }; const t = o.present + o.absent; return { date: dayKey(d), label: d.toLocaleDateString("en-IN", { day: "2-digit", month: "short" }), ...o, percent: t ? Math.round((o.present / t) * 1000) / 10 : 0 }; }) });
  } catch (e) { return fail(res, e); }
});

router.get("/fees-trend", ...base, requirePermission("fees.view"), async (req: any, res) => {
  try {
    const { tenantId } = ctx(req);
    const days = Math.min(30, Math.max(3, Number(req.query.days) || 7));
    const list = lastDays(days);
    const end = new Date(list[list.length - 1]); end.setDate(end.getDate() + 1);
    const rows = await prisma.payment.findMany({ where: { tenantId, isDeleted: false, paymentDate: { gte: list[0], lt: end } }, select: { amount: true, paymentDate: true }, take: 20000 });
    const m = new Map<string, number>();
    for (const r of rows as any[]) { const k = dayKey(new Date(r.paymentDate)); m.set(k, (m.get(k) || 0) + (Number(r.amount) || 0)); }
    return res.json({ success: true, data: list.map((d) => ({ date: dayKey(d), label: d.toLocaleDateString("en-IN", { day: "2-digit", month: "short" }), amount: Math.round(m.get(dayKey(d)) || 0) })) });
  } catch (e) { return fail(res, e); }
});

// ── REPORTS ────────────────────────────────────────────
router.get("/reports/defaulters", ...base, requirePermission("fees.view"), async (req: any, res) => {
  try {
    const { tenantId } = ctx(req);
    const rows = await prisma.studentFee.findMany({
      where: { tenantId, isDeleted: false, balanceAmount: { gt: 0 }, dueDate: { lt: new Date() } },
      select: { balanceAmount: true, dueDate: true, enrollment: { select: { id: true, rollNumber: true, class: { select: { name: true } }, section: { select: { name: true } },
        student: { select: { firstName: true, lastName: true, admissionNo: true, fatherName: true, fatherPhone: true, phone: true } } } } },
      take: 20000,
    });
    const by = new Map<string, any>();
    for (const r of rows as any[]) {
      const e = r.enrollment; if (!e) continue;
      const o = by.get(e.id) || { name: `${e.student?.firstName || ""} ${e.student?.lastName || ""}`.trim(), admissionNo: e.student?.admissionNo || "", class: `${e.class?.name || ""} - ${e.section?.name || ""}`, father: e.student?.fatherName || "", phone: e.student?.fatherPhone || e.student?.phone || "", due: 0, oldest: r.dueDate, installments: 0 };
      o.due += Number(r.balanceAmount) || 0; o.installments++; if (r.dueDate < o.oldest) o.oldest = r.dueDate;
      by.set(e.id, o);
    }
    const data = [...by.values()].sort((a, b) => b.due - a.due);
    return res.json({ success: true, data: { total: data.reduce((a, x) => a + x.due, 0), count: data.length, rows: data.slice(0, 1000) } });
  } catch (e) { return fail(res, e); }
});

router.get("/reports/low-attendance", ...base, requirePermission("attendance.view"), async (req: any, res) => {
  try {
    const { tenantId, academicYearId } = ctx(req);
    const days = Math.min(120, Math.max(7, Number(req.query.days) || 30));
    const threshold = Math.min(100, Math.max(1, Number(req.query.threshold) || 75));
    const from = new Date(); from.setHours(0, 0, 0, 0); from.setDate(from.getDate() - days);
    const yearWhere = academicYearId ? { academicYearId } : {};
    const g = await prisma.attendance.groupBy({ by: ["studentId", "status"], where: { tenantId, isDeleted: false, date: { gte: from }, ...yearWhere }, _count: { _all: true } });
    const st = new Map<string, { p: number; t: number }>();
    for (const r of g as any[]) {
      if (!["PRESENT", "LATE", "HALF_DAY", "ABSENT"].includes(r.status)) continue; // leave is excused
      const o = st.get(String(r.studentId)) || { p: 0, t: 0 }; o.t += r._count._all; if (r.status !== "ABSENT") o.p += r._count._all; st.set(String(r.studentId), o);
    }
    const low = [...st.entries()].map(([id, v]) => ({ id, ...v, percent: v.t ? Math.round((v.p / v.t) * 1000) / 10 : 0 })).filter((x) => x.t >= 3 && x.percent < threshold);
    const ids = low.map((x) => x.id);
    const enr = ids.length ? await prisma.enrollment.findMany({ where: { tenantId, isDeleted: false, studentId: { in: ids }, ...yearWhere },
      select: { studentId: true, class: { select: { name: true } }, section: { select: { name: true } }, student: { select: { firstName: true, lastName: true, admissionNo: true, fatherPhone: true, phone: true } } } }) : [];
    const info = new Map<string, any>(); for (const e of enr as any[]) info.set(String(e.studentId), e);
    const rows = low.filter((x) => info.has(x.id)).map((x) => { const e = info.get(x.id); return { name: `${e.student?.firstName || ""} ${e.student?.lastName || ""}`.trim(), admissionNo: e.student?.admissionNo || "", class: `${e.class?.name || ""} - ${e.section?.name || ""}`, phone: e.student?.fatherPhone || e.student?.phone || "", present: x.p, total: x.t, percent: x.percent }; }).sort((a, b) => a.percent - b.percent);
    return res.json({ success: true, data: { days, threshold, count: rows.length, rows: rows.slice(0, 1000) } });
  } catch (e) { return fail(res, e); }
});

// ── EDIT STUDENT CONTACT (students.edit) — only phone / father name / father phone ──
router.put("/students/:enrollmentId", ...base, requirePermission("students.edit"), async (req: any, res) => {
  try {
    const { tenantId } = ctx(req);
    const clean = (v: any, max: number) => String(v ?? "").trim().slice(0, max);
    const phone = clean(req.body?.phone, 15), fatherPhone = clean(req.body?.fatherPhone, 15), fatherName = clean(req.body?.fatherName, 80);
    const badPhone = (p: string) => p !== "" && !/^[0-9+\-\s]{7,15}$/.test(p);
    if (badPhone(phone) || badPhone(fatherPhone)) return res.status(400).json({ success: false, message: "Enter a valid phone number" });
    if (!fatherName) return res.status(400).json({ success: false, message: "Father name is required" });
    if (!fatherPhone) return res.status(400).json({ success: false, message: "Father phone is required" });
    const enr = await prisma.enrollment.findFirst({ where: { id: String(req.params.enrollmentId), tenantId, isDeleted: false }, select: { studentId: true } });
    if (!enr) return res.status(404).json({ success: false, message: "Student not found" });
    const upd = await prisma.student.updateMany({ where: { id: String(enr.studentId), tenantId }, data: { fatherName, fatherPhone, phone: phone || null } as any });
    if (!upd.count) return res.status(404).json({ success: false, message: "Student not found" });
    return res.json({ success: true, data: { updated: true } });
  } catch (e) { return fail(res, e); }
});

// ── MARK ATTENDANCE (attendance.mark) ──────────────────
const ATT_STATUS = ["PRESENT", "ABSENT", "LATE", "HALF_DAY", "LEAVE"];
router.get("/attendance/section/:sectionId", ...base, requirePermission("attendance.view"), async (req: any, res) => {
  try {
    const { tenantId, academicYearId } = ctx(req);
    const sec: any = await prisma.section.findFirst({ where: { id: String(req.params.sectionId), tenantId }, select: { id: true, name: true, academicYearId: true, class: { select: { name: true } } } });
    if (!sec) return res.status(404).json({ success: false, message: "Section not found" });
    const yearId = String(academicYearId || sec.academicYearId);
    const { start, end } = dayRange(req.query.date ? String(req.query.date) : undefined);
    const [enr, marks] = await Promise.all([
      prisma.enrollment.findMany({ where: { tenantId, sectionId: sec.id, isDeleted: false, academicYearId: yearId }, orderBy: { rollNumber: "asc" }, select: { studentId: true, rollNumber: true, student: { select: { firstName: true, lastName: true, admissionNo: true } } } }),
      prisma.attendance.findMany({ where: { tenantId, sectionId: sec.id, isDeleted: false, date: { gte: start, lt: end } }, select: { studentId: true, status: true } }),
    ]);
    const st = new Map<string, string>(); for (const m of marks as any[]) st.set(String(m.studentId), String(m.status));
    const students = (enr as any[]).map((e) => ({ studentId: String(e.studentId), name: `${e.student?.firstName || ""} ${e.student?.lastName || ""}`.trim(), admissionNo: e.student?.admissionNo || "", rollNumber: e.rollNumber || "", status: st.get(String(e.studentId)) || "" }));
    return res.json({ success: true, data: { label: `${sec.class?.name || ""} - ${sec.name}`, alreadyMarked: students.some((s) => s.status), students } });
  } catch (e) { return fail(res, e); }
});

router.put("/attendance/mark", ...base, requirePermission("attendance.mark"), async (req: any, res) => {
  try {
    const { tenantId, academicYearId } = ctx(req);
    const records: any[] = Array.isArray(req.body?.records) ? req.body.records : [];
    if (!records.length || records.length > 300) return res.status(400).json({ success: false, message: "Invalid records" });
    const { start, end } = dayRange(req.body?.date ? String(req.body.date) : undefined);
    if (isNaN(start.getTime())) return res.status(400).json({ success: false, message: "Invalid date" });
    if (start.getTime() > Date.now()) return res.status(400).json({ success: false, message: "Cannot mark attendance for a future date" });
    const sec: any = await prisma.section.findFirst({ where: { id: String(req.body?.sectionId || ""), tenantId }, select: { id: true, classId: true, academicYearId: true } });
    if (!sec) return res.status(404).json({ success: false, message: "Section not found" });
    const yearId = String(academicYearId || sec.academicYearId);
    const clean = records.filter((r) => r && ATT_STATUS.includes(String(r.status))).map((r) => ({ studentId: String(r.studentId), status: String(r.status) }));
    const ids = clean.map((r) => r.studentId);
    const [enr, existing] = await Promise.all([
      prisma.enrollment.findMany({ where: { tenantId, sectionId: sec.id, isDeleted: false, academicYearId: yearId, studentId: { in: ids } }, select: { studentId: true } }),
      prisma.attendance.findMany({ where: { tenantId, sectionId: sec.id, isDeleted: false, date: { gte: start, lt: end }, studentId: { in: ids } }, select: { id: true, studentId: true } }),
    ]);
    const ok = new Set((enr as any[]).map((e) => String(e.studentId)));
    const ex = new Map<string, string>(); for (const e of existing as any[]) ex.set(String(e.studentId), String(e.id));
    const ops = clean.filter((r) => ok.has(r.studentId)).map((r) => ex.has(r.studentId)
      ? () => prisma.attendance.updateMany({ where: { id: ex.get(r.studentId)!, tenantId }, data: { status: r.status as any } })
      : () => prisma.attendance.create({ data: { tenantId, studentId: r.studentId, classId: String(sec.classId), sectionId: sec.id, academicYearId: yearId, date: start, status: r.status as any } as any }));
    for (let i = 0; i < ops.length; i += 25) await Promise.all(ops.slice(i, i + 25).map((f) => f()));
    return res.json({ success: true, data: { saved: ops.length, skipped: clean.length - ops.length } });
  } catch (e) { return fail(res, e); }
});

// ── TIMETABLE (timetable.view) ─────────────────────────
router.get("/timetable", ...base, requirePermission("timetable.view"), async (req: any, res) => {
  try {
    const { tenantId } = ctx(req);
    const sectionId = String(req.query.sectionId || "");
    if (!sectionId) return res.status(400).json({ success: false, message: "sectionId required" });
    const rows = await prisma.timetable.findMany({ where: { tenantId, sectionId, isDeleted: false }, orderBy: [{ period: "asc" }],
      select: { id: true, day: true, period: true, subject: { select: { name: true } }, teacher: { select: { name: true } } } });
    return res.json({ success: true, data: (rows as any[]).map((r) => ({ id: r.id, day: String(r.day), period: r.period, subject: r.subject?.name || "-", teacher: r.teacher?.name || "-" })) });
  } catch (e) { return fail(res, e); }
});

// ── SALARY (salary.view) ───────────────────────────────
router.get("/salary", ...base, requirePermission("salary.view"), async (req: any, res) => {
  try {
    const { tenantId } = ctx(req);
    const now = new Date();
    const month = Math.min(12, Math.max(1, Number(req.query.month) || now.getMonth() + 1));
    const year = Number(req.query.year) || now.getFullYear();
    const [t, s] = await Promise.all([
      prisma.teacherSalary.findMany({ where: { tenantId, isDeleted: false, month, year }, select: { id: true, basicSalary: true, totalAllowances: true, totalDeductions: true, netSalary: true, status: true, teacher: { select: { name: true } } }, take: 1000 }),
      prisma.payroll.findMany({ where: { tenantId, month, year }, select: { id: true, basicSalary: true, allowances: true, deductions: true, netSalary: true, status: true, staff: { select: { firstName: true, lastName: true } } }, take: 1000 }),
    ]);
    const rows = [
      ...(t as any[]).map((x) => ({ id: x.id, name: x.teacher?.name || "-", type: "Teacher", basic: x.basicSalary, allowances: x.totalAllowances, deductions: x.totalDeductions, net: x.netSalary, status: String(x.status) })),
      ...(s as any[]).map((x) => ({ id: x.id, name: `${x.staff?.firstName || ""} ${x.staff?.lastName || ""}`.trim() || "-", type: "Staff", basic: x.basicSalary, allowances: x.allowances, deductions: x.deductions, net: x.netSalary, status: String(x.status) })),
    ].sort((a, b) => a.name.localeCompare(b.name));
    const paid = rows.filter((r) => r.status === "PAID");
    return res.json({ success: true, data: { month, year, rows, summary: { count: rows.length, total: rows.reduce((a, r) => a + (Number(r.net) || 0), 0), paid: paid.reduce((a, r) => a + (Number(r.net) || 0), 0), paidCount: paid.length } } });
  } catch (e) { return fail(res, e); }
});

// ── INFO PAGES (read-only): transport / library / hostel / exams ──
const soon = () => { const d = new Date(); d.setDate(d.getDate() + 30); return d; };
const ymd = (d?: any) => (d ? new Date(d).toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" }) : "-");

router.get("/transport", ...base, async (req: any, res) => {
  try {
    const { tenantId } = ctx(req);
    const w = { tenantId, isDeleted: false };
    const [vehicles, routes, assign] = await Promise.all([
      prisma.vehicle.findMany({ where: w, orderBy: { vehicleNo: "asc" }, take: 300 }),
      prisma.route.findMany({ where: w, orderBy: { name: "asc" }, take: 300 }),
      prisma.transportAssignment.groupBy({ by: ["routeId"], where: { ...w, status: "ACTIVE" as any }, _count: { _all: true } }),
    ]);
    const cnt = new Map<string, number>(); for (const a of assign as any[]) cnt.set(String(a.routeId), a._count._all);
    const lim = soon();
    const exp = (v: any) => [["Insurance", v.insuranceExpiry], ["Fitness", v.fitnessExpiry], ["Permit", v.permitExpiry]].filter(([, d]: any) => d && new Date(d) <= lim).map(([n, d]: any) => `${n} ${new Date(d) < new Date() ? "expired" : "expires"} ${ymd(d)}`);
    const vRows = (vehicles as any[]).map((v) => ({ id: v.id, t: v.vehicleNo, s: `${String(v.type)} · Seats ${v.capacity} · Driver ${v.driverName}`, phone: v.driverPhone, r: String(v.status), warn: exp(v) }));
    const rRows = (routes as any[]).map((r) => ({ id: r.id, t: `${r.name} (${r.code})`, s: `${r.startLocation} → ${r.endLocation} · ${r.distance} km · ₹${r.monthlyFee}/month`, r: `${cnt.get(String(r.id)) || 0} students` }));
    const wRows = vRows.filter((v) => v.warn.length);
    const students = [...cnt.values()].reduce((a, x) => a + x, 0);
    return res.json({ success: true, data: {
      summary: [{ key: "vehicles", label: "Vehicles", value: vRows.length }, { key: "routes", label: "Routes", value: rRows.length }, { key: "students", label: "Students using bus", value: students }, { key: "warn", label: "Documents due (30d)", value: wRows.length }],
      lists: { vehicles: vRows, routes: rRows, students: rRows.filter((r) => !r.r.startsWith("0 ")), warn: wRows },
    } });
  } catch (e) { return fail(res, e); }
});

router.get("/library", ...base, async (req: any, res) => {
  try {
    const { tenantId } = ctx(req);
    const w = { tenantId, isDeleted: false };
    const [books, copies, members, issued] = await Promise.all([
      prisma.book.count({ where: w }),
      prisma.book.aggregate({ where: w, _sum: { totalCopies: true, availableCopies: true } }),
      prisma.libraryMember.count({ where: w }),
      prisma.bookIssue.findMany({ where: { ...w, status: "ISSUED" }, orderBy: { dueDate: "asc" }, take: 400,
        select: { id: true, issueDate: true, dueDate: true, fineAmount: true, book: { select: { title: true } }, member: { select: { name: true, class: true, membershipId: true, phone: true } } } }),
    ]);
    const now = new Date();
    const row = (x: any) => ({ id: x.id, t: x.book?.title || "-", s: `${x.member?.name || "-"}${x.member?.class ? " · " + x.member.class : ""} · issued ${ymd(x.issueDate)}`, phone: x.member?.phone || "", r: `Due ${ymd(x.dueDate)}`, warn: new Date(x.dueDate) < now ? ["Overdue"] : [] });
    const rows = (issued as any[]).map(row); const over = rows.filter((r) => r.warn.length);
    return res.json({ success: true, data: {
      summary: [{ key: "issued", label: "Books issued", value: rows.length }, { key: "overdue", label: "Overdue", value: over.length }, { key: "titles", label: "Titles", value: books }, { key: "members", label: "Members", value: members }],
      extra: { copies: (copies as any)._sum?.totalCopies || 0, available: (copies as any)._sum?.availableCopies || 0 },
      lists: { issued: rows, overdue: over, titles: [], members: [] },
    } });
  } catch (e) { return fail(res, e); }
});

router.get("/hostel", ...base, async (req: any, res) => {
  try {
    const { tenantId } = ctx(req);
    const w = { tenantId, isDeleted: false };
    const [hostels, rooms, allocs] = await Promise.all([
      prisma.hostel.findMany({ where: w, orderBy: { name: "asc" }, take: 100 }),
      prisma.hostelRoom.findMany({ where: { ...w, isActive: true }, select: { hostelId: true, capacity: true }, take: 5000 }),
      prisma.hostelAllocation.findMany({ where: { tenantId, status: "ACTIVE" as any }, take: 800, orderBy: { checkInDate: "desc" },
        select: { id: true, hostelId: true, checkInDate: true, student: { select: { firstName: true, lastName: true, admissionNo: true } }, hostel: { select: { name: true } }, room: { select: { roomNumber: true, floor: true } } } }),
    ]);
    const cap = new Map<string, number>(), occ = new Map<string, number>();
    for (const r of rooms as any[]) cap.set(String(r.hostelId), (cap.get(String(r.hostelId)) || 0) + (Number(r.capacity) || 0));
    for (const a of allocs as any[]) occ.set(String(a.hostelId), (occ.get(String(a.hostelId)) || 0) + 1);
    const hRows = (hostels as any[]).map((h) => ({ id: h.id, t: h.name, s: `${String(h.type)} · Warden ${h.wardenName || "-"}`, phone: h.wardenPhone || "", r: `${occ.get(String(h.id)) || 0}/${cap.get(String(h.id)) || 0} beds` }));
    const aRows = (allocs as any[]).map((a) => ({ id: a.id, t: `${a.student?.firstName || ""} ${a.student?.lastName || ""}`.trim(), s: `Adm ${a.student?.admissionNo || "-"} · ${a.hostel?.name || ""} · Room ${a.room?.roomNumber || "-"} (Floor ${a.room?.floor ?? "-"})`, r: `Since ${ymd(a.checkInDate)}` }));
    const totalCap = [...cap.values()].reduce((a, x) => a + x, 0);
    return res.json({ success: true, data: {
      summary: [{ key: "hostels", label: "Hostels", value: hRows.length }, { key: "students", label: "Students staying", value: aRows.length }, { key: "beds", label: "Total beds", value: totalCap }, { key: "vacant", label: "Vacant beds", value: Math.max(0, totalCap - aRows.length) }],
      lists: { hostels: hRows, students: aRows, beds: hRows, vacant: hRows.filter((h) => { const [o, c] = h.r.split(" ")[0].split("/").map(Number); return c > o; }) },
    } });
  } catch (e) { return fail(res, e); }
});

router.get("/exams-info", ...base, requirePermission("marks.view"), async (req: any, res) => {
  try {
    const { tenantId, academicYearId } = ctx(req);
    const exams: any[] = await prisma.exam.findMany({ where: { tenantId, isDeleted: false, ...(academicYearId ? { academicYearId } : {}) }, orderBy: [{ startDate: "asc" }], take: 300,
      select: { id: true, name: true, type: true, classId: true, startDate: true, endDate: true, isPublished: true } });
    const cls = await prisma.class.findMany({ where: { tenantId }, select: { id: true, name: true } });
    const cn = new Map<string, string>(); for (const c of cls as any[]) cn.set(String(c.id), c.name);
    const now = new Date(); now.setHours(0, 0, 0, 0);
    const row = (e: any) => ({ id: e.id, t: `${e.name}`, s: `${cn.get(String(e.classId)) || "-"} · ${e.startDate ? ymd(e.startDate) : "Date not set"}${e.endDate ? " – " + ymd(e.endDate) : ""}`, r: e.isPublished ? "Published" : "Unpublished" });
    const upcoming = exams.filter((e) => e.startDate && new Date(e.startDate) >= now);
    const ongoing = exams.filter((e) => e.startDate && new Date(e.startDate) < now && e.endDate && new Date(e.endDate) >= now);
    return res.json({ success: true, data: {
      summary: [{ key: "upcoming", label: "Upcoming exams", value: upcoming.length }, { key: "ongoing", label: "Ongoing", value: ongoing.length }, { key: "all", label: "All exams", value: exams.length }, { key: "pending", label: "Results unpublished", value: exams.filter((e) => !e.isPublished).length }],
      lists: { upcoming: upcoming.map(row), ongoing: ongoing.map(row), all: exams.map(row), pending: exams.filter((e) => !e.isPublished).map(row) },
    } });
  } catch (e) { return fail(res, e); }
});

router.get("/exam-schedule", ...base, requirePermission("marks.view"), async (req: any, res) => {
  try {
    const { tenantId } = ctx(req);
    const examId = String(req.query.examId || "");
    if (!examId) return res.status(400).json({ success: false, message: "examId required" });
    const rows: any[] = await prisma.examSchedule.findMany({ where: { tenantId, examId, isDeleted: false }, orderBy: { examDate: "asc" }, select: { id: true, examDate: true, startTime: true, endTime: true, subject: { select: { name: true } } } });
    return res.json({ success: true, data: rows.map((r) => ({ id: r.id, subject: r.subject?.name || "-", date: ymd(r.examDate), time: `${r.startTime} - ${r.endTime}` })) });
  } catch (e) { return fail(res, e); }
});

export default router;
