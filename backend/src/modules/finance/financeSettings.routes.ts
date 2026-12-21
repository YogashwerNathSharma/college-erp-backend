import { Router } from "express";
import { authMiddleware } from "../../middleware/auth.middleware";
import { resolveTenant } from "../../middleware/tenant.middleware";
import { allowRoles } from "../../middleware/role.middleware";
import { validate } from "../../middleware/validate.middleware";
import { financeSettingsSchema } from "./finance.validator";
import { getFinanceSettingsHandler, updateFinanceSettingsHandler } from "./financeSettings.controller";

const router = Router();

router.use(authMiddleware, resolveTenant);

router.get("/", getFinanceSettingsHandler);
router.put("/", allowRoles("ADMIN"), validate(financeSettingsSchema), updateFinanceSettingsHandler);

export default router;
