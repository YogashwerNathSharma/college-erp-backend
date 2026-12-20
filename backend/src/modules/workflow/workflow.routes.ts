import { Router } from "express";
import { authMiddleware } from "../../middleware/auth.middleware";
import { allowRoles } from "../../middleware/role.middleware";
import {
  createWorkflow,
  listWorkflows,
  getWorkflow,
  updateWorkflow,
  deleteWorkflow,
  initiateWorkflow,
  approveWorkflow,
  rejectWorkflow,
  getPendingApprovals,
  getWorkflowHistory,
  listWorkflowInstances,
  cancelWorkflow,
  getWorkflowStats,
} from "./workflow.controller";

const router = Router();

// All routes require authentication
router.use(authMiddleware);

// ═══════════════════════════════════════════
// WORKFLOW INSTANCES (must be BEFORE /:id so "/instances" isn't shadowed)
// ═══════════════════════════════════════════
router.post("/initiate", initiateWorkflow);
router.get("/instances", listWorkflowInstances);
router.get("/instances/:id/history", getWorkflowHistory);
router.post("/instances/:id/approve", approveWorkflow);
router.post("/instances/:id/reject", rejectWorkflow);
router.post("/instances/:id/cancel", cancelWorkflow);

const workflowAdmin = allowRoles("ADMIN", "TENANT_ADMIN", "SUPER_ADMIN");

// ═══════════════════════════════════════════
// WORKFLOW TEMPLATES
// ═══════════════════════════════════════════
router.post("/", workflowAdmin, createWorkflow);
router.get("/", listWorkflows);
router.get("/stats", getWorkflowStats);
router.get("/pending", getPendingApprovals);
router.get("/:id", getWorkflow);
router.put("/:id", workflowAdmin, updateWorkflow);
router.delete("/:id", workflowAdmin, deleteWorkflow);

export default router;
