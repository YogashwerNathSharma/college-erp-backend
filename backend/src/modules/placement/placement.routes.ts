import { Router } from "express";
import {
  createDrive, getDrives, updateDrive, deleteDrive,
  addRecord, updateRecord, deleteRecord,
  upsertResume, getResume, checkEligibility,
  createRound, getRounds, setRoundResult, getRoundResults,
  createOffer, getOffers, updateOfferStatus,
  createInternship, getInternships, updateInternship,
  getPlacementAnalytics,
} from "./placement.controller";
import { authMiddleware } from "../../middleware/auth.middleware";
import { allowRoles } from "../../middleware/role.middleware";
import { resolveTenant } from "../../middleware/tenant.middleware";

// Mounted at /api/placements, gated by moduleGate("placement").
const router = Router();

router.get("/drives", authMiddleware, resolveTenant, getDrives);
router.post("/drives", authMiddleware, allowRoles("ADMIN"), resolveTenant, createDrive);
router.put("/drives/:id", authMiddleware, allowRoles("ADMIN"), resolveTenant, updateDrive);
router.delete("/drives/:id", authMiddleware, allowRoles("ADMIN"), resolveTenant, deleteDrive);

router.post("/drives/:driveId/records", authMiddleware, allowRoles("ADMIN"), resolveTenant, addRecord);
router.put("/records/:recordId", authMiddleware, allowRoles("ADMIN"), resolveTenant, updateRecord);
router.delete("/records/:recordId", authMiddleware, allowRoles("ADMIN"), resolveTenant, deleteRecord);

// Blueprint v1.0 §2.3 additions
router.post("/resumes", authMiddleware, resolveTenant, upsertResume);
router.get("/resumes/:studentId", authMiddleware, resolveTenant, getResume);
router.get("/drives/:driveId/eligibility/:studentId", authMiddleware, resolveTenant, checkEligibility);

router.post("/drives/:driveId/rounds", authMiddleware, allowRoles("ADMIN"), resolveTenant, createRound);
router.get("/drives/:driveId/rounds", authMiddleware, resolveTenant, getRounds);
router.put("/records/:recordId/rounds/:roundId", authMiddleware, allowRoles("ADMIN"), resolveTenant, setRoundResult);
router.get("/records/:recordId/rounds", authMiddleware, resolveTenant, getRoundResults);

router.post("/offers", authMiddleware, allowRoles("ADMIN"), resolveTenant, createOffer);
router.get("/offers", authMiddleware, resolveTenant, getOffers);
router.put("/offers/:id/status", authMiddleware, allowRoles("ADMIN"), resolveTenant, updateOfferStatus);

router.post("/internships", authMiddleware, allowRoles("ADMIN"), resolveTenant, createInternship);
router.get("/internships", authMiddleware, resolveTenant, getInternships);
router.put("/internships/:id", authMiddleware, allowRoles("ADMIN"), resolveTenant, updateInternship);

router.get("/analytics", authMiddleware, resolveTenant, getPlacementAnalytics);

export default router;
