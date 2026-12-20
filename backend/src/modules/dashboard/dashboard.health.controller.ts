import { Request, Response } from "express";
import prisma from "../../utils/prisma";

/**
 * SCHOOL HEALTH OVERVIEW  —  GET /api/dashboard/health
 *
 * Optional, lazy-loaded dashboard widget. Real database records only; every number
 * comes with the rule used to calculate it (see `rules` in the response).
 * No composite "health score" is invented.
 *
 * Security
 *  - tenantId comes from the authenticated token only (never from the client).
 *  - academicYearId comes from resolveAcademicYear (validated against the tenant);
 *    the raw query value is NOT trusted here.
 *  - Role gate: school admin / principal only.
 *  - Cache key = tenantId + academicYearId.
 */

const ALLOWED_ROLES = new Set(["ADMIN", "TENANT_ADMIN", "PRINCIPAL", "FOUNDER"]);

const IST = 5.5 * 60 * 60 * 1000;
const DAY = 86400000;
const istMidnight = (offsetDays = 0) => {
  const d = new Date(Date.now() + IST);
  d.setUTCHours(0, 0, 0, 0);
  return new Date(d.getTime() - IST + offsetDays * DAY);
};
const istDayKey = (d: Date | string) => new Date(new Date(d).getTime() + IST).toISOString().slice(0, 10);
const r1 = (n: number) => Math.round(n * 10) / 10;
const pct = (a: number, b: number) => (b > 0 ? r1((a / b) * 100) : null);

const safe = async <T,>(label: string, p: Promise<T>, fallback: T, warnings: string[]): Promise<T> => {
  try {
    return await p;
  } catch (e: any) {
    console.warn(`HEALTH DASHBOARD [${label}] failed:`, e?.message?.split("\n").slice(-1)[0] || e);
    warnings.push(label);
    return fallback;
  }
};

const CACHE_MS = 120_000;
const STALE_MS = 10 * 60_000;
const cache = new Map<string, { at: number; body: any }>();
const inflight = new Map<string, Promise<any>>();

