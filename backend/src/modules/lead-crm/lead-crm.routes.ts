import { Router } from "express";
import {
  createLead, getLeads, getPipeline, updateLeadStage, addFollowUp, convertLead, deleteLead,
} from "./lead-crm.controller";
import { authMiddleware } from "../../middleware/auth.middleware";
import { allowRoles } from "../../middleware/role.middleware";
import { resolveTenant } from "../../middleware/tenant.middleware";

// Mounted at /api/leads, gated by moduleGate("lead-crm") in app.ts.
// Endpoints match Implementation Blueprint v1.0 §6 exactly:
// GET /, POST /, GET /pipeline, PUT /:id/stage, POST /:id/follow-up, POST /:id/convert
const router = Router();

router.get("/", authMiddleware, resolveTenant, getLeads);
router.get("/pipeline", authMiddleware, resolveTenant, getPipeline);
router.post("/", authMiddleware, allowRoles("ADMIN", "COUNSELOR"), resolveTenant, createLead);
router.put("/:id/stage", authMiddleware, allowRoles("ADMIN", "COUNSELOR"), resolveTenant, updateLeadStage);
router.post("/:id/follow-up", authMiddleware, allowRoles("ADMIN", "COUNSELOR"), resolveTenant, addFollowUp);
router.post("/:id/convert", authMiddleware, allowRoles("ADMIN", "COUNSELOR"), resolveTenant, convertLead);
router.delete("/:id", authMiddleware, allowRoles("ADMIN"), resolveTenant, deleteLead);

export default router;
