
import express from "express";

// ENTERPRISE MODULES
import gatePassRoutes from "./modules/gate-pass/gatepass.routes";
import eventRoutes from "./modules/events/event.routes";
import helpdeskRoutes from "./modules/helpdesk/helpdesk.routes";
import workflowRoutes from "./modules/workflow/workflow.routes";
import approvalRoutes from "./modules/workflow/approval.routes";
import formBuilderRoutes from "./modules/form-builder/form-builder.routes";
import reportBuilderRoutes from "./modules/report-builder/report-builder.routes";
import auditRoutes from "./modules/audit/audit.routes";
import schedulerRoutes from "./modules/scheduler/scheduler.routes";
import dashboardBuilderRoutes from "./modules/dashboard-builder/dashboard-builder.routes";
import themeRoutes from "./modules/theme/theme.routes";
import qrRoutes from "./modules/qr-barcode/qr.routes";
import paymentGatewayRoutes from "./modules/payment-gateway/payment.routes";
import fileManagerRoutes from "./modules/file-manager/file-manager.routes";
import importExportRoutes from "./modules/import-export/import-export.routes";
import queueRoutes from "./modules/queue/queue.routes";
import masterRoutes from "./modules/masters/master.routes";

import compression from "compression";
import cors from "cors";
import { autoCacheMiddleware } from "./middleware/autoCache.middleware";
import { timingMiddleware } from "./middleware/timing.middleware";
import { apiMetricsMiddleware } from "./middleware/apiMetrics.middleware";
import swaggerUi from "swagger-ui-express";
import path from "path";
import settingsRoutes from "./modules/settings/settings.routes";

import { securityHeaders, corsConfig } from "./middleware/security.middleware";
import { sanitizeInput } from "./middleware/sanitize.middleware";
import { swaggerSpec } from "./config/swagger";
import { requestLogger } from "./middleware/requestLogger.middleware";
import healthRoutes from "./routes/health.routes";
import { rateLimiter, authLimiter, uploadLimiter } from "./middleware/rateLimit";
import { subscriptionCheckMiddleware } from "./middleware/auth.middleware";
import { authMiddleware } from "./middleware/auth.middleware";
import { allowRoles } from "./middleware/role.middleware";
import { maintenanceGateMiddleware } from "./middleware/maintenance.middleware";
import { verifySuperAdmin } from "./middleware/superAdmin.middleware";
import { superAdminAudit } from "./middleware/superAdminAudit.middleware";
import { superAdminIpAllowlist } from "./middleware/ipAllowlist.middleware";
import { errorHandler, notFoundHandler } from "./middleware/error.middleware";
import { moduleGate } from "./middleware/moduleGate.middleware";
import tenantModuleRoutes from "./modules/modules/tenant-modules.routes";
import { auditMiddleware } from "./middleware/auditMiddleware";
import { enforceTenantIsolation } from "./middleware/tenant.middleware";
import { verifyToken } from "./utils/jwt";

//////////////////////////////////////////////////////
// ROUTES
//////////////////////////////////////////////////////

// CORE
import siteRoutes from "./routes/site.routes";
import authRoutes from "./modules/auth/auth.routes";
import tenantRoutes from "./modules/tenant/tenant.routes";
import academicRoutes from "./modules/academic/academic.routes";

// DASHBOARD
import dashboardRoutes from "./modules/dashboard/dashboard.routes";

