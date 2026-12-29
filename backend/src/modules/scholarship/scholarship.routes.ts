import { Router } from "express";
import {
  createScholarship, getScholarships, updateScholarship, deleteScholarship,
  createAward, updateAward, deleteAward,
  requestCautionRefund, getCautionRefunds, updateCautionRefund,
  requestBonafideLetter, getBonafideLetters, issueBonafideLetter, rejectBonafideLetter,
  createDepartmentBudget, getDepartmentBudgets, updateDepartmentBudgetUtilization,
} from "./scholarship.controller";
import { authMiddleware } from "../../middleware/auth.middleware";
import { allowRoles } from "../../middleware/role.middleware";
import { resolveTenant } from "../../middleware/tenant.middleware";

// Mounted at /api/scholarships, gated by moduleGate("scholarship").
const router = Router();

router.get("/", authMiddleware, resolveTenant, getScholarships);
router.post("/", authMiddleware, allowRoles("ADMIN"), resolveTenant, createScholarship);
router.put("/:id", authMiddleware, allowRoles("ADMIN"), resolveTenant, updateScholarship);
router.delete("/:id", authMiddleware, allowRoles("ADMIN"), resolveTenant, deleteScholarship);

router.post("/:scholarshipId/awards", authMiddleware, allowRoles("ADMIN"), resolveTenant, createAward);
router.put("/awards/:awardId", authMiddleware, allowRoles("ADMIN"), resolveTenant, updateAward);
router.delete("/awards/:awardId", authMiddleware, allowRoles("ADMIN"), resolveTenant, deleteAward);

// Blueprint v1.0 §2.3 additions
router.post("/caution-refunds", authMiddleware, resolveTenant, requestCautionRefund);
router.get("/caution-refunds", authMiddleware, resolveTenant, getCautionRefunds);
router.put("/caution-refunds/:id", authMiddleware, allowRoles("ADMIN"), resolveTenant, updateCautionRefund);

router.post("/bonafide-letters", authMiddleware, resolveTenant, requestBonafideLetter);
router.get("/bonafide-letters", authMiddleware, resolveTenant, getBonafideLetters);
router.put("/bonafide-letters/:id/issue", authMiddleware, allowRoles("ADMIN"), resolveTenant, issueBonafideLetter);
router.put("/bonafide-letters/:id/reject", authMiddleware, allowRoles("ADMIN"), resolveTenant, rejectBonafideLetter);

router.post("/department-budgets", authMiddleware, allowRoles("ADMIN"), resolveTenant, createDepartmentBudget);
router.get("/department-budgets", authMiddleware, resolveTenant, getDepartmentBudgets);
router.put("/department-budgets/:id/utilize", authMiddleware, allowRoles("ADMIN"), resolveTenant, updateDepartmentBudgetUtilization);

export default router;
