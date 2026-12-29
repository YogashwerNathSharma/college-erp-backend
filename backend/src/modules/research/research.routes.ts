import { Router } from "express";
import {
  createResearchPublication,
  getResearchPublications,
  updateResearchPublication,
  deleteResearchPublication,
} from "./research.controller";
import { authMiddleware } from "../../middleware/auth.middleware";
import { allowRoles } from "../../middleware/role.middleware";
import { resolveTenant } from "../../middleware/tenant.middleware";

// Mounted at /api/research-publications, gated by moduleGate("research-publications").
const router = Router();

router.get("/", authMiddleware, resolveTenant, getResearchPublications);
router.post("/", authMiddleware, allowRoles("ADMIN", "TEACHER"), resolveTenant, createResearchPublication);
router.put("/:id", authMiddleware, allowRoles("ADMIN", "TEACHER"), resolveTenant, updateResearchPublication);
router.delete("/:id", authMiddleware, allowRoles("ADMIN"), resolveTenant, deleteResearchPublication);

export default router;
