import { Router } from "express";
import {
  createRule, getRules, calculateMonthlyPayout, getStatements, approveStatement, markStatementPaid,
} from "./faculty-payouts.controller";
import { authMiddleware } from "../../middleware/auth.middleware";
import { allowRoles } from "../../middleware/role.middleware";
import { resolveTenant } from "../../middleware/tenant.middleware";

// Mounted at /api/faculty-payouts, gated by moduleGate("faculty-payouts").
// Endpoints match Implementation Blueprint v1.0 §6: GET /rules,
// POST /rules, POST /calculate-monthly, GET /statements, POST /approve
// (+ a PAID counterpart, not in the blueprint's short list but needed to
// close the loop once a statement is approved).
const router = Router();

router.get("/rules", authMiddleware, resolveTenant, getRules);
router.post("/rules", authMiddleware, allowRoles("ADMIN"), resolveTenant, createRule);
router.post("/calculate-monthly", authMiddleware, allowRoles("ADMIN"), resolveTenant, calculateMonthlyPayout);
router.get("/statements", authMiddleware, resolveTenant, getStatements);
router.post("/statements/:id/approve", authMiddleware, allowRoles("ADMIN"), resolveTenant, approveStatement);
router.post("/statements/:id/mark-paid", authMiddleware, allowRoles("ADMIN"), resolveTenant, markStatementPaid);

export default router;
