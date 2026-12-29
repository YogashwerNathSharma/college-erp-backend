import { Router } from "express";
import { createPlan, getPlans, recordPdc, markInstallmentPaid, sweepOverdue, checkLockStatus } from "./fee-emi.controller";
import { authMiddleware } from "../../middleware/auth.middleware";
import { allowRoles } from "../../middleware/role.middleware";
import { resolveTenant } from "../../middleware/tenant.middleware";

// Mounted at /api/fee-emi, gated by moduleGate("fee-emi") — a slug ONLY
// in Coaching's default template, so School/College/University never
// see or call any of this.
const router = Router();

router.get("/plans", authMiddleware, resolveTenant, getPlans);
router.post("/plans", authMiddleware, allowRoles("ADMIN"), resolveTenant, createPlan);
router.put("/installments/:installmentId/pdc", authMiddleware, allowRoles("ADMIN"), resolveTenant, recordPdc);
router.post("/installments/:installmentId/mark-paid", authMiddleware, allowRoles("ADMIN"), resolveTenant, markInstallmentPaid);
router.post("/sweep-overdue", authMiddleware, allowRoles("ADMIN"), resolveTenant, sweepOverdue);
router.get("/lock-status/:studentId", authMiddleware, resolveTenant, checkLockStatus);

export default router;
