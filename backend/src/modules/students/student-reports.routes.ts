import { Router } from "express";
import { authMiddleware } from "../../middleware/auth.middleware";
import { resolveTenant } from "../../middleware/tenant.middleware";
import { resolveAcademicYear } from "../../middleware/academicYear.middleware";
import { allowRoles } from "../../middleware/role.middleware";
import {
  getAdmissionReportHandler,
  getStrengthReportHandler,
  getGenderReportHandler,
  getCategoryReportHandler,
  getReligionReportHandler,
  getTransportReportHandler,
  getHostelReportHandler,
  getScholarshipReportHandler,
  getMedicalReportHandler,
  getBirthdayReportHandler,
  getInactiveReportHandler,
  getTransferReportHandler,
  getPromotionReportHandler,
  getDocumentReportHandler,
  getCustomReportHandler,
} from "./student-reports.controller";

const router = Router();

// Leadership roles allowed to view school-wide student reports (NH2).
// Applied per-route (NOT router.use) because this router is also mounted at /api/students.
const reportAccess = allowRoles("ADMIN", "TENANT_ADMIN", "PRINCIPAL", "FOUNDER", "SUPER_ADMIN");

// ============================================
// ALL ROUTES USE AUTH + TENANT
// ============================================
router.use(authMiddleware, resolveTenant, resolveAcademicYear);

// ══════════════════════════════════════════════════════════════════
// STUDENT REPORTS ROUTES
// ══════════════════════════════════════════════════════════════════

// GET /api/students/reports/admission — Admission report (date range, class)
router.get("/admission", reportAccess, getAdmissionReportHandler);

// GET /api/students/reports/strength — Student strength report (class-wise)
router.get("/strength", reportAccess, getStrengthReportHandler);

// GET /api/students/reports/gender — Gender report
router.get("/gender", reportAccess, getGenderReportHandler);

// GET /api/students/reports/category — Category report (SC/ST/OBC/Gen)
router.get("/category", reportAccess, getCategoryReportHandler);

// GET /api/students/reports/religion — Religion report
router.get("/religion", reportAccess, getReligionReportHandler);

// GET /api/students/reports/transport — Transport students report
router.get("/transport", reportAccess, getTransportReportHandler);

// GET /api/students/reports/hostel — Hostel students report
router.get("/hostel", reportAccess, getHostelReportHandler);

// GET /api/students/reports/scholarship — Scholarship students report
router.get("/scholarship", reportAccess, getScholarshipReportHandler);

// GET /api/students/reports/medical — Medical/health report
router.get("/medical", reportAccess, getMedicalReportHandler);

// GET /api/students/reports/birthday — Birthday report (by month)
router.get("/birthday", reportAccess, getBirthdayReportHandler);

// GET /api/students/reports/inactive — Inactive students report
router.get("/inactive", reportAccess, getInactiveReportHandler);

// GET /api/students/reports/transfer — Transferred students report
router.get("/transfer", reportAccess, getTransferReportHandler);

// GET /api/students/reports/promotion — Promotion report
router.get("/promotion", reportAccess, getPromotionReportHandler);

// GET /api/students/reports/document — Document status report
router.get("/document", reportAccess, getDocumentReportHandler);

// POST /api/students/reports/custom — Custom report builder
router.post("/custom", allowRoles("ADMIN"), getCustomReportHandler);

export default router;