// ACADEMIC
import classRoutes from "./modules/class/class.routes";
import sectionRoutes from "./modules/Section/section.routes";
// Multi-Tenant Multi-SaaS Phase T3 — optional Department/Faculty grouping (College/University).
import departmentRoutes from "./modules/department/department.routes";
// Multi-Tenant Multi-SaaS Phase T4 — College/University advanced modules (28 Dec 2026).
import alumniRoutes from "./modules/alumni/alumni.routes";
import researchRoutes from "./modules/research/research.routes";
import placementRoutes from "./modules/placement/placement.routes";
import courseRegistrationRoutes from "./modules/course-registration/course-registration.routes";
import scholarshipRoutes from "./modules/scholarship/scholarship.routes";
// Multi-Tenant Multi-SaaS Phase 1 — Coaching Suite (Implementation Blueprint v1.0, §5.1).
import leadCrmRoutes from "./modules/lead-crm/lead-crm.routes";
import batchesRoutes from "./modules/batches/batches.routes";
import lmsRoutes from "./modules/lms/lms.routes";
import cbtOmrRoutes from "./modules/cbt-omr/cbt-omr.routes";
import facultyPayoutsRoutes from "./modules/faculty-payouts/faculty-payouts.routes";
import studyMaterialsRoutes from "./modules/study-materials/study-materials.routes";
// EMI/PDC Fee Engine — standalone module, never touches ./modules/fees/.
import feeEmiRoutes from "./modules/fee-emi/fee-emi.routes";
import meritAdmissionsRoutes from "./modules/merit-admissions/merit-admissions.routes";
import cbcsCurriculumRoutes from "./modules/cbcs-curriculum/cbcs-curriculum.routes";
import semesterExamsRoutes from "./modules/semester-exams/semester-exams.routes";
import accreditationRoutes from "./modules/accreditation/accreditation.routes";
import attendanceEligibilityRoutes from "./modules/attendance-eligibility/attendance-eligibility.routes";
// Phase 3 — University Suite.
import governanceRoutes from "./modules/governance/governance.routes";
import coeSuiteRoutes from "./modules/coe-suite/coe-suite.routes";
import researchPhdRoutes from "./modules/research-phd/research-phd.routes";
import affiliationRoutes from "./modules/affiliation/affiliation.routes";
import fundAccountingRoutes from "./modules/fund-accounting/fund-accounting.routes";
import digitalRepositoryRoutes from "./modules/digital-repository/digital-repository.routes";
import internationalOfficeRoutes from "./modules/international-office/international-office.routes";
import studentRoutes from "./modules/students/student.routes";
import studentHouseRoutes from "./modules/students/student-house.routes";
import teacherRoutes from "./modules/teacher/teacher.routes";
import principalRoutes from "./modules/principal/principal.routes";
import subjectRoutes from "./modules/subject/subject.routes";

// STUDENT MODULE - ENTERPRISE ENHANCED ROUTES
import studentDashboardRoutes from "./modules/students/student-dashboard.routes";
import studentSearchRoutes from "./modules/students/student-search.routes";
import studentCommunicationRoutes from "./modules/students/student-communication.routes";
import studentOperationsRoutes from "./modules/students/student-operations.routes";
import studentExtraRoutes from "./modules/students/student-extra.routes";
import studentCertificateRoutes from "./modules/students/student-certificate.routes";
import studentReportsRoutes from "./modules/students/student-reports.routes";

import attendanceRoutes from "./modules/attendance/attendance.routes";
import attendanceReportRoutes from "./modules/attendance/attendance-report.routes";
import timetableRoutes from "./modules/timetable/timetable.routes";

// TEACHER MODULE
import teacherDashboardRoutes from "./modules/teacher/dashboard.routes";
import teacherLeaveRoutes from "./modules/teacher/leave.routes";
import teacherSalaryRoutes from "./modules/teacher/salary.routes";
import teacherPerformanceRoutes from "./modules/teacher/performance.routes";
import teacherDocumentRoutes from "./modules/teacher/document.routes";
import communicationRoutes from "./modules/teacher/communication.routes";
import teacherReportRoutes from "./modules/teacher/report.routes";
import teacherSettingsRoutes from "./modules/teacher/settings.routes";

// ADMISSION
import admissionRoutes from "./modules/admission/admission.routes";
import admissionViewRoutes from "./modules/admission/admission-view.routes";
import enquiryRoutes from "./modules/enquiry/enquiry.routes";
import assignmentRoutes from "./modules/assignment/assignment.routes";
import enrollmentRoutes from "./modules/enrollment/enrollment.routes";

// FEES
import feesRoutes from "./modules/fees/fees.routes";

// FINANCE (new module — Income/Expense ledgers, combined ledger, trial balance, inventory valuation)
import financeRoutes from "./modules/finance/finance.routes";

// SUPER ADMIN
import superAdminRoutes from "./modules/super-admin/superAdmin.routes";
import superadminreportsRoutes from "./modules/super-admin/reports.routes";
import securityRoutes from "./modules/super-admin/security.routes";
import databaseRoutes from "./modules/super-admin/database.routes";
import monitoringRoutes from "./modules/super-admin/monitoring.routes";
import tenantMonitorRoutes from "./modules/tenant-monitor/tenant-monitor.routes";
import moduleManagementRoutes from "./modules/super-admin/module-management.routes";
import pluginManagementRoutes from "./modules/super-admin/plugin-management.routes";
import themeManagementRoutes from "./modules/super-admin/theme-management.routes";
import systemSettingsRoutes from "./modules/super-admin/system-settings.routes";
import auditCenterRoutes from "./modules/super-admin/audit-center.routes";
import notificationCenterRoutes from "./modules/super-admin/notification-center.routes";
import reportCenterRoutes from "./modules/super-admin/report-center.routes";
import supportCenterRoutes from "./modules/super-admin/support-center.routes";
import subscriptionMgmtRoutes from "./modules/super-admin/subscription-management.routes";
import userManagementRoutes from "./modules/super-admin/user-management.routes";
import iamRoutes from "./modules/super-admin/iam.routes";

