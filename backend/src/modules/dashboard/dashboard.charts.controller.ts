import { Request, Response } from "express";
import prisma from "../../utils/prisma";

/**
 * DASHBOARD GRAPH CARDS — one call for all selectable graph cards.
 * Scoped to tenant + selected academic year (same rule as /dashboard/today).
 * GET /api/dashboard/charts
 */
const IST = 5.5 * 60 * 60 * 1000;
const istMidnight = (offsetDays = 0) => {
  const d = new Date(Date.now() + IST);
  d.setUTCHours(0, 0, 0, 0);
  return new Date(d.getTime() - IST + offsetDays * 86400000);
};
const r2 = (n: number) => Math.round((n || 0) * 100) / 100;
const byName = (a: { name: string }, b: { name: string }) => a.name.localeCompare(b.name, undefined, { numeric: true });

export const getDashboardCharts = async (req: Request, res: Response) => {
  try {
    const { tenantId } = (req.user as any) || {};
    if (!tenantId) return res.status(400).json({ success: false, message: "Tenant not found" });
    const academicYearId: string | undefined = (req as any).academicYearId || (req.query.academicYearId as string) || undefined;
    const ay = academicYearId ? { academicYearId } : {};

    const today = istMidnight(0);
    const tomorrow = istMidnight(1);
    // last 12 IST months (oldest first) for the monthly collection graph
    const nowI = new Date(Date.now() + IST);
    const months: { key: string; label: string; amount: number }[] = [];
    for (let i = 11; i >= 0; i--) {
      const d = new Date(Date.UTC(nowI.getUTCFullYear(), nowI.getUTCMonth() - i, 1));
      months.push({
        key: d.toISOString().slice(0, 7),
        label: d.toLocaleDateString("en-IN", { month: "short", timeZone: "UTC" }),
        amount: 0,
      });
    }
    const firstMonthStart = new Date(Date.UTC(nowI.getUTCFullYear(), nowI.getUTCMonth() - 11, 1) - IST);

    const [enrollments, students, classList, fees, payments, attendanceToday] = await Promise.all([
      prisma.enrollment.findMany({
        where: { tenantId, isDeleted: false, status: "active", ...ay },
        select: { id: true, studentId: true, classId: true },
      }),
      prisma.student.findMany({ where: { tenantId, isDeleted: false }, select: { id: true, gender: true } }),
      prisma.class.findMany({ where: { tenantId }, select: { id: true, name: true } }),
      prisma.studentFee.findMany({
        where: { tenantId, isDeleted: false },
        select: { id: true, enrollmentId: true, netAmount: true, paidAmount: true, balanceAmount: true, status: true },
      }),
      prisma.payment.findMany({
        where: { tenantId, isDeleted: false, paymentDate: { gte: firstMonthStart, lt: tomorrow } },
        select: { amount: true, method: true, paymentDate: true, studentFeeId: true },
      }),
      prisma.attendance.findMany({
        where: { tenantId, isDeleted: false, date: { gte: today, lt: tomorrow }, ...ay } as any,
        select: { status: true },
      }),
    ]);

    const enrIds = new Set<string>(enrollments.map((e: any) => e.id));
    const className = new Map<string, string>(classList.map((c: any) => [c.id, c.name]));
    const genderOf = new Map<string, string>(students.map((s: any) => [s.id, String(s.gender || "OTHER")]));

    // ── Gender (overall + class-wise) and class strength ──
    const gender = { male: 0, female: 0, other: 0, total: 0 };
    const classMap = new Map<string, { name: string; male: number; female: number; other: number; count: number }>();
    for (const e of enrollments) {
      const g = genderOf.get(e.studentId) || "OTHER";
      const key = g === "MALE" ? "male" : g === "FEMALE" ? "female" : "other";
      gender[key]++; gender.total++;
      const row = classMap.get(e.classId) || { name: className.get(e.classId) || "Unknown", male: 0, female: 0, other: 0, count: 0 };
      row[key]++; row.count++;
      classMap.set(e.classId, row);
    }
    const classRows = Array.from(classMap.values()).sort(byName);

    // ── Fees of this year's active enrollments ──
    const yearFees = fees.filter((f: any) => enrIds.has(f.enrollmentId));
    const feeIds = new Set<string>(yearFees.map((f: any) => f.id));
    const enrClass = new Map<string, string>(enrollments.map((e: any) => [e.id, e.classId]));
    let net = 0, collected = 0, due = 0;
    const dueByClass = new Map<string, number>();
    const perEnr = new Map<string, { paid: number; bal: number }>();
    for (const f of yearFees) {
      net += f.netAmount || 0; collected += f.paidAmount || 0; due += f.balanceAmount || 0;
      const cid = enrClass.get(f.enrollmentId) || "";
      if ((f.balanceAmount || 0) > 0) dueByClass.set(cid, (dueByClass.get(cid) || 0) + f.balanceAmount);
      const p = perEnr.get(f.enrollmentId) || { paid: 0, bal: 0 };
      p.paid += f.paidAmount || 0; p.bal += f.balanceAmount || 0;
      perEnr.set(f.enrollmentId, p);
    }
    const feeStatus = { paid: 0, partial: 0, pending: 0 }; // students
    for (const e of enrollments) {
      const p = perEnr.get(e.id);
      if (!p) continue; // no fee assigned
      if (p.bal <= 0.009) feeStatus.paid++;
      else if (p.paid > 0.009) feeStatus.partial++;
      else feeStatus.pending++;
    }

    // ── Payments (only this year's fees) ──
    const todayMode: Record<string, number> = {};
    const yearMode: Record<string, number> = {};
    let todayTotal = 0, todayCount = 0;
    for (const p of payments) {
      if (!feeIds.has(p.studentFeeId)) continue;
      const amt = p.amount || 0;
      const when = new Date(p.paymentDate);
      const mk = new Date(when.getTime() + IST).toISOString().slice(0, 7);
      const m = months.find((x) => x.key === mk);
      if (m) m.amount += amt;
      yearMode[p.method] = (yearMode[p.method] || 0) + amt;
      if (when >= today && when < tomorrow) {
        todayMode[p.method] = (todayMode[p.method] || 0) + amt;
        todayTotal += amt; todayCount++;
      }
    }
    const modeList = (o: Record<string, number>) => Object.entries(o).map(([method, amount]) => ({ method, amount: r2(amount) })).sort((a, b) => b.amount - a.amount);

    // ── Attendance today ──
    const att = { present: 0, late: 0, absent: 0, marked: 0, total: enrollments.length };
    for (const a of attendanceToday as any[]) {
      att.marked++;
      if (a.status === "ABSENT") att.absent++;
      else if (a.status === "LATE") att.late++;
      else att.present++; // PRESENT / HALF_DAY
    }

    return res.json({
      success: true,
      data: {
        gender,
        genderByClass: classRows.map((c) => ({ name: c.name, male: c.male, female: c.female, other: c.other })),
        classStrength: classRows.map((c) => ({ name: c.name, count: c.count })),
        fee: { net: r2(net), collected: r2(collected), due: r2(due) },
        dueByClass: Array.from(dueByClass.entries()).map(([cid, v]) => ({ name: className.get(cid) || "Unknown", amount: r2(v) })).sort(byName),
        feeStatus,
        today: { total: r2(todayTotal), count: todayCount, modes: modeList(todayMode) },
        monthly: months.map((m) => ({ label: m.label, amount: r2(m.amount) })),
        yearModes: modeList(yearMode),
        attendance: att,
      },
    });
  } catch (err: any) {
    console.error("DASHBOARD CHARTS ERROR:", err);
    return res.status(500).json({ success: false, message: "Could not load graph cards", error: err.message });
  }
};
