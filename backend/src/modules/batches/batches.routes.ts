import { Router } from "express";
import {
  getBatches, setBatchCapacity, shiftStudentBatch, mergeBatches,
  enrollAdditionalBatch, listStudentBatches, dropAdditionalBatch,
} from "./batches.controller";
import { authMiddleware } from "../../middleware/auth.middleware";
import { allowRoles } from "../../middleware/role.middleware";
import { resolveTenant } from "../../middleware/tenant.middleware";

// Mounted at /api/batches, gated by moduleGate("batches") in app.ts.
// "batches wraps Class" (Implementation Blueprint v1.0 §2.2) — these
// routes operate on the EXISTING Class/Enrollment/Section models plus
// the new additive BatchEnrollment (multi-batch) model.
const router = Router();

router.get("/", authMiddleware, resolveTenant, getBatches);
router.put("/:classId/capacity", authMiddleware, allowRoles("ADMIN"), resolveTenant, setBatchCapacity);
router.post("/shift", authMiddleware, allowRoles("ADMIN"), resolveTenant, shiftStudentBatch);
router.post("/merge", authMiddleware, allowRoles("ADMIN"), resolveTenant, mergeBatches);
router.post("/additional-enroll", authMiddleware, allowRoles("ADMIN"), resolveTenant, enrollAdditionalBatch);
router.get("/student/:studentId", authMiddleware, resolveTenant, listStudentBatches);
router.delete("/additional-enroll/:id", authMiddleware, allowRoles("ADMIN"), resolveTenant, dropAdditionalBatch);

export default router;