// SUBSCRIPTIONS
import subscriptionRoutes from "./modules/subscription/subscription.routes";
import subscriptionPaymentRoutes from "./modules/subscription-payment/subscriptionPayment.routes";

// EXAM MODULE
import examRoutes from "./modules/exam/exam.routes";
import gradeRoutes from "./modules/grade/grade.routes";
import roomRoutes from "./modules/room/room.routes";

import libraryRoutes from "./modules/libraryManagement/library.routes";
import transportRoutes from "./modules/transport/transport.routes";
import trackingRoutes from "./modules/transport/tracking.routes";
import { resolveTenant as resolveTenantForTracking } from "./middleware/tenant.middleware";
import studentPortalRoutes from "./modules/student-portal/studentPortal.routes";
import teacherComplaintRoutes from "./modules/teacher/complaint.routes";
import teacherApplicationRoutes from "./modules/teacher/application.routes";
import teacherStudentCredentialRoutes from "./modules/teacher/studentCredential.routes";
import teacherChapterTestRoutes from "./modules/teacher/chapterTest.routes";
import signatureRoutes from "./modules/signature/signature.routes";
import backupRoutes from "./modules/backup/backup.routes";
import permissionsRoutes from "./modules/permissions/permissions.routes";
import aiAssistantRoutes from "./modules/ai-assistant/ai.routes";
import hostelRoutes from "./modules/hostel/hostel.routes";
import communicationNewRoutes from "./modules/communication/communication.routes";
import hrRoutes from "./modules/hr/hr.routes";
import inventoryRoutes from "./modules/inventory/inventory.routes";
import certificateRoutes from "./modules/certificate/certificate.routes";
import notificationRoutes from "./modules/notifications/notification.routes";
import founderRoutes from "./modules/founder/founder.routes";
import teacherInsightsRoutes from "./modules/teacher/teacher.insights.routes";
import notificationEngineRoutes from "./modules/notification-engine/notification.routes";
import reportRoutes from "./modules/reports/report.routes";
import parentRoutes from "./modules/parent/parent.routes";

const app = express();

// Behind Render / Nginx proxy: use X-Forwarded-For so req.ip is the real client IP
// (otherwise every user shares the proxy IP for rate limiting).
app.set("trust proxy", 1);

//////////////////////////////////////////////////////
// ⚡ P6: REQUEST TIMING (must be first — measures total response time)
//////////////////////////////////////////////////////
app.use(timingMiddleware);

//////////////////////////////////////////////////////
// GZIP COMPRESSION
//////////////////////////////////////////////////////
app.use(compression());

//////////////////////////////////////////////////////
// CORS
//////////////////////////////////////////////////////
app.use(corsConfig);

//////////////////////////////////////////////////////
// BODY PARSER
//////////////////////////////////////////////////////
app.use(express.json({
  limit: "1mb",
  verify: (req: any, _res, buf) => {
    if (buf && buf.length) req.rawBody = buf.toString("utf8");
  },
}));

//////////////////////////////////////////////////////
// SECURITY HEADERS
//////////////////////////////////////////////////////
app.use(securityHeaders);

//////////////////////////////////////////////////////
// INPUT SANITIZATION
//////////////////////////////////////////////////////
app.use(sanitizeInput);

//////////////////////////////////////////////////////
// RATE LIMITER
//////////////////////////////////////////////////////
app.use(rateLimiter);

//////////////////////////////////////////////////////
// FILE UPLOAD RATE LIMITER
//////////////////////////////////////////////////////
app.use(uploadLimiter);

//////////////////////////////////////////////////////
// REQUEST LOGGER
//////////////////////////////////////////////////////
app.use(requestLogger);
//////////////////////////////////////////////////////
// REAL API METRICS (for System Monitoring dashboard) — additive, isolated
//////////////////////////////////////////////////////
app.use(apiMetricsMiddleware);

//////////////////////////////////////////////////////

