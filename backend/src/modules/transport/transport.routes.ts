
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

// NEW one-screen Transport Overview (transport + transport fee) — GET /api/transport/overview?fresh=1
const overviewCache = new Map<string, { data: any; expiry: number }>();
router.get("/overview", async (req: any, res) => {
  try {
    const tenantId = req.tenantId || req.user?.tenantId;
    if (!tenantId) return res.status(403).json({ success: false, message: "Tenant context is missing." });
    const yearId = req.academicYearId || (req.query.academicYearId as string) || "";
    const key = `${tenantId}|${yearId || "all"}`;
    const hit = overviewCache.get(key);
    if (!req.query.fresh && hit && hit.expiry > Date.now()) return res.json({ success: true, data: hit.data, _cached: true });
    const data = await getTransportOverview(tenantId, yearId || undefined);
    overviewCache.set(key, { data, expiry: Date.now() + 30000 });
    return res.json({ success: true, data });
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
