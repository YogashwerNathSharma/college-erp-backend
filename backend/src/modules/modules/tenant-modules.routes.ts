import express from "express";
import { authMiddleware } from "../../middleware/auth.middleware";
import { allowRoles } from "../../middleware/role.middleware";
import { verifySuperAdmin } from "../../middleware/superAdmin.middleware";
import { superAdminIpAllowlist } from "../../middleware/ipAllowlist.middleware";
import { superAdminAudit } from "../../middleware/superAdminAudit.middleware";
import {
  getMyPermittedModules,
  assignModules,
  getModulesTenantStatus,
} from "./tenant-modules.controller";

// ═══════════════════════════════════════════════════════════
// TENANT MODULE ROUTES
// ═══════════════════════════════════════════════════════════

const router = express.Router();

// 🔓 Tenant-facing (any authenticated user can check their modules)
router.get("/permitted", authMiddleware, getMyPermittedModules);

// 🔐 Super Admin only
// NOTE: this router is mounted at "/api/modules" with NO middleware in
// app.ts (unlike every other Super Admin route, which gets verifySuperAdmin
// + superAdminIpAllowlist + superAdminAudit at the app.ts mount). Apply the
// same God-Mode stack here, inline, so these two routes aren't the odd ones
// out that skip IP allowlisting and audit logging.
router.post("/assign", authMiddleware, allowRoles("SUPER_ADMIN"), verifySuperAdmin, superAdminIpAllowlist, superAdminAudit, assignModules);
router.get("/tenant-status/:tenantId", authMiddleware, allowRoles("SUPER_ADMIN"), verifySuperAdmin, superAdminIpAllowlist, superAdminAudit, getModulesTenantStatus);

export default router;