//////////////////////////////////////////////////////
// NOTE: /uploads MUST be publicly readable (no authMiddleware). These are
// static display assets — student photos, tenant logos, etc. — loaded via
// <img src="/uploads/..."> tags, and browsers CANNOT attach a Bearer token to
// an <img> request. With authMiddleware here, every image request returned 401
// and showed a broken-image icon. Files are served by opaque filename only.
app.use(
  "/uploads",
  // Speed: photos/logos are cached by the browser for 1 day (ETag still
  // re-validates), so bulk print of 80+ cards doesn't re-download the logo,
  // watermark and photos every time the page is opened.
  express.static(path.join(__dirname, "../uploads"), { maxAge: "1d", etag: true })
);

//////////////////////////////////////////////////////
// ROUTES THAT SKIP SUBSCRIPTION CHECK
//////////////////////////////////////////////////////
app.use("/api", healthRoutes);
app.use("/api", siteRoutes);
// Strict limiter only on credential endpoints (not portal-config / refresh / logout)
// register-tenant is public (no auth) and creates a tenant + admin user —
// without a limiter it's abusable for spam tenant/account creation.
app.use(["/api/auth/login", "/api/auth/google", "/api/auth/mfa/verify", "/api/auth/forgot-password", "/api/auth/reset-password", "/api/auth/register-tenant"], authLimiter);
app.use("/api/auth", authRoutes);
app.use("/api/tenant", tenantRoutes);
app.use("/api/super-admin", authMiddleware, allowRoles("SUPER_ADMIN"), verifySuperAdmin, superAdminIpAllowlist, superAdminAudit, superAdminRoutes);
app.use("/api/reports", authMiddleware, allowRoles("SUPER_ADMIN"), verifySuperAdmin, superAdminIpAllowlist, superAdminAudit, superadminreportsRoutes);
app.use("/api/super-admin/system-settings", authMiddleware, allowRoles("SUPER_ADMIN"), verifySuperAdmin, superAdminIpAllowlist, superAdminAudit, systemSettingsRoutes);
app.use("/api/security", authMiddleware, allowRoles("SUPER_ADMIN"), verifySuperAdmin, superAdminIpAllowlist, superAdminAudit, securityRoutes);
app.use("/api/database", authMiddleware, allowRoles("SUPER_ADMIN"), verifySuperAdmin, superAdminIpAllowlist, superAdminAudit, databaseRoutes);
app.use("/api/monitoring", authMiddleware, allowRoles("SUPER_ADMIN"), verifySuperAdmin, superAdminIpAllowlist, superAdminAudit, monitoringRoutes);
// YNCMS — Central Management & Control System: tenant-wise problem dashboard.
// Additive mount only; every other line above/below is untouched. If this
// router ever throws during setup, it would only affect this one path —
// Express mounts are isolated per sub-router.
try {
  app.use("/api/tenant-monitor", authMiddleware, allowRoles("SUPER_ADMIN"), verifySuperAdmin, superAdminIpAllowlist, superAdminAudit, tenantMonitorRoutes);
} catch (mountError) {
  console.error("[YNCMS] tenant-monitor route failed to mount (ERP continues normally):", mountError);
}
app.use("/api/super-admin/modules", authMiddleware, allowRoles("SUPER_ADMIN"), verifySuperAdmin, superAdminIpAllowlist, superAdminAudit, moduleManagementRoutes);
app.use("/api/super-admin/plugins", authMiddleware, allowRoles("SUPER_ADMIN"), verifySuperAdmin, superAdminIpAllowlist, superAdminAudit, pluginManagementRoutes);
app.use("/api/super-admin/themes", authMiddleware, allowRoles("SUPER_ADMIN"), verifySuperAdmin, superAdminIpAllowlist, superAdminAudit, themeManagementRoutes);
app.use("/api/super-admin/audit-center", authMiddleware, allowRoles("SUPER_ADMIN"), verifySuperAdmin, superAdminIpAllowlist, superAdminAudit, auditCenterRoutes);
app.use("/api/super-admin/notification-center", authMiddleware, allowRoles("SUPER_ADMIN"), verifySuperAdmin, superAdminIpAllowlist, superAdminAudit, notificationCenterRoutes);
app.use("/api/super-admin/report-center", authMiddleware, allowRoles("SUPER_ADMIN"), verifySuperAdmin, superAdminIpAllowlist, superAdminAudit, reportCenterRoutes);
app.use("/api/super-admin/support-center", authMiddleware, allowRoles("SUPER_ADMIN"), verifySuperAdmin, superAdminIpAllowlist, superAdminAudit, supportCenterRoutes);
app.use("/api/super-admin/subscription-management", authMiddleware, allowRoles("SUPER_ADMIN"), verifySuperAdmin, superAdminIpAllowlist, superAdminAudit, subscriptionMgmtRoutes);
app.use("/api/super-admin/users", authMiddleware, allowRoles("SUPER_ADMIN"), verifySuperAdmin, superAdminIpAllowlist, superAdminAudit, userManagementRoutes);
app.use("/api/super-admin/iam", authMiddleware, allowRoles("SUPER_ADMIN"), verifySuperAdmin, superAdminIpAllowlist, superAdminAudit, iamRoutes);
app.use("/api/subscriptions", authMiddleware, subscriptionRoutes);
app.use("/api/subscription-payments", authMiddleware, subscriptionPaymentRoutes);
app.use("/api/modules", tenantModuleRoutes);

