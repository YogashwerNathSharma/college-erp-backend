import { Router } from "express";
import {
  createOrder,
  verifyPayment,
  webhookHandler,
  initiateRefund,
  getTransactions,
  generatePaymentLink,
  getConfig,
  updateConfig,
  getPaymentStats,
} from "./payment.controller";
import { authMiddleware } from "../../middleware/auth.middleware";
import { resolveTenant } from "../../middleware/tenant.middleware";
import { allowRoles } from "../../middleware/role.middleware";

const router = Router();

// Webhook (NO auth - called by Razorpay directly)
router.post("/webhook", webhookHandler);

// All other routes need authentication
router.use(authMiddleware);
router.use(resolveTenant);

const FINANCE_GATEWAY_ROLES = allowRoles("ADMIN", "TENANT_ADMIN", "FOUNDER", "PRINCIPAL", "ACCOUNTANT", "SUPER_ADMIN");

// Payment operations
router.post("/create-order", FINANCE_GATEWAY_ROLES, createOrder);
router.post("/verify", FINANCE_GATEWAY_ROLES, verifyPayment);
router.post("/refund/:id", allowRoles("ADMIN", "SUPER_ADMIN"), initiateRefund);
router.get("/transactions", FINANCE_GATEWAY_ROLES, getTransactions);
router.post("/link", FINANCE_GATEWAY_ROLES, generatePaymentLink);
router.get("/stats", FINANCE_GATEWAY_ROLES, getPaymentStats);

// Configuration (admin only)
router.get("/config", allowRoles("ADMIN", "SUPER_ADMIN"), getConfig);
router.put("/config", allowRoles("ADMIN", "SUPER_ADMIN"), updateConfig);

export default router;
