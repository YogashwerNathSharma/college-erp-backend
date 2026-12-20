// ══════════════════════════════════════════════════════════════════════════════
// STUDENT DASHBOARD ROUTES
// Mount at: app.use("/api/students/dashboard", studentDashboardRoutes)
// ══════════════════════════════════════════════════════════════════════════════
console.log("✅ Student Dashboard Routes Loaded");
import { Router, Response } from "express";
import { authMiddleware } from "../../middleware/auth.middleware";
import { resolveTenant } from "../../middleware/tenant.middleware";
import { resolveAcademicYear } from "../../middleware/academicYear.middleware";
import {
  getFullDashboardData,
  getBirthdayToday,
  getSectionStrength,
  getMonthlyAdmissionTrend,
  getStudentGrowth,
  getTransportStudentCount,
  getHostelStudentCount,
  getScholarshipStudentCount,
  getGenderRatio,
  getNewAdmissionsCount,
  getLeavingStudentsCount,
  getDashboardStats,
  getClassStrength,
  getCategoryDistribution,
} from "./student-dashboard.service";
import {
  getFullDashboardDataAcademicYear,
  getTransportStudentCountAcademicYear,
  getHostelStudentCountAcademicYear,
} from "./student-dashboard.academicYear.service";

import prisma from "../../utils/prisma";

const router = Router();
router.use(authMiddleware, resolveTenant, resolveAcademicYear);

// ── Dashboard Cache (30 minutes) ──────────────────────────────────────────────
// Cache is always tenant-scoped. "all" is used only when a tenant has no
// current academic year yet, so it can never collide with a real year ID.
const dashboardCache = new Map<string, { data: any; expiry: number; createdAt: number }>();
const CACHE_TTL = 30 * 60 * 1000;

function resolveAcademicYearId(req: any): string | undefined {
  return req.academicYearId
    || (req.query.academicYearId as string)
    || (req.headers["x-academic-year-id"] as string)
    || undefined;
}

function requireAcademicYearId(req: any): string {
  const id = resolveAcademicYearId(req);
  if (!id) throw new Error("Academic year context is required");
  return id;
}

