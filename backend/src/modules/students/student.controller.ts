import { invalidateCache } from "../../utils/cache";
import { getTeacherStudentScope } from "../../utils/teacherStudentScope";

import prisma from "../../utils/prisma";
import { getStudentsSimple } from "./student-list-fix.service";

import {
  createStudent,
  getAllStudents,
  getStudentById,
  updateStudent,
  softDeleteStudent,
  restoreStudent,
  getDeletedStudents,
  getStudentStats,
  createEnrollmentForStudent,
  bulkCreateEnrollments,
} from "./student.service";

import {
  getEligibleStudents,
  promoteStudent,
  bulkPromoteClass,
  undoPromotion,
  changeSectionService,
} from "./promotion.service";

import {
  getAgeConfigs,
  seedAgeConfigForTenant,
  updateAgeConfig,
  toggleAgeConfigStatus,
} from "./age-validation.service";

import { validateStudentTenantReferences } from "./tenant-reference-validation";

// ============================================
// STUDENT CRUD
// ============================================

export const createStudentHandler = async (req: any, res: any) => {
  try {
    console.log("[Admission] Received payload keys:", Object.keys(req.body));
    console.log("[Admission] tenantId:", req.tenantId, "| userId:", req.user?.userId);

    const { academicYearId, classId, sectionId, religionId, casteId, categoryId, nationalityId } = req.body;
    await validateStudentTenantReferences(req.tenantId, {
      academicYearId,
      classId,
      sectionId,
      religionId,
      casteId,
      categoryId,
      nationalityId,
    });

    const result = await createStudent(req.body, req.tenantId, req.user?.userId);
    // Invalidate dashboard + stats caches so they refresh with new student
    invalidateCache(`dashboard:main:${req.tenantId}:${req.academicYearId || "all"}`);
    invalidateCache(`student-dash:${req.tenantId}:${req.academicYearId || "all"}`);
    invalidateCache(`student-stats:${req.tenantId}:${req.academicYearId || "all"}`);
    invalidateCache(`student-stats:${req.tenantId}:all`);
    res.status(201).json({ success: true, data: result });
  } catch (err: any) {
    console.error("Create student error:", err.message, "\nStack:", err.stack?.split("\n").slice(0, 5).join("\n"));
    res.status(400).json({ success: false, message: err.message });
  }
};

export const getAllStudentsHandler = async (req: any, res: any) => {
  try {
    const { page, limit, academicYearId: queryAcademicYearId, classId, sectionId } = req.query;
    const academicYearId = req.academicYearId || queryAcademicYearId;

    console.log("🔍 getAllStudentsHandler:", { tenantId: req.tenantId, academicYearId, classId, sectionId, limit });

    // Teacher: only students of the section(s) where this teacher is the CLASS TEACHER
    const scope = await getTeacherStudentScope(req.user, academicYearId);
    if (scope !== null) {
      if (scope.sectionIds.length === 0) {
        return res.json({ success: true, data: { students: [], total: 0, page: 1, totalPages: 0 } });
      }
      // A teacher may not ask for a section outside their class-teacher scope
      if (sectionId && !scope.sectionIds.includes(String(sectionId))) {
        return res.json({ success: true, data: { students: [], total: 0, page: 1, totalPages: 0 } });
      }
      const allowedSection = sectionId ? String(sectionId) : undefined;
      const result = await getStudentsSimple(req.tenantId, parseInt(limit) || 50, parseInt(page) || 1, academicYearId, classId, allowedSection, scope.sectionIds);
      return res.json({ success: true, data: { students: result.students, total: result.total, page: result.page, totalPages: result.totalPages } });
    }

    // Admission Approval page sends ?admissionStatus=pending|verified|approved|rejected (+ search / dateFrom / dateTo)
    const ADM: Record<string, string[]> = { pending: ["pending"], verified: ["verified"], approved: ["active"], rejected: ["rejected"] };
    const adm = String(req.query.admissionStatus || "").toLowerCase();
    // Search/date filters must apply even when Status = "All" (no
    // admissionStatus sent) — previously they were only attached when a
    // specific admissionStatus was recognized, so picking "All" silently
    // dropped the search box entirely.
    const hasSearchOrDate = !!(req.query.search || req.query.dateFrom || req.query.dateTo);
    const extra = ADM[adm] || hasSearchOrDate
      ? { ...(ADM[adm] ? { statuses: ADM[adm] } : {}), search: req.query.search as string, dateFrom: req.query.dateFrom as string, dateTo: req.query.dateTo as string }
      : undefined;

    // Use simple service with academic year filtering
    // Admission Approval queue: a pending student may have NO enrollment yet
    // (e.g. the admission form was submitted without a class/section, or
    // approval happens before enrollment is finalized). Forcing the current
    // academicYearId onto the enrollment filter would silently hide such
    // students from the queue. Only scope by academic year here when the
    // admin explicitly filtered by class/section.
    const effectiveAcademicYearId = extra && !classId && !sectionId ? undefined : academicYearId;
    const result = await getStudentsSimple(req.tenantId, parseInt(limit) || 50, parseInt(page) || 1, effectiveAcademicYearId, classId, sectionId, undefined, extra);

    console.log("✅ Students found:", result.total);
    res.json({ success: true, data: { students: result.students, total: result.total, page: result.page, totalPages: result.totalPages } });
  } catch (err: any) {
    console.error("❌ getAllStudentsHandler error:", err.message);
    res.status(500).json({ success: false, message: err.message });
  }
};