export const getSchoolHealth = async (req: Request, res: Response) => {
  const user: any = req.user || {};
  const tenantId: string | undefined = user.tenantId;
  if (!tenantId) return res.status(400).json({ success: false, message: "Tenant not found" });
  if (!ALLOWED_ROLES.has(String(user.role || "").toUpperCase())) {
    return res.status(403).json({ success: false, message: "Not allowed" });
  }
  const academicYearId: string | undefined = (req as any).academicYearId || undefined;
  const key = `${tenantId}|${academicYearId || "-"}`;
  const fresh = req.query.fresh === "1";

  const hit = cache.get(key);
  const refresh = () => {
    let p = inflight.get(key);
    if (!p) {
      p = buildHealth(tenantId, academicYearId)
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
  if (!fresh && hit) {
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
    console.error("HEALTH DASHBOARD ERROR:", err);
    return res.status(500).json({ success: false, message: "Could not load school health" });
  }
};

// Exported so other read-only aggregators (e.g. the shared Reports overview) reuse this
// exact computation instead of duplicating any of its queries or rules.
export const buildHealth = async (tenantId: string, academicYearId?: string) => {
  const warnings: string[] = [];
  const today = istMidnight(0);
  const tomorrow = istMidnight(1);
  const nowI = new Date(Date.now() + IST);
  const Y = nowI.getUTCFullYear();
  const M = nowI.getUTCMonth();
  const monthStart = (k: number) => new Date(Date.UTC(Y, M - k, 1) - IST);

  // Year-dependent records: no academic year => nothing (never mix years).
  const ayWhere: any = academicYearId ? { academicYearId } : { academicYearId: "000000000000000000000000" };

  // ── 1. Enrollment ids of the selected year (flat ids only) ──
  const enrollmentRows = await safe(
    "enrollments",
    prisma.enrollment.findMany({
      where: { tenantId, isDeleted: false, status: "active", ...ayWhere },
      select: { id: true, sectionId: true },
    }),
    [] as any[],
    warnings
  );
  const enrollmentIds = enrollmentRows.map((e: any) => e.id);

  // ── 2. Financial: aggregated in the database (chunked id lists) ──
  const feeTotals = { demand: 0, collected: 0, outstanding: 0 };
  const CHUNK = 4000;
  const feeAggs: Promise<any>[] = [];
  for (let i = 0; i < enrollmentIds.length; i += CHUNK) {
    feeAggs.push(
      safe(
        "feeAggregate",
        prisma.studentFee.aggregate({
          where: { tenantId, isDeleted: false, enrollmentId: { in: enrollmentIds.slice(i, i + CHUNK) } } as any,
          _sum: { netAmount: true, paidAmount: true, balanceAmount: true },
        }),
        null,
        warnings
      )
    );
  }

  // Collection trend: 6 calendar months (payments are not tied to a year in the schema)
  const monthAggs = [5, 4, 3, 2, 1, 0].map((k) =>
    safe(
      `month${k}`,
      prisma.payment.aggregate({
        where: { tenantId, isDeleted: false, paymentDate: { gte: monthStart(k), lt: k === 0 ? tomorrow : monthStart(k - 1) } },
        _sum: { amount: true },
      }),
      null as any,
      warnings
    )
  );
  // Same-period comparison: this month so far vs the same number of days last month
  const elapsed = tomorrow.getTime() - monthStart(0).getTime();
  const prevSameEnd = new Date(Math.min(monthStart(1).getTime() + elapsed, monthStart(0).getTime()));
  const prevSameP = safe(
    "prevSamePeriod",
    prisma.payment.aggregate({
      where: { tenantId, isDeleted: false, paymentDate: { gte: monthStart(1), lt: prevSameEnd } },
      _sum: { amount: true },
    }),
    null as any,
    warnings
  );

  // ── 3. Academic ──
  const weekStart = istMidnight(-6);
  const attP = safe(
    "attendanceTrend",
    prisma.attendance.groupBy({
      by: ["date", "status"],
      where: { tenantId, isDeleted: false, date: { gte: weekStart, lt: tomorrow }, ...ayWhere } as any,
      _count: { _all: true },
    } as any),
    [] as any[],
    warnings
  );
  const attTodaySectionsP = safe(
    "attendanceSectionsToday",
    prisma.attendance.groupBy({
      by: ["sectionId"],
      where: { tenantId, isDeleted: false, date: { gte: today, lt: tomorrow }, ...ayWhere } as any,
      _count: { _all: true },
    } as any),
    [] as any[],
    warnings
  );
  const examsP = safe(
    "exams",
    prisma.exam.findMany({
      where: { tenantId, isDeleted: false, ...ayWhere },
      select: { id: true, classId: true, isPublished: true, endDate: true },
    }),
    [] as any[],
    warnings
  );
  const classesP = safe("classes", prisma.class.findMany({ where: { tenantId }, select: { id: true, name: true } }), [] as any[], warnings);

  // ── 4. Staff ──
  const staffTotalP = safe("staffTotal", prisma.staff.count({ where: { tenantId, isDeleted: false, isActive: true } }), 0, warnings);
  const staffAttP = safe(
    "staffAttendance",
    prisma.staffAttendance.groupBy({
      by: ["status"],
      where: { tenantId, date: { gte: today, lt: tomorrow } },
      _count: { _all: true },
    } as any),
    [] as any[],
    warnings
  );
  const staffOnLeaveP = safe(
    "staffOnLeave",
    prisma.leave.count({
      where: { tenantId, isDeleted: false, status: "APPROVED", startDate: { lt: tomorrow }, endDate: { gte: today }, staffId: { not: null } } as any,
    }),
    0,
    warnings
  );
  const pendingLeavesP = safe("pendingLeaves", prisma.leave.count({ where: { tenantId, isDeleted: false, status: "PENDING" } as any }), 0, warnings);

  // ── 5. Operations ──
  const approvalsP = safe(
    "approvals",
    prisma.approvalQueue.groupBy({
      by: ["type"],
      where: { tenantId, isDeleted: false, status: "PENDING" },
      _count: { _all: true },
    } as any),
    [] as any[],
    warnings
  );

  const [feeRes, monthRes, prevSame, attRows, attSecToday, exams, classes, staffTotal, staffAttRows, staffOnLeave, pendingLeaves, approvals] =
    await Promise.all([Promise.all(feeAggs), Promise.all(monthAggs), prevSameP, attP, attTodaySectionsP, examsP, classesP, staffTotalP, staffAttP, staffOnLeaveP, pendingLeavesP, approvalsP]);

  // Results per exam (needs exam ids → second step, still pure aggregation)
  const examIds = (exams as any[]).map((e) => e.id);
  const resultRows = examIds.length
    ? await safe(
        "results",
        prisma.resultSummary.groupBy({
          by: ["examId", "status"],
          where: { tenantId, isDeleted: false, examId: { in: examIds } },
          _count: { _all: true },
          _avg: { percentage: true },
        } as any),
        [] as any[],
        warnings
      )
    : [];

  // ── Financial result ──
  for (const a of feeRes as any[]) {
    feeTotals.demand += a?._sum?.netAmount || 0;
    feeTotals.collected += a?._sum?.paidAmount || 0;
    feeTotals.outstanding += a?._sum?.balanceAmount || 0;
  }
  const months = (monthRes as any[]).map((m, i) => {
    const k = 5 - i;
    const d = new Date(monthStart(k).getTime() + IST);
    return {
      label: d.toLocaleDateString("en-IN", { month: "short", timeZone: "UTC" }),
      amount: Math.round(m?._sum?.amount || 0),
      partial: k === 0,
    };
  });
  const thisMonth = months[months.length - 1]?.amount || 0;
  const prevSamePeriod = Math.round((prevSame as any)?._sum?.amount || 0);

  // ── Academic result ──
  const dayMap = new Map<string, { p: number; t: number }>();
  for (const r of attRows as any[]) {
    const k = istDayKey(r.date);
    const m = dayMap.get(k) || { p: 0, t: 0 };
    const n = r._count?._all || 0;
    m.t += n;
    if (r.status === "PRESENT" || r.status === "LATE" || r.status === "HALF_DAY") m.p += n;
    dayMap.set(k, m);
  }
  const attendanceDays: { date: string; label: string; percent: number | null; marked: number }[] = [];
  for (let i = 6; i >= 0; i--) {
    const d = istMidnight(-i);
    const k = istDayKey(d);
    const m = dayMap.get(k);
    attendanceDays.push({
      date: k,
      label: new Date(d.getTime() + IST).toLocaleDateString("en-IN", { weekday: "short", timeZone: "UTC" }),
      percent: m ? pct(m.p, m.t) : null,
      marked: m?.t || 0,
    });
  }
  const attTotals = Array.from(dayMap.values()).reduce((s, m) => ({ p: s.p + m.p, t: s.t + m.t }), { p: 0, t: 0 });

  const examList = exams as any[];
  const publishedExams = examList.filter((e) => e.isPublished).length;
  const endedNotPublished = examList.filter((e) => !e.isPublished && e.endDate && new Date(e.endDate) < today).length;

  const classNameById = new Map<string, string>((classes as any[]).map((c) => [c.id, c.name]));
  const examClass = new Map<string, string>(examList.map((e) => [e.id, e.classId]));
  const perClass = new Map<string, { n: number; sumPct: number; pass: number }>();
  for (const r of resultRows as any[]) {
    const cid = examClass.get(r.examId);
    if (!cid) continue;
    const n = r._count?._all || 0;
    const c = perClass.get(cid) || { n: 0, sumPct: 0, pass: 0 };
    c.n += n;
    c.sumPct += (r._avg?.percentage || 0) * n;
    if (r.status === "PASS") c.pass += n;
    perClass.set(cid, c);
  }
  const classRows = Array.from(perClass.entries())
    .map(([cid, c]) => ({
      classId: cid,
      name: classNameById.get(cid) || "Class",
      results: c.n,
      avgPercentage: c.n ? r1(c.sumPct / c.n) : null,
      passPercent: pct(c.pass, c.n),
    }))
    .sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }));

  // ── Staff result ──
  let sPresent = 0, sAbsent = 0, sLeave = 0, sMarked = 0;
  for (const r of staffAttRows as any[]) {
    const n = r._count?._all || 0;
    sMarked += n;
    if (r.status === "PRESENT" || r.status === "LATE" || r.status === "HALF_DAY") sPresent += n;
    else if (r.status === "ABSENT") sAbsent += n;
    else if (r.status === "LEAVE" || r.status === "ON_LEAVE") sLeave += n;
  }

  // ── Operations result ──
  const approvalByType: Record<string, number> = {};
  let pendingApprovals = 0;
  for (const a of approvals as any[]) {
    const n = a._count?._all || 0;
    approvalByType[a.type] = n;
    pendingApprovals += n;
  }
  const markedSections = new Set((attSecToday as any[]).map((a) => a.sectionId));
  const secCount = new Map<string, number>();
  for (const e of enrollmentRows as any[]) if (e.sectionId) secCount.set(e.sectionId, (secCount.get(e.sectionId) || 0) + 1);
  const unmarkedSections = Array.from(secCount.keys()).filter((s) => !markedSections.has(s)).length;

  const alerts: { key: string; tone: "danger" | "warning" | "info"; title: string; link: string }[] = [];
  const plural = (n: number, w: string) => `${n} ${w}${n === 1 ? "" : "s"}`;
  if (unmarkedSections) alerts.push({ key: "unmarked", tone: "warning", title: `Attendance not marked for ${plural(unmarkedSections, "section")} today`, link: "/attendance" });
  if (pendingApprovals) alerts.push({ key: "approvals", tone: "info", title: `${plural(pendingApprovals, "approval")} pending`, link: "/approvals" });
  if (pendingLeaves) alerts.push({ key: "leaves", tone: "info", title: `${plural(pendingLeaves as number, "leave request")} pending`, link: "/hr/leave" });
  if (endedNotPublished) alerts.push({ key: "results", tone: "warning", title: `${plural(endedNotPublished, "exam")} ended but results not published`, link: "/exam-reports" });
  if (staffTotal && sMarked < (staffTotal as number)) alerts.push({ key: "staffatt", tone: "warning", title: `Staff attendance not marked for ${(staffTotal as number) - sMarked} of ${staffTotal}`, link: "/hr/attendance" });
  if (feeTotals.outstanding > 0 && feeTotals.demand > 0) alerts.push({ key: "outstanding", tone: "danger", title: `Outstanding fees ${Math.round(feeTotals.outstanding).toLocaleString("en-IN")}`, link: "/fees/due" });

  return {
    success: true,
    data: {
      generatedAt: new Date().toISOString(),
      academicYearId: academicYearId || null,
      warnings,
      financial: {
        demand: Math.round(feeTotals.demand),
        collected: Math.round(feeTotals.collected),
        outstanding: Math.round(feeTotals.outstanding),
        collectionPercent: pct(feeTotals.collected, feeTotals.demand),
        months,
        thisMonth,
        prevSamePeriod,
        changePercent: prevSamePeriod > 0 ? r1(((thisMonth - prevSamePeriod) / prevSamePeriod) * 100) : null,
      },
      academic: {
        attendance: { days: attendanceDays, weekPercent: pct(attTotals.p, attTotals.t) },
        exams: {
          total: examList.length,
          published: publishedExams,
          endedNotPublished,
          completionPercent: pct(publishedExams, examList.length),
        },
        classes: classRows,
      },
      staff: {
        total: staffTotal,
        marked: sMarked,
        present: sPresent,
        absent: sAbsent,
        onLeaveMarked: sLeave,
        approvedLeaveToday: staffOnLeave,
        notMarked: Math.max(0, (staffTotal as number) - sMarked),
        presentPercent: pct(sPresent, staffTotal as number),
        pendingLeaves,
      },
      operations: { pendingApprovals, approvalByType, pendingLeaves, unmarkedSections, alerts },
      rules: {
        financial: "Demand = sum of net fee of this year's active enrollments. Collected = sum of paid amount on those fees. Outstanding = sum of balance. Collection % = Collected ÷ Demand. Month trend = payments received per calendar month (payments are not year-tagged). Change % = this month so far vs the same number of days last month.",
        attendance: "Student attendance % per day = (Present + Late + Half-day) ÷ marked records, for this academic year. Days with no records show no value.",
        exams: "Completion % = published exams ÷ all exams of this year. 'Ended, not published' = exams whose end date is before today and are not published.",
        classes: "Class average = result-weighted average of ResultSummary percentage for this year's exams of that class. Pass % = results with status PASS ÷ all results.",
        staff: "Staff present % = staff marked Present/Late/Half-day today ÷ active staff. Not marked = active staff − staff with any attendance record today.",
        operations: "Approvals = pending items in the approval queue. Unmarked sections = sections of this year with active students but no attendance record today.",
      },
    },
  };
};
