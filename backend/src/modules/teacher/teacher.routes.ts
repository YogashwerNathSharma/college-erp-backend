import express from "express";
import { create, getAll, getById, update, partialUpdate, remove, upload, dashboard, setActive } from "./teacher.controller";
import { getTeacherAdminOverview } from "./teacher-overview.service";
import { saveAssignments } from "./teacher.assignment.controller";
import { uploadMyPhoto, getMyPhoto } from "./teacher.me.controller";
import { getStudentFeesSummary } from "./studentFees.controller";
import { migrateTeacherEmails } from "./teacherEmailMigration.service";
import { authMiddleware } from "../../middleware/auth.middleware";
import { resolveTenant } from "../../middleware/tenant.middleware";
import { resolveAcademicYear, requireAcademicYear } from "../../middleware/academicYear.middleware";
import { allowRoles } from "../../middleware/role.middleware";
import { requireAnyPermission } from "../../middleware/permission.middleware";
import { requirePermission } from "../../middleware/permission.middleware";
import { checkLimit } from "../../middleware/subscriptionLimit.middleware";

const router = express.Router();

// DASHBOARD (must be before /:id to avoid matching "dashboard" as an id)
router.get("/dashboard", authMiddleware, resolveTenant, resolveAcademicYear, requireAcademicYear, dashboard);

// NEW admin Teacher Dashboard — one call for the whole screen (must be before /:id)
// GET /api/teacher/admin-overview?fresh=1
const teacherOverviewCache = new Map<string, { data: any; expiry: number }>();
router.get("/admin-overview", authMiddleware, resolveTenant, resolveAcademicYear, requireAcademicYear, async (req: any, res) => {
  try {
    const tenantId = req.tenantId || req.user?.tenantId;
    if (!tenantId) return res.status(403).json({ success: false, message: "Tenant context is missing." });
    const yearId = req.academicYearId || (req.query.academicYearId as string) || "";
    const key = `${tenantId}|${yearId || "all"}`;
    const hit = teacherOverviewCache.get(key);
    if (!req.query.fresh && hit && hit.expiry > Date.now()) return res.json({ success: true, data: hit.data, _cached: true });
    const data = await getTeacherAdminOverview(tenantId, yearId || undefined);
    teacherOverviewCache.set(key, { data, expiry: Date.now() + 60000 });
    return res.json({ success: true, data });
  } catch (err: any) {
    console.error("Teacher overview error:", err?.message);
    return res.status(500).json({ success: false, message: err?.message || "Could not load teacher dashboard" });
  }
});

// Student fees (due/paid) for ONE section \u2014 teacher sees only their own class-teacher section.
// Must stay before "/:id" since it is a static sub-path.
router.get(
  "/student-fees",
  authMiddleware,
  resolveTenant,
  resolveAcademicYear,
  requireAcademicYear,
  requireAnyPermission("fees.view", "fees.collect"),
  getStudentFeesSummary
);

// Logged-in teacher uploads their OWN photo (before /:id routes)
router.get("/me/photo", authMiddleware, resolveTenant, resolveAcademicYear, getMyPhoto);

router.post(
  "/me/photo",
  authMiddleware,
  resolveTenant,
  resolveAcademicYear,
  upload.single("photo"),
  uploadMyPhoto
);

// Teacher management is available to both institution admins and super admins.
const teacherAdminRoles = allowRoles("ADMIN", "SUPER_ADMIN");

// Convert old teacher emails to firstname+lastname+year@rms.com (login ID).
// POST /api/teacher/migrate-emails           -> preview (nothing saved)
// POST /api/teacher/migrate-emails?apply=1   -> really update Teacher + login User
router.post("/migrate-emails", authMiddleware, teacherAdminRoles, resolveTenant, async (req: any, res) => {
  try {
    const tenantId = req.tenantId || req.user?.tenantId;
    if (!tenantId) return res.status(400).json({ success: false, message: "Tenant not found" });
    const apply = ["1", "true", "yes"].includes(String(req.query.apply || req.body?.apply || "").toLowerCase());
    const data = await migrateTeacherEmails(String(tenantId), apply);
    return res.json({ success: true, data });
  } catch (e: any) {
    return res.status(500).json({ success: false, message: e?.message || "Migration failed" });
  }
});

router.post(
  "/",
  authMiddleware,
  teacherAdminRoles,
  resolveTenant,
  upload.single("photo"),
  resolveAcademicYear,
  requireAcademicYear,
  checkLimit("teachers"),
  create
);

router.get("/", authMiddleware, resolveTenant, resolveAcademicYear, requireAcademicYear, getAll);

router.get("/:id", authMiddleware, resolveTenant, resolveAcademicYear, requireAcademicYear, getById);

// Dedicated subject-assignment write endpoint. Keep it before /:id PUT/PATCH.
router.post(
  "/:id/assignments",
  authMiddleware,
  teacherAdminRoles,
  resolveTenant,
  resolveAcademicYear,
  requireAcademicYear,
  saveAssignments
);

router.put(
  "/:id",
  authMiddleware,
  teacherAdminRoles,
  resolveTenant,
  upload.single("photo"),
  resolveAcademicYear,
  requireAcademicYear,
  update
);

router.patch(
  "/:id",
  authMiddleware,
  teacherAdminRoles,
  resolveTenant,
  upload.single("photo"),
  resolveAcademicYear,
  requireAcademicYear,
  partialUpdate
);

router.delete("/:id", authMiddleware, teacherAdminRoles, resolveTenant, resolveAcademicYear, requireAcademicYear, remove);
// Deactivate / activate a teacher (frees subjects, class-teacher post, timetable on deactivate)
router.patch("/:id/active", authMiddleware, teacherAdminRoles, resolveTenant, resolveAcademicYear, requireAcademicYear, setActive);

export default router;
