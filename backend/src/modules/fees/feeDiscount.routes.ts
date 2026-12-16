
import { Router } from "express";
import { feeDiscountController } from "./feeDiscount.controller";
import { requirePermission } from "../../middleware/permission.middleware";
import { authMiddleware } from "../../middleware/auth.middleware";

const router = Router();

router.use(authMiddleware);

router.get("/", requirePermission("fees.view"), feeDiscountController.getAll);
router.get("/:id", requirePermission("fees.view"), feeDiscountController.getById);
router.post("/", requirePermission("fees.edit"), feeDiscountController.create);
router.put("/:id", requirePermission("fees.edit"), feeDiscountController.update);
router.delete("/:id", requirePermission("fees.edit"), feeDiscountController.delete);

export default router;

