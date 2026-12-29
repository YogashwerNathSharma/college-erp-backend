import { Router } from "express";
import {
  sendNotification,
  sendBulkNotification,
  getQueue,
  retryFailed,
  cancelQueued,
  getLogs,
  getInAppNotifications,
  markAsRead,
  dismissNotification,
  createInAppNotification,
  createSchedule,
  getSchedules,
  updateSchedule,
  deleteSchedule,
  getChannelConfigs,
  upsertChannelConfig,
  testChannel,
  getDashboardStats,
} from "./notification.controller";

import { authMiddleware } from '../../middleware/auth.middleware';
import { resolveTenant } from '../../middleware/tenant.middleware';
import { allowRoles } from '../../middleware/role.middleware';

const router = Router();

// Auth + Tenant middleware
router.use(authMiddleware);
router.use(resolveTenant);

// This router previously had NO role check at all beyond "logged in to this
// tenant" — any STUDENT/PARENT/TEACHER could rewrite the SMS/Email/WhatsApp
// provider baseUrl/apiKey/apiSecret and trigger a server-side test fetch to
// an attacker-supplied URL carrying the real apiKey as a bearer token
// (SSRF + credential exfiltration), plus send arbitrary bulk
// notifications. Everything administrative here is now staff-only; only
// the in-app notification endpoints (scoped to the caller's own userId in
// the controller) stay open to any authenticated user.
const NOTIFICATION_ADMIN_ROLES = allowRoles("ADMIN", "TENANT_ADMIN", "FOUNDER", "PRINCIPAL", "SUPER_ADMIN");

// Dashboard
router.get("/dashboard", NOTIFICATION_ADMIN_ROLES, getDashboardStats);

// Send
router.post("/send", NOTIFICATION_ADMIN_ROLES, sendNotification);
router.post("/bulk", NOTIFICATION_ADMIN_ROLES, sendBulkNotification);

// Queue management
router.get("/queue", NOTIFICATION_ADMIN_ROLES, getQueue);
router.post("/queue/:id/retry", NOTIFICATION_ADMIN_ROLES, retryFailed);
router.post("/queue/:id/cancel", NOTIFICATION_ADMIN_ROLES, cancelQueued);

// Logs
router.get("/logs", NOTIFICATION_ADMIN_ROLES, getLogs);

// In-App Notifications — scoped to the caller's own userId in the controller.
router.get("/in-app", getInAppNotifications);
router.post("/in-app", createInAppNotification);
router.put("/in-app/:id/read", markAsRead);
router.put("/in-app/:id/dismiss", dismissNotification);

// Schedules
router.post("/schedules", NOTIFICATION_ADMIN_ROLES, createSchedule);
router.get("/schedules", NOTIFICATION_ADMIN_ROLES, getSchedules);
router.put("/schedules/:id", NOTIFICATION_ADMIN_ROLES, updateSchedule);
router.delete("/schedules/:id", NOTIFICATION_ADMIN_ROLES, deleteSchedule);

// Channel Configuration — holds live provider API keys/secrets; staff-only.
router.get("/config", NOTIFICATION_ADMIN_ROLES, getChannelConfigs);
router.put("/config/:channel", NOTIFICATION_ADMIN_ROLES, upsertChannelConfig);
router.post("/config/:channel/test", NOTIFICATION_ADMIN_ROLES, testChannel);

export default router;
