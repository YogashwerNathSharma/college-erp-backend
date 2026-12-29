import { Router } from "express";
import {
  createDepartment,
  getDepartments,
  updateDepartment,
  deleteDepartment,
  assignClassToDepartment,
} from "./department.controller";
import { authMiddleware } from "../../middleware/auth.middleware";
import { allowRoles } from "../../middleware/role.middleware";
import { resolveTenant } from "../../middleware/tenant.middleware";

// ═══════════════════════════════════════════════════════════════════════
// DEPARTMENT ROUTES — Multi-Tenant Multi-SaaS Phase T3
// Mounted at /api/departments, gated by moduleGate("master-data") in
// app.ts (master-data is already default-ON for all 4 institution types,
// so no new module assignment is needed for any existing tenant).
// Read is open to any authenticated tenant user (same as Class/Section);
// writes are ADMIN-only, same convention as class.routes.ts/section.routes.ts.
// ═══════════════════════════════════════════════════════════════════════

const router = Router();

router.get("/", authMiddleware, resolveTenant, getDepartments);
router.post("/", authMiddleware, allowRoles("ADMIN"), resolveTenant, createDepartment);
router.put("/:id", authMiddleware, allowRoles("ADMIN"), resolveTenant, updateDepartment);
router.delete("/:id", authMiddleware, allowRoles("ADMIN"), resolveTenant, deleteDepartment);
router.post("/assign-class", authMiddleware, allowRoles("ADMIN"), resolveTenant, assignClassToDepartment);

export default router;
