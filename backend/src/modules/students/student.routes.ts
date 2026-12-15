

import { Router } from "express";

import prisma from "../../utils/prisma";

import { generateAdmissionNumber } from "./admission-number.service";

import { validate } from "../../middleware/validate.middleware";

import { createStudentSchema, updateStudentSchema, promoteStudentSchema, bulkPromoteSchema } from "./student.validator";

import { authMiddleware } from "../../middleware/auth.middleware";

import { resolveTenant } from "../../middleware/tenant.middleware";
import { resolveAcademicYear, requireAcademicYear } from "../../middleware/academicYear.middleware";



import { checkLimit } from "../../middleware/subscriptionLimit.middleware";



import { allowRoles } from "../../middleware/role.middleware";
import { requirePermission } from "../../middleware/permission.middleware";

import { validateStudentAge } from "./age-validation.service";

import { uploadPhoto, uploadDocument } from "../../utils/upload";

import {

  uploadStudentPhoto,

  uploadStudentDocument,

  getStudentDocuments,

  deleteStudentDocument,

  getDeletedStudentDocuments,

  restoreStudentDocument,

  deleteStudentPhoto,

} from "./upload.service";

import {

  createStudentHandler,

  getAllStudentsHandler,

  getStudentByIdHandler,

  updateStudentHandler,

  softDeleteStudentHandler,

  restoreStudentHandler,

  getDeletedStudentsHandler,

  getStudentStatsHandler,

  getEligibleStudentsHandler,

  promoteStudentHandler,

  bulkPromoteHandler,

  undoPromotionHandler,

  changeSectionHandler,

  createEnrollmentHandler,

  bulkCreateEnrollmentsHandler,

  getAgeConfigHandler,

  seedAgeConfigHandler,

  updateAgeConfigHandler,

  toggleAgeConfigHandler,

  printStudentsHandler,

} from "./student.controller";



const router = Router();



// ============================================

// ALL ROUTES USE AUTH + TENANT

// ============================================

router.use(authMiddleware, resolveTenant, resolveAcademicYear);



// ============================================

// STATIC ROUTES FIRST (before /:id)

// ============================================

// ============================================

// UPLOAD ROUTES (before /:id)

// ============================================



// Upload student photo

router.post("/:id/photo", (req: any, res: any) => {

  uploadPhoto(req, res, async (err: any) => {

    if (err) {

      return res.status(400).json({ success: false, message: err.message });

    }

    if (!req.file) {

      return res.status(400).json({ success: false, message: "No photo file provided" });

    }

    try {

      const result = await uploadStudentPhoto(req.params.id, req.tenantId, req.file);

      console.log("[Photo Route] ✅ Upload success:", result);

      res.json({ success: true, data: result });

    } catch (error: any) {

      console.error("[Photo Route] ❌ Upload error:", error.message);

      res.status(400).json({ success: false, message: error.message });

    }

  });

});



// Delete student photo

router.delete("/:id/photo", requirePermission("students.edit"), async (req: any, res: any) => {

  try {

    const result = await deleteStudentPhoto(req.params.id, req.tenantId);

    res.json({ success: true, data: result });

  } catch (error: any) {

    res.status(400).json({ success: false, message: error.message });

  }

});



// Upload student document

router.post("/:id/documents", (req: any, res: any) => {

  uploadDocument(req, res, async (err: any) => {

    if (err) {

      return res.status(400).json({ success: false, message: err.message });

    }

    if (!req.file) {

      return res.status(400).json({ success: false, message: "No document file provided" });

    }

    try {

      const { type, name } = req.body;

      const result = await uploadStudentDocument(

        req.params.id,

        req.tenantId,

        req.file,

        type || "other",

        name

      );

      res.json({ success: true, data: result });

    } catch (error: any) {

      res.status(400).json({ success: false, message: error.message });

    }

  });

});



// Get student documents

router.get("/:id/documents", async (req: any, res: any) => {

  try {

    const documents = await getStudentDocuments(req.params.id, req.tenantId);

    res.json({ success: true, data: documents });

  } catch (error: any) {

    res.status(500).json({ success: false, message: error.message });

  }

});



// Delete student document

router.delete("/documents/:documentId", requirePermission("students.edit"), async (req: any, res: any) => {

  try {

    const result = await deleteStudentDocument(req.params.documentId, req.tenantId);

    res.json({ success: true, data: result });

  } catch (error: any) {

    res.status(400).json({ success: false, message: error.message });

  }

});

// Recycle Bin: deleted documents for a student
router.get("/:id/documents/recycle-bin", async (req: any, res: any) => {
  try {
    const documents = await getDeletedStudentDocuments(req.params.id, req.tenantId);
    res.json({ success: true, data: documents });
  } catch (error: any) {
    res.status(500).json({ success: false, message: error.message });
  }
});

// Restore a deleted document
router.patch("/documents/:documentId/restore", requirePermission("students.edit"), async (req: any, res: any) => {
  try {
    const result = await restoreStudentDocument(req.params.documentId, req.tenantId);
    res.json({ success: true, data: result });
  } catch (error: any) {
    res.status(400).json({ success: false, message: error.message });
  }
});

