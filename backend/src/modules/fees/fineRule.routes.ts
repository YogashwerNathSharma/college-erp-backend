
import { Router } from "express";
import { fineRuleController } from "./fineRule.controller";
import { requirePermission } from "../../middleware/permission.middleware";
import { authMiddleware } from "../../middleware/auth.middleware";

const router = Router();

router.use(authMiddleware);

router.get("/", requirePermission("fees.view"), fineRuleController.getAll);
router.get("/:id", requirePermission("fees.view"), fineRuleController.getById);
router.post("/", requirePermission("fees.edit"), fineRuleController.create);
router.put("/:id", requirePermission("fees.edit"), fineRuleController.update);
router.delete("/:id", requirePermission("fees.edit"), fineRuleController.delete);

export default router;
