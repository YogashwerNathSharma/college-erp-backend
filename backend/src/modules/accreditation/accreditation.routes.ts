import { Router } from "express";
import {
  computeAttainment, createEvidence, getEvidence, createCommittee,
  getCommittees, getNaacExport, getNirfSummary,
} from "./accreditation.controller";
import { authMiddleware } from "../../middleware/auth.middleware";
import { allowRoles } from "../../middleware/role.middleware";
import { resolveTenant } from "../../middleware/tenant.middleware";

// Mounted at /api/accreditation, gated by moduleGate("accreditation").
// Endpoints match Implementation Blueprint v1.0 §6: GET/POST /co-po
// (co-po mapping itself is managed via cbcs-curriculum's own endpoint —
// this module's /attainment recomputes it), GET /attainment/:courseId,
// GET /naac-export, GET /nirf-summary (+ evidence vault and statutory
// committee registry, needed to make an export meaningful).
const router = Router();

router.post("/attainment/:courseId/compute", authMiddleware, allowRoles("ADMIN"), resolveTenant, computeAttainment);
router.get("/evidence", authMiddleware, resolveTenant, getEvidence);
router.post("/evidence", authMiddleware, allowRoles("ADMIN"), resolveTenant, createEvidence);
router.get("/committees", authMiddleware, resolveTenant, getCommittees);
router.post("/committees", authMiddleware, allowRoles("ADMIN"), resolveTenant, createCommittee);
router.get("/naac-export", authMiddleware, allowRoles("ADMIN"), resolveTenant, getNaacExport);
router.get("/nirf-summary", authMiddleware, allowRoles("ADMIN"), resolveTenant, getNirfSummary);

export default router;
