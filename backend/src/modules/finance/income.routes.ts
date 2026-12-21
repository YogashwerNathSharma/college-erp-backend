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

router.use(authMiddleware, resolveTenant, resolveAcademicYear);

router.get("/", getAllIncomeEntriesHandler);
router.get("/:id", getIncomeEntryByIdHandler);
router.post("/", allowRoles("ADMIN", "FOUNDER"), validate(createIncomeEntrySchema), createIncomeEntryHandler);
router.put("/:id", allowRoles("ADMIN", "FOUNDER"), validate(updateIncomeEntrySchema), updateIncomeEntryHandler);
router.delete("/:id", allowRoles("ADMIN"), deleteIncomeEntryHandler);

export default router;
