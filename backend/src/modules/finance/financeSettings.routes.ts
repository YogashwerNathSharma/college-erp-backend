import { Router } from "express";
import { authMiddleware } from "../../middleware/auth.middleware";
import { resolveTenant } from "../../middleware/tenant.middleware";
import { allowRoles } from "../../middleware/role.middleware";
import { validate } from "../../middleware/validate.middleware";
import { financeSettingsSchema } from "./finance.validator";
import { getFinanceSettingsHandler, updateFinanceSettingsHandler } from "./financeSettings.controller";

const router = Router();

const READ_ROLES = ["ADMIN", "TENANT_ADMIN", "FOUNDER", "ACCOUNTANT", "PRINCIPAL", "SUPER_ADMIN"];
const WRITE_ROLES = ["ADMIN", "TENANT_ADMIN", "SUPER_ADMIN"];

router.use(authMiddleware, resolveTenant);

router.get("/", allowRoles(...READ_ROLES), getFinanceSettingsHandler);
router.put("/", allowRoles(...WRITE_ROLES), validate(financeSettingsSchema), updateFinanceSettingsHandler);

export default router;
