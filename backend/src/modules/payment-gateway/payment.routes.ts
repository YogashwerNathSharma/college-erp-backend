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

// Payment operations. create-order/verify are also opened to STUDENT/PARENT
// so they can pay fees online themselves — the controller enforces that a
// STUDENT/PARENT can only create an order for their OWN linked student.
const SELF_PAY_ROLES = allowRoles("ADMIN", "TENANT_ADMIN", "FOUNDER", "PRINCIPAL", "ACCOUNTANT", "SUPER_ADMIN", "STUDENT", "PARENT");
router.post("/create-order", SELF_PAY_ROLES, createOrder);
router.post("/verify", SELF_PAY_ROLES, verifyPayment);
router.post("/refund/:id", allowRoles("ADMIN", "SUPER_ADMIN"), initiateRefund);
router.get("/transactions", FINANCE_GATEWAY_ROLES, getTransactions);
router.post("/link", FINANCE_GATEWAY_ROLES, generatePaymentLink);
router.get("/stats", FINANCE_GATEWAY_ROLES, getPaymentStats);

// Configuration (admin only)
router.get("/config", allowRoles("ADMIN", "SUPER_ADMIN"), getConfig);
router.put("/config", allowRoles("ADMIN", "SUPER_ADMIN"), updateConfig);

export default router;
