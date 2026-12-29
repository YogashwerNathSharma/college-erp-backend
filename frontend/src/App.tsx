import {
  BrowserRouter,
  Routes,
  Route,
  Navigate,
  Outlet,
  useLocation,
} from "react-router-dom";
import { Toaster } from "react-hot-toast";

import { useState, useEffect, lazy, Suspense, Component, ReactNode } from "react";
import axios from "axios";
import { API_BASE_URL } from "./config/api";
import { ThemeProvider } from "./context/ThemeContext";
import { AcademicYearProvider } from "./context/AcademicYearContext";
import { ModuleProvider } from "./context/ModuleContext";
import { PortalProvider } from "./context/PortalContext";

// ✅ Only Layout components stay as eager imports (always visible)
import Sidebar from "./components/Sidebar";
import TopNavbar from "./components/TopNavbar";
import YnAiAssistant from "./components/YnAiAssistant";
// Floating AI button temporarily hidden. Set to true to show it again.
const SHOW_AI_ASSISTANT = false;
import ModuleRouteGuard from "./guards/ModuleRouteGuard";
import GracePeriodBanner from "./components/common/GracePeriodBanner";
import MaintenanceBanner from "./components/common/MaintenanceBanner";
import MobileBottomNav from "./components/common/MobileBottomNav";



// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
// PAGE LOADER (lightweight spinner shown while pages load)
// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
const PageLoader = () => (
  <div className="flex flex-col items-center justify-center h-64 animate-fade-in">
    <div className="relative">
      <div className="w-12 h-12 rounded-full border-4 border-gray-200 dark:border-slate-700" />
      <div className="absolute inset-0 w-12 h-12 rounded-full border-4 border-transparent border-t-primary-500 animate-spin" />
    </div>
    <p className="mt-4 text-sm text-gray-400 dark:text-gray-500">Loading...</p>
  </div>
);

// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
// LAZY IMPORTS — Each page loads ONLY when user visits it
// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

// 🔄 Retry wrapper for lazy imports — handles chunk load failures on slow mobile networks
function lazyWithRetry(importFn: () => Promise<any>) {
  return lazy(() =>
    importFn().catch((error: any) => {
      // On chunk load failure, retry once after a short delay
      return new Promise<any>((resolve) => setTimeout(resolve, 1500))
        .then(() => importFn())
        .catch(() => {
          // If retry also fails, reload the page to clear stale chunk cache
          // Only reload if we haven't already (prevent infinite loop)
          const hasReloaded = sessionStorage.getItem("chunk_reload");
          if (!hasReloaded) {
            sessionStorage.setItem("chunk_reload", "1");
            window.location.reload();
          }
          throw error; // let ErrorBoundary handle it
        });
    })
  );
}

// Report card print pages — lazy, so the heavy PDF library (jspdf + html2canvas)
// loads only when a report card is opened, not on login / teacher portal start.
const ReportCard = lazyWithRetry(() => import("./pages/exams/ReportCard"));
const BulkReportCard = lazyWithRetry(() => import("./pages/exams/BulkReportCard"));
const ConsolidatedReportCard = lazyWithRetry(() => import("./pages/exams/ConsolidatedReportCard"));
const ConsolidatedBulkReportCard = lazyWithRetry(() => import("./pages/exams/ConsolidatedBulkReportCard"));

// Auth
const LoginPage = lazyWithRetry(() => import("./pages/login/LoginPages"));
const ForgotPassword = lazyWithRetry(() => import("./pages/login/ForgotPassword"));
const ChangePassword = lazyWithRetry(() => import("./pages/login/ChangePassword"));
const RegisterSchool = lazyWithRetry(() => import("./pages/login/RegisterSchool"));

// Dashboards
const TodayDashboard = lazyWithRetry(() => import("./pages/dashboard/TodayDashboard"));
const SuperAdminDashboard = lazyWithRetry(() => import("./pages/superAdmin/SuperAdminDashboard"));

// SuperAdmin Pages
const TenantsPage = lazyWithRetry(() => import("./pages/superAdmin/TenantsPage"));
const SuperAdminSettings = lazyWithRetry(() => import("./pages/superAdmin/SuperAdminSettings"));
const SubscriptionManagement = lazyWithRetry(() => import("./pages/superAdmin/SubscriptionManagement"));
const UserManagement = lazyWithRetry(() => import("./pages/superAdmin/UserManagement"));
const IAMPage = lazyWithRetry(() => import("./pages/superAdmin/IAMPage"));
const TenantRolesPage = lazyWithRetry(() => import("./pages/superAdmin/TenantRolesPage"));
const ModuleManagement = lazyWithRetry(() => import("./pages/superAdmin/ModuleManagement"));
const TenantModuleAssignment = lazyWithRetry(() => import("./pages/superAdmin/TenantModuleAssignment"));
const PluginManagement = lazyWithRetry(() => import("./pages/superAdmin/PluginManagement"));
const ThemeManagement = lazyWithRetry(() => import("./pages/superAdmin/ThemeManagement"));
const MonitoringPage = lazyWithRetry(() => import("./pages/superAdmin/MonitoringPage"));
const TenantMonitorPage = lazyWithRetry(() => import("./pages/superAdmin/TenantMonitorPage"));
const DatabaseManagement = lazyWithRetry(() => import("./pages/superAdmin/DatabaseManagement"));
const SecurityCenter = lazyWithRetry(() => import("./pages/superAdmin/SecurityCenter"));
const AuditCenter = lazyWithRetry(() => import("./pages/superAdmin/AuditCenter"));
const ReportCenter = lazyWithRetry(() => import("./pages/superAdmin/ReportCenter"));
const SANotificationCenter = lazyWithRetry(() => import("./pages/superAdmin/NotificationCenter"));
const SupportCenter = lazyWithRetry(() => import("./pages/superAdmin/SupportCenter"));
const SystemSettings = lazyWithRetry(() => import("./pages/superAdmin/SystemSettings"));

// Student Module
const StudentsPage = lazyWithRetry(() => import("./pages/students/StudentsPage"));
const AdmissionForm = lazyWithRetry(() => import("./pages/students/AdmissionForm"));
const OldStudentEntry = lazyWithRetry(() => import("./pages/students/OldStudentEntry"));
const PromotionPage = lazyWithRetry(() => import("./pages/students/PromotionPage"));
const AgeSettings = lazyWithRetry(() => import("./pages/students/AgeSettings"));
const PrintStudents = lazyWithRetry(() => import("./pages/students/PrintStudents"));
const RecycleBinPage = lazyWithRetry(() => import("./pages/students/RecycleBinPage"));
const EditStudentPage = lazyWithRetry(() => import("./pages/students/EditStudentPage"));
const StudentIdCardPage = lazyWithRetry(() => import("./pages/students/StudentIdCard"));
const StudentReportsPage = lazyWithRetry(() => import("./pages/students/StudentReportsPage"));
const AdminStudentDashboard = lazyWithRetry(() => import("./pages/students/AdminStudentDashboard"));
const StudentDashboard = lazyWithRetry(() => import("./pages/students/StudentDashboard"));
const StudentProfilePage = lazyWithRetry(() => import("./pages/students/StudentProfilePage"));
const StudentMobileHome = lazyWithRetry(() => import("./pages/students/StudentMobileHome"));
const StudentMyProfilePage = lazyWithRetry(() => import("./pages/students/StudentMyProfilePage"));
const StudentReportCardPage = lazyWithRetry(() => import("./pages/students/StudentReportCardPage"));
const StudentComplaintsPage = lazyWithRetry(() => import("./pages/students/StudentComplaintsPage"));
const StudentApplicationsPage = lazyWithRetry(() => import("./pages/students/StudentApplicationsPage"));
const StudentChapterTestPage = lazyWithRetry(() => import("./pages/students/StudentChapterTestPage"));
const StudentFeesMobilePage = lazyWithRetry(() => import("./pages/students/StudentFeesMobilePage"));
const StudentAttendanceMobilePage = lazyWithRetry(() => import("./pages/students/StudentAttendanceMobilePage"));

// Student Module - Extended Pages
const BulkAdmission = lazyWithRetry(() => import("./pages/students/BulkAdmission"));
const StudentTimeline = lazyWithRetry(() => import("./pages/students/StudentTimeline"));
const MedicalHistory = lazyWithRetry(() => import("./pages/students/MedicalHistory"));
const AchievementsPage = lazyWithRetry(() => import("./pages/students/AchievementsPage"));
const DisciplinaryRecords = lazyWithRetry(() => import("./pages/students/DisciplinaryRecords"));
const BulkExport = lazyWithRetry(() => import("./pages/students/BulkExport"));
const AcademicRecord = lazyWithRetry(() => import("./pages/students/AcademicRecord"));
const StudentIdentification = lazyWithRetry(() => import("./pages/students/StudentIdentification"));
const StudentPrintEngine = lazyWithRetry(() => import("./pages/students/StudentPrintEngine"));

