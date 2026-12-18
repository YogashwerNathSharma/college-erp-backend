import prisma from "../../utils/prisma";

import { Router } from "express";
import transportController from "./transport.controller";
import * as academicYearController from "./transport.academicYear.controller";
import { authMiddleware } from "../../middleware/auth.middleware";
import { resolveTenant } from "../../middleware/tenant.middleware";
import { resolveAcademicYear } from "../../middleware/academicYear.middleware";
import { getTransportOverview } from "./transport-overview.service";

const router = Router();

// Apply auth + tenant + selected academic-year context to all transport routes.
router.use(authMiddleware, resolveTenant, resolveAcademicYear);

// Dashboard
router.get("/dashboard", academicYearController.getDashboard);

// ── Transport staff (Transport Manager / Driver) never receive fee data ──
const NO_FEE_ROLES = new Set(["TRANSPORT_MANAGER", "DRIVER"]);
const FEE_COUNT_KEYS = ["monthlyFee", "monthExpected", "monthCollected", "collected", "billed", "dueTillToday", "dueStudents", "notLinked"];
const forTransportStaff = (role: any, data: any) => {
  if (!NO_FEE_ROLES.has(String(role || "").toUpperCase()) || !data) return data;
  const counts = { ...(data.counts || {}) };
  for (const k of FEE_COUNT_KEYS) delete counts[k];
  return {
    ...data, counts, due: [], notLinked: [],
    routes: (data.routes || []).map((r: any) => { const { fee, monthly, pending, ...rest } = r || {}; return rest; }),
  };
};
// Fee endpoints are closed to them on the server as well
router.use(["/assignments/:id/sync-fee", "/assignments/:id/fee-status"], (req: any, res: any, next: any) => {
  if (NO_FEE_ROLES.has(String(req.user?.role || "").toUpperCase())) return res.status(403).json({ success: false, message: "Not allowed" });
  next();
});

// ── Student search for transport (tenant + academic year scoped; basic details only, no fee data) ──
const OID = /^[a-fA-F0-9]{24}$/;
router.post("/student-search", async (req: any, res) => {
  try {
    const tenantId = req.tenantId || req.user?.tenantId;
    const yearId = req.academicYearId;
    if (!tenantId) return res.status(403).json({ success: false, message: "Tenant context is missing." });
    if (!yearId) return res.json({ success: true, results: [] });
    const { name, srNo, classId, sectionId } = req.body || {};
    const limit = Math.min(Math.max(parseInt(req.body?.limit) || 30, 1), 1000);
    const enrWhere: any = { tenantId, academicYearId: yearId, isDeleted: false, status: "active" };
    let studentIds: string[] | null = null;
    if (classId) { if (!OID.test(String(classId))) return res.json({ success: true, results: [] }); enrWhere.classId = String(classId); }
    if (sectionId) { if (!OID.test(String(sectionId))) return res.json({ success: true, results: [] }); enrWhere.sectionId = String(sectionId); }
    if (srNo || name) {
      const q = String(srNo || name).trim().slice(0, 60);
      if (!q) return res.json({ success: true, results: [] });
      const stu = await prisma.student.findMany({
        where: srNo
          ? { tenantId, isDeleted: false, admissionNo: { equals: q, mode: "insensitive" } }
          : { tenantId, isDeleted: false, OR: [{ firstName: { contains: q, mode: "insensitive" } }, { lastName: { contains: q, mode: "insensitive" } }, { admissionNo: { contains: q, mode: "insensitive" } }] },
        select: { id: true }, take: 200,
      } as any);
      studentIds = stu.map((x: any) => x.id);
      if (!studentIds.length) return res.json({ success: true, results: [] });
      enrWhere.studentId = { in: studentIds };
    } else if (!classId) {
      return res.json({ success: true, results: [] });
    }
    const enr = await prisma.enrollment.findMany({ where: enrWhere, select: { id: true, studentId: true, classId: true, sectionId: true }, take: limit });
    const [stu, cls, sec] = await Promise.all([
      prisma.student.findMany({ where: { tenantId, id: { in: enr.map((e: any) => e.studentId) } }, select: { id: true, firstName: true, lastName: true, admissionNo: true } }),
      prisma.class.findMany({ where: { tenantId }, select: { id: true, name: true } }),
      prisma.section.findMany({ where: { tenantId }, select: { id: true, name: true } } as any),
    ]);
    const sm = new Map<string, any>(stu.map((x: any) => [x.id, x]));
    const cm = new Map<string, string>(cls.map((x: any) => [x.id, x.name]));
    const secm = new Map<string, string>((sec as any[]).map((x: any) => [x.id, x.name]));
    const nameOf = (a?: string, b?: string) => (a && b && a.toLowerCase() === b.toLowerCase() ? a : `${a || ""} ${b || ""}`.trim());
    const results = enr.map((e: any) => {
      const st = sm.get(e.studentId);
      return { enrollmentId: e.id, studentId: e.studentId, name: nameOf(st?.firstName, st?.lastName) || "Unknown", admissionNo: st?.admissionNo || "", fatherName: "", className: cm.get(e.classId) || "", sectionName: secm.get(e.sectionId) || "" };
    }).sort((x: any, y: any) => x.name.localeCompare(y.name));
    return res.json({ success: true, results });
  } catch (err: any) {
    console.error("Transport student search error:", err?.message);
    return res.status(500).json({ success: false, message: "Could not search students" });
  }
});

