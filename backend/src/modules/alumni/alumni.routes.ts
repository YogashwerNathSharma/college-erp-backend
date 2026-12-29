import { Router } from "express";
import { createAlumni, getAlumni, updateAlumni, deleteAlumni } from "./alumni.controller";
import { authMiddleware } from "../../middleware/auth.middleware";
import { allowRoles } from "../../middleware/role.middleware";
import { resolveTenant } from "../../middleware/tenant.middleware";

// Mounted at /api/alumni, gated by moduleGate("alumni") in app.ts.
// Read is open to any authenticated tenant user; writes are ADMIN-only,
// same convention as department.routes.ts.
const router = Router();

router.get("/", authMiddleware, resolveTenant, getAlumni);
router.post("/", authMiddleware, allowRoles("ADMIN"), resolveTenant, createAlumni);
router.put("/:id", authMiddleware, allowRoles("ADMIN"), resolveTenant, updateAlumni);
router.delete("/:id", authMiddleware, allowRoles("ADMIN"), resolveTenant, deleteAlumni);

export default router;