// --- Stats ---

router.get("/stats", requireAcademicYear, getStudentStatsHandler);





// --- Next Admission Number (preview — does NOT increment counter) ---

router.get("/next-admission-no", async (req: any, res: any) => {

  try {

    const tenantId = req.tenantId;

    const academicYearId = req.academicYearId || req.query.academicYearId as string;



    // Find current active academic year if not provided

    let yearId = academicYearId;

    if (!yearId) {

      const activeYear = await prisma.academicYear.findFirst({

        where: { tenantId, isCurrent: true, isDeleted: false },

      });

      if (activeYear) yearId = activeYear.id;

    }



    if (!yearId) {

      return res.json({ success: true, admissionNo: "" });

    }



    // Preview only — peek at next number without incrementing

    const academicYear = await prisma.academicYear.findFirst({

      where: { id: yearId, tenantId },

      select: { name: true },

    });



    let yearPart = new Date().getFullYear().toString();

    if (academicYear?.name) {

      const match = academicYear.name.match(/(\d{4})/);

      if (match) yearPart = match[1];

    }



    const counter = await prisma.admissionCounter.findFirst({

      where: { tenantId, academicYearId: yearId },

    });



    let nextSerial = counter ? counter.lastNumber + 1 : 

      (await prisma.student.count({ where: { tenantId, academicYearId: yearId } })) + 1;



    const serialPadded = String(nextSerial).padStart(3, "0");

    const admissionNo = `ADM/${yearPart}/${serialPadded}`;



    return res.json({ success: true, admissionNo });

  } catch (error: any) {

    return res.status(500).json({ success: false, message: error.message });

  }

});



// --- Class Strength ---

router.get("/class-strength", requireAcademicYear, async (req: any, res: any) => {

  try {

    const tenantId = req.tenantId;

    const academicYearId = req.academicYearId || req.query.academicYearId;



    const classes = await prisma.class.findMany({

      where: { tenantId, ...(academicYearId && { academicYearId }), isDeleted: false },

      select: { id: true, name: true, enrollments: { where: { isDeleted: false, status: "active", ...(academicYearId && { academicYearId }) }, select: { id: true } } },

    });



    const data = classes.map((c: any) => ({

      class: c.name,

      count: c.enrollments?.length || 0,

    }));



    res.json({ success: true, data });

  } catch (err: any) {

    res.status(500).json({ success: false, message: err.message });

  }

});



// --- Recent Admissions ---

router.get("/recent-admissions", requireAcademicYear, async (req: any, res: any) => {

  try {

    const tenantId = req.tenantId;

    const limit = parseInt(req.query.limit) || 5;

    const academicYearId = req.academicYearId || req.query.academicYearId;



    const students = await prisma.student.findMany({

      where: { tenantId, isDeleted: false, enrollments: { some: { academicYearId, isDeleted: false } } },

      orderBy: { createdAt: "desc" },

      take: limit,

      select: { id: true, firstName: true, lastName: true, admissionNo: true, createdAt: true, enrollments: { where: { academicYearId, isDeleted: false, status: "active" }, orderBy: { createdAt: "desc" }, take: 1, select: { class: { select: { name: true } }, section: { select: { name: true } } } } },

    });



    const data = students.map((s: any) => ({

      id: s.id,

      name: s.firstName?.toLowerCase() === s.lastName?.toLowerCase() ? s.firstName : `${s.firstName} ${s.lastName}`.trim(),

      admNo: s.admissionNo,

      class: s.enrollments?.[0]?.class?.name || "",

      section: s.enrollments?.[0]?.section?.name || "",

      date: s.createdAt,

    }));



    res.json({ success: true, data });

  } catch (err: any) {

    res.status(500).json({ success: false, message: err.message });

  }

});



// --- Category Distribution ---

router.get("/category-distribution", requireAcademicYear, async (req: any, res: any) => {

  try {

    const tenantId = req.tenantId;

    const academicYearId = req.academicYearId || req.query.academicYearId;



    const students = await prisma.student.findMany({

      where: { tenantId, isDeleted: false, enrollments: { some: { academicYearId, isDeleted: false } } },

      select: { category: true },

    });



    const categoryCount: Record<string, number> = {};

    students.forEach((s: any) => {

      const cat = s.category || "General";

      categoryCount[cat] = (categoryCount[cat] || 0) + 1;

    });



    const total = students.length;

    const data = Object.entries(categoryCount).map(([category, count]) => ({

      category,

      count,

      percentage: total > 0 ? Math.round((count / total) * 100) : 0,

    }));



    res.json({ success: true, data });

  } catch (err: any) {

    res.status(500).json({ success: false, message: err.message });

  }

});



// --- Fee Pending Students (Top 5) ---

