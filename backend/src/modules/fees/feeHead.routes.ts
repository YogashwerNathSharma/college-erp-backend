
import { Router } from "express";
import { feeHeadController } from "./feeHead.controller";
import { requirePermission } from "../../middleware/permission.middleware";
import { authMiddleware } from "../../middleware/auth.middleware";

const router = Router();

router.use(authMiddleware);

// GET /api/fees/heads - Get all fee heads (supports ?category=&sourceModule=&type= filters)
router.get("/", requirePermission("fees.view"), feeHeadController.getAll);

// GET /api/fees/heads/by-category - Get fee heads grouped by category
router.get("/by-category", requirePermission("fees.view"), feeHeadController.getByCategory);

// GET /api/fees/heads/by-source/:source - Get fee heads by source module
router.get("/by-source/:source", requirePermission("fees.view"), feeHeadController.getBySource);

// GET /api/fees/heads/:id - Get fee head by ID
router.get("/:id", requirePermission("fees.view"), feeHeadController.getById);

// POST /api/fees/heads - Create a new fee head
router.post("/", requirePermission("fees.edit"), feeHeadController.create);

// PUT /api/fees/heads/:id - Update a fee head
router.put("/:id", requirePermission("fees.edit"), feeHeadController.update);

// DELETE /api/fees/heads/:id - Soft delete a fee head
router.delete("/:id", requirePermission("fees.edit"), feeHeadController.softDelete);

export default router;
