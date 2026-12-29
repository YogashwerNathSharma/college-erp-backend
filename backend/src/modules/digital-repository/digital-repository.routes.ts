import { Router } from "express";
import {
  createItem, getItems, updateItem,
  requestLoan, getLoans, approveLoan, rejectLoan, dispatchLoan, returnLoan,
} from "./digital-repository.controller";
import { authMiddleware } from "../../middleware/auth.middleware";
import { allowRoles } from "../../middleware/role.middleware";
import { resolveTenant } from "../../middleware/tenant.middleware";

// Mounted at /api/digital-repository, gated by moduleGate("digital-repository").
const router = Router();

router.get("/items", authMiddleware, resolveTenant, getItems);
router.post("/items", authMiddleware, allowRoles("ADMIN"), resolveTenant, createItem);
router.put("/items/:id", authMiddleware, allowRoles("ADMIN"), resolveTenant, updateItem);

router.get("/loans", authMiddleware, resolveTenant, getLoans);
router.post("/loans", authMiddleware, resolveTenant, requestLoan);
router.post("/loans/:id/approve", authMiddleware, allowRoles("ADMIN"), resolveTenant, approveLoan);
router.post("/loans/:id/reject", authMiddleware, allowRoles("ADMIN"), resolveTenant, rejectLoan);
router.post("/loans/:id/dispatch", authMiddleware, allowRoles("ADMIN"), resolveTenant, dispatchLoan);
router.post("/loans/:id/return", authMiddleware, allowRoles("ADMIN"), resolveTenant, returnLoan);

export default router;
