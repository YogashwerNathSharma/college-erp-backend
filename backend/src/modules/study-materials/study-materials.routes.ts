import { Router } from "express";
import {
  createKit, getKits, issueKit, updateDispatch, getInventory, getIssuesForKit,
} from "./study-materials.controller";
import { authMiddleware } from "../../middleware/auth.middleware";
import { allowRoles } from "../../middleware/role.middleware";
import { resolveTenant } from "../../middleware/tenant.middleware";

// Mounted at /api/materials, gated by moduleGate("study-materials").
// Endpoints match Implementation Blueprint v1.0 §6: GET /kits,
// POST /kits, POST /issue, POST /dispatch, GET /inventory.
const router = Router();

router.get("/kits", authMiddleware, resolveTenant, getKits);
router.post("/kits", authMiddleware, allowRoles("ADMIN"), resolveTenant, createKit);
router.get("/kits/:kitId/issues", authMiddleware, allowRoles("ADMIN"), resolveTenant, getIssuesForKit);
router.post("/issue", authMiddleware, allowRoles("ADMIN"), resolveTenant, issueKit);
router.post("/dispatch/:issueId", authMiddleware, allowRoles("ADMIN"), resolveTenant, updateDispatch);
router.get("/inventory", authMiddleware, resolveTenant, getInventory);

export default router;
