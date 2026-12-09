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

const router = express.Router();
const base = [authMiddleware, allowRoles("PRINCIPAL", "ADMIN"), resolveTenant, resolveAcademicYear];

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
const fail = (res: any, e: any) => res.status(500).json({ success: false, message: e?.message || "Something went wrong" });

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
    const [today, month, dues] = await Promise.all([
      sum({ paymentDate: { gte: start, lt: end } }),
      sum({ paymentDate: { gte: monthStart, lt: end } }),
      prisma.studentFee.aggregate({ where: { tenantId, isDeleted: false, balanceAmount: { gt: 0 } }, _sum: { balanceAmount: true }, _count: { _all: true } }).catch(() => null),
    ]);
    return res.json({ success: true, data: {
      today: { amount: today._sum.amount || 0, receipts: today._count._all },
      month: { amount: month._sum.amount || 0, receipts: month._count._all },
      pending: { amount: (dues as any)?._sum?.balanceAmount || 0, count: (dues as any)?._count?._all || 0 },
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
    const updated = await prisma.leave.update({ where: { id: leave.id }, data: { status, approvedBy: req.user?.userId || null, approvedAt: new Date(), remarks: req.body?.remarks ? String(req.body.remarks) : leave.remarks } });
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
    const subjects = subjIds.length ? await prisma.subject.findMany({ where: { id: { in: subjIds } }, select: { id: true, name: true } }) : [];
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

export default router;
