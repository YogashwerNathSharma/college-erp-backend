import { Router } from "express";
import { authMiddleware } from "../../middleware/auth.middleware";
import { resolveTenant } from "../../middleware/tenant.middleware";
import { resolveAcademicYear, requireAcademicYear } from "../../middleware/academicYear.middleware";
import { allowRoles } from "../../middleware/role.middleware";
import { requirePermission } from "../../middleware/permission.middleware";
import {
  createStaffHandler,
  getAllStaffHandler,
  getStaffByIdHandler,
  updateStaffHandler,
  deleteStaffHandler,
  generatePayrollHandler,
  getPayrollListHandler,
  getPayslipHandler,
  processPayrollHandler,
  applyLeaveHandler,
  getLeaveRequestsHandler,
  approveLeaveHandler,
  rejectLeaveHandler,
  getLeaveBalanceHandler,
  markStaffAttendanceHandler,
  getStaffAttendanceHandler,
  getStaffAttendanceReportHandler, markPayrollPaidHandler, updateLeaveStatusHandler } from "./hr.controller";
import { getStaffLoginsHandler, setStaffLoginRoleHandler } from "./staffLogin.controller";

const router = Router();

router.use(authMiddleware, resolveTenant, resolveAcademicYear);

// ============================================
// STAFF MANAGEMENT
// ============================================
// Staff login role (Staff List dropdown)
router.get("/staff-logins", allowRoles("ADMIN"), getStaffLoginsHandler);
router.put("/staff/:id/login-role", allowRoles("ADMIN"), setStaffLoginRoleHandler);

router.get("/staff", getAllStaffHandler);
router.get("/staff/:id", getStaffByIdHandler);
router.post("/staff", allowRoles("ADMIN"), createStaffHandler);
router.put("/staff/:id", allowRoles("ADMIN"), updateStaffHandler);
router.delete("/staff/:id", allowRoles("ADMIN"), deleteStaffHandler);

// ============================================
// PAYROLL ROUTES
// ============================================
router.get("/payroll", allowRoles("ADMIN"), getPayrollListHandler);
router.patch("/payroll/mark-paid", allowRoles("ADMIN"), markPayrollPaidHandler);
router.get("/payroll/:id", allowRoles("ADMIN"), getPayslipHandler);
router.post("/payroll/generate", allowRoles("ADMIN"), generatePayrollHandler);
router.post("/payroll/:id/process", allowRoles("ADMIN"), processPayrollHandler);

// ============================================
// LEAVE MANAGEMENT
// ============================================
router.get("/leave",
  requireAcademicYear, getLeaveRequestsHandler);
router.get("/leave/balance/:staffId",
  requireAcademicYear, getLeaveBalanceHandler);
router.post("/leave/apply",
  requireAcademicYear, applyLeaveHandler);
router.patch("/leave/:id",
  requireAcademicYear, allowRoles("ADMIN"), updateLeaveStatusHandler);
router.post("/leave/:id/approve",
  requireAcademicYear, allowRoles("ADMIN"), approveLeaveHandler);
router.post("/leave/:id/reject",
  requireAcademicYear, allowRoles("ADMIN"), rejectLeaveHandler);

// ============================================
// STAFF ATTENDANCE
// ============================================
router.get("/attendance", getStaffAttendanceHandler);
router.get("/attendance/report", allowRoles("ADMIN"), getStaffAttendanceReportHandler);
router.post("/attendance/mark", allowRoles("ADMIN"), markStaffAttendanceHandler);

export default router;