//////////////////////////////////////////////////////
// SUBSCRIPTION CHECK
//////////////////////////////////////////////////////
app.use(subscriptionCheckMiddleware);

//////////////////////////////////////////////////////
// MAINTENANCE GATE (hard maintenance -> 503 for non super-admins)
//////////////////////////////////////////////////////
app.use(maintenanceGateMiddleware);

//////////////////////////////////////////////////////
// AUDIT LOGGING (after auth + subscription — captures all write ops)
//////////////////////////////////////////////////////
app.use(auditMiddleware);

//////////////////////////////////////////////////////
// TENANT ISOLATION (prevents cross-tenant data access)
//////////////////////////////////////////////////////
app.use(enforceTenantIsolation);

//////////////////////////////////////////////////////
// AUTO-CACHE
//////////////////////////////////////////////////////
app.use(autoCacheMiddleware);

//////////////////////////////////////////////////////
// DASHBOARD
//////////////////////////////////////////////////////
app.use("/api/dashboard", dashboardRoutes);
app.use("/api/settings", authMiddleware, allowRoles("SUPER_ADMIN", "ADMIN", "TENANT_ADMIN"), settingsRoutes);

//////////////////////////////////////////////////////
// ACADEMIC
//////////////////////////////////////////////////////
app.use("/api/academic", academicRoutes);
app.use("/api/class", classRoutes);
app.use("/api/section", sectionRoutes);
// master-data is default-ON for all 4 institution types already, so no new module assignment is needed.
app.use("/api/departments", moduleGate("master-data"), departmentRoutes);
// Multi-Tenant Multi-SaaS Phase T4 — College/University advanced modules.
// Each is default-OFF for School/Coaching (not in their module template —
// see institution-type.config.ts) and default-ON for College/University.
app.use("/api/alumni", moduleGate("alumni"), alumniRoutes);
app.use("/api/research-publications", moduleGate("research-publications"), researchRoutes);
app.use("/api/placements", moduleGate("placement"), placementRoutes);
app.use("/api/course-registrations", moduleGate("course-registration"), courseRegistrationRoutes);
app.use("/api/scholarships", moduleGate("scholarship"), scholarshipRoutes);
// Coaching Suite Phase 1 — default-ON for Coaching, optional for the other 3 types.
app.use("/api/leads", moduleGate("lead-crm"), leadCrmRoutes);
app.use("/api/batches", moduleGate("batches"), batchesRoutes);
app.use("/api/lms", moduleGate("lms"), lmsRoutes);
app.use("/api/cbt", moduleGate("cbt-omr"), cbtOmrRoutes);
app.use("/api/faculty-payouts", moduleGate("faculty-payouts"), facultyPayoutsRoutes);
app.use("/api/materials", moduleGate("study-materials"), studyMaterialsRoutes);
app.use("/api/fee-emi", moduleGate("fee-emi"), feeEmiRoutes);
// Phase 2 — College Suite.
app.use("/api/merit", moduleGate("merit-admissions"), meritAdmissionsRoutes);
app.use("/api/curriculum", moduleGate("cbcs-curriculum"), cbcsCurriculumRoutes);
app.use("/api/semester-exams", moduleGate("semester-exams"), semesterExamsRoutes);
app.use("/api/accreditation", moduleGate("accreditation"), accreditationRoutes);
app.use("/api/attendance-eligibility", moduleGate("attendance-eligibility"), attendanceEligibilityRoutes);
app.use("/api/governance", moduleGate("governance"), governanceRoutes);
app.use("/api/coe", moduleGate("coe-suite"), coeSuiteRoutes);
app.use("/api/research", moduleGate("research-phd"), researchPhdRoutes);
app.use("/api/affiliation", moduleGate("affiliation"), affiliationRoutes);
app.use("/api/fund-accounting", moduleGate("fund-accounting"), fundAccountingRoutes);
app.use("/api/digital-repository", moduleGate("digital-repository"), digitalRepositoryRoutes);
app.use("/api/international-office", moduleGate("international-office"), internationalOfficeRoutes);
// Register under both singular and plural — different frontend pages use
// "/api/subject" (teachers, masters) and "/api/subjects" (SubjectsPage, timetable, exams).
app.use("/api/subject", subjectRoutes);
app.use("/api/subjects", subjectRoutes);

