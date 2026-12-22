import { Router } from "express";
import { authMiddleware } from "../../middleware/auth.middleware";
import { resolveTenant } from "../../middleware/tenant.middleware";
import { resolveAcademicYear } from "../../middleware/academicYear.middleware";
import { allowRoles } from "../../middleware/role.middleware";
import { validate } from "../../middleware/validate.middleware";
import { createFinanceHeadSchema, updateFinanceHeadSchema } from "./finance.validator";
import {
  createFinanceHeadHandler,
  getAllFinanceHeadsHandler,
  getFinanceHeadByIdHandler,
  updateFinanceHeadHandler,
  deleteFinanceHeadHandler,
} from "./financeHead.controller";

const router = Router();

const READ_ROLES = ["ADMIN", "TENANT_ADMIN", "FOUNDER", "ACCOUNTANT", "PRINCIPAL", "SUPER_ADMIN"];
const WRITE_ROLES = ["ADMIN", "TENANT_ADMIN", "ACCOUNTANT", "SUPER_ADMIN"];
const DELETE_ROLES = ["ADMIN", "TENANT_ADMIN", "SUPER_ADMIN"];

router.use(authMiddleware, resolveTenant, resolveAcademicYear);

router.get("/", allowRoles(...READ_ROLES), getAllFinanceHeadsHandler);
router.get("/:id", allowRoles(...READ_ROLES), getFinanceHeadByIdHandler);
router.post("/", allowRoles(...WRITE_ROLES), validate(createFinanceHeadSchema), createFinanceHeadHandler);
router.put("/:id", allowRoles(...WRITE_ROLES), validate(updateFinanceHeadSchema), updateFinanceHeadHandler);
router.delete("/:id", allowRoles(...DELETE_ROLES), deleteFinanceHeadHandler);

export default router;
