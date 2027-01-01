

import express from "express";
import { create, getAll, slip, update, bankFormat } from "./salary.controller";
import { authMiddleware } from "../../middleware/auth.middleware";
import { resolveTenant } from "../../middleware/tenant.middleware";
import { resolveAcademicYear } from "../../middleware/academicYear.middleware";
import { allowRoles } from "../../middleware/role.middleware";
import { teacherSelfScope } from "./teacherSelfScope.middleware";

const router = express.Router();

// CREATE SALARY RECORD
router.post("/", authMiddleware, allowRoles("ADMIN"), resolveTenant, resolveAcademicYear, create);

// GET ALL SALARIES
router.get("/", authMiddleware, resolveTenant, resolveAcademicYear, teacherSelfScope(), getAll);

// GET BANK TRANSFER (NEFT/RTGS) FORMAT — printable, for crediting salaries to teacher accounts
router.get("/bank-format", authMiddleware, allowRoles("ADMIN"), resolveTenant, resolveAcademicYear, bankFormat);

// GET PAYSLIP
router.get("/:teacherId/slip", authMiddleware, resolveTenant, resolveAcademicYear, teacherSelfScope(), slip);

// UPDATE SALARY
router.put("/:id", authMiddleware, allowRoles("ADMIN"), resolveTenant, resolveAcademicYear, update);

export default router;