export const getStudentByIdHandler = async (req: any, res: any) => {
  try {
    console.log(`[Student Profile] Fetching student: ${req.params.id}, tenant: ${req.tenantId}`);
    const student = await getStudentById(req.params.id, req.tenantId);

    if (!student) {
      console.warn(`[Student Profile] Student not found: ${req.params.id}`);
      return res.status(404).json({ success: false, message: "Student not found" });
    }

    res.json({ success: true, data: student });
  } catch (err: any) {
    console.error(`[Student Profile] Error fetching ${req.params.id}:`, err.message);
    res.status(500).json({ success: false, message: err.message });
  }
};

export const updateStudentHandler = async (req: any, res: any) => {
  try {
    const isTeacher = String(req.user?.role || "").toUpperCase() === "TEACHER";
    let payload = req.body;

    if (isTeacher) {
      // Teachers can only update contact details for students in their own class-teacher section(s)
      const academicYearId = req.academicYearId || (req.query?.academicYearId as string | undefined);
      const scope = await getTeacherStudentScope(req.user, academicYearId);
      if (!scope || scope.sectionIds.length === 0) {
        return res.status(403).json({ success: false, message: "You can only update students in your own class." });
      }
      const inMyClass = await prisma.enrollment.findFirst({
        where: {
          studentId: req.params.id,
          tenantId: req.tenantId,
          sectionId: { in: scope.sectionIds },
          isDeleted: false,
          ...(academicYearId ? { academicYearId } : {}),
        },
        select: { id: true },
      });
      if (!inMyClass) {
        return res.status(403).json({ success: false, message: "You can only update students in your own class." });
      }
      const { phone, address, guardianName, guardianPhone } = req.body || {};
      payload = { phone, address, guardianName, guardianPhone };
    }

    const result = await updateStudent(req.params.id, payload, req.tenantId);
    // Invalidate dashboard + stats caches so status/gender changes reflect immediately
    invalidateCache(`dashboard:main:${req.tenantId}:${req.academicYearId || "all"}`);
    invalidateCache(`student-dash:${req.tenantId}:${req.academicYearId || "all"}`);
    invalidateCache(`student-stats:${req.tenantId}:${req.academicYearId || "all"}`);
    invalidateCache(`student-stats:${req.tenantId}:all`);
    res.json({ success: true, data: result });
  } catch (err: any) {
    res.status(400).json({ success: false, message: err.message });
  }
};

export const softDeleteStudentHandler = async (req: any, res: any) => {
  try {
    await softDeleteStudent(req.params.id, req.tenantId);
    invalidateCache(`dashboard:main:${req.tenantId}:${req.academicYearId || "all"}`);
    invalidateCache(`student-dash:${req.tenantId}:${req.academicYearId || "all"}`);
    invalidateCache(`student-stats:${req.tenantId}:${req.academicYearId || "all"}`);
    invalidateCache(`student-stats:${req.tenantId}:all`);
    res.json({ success: true, message: "Student moved to recycle bin" });
  } catch (err: any) {
    res.status(500).json({ success: false, message: err.message });
  }
};

export const restoreStudentHandler = async (req: any, res: any) => {
  try {
    await restoreStudent(req.params.id, req.tenantId);
    invalidateCache(`dashboard:main:${req.tenantId}:${req.academicYearId || "all"}`);
    invalidateCache(`student-dash:${req.tenantId}:${req.academicYearId || "all"}`);
    invalidateCache(`student-stats:${req.tenantId}:${req.academicYearId || "all"}`);
    invalidateCache(`student-stats:${req.tenantId}:all`);
    res.json({ success: true, message: "Student restored" });
  } catch (err: any) {
    res.status(500).json({ success: false, message: err.message });
  }
};

