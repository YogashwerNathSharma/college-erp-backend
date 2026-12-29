import { Router } from "express";
import {
  createCollege, getColleges, inspectCollege, renewCollege,
  submitExamFormBatch, getExamFormBatches, approveExamFormBatch,
} from "./affiliation.controller";
import { authMiddleware } from "../../middleware/auth.middleware";
import { allowRoles } from "../../middleware/role.middleware";
import { resolveTenant } from "../../middleware/tenant.middleware";

// Mounted at /api/affiliation, gated by moduleGate("affiliation").
// Endpoints match Implementation Blueprint v1.0 §6: GET/POST /colleges,
// POST /:id/inspect, PUT /:id/renew, POST /:id/exam-forms/approve
// (+ exam-form submission and listing, needed to make approve useful).
const router = Router();

router.get("/colleges", authMiddleware, resolveTenant, getColleges);
router.post("/colleges", authMiddleware, allowRoles("ADMIN"), resolveTenant, createCollege);
router.post("/colleges/:id/inspect", authMiddleware, allowRoles("ADMIN"), resolveTenant, inspectCollege);
router.put("/colleges/:id/renew", authMiddleware, allowRoles("ADMIN"), resolveTenant, renewCollege);
router.post("/colleges/:id/exam-forms", authMiddleware, allowRoles("ADMIN"), resolveTenant, submitExamFormBatch);
router.get("/exam-forms", authMiddleware, resolveTenant, getExamFormBatches);
router.post("/exam-forms/:batchId/approve", authMiddleware, allowRoles("ADMIN"), resolveTenant, approveExamFormBatch);

export default router;