// ── NEW: one-screen Student Dashboard (same style as Today Dashboard) ──
// GET /api/students/overview  → everything the dashboard shows, scoped to tenant + session.
// Counts are based on ACTIVE enrollments of the selected session (same as Today Dashboard).
const overviewCache = new Map<string, { data: any; expiry: number }>();
const overviewInflight = new Map<string, Promise<any>>();
router.get("/overview", async (req: any, res: Response) => {
  try {
    const tenantId = req.tenantId;
    if (!tenantId) return res.status(403).json({ success: false, message: "Tenant context is missing." });
    const yearId = resolveAcademicYearId(req);
    const key = `${tenantId}|${yearId || "all"}`;
    const hit = overviewCache.get(key);
    if (!req.query.fresh && hit && hit.expiry > Date.now()) return res.json({ success: true, data: hit.data, _cached: true });

    // Coalesce concurrent requests for the same tenant+year so only ONE DB scan runs.
    if (!req.query.fresh && overviewInflight.has(key)) {
      const data = await overviewInflight.get(key);
      return res.json({ success: true, data, _cached: true });
    }

    const compute = async () => {
    const IST = 5.5 * 3600000;
    const nowI = new Date(Date.now() + IST);
    const monthStart = new Date(Date.UTC(nowI.getUTCFullYear(), nowI.getUTCMonth(), 1) - IST);
    const ay = yearId ? { academicYearId: yearId } : {};
    const enrBase: any = { tenantId, isDeleted: false, ...ay };

    // Run students fetch IN PARALLEL with enrollments (removes sequential 1489-element $in round-trip).
    const [enrollments, otherEnr, allStudents, classes, sections, categories, pendingApproval, transportRows, hostelRows] = await Promise.all([
      prisma.enrollment.findMany({
        where: { ...enrBase, status: "active" },
        select: { id: true, studentId: true, classId: true, sectionId: true, rollNumber: true, createdAt: true },
      }),
      prisma.enrollment.count({ where: { ...enrBase, status: { not: "active" } } }),
      prisma.student.findMany({
        where: { tenantId, isDeleted: false },
        select: { id: true, firstName: true, lastName: true, admissionNo: true, gender: true, dob: true, categoryId: true, fatherPhone: true, phone: true, photoUrl: true, admissionDate: true },
      }),
      prisma.class.findMany({ where: { tenantId, ...ay }, select: { id: true, name: true, isActive: true, isDeleted: true } }),
      prisma.section.findMany({ where: { tenantId, ...ay }, select: { id: true, name: true, classId: true, classTeacherId: true, isActive: true, isDeleted: true } }),
      prisma.category.findMany({ where: { tenantId }, select: { id: true, name: true } }),
      prisma.student.count({ where: { tenantId, isDeleted: false, status: "pending" } }),
      // Transport: sirf ACTIVE + not-deleted assignments, is session ke (purane records bina academicYearId ke bhi)
      (prisma as any).transportAssignment.findMany({
        where: {
          tenantId, isDeleted: false, status: "ACTIVE",
          ...(yearId ? { OR: [{ academicYearId: yearId }, { academicYearId: null }, { academicYearId: { isSet: false } }] } : {}),
        },
        select: { studentId: true },
      }).catch(() => []),
      (prisma as any).hostelAllocation.findMany({ where: { tenantId, status: "ACTIVE", isActive: true, ...ay }, select: { studentId: true } }).catch(() => []),
    ]);

    const enrolledIdSet = new Set(enrollments.map((e) => e.studentId));
    const students = allStudents.filter((x) => enrolledIdSet.has(x.id));
    const stu = new Map<string, any>(students.map((x) => [x.id, x] as [string, any]));
    const className = new Map<string, string>(classes.map((c) => [c.id, c.name] as [string, string]));
    const secRow = new Map<string, any>(sections.map((x) => [x.id, x] as [string, any]));
    const catName = new Map<string, string>(categories.map((c) => [c.id, c.name] as [string, string]));
    const nameOf = (x: any) => {
      const f = (x?.firstName || "").trim(); const l = (x?.lastName || "").trim();
      return f.toLowerCase() === l.toLowerCase() ? f : `${f} ${l}`.trim();
    };
    const label = (e: any) => `${className.get(e.classId) || "—"}${secRow.get(e.sectionId)?.name ? " " + secRow.get(e.sectionId).name : ""}`;

    let boys = 0, girls = 0, other = 0, newMonth = 0;
    const byClass = new Map<string, any>();
    const byCat = new Map<string, number>();
    const issues: Record<string, any[]> = { phone: [], photo: [], category: [], roll: [] };
    const birthdays: any[] = [];
    const months = new Map<string, number>();
    const recent: any[] = [];
    const rows: any[] = [];

    for (const e of enrollments) {
      const x = stu.get(e.studentId);
      if (!x) continue;
      const g = String(x.gender || "").toUpperCase();
      if (g === "MALE") boys++; else if (g === "FEMALE") girls++; else other++;
      const cid = e.classId;
      if (!byClass.has(cid)) byClass.set(cid, { classId: cid, className: className.get(cid) || "—", total: 0, boys: 0, girls: 0, sections: new Map<string, any>() });
      const c = byClass.get(cid);
      c.total++; if (g === "MALE") c.boys++; if (g === "FEMALE") c.girls++;
      if (!c.sections.has(e.sectionId)) c.sections.set(e.sectionId, { sectionId: e.sectionId, name: secRow.get(e.sectionId)?.name || "—", count: 0, hasTeacher: !!secRow.get(e.sectionId)?.classTeacherId });
      c.sections.get(e.sectionId).count++;

      const cat = x.categoryId ? catName.get(x.categoryId) || "Unknown" : "Not set";
      byCat.set(cat, (byCat.get(cat) || 0) + 1);

      const item = { id: x.id, name: nameOf(x), admissionNo: x.admissionNo, className: label(e), classId: cid, sectionId: e.sectionId, phone: x.fatherPhone || x.phone || "" };
      const digits = String(x.fatherPhone || x.phone || "").replace(/\D/g, "");
      if (digits.length < 10) issues.phone.push(item);
      if (!x.photoUrl) issues.photo.push(item);
      if (!x.categoryId) issues.category.push(item);
      if (!String(e.rollNumber || "").trim()) issues.roll.push(item);

      if (x.dob) {
        const d = new Date(new Date(x.dob).getTime() + IST);
        if (d.getUTCDate() === nowI.getUTCDate() && d.getUTCMonth() === nowI.getUTCMonth()) birthdays.push({ ...item, age: nowI.getUTCFullYear() - d.getUTCFullYear() });
      }
      const ad = x.admissionDate ? new Date(x.admissionDate) : new Date(e.createdAt);
      if (ad >= monthStart) newMonth++;
      const mk = new Date(ad.getTime() + IST).toISOString().slice(0, 7);
      months.set(mk, (months.get(mk) || 0) + 1);
      rows.push({ ...item, admissionDate: ad });
    }
    rows.sort((a, b) => b.admissionDate.getTime() - a.admissionDate.getTime());
    recent.push(...rows.slice(0, 15));

    const inSet = new Set(stu.keys());
    const transport = new Set((transportRows as any[]).map((r) => String(r.studentId)).filter((id) => inSet.has(id))).size;
    const hostel = new Set((hostelRows as any[]).map((r) => String(r.studentId)).filter((id) => inSet.has(id))).size;

    const classStrength = [...byClass.values()]
      .map((c) => ({ ...c, sections: [...c.sections.values()].sort((a: any, b: any) => a.name.localeCompare(b.name)) }))
      .sort((a, b) => a.className.localeCompare(b.className, undefined, { numeric: true }));
    const emptySections = sections.filter((x) => !classStrength.some((c) => c.sections.some((y: any) => y.sectionId === x.id)) && className.has(x.classId)).length;
    // Card par sirf ACTIVE classes / sections: active + not deleted + jisme is session ke active students hain
    const activeClassIds = new Set(classes.filter((c: any) => c.isActive !== false && !c.isDeleted).map((c) => c.id));
    const usedSectionIds = new Set(classStrength.flatMap((c: any) => c.sections.map((y: any) => y.sectionId)));
    const activeSections = sections.filter((x: any) => x.isActive !== false && !x.isDeleted && activeClassIds.has(x.classId) && usedSectionIds.has(x.id));
    const activeClassCount = classStrength.filter((c: any) => activeClassIds.has(c.classId)).length;
    const noTeacher = activeSections.filter((x) => !x.classTeacherId).length;

    // last 6 months of admissions (IST)
    const trend: any[] = [];
    for (let i = 5; i >= 0; i--) {
      const d = new Date(Date.UTC(nowI.getUTCFullYear(), nowI.getUTCMonth() - i, 1));
      const k = d.toISOString().slice(0, 7);
      trend.push({ month: k, label: d.toLocaleDateString("en-IN", { month: "short", timeZone: "UTC" }), count: months.get(k) || 0 });
    }

    const LIMIT = 60;
    const data = {
      generatedAt: new Date().toISOString(),
      counts: {
        active: inSet.size, boys, girls, other, inactive: otherEnr, newThisMonth: newMonth, pendingApproval,
        transport, hostel, birthdays: birthdays.length, classes: activeClassCount, sections: activeSections.length, emptySections, sectionsWithoutTeacher: noTeacher,
      },
      classStrength,
      categories: [...byCat.entries()].map(([name, count]) => ({ name, count })).sort((a, b) => (a.name === "Not set" ? 1 : 0) - (b.name === "Not set" ? 1 : 0) || b.count - a.count),
      issues: Object.fromEntries(Object.entries(issues).map(([k, v]) => [k, { count: v.length, list: v.slice(0, LIMIT) }])),
      birthdays: birthdays.slice(0, 30),
      recent,
      trend,
    };
    overviewCache.set(key, { data, expiry: Date.now() + 60000 });
    return data;
    };

    const pending = compute().finally(() => overviewInflight.delete(key));
    if (!req.query.fresh) overviewInflight.set(key, pending);
    const data = await pending;
    return res.json({ success: true, data });
  } catch (err: any) {
    console.error("Student Overview Error:", err.message);
    return res.status(500).json({ success: false, message: err.message || "Could not load student dashboard" });
  }
});

