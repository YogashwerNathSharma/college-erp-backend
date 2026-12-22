import { Router } from "express";
import { authMiddleware } from "../../middleware/auth.middleware";
import { resolveTenant } from "../../middleware/tenant.middleware";
import { resolveAcademicYear } from "../../middleware/academicYear.middleware";
import { allowRoles } from "../../middleware/role.middleware";
import { validate } from "../../middleware/validate.middleware";
import { createExpenseEntrySchema, updateExpenseEntrySchema } from "./finance.validator";
import {
  createExpenseEntryHandler,
  getAllExpenseEntriesHandler,
  getExpenseEntryByIdHandler,
  updateExpenseEntryHandler,
  deleteExpenseEntryHandler,
} from "./expense.controller";

const router = Router();

const READ_ROLES = ["ADMIN", "TENANT_ADMIN", "FOUNDER", "ACCOUNTANT", "PRINCIPAL", "SUPER_ADMIN"];
const WRITE_ROLES = ["ADMIN", "TENANT_ADMIN", "ACCOUNTANT", "FOUNDER", "SUPER_ADMIN"];
const DELETE_ROLES = ["ADMIN", "TENANT_ADMIN", "SUPER_ADMIN"];

router.use(authMiddleware, resolveTenant, resolveAcademicYear);

router.get("/", allowRoles(...READ_ROLES), getAllExpenseEntriesHandler);
router.get("/:id", allowRoles(...READ_ROLES), getExpenseEntryByIdHandler);
router.post("/", allowRoles(...WRITE_ROLES), validate(createExpenseEntrySchema), createExpenseEntryHandler);
router.put("/:id", allowRoles(...WRITE_ROLES), validate(updateExpenseEntrySchema), updateExpenseEntryHandler);
router.delete("/:id", allowRoles(...DELETE_ROLES), deleteExpenseEntryHandler);

export default router;
