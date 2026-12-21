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

router.use(authMiddleware, resolveTenant, resolveAcademicYear);

router.get("/", getAllFinanceHeadsHandler);
router.get("/:id", getFinanceHeadByIdHandler);
router.post("/", allowRoles("ADMIN"), validate(createFinanceHeadSchema), createFinanceHeadHandler);
router.put("/:id", allowRoles("ADMIN"), validate(updateFinanceHeadSchema), updateFinanceHeadHandler);
router.delete("/:id", allowRoles("ADMIN"), deleteFinanceHeadHandler);

export default router;