//////////////////////////////////////////////////////
// STUDENTS
// IMPORTANT: Enterprise student routes MUST be mounted before the CRUD
// router because student.routes.ts ends with /:id, which otherwise captures
// /full and returns the student-by-id response instead of dashboard data.
//////////////////////////////////////////////////////
// House assignment (must be before student routes so "/house-assign" is not taken as :id)
// FOUNDER is view-only on operational modules (decisions go through approvals).
app.use(["/api/students", "/api/fees", "/api/teachers", "/api/hr", "/api/transport", "/api/library", "/api/hostel", "/api/attendance"], authMiddleware, (req: any, res: any, next: any) => {
  if (String(req.user?.role || "").toUpperCase() === "FOUNDER" && !["GET", "HEAD", "OPTIONS"].includes(req.method)) {
    return res.status(403).json({ success: false, message: "Founder access is view-only" });
  }
  next();
});
// Transport / Driver / Hostel staff may never create, edit or delete student records.
app.use("/api/students", authMiddleware, (req: any, res: any, next: any) => {
  const role = String(req.user?.role || "").toUpperCase();
  if (["TRANSPORT_MANAGER", "DRIVER", "HOSTEL_WARDEN"].includes(role) && !["GET", "HEAD", "OPTIONS"].includes(req.method)) {
    return res.status(403).json({ success: false, message: "Not allowed" });
  }
  next();
});
app.use("/api/students", moduleGate("students"), studentHouseRoutes);
app.use("/api/students", moduleGate("students"), studentDashboardRoutes);
app.use("/api/students/search", moduleGate("students"), studentSearchRoutes);
app.use("/api/students", moduleGate("students"), studentSearchRoutes);
app.use("/api/students", moduleGate("students"), studentCommunicationRoutes);
app.use("/api/students", moduleGate("students"), studentOperationsRoutes);
// medical / achievements / disciplinary / timeline / identification / academic-record / bulk-old-entry (tenant-safe; must be before studentRoutes)
app.use("/api/students", moduleGate("students"), studentExtraRoutes);
// Certificates page (/api/students/certificates/...). Controller checks tenantId on every student;
// students / parents must not generate certificates, so they are blocked here.
app.use("/api/students/certificates", moduleGate("students"), (req: any, res: any, next: any) => {
  const h = String(req.headers.authorization || "");
  try {
    // Verify the token's SIGNATURE here too (not just base64-decode the
    // payload) — an unverified decode would trust a role claim nobody
    // actually signed, which an attacker could tamper with.
    const role = h.startsWith("Bearer ") ? String((verifyToken(h.slice(7)) as any)?.role || "").toUpperCase() : "";
    if (role === "STUDENT" || role === "PARENT") return res.status(403).json({ success: false, message: "Not allowed" });
  } catch { /* unreadable token: the router's own authMiddleware rejects it */ }
  next();
}, studentCertificateRoutes);
// Many pages call /api/students/operations/... (BulkAdmission, Transfer, Siblings, Audit log, Vaccination, Duplicates)
app.use("/api/students/operations", moduleGate("students"), studentOperationsRoutes);
// pages call /api/students/reports/promotion etc. - keep the old path too
app.use("/api/students/reports", moduleGate("students"), studentReportsRoutes);
app.use("/api/students", moduleGate("students"), studentReportsRoutes);
app.use("/api/students", moduleGate("students"), studentRoutes);

