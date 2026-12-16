
import { Router } from "express";
import feeStructureController from "./feeStructure.controller";
import { requirePermission } from "../../middleware/permission.middleware";
import { authMiddleware } from "../../middleware/auth.middleware";

const router = Router();

// Apply auth middleware to all routes
router.use(authMiddleware);

// Static routes MUST come before /:id
router.get("/by-class/:classId", requirePermission("fees.view"), feeStructureController.getByClass);

// CRUD routes
router.get("/", requirePermission("fees.view"), feeStructureController.getAll);
router.post("/", requirePermission("fees.edit"), feeStructureController.create);
router.get("/:id", requirePermission("fees.view"), feeStructureController.getById);
router.put("/:id", requirePermission("fees.edit"), feeStructureController.update);
router.delete("/:id", requirePermission("fees.edit"), feeStructureController.softDelete);

export default router;