// Student Module - Enterprise Upgrade Pages (NEW)
const QuickAdmissionForm = lazyWithRetry(() => import("./pages/students/QuickAdmissionForm"));
const AdmissionApproval = lazyWithRetry(() => import("./pages/students/AdmissionApproval"));
const StudentTransfer = lazyWithRetry(() => import("./pages/students/StudentTransfer"));
const StudentCertificates = lazyWithRetry(() => import("./pages/students/StudentCertificates"));
const StudentCommunication = lazyWithRetry(() => import("./pages/students/StudentCommunication"));
const BulkCommunication = lazyWithRetry(() => import("./pages/students/BulkCommunication"));
const StudentVaccination = lazyWithRetry(() => import("./pages/students/StudentVaccination"));
const StudentSiblings = lazyWithRetry(() => import("./pages/students/StudentSiblings"));
const DuplicateManager = lazyWithRetry(() => import("./pages/students/DuplicateManager"));
const StudentAuditLog = lazyWithRetry(() => import("./pages/students/StudentAuditLog"));
const SavedFilters = lazyWithRetry(() => import("./pages/students/SavedFilters"));

// Parent Portal Pages (Route-based)
const ParentLayoutComponent = lazyWithRetry(() => import("./pages/parent-portal/ParentLayout"));
const ParentDashboardPage = lazyWithRetry(() => import("./pages/parent-portal/ParentDashboardPage"));
const ParentAttendancePage = lazyWithRetry(() => import("./pages/parent-portal/ParentAttendancePage"));
const ParentResultsPage = lazyWithRetry(() => import("./pages/parent-portal/ParentResultsPage"));
const ParentFeesPage = lazyWithRetry(() => import("./pages/parent-portal/ParentFeesPage"));
const ParentNoticesPage = lazyWithRetry(() => import("./pages/parent-portal/ParentNoticesPage"));
const ParentProfilePage = lazyWithRetry(() => import("./pages/parent-portal/ParentProfilePage"));

// Reports
const ReportsPage = lazyWithRetry(() => import("./pages/reports/ReportsPage"));
const CertificateGenerator = lazyWithRetry(() => import("./pages/reports/CertificateGenerator"));
const AnalyticsPage = lazyWithRetry(() => import("./pages/reports/AnalyticsPage"));
const ReportCardPDFPage = lazyWithRetry(() => import("./pages/reports/ReportCardPDFPage"));
const FeeReceiptPDFPage = lazyWithRetry(() => import("./pages/reports/FeeReceiptPDFPage"));

// Subscriptions
const SubscriptionsPage = lazyWithRetry(() => import("./pages/subscriptions/SubscriptionsPage"));
const SubscriptionSettings = lazyWithRetry(() => import("./pages/subscriptions/SubscriptionSettings"));
const SubscriptionExpired = lazyWithRetry(() => import("./pages/subscriptions/SubscriptionExpired"));
const InstitutionSetupLanding = lazyWithRetry(() => import("./pages/setup/InstitutionSetupLanding"));
const PlanComparison = lazyWithRetry(() => import("./pages/subscriptions/PlanComparison"));

// Settings
const TenantAdminSettings = lazyWithRetry(() => import("./pages/settings/TenantAdminSettings"));
const SignatureMaster = lazyWithRetry(() => import("./pages/settings/SignatureMaster"));
const ThemePage = lazyWithRetry(() => import("./pages/settings/theme/ThemePage"));
const DesktopStylePage = lazyWithRetry(() => import("./pages/settings/desktop-style/DesktopStylePage"));
const RolesPermissions = lazyWithRetry(() => import("./pages/settings/RolesPermissions"));
const SettingsPage = lazyWithRetry(() => import("./pages/SettingsPage"));

// Academic Year
const AcademicYearPage = lazyWithRetry(() => import("./pages/academic-year/AcademicYearPage"));

// Classes
const ClassesPage = lazyWithRetry(() => import("./pages/classes/ClassesPage"));

// Sections
const Sections = lazyWithRetry(() => import("./pages/Sections/SectionsPage"));

// Subjects
const SubjectsPage = lazyWithRetry(() => import("./pages/Subjects/SubjectsPage"));
const SubjectRecycleBinPage = lazyWithRetry(() => import("./pages/Subjects/SubjectRecycleBinPage"));

// Teachers
const Teachers = lazyWithRetry(() => import("./pages/teachers/Teachers"));
const AddEditTeacher = lazyWithRetry(() => import("./pages/teachers/AddEditTeacher"));
const TeacherDashboard = lazyWithRetry(() => import("./pages/teachers/TeacherDashboard"));
const TeacherProfile = lazyWithRetry(() => import("./pages/teachers/TeacherProfile"));
const AssignSubjectToTeacher = lazyWithRetry(() => import("./pages/teachers/AssignSubjectToTeacher"));
const TeacherTimetable = lazyWithRetry(() => import("./pages/teachers/TeacherTimetable"));
const TeacherAttendance = lazyWithRetry(() => import("./pages/teachers/TeacherAttendance"));
const LeaveManagement = lazyWithRetry(() => import("./pages/teachers/LeaveManagement"));
const TeacherSalary = lazyWithRetry(() => import("./pages/teachers/TeacherSalary"));
const TeacherPerformance = lazyWithRetry(() => import("./pages/teachers/TeacherPerformance"));
const TeacherDocuments = lazyWithRetry(() => import("./pages/teachers/TeacherDocuments"));
const Communication = lazyWithRetry(() => import("./pages/teachers/Communication"));
const TeacherReports = lazyWithRetry(() => import("./pages/teachers/TeacherReports"));
const TeacherSettings = lazyWithRetry(() => import("./pages/teachers/TeacherSettings"));
const TeacherIdCard = lazyWithRetry(() => import("./pages/teachers/TeacherIdCard"));
const TeacherPortal = lazyWithRetry(() => import("./pages/teachers/TeacherPortal"));

// Teacher Portal Pages (Route-based — separate layout with sidebar)
const TeacherLayoutComponent = lazyWithRetry(() => import("./components/layout/TeacherLayout"));
const MyNotifications = lazyWithRetry(() => import("./pages/workspace/MyNotifications"));
const FounderInsights = lazyWithRetry(() => import("./pages/founder/FounderInsights"));
const StaffHome = lazyWithRetry(() => import("./pages/workspace/StaffHome"));
const StaffWorkspaceLayout = lazyWithRetry(() => import("./components/layout/StaffWorkspaceLayout"));
const WORKSPACE_ROLES = ["TRANSPORT_MANAGER", "DRIVER", "HOSTEL_WARDEN", "FOUNDER"];
const TeacherDashboardPage = lazyWithRetry(() => import("./pages/teacher-portal/TeacherDashboardPage"));
const MyStudentsPage = lazyWithRetry(() => import("./pages/teacher-portal/MyStudentsPage"));
const StudentFeesPage = lazyWithRetry(() => import("./pages/teacher-portal/StudentFeesPage"));
const StudentLoginsPage = lazyWithRetry(() => import("./pages/teacher-portal/StudentLoginsPage"));
const TeacherComplaintsPage = lazyWithRetry(() => import("./pages/teacher-portal/TeacherComplaintsPage"));
const TeacherApplicationsPage = lazyWithRetry(() => import("./pages/teacher-portal/TeacherApplicationsPage"));
const TeacherChapterTestPage = lazyWithRetry(() => import("./pages/teacher-portal/TeacherChapterTestPage"));
const MarkAttendancePage = lazyWithRetry(() => import("./pages/teacher-portal/MarkAttendancePage"));
const TeacherSkillsPage = lazyWithRetry(() => import("./pages/teacher-portal/TeacherSkillsPage"));
const MarksEntryPage = lazyWithRetry(() => import("./pages/teacher-portal/MarksEntryPage"));
const TeacherHomeworkPage = lazyWithRetry(() => import("./pages/teacher-portal/HomeworkPage"));
const TeacherHomeworkDetailPage = lazyWithRetry(() => import("./pages/teacher-portal/HomeworkDetailPage"));
const MyTimetablePage = lazyWithRetry(() => import("./pages/teacher-portal/MyTimetablePage"));

const MyLeavePage = lazyWithRetry(() => import("./pages/teacher-portal/MyLeavePage"));
const MySalaryPage = lazyWithRetry(() => import("./pages/teacher-portal/MySalaryPage"));
const TeacherNoticesPage = lazyWithRetry(() => import("./pages/teacher-portal/NoticesPage"));
const MyClassInsights = lazyWithRetry(() => import("./pages/teacher-portal/MyClassInsights"));
const MyProfilePage = lazyWithRetry(() => import("./pages/teacher-portal/MyProfilePage"));

// Principal
const PrincipalPortal = lazyWithRetry(() => import("./pages/principal/PrincipalPortal"));

// Timetable
const TimetablePage = lazyWithRetry(() => import("./pages/timeTable/TimetablePage"));