export const getDeletedStudentsHandler = async (req: any, res: any) => {
  try {
    const students = await getDeletedStudents(req.tenantId);
    res.json({ success: true, data: students });
  } catch (err: any) {
    res.status(500).json({ success: false, message: err.message });
  }
};

export const getStudentStatsHandler = async (req: any, res: any) => {
  try {
    const academicYearId = req.academicYearId || req.query.academicYearId;
    const stats = await getStudentStats(req.tenantId, academicYearId);
    res.json({ success: true, data: stats });
  } catch (err: any) {
    res.status(500).json({ success: false, message: err.message });
  }
};

// ============================================
// ENROLLMENT
// ============================================

export const createEnrollmentHandler = async (req: any, res: any) => {
  try {
    const { studentId, classId, sectionId, academicYearId, rollNumber } = req.body;
    const enrollment = await createEnrollmentForStudent(
      studentId,
      { classId, sectionId, academicYearId, rollNumber },
      req.tenantId
    );
    invalidateCache(`dashboard:main:${req.tenantId}:${req.academicYearId || "all"}`);
    invalidateCache(`student-dash:${req.tenantId}:${req.academicYearId || "all"}`);
    invalidateCache(`student-stats:${req.tenantId}:${req.academicYearId || "all"}`);
    invalidateCache(`student-stats:${req.tenantId}:all`);
    res.status(201).json({ success: true, data: enrollment });
  } catch (err: any) {
    res.status(400).json({ success: false, message: err.message });
  }
};

export const bulkCreateEnrollmentsHandler = async (req: any, res: any) => {
  try {
    const { students, classId, sectionId, academicYearId } = req.body;
    const results = await bulkCreateEnrollments(
      students,
      classId,
      sectionId,
      academicYearId,
      req.tenantId
    );
    invalidateCache(`dashboard:main:${req.tenantId}:${req.academicYearId || "all"}`);
    invalidateCache(`student-dash:${req.tenantId}:${req.academicYearId || "all"}`);
    invalidateCache(`student-stats:${req.tenantId}:${req.academicYearId || "all"}`);
    invalidateCache(`student-stats:${req.tenantId}:all`);
    res.json({ success: true, data: results });
  } catch (err: any) {
    res.status(500).json({ success: false, message: err.message });
  }
};

// ============================================
// PROMOTION
// ============================================

export const getEligibleStudentsHandler = async (req: any, res: any) => {
  try {
    const { classId, sectionId, academicYearId } = req.query;
    if (!classId || !sectionId || !academicYearId) {
      return res.status(400).json({
        success: false,
        message: "classId, sectionId, and academicYearId are required",
      });
    }
    const students = await getEligibleStudents(req.tenantId, classId, sectionId, academicYearId);
    res.json({ success: true, data: students, count: students.length });
  } catch (err: any) {
    res.status(500).json({ success: false, message: err.message });
  }
};

export const promoteStudentHandler = async (req: any, res: any) => {
  try {
    const {
      studentId,
      fromClassId,
      fromSectionId,
      fromYearId,
      toClassId,
      toSectionId,
      toYearId,
      rollNumber,
      promotionType,
    } = req.body;

    const result = await promoteStudent(
      studentId,
      fromClassId,
      fromSectionId,
      fromYearId,
      toClassId,
      toSectionId,
      toYearId,
      req.tenantId,
      req.user?.userId,
      rollNumber,
      promotionType || "promotion"
    );
    invalidateCache(`dashboard:main:${req.tenantId}:${req.academicYearId || "all"}`);
    invalidateCache(`student-dash:${req.tenantId}:${req.academicYearId || "all"}`);
    invalidateCache(`student-stats:${req.tenantId}:${req.academicYearId || "all"}`);
    invalidateCache(`student-stats:${req.tenantId}:all`);
    res.json({ success: true, data: result });
  } catch (err: any) {
    res.status(400).json({ success: false, message: err.message });
  }
};

