import { Router } from "express";
import {
  createLedgerEntry, getLedgerEntries, generateUc, getUcs, submitUc, approveUc,
  createTender, getTenders, publishTender, awardTender,
  createPo, getPos, recordGrn, closePo,
  createStipend, getStipends, payStipend,
} from "./fund-accounting.controller";
import { authMiddleware } from "../../middleware/auth.middleware";
import { allowRoles } from "../../middleware/role.middleware";
import { resolveTenant } from "../../middleware/tenant.middleware";

// Mounted at /api/fund-accounting, gated by moduleGate("fund-accounting").
const router = Router();

router.get("/ledger", authMiddleware, resolveTenant, getLedgerEntries);
router.post("/ledger", authMiddleware, allowRoles("ADMIN"), resolveTenant, createLedgerEntry);

router.get("/uc", authMiddleware, resolveTenant, getUcs);
router.post("/uc", authMiddleware, allowRoles("ADMIN"), resolveTenant, generateUc);
router.post("/uc/:id/submit", authMiddleware, allowRoles("ADMIN"), resolveTenant, submitUc);
router.post("/uc/:id/approve", authMiddleware, allowRoles("ADMIN"), resolveTenant, approveUc);

router.get("/tenders", authMiddleware, resolveTenant, getTenders);
router.post("/tenders", authMiddleware, allowRoles("ADMIN"), resolveTenant, createTender);
router.post("/tenders/:id/publish", authMiddleware, allowRoles("ADMIN"), resolveTenant, publishTender);
router.post("/tenders/:id/award", authMiddleware, allowRoles("ADMIN"), resolveTenant, awardTender);

router.get("/purchase-orders", authMiddleware, resolveTenant, getPos);
router.post("/purchase-orders", authMiddleware, allowRoles("ADMIN"), resolveTenant, createPo);
router.post("/purchase-orders/:id/grn", authMiddleware, allowRoles("ADMIN"), resolveTenant, recordGrn);
router.post("/purchase-orders/:id/close", authMiddleware, allowRoles("ADMIN"), resolveTenant, closePo);

router.get("/stipends", authMiddleware, resolveTenant, getStipends);
router.post("/stipends", authMiddleware, allowRoles("ADMIN"), resolveTenant, createStipend);
router.post("/stipends/:id/pay", authMiddleware, allowRoles("ADMIN"), resolveTenant, payStipend);

export default router;