router.get("/full", async (req: any, res: Response) => {
  try {
    const _start = Date.now();
    const yearId = resolveAcademicYearId(req);

    // A newly provisioned tenant may legitimately have no academic year yet.
    // The full dashboard service already supports an optional academicYearId,
    // so do not turn that valid state into a 500 response. When a year exists,
    // retain the existing academic-year adapter (including transport/hostel
    // year-scoped counts) exactly as before.
    if (!req.tenantId) {
      return res.status(403).json({
        success: false,
        message: "Tenant context is missing. Access denied.",
      });
    }

    const forceRefresh = req.query.refresh === "true";
    const cacheKey = `${req.tenantId}|${yearId || "all"}`;

    if (forceRefresh) dashboardCache.delete(cacheKey);

    const cached = dashboardCache.get(cacheKey);
    if (cached && cached.expiry > Date.now()) {
      return res.json({ success: true, data: cached.data, _cached: true });
    }

    const timeoutPromise = new Promise((resolve) => {
      setTimeout(() => resolve("TIMEOUT"), 20000);
    });
    const dataPromise = getFullDashboardData(req.tenantId, yearId);
    const result = await Promise.race([dataPromise, timeoutPromise]);

    if (result === "TIMEOUT") {
      console.warn("⏱️ Student Dashboard TIMEOUT after 30s");
      return res.json({
        success: true,
        data: {
          stats: { totalStudents: 0, activeStudents: 0, inactiveStudents: 0, newAdmissions: 0, leavingStudents: 0, boys: 0, girls: 0, transportStudents: 0, hostelStudents: 0, scholarshipStudents: 0, feeDefaulters: 0, birthdayTodayCount: 0 },
          birthdayStudents: [], classStrength: [], sectionStrength: [], categoryDistribution: [],
          genderRatio: { male: 0, female: 0, other: 0, total: 0 }, monthlyAdmission: [], studentGrowth: [],
          admissionTrend: [], recentAdmissions: [], feeDefaultersList: [], _timeout: true,
        },
      });
    }

    dashboardCache.set(cacheKey, { data: result, expiry: Date.now() + CACHE_TTL, createdAt: Date.now() });
    console.log(`⚡ Student Dashboard loaded in ${Date.now() - _start}ms`);
    return res.json({ success: true, data: result });
  } catch (err: any) {
    console.error("Student Dashboard Error:", err.message);
    return res.status(500).json({ success: false, message: err.message });
  }
});