export const bulkPromoteHandler = async (req: any, res: any) => {
  try {
    const {
      fromClassId,
      fromSectionId,
      fromYearId,
      toClassId,
      toSectionId,
      toYearId,
      studentIds,
      promotionType,
    } = req.body;

    if (!fromClassId || !fromSectionId || !fromYearId || !toClassId || !toSectionId || !toYearId) {
      return res.status(400).json({
        success: false,
        message: "All from/to fields (classId, sectionId, yearId) are required",
      });
    }

    const result = await bulkPromoteClass(
      fromClassId,
      fromSectionId,
      fromYearId,
      toClassId,
      toSectionId,
      toYearId,
      req.tenantId,
      req.user?.userId,
      studentIds,
      promotionType || "promotion"
    );

    invalidateCache(`dashboard:main:${req.tenantId}:${req.academicYearId || "all"}`);
    invalidateCache(`student-dash:${req.tenantId}:${req.academicYearId || "all"}`);
    invalidateCache(`student-stats:${req.tenantId}:${req.academicYearId || "all"}`);
    invalidateCache(`student-stats:${req.tenantId}:all`);
    res.json({ success: true, data: result });
  } catch (err: any) {
    res.status(500).json({ success: false, message: err.message });
  }
};

export const undoPromotionHandler = async (req: any, res: any) => {
  try {
    const result = await undoPromotion(req.params.promotionId, req.tenantId, req.user?.userId);
    invalidateCache(`dashboard:main:${req.tenantId}:${req.academicYearId || "all"}`);
    invalidateCache(`student-dash:${req.tenantId}:${req.academicYearId || "all"}`);
    invalidateCache(`student-stats:${req.tenantId}:${req.academicYearId || "all"}`);
    invalidateCache(`student-stats:${req.tenantId}:all`);
    res.json({ success: true, data: result });
  } catch (err: any) {
    res.status(400).json({ success: false, message: err.message });
  }
};

export const changeSectionHandler = async (req: any, res: any) => {
  try {
    const { studentId, fromSectionId, toSectionId, classId, academicYearId } = req.body;
    const result = await changeSectionService(
      studentId,
      fromSectionId,
      toSectionId,
      classId,
      academicYearId,
      req.tenantId,
      req.user?.userId
    );
    invalidateCache(`student-dash:${req.tenantId}:${req.academicYearId || "all"}`);
    invalidateCache(`student-stats:${req.tenantId}:${req.academicYearId || "all"}`);
    invalidateCache(`student-stats:${req.tenantId}:all`);
    res.json({ success: true, data: result });
  } catch (err: any) {
    res.status(400).json({ success: false, message: err.message });
  }
};

// ============================================
// AGE CONFIG
// ============================================

export const getAgeConfigHandler = async (req: any, res: any) => {
  try {
    const configs = await getAgeConfigs(req.tenantId, req.query.board);
    res.json({ success: true, data: configs });
  } catch (err: any) {
    res.status(500).json({ success: false, message: err.message });
  }
};

export const seedAgeConfigHandler = async (req: any, res: any) => {
  try {
    console.log(">>> req.tenantId:", req.tenantId);
    console.log(">>> req.body keys:", Object.keys(req.body || {}));

    if (!req.tenantId) {
      return res.status(400).json({ success: false, message: "tenantId is missing from request" });
    }

    // Verify tenant exists in DB
    const tenant = await prisma.tenant.findUnique({ where: { id: req.tenantId } });
    console.log(">>> Tenant found in DB:", tenant);

    if (!tenant) {
      return res.status(404).json({ 
        success: false, 
        message: `Tenant '${req.tenantId}' does NOT exist in database` 
      });
    }

    const { board, classMapping } = req.body;
    const result = await seedAgeConfigForTenant(req.tenantId, board, classMapping);
    res.json({ success: true, data: result });
  } catch (err: any) {
    console.error("SEED ERROR:", err.message);
    res.status(500).json({ success: false, message: err.message });
  }
};

export const updateAgeConfigHandler = async (req: any, res: any) => {
  try {
    const result = await updateAgeConfig(req.params.configId, req.tenantId, req.body);
    res.json({ success: true, data: result });
  } catch (err: any) {
    res.status(400).json({ success: false, message: err.message });
  }
};

export const toggleAgeConfigHandler = async (req: any, res: any) => {
  try {
    const result = await toggleAgeConfigStatus(req.params.configId, req.tenantId);
    res.json({ success: true, data: result });
  } catch (err: any) {
    res.status(400).json({ success: false, message: err.message });
  }
};

// ============================================
// PRINT / EXPORT STUDENTS
// ============================================

export const printStudentsHandler = async (req: any, res: any) => {
  try {
    const { classId, sectionId, academicYearId: bodyAcademicYearId, status, search, columns } = req.body;
    const academicYearId = req.academicYearId || bodyAcademicYearId;
    const result = await getAllStudents(req.tenantId, {
      classId,
      sectionId,
      academicYearId,
      status,
      search,
      page: 1,
      limit: 2000,
    });

    res.json({ success: true, data: result.students, total: result.total, columns });
  } catch (err: any) {
    res.status(500).json({ success: false, message: err.message });
  }
};
