import { Router } from "express";
import {
  createApplication, getApplications, generateMeritList, setSeatMatrix,
  getSeatMatrix, allotSeat, linkApplicationToStudent,
} from "./merit-admissions.controller";
import { authMiddleware } from "../../middleware/auth.middleware";
import { allowRoles } from "../../middleware/role.middleware";
import { resolveTenant } from "../../middleware/tenant.middleware";

// Mounted at /api/merit, gated by moduleGate("merit-admissions").
// Endpoints match Implementation Blueprint v1.0 §6: POST /applications,
// POST /merit-list/generate, GET /seat-matrix, POST /counseling/allot
// (+ GET /applications and a seat-matrix setter, needed to actually use
// the above, plus a student-linking endpoint to close the loop).
const router = Router();

router.get("/applications", authMiddleware, resolveTenant, getApplications);
router.post("/applications", authMiddleware, allowRoles("ADMIN"), resolveTenant, createApplication);
router.post("/applications/:id/link-student", authMiddleware, allowRoles("ADMIN"), resolveTenant, linkApplicationToStudent);
router.post("/merit-list/generate", authMiddleware, allowRoles("ADMIN"), resolveTenant, generateMeritList);
router.get("/seat-matrix", authMiddleware, resolveTenant, getSeatMatrix);
router.post("/seat-matrix", authMiddleware, allowRoles("ADMIN"), resolveTenant, setSeatMatrix);
router.post("/counseling/allot", authMiddleware, allowRoles("ADMIN"), resolveTenant, allotSeat);

export default router;