// Fees Module
const FeeHeadPage = lazyWithRetry(() => import("./pages/fees/FeeHeadPage"));
const FeeStructurePage = lazyWithRetry(() => import("./pages/fees/FeeStructurePage"));
const FeeDiscountPage = lazyWithRetry(() => import("./pages/fees/FeeDiscountPage"));
const FineRulePage = lazyWithRetry(() => import("./pages/fees/FineRulePage"));
const FeeCollectionPage = lazyWithRetry(() => import("./pages/fees/FeeCollectionPage"));
const FeeDashboardPage = lazyWithRetry(() => import("./pages/fees/FeeDashboardPage"));
const AssignFeeStructurePage = lazyWithRetry(() => import("./pages/fees/AssignFeeStructurePage"));
const FeeReportsPage = lazyWithRetry(() => import("./pages/fees/FeeReportsPage"));
const FeeReceiptsPage = lazyWithRetry(() => import("./pages/fees/FeeReceiptsPage"));
const DueFeesPage = lazyWithRetry(() => import("./pages/fees/DueFeesPage"));
const StudentLedgerPage = lazyWithRetry(() => import("./pages/fees/StudentLedgerPage"));
const FeeReminderPage = lazyWithRetry(() => import("./pages/fees/FeeReminderPage"));
const FeeSettingsPage = lazyWithRetry(() => import("./pages/fees/FeeSettingsPage"));

// Exam Module
const ExamList = lazyWithRetry(() => import("./pages/exams/ExamList"));
const GradeSettings = lazyWithRetry(() => import("./pages/exams/GradeSettings"));
const CreateEditExam = lazyWithRetry(() => import("./pages/exams/CreateEditExam"));
const ExamSubjects = lazyWithRetry(() => import("./pages/exams/ExamSubjects"));
const MarksEntry = lazyWithRetry(() => import("./pages/exams/MarksEntry"));
const LifeSkillsEntry = lazyWithRetry(() => import("./pages/exams/LifeSkillsEntry"));
const ReportCardSetup = lazyWithRetry(() => import("./pages/exams/ReportCardSetup"));
const LifeSkillsBulkEntry = lazyWithRetry(() => import("./pages/exams/LifeSkillsBulkEntry"));
const Results = lazyWithRetry(() => import("./pages/exams/Results"));

// ═══ NOT lazy-loaded — these are print pages that must load immediately on mobile ═══

import { getFullUrl } from "./utils/url";
import MaintenancePage from "./pages/MaintenancePage";

const ExamSchedule = lazyWithRetry(() => import("./pages/exams/ExamSchedule"));
const ExamSchedulePrint = lazyWithRetry(() => import("./pages/exams/ExamSchedulePrint"));
const SeatingArrangement = lazyWithRetry(() => import("./pages/exams/SeatingArrangement"));
// REMOVED: Old AdmitCard page (replaced by AdmitCardPage)
const QuestionPaper = lazyWithRetry(() => import("./pages/exams/QuestionPaper"));
const InvigilatorAssignment = lazyWithRetry(() => import("./pages/exams/InvigilatorAssignment"));
const ExamDashboard = lazyWithRetry(() => import("./pages/exams/ExamDashboard"));
const ExamReports = lazyWithRetry(() => import("./pages/exams/ExamReports"));
const SeatingArrangementPage = lazyWithRetry(() => import("./pages/exams/SeatingArrangementPage"));
const RoomManagement = lazyWithRetry(() => import("./pages/exams/RoomManagement"));
const AdmitCardPage = lazyWithRetry(() => import("./pages/exams/AdmitCardPage"));
const ReportCardSelect = lazyWithRetry(() => import("./pages/exams/ReportCardSelect"));

// Designer
const DesignerPage = lazyWithRetry(() => import("./pages/designer/DesignerPage"));

// YN-UDP Template Designer
const YnUdpPage = lazyWithRetry(() => import("./pages/yn-udp/YnUdpPage"));

// Attendance
const AttendancePage = lazyWithRetry(() => import("./pages/AttendancePage/AttendancePage"));
const AttendanceReportPage = lazyWithRetry(() => import("./pages/AttendancePage/AttendanceReportPage"));
const AttendanceDashboardPage = lazyWithRetry(() => import("./pages/AttendancePage/AttendanceDashboard"));

// Library
const LibraryDashboard = lazyWithRetry(() => import("./pages/library/LibraryDashboard"));

// Transport
const TransportDashboard = lazyWithRetry(() => import("./pages/transport/TransportDashboard"));
const TransportTracking = lazyWithRetry(() => import("./pages/transport/TransportTracking"));

// Backup
const BackupPage = lazyWithRetry(() => import("./pages/backup/BackupPage"));

// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
// NEW MODULE IMPORTS
// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

// Hostel Module
const RoomAllocation = lazyWithRetry(() => import("./pages/hostel/RoomAllocation"));
const HostelFees = lazyWithRetry(() => import("./pages/hostel/HostelFees"));
const MessManage = lazyWithRetry(() => import("./pages/hostel/MessManage"));

// HR Module
const StaffList = lazyWithRetry(() => import("./pages/hr/StaffList"));
const Payroll = lazyWithRetry(() => import("./pages/hr/Payroll"));
const LeaveManage = lazyWithRetry(() => import("./pages/hr/LeaveManage"));
const StaffAttendance = lazyWithRetry(() => import("./pages/hr/StaffAttendance"));

// Communication Module
const NoticeBoard = lazyWithRetry(() => import("./pages/communication/NoticeBoard"));
const SMSSend = lazyWithRetry(() => import("./pages/communication/SMSSend"));
const WhatsAppSend = lazyWithRetry(() => import("./pages/communication/WhatsAppSend"));
const CircularCreate = lazyWithRetry(() => import("./pages/communication/CircularCreate"));

// Certificates Module
const TCGenerate = lazyWithRetry(() => import("./pages/certificates/TCGenerate"));
const CharacterCert = lazyWithRetry(() => import("./pages/certificates/CharacterCert"));
const MigrationCert = lazyWithRetry(() => import("./pages/certificates/MigrationCert"));

// Inventory Module
const InventoryDashboard = lazyWithRetry(() => import("./pages/inventory/InventoryDashboard"));
const AssetList = lazyWithRetry(() => import("./pages/inventory/AssetList"));
const AssetIssue = lazyWithRetry(() => import("./pages/inventory/AssetIssue"));
const StockManage = lazyWithRetry(() => import("./pages/inventory/StockManage"));
const StockTransactionsPage = lazyWithRetry(() => import("./pages/inventory/StockTransactionsPage"));
const SuppliersPage = lazyWithRetry(() => import("./pages/inventory/SuppliersPage"));

// Finance Module
const FinanceDashboard = lazyWithRetry(() => import("./pages/finance/FinanceDashboard"));
const AllTransactionsPage = lazyWithRetry(() => import("./pages/finance/AllTransactionsPage"));
const ErpMoneyHubPage = lazyWithRetry(() => import("./pages/finance/ErpMoneyHubPage"));
const IncomeLedgerPage = lazyWithRetry(() => import("./pages/finance/IncomeLedgerPage"));
const ExpenseLedgerPage = lazyWithRetry(() => import("./pages/finance/ExpenseLedgerPage"));
const FinanceHeadsPage = lazyWithRetry(() => import("./pages/finance/FinanceHeadsPage"));
const FinanceReportsPage = lazyWithRetry(() => import("./pages/finance/FinanceReportsPage"));
const FinanceSettingsPage = lazyWithRetry(() => import("./pages/finance/FinanceSettingsPage"));

// Admission Module
const AdmissionList = lazyWithRetry(() => import("./pages/admission/AdmissionList"));
const NewAdmission = lazyWithRetry(() => import("./pages/admission/NewAdmission"));
const AdmissionDetail = lazyWithRetry(() => import("./pages/admission/AdmissionDetail"));
const EnquiryList = lazyWithRetry(() => import("./pages/enquiry/EnquiryList"));
const EnquiryDetail = lazyWithRetry(() => import("./pages/enquiry/EnquiryDetail"));

// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
// ENTERPRISE MODULE IMPORTS
// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

