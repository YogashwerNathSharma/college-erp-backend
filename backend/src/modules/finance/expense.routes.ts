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

router.use(authMiddleware, resolveTenant, resolveAcademicYear);

router.get("/", getAllExpenseEntriesHandler);
router.get("/:id", getExpenseEntryByIdHandler);
router.post("/", allowRoles("ADMIN", "FOUNDER"), validate(createExpenseEntrySchema), createExpenseEntryHandler);
router.put("/:id", allowRoles("ADMIN", "FOUNDER"), validate(updateExpenseEntrySchema), updateExpenseEntryHandler);
router.delete("/:id", allowRoles("ADMIN"), deleteExpenseEntryHandler);

export default router;
