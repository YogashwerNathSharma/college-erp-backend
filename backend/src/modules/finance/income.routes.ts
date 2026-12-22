import { Router } from "express";
import { authMiddleware } from "../../middleware/auth.middleware";
import { resolveTenant } from "../../middleware/tenant.middleware";
import { resolveAcademicYear } from "../../middleware/academicYear.middleware";
import { allowRoles } from "../../middleware/role.middleware";
import { validate } from "../../middleware/validate.middleware";
import { createIncomeEntrySchema, updateIncomeEntrySchema } from "./finance.validator";
import {
  createIncomeEntryHandler,
  getAllIncomeEntriesHandler,
  getIncomeEntryByIdHandler,
  updateIncomeEntryHandler,
  deleteIncomeEntryHandler,
} from "./income.controller";

const router = Router();

const READ_ROLES = ["ADMIN", "TENANT_ADMIN", "FOUNDER", "ACCOUNTANT", "PRINCIPAL", "SUPER_ADMIN"];
const WRITE_ROLES = ["ADMIN", "TENANT_ADMIN", "ACCOUNTANT", "FOUNDER", "SUPER_ADMIN"];
const DELETE_ROLES = ["ADMIN", "TENANT_ADMIN", "SUPER_ADMIN"];

router.use(authMiddleware, resolveTenant, resolveAcademicYear);

router.get("/", allowRoles(...READ_ROLES), getAllIncomeEntriesHandler);
router.get("/:id", allowRoles(...READ_ROLES), getIncomeEntryByIdHandler);
router.post("/", allowRoles(...WRITE_ROLES), validate(createIncomeEntrySchema), createIncomeEntryHandler);
router.put("/:id", allowRoles(...WRITE_ROLES), validate(updateIncomeEntrySchema), updateIncomeEntryHandler);
router.delete("/:id", allowRoles(...DELETE_ROLES), deleteIncomeEntryHandler);

export default router;
