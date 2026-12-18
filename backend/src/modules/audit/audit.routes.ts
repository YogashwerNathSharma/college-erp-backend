import { Router } from "express";
import {
  getAuditLogs,
  getAuditLogDetail,
  getUserActivity,
  getLoginHistory,
  rollbackChange,
  getAuditStats,
} from "./audit.controller";

import { authMiddleware } from '../../middleware/auth.middleware';
import { resolveTenant } from '../../middleware/tenant.middleware';

const router = Router({ mergeParams: true });

// Only these roles may use the audit trail (everyone else gets 403).
const AUDIT_ROLES = new Set(["SUPER_ADMIN", "FOUNDER", "ADMIN", "PRINCIPAL"]);
const requireAuditRole = (req: any, res: any, next: any) => {
  const role = String(req.user?.role || "").toUpperCase();
  if (!AUDIT_ROLES.has(role)) return res.status(403).json({ success: false, message: "Not allowed" });
  next();
};

// Dashboard stats
router.use(authMiddleware);
router.use(requireAuditRole);
router.use(resolveTenant);

router.get("/stats", getAuditStats);

// Login history
router.get("/login-history", getLoginHistory);

// Audit logs CRUD
router.get("/logs", getAuditLogs);
router.get("/logs/:id", getAuditLogDetail);

// User activity
router.get("/user/:userId", getUserActivity);

// Rollback action
router.post("/rollback/:id", rollbackChange);

export default router;