router.get("/stats", async (req: any, res: Response) => {
  try { res.json({ success: true, data: await getDashboardStats(req.tenantId, requireAcademicYearId(req)) }); }
  catch (err: any) { res.status(500).json({ success: false, message: err.message }); }
});

router.get("/birthday-today", async (req: any, res: Response) => {
  try { const data = await getBirthdayToday(req.tenantId, requireAcademicYearId(req)); res.json({ success: true, data, count: data.length }); }
  catch (err: any) { res.status(500).json({ success: false, message: err.message }); }
});

router.get("/section-strength", async (req: any, res: Response) => {
  try { res.json({ success: true, data: await getSectionStrength(req.tenantId, requireAcademicYearId(req)) }); }
  catch (err: any) { res.status(500).json({ success: false, message: err.message }); }
});

router.get("/class-strength", async (req: any, res: Response) => {
  try { res.json({ success: true, data: await getClassStrength(req.tenantId, requireAcademicYearId(req)) }); }
  catch (err: any) { res.status(500).json({ success: false, message: err.message }); }
});

router.get("/monthly-admission", async (req: any, res: Response) => {
  try { res.json({ success: true, data: await getMonthlyAdmissionTrend(req.tenantId, requireAcademicYearId(req)) }); }
  catch (err: any) { res.status(500).json({ success: false, message: err.message }); }
});

router.get("/student-growth", async (req: any, res: Response) => {
  try { res.json({ success: true, data: await getStudentGrowth(req.tenantId) }); }
  catch (err: any) { res.status(500).json({ success: false, message: err.message }); }
});

router.get("/gender-ratio", async (req: any, res: Response) => {
  try { res.json({ success: true, data: await getGenderRatio(req.tenantId, requireAcademicYearId(req)) }); }
  catch (err: any) { res.status(500).json({ success: false, message: err.message }); }
});

router.get("/category-distribution", async (req: any, res: Response) => {
  try { res.json({ success: true, data: await getCategoryDistribution(req.tenantId, requireAcademicYearId(req)) }); }
  catch (err: any) { res.status(500).json({ success: false, message: err.message }); }
});

router.get("/transport-count", async (req: any, res: Response) => {
  try { res.json({ success: true, data: { count: await getTransportStudentCountAcademicYear(req.tenantId, requireAcademicYearId(req)) } }); }
  catch (err: any) { res.status(500).json({ success: false, message: err.message }); }
});

router.get("/hostel-count", async (req: any, res: Response) => {
  try { res.json({ success: true, data: { count: await getHostelStudentCountAcademicYear(req.tenantId, requireAcademicYearId(req)) } }); }
  catch (err: any) { res.status(500).json({ success: false, message: err.message }); }
});

router.get("/scholarship-count", async (req: any, res: Response) => {
  try { res.json({ success: true, data: { count: await getScholarshipStudentCount(req.tenantId) } }); }
  catch (err: any) { res.status(500).json({ success: false, message: err.message }); }
});

router.get("/new-admissions", async (req: any, res: Response) => {
  try { const days = parseInt(req.query.days as string) || 30; const count = await getNewAdmissionsCount(req.tenantId, days, requireAcademicYearId(req)); res.json({ success: true, data: { count, days } }); }
  catch (err: any) { res.status(500).json({ success: false, message: err.message }); }
});

router.get("/leaving-students", async (req: any, res: Response) => {
  try { const days = parseInt(req.query.days as string) || 30; const count = await getLeavingStudentsCount(req.tenantId, days); res.json({ success: true, data: { count, days } }); }
  catch (err: any) { res.status(500).json({ success: false, message: err.message }); }
});

export default router;
