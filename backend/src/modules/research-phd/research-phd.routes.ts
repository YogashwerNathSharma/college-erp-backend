import { Router } from "express";
import {
  createScholar, getScholars, updateScholarStage, recordPlagiarism, createGrant, getGrants, recordUtilization,
} from "./research-phd.controller";
import { authMiddleware } from "../../middleware/auth.middleware";
import { allowRoles } from "../../middleware/role.middleware";
import { resolveTenant } from "../../middleware/tenant.middleware";

// Mounted at /api/research, gated by moduleGate("research-phd").
// Endpoints match Implementation Blueprint v1.0 §6: GET/POST /scholars,
// PUT /scholars/:id/stage, POST /thesis/plagiarism, GET/POST /grants
// (+ a utilization recorder, needed to make grants useful).
const router = Router();

router.get("/scholars", authMiddleware, resolveTenant, getScholars);
router.post("/scholars", authMiddleware, allowRoles("ADMIN"), resolveTenant, createScholar);
router.put("/scholars/:id/stage", authMiddleware, allowRoles("ADMIN", "TEACHER"), resolveTenant, updateScholarStage);
router.post("/scholars/:id/thesis/plagiarism", authMiddleware, allowRoles("ADMIN", "TEACHER"), resolveTenant, recordPlagiarism);
router.get("/grants", authMiddleware, resolveTenant, getGrants);
router.post("/grants", authMiddleware, allowRoles("ADMIN"), resolveTenant, createGrant);
router.post("/grants/:id/utilize", authMiddleware, allowRoles("ADMIN"), resolveTenant, recordUtilization);

export default router;
