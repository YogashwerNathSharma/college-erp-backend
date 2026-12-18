import { Router } from "express";
import { authMiddleware } from "../../middleware/auth.middleware";
import { resolveTenant } from "../../middleware/tenant.middleware";
import { resolveAcademicYear } from "../../middleware/academicYear.middleware";
import { readGate, writeGate, getAdmissions, getFeedback, getFinance, addExpense, deleteExpense, saveBudget, getGoals, saveGoals, getClassStatus } from "./founder.controller";

const router = Router();
router.use(authMiddleware, resolveTenant, resolveAcademicYear, readGate);

router.get("/admissions", getAdmissions);
router.get("/feedback", getFeedback);
router.get("/finance", getFinance);
router.get("/goals", getGoals);
router.get("/class", getClassStatus);

// Changes: founder / admin only
router.post("/expenses", writeGate, addExpense);
router.delete("/expenses/:id", writeGate, deleteExpense);
router.put("/budget", writeGate, saveBudget);
router.put("/goals", writeGate, saveGoals);

export default router;
