import { Router } from "express";
import {
  createInternationalStudent, getInternationalStudents, updateFrro,
  createProgram, getPrograms, closeProgram,
  applyToProgram, getApplications, selectApplication, rejectApplication, completeApplication,
} from "./international-office.controller";
import { authMiddleware } from "../../middleware/auth.middleware";
import { allowRoles } from "../../middleware/role.middleware";
import { resolveTenant } from "../../middleware/tenant.middleware";

// Mounted at /api/international-office, gated by moduleGate("international-office").
const router = Router();

router.get("/students", authMiddleware, resolveTenant, getInternationalStudents);
router.post("/students", authMiddleware, allowRoles("ADMIN"), resolveTenant, createInternationalStudent);
router.put("/students/:id/frro", authMiddleware, allowRoles("ADMIN"), resolveTenant, updateFrro);

router.get("/programs", authMiddleware, resolveTenant, getPrograms);
router.post("/programs", authMiddleware, allowRoles("ADMIN"), resolveTenant, createProgram);
router.post("/programs/:id/close", authMiddleware, allowRoles("ADMIN"), resolveTenant, closeProgram);

router.get("/applications", authMiddleware, resolveTenant, getApplications);
router.post("/applications", authMiddleware, resolveTenant, applyToProgram);
router.post("/applications/:id/select", authMiddleware, allowRoles("ADMIN"), resolveTenant, selectApplication);
router.post("/applications/:id/reject", authMiddleware, allowRoles("ADMIN"), resolveTenant, rejectApplication);
router.post("/applications/:id/complete", authMiddleware, allowRoles("ADMIN"), resolveTenant, completeApplication);

export default router;
