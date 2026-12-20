import { Router } from "express";
import { authMiddleware } from "../../middleware/auth.middleware";
import { allowRoles } from "../../middleware/role.middleware";
import {
  createForm,
  listForms,
  getForm,
  updateForm,
  deleteForm,
  duplicateForm,
  submitForm,
  getFormSubmissions,
  getSubmission,
  updateSubmissionStatus,
  exportSubmissions,
  getFormStats,
} from "./form-builder.controller";

const router = Router();

const formAdmin = allowRoles("ADMIN", "TENANT_ADMIN", "PRINCIPAL", "SUPER_ADMIN");

// ═══════════════════════════════════════════
// STATS (before :id routes)
// ═══════════════════════════════════════════
router.get("/stats", authMiddleware, formAdmin, getFormStats);

// ═══════════════════════════════════════════
// FORM TEMPLATES (authenticated admin/leadership)
// ═══════════════════════════════════════════
router.post("/", authMiddleware, formAdmin, createForm);
router.get("/", authMiddleware, listForms);
router.get("/:id", authMiddleware, getForm);
router.put("/:id", authMiddleware, formAdmin, updateForm);
router.delete("/:id", authMiddleware, formAdmin, deleteForm);
router.post("/:id/duplicate", authMiddleware, formAdmin, duplicateForm);

// ═══════════════════════════════════════════
// FORM SUBMISSIONS
// ═══════════════════════════════════════════
// Submit can be public or authenticated (controlled by form settings)
router.post("/:id/submit", submitForm);

// View submissions (authenticated - admin/leadership only)
router.get("/:id/submissions", authMiddleware, formAdmin, getFormSubmissions);
router.get("/:id/submissions/export", authMiddleware, formAdmin, exportSubmissions);
router.get("/:id/submissions/:subId", authMiddleware, formAdmin, getSubmission);
router.put("/:id/submissions/:subId/status", authMiddleware, formAdmin, updateSubmissionStatus);

export default router;