// Gate Pass
const GatePassDashboard = lazyWithRetry(() => import("./pages/gate-pass/GatePassDashboard"));
// Events & Academic Calendar
const EventDashboard = lazyWithRetry(() => import("./pages/events/EventDashboard"));
const AcademicCalendarPage = lazyWithRetry(() => import("./pages/events/AcademicCalendarPage"));
// Help Desk
const HelpDeskDashboard = lazyWithRetry(() => import("./pages/helpdesk/HelpDeskDashboard"));
// Workflow Engine
const WorkflowEngine = lazyWithRetry(() => import("./pages/workflow/WorkflowEngine"));
// Approvals Page (Task 9)
const ApprovalsPage = lazyWithRetry(() => import("./pages/workflow/ApprovalsPage"));
// Accountant Portal (Task 8)
const AccountantLayout = lazyWithRetry(() => import("./components/layout/AccountantLayout"));
const AccountantDashboard = lazyWithRetry(() => import("./pages/accountant/AccountantDashboard"));
// Form Builder
const FormBuilder = lazyWithRetry(() => import("./pages/form-builder/FormBuilder"));
// Report Builder
const ReportBuilder = lazyWithRetry(() => import("./pages/report-builder/ReportBuilder"));
// Audit
const AuditDashboard = lazyWithRetry(() => import("./pages/audit/AuditDashboard"));
// Scheduler
const SchedulerDashboard = lazyWithRetry(() => import("./pages/scheduler/SchedulerDashboard"));
// Dashboard Builder
const DashboardBuilder = lazyWithRetry(() => import("./pages/dashboard-builder/DashboardBuilder"));
// QR / Barcode
const QRManager = lazyWithRetry(() => import("./pages/qr-barcode/QRManager"));
// Payment Gateway
const PaymentGateway = lazyWithRetry(() => import("./pages/payment-gateway/PaymentGateway"));
// File Manager
const FileManager = lazyWithRetry(() => import("./pages/file-manager/FileManager"));
// Notifications
const NotificationCenter = lazyWithRetry(() => import("./pages/notifications/NotificationCenter"));
// Import/Export
const ImportExport = lazyWithRetry(() => import("./pages/import-export/ImportExport"));
// Queue Monitor
const QueueMonitor = lazyWithRetry(() => import("./pages/queue/QueueMonitor"));
// Digital Signature
const DigitalSignature = lazyWithRetry(() => import("./pages/digital-signature/DigitalSignature"));
// Multi-Language
const LanguageManager = lazyWithRetry(() => import("./pages/i18n/LanguageManager"));
// AI Assistant
const AIAssistant = lazyWithRetry(() => import("./pages/ai-assistant/AIAssistant"));
// Master Module
const MasterModule = lazyWithRetry(() => import("./pages/masters/MasterModule"));
const AcademicSetupPage = lazyWithRetry(() => import("./pages/academic-setup/AcademicSetupPage"));
const DepartmentsPage = lazyWithRetry(() => import("./pages/departments/DepartmentsPage"));
// Multi-Tenant Multi-SaaS Phase T4 — College/University advanced modules (28 Dec 2026).
const AlumniPage = lazyWithRetry(() => import("./pages/alumni/AlumniPage"));
const ResearchPublicationsPage = lazyWithRetry(() => import("./pages/research-publications/ResearchPublicationsPage"));
const PlacementsPage = lazyWithRetry(() => import("./pages/placements/PlacementsPage"));
const CourseRegistrationsPage = lazyWithRetry(() => import("./pages/course-registrations/CourseRegistrationsPage"));
const ScholarshipsPage = lazyWithRetry(() => import("./pages/scholarships/ScholarshipsPage"));
// Multi-Tenant Multi-SaaS Phase 1 — Coaching Suite (Implementation Blueprint v1.0).
const LeadsPage = lazyWithRetry(() => import("./pages/leads/LeadsPage"));
const BatchOpsPage = lazyWithRetry(() => import("./pages/batch-ops/BatchOpsPage"));
const LmsPage = lazyWithRetry(() => import("./pages/lms/LmsPage"));
const CbtOmrPage = lazyWithRetry(() => import("./pages/cbt-omr/CbtOmrPage"));
const StudentExamPage = lazyWithRetry(() => import("./pages/cbt-omr/StudentExamPage"));
const FacultyPayoutsPage = lazyWithRetry(() => import("./pages/faculty-payouts/FacultyPayoutsPage"));
const StudyMaterialsPage = lazyWithRetry(() => import("./pages/study-materials/StudyMaterialsPage"));
const FeeEmiPage = lazyWithRetry(() => import("./pages/fee-emi/FeeEmiPage"));
// Phase 2 — College Suite.
const MeritAdmissionsPage = lazyWithRetry(() => import("./pages/merit-admissions/MeritAdmissionsPage"));
const CbcsCurriculumPage = lazyWithRetry(() => import("./pages/cbcs-curriculum/CbcsCurriculumPage"));
const SemesterExamsPage = lazyWithRetry(() => import("./pages/semester-exams/SemesterExamsPage"));
const AccreditationPage = lazyWithRetry(() => import("./pages/accreditation/AccreditationPage"));
const AttendanceEligibilityPage = lazyWithRetry(() => import("./pages/attendance-eligibility/AttendanceEligibilityPage"));
// Phase 3 — University Suite.
const GovernancePage = lazyWithRetry(() => import("./pages/governance/GovernancePage"));
const CoeSuitePage = lazyWithRetry(() => import("./pages/coe-suite/CoeSuitePage"));
const ResearchPhdPage = lazyWithRetry(() => import("./pages/research-phd/ResearchPhdPage"));
const AffiliationPage = lazyWithRetry(() => import("./pages/affiliation/AffiliationPage"));
const FundAccountingPage = lazyWithRetry(() => import("./pages/fund-accounting/FundAccountingPage"));
const DigitalRepositoryPage = lazyWithRetry(() => import("./pages/digital-repository/DigitalRepositoryPage"));
const InternationalOfficePage = lazyWithRetry(() => import("./pages/international-office/InternationalOfficePage"));
const MfaSettingsPage = lazyWithRetry(() => import("./pages/settings/MfaSettingsPage"));

//////////////////////////////////////////////////////
// AXIOS GLOBAL CONFIG
//////////////////////////////////////////////////////
axios.defaults.baseURL = API_BASE_URL;

