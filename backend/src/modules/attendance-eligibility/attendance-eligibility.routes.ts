import { Router } from "express";
import {
  setRule, evaluateStudent, evaluateClass, getDebarredList, requestCondonation, resolveCondonation,
} from "./attendance-eligibility.controller";
import { authMiddleware } from "../../middleware/auth.middleware";
import { allowRoles } from "../../middleware/role.middleware";
import { resolveTenant } from "../../middleware/tenant.middleware";

// Mounted at /api/attendance-eligibility, gated by
// moduleGate("attendance-eligibility") — College/University-only by
// default template, so School never reaches any of this.
const router = Router();

router.post("/rule", authMiddleware, allowRoles("ADMIN"), resolveTenant, setRule);
router.post("/evaluate", authMiddleware, allowRoles("ADMIN"), resolveTenant, evaluateStudent);
router.post("/evaluate-class", authMiddleware, allowRoles("ADMIN"), resolveTenant, evaluateClass);
router.get("/debarred", authMiddleware, resolveTenant, getDebarredList);
router.post("/records/:recordId/condonation-request", authMiddleware, resolveTenant, requestCondonation);
router.put("/records/:recordId/condonation-resolve", authMiddleware, allowRoles("ADMIN"), resolveTenant, resolveCondonation);

export default router;
