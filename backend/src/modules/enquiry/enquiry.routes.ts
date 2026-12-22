import { Router } from "express";
import { authMiddleware } from "../../middleware/auth.middleware";
import { resolveTenant } from "../../middleware/tenant.middleware";
import { resolveAcademicYear } from "../../middleware/academicYear.middleware";
import { requirePermission } from "../../middleware/permission.middleware";
import {
  listEnquiries,
  getEnquiry,
  createEnquiry,
  updateEnquiry,
  addFollowUp,
  markLost,
  convertEnquiry,
  getEnquiryStats,
} from "./enquiry.controller";

const router = Router();

// Same middleware chain as library.routes.ts: auth + tenant + academic year on every route.
router.use(authMiddleware);
router.use(resolveTenant, resolveAcademicYear);

// GET /api/enquiry/stats — funnel (New -> Contacted -> Visit -> Admitted/Lost), conversion %
router.get("/stats", requirePermission("enquiry.view"), getEnquiryStats);

// GET /api/enquiry — list (filters: status, source, assignedTo, academicYearId, q)
router.get("/", requirePermission("enquiry.view"), listEnquiries);

// GET /api/enquiry/:id — single + follow-up history
router.get("/:id", requirePermission("enquiry.view"), getEnquiry);

// POST /api/enquiry — new enquiry (reception/admission staff)
router.post("/", requirePermission("enquiry.manage"), createEnquiry);

// PUT /api/enquiry/:id — edit details / status / assignee
router.put("/:id", requirePermission("enquiry.manage"), updateEnquiry);

// POST /api/enquiry/:id/follow-up — add a follow-up note, moves NEW -> CONTACTED
router.post("/:id/follow-up", requirePermission("enquiry.manage"), addFollowUp);

// POST /api/enquiry/:id/lost — mark as lost (did not convert)
router.post("/:id/lost", requirePermission("enquiry.manage"), markLost);

// POST /api/enquiry/:id/convert — converts to a real Student via the admission flow
router.post("/:id/convert", requirePermission("enquiry.manage"), convertEnquiry);

export default router;