//////////////////////////////////////////////////////
// TEACHERS
//////////////////////////////////////////////////////
// IMPORTANT: teacherRoutes defines a catch-all `GET /:id` route. Any new
// specific-path teacher route (e.g. /complaints, /applications,
// /my-class-students/*) MUST be registered BEFORE teacherRoutes, or Express
// will match it as `/:id` first (treating "complaints" as a teacher id).
app.use("/api/teacher", moduleGate("teachers"), teacherComplaintRoutes);
app.use("/api/teacher", moduleGate("teachers"), teacherApplicationRoutes);
app.use("/api/teacher", moduleGate("teachers"), teacherStudentCredentialRoutes);
app.use("/api/teacher", moduleGate("teachers"), teacherChapterTestRoutes);
app.use("/api/teacher", moduleGate("teachers"), teacherRoutes);
// Principal portal (permissions come from Settings -> Roles & Permissions)
app.use("/api/principal", principalRoutes);
app.use("/api/teacher", moduleGate("teachers"), teacherDashboardRoutes);
app.use("/api/teacher", moduleGate("teachers"), teacherLeaveRoutes);
app.use("/api/teacher", moduleGate("teachers"), teacherSalaryRoutes);
app.use("/api/teacher", moduleGate("teachers"), teacherPerformanceRoutes);
app.use("/api/teacher", moduleGate("teachers"), teacherDocumentRoutes);
app.use("/api/teacher", moduleGate("teachers"), communicationRoutes);
// Teacher reports have their own prefix — under /api/teacher they were
// shadowed by teacherRoutes' GET /:id (and the frontend calls /api/teacher-report).
app.use("/api/teacher-report", moduleGate("teachers"), teacherReportRoutes);
app.use("/api/teacher", moduleGate("teachers"), teacherSettingsRoutes);
// Frontend calls /api/teacher-leave, -salary, -performance, -document, -settings.
// Under /api/teacher their "/" routes are shadowed by teacherRoutes (GET /:id),
// so they get their own prefixes. The old mounts above stay as they were.
app.use("/api/teacher-leave", moduleGate("teachers"), teacherLeaveRoutes);
app.use("/api/teacher-salary", moduleGate("teachers"), teacherSalaryRoutes);
app.use("/api/teacher-performance", moduleGate("teachers"), teacherPerformanceRoutes);
app.use("/api/teacher-document", moduleGate("teachers"), teacherDocumentRoutes);
app.use("/api/teacher-settings", moduleGate("teachers"), teacherSettingsRoutes);
app.use("/api/teacher-communication", moduleGate("teachers"), communicationRoutes);

//////////////////////////////////////////////////////
// ATTENDANCE
//////////////////////////////////////////////////////
app.use("/api/attendance", moduleGate("attendance"), attendanceRoutes);
app.use("/api/attendance", moduleGate("attendance"), attendanceReportRoutes);
// Attendance Report page calls /api/attendance/report/{monthly,datewise,yearly,classwise,school} (old /api/attendance/monthly path stays)
app.use("/api/attendance/report", moduleGate("attendance"), attendanceReportRoutes);

//////////////////////////////////////////////////////
// TIMETABLE
//////////////////////////////////////////////////////
app.use("/api/timetable", moduleGate("timetable"), timetableRoutes);

//////////////////////////////////////////////////////
// ADMISSION
//////////////////////////////////////////////////////
// read-only Admission Dashboard / List / Detail (GET only; POST / stays in admissionRoutes)
app.use("/api/admission", moduleGate("students"), admissionViewRoutes);
app.use("/api/admissions", moduleGate("students"), admissionViewRoutes);
app.use("/api/enquiry", moduleGate("students"), enquiryRoutes);
app.use("/api/assignment", moduleGate("students"), assignmentRoutes);
app.use("/api/admission", moduleGate("students"), admissionRoutes);
app.use("/api/enrollment", moduleGate("students"), enrollmentRoutes);

//////////////////////////////////////////////////////
// FEES
//////////////////////////////////////////////////////
app.use("/api/fees", moduleGate("fees"), feesRoutes);

//////////////////////////////////////////////////////
// FINANCE (new module — mounted the same way as every other tenant module)
//////////////////////////////////////////////////////
app.use("/api/finance", moduleGate("finance"), financeRoutes);

//////////////////////////////////////////////////////
// EXAMS
//////////////////////////////////////////////////////
app.use("/api/exam", moduleGate("exams"), examRoutes);
app.use("/api/grade", moduleGate("exams"), gradeRoutes);
app.use("/api/room", moduleGate("exams"), roomRoutes);

//////////////////////////////////////////////////////
// LIBRARY
//////////////////////////////////////////////////////
app.use("/api/library", moduleGate("library"), libraryRoutes);