axios.interceptors.request.use((config) => {
  const token = localStorage.getItem("token");
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

// 🔥 Response interceptor — auto-redirect on subscription expired
axios.interceptors.response.use(
  (response) => response,
  (error) => {
    if (
      error?.response?.status === 403 &&
      error?.response?.data?.subscriptionExpired === true
    ) {
      // Skip redirect for print/report pages
      const path = window.location.pathname;
      if (
        path.includes("/print") ||
        path.includes("/report-card") ||
        path.includes("/consolidated") ||
        path.includes("/exams/")
      ) {
        return Promise.reject(error);
      }
      // Skip on localhost (dev mode)
      if (window.location.hostname === "localhost" || window.location.hostname === "127.0.0.1") {
        return Promise.reject(error);
      }
      // Skip redirect for SUPER_ADMIN
      const userData = localStorage.getItem("user");
      const userRole = userData ? JSON.parse(userData)?.role : null;
      if (userRole === "SUPER_ADMIN") {
        return Promise.reject(error);
      }
      localStorage.setItem("subscriptionExpired", "true");
      window.location.href = "/subscription-expired";
    }
    // HARD maintenance -> backend returns 503 with { maintenance: true }.
    // Send non super-admins to the maintenance page.
    if (
      error?.response?.status === 503 &&
      error?.response?.data?.maintenance === true
    ) {
      const userData = localStorage.getItem("user");
      const userRole = userData ? JSON.parse(userData)?.role : null;
      if (
        userRole !== "SUPER_ADMIN" &&
        window.location.pathname !== "/maintenance"
      ) {
        window.location.href = "/maintenance";
      }
    }
    return Promise.reject(error);
  }
);

//////////////////////////////////////////////////////
// 🛡️ Error Boundary — catches chunk load failures on mobile
//////////////////////////////////////////////////////
class AppErrorBoundary extends Component<{ children: ReactNode }, { hasError: boolean; error: Error | null }> {
  constructor(props: { children: ReactNode }) {
    super(props);
    this.state = { hasError: false, error: null };
  }

  static getDerivedStateFromError(error: Error) {
    return { hasError: true, error };
  }

  render() {
    if (this.state.hasError) {
      const isChunkError =
        this.state.error?.message?.includes("Loading chunk") ||
        this.state.error?.message?.includes("Failed to fetch dynamically imported module") ||
        this.state.error?.message?.includes("error loading dynamically imported module");
      return (
        <div className="flex flex-col items-center justify-center min-h-screen p-6 text-center bg-gray-50">
          <div className="w-16 h-16 bg-red-100 rounded-full flex items-center justify-center mb-4">
            <svg className="w-8 h-8 text-red-500" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-2.5L13.732 4c-.77-.833-1.964-.833-2.732 0L3.072 16.5c-.77.833.192 2.5 1.732 2.5z" />
            </svg>
          </div>
          <h2 className="text-lg font-semibold text-gray-800 mb-2">
            {isChunkError ? "Page failed to load" : "Something went wrong"}
          </h2>
          <p className="text-sm text-gray-500 mb-4">
            {isChunkError
              ? "Please check your internet connection and try again."
              : this.state.error?.message || "An unexpected error occurred."}
          </p>
          <button onClick={() => window.location.reload()} className="px-6 py-2.5 bg-indigo-600 text-white rounded-lg hover:bg-indigo-700 transition-colors font-medium">
            Reload Page
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}

//////////////////////////////////////////////////////
// Protected Route
//////////////////////////////////////////////////////
function ProtectedRoute() {
  const token = localStorage.getItem("token");
  const location = useLocation();
  const [checking, setChecking] = useState(true);
  const [expired, setExpired] = useState(false);

  useEffect(() => {
    if (!token) {
      setChecking(false);
      return;
    }
    // Skip subscription check for SUPER_ADMIN
    const userData = localStorage.getItem("user");
    const userRole = userData ? JSON.parse(userData)?.role : null;
    if (userRole === "SUPER_ADMIN") {
      setChecking(false);
      return;
    }
    const checkSubscription = async () => {
      // Skip check for subscription-related pages
      const skipPaths = ["/subscription-expired", "/subscriptions", "/print/", "/report-card", "/consolidated", "/exams/", "/setup/"];
      if (skipPaths.some((p) => location.pathname === p || location.pathname.includes(p))) {
        setChecking(false);
        return;
      }

      // ═══ DEV MODE: Skip subscription check on localhost ═══
      if (window.location.hostname === "localhost" || window.location.hostname === "127.0.0.1") {
        localStorage.removeItem("subscriptionExpired");
        setExpired(false);
        setChecking(false);
        return;
      }

      // Skip check if payment was just completed (grace period)
      const paymentJustCompleted = localStorage.getItem("subscriptionPaymentTime");
      if (paymentJustCompleted) {
        const elapsed = Date.now() - parseInt(paymentJustCompleted);
        if (elapsed < 30000) {
          // 30 second grace after payment
          localStorage.removeItem("subscriptionExpired");
          setExpired(false);
          setChecking(false);
          return;
        } else {
          localStorage.removeItem("subscriptionPaymentTime");
        }
      }
      try {
        const res = await axios.get(getFullUrl("/api/tenant/my-subscription"), {
          headers: { Authorization: `Bearer ${token}` },
        });
        const data = res.data?.data || res.data;
        // If no subscription or expired
        if (!data || !data.endDate || data.daysRemaining <= 0 || data.status === "expired" || data.status === "cancelled") {
          localStorage.setItem("subscriptionExpired", "true");
          setExpired(true);
        } else {
          localStorage.removeItem("subscriptionExpired");
          setExpired(false);
        }
      } catch (err: any) {
        const status = err?.response?.status;
        const isSubExpired = err?.response?.data?.subscriptionExpired === true;
        if (status === 403 && isSubExpired) {
          localStorage.setItem("subscriptionExpired", "true");
          setExpired(true);
        } else {
          console.warn("Subscription check failed (non-fatal):", status, err?.message);
          setExpired(false);
        }
      } finally {
        setChecking(false);
      }
    };
    checkSubscription();
  }, [token, location.pathname]);

  // No token = not logged in
  if (!token) {
    return <Navigate to="/" state={{ from: location }} replace />;
  }

  // Show spinner while checking subscription
  if (checking) {
    return (
      <div className="h-screen flex items-center justify-center bg-gray-50 dark:bg-slate-900">
        <div className="relative">
          <div className="w-12 h-12 rounded-full border-4 border-gray-200 dark:border-slate-700" />
          <div className="absolute inset-0 w-12 h-12 rounded-full border-4 border-transparent border-t-primary-500 animate-spin" />
        </div>
      </div>
    );
  }

  // Subscription expired — redirect
  const isExpired = expired || localStorage.getItem("subscriptionExpired") === "true";
  // Skip subscription redirect for print/report/exam pages
  const skipRedirectPaths = ["/subscription-expired", "/subscriptions", "/print", "/report-card", "/consolidated", "/exams/", "/setup/"];
  const shouldSkipRedirect = skipRedirectPaths.some((p) => location.pathname.includes(p));
  if (isExpired && !shouldSkipRedirect) {
    return <Navigate to="/subscription-expired" replace />;
  }

  // 🔥 FIXED: Direct allow print paths on mobile browser redirects to bypass strict structural array blockers
  if (location.pathname.startsWith("/print/")) {
    return (
      <AppErrorBoundary>
        <Suspense fallback={<PageLoader />}>
          <Outlet />
          {SHOW_AI_ASSISTANT && <YnAiAssistant />}
        </Suspense>
      </AppErrorBoundary>
    );
  }

  // Role-based route guards
  const userData = localStorage.getItem("user");
  const userRole = userData ? JSON.parse(userData)?.role : null;
  const adminRoutes = [
    "/dashboard", "/tenants", "/students", "/teachers", "/fees", "/exams", "/settings", "/classes",
    "/subjects", "/academic-years", "/attendance", "/reports", "/library", "/transport", "/backup",
    "/subscriptions", "/hostel", "/hr", "/communication", "/certificates", "/inventory", "/admission", "/finance",
    "/gate-pass", "/events", "/helpdesk", "/workflow", "/form-builder", "/report-builder", "/audit",
    "/scheduler", "/dashboard-builder", "/qr-barcode", "/payment-gateway", "/file-manager", "/notifications",
    "/import-export", "/queue-monitor", "/digital-signature", "/languages", "/ai-assistant", "/masters"
  ];
  const isAdminRoute = adminRoutes.some((route) => location.pathname === route || location.pathname.startsWith(route + "/"));

  if (userRole === "STUDENT" && isAdminRoute) {
    return <Navigate to="/student-portal" replace />;
  }
  if (userRole === "TEACHER" && isAdminRoute) {
    return <Navigate to="/teacher/dashboard" replace />;
  }
  if (userRole === "PRINCIPAL" && isAdminRoute) {
    return <Navigate to="/principal-portal" replace />;
  }
  if (userRole === "ACCOUNTANT" && isAdminRoute) {
    const p = location.pathname;
    const allowedForAccountant = ["/fees", "/finance", "/inventory", "/payment-gateway", "/notifications"].some(
      (a) => p === a || p.startsWith(a + "/")
    );
    if (!allowedForAccountant) {
      return <Navigate to="/accountant/dashboard" replace />;
    }
  }
  if (userRole === "PARENT" && isAdminRoute) {
    return <Navigate to="/parent/dashboard" replace />;
  }
  // Transport Manager / Driver / Hostel Warden: only their own pages (everything else goes back to their home).
  const WS_ALLOWED: Record<string, string[]> = {
    TRANSPORT_MANAGER: ["/workspace", "/transport", "/notifications"],
    DRIVER: ["/workspace", "/transport", "/notifications"],
    HOSTEL_WARDEN: ["/workspace", "/hostel", "/notifications", "/attendance-dashboard", "/students"],
  };
  if (userRole && WS_ALLOWED[userRole]) {
    const p = location.pathname;
    const okPath = WS_ALLOWED[userRole].some((a) => p === a || p.startsWith(a + "/")) && !/\/edit$|new-admission|quick-admission|bulk-admission/.test(p);
    if (!okPath && p !== "/") return <Navigate to="/workspace" replace />;
  }

  return (
    <AppErrorBoundary>
      <Outlet />
      {SHOW_AI_ASSISTANT && <YnAiAssistant />}
    </AppErrorBoundary>
  );
}

//////////////////////////////////////////////////////
// Layout (with Sidebar + TopNavbar + Suspense)
//////////////////////////////////////////////////////
function Layout() {
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const location = useLocation();
  const wsRole = (() => { try { return JSON.parse(localStorage.getItem("user") || "{}")?.role; } catch { return null; } })();

  const [tenant, setTenant] = useState<any>(() => {
    const saved = localStorage.getItem("tenant");
    return saved ? JSON.parse(saved) : null;
  });

  useEffect(() => {
    const handleStorageChange = () => {
      const saved = localStorage.getItem("tenant");
      if (saved) {
        setTenant(JSON.parse(saved));
      }
    };

    window.addEventListener("storage", handleStorageChange);
    return () => {
      window.removeEventListener("storage", handleStorageChange);
    };
  }, []);

  // Auto-close sidebar on route change (mobile)
  useEffect(() => {
    setSidebarOpen(false);
  }, [location.pathname]);

  // Role portals (Transport Manager, Driver, Hostel Warden) use the shared teacher-style workspace.
  if (WORKSPACE_ROLES.includes(wsRole)) {
    return (<Suspense fallback={<PageLoader />}><StaffWorkspaceLayout /></Suspense>);
  }

  return (
    <div className="flex min-h-screen min-h-[100dvh] relative bg-gray-50 dark:bg-slate-900 transition-colors duration-200">
      {/* Sidebar Backdrop (mobile only) */}
      {sidebarOpen && (
        <div
          className="fixed inset-0 bg-black/50 z-[999] md:hidden animate-fade-in"
          onClick={() => setSidebarOpen(false)}
          aria-hidden="true"
        />
      )}

      {/* Sidebar */}
      <Sidebar tenant={tenant} sidebarOpen={sidebarOpen} onClose={() => setSidebarOpen(false)} />

      {/* Main Content */}
      <div className="flex-1 flex flex-col min-w-0 main-content-wrapper md:ml-[260px] transition-all duration-300 bg-slate-50 dark:bg-slate-950 min-h-screen">
        {/* Hamburger (mobile only) */}
        <button
          className={`hamburger-btn fixed top-3 left-3 z-[9999] p-2.5 bg-primary-600 text-white rounded-xl shadow-lg md:hidden tap-target active:scale-95 transition-all duration-300 ${
            sidebarOpen ? "opacity-0 pointer-events-none" : "opacity-100"
          }`}
          onClick={() => setSidebarOpen(true)}
          aria-label="Open navigation menu"
        >
          <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M4 6h16M4 12h16M4 18h16" />
          </svg>
        </button>

        <TopNavbar tenant={tenant} />
        <GracePeriodBanner />
        <MaintenanceBanner />

        <main className="flex-1 p-2 md:p-3 overflow-auto" role="main">
          <AppErrorBoundary>
            <Suspense fallback={<PageLoader />}>
              <div className="page-container">
                <ModuleRouteGuard>
                  <Outlet context={{ setTenant }} />
                </ModuleRouteGuard>
              </div>
            </Suspense>
          </AppErrorBoundary>
        </main>
      </div>

      {/* Mobile bottom navigation — only renders on < 768px for Admin */}
      <MobileBottomNav />
    </div>
  );
}

//////////////////////////////////////////////////////
// Role Dashboard
//////////////////////////////////////////////////////
function RoleDashboard() {
  const user = JSON.parse(localStorage.getItem("user") || "{}");
  if (user?.role === "SUPER_ADMIN") return <Navigate to="/super-admin" />;
  if (user?.role === "STUDENT") return <Navigate to="/student-portal" />;
  if (user?.role === "TEACHER") return <Navigate to="/teacher/dashboard" />;
  if (user?.role === "PRINCIPAL") return <Navigate to="/principal-portal" />;
  if (user?.role === "ACCOUNTANT") return <Navigate to="/accountant/dashboard" />;
  if (user?.role === "PARENT") return <Navigate to="/parent/dashboard" />;
  const HOME: Record<string, string> = {
    TRANSPORT_MANAGER: "/workspace", DRIVER: "/workspace", HOSTEL_WARDEN: "/workspace", FOUNDER: "/workspace",
    LIBRARIAN: "/library", HR_MANAGER: "/hr/staff", RECEPTIONIST: "/students/new-admission", STAFF: "/notifications",
  };
  if (user?.role && HOME[user.role]) return <Navigate to={HOME[user.role]} replace />;
  return <TodayDashboard />;
}

//////////////////////////////////////////////////////
// Super-Admin-only route guard
// /subscriptions is the internal "assign any plan to any tenant / edit /
// delete plan" tool. The router had no role check on it at all — any
// logged-in tenant user who navigated there directly (as one did, by
// clicking "Current Plan" on the tenant-facing plan comparison page) could
// self-assign a free/paid plan, or edit/delete plans, bypassing payment
// entirely. Wrap it with this so only SUPER_ADMIN can render the real page.
//////////////////////////////////////////////////////
function RequireSuperAdmin({ children }: { children: React.ReactNode }) {
  const user = JSON.parse(localStorage.getItem("user") || "{}");
  if (user?.role !== "SUPER_ADMIN") return <Navigate to="/dashboard" replace />;
  return <>{children}</>;
}

//////////////////////////////////////////////////////
// Role-based Settings
//////////////////////////////////////////////////////
function RoleSettings() {
  const user = JSON.parse(localStorage.getItem("user") || "{}");
  return user?.role === "SUPER_ADMIN" ? <SuperAdminSettings /> : <TenantAdminSettings />;
}

//////////////////////////////////////////////////////
// App
//////////////////////////////////////////////////////
export default function App() {
  // Clear chunk reload flag on successful app mount
  sessionStorage.removeItem("chunk_reload");
  return (
    <ThemeProvider>
      <BrowserRouter>
        <Toaster position="top-center" />
      <ModuleProvider>
        <PortalProvider>
          <AcademicYearProvider>
        <Suspense fallback={<PageLoader />}>
          <Routes>
          {/* ===== PUBLIC ROUTES ===== */}
          <Route path="/" element={<LoginPage />} />
          <Route path="/forgot-password" element={<ForgotPassword />} />
          <Route path="/change-password" element={<ChangePassword />} />
          <Route path="/register-school" element={<RegisterSchool />} />
          <Route path="/maintenance" element={<MaintenancePage />} />

          {/* ===== PROTECTED ROUTES ===== */}
          <Route element={<ProtectedRoute />}>
            {/* 🔥 SUBSCRIPTION EXPIRED PAGE (No Sidebar/Navbar) */}
            <Route path="/subscription-expired" element={<SubscriptionExpired />} />

            {/* 🧭 Institution setup landing (Coaching/College/University only — School never routes here) */}
            <Route path="/setup/:type" element={<InstitutionSetupLanding />} />

            {/* ━━━ PRINT ROUTES — No Sidebar, No Navbar ━━━ */}
            <Route path="/print/report-card/:examId/bulk" element={<BulkReportCard />} />
            <Route path="/print/report-card/:examId/:studentId" element={<ReportCard />} />
            <Route path="/print/consolidated/:studentId" element={<ConsolidatedReportCard />} />
            <Route path="/print/consolidated-bulk/:examId" element={<ConsolidatedBulkReportCard />} />

            {/* ━━━ PDF PAGES (with PrintExportBar) ━━━ */}
            <Route path="/print/report-card-pdf/:studentId/:examId" element={<ReportCardPDFPage />} />
            <Route path="/print/fee-receipt-pdf/:paymentId" element={<FeeReceiptPDFPage />} />

            {/* ━━━ PORTALS ━━━ */}
            <Route path="/student-portal" element={<StudentDashboard />} />
            <Route path="/student-portal/home" element={<StudentMobileHome />} />
            <Route path="/student-portal/my-profile" element={<StudentMyProfilePage />} />
            <Route path="/student-portal/my-report-card" element={<StudentReportCardPage />} />
            <Route path="/student-portal/my-fees" element={<StudentFeesMobilePage />} />
            <Route path="/student-portal/attendance" element={<StudentAttendanceMobilePage />} />
            <Route path="/student-portal/complaints" element={<StudentComplaintsPage />} />
            <Route path="/student-portal/applications" element={<StudentApplicationsPage />} />
            <Route path="/student-portal/chapter-test" element={<StudentChapterTestPage />} />
            <Route path="/teacher-portal" element={<TeacherPortal />} />
            <Route path="/principal-portal" element={<PrincipalPortal />} />

            {/* ━━━ ACCOUNTANT PORTAL ━━━ */}
            <Route path="/accountant" element={<AccountantLayout />}>
              <Route path="dashboard" element={<AccountantDashboard />} />
              <Route index element={<Navigate to="dashboard" replace />} />
            </Route>

            {/* ━━━ PARENT PORTAL ━━━ */}
            <Route path="/parent" element={<ParentLayoutComponent />}>
              <Route path="dashboard" element={<ParentDashboardPage />} />
              <Route path="attendance" element={<ParentAttendancePage />} />
              <Route path="results" element={<ParentResultsPage />} />
              <Route path="fees" element={<ParentFeesPage />} />
              <Route path="notices" element={<ParentNoticesPage />} />
              <Route path="profile" element={<ParentProfilePage />} />
              <Route index element={<Navigate to="dashboard" replace />} />
            </Route>

            {/* ━━━ APPROVALS PAGE ━━━ */}

            {/* Teacher Portal — Route-based with own layout */}
            <Route path="/teacher" element={<TeacherLayoutComponent />}>
              <Route path="dashboard" element={<TeacherDashboardPage />} />
              <Route path="my-students" element={<MyStudentsPage />} />
              <Route path="student-logins" element={<StudentLoginsPage />} />
              <Route path="complaints" element={<TeacherComplaintsPage />} />
              <Route path="applications" element={<TeacherApplicationsPage />} />
              <Route path="chapter-tests" element={<TeacherChapterTestPage />} />
              <Route path="fees" element={<StudentFeesPage />} />
              <Route path="attendance" element={<MarkAttendancePage />} />
              <Route path="marks" element={<MarksEntryPage />} />
              <Route path="skills" element={<TeacherSkillsPage />} />
              <Route path="homework" element={<TeacherHomeworkPage />} />
              <Route path="homework/:id" element={<TeacherHomeworkDetailPage />} />
              <Route path="timetable" element={<MyTimetablePage />} />
              <Route path="leave" element={<MyLeavePage />} />
              <Route path="salary" element={<MySalaryPage />} />
              <Route path="notices" element={<TeacherNoticesPage />} />
              <Route path="my-class/:tab" element={<MyClassInsights />} />
              <Route path="profile" element={<MyProfilePage />} />
              <Route index element={<Navigate to="dashboard" replace />} />
            </Route>

            {/* ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━ */}
            {/* NORMAL ROUTES — With Sidebar + Navbar */}
            {/* ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━ */}
            <Route element={<Layout />}>
              {/* DASHBOARD */}
              <Route path="/dashboard" element={<RoleDashboard />} />
              <Route path="/workspace" element={<StaffHome />} />
              <Route path="/founder/:tab" element={<FounderInsights />} />
              {/* Classic dashboard removed — old links go to the new dashboard */}
              <Route path="/dashboard/classic" element={<Navigate to="/dashboard" replace />} />

              {/* TENANTS (SuperAdmin only) */}
              <Route path="/tenants" element={<TenantsPage />} />

              {/* SUPER ADMIN ENTERPRISE ROUTES */}
              <Route path="/super-admin" element={<SuperAdminDashboard />} />
              <Route path="/super-admin/tenants" element={<TenantsPage />} />
              <Route path="/super-admin/subscriptions" element={<SubscriptionManagement />} />
              <Route path="/super-admin/users" element={<UserManagement />} />
              <Route path="/super-admin/iam" element={<TenantRolesPage />} />
              <Route path="/super-admin/tenant-roles" element={<Navigate to="/super-admin/iam" replace />} />
              <Route path="/super-admin/modules" element={<ModuleManagement />} />
              <Route path="/super-admin/tenant-modules/:tenantId" element={<TenantModuleAssignment />} />
              <Route path="/super-admin/plugins" element={<PluginManagement />} />
              <Route path="/super-admin/theme" element={<ThemeManagement />} />
              <Route path="/super-admin/monitoring" element={<MonitoringPage />} />
              <Route path="/super-admin/tenant-monitor" element={<TenantMonitorPage />} />
              <Route path="/super-admin/database" element={<DatabaseManagement />} />
              <Route path="/super-admin/security" element={<SecurityCenter />} />
              <Route path="/super-admin/audit" element={<AuditCenter />} />
              <Route path="/super-admin/reports" element={<ReportCenter />} />
              <Route path="/super-admin/notifications" element={<SANotificationCenter />} />
              <Route path="/super-admin/support" element={<SupportCenter />} />
              <Route path="/super-admin/settings" element={<SystemSettings />} />

              {/* SUBSCRIPTIONS */}
              <Route path="/subscriptions" element={<RequireSuperAdmin><SubscriptionsPage /></RequireSuperAdmin>} />
              <Route path="/subscriptions/plans" element={<PlanComparison />} />

              {/* REPORTS */}
              <Route path="/student-profile" element={<StudentProfilePage />} />
              <Route path="/certificates" element={<Navigate to="/students/certificates" replace />} />
              <Route path="/reports" element={<ReportsPage />} />

              {/* LIBRARY */}
              <Route path="/library" element={<LibraryDashboard />} />

              {/* SETTINGS */}
              <Route path="/settings" element={<RoleSettings />} />
              <Route path="/settings/users" element={<TenantAdminSettings />} />
              <Route path="/settings/roles" element={<RolesPermissions />} />
              <Route path="/settings/theme" element={<ThemePage />} />
              <Route path="/settings/desktop-style" element={<DesktopStylePage />} />
              <Route path="/settings/subscription" element={<SubscriptionSettings />} />

              {/* SIGNATURE MASTER */}
              <Route path="/signature-master" element={<SignatureMaster />} />

              {/* ATTENDANCE */}
              <Route path="/attendance-dashboard" element={<AttendanceDashboardPage />} />
              <Route path="/attendance" element={<AttendancePage />} />
              <Route path="/attendance-report" element={<AttendanceReportPage />} />

              {/* STUDENT MODULE */}
              <Route path="/student-dashboard" element={<AdminStudentDashboard />} />
              <Route path="/students" element={<StudentsPage />} />
              <Route path="/students/new-admission" element={<AdmissionForm />} />
              <Route path="/students/old-entry" element={<OldStudentEntry />} />
              <Route path="/students/promotion" element={<PromotionPage />} />
              <Route path="/students/age-settings" element={<AgeSettings />} />
              <Route path="/students/print" element={<PrintStudents />} />
              <Route path="/students/print-engine" element={<StudentPrintEngine />} />
              <Route path="/students/recycle-bin" element={<RecycleBinPage />} />
              <Route path="/students/:id/edit" element={<EditStudentPage />} />
              <Route path="/students/:id/profile" element={<StudentProfilePage />} />
              <Route path="/students/reports" element={<StudentReportsPage />} />
              <Route path="/students/id-card" element={<StudentIdCardPage />} />

              {/* Student Module - Extended */}
              <Route path="/students/bulk-admission" element={<BulkAdmission />} />
              <Route path="/students/bulk-export" element={<BulkExport />} />
              <Route path="/students/:id/timeline" element={<StudentTimeline />} />
              <Route path="/students/:id/medical" element={<MedicalHistory />} />
              <Route path="/students/:id/achievements" element={<AchievementsPage />} />
              <Route path="/students/:id/disciplinary" element={<DisciplinaryRecords />} />
              <Route path="/students/:id/academic-record" element={<AcademicRecord />} />
              <Route path="/students/:id/identification" element={<StudentIdentification />} />

              {/* Student Module - Enterprise Upgrade Routes (NEW) */}
              <Route path="/students/quick-admission" element={<QuickAdmissionForm />} />
              <Route path="/students/admission-approval" element={<AdmissionApproval />} />
              <Route path="/students/transfer" element={<StudentTransfer />} />
              <Route path="/students/certificates" element={<StudentCertificates />} />
              <Route path="/students/communication" element={<StudentCommunication />} />
              <Route path="/students/bulk-communication" element={<BulkCommunication />} />
              <Route path="/students/:id/vaccination" element={<StudentVaccination />} />
              <Route path="/students/:id/siblings" element={<StudentSiblings />} />
              <Route path="/students/duplicates" element={<DuplicateManager />} />
              <Route path="/students/:id/audit" element={<StudentAuditLog />} />
              <Route path="/students/saved-filters" element={<SavedFilters />} />
              <Route path="/students/:id/communication" element={<StudentCommunication />} />
              <Route path="/students/:id/certificates" element={<StudentCertificates />} />
              <Route path="/students/:id/transfer" element={<StudentTransfer />} />

              {/* ACADEMIC */}
              <Route path="/academic-years" element={<AcademicYearPage />} />
              <Route path="/classes" element={<ClassesPage />} />
              <Route path="/Sections" element={<Sections />} />
              <Route path="/subjects" element={<SubjectsPage />} />
              <Route path="/subjects/recycle-bin" element={<SubjectRecycleBinPage />} />

              {/* TEACHER MODULE */}
              <Route path="/teacher-dashboard" element={<TeacherDashboard />} />
              <Route path="/teachers" element={<Teachers />} />
              <Route path="/teachers/add" element={<AddEditTeacher />} />
              <Route path="/teachers/edit/:id" element={<AddEditTeacher />} />
              <Route path="/teachers/profile/:id" element={<TeacherProfile />} />
              <Route path="/assign-subject" element={<AssignSubjectToTeacher />} />
              <Route path="/teacher-timetable" element={<TeacherTimetable />} />
              <Route path="/teacher-attendance" element={<TeacherAttendance />} />
              <Route path="/teacher-leave" element={<LeaveManagement />} />
              <Route path="/teacher-salary" element={<TeacherSalary />} />
              <Route path="/teacher-performance" element={<TeacherPerformance />} />
              <Route path="/teacher-documents" element={<TeacherDocuments />} />
              <Route path="/teacher-communication" element={<Communication />} />
              <Route path="/teacher-reports" element={<TeacherReports />} />
              <Route path="/teacher-settings" element={<TeacherSettings />} />
              <Route path="/teacher-id-card" element={<TeacherIdCard />} />

              <Route path="/timeTable" element={<TimetablePage />} />
              <Route path="/transport" element={<TransportDashboard />} />
              <Route path="/transport/tracking" element={<TransportTracking />} />

              {/* FEES MODULE */}
              <Route path="/fees" element={<FeeCollectionPage />} />
              <Route path="/fees/dashboard" element={<FeeDashboardPage />} />
              <Route path="/fees/collection" element={<FeeCollectionPage />} />
              <Route path="/fees/heads" element={<FeeHeadPage />} />
              <Route path="/fees/structures" element={<FeeStructurePage />} />
              <Route path="/fees/assign" element={<AssignFeeStructurePage />} />
              <Route path="/fees/discounts" element={<FeeDiscountPage />} />
              <Route path="/fees/fine-rules" element={<FineRulePage />} />
              <Route path="/fees/reports" element={<FeeReportsPage />} />
              <Route path="/fees/receipts" element={<FeeReceiptsPage />} />
              <Route path="/fees/due" element={<DueFeesPage />} />
              <Route path="/fees/ledger" element={<StudentLedgerPage />} />
              <Route path="/fees/reminders" element={<FeeReminderPage />} />
              <Route path="/fees/settings" element={<FeeSettingsPage />} />

              {/* EXAM MODULE */}
              <Route path="/grade-settings" element={<GradeSettings />} />
              <Route path="/exams/consolidated-report/:studentId" element={<ConsolidatedReportCard />} />
              <Route path="/exams/create" element={<CreateEditExam />} />
              <Route path="/exams/edit/:id" element={<CreateEditExam />} />
              <Route path="/exams/:id/subjects" element={<ExamSubjects />} />
              <Route path="/exams/:id/marks" element={<MarksEntry />} />
              <Route path="/exams/:id/skills" element={<LifeSkillsEntry />} />
              <Route path="/exams/:id/report-card-setup" element={<ReportCardSetup />} />
              <Route path="/exams/:id/life-skills-bulk" element={<LifeSkillsBulkEntry />} />
              <Route path="/exams/:id/results" element={<Results />} />
              <Route path="/exams/:examId/report-card/:studentId" element={<ReportCard />} />
              <Route path="/exams" element={<ExamList />} />
              <Route path="/exam-dashboard" element={<ExamDashboard />} />
              <Route path="/exam-schedule/:id" element={<ExamSchedule />} />
              <Route path="/exam-schedule-print" element={<ExamSchedulePrint />} />
              <Route path="/exam-seating/:id" element={<SeatingArrangement />} />
              <Route path="/exam-seating-plan" element={<SeatingArrangementPage />} />
              <Route path="/exam-admit-card" element={<AdmitCardPage />} />
              <Route path="/rooms" element={<RoomManagement />} />
              <Route path="/exam-question-papers/:id" element={<QuestionPaper />} />
              <Route path="/exam-invigilators/:id" element={<InvigilatorAssignment />} />
              <Route path="/exam-reports" element={<ExamReports />} />
              <Route path="/report-card-select" element={<ReportCardSelect />} />

              {/* ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━ */}
              {/* NEW MODULE ROUTES */}
              {/* ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━ */}

              {/* HOSTEL MODULE */}
              <Route path="/hostel" element={<RoomAllocation />} />
              <Route path="/hostel/rooms" element={<RoomAllocation />} />
              <Route path="/hostel/fees" element={<HostelFees />} />
              <Route path="/hostel/mess" element={<MessManage />} />

              {/* HR MODULE */}
              <Route path="/hr" element={<StaffList />} />
              <Route path="/hr/staff" element={<StaffList />} />
              <Route path="/hr/payroll" element={<Payroll />} />
              <Route path="/hr/leave" element={<LeaveManage />} />
              <Route path="/hr/attendance" element={<StaffAttendance />} />

              {/* COMMUNICATION MODULE */}
              <Route path="/communication/notices" element={<NoticeBoard />} />
              <Route path="/communication/sms" element={<SMSSend />} />
              <Route path="/communication/whatsapp" element={<WhatsAppSend />} />
              <Route path="/communication/circular" element={<CircularCreate />} />

              {/* CERTIFICATES MODULE */}
              <Route path="/certificates/tc" element={<Navigate to="/students/certificates" replace />} />
              <Route path="/certificates/character" element={<Navigate to="/students/certificates" replace />} />
              <Route path="/certificates/migration" element={<Navigate to="/students/certificates" replace />} />

              {/* INVENTORY MODULE (Finance-Integrated) */}
              <Route path="/inventory" element={<InventoryDashboard />} />
              <Route path="/inventory/dashboard" element={<InventoryDashboard />} />
              <Route path="/inventory/assets" element={<AssetList />} />
              <Route path="/inventory/issue" element={<AssetIssue />} />
              <Route path="/inventory/stock" element={<StockManage />} />
              <Route path="/inventory/transactions" element={<StockTransactionsPage />} />
              <Route path="/inventory/suppliers" element={<SuppliersPage />} />

              {/* FINANCE MODULE (Unified ERP Command Center) */}
              <Route path="/finance" element={<FinanceDashboard />} />
              <Route path="/finance/dashboard" element={<FinanceDashboard />} />
              <Route path="/finance/ledger" element={<AllTransactionsPage />} />
              <Route path="/finance/modules" element={<ErpMoneyHubPage />} />
              <Route path="/finance/income" element={<IncomeLedgerPage />} />
              <Route path="/finance/expense" element={<ExpenseLedgerPage />} />
              <Route path="/finance/heads" element={<FinanceHeadsPage />} />
              <Route path="/finance/reports" element={<FinanceReportsPage />} />
              <Route path="/finance/settings" element={<FinanceSettingsPage />} />

              {/* ADMISSION MODULE */}
              <Route path="/admission" element={<AdmissionList />} />
              <Route path="/admission/new" element={<NewAdmission />} />
              <Route path="/admission/:id" element={<AdmissionDetail />} />

              {/* ADMISSION ENQUIRY MODULE */}
              <Route path="/enquiry" element={<EnquiryList />} />
              <Route path="/enquiry/:id" element={<EnquiryDetail />} />

              {/* DESIGNER */}
              <Route path="/designer/:type" element={<DesignerPage />} />

              {/* YN-UDP Template Designer */}
              <Route path="/yn-udp" element={<YnUdpPage />} />

              <Route path="/analytics" element={<AnalyticsPage />} />

              {/* BACKUP */}
              <Route path="/backup" element={<BackupPage />} />

              {/* ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━ */}
              {/* ENTERPRISE MODULES */}
              {/* ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━ */}

              {/* GATE PASS */}
              <Route path="/gate-pass" element={<GatePassDashboard />} />

              {/* EVENTS & ACADEMIC CALENDAR */}
              <Route path="/events" element={<EventDashboard />} />
              <Route path="/events/calendar" element={<AcademicCalendarPage />} />
              <Route path="/academic-calendar" element={<AcademicCalendarPage />} />

              {/* HELP DESK */}
              <Route path="/helpdesk" element={<HelpDeskDashboard />} />

              {/* FOUNDATION ENGINES */}
              <Route path="/workflow" element={<WorkflowEngine />} />
              <Route path="/approvals" element={<ApprovalsPage />} />
              <Route path="/form-builder" element={<FormBuilder />} />
              <Route path="/report-builder" element={<ReportBuilder />} />
              <Route path="/audit" element={<AuditDashboard />} />
              <Route path="/scheduler" element={<SchedulerDashboard />} />
              <Route path="/dashboard-builder" element={<DashboardBuilder />} />

              {/* ENTERPRISE FEATURES */}
              <Route path="/qr-barcode" element={<QRManager />} />
              <Route path="/payment-gateway" element={<PaymentGateway />} />
              <Route path="/file-manager" element={<FileManager />} />
              <Route path="/notifications" element={WORKSPACE_ROLES.includes(JSON.parse(localStorage.getItem("user") || "{}")?.role) ? <MyNotifications /> : <NotificationCenter />} />
              <Route path="/import-export" element={<ImportExport />} />
              <Route path="/queue-monitor" element={<QueueMonitor />} />
              <Route path="/digital-signature" element={<DigitalSignature />} />
              <Route path="/languages" element={<LanguageManager />} />
              <Route path="/ai-assistant" element={<AIAssistant />} />

              {/* MASTER MODULE */}
              <Route path="/academic-setup" element={<AcademicSetupPage />} />
              <Route path="/departments" element={<DepartmentsPage />} />
              <Route path="/alumni" element={<AlumniPage />} />
              <Route path="/research-publications" element={<ResearchPublicationsPage />} />
              <Route path="/placements" element={<PlacementsPage />} />
              <Route path="/course-registrations" element={<CourseRegistrationsPage />} />
              <Route path="/scholarships" element={<ScholarshipsPage />} />
              <Route path="/leads" element={<LeadsPage />} />
              <Route path="/batch-ops" element={<BatchOpsPage />} />
              <Route path="/lms" element={<LmsPage />} />
              <Route path="/cbt-omr" element={<CbtOmrPage />} />
              <Route path="/cbt-omr/take/:examId" element={<StudentExamPage />} />
              <Route path="/faculty-payouts" element={<FacultyPayoutsPage />} />
              <Route path="/study-materials" element={<StudyMaterialsPage />} />
              <Route path="/fee-emi" element={<FeeEmiPage />} />
              <Route path="/merit-admissions" element={<MeritAdmissionsPage />} />
              <Route path="/cbcs-curriculum" element={<CbcsCurriculumPage />} />
              <Route path="/semester-exams" element={<SemesterExamsPage />} />
              <Route path="/accreditation" element={<AccreditationPage />} />
              <Route path="/attendance-eligibility" element={<AttendanceEligibilityPage />} />
              <Route path="/governance" element={<GovernancePage />} />
              <Route path="/coe-suite" element={<CoeSuitePage />} />
              <Route path="/research-phd" element={<ResearchPhdPage />} />
              <Route path="/affiliation" element={<AffiliationPage />} />
              <Route path="/fund-accounting" element={<FundAccountingPage />} />
              <Route path="/digital-repository" element={<DigitalRepositoryPage />} />
              <Route path="/international-office" element={<InternationalOfficePage />} />
              <Route path="/settings/mfa" element={<MfaSettingsPage />} />
              <Route path="/masters" element={<MasterModule />} />
              <Route path="/masters/:category" element={<MasterModule />} />
              <Route path="/masters/:category/:model" element={<MasterModule />} />
            </Route>
          </Route>

          {/* FALLBACK */}
          <Route path="*" element={<Navigate to="/dashboard" />} />
          </Routes>
        </Suspense>
          </AcademicYearProvider>
        </PortalProvider>
       </ModuleProvider>
      </BrowserRouter>
    </ThemeProvider>
  );
}
