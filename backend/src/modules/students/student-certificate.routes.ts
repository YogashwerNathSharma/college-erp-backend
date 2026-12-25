import { Router } from "express";
import { authMiddleware } from "../../middleware/auth.middleware";
import { resolveTenant } from "../../middleware/tenant.middleware";
import { resolveAcademicYear } from "../../middleware/academicYear.middleware";
import { allowRoles } from "../../middleware/role.middleware";
import {
  generateBonafideHandler,
  generateCharacterHandler,
  generateLeavingHandler,
  generateMigrationHandler,
  generateStudyHandler,
  generateCustomCertificateHandler,
  getCertificateHistoryHandler,
  bulkCertificateHandler,
  listDesignTemplatesHandler,
  generateFromDesignTemplateHandler,
  getDesignerSessionTokenHandler,
  getDesignTemplateFieldsHandler,
  duplicateDesignTemplateHandler,
  deleteDesignTemplateHandler,
  getDesignTemplateHandler,
} from "./student-certificate.controller";

const router = Router();

// ============================================
// ALL ROUTES USE AUTH + TENANT
// ============================================
router.use(authMiddleware, resolveTenant, resolveAcademicYear);

// ══════════════════════════════════════════════════════════════════
// STUDENT CERTIFICATE ROUTES
// ══════════════════════════════════════════════════════════════════

// POST /api/students/certificates/:id/certificate/bonafide
router.post("/:id/certificate/bonafide", generateBonafideHandler);

// POST /api/students/certificates/:id/certificate/character
router.post("/:id/certificate/character", generateCharacterHandler);

// POST /api/students/certificates/:id/certificate/leaving
router.post("/:id/certificate/leaving", allowRoles("ADMIN"), generateLeavingHandler);

// POST /api/students/certificates/:id/certificate/migration
router.post("/:id/certificate/migration", allowRoles("ADMIN"), generateMigrationHandler);

// POST /api/students/certificates/:id/certificate/study
router.post("/:id/certificate/study", generateStudyHandler);

// POST /api/students/certificates/:id/certificate/custom
router.post("/:id/certificate/custom", generateCustomCertificateHandler);

// GET /api/students/certificates/:id/certificate-history
router.get("/:id/certificate-history", getCertificateHistoryHandler);

// ── YN-UDP custom design templates ──────────────────────────────────
// GET /api/students/certificates/designer-session-token
router.get("/designer-session-token", getDesignerSessionTokenHandler);

// GET /api/students/certificates/design-templates?type=certificate
router.get("/design-templates", listDesignTemplatesHandler);

// GET /api/students/certificates/design-templates/:templateId
router.get("/design-templates/:templateId", getDesignTemplateHandler);

// POST /api/students/certificates/design-templates/:templateId/duplicate
router.post("/design-templates/:templateId/duplicate", duplicateDesignTemplateHandler);

// DELETE /api/students/certificates/design-templates/:templateId
router.delete("/design-templates/:templateId", deleteDesignTemplateHandler);

// GET /api/students/certificates/:id/design-template/:templateId/fields?examId=
router.get("/:id/design-template/:templateId/fields", getDesignTemplateFieldsHandler);

// POST /api/students/certificates/:id/design-template/:templateId
router.post("/:id/design-template/:templateId", generateFromDesignTemplateHandler);

// POST /api/students/certificates/bulk-certificate
router.post("/bulk-certificate", allowRoles("ADMIN"), bulkCertificateHandler);

export default router;