//////////////////////////////////////////////////////
// TRANSPORT
//////////////////////////////////////////////////////
// GPS tracking (must be mounted before the generic /api/transport router)
app.use("/api/transport/tracking", moduleGate("transport"), authMiddleware, resolveTenantForTracking, trackingRoutes);
app.use("/api/transport", moduleGate("transport"), transportRoutes);

//////////////////////////////////////////////////////
// STUDENT PORTAL
//////////////////////////////////////////////////////
app.use("/api/student-portal", studentPortalRoutes);

//////////////////////////////////////////////////////
// PARENT PORTAL
//////////////////////////////////////////////////////
app.use("/api/parent", authMiddleware, parentRoutes);

//////////////////////////////////////////////////////
// SIGNATURE
//////////////////////////////////////////////////////
app.use("/api/signature", signatureRoutes);

//////////////////////////////////////////////////////
// BACKUP
//////////////////////////////////////////////////////
app.use("/api/backup", backupRoutes);

//////////////////////////////////////////////////////
// PERMISSIONS
//////////////////////////////////////////////////////
app.use("/api/permissions", permissionsRoutes);

//////////////////////////////////////////////////////
// AI ASSISTANT
//////////////////////////////////////////////////////
app.use("/api/ai", aiAssistantRoutes);

//////////////////////////////////////////////////////
// MASTERS
//////////////////////////////////////////////////////
app.use("/api/masters", masterRoutes);

//////////////////////////////////////////////////////
// ENTERPRISE MODULES
//////////////////////////////////////////////////////
app.use("/api/hostel", moduleGate("hostel"), hostelRoutes);
app.use("/api/communication", moduleGate("communication"), communicationNewRoutes);
app.use("/api/hr", moduleGate("hr"), hrRoutes);
app.use("/api/inventory", moduleGate("inventory"), inventoryRoutes);
app.use("/api/certificate", moduleGate("certificates"), certificateRoutes);
app.use("/api/notification", notificationRoutes);
app.use("/api/founder", founderRoutes);
app.use("/api/teacher-insights", moduleGate("teachers"), teacherInsightsRoutes);
// Notification Center (send / queue / logs / config). It was never mounted, so the page got 404.
// Only school leadership may use it; other roles use /api/notification (their own inbox).
app.use("/api/notifications", authMiddleware, (req: any, res: any, next: any) => {
  const role = String(req.user?.role || "").toUpperCase();
  if (!["ADMIN", "TENANT_ADMIN", "PRINCIPAL"].includes(role)) return res.status(403).json({ success: false, message: "Not allowed" });
  next();
}, notificationEngineRoutes);
app.use("/api/report", reportRoutes);
app.use("/api/gate-pass", moduleGate("gate-pass"), gatePassRoutes);
app.use("/api/events", moduleGate("events"), eventRoutes);

app.use("/api/workflow", moduleGate("workflow"), workflowRoutes);
app.use("/api/approvals", approvalRoutes);
app.use("/api/form-builder", moduleGate("form-builder"), formBuilderRoutes);
app.use("/api/report-builder", moduleGate("report-builder"), reportBuilderRoutes);
app.use("/api/audit", auditRoutes);
app.use("/api/scheduler", moduleGate("scheduler"), schedulerRoutes);
app.use("/api/dashboard-builder", moduleGate("dashboard-builder"), dashboardBuilderRoutes);
app.use("/api/theme", themeRoutes);
app.use("/api/qr", moduleGate("id-cards"), qrRoutes);
app.use("/api/payment-gateway", moduleGate("fees"), paymentGatewayRoutes);
app.use("/api/file-manager", moduleGate("file-manager"), fileManagerRoutes);
app.use("/api/import-export", moduleGate("import-export"), importExportRoutes);
app.use("/api/queue", queueRoutes);

//////////////////////////////////////////////////////
// SWAGGER
//////////////////////////////////////////////////////
// Publicly exposing the API explorer in production has no upside (it's
// nearly empty anyway per the audit) and a little downside (route/schema
// discovery for an attacker) — only mount it outside production.
if (process.env.NODE_ENV !== "production") {
  app.use("/api-docs", swaggerUi.serve, swaggerUi.setup(swaggerSpec));
}

//////////////////////////////////////////////////////
// ERROR HANDLING
//////////////////////////////////////////////////////
app.use(notFoundHandler);
app.use(errorHandler);

export default app;