// NEW one-screen Transport Overview (transport + transport fee) — GET /api/transport/overview?fresh=1
const overviewCache = new Map<string, { data: any; expiry: number }>();
router.get("/overview", async (req: any, res) => {
  try {
    const tenantId = req.tenantId || req.user?.tenantId;
    if (!tenantId) return res.status(403).json({ success: false, message: "Tenant context is missing." });
    const yearId = req.academicYearId || (req.query.academicYearId as string) || "";
    const key = `${tenantId}|${yearId || "all"}`;
    const hit = overviewCache.get(key);
    if (!req.query.fresh && hit && hit.expiry > Date.now()) return res.json({ success: true, data: forTransportStaff(req.user?.role, hit.data), _cached: true });
    const data = await getTransportOverview(tenantId, yearId || undefined);
    overviewCache.set(key, { data, expiry: Date.now() + 30000 });
    return res.json({ success: true, data: forTransportStaff(req.user?.role, data) });
  } catch (err: any) {
    console.error("Transport overview error:", err?.message);
    return res.status(500).json({ success: false, message: err?.message || "Could not load transport dashboard" });
  }
});

// Vehicles
router.post("/vehicles", transportController.createVehicle.bind(transportController));
router.get("/vehicles", transportController.getAllVehicles.bind(transportController));
router.get("/vehicles/:id", transportController.getVehicleById.bind(transportController));
router.put("/vehicles/:id", transportController.updateVehicle.bind(transportController));
router.delete("/vehicles/:id", transportController.deleteVehicle.bind(transportController));

// Routes
router.post("/routes", transportController.createRoute.bind(transportController));
router.get("/routes", transportController.getAllRoutes.bind(transportController));
router.get("/routes/:id", transportController.getRouteById.bind(transportController));
router.put("/routes/:id", transportController.updateRoute.bind(transportController));
router.delete("/routes/:id", transportController.deleteRoute.bind(transportController));

// Route Stops
router.post("/stops/:routeId", transportController.addStop.bind(transportController));
router.get("/stops/route/:routeId", transportController.getStopsByRoute.bind(transportController));
router.put("/stops/:id", transportController.updateStop.bind(transportController));
router.delete("/stops/:id", transportController.deleteStop.bind(transportController));

// Assignments — academic-year isolated
router.post("/assignments", academicYearController.createAssignment);
router.get("/assignments", academicYearController.getAllAssignments);
router.get("/assignments/:id", academicYearController.getAssignmentById);
router.put("/assignments/:id", academicYearController.updateAssignment);
router.post("/assignments/:id/sync-fee", academicYearController.resyncAssignmentFee);
router.get("/assignments/:id/fee-status", academicYearController.getAssignmentFeeStatus);
router.delete("/assignments/:id", academicYearController.unassignStudent);

// Attendance — resolved through year-scoped assignments
router.post("/attendance", academicYearController.markAttendance);
router.get("/attendance", academicYearController.getAttendance);

// Reports / Settings remain on the existing implementation for now.
router.get("/reports/:type", transportController.getReport.bind(transportController));
router.get("/settings", transportController.getSettings.bind(transportController));
router.put("/settings", transportController.updateSettings.bind(transportController));

export default router;

// Registration in app.ts / index.ts:
// app.use("/api/transport", transportRoutes);