router.get("/fee-pending", requireAcademicYear, async (req: any, res: any) => {

  try {

    const tenantId = req.tenantId;

    const academicYearId = req.academicYearId || req.query.academicYearId;



    const studentFees = await prisma.studentFee.findMany({

      where: {

        tenantId,

        isDeleted: false,

        balanceAmount: { gt: 0 },

        ...(academicYearId && { enrollment: { academicYearId, isDeleted: false } }),

      },

      include: {

        enrollment: {

          include: {

            student: { select: { firstName: true, lastName: true } },

            class: { select: { name: true } },

          },

        },

      },

    });



    // Group by enrollment to get total pending per student

    const studentMap: Record<string, { name: string; class: string; pendingAmount: number; id: string }> = {};

    for (const fee of studentFees) {

      const enrollId = fee.enrollmentId;

      if (!studentMap[enrollId]) {

        studentMap[enrollId] = {

          id: enrollId,

          name: `${fee.enrollment.student.firstName} ${fee.enrollment.student.lastName}`,

          class: fee.enrollment.class.name,

          pendingAmount: 0,

        };

      }

      studentMap[enrollId].pendingAmount += fee.balanceAmount;

    }



    const data = Object.values(studentMap)

      .sort((a, b) => b.pendingAmount - a.pendingAmount)

      .slice(0, 5);



    res.json({ success: true, data });

  } catch (err: any) {

    res.status(500).json({ success: false, message: err.message });

  }

});



// --- Attendance Overview (Today) ---

router.get("/attendance-overview", requireAcademicYear, async (req: any, res: any) => {

  try {

    const tenantId = req.tenantId;

    const academicYearId = req.academicYearId || req.query.academicYearId;



    // Total students

    const totalStudents = await prisma.enrollment.count({

      where: { tenantId, status: "active", isDeleted: false, ...(academicYearId && { academicYearId }) },

    });



    // Today's attendance

    const today = new Date();

    today.setHours(0, 0, 0, 0);

    const tomorrow = new Date(today);

    tomorrow.setDate(tomorrow.getDate() + 1);



    const todayAttendance = await prisma.attendance.findMany({

      where: {

        tenantId,

        academicYearId,

        date: { gte: today, lt: tomorrow },

      },

      select: { status: true },

    });



    const totalPresent = todayAttendance.filter((a: any) => a.status === "PRESENT" || a.status === "present").length;

    const absentCount = todayAttendance.filter((a: any) => a.status === "ABSENT" || a.status === "absent").length;

    const presentPercentage = totalStudents > 0 ? Math.round((totalPresent / totalStudents) * 100) : 0;



    res.json({

      success: true,

      data: { totalStudents, totalPresent, absentCount, presentPercentage },

    });

  } catch (err: any) {

    res.status(500).json({ success: false, message: err.message });

  }

});



// --- Recycle Bin ---

router.get("/recycle-bin", getDeletedStudentsHandler);



// --- Age Config ---

router.get("/age-config", getAgeConfigHandler);

router.get("/age-config/validate", async (req: any, res: any) => {

  try {

    const { classId, dob, academicYearStart } = req.query;



    if (!classId || !dob || !academicYearStart) {

      return res.status(400).json({

        success: false,

        message: "classId, dob, and academicYearStart are required",

      });

    }



    const result = await validateStudentAge(

      req.tenantId,

      classId as string,

      new Date(dob as string),

      parseInt(academicYearStart as string)

    );



    res.json({ success: true, data: result });

  } catch (err: any) {

    res.status(500).json({ success: false, message: err.message });

  }

});

router.post("/age-config/seed", requirePermission("students.create"), seedAgeConfigHandler);

router.put("/age-config/:configId", requirePermission("students.edit"), updateAgeConfigHandler);

router.patch("/age-config/:configId/toggle", requirePermission("students.edit"), toggleAgeConfigHandler);



// --- Promotion ---

router.get("/promotion/eligible", getEligibleStudentsHandler);

router.post("/promote", requirePermission("students.create"), validate(promoteStudentSchema), promoteStudentHandler);

router.post("/promote/bulk", requirePermission("students.create"), validate(bulkPromoteSchema), bulkPromoteHandler);

router.post("/promote/undo/:promotionId", requirePermission("students.create"), undoPromotionHandler);

router.post("/promote/section-change", requirePermission("students.create"), changeSectionHandler);



// --- Enrollment (for existing students without enrollment) ---

router.post("/enrollment", requirePermission("students.create"), createEnrollmentHandler);

router.post("/enrollment/bulk", requirePermission("students.create"), bulkCreateEnrollmentsHandler);



// --- Print / Export ---

router.post("/print", printStudentsHandler);



// ============================================

// CRUD ROUTES

// ============================================

router.get("/", getAllStudentsHandler);

router.post("/", allowRoles("ADMIN", "SUPER_ADMIN"), checkLimit("students"), validate(createStudentSchema), createStudentHandler);



// ============================================

// DYNAMIC /:id ROUTES LAST

// ============================================

router.get("/:id", getStudentByIdHandler);

router.put("/:id", allowRoles("ADMIN", "SUPER_ADMIN"), validate(updateStudentSchema), updateStudentHandler);

router.delete("/:id", allowRoles("ADMIN", "SUPER_ADMIN"), softDeleteStudentHandler);

router.patch("/:id/restore", requirePermission("students.edit"), restoreStudentHandler);



export default router;