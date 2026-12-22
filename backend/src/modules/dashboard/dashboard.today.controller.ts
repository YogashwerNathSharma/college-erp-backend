import { Request, Response } from "express";
import prisma from "../../utils/prisma";

/**
 * TODAY DASHBOARD — one call for the action-first dashboard.
 * Everything is real data, scoped to tenant + selected academic year.
 * GET /api/dashboard/today
 */
const nameOf = (fn?: string | null, ln?: string | null) => {
  const a = fn ?? "";
  const b = ln ?? "";
  return a && b && a.toLowerCase() === b.toLowerCase() ? a : `${a} ${b}`.trim();
};

const IST = 5.5 * 60 * 60 * 1000;
const istMidnight = (offsetDays = 0) => {
  const d = new Date(Date.now() + IST);
  d.setUTCHours(0, 0, 0, 0);
  return new Date(d.getTime() - IST + offsetDays * 86400000);
};

// Run one query safely: an orphan/bad record in one query must never kill the whole dashboard.
const safe = async <T,>(label: string, p: Promise<T>, fallback: T, warnings: string[]): Promise<T> => {
  const t0 = Date.now();
  try {
    return await p;
  } catch (e: any) {
    console.warn(`TODAY DASHBOARD [${label}] failed:`, e?.message?.split("\n").slice(-1)[0] || e);
    warnings.push(label);
    return fallback;
  } finally {
    // per-query time (not sent to client: JSON ignores non-index array props)
    ((warnings as any).__ms ||= {})[label] = Date.now() - t0;
  }
};

// ⚡ Short cache: auto-refresh / multiple tabs / quick reloads reuse one result for 20s.
// "Refresh" button sends ?fresh=1 to bypass it. Same tenant+year only — no data leaks.
const CACHE_MS = 60_000;          // fresh window (matches 60s auto-refresh)
const STALE_MS = 5 * 60_000;      // serve instantly up to 5 min old, refresh in background
const orphanWarnedAt = new Map<string, number>();
const cache = new Map<string, { at: number; body: any }>();
const inflight = new Map<string, Promise<any>>();

const APPROVAL_ROLES = new Set(["ADMIN", "TENANT_ADMIN", "PRINCIPAL", "FOUNDER"]);
// Phase 4: tasks flagged adminOnly (pending approvals) are removed for roles that may not see them.
const forRole = (body: any, role: string) => {
  if (APPROVAL_ROLES.has(String(role || "").toUpperCase()) || !body?.data?.tasks) return body;
  return { ...body, data: { ...body.data, tasks: body.data.tasks.filter((t: any) => !t.adminOnly) } };
};

export const getTodayDashboard = async (req: Request, res: Response) => {
  const { tenantId } = (req.user as any) || {};
  const role = String(((req.user as any) || {}).role || "");
  if (!tenantId) return res.status(400).json({ success: false, message: "Tenant not found" });
  const academicYearId: string | undefined = (req as any).academicYearId || (req.query.academicYearId as string) || undefined;
  const key = `${tenantId}|${academicYearId || "-"}`;
  const fresh = req.query.fresh === "1";
  const hit = cache.get(key);
  const refresh = () => {
    let p = inflight.get(key);
    if (!p) {
      p = buildTodayDashboard(tenantId, academicYearId)
        .then((body) => { cache.set(key, { at: Date.now(), body }); return body; })
        .finally(() => inflight.delete(key));
      inflight.set(key, p);
    }
    return p;
  };
  if (!fresh && hit) {
    const age = Date.now() - hit.at;
    if (age < CACHE_MS) return res.json(forRole(hit.body, role));
    if (age < STALE_MS) { refresh().catch(() => {}); return res.json(forRole(hit.body, role)); } // instant + background update
  }
  try {
    let p = inflight.get(key);
    if (!p || fresh) {
      p = buildTodayDashboard(tenantId, academicYearId).finally(() => inflight.delete(key));
      inflight.set(key, p);
    }
    const body = await p;
    cache.set(key, { at: Date.now(), body });
    if (cache.size > 500) cache.delete(cache.keys().next().value as string);
    return res.json(forRole(body, role));
  } catch (err: any) {
    console.error("TODAY DASHBOARD ERROR:", err);
    return res.status(500).json({ success: false, message: "Dashboard failed", error: err.message });
  }
};

const buildTodayDashboard = async (tenantId: string, academicYearId?: string) => {
  {

    const today = istMidnight(0);
    const tomorrow = istMidnight(1);
    const weekStart = istMidnight(-6);
    // 1st of the current month, IST midnight
    const nowI = new Date(Date.now() + IST);
    const monthStart = new Date(Date.UTC(nowI.getUTCFullYear(), nowI.getUTCMonth(), 1) - IST);
    const ay = academicYearId ? { academicYearId } : {};
    const enrWhere: any = { tenantId, isDeleted: false, status: "active", ...ay };
    const warnings: string[] = [];

    // NOTE: no nested required relations (section.class, enrollment.class, ...) are selected here.
    // In MongoDB a dangling classId/sectionId makes Prisma throw "Field class is required to return data, got null".
    // We fetch flat ids and resolve names through maps instead.
    const [enrollments, teachers, classes, classList, sections, todayPaymentsRaw, weekPayments, dueFeesAll, attendanceToday, allStudents, pendingLeaves, monthAgg] =
      await Promise.all([
        safe("enrollments", prisma.enrollment.findMany({ where: enrWhere, select: { id: true, studentId: true, classId: true, sectionId: true, createdAt: true } }), [] as any[], warnings),
        safe("teachers", prisma.teacher.count({ where: { tenantId, isDeleted: false } }), 0, warnings),
        safe("classes", prisma.class.count({ where: { tenantId, isDeleted: false, ...ay } }), 0, warnings),
        safe("classList", prisma.class.findMany({ where: { tenantId }, select: { id: true, name: true } }), [] as any[], warnings),
        safe("sections", prisma.section.findMany({ where: { tenantId, ...ay } as any, select: { id: true, name: true, classId: true, isDeleted: true } }), [] as any[], warnings),
        safe("todayPayments", prisma.payment.findMany({
          where: { tenantId, isDeleted: false, paymentDate: { gte: today, lt: tomorrow } },
          orderBy: { paymentDate: "desc" },
          select: { id: true, amount: true, method: true, receiptNo: true, paymentDate: true, studentFeeId: true },
        }), [] as any[], warnings),
        safe("weekPayments", prisma.payment.findMany({
          where: { tenantId, isDeleted: false, paymentDate: { gte: weekStart, lt: tomorrow } },
          select: { amount: true, paymentDate: true },
        }), [] as any[], warnings),
        safe("dueFees", prisma.studentFee.findMany({
          where: { tenantId, isDeleted: false, balanceAmount: { gt: 0 } } as any,
          select: { enrollmentId: true, balanceAmount: true, dueDate: true },
        }), [] as any[], warnings),
        safe("attendance", prisma.attendance.findMany({
          where: { tenantId, isDeleted: false, date: { gte: today, lt: tomorrow }, ...ay } as any,
          select: { sectionId: true, status: true, studentId: true },
        }), [] as any[], warnings),
        safe("students", prisma.student.findMany({
          where: { tenantId, isDeleted: false },
          select: { id: true, firstName: true, lastName: true, admissionNo: true, fatherPhone: true, phone: true, dob: true },
        }), [] as any[], warnings),
        safe("leaves", prisma.leave.count({ where: { tenantId, isDeleted: false, status: "PENDING" } as any }), 0, warnings),
        // this month's collection — one aggregate, no rows loaded
        safe("monthPayments", prisma.payment.aggregate({
          where: { tenantId, isDeleted: false, paymentDate: { gte: monthStart, lt: tomorrow } },
          _sum: { amount: true },
          _count: { _all: true },
        }), { _sum: { amount: 0 }, _count: { _all: 0 } } as any, warnings),
      ]);

    // Phase 2 — comparison values (tenant-scoped; attendance also year-scoped)
    const prevMonthStart = new Date(Date.UTC(nowI.getUTCFullYear(), nowI.getUTCMonth() - 1, 1) - IST);
    const prevMonthSameEnd = new Date(Math.min(prevMonthStart.getTime() + (tomorrow.getTime() - monthStart.getTime()), monthStart.getTime()));
    const [prevWeekAgg, prevMonthAgg, attYesterday] = await Promise.all([
      safe("prevWeek", prisma.payment.aggregate({ where: { tenantId, isDeleted: false, paymentDate: { gte: istMidnight(-13), lt: weekStart } }, _sum: { amount: true } }), null as any, warnings),
      safe("prevMonthSame", prisma.payment.aggregate({ where: { tenantId, isDeleted: false, paymentDate: { gte: prevMonthStart, lt: prevMonthSameEnd } }, _sum: { amount: true } }), null as any, warnings),
      safe("attYesterday", prisma.attendance.groupBy({ by: ["status"], where: { tenantId, isDeleted: false, date: { gte: istMidnight(-1), lt: today }, ...ay } as any, _count: { _all: true } } as any), [] as any[], warnings),
    ]);
    const yTotal = (attYesterday as any[]).reduce((s: number, r: any) => s + (r._count?._all || 0), 0);
    const yPresent = (attYesterday as any[]).filter((r: any) => ["PRESENT", "LATE", "HALF_DAY"].includes(r.status)).reduce((s: number, r: any) => s + (r._count?._all || 0), 0);

    const students = enrollments.length;
    // only dues of active enrollments of this year (same rule as before, done in memory = much faster than a relation filter)
    const activeEnrIds = new Set<string>(enrollments.map((e: any) => e.id));
    const dueFees = dueFeesAll.filter((f: any) => activeEnrIds.has(f.enrollmentId));
    const classNameById = new Map<string, string>(classList.map((c: any) => [c.id, c.name]));
    const sectionById = new Map<string, any>(sections.map((s: any) => [s.id, s]));
    // already soft-deleted sections are not a problem any more, so they are not counted
    const orphanSections = sections.filter((s: any) => !s.isDeleted && !classNameById.has(s.classId));
    if (orphanSections.length && Date.now() - (orphanWarnedAt.get(tenantId) || 0) > 600_000) {
      orphanWarnedAt.set(tenantId, Date.now());
      console.warn(`TODAY DASHBOARD: ${orphanSections.length} section(s) point to a missing class:`, orphanSections.slice(0, 10).map((s: any) => `${s.id}(${s.name}) -> class ${s.classId}`).join(", "));
    }
    const classLabel = (classId?: string | null, sectionId?: string | null) => {
      const sec = sectionId ? sectionById.get(sectionId) : null;
      return [classId ? classNameById.get(classId) : sec ? classNameById.get(sec.classId) : "", sec?.name].filter(Boolean).join(" ");
    };

    // ⚡ everything resolved from data already loaded — no extra DB round-trips
    const stuMap = new Map<string, any>(allStudents.map((st: any) => [st.id, st]));
    const enrById = new Map<string, any>();
    for (const e of enrollments) enrById.set(e.id, { ...e, student: stuMap.get(e.studentId) || null, className: classLabel(e.classId, e.sectionId) });

    // enrollmentId -> { student, class/section label }. Local first; DB only for other-year enrollments (rare).
    const resolveEnrollments = async (ids: string[]) => {
      const out = new Map<string, any>();
      const uniq = Array.from(new Set(ids.filter(Boolean)));
      const missing: string[] = [];
      for (const id of uniq) { const e = enrById.get(id); if (e) out.set(id, e); else missing.push(id); }
      if (!missing.length) return out;
      const enr = await safe("resolveEnrollments", prisma.enrollment.findMany({ where: { id: { in: missing }, tenantId }, select: { id: true, studentId: true, classId: true, sectionId: true } }), [] as any[], warnings);
      for (const e of enr) out.set(e.id, { ...e, student: stuMap.get(e.studentId) || null, className: classLabel(e.classId, e.sectionId) });
      return out;
    };

    const enrByStudent = new Map<string, any>(enrollments.map((e: any) => [e.studentId, e]));
    const birthdayStudentsP = Promise.resolve(allStudents.filter((st: any) => enrByStudent.has(st.id)));

    // Payment -> enrollment (flat lookup)
    const feeIds = Array.from(new Set(todayPaymentsRaw.map((p: any) => p.studentFeeId).filter(Boolean)));
    const feeRows = feeIds.length
      ? await safe("paymentFees", prisma.studentFee.findMany({ where: { id: { in: feeIds as string[] }, tenantId }, select: { id: true, enrollmentId: true } }), [] as any[], warnings)
      : [];
    const feeToEnr = new Map<string, string>(feeRows.map((f: any) => [f.id, f.enrollmentId]));
    const payEnr = await resolveEnrollments(feeRows.map((f: any) => f.enrollmentId));
    const todayPayments = todayPaymentsRaw.map((p: any) => {
      const enrollmentId = feeToEnr.get(p.studentFeeId);
      return { ...p, enrollmentId, enr: enrollmentId ? payEnr.get(enrollmentId) : null };
    });

    // ── Fee: today ──
    const round = (n: number) => Math.round(n);
    const byMethod: Record<string, number> = {};
    for (const p of todayPayments) byMethod[p.method] = (byMethod[p.method] || 0) + (p.amount || 0);
    const baseReceipt = (r: string) => (r || "").replace(/-\d+$/, "");
    const receiptMap = new Map<string, any>();
    for (const p of todayPayments) {
      const key = baseReceipt(p.receiptNo);
      const e = p.enr;
      const cur = receiptMap.get(key) || {
        receiptNo: key, paymentId: p.id, amount: 0, method: p.method, time: p.paymentDate,
        enrollmentId: p.enrollmentId, studentName: nameOf(e?.student?.firstName, e?.student?.lastName) || "Unknown",
        className: e?.className || "",
      };
      cur.amount += p.amount || 0;
      receiptMap.set(key, cur);
    }
    const receipts = Array.from(receiptMap.values());

    // ── Fee: last 7 days ──
    const days: { date: string; label: string; amount: number }[] = [];
    for (let i = 6; i >= 0; i--) {
      const d = istMidnight(-i);
      days.push({ date: d.toISOString(), label: i === 0 ? "Today" : new Date(d.getTime() + IST).toLocaleDateString("en-IN", { weekday: "short", timeZone: "UTC" }), amount: 0 });
    }
    for (const p of weekPayments) {
      const idx = Math.floor((new Date(p.paymentDate).getTime() - weekStart.getTime()) / 86400000);
      if (idx >= 0 && idx < 7) days[idx].amount += p.amount || 0;
    }
    days.forEach((d) => (d.amount = round(d.amount)));

    // ── Fee: dues per student ──
    const dueMap = new Map<string, { total: number; overdue: number; months: number; oldest: Date | null; monthSet?: Set<string> }>();
    const soonEnd = new Date(tomorrow.getTime() + 7 * 86400000);
    const dueSoonSet = new Set<string>();
    let totalPending = 0;
    let overduePending = 0;
    for (const f of dueFees) {
      totalPending += f.balanceAmount;
      const m = dueMap.get(f.enrollmentId) || { total: 0, overdue: 0, months: 0, oldest: null };
      m.total += f.balanceAmount;
      const dd = new Date(f.dueDate);
      if (dd >= tomorrow && dd < soonEnd) dueSoonSet.add(f.enrollmentId);
      if (dd < tomorrow) {
        m.overdue += f.balanceAmount;
        const mk = new Date(dd.getTime() + IST).toISOString().slice(0, 7); // YYYY-MM (IST)
        m.monthSet = m.monthSet || new Set<string>();
        m.monthSet.add(mk);
        m.months = m.monthSet.size;
        overduePending += f.balanceAmount;
        if (!m.oldest || new Date(f.dueDate) < m.oldest) m.oldest = new Date(f.dueDate);
      }
      dueMap.set(f.enrollmentId, m);
    }
    const overdueList = Array.from(dueMap.entries()).filter(([, v]) => v.overdue > 0).sort((a, b) => b[1].overdue - a[1].overdue);
    const longOverdue = overdueList.filter(([, v]) => v.months >= 3);
    const topIds = overdueList.slice(0, 50).map(([id]) => id);
    const topEnr = enrById;
    let overdueWithPhone = 0;
    for (const [id] of overdueList) { const st = topEnr.get(id)?.student; if (st?.fatherPhone || st?.phone) overdueWithPhone++; }
    const overdueChecked = overdueList.length;
    const defaulters = topIds.map((id) => {
      const e: any = topEnr.get(id);
      const v = dueMap.get(id)!;
      return {
        enrollmentId: id, studentId: e?.studentId, name: nameOf(e?.student?.firstName, e?.student?.lastName) || "Unknown",
        admissionNo: e?.student?.admissionNo || "", phone: e?.student?.fatherPhone || e?.student?.phone || "",
        className: e?.className || "", amount: round(v.overdue), months: v.months,
      };
    });

    // ── Attendance ──
    const markedSections = new Set(attendanceToday.map((a) => a.sectionId));
    const present = attendanceToday.filter((a) => a.status === "PRESENT" || a.status === "LATE" || a.status === "HALF_DAY").length;
    const absent = attendanceToday.filter((a) => a.status === "ABSENT").length;
    const sectionName = (id: string) => {
      const s: any = sectionById.get(id);
      return s ? `${classNameById.get(s.classId) || ""}-${s.name}`.replace(/^-/, "") : "Section";
    };
    const enrollCountMap = new Map<string, number>();
    for (const e of enrollments) if (e.sectionId) enrollCountMap.set(e.sectionId, (enrollCountMap.get(e.sectionId) || 0) + 1);
    const unmarked = Array.from(enrollCountMap.entries())
      .filter(([sid, n]) => n > 0 && !markedSections.has(sid))
      .map(([sid, n]) => ({ sectionId: sid, name: sectionName(sid), students: n }))
      .sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }));
    const bySection = new Map<string, { p: number; t: number }>();
    for (const a of attendanceToday) {
      const m = bySection.get(a.sectionId) || { p: 0, t: 0 };
      m.t++;
      if (a.status === "PRESENT" || a.status === "LATE" || a.status === "HALF_DAY") m.p++;
      bySection.set(a.sectionId, m);
    }
    const lowSections = Array.from(bySection.entries())
      .map(([id, v]) => ({ sectionId: id, name: sectionName(id), percent: v.t ? Math.round((v.p / v.t) * 100) : 0, present: v.p, total: v.t }))
      .sort((a, b) => a.percent - b.percent)
      .slice(0, 6);

    // ── Birthdays (IST) ──
    const nowIst = new Date(Date.now() + IST);
    const birthdayStudents = await birthdayStudentsP;
    const birthdays = birthdayStudents
      .filter((s: any) => s.dob && new Date(s.dob).getUTCDate() === nowIst.getUTCDate() && new Date(s.dob).getUTCMonth() === nowIst.getUTCMonth())
      .map((s: any) => { const e = enrByStudent.get(s.id); return { name: nameOf(s.firstName, s.lastName), className: classLabel(e?.classId, e?.sectionId), phone: s.fatherPhone || "" }; })
      .slice(0, 12);

    // ── Tasks ──
    const tasks: any[] = [];
    if (unmarked.length) tasks.push({ key: "attendance", tone: "warning", title: `Attendance not marked for ${unmarked.length} section${unmarked.length > 1 ? "s" : ""}`, detail: unmarked.slice(0, 6).map((u) => u.name).join(", ") + (unmarked.length > 6 ? ` +${unmarked.length - 6} more` : ""), action: "Mark now", link: "/attendance" });
    if (longOverdue.length) tasks.push({ key: "dues", tone: "danger", title: `${longOverdue.length} student${longOverdue.length > 1 ? "s have" : " has"} fees overdue 3+ months`, detail: `Total ₹${round(longOverdue.reduce((s, [, v]) => s + v.overdue, 0)).toLocaleString("en-IN")}`, action: "View list", link: "/fees/due" });
    if (pendingLeaves) tasks.push({ key: "leaves", tone: "info", title: `${pendingLeaves} leave request${pendingLeaves > 1 ? "s" : ""} pending`, detail: "Staff / teacher leave approval", action: "Review", link: "/hr/leave" });
    if (absent > 0) tasks.push({ key: "absent", tone: "warning", title: `${absent} student${absent > 1 ? "s" : ""} absent today`, detail: "Parents ko inform karein", action: "View", link: "/attendance-dashboard" });
    if (dueSoonSet.size) tasks.push({ key: "duesoon", tone: "info", title: `${dueSoonSet.size} student${dueSoonSet.size > 1 ? "s ki" : " ki"} fees agle 7 din me due`, detail: "Advance reminder bhej sakte hain", action: "View", link: "/fees/due" });
    if (overdueChecked - overdueWithPhone > 0) tasks.push({ key: "nophone", tone: "warning", title: `${overdueChecked - overdueWithPhone} overdue students ka phone number nahi hai`, detail: "Inko reminder nahi jaa payega — profile me number jodein", action: "Students", link: "/students" });
    if (orphanSections.length) tasks.push({ key: "orphan", tone: "danger", title: `${orphanSections.length} sections ki class delete ho chuki hai`, detail: "Data theek karein — Academic Setup › Sections", action: "Fix", link: "/sections" });
    if (birthdays.length) tasks.push({ key: "birthdays", tone: "accent", title: `${birthdays.length} student birthday${birthdays.length > 1 ? "s" : ""} today`, detail: birthdays.slice(0, 3).map((b) => b.name).join(", "), action: "Send wishes", link: "/communication/sms" });

    // ── Phase 4: pending approvals + exam deadlines (tenant scoped; exams also year scoped), then priority ──
    const [apprGroups, oldestAppr, endedExams] = await Promise.all([
      safe("approvals", prisma.approvalQueue.groupBy({ by: ["type"], where: { tenantId, isDeleted: false, status: "PENDING" }, _count: { _all: true } } as any), [] as any[], warnings),
      safe("oldestApproval", prisma.approvalQueue.findFirst({ where: { tenantId, isDeleted: false, status: "PENDING" }, orderBy: { requestedAt: "asc" }, select: { requestedAt: true, requesterId: true } }), null as any, warnings),
      safe("endedExams", prisma.exam.findMany({ where: { tenantId, isDeleted: false, isPublished: false, endDate: { lt: today }, academicYearId: academicYearId || "000000000000000000000000" } as any, select: { id: true } }), [] as any[], warnings),
    ]);
    const apprTotal = (apprGroups as any[]).reduce((s: number, g: any) => s + (g._count?._all || 0), 0);
    if (apprTotal) {
      const byType = (apprGroups as any[]).map((g: any) => `${String(g.type).replace(/_/g, " ").toLowerCase()} ${g._count?._all || 0}`).join(", ");
      const days = oldestAppr?.requestedAt ? Math.max(0, Math.floor((Date.now() - new Date(oldestAppr.requestedAt).getTime()) / 86400000)) : null;
      let who = "";
      if (oldestAppr?.requesterId) {
        const u = await safe("approvalRequester", prisma.user.findFirst({ where: { id: oldestAppr.requesterId }, select: { name: true } }), null as any, warnings);
        if (u?.name) who = ` (by ${u.name})`;
      }
      tasks.push({ key: "approvals", tone: "info", adminOnly: true, title: `${apprTotal} approval${apprTotal > 1 ? "s" : ""} pending`, detail: `${byType}${days !== null ? ` • oldest ${days} day${days === 1 ? "" : "s"}${who}` : ""}`, action: "Review", link: "/approvals" });
    }
    if ((endedExams as any[]).length) {
      const n = (endedExams as any[]).length;
      tasks.push({ key: "examresults", tone: "warning", title: `${n} exam${n > 1 ? "s" : ""} ended, result not published`, detail: "Publish results so parents can see them", action: "Publish", link: n === 1 ? `/exams/${(endedExams as any[])[0].id}/results` : "/exam-dashboard" });
    }
    // Priority (from existing tone/keys): Critical > High > Normal. Stable sort keeps original order inside a level.
    const CRITICAL = new Set(["dues", "orphan"]);
    const HIGH = new Set(["attendance", "absent", "examresults"]);
    const rank: Record<string, number> = { Critical: 0, High: 1, Normal: 2 };
    for (const t of tasks) t.priority = CRITICAL.has(t.key) ? "Critical" : HIGH.has(t.key) ? "High" : "Normal";
    tasks.sort((a, b) => rank[a.priority] - rank[b.priority]);

    const ms = (warnings as any).__ms || {};
    const total = Object.values(ms).reduce<number>((a: number, b: any) => Math.max(a, Number(b) || 0), 0);
    if (total > 1500) console.warn("TODAY DASHBOARD slow queries (ms):", JSON.stringify(ms));
    return {
      success: true,
      data: {
        generatedAt: new Date().toISOString(),
        warnings,
        dataIssues: orphanSections.length ? { orphanSections: orphanSections.length } : undefined,
        counts: {
          students, teachers, classes, pendingLeaves,
          newAdmissionsMonth: enrollments.filter((e: any) => e.createdAt && new Date(e.createdAt) >= monthStart).length,
          prevMonthAdmissions: enrollments.filter((e: any) => e.createdAt && new Date(e.createdAt) >= prevMonthStart && new Date(e.createdAt) < monthStart).length,
        },
        fee: {
          todayAmount: round(todayPayments.reduce((s, p) => s + (p.amount || 0), 0)),
          todayReceipts: receipts.length,
          byMethod,
          totalPending: round(totalPending),
          overduePending: round(overduePending),
          overdueStudents: overdueList.length,
          longOverdueStudents: longOverdue.length,
          dueSoonStudents: dueSoonSet.size,
          reminder: { recipients: overdueList.length, withPhone: overdueWithPhone, withoutPhone: overdueChecked - overdueWithPhone },
          longOverdueAmount: round(longOverdue.reduce((s, [, v]) => s + v.overdue, 0)),
          monthAmount: round(monthAgg?._sum?.amount || 0),
          monthPayments: monthAgg?._count?._all || 0,
          prevWeekAmount: prevWeekAgg ? round(prevWeekAgg?._sum?.amount || 0) : null,
          prevMonthSameAmount: prevMonthAgg ? round(prevMonthAgg?._sum?.amount || 0) : null,
          week: days,
        },
        attendance: {
          totalStudents: students,
          marked: attendanceToday.length,
          present,
          absent,
          percent: attendanceToday.length ? Math.round((present / attendanceToday.length) * 1000) / 10 : null,
          prevPercent: yTotal ? Math.round((yPresent / yTotal) * 1000) / 10 : null,
          unmarkedSections: unmarked,
          lowSections,
        },
        defaulters,
        receipts: receipts.slice(0, 8),
        birthdays,
        tasks,
      },
    };
  }
};
