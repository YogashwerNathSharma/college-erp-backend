
import prisma from "../../utils/prisma";

/**
 * Validate the complete promotion path against the same database client used
 * for the write. Call with prisma for preflight and with tx immediately before
 * mutation so stale/deleted/cross-year references cannot be promoted.
 */
const validatePromotionContext = async (
  db: any,
  tenantId: string,
  fromClassId: string,
  fromSectionId: string,
  fromYearId: string,
  toClassId: string,
  toSectionId: string,
  toYearId: string
) => {
  const years = await db.academicYear.findMany({
    where: { id: { in: [fromYearId, toYearId] }, tenantId, isDeleted: false },
    select: { id: true, startDate: true },
  });
  const fromYear = years.find((year: any) => year.id === fromYearId);
  const toYear = years.find((year: any) => year.id === toYearId);
  if (!fromYear || !toYear) {
    throw new Error("Academic year not found for this school");
  }
  if (new Date(toYear.startDate).getTime() <= new Date(fromYear.startDate).getTime()) {
    throw new Error("Target academic year must be later than the From academic year");
  }

  const [sourceClass, sourceSection, targetClass, targetSection] = await Promise.all([
    db.class.findFirst({
      where: { id: fromClassId, tenantId, academicYearId: fromYearId, isDeleted: false },
      select: { id: true },
    }),
    db.section.findFirst({
      where: { id: fromSectionId, tenantId, classId: fromClassId, academicYearId: fromYearId, isDeleted: false },
      select: { id: true },
    }),
    db.class.findFirst({
      where: { id: toClassId, tenantId, academicYearId: toYearId, isDeleted: false, isActive: true },
      select: { id: true },
    }),
    db.section.findFirst({
      where: { id: toSectionId, tenantId, classId: toClassId, academicYearId: toYearId, isDeleted: false, isActive: true },
      select: { id: true },
    }),
  ]);

  if (!sourceClass) throw new Error("Selected From class does not belong to the From academic year");
  if (!sourceSection) throw new Error("Selected From section does not belong to the From class and academic year");
  if (!targetClass) throw new Error("Selected class does not belong to the target academic year");
  if (!targetSection) throw new Error("Selected section does not belong to the target class");
};


// ============================================
// GET ELIGIBLE STUDENTS FOR PROMOTION
// ============================================
export const getEligibleStudents = async (
  tenantId: string,
  classId: string,
  sectionId: string,
  academicYearId: string
) => {
  const enrollments = await prisma.enrollment.findMany({
    where: {
      tenantId,
      classId,
      sectionId,
      academicYearId,
      status: "active",
      isDeleted: false,
    },
    include: {
      student: {
        select: {
          id: true,
          firstName: true,
          lastName: true,
          admissionNo: true,
          srNo: true,
          fatherName: true,
          gender: true,
          dob: true,
          status: true,
          isDeleted: true,
        },
      },
      class: { select: { id: true, name: true } },
      section: { select: { id: true, name: true } },
    },
  });

  return enrollments.filter(
    (e) => e.student && e.student.status === "active" && !e.student.isDeleted
  );
};

// ============================================
// PROMOTE SINGLE STUDENT
// ============================================
export const promoteStudent = async (
  studentId: string,
  fromClassId: string,
  fromSectionId: string,
  fromYearId: string,
  toClassId: string,
  toSectionId: string,
  toYearId: string,
  tenantId: string,
  userId: string,
  rollNumber?: string,
  promotionType: string = "promotion"
) => {
  // Promotion is always "last year -> a LATER year" of the same school.
  const years = await prisma.academicYear.findMany({
    where: { id: { in: [fromYearId, toYearId] }, tenantId, isDeleted: false },
    select: { id: true, startDate: true },
  });
  const fromYear = years.find((y) => y.id === fromYearId);
  const toYear = years.find((y) => y.id === toYearId);
  if (!fromYear || !toYear) {
    throw new Error("Academic year not found for this school");
  }
  if (new Date(toYear.startDate).getTime() <= new Date(fromYear.startDate).getTime()) {
    throw new Error("Target academic year must be later than the From academic year");
  }

  // The student must really be in the FROM class/section of the FROM year
  const fromClass = await prisma.class.findFirst({
    where: { id: fromClassId, tenantId, academicYearId: fromYearId, isDeleted: false },
    select: { id: true },
  });
  if (!fromClass) {
    throw new Error("Selected From class does not belong to the From academic year");
  }
  const fromSection = await prisma.section.findFirst({
    where: {
      id: fromSectionId,
      tenantId,
      classId: fromClassId,
      academicYearId: fromYearId,
      isDeleted: false,
    },
    select: { id: true },
  });
  if (!fromSection) {
    throw new Error("Selected From section does not belong to the From class and academic year");
  }
  const fromEnrollment = await prisma.enrollment.findFirst({
    where: {
      studentId, classId: fromClassId, sectionId: fromSectionId, academicYearId: fromYearId,
      tenantId, status: "active", isDeleted: false,
      student: { tenantId, status: "active", isDeleted: false },
    },
    select: { id: true },
  });
  if (!fromEnrollment) {
    throw new Error("Student has no active enrollment in the From class/section/year");
  }

  // ...and must not already be enrolled in the target year (no duplicate enrollment)
  // Enrollment has a unique [studentId, academicYearId] key. Include soft-deleted
  // history here too, otherwise a re-promotion after undo fails with a DB unique-key error.
  const alreadyInTarget = await prisma.enrollment.findFirst({
    where: { studentId, academicYearId: toYearId, tenantId },
    select: { id: true, status: true, isDeleted: true },
  });
  let undoneTargetEnrollmentId: string | null = null;
  if (alreadyInTarget) {
    if (alreadyInTarget.isDeleted && alreadyInTarget.status === "cancelled") {
      const undoHistory = await prisma.studentHistory.findMany({
        where: { studentId, tenantId, action: "PROMOTION_UNDONE" },
        select: { details: true },
      });
      const matchingUndo = undoHistory.some((entry: any) => {
        try {
          const details = JSON.parse(entry.details || "{}");
          return details.toAcademicYearId === toYearId &&
            details.targetEnrollmentId === alreadyInTarget.id;
        } catch {
          return false;
        }
      });
      if (matchingUndo) undoneTargetEnrollmentId = alreadyInTarget.id;
    }
    if (!undoneTargetEnrollmentId) {
      throw new Error("An enrollment record already exists for this student in the target academic year. Review the existing enrollment before promoting again.");
    }
  }

  // The target class/section must belong to THIS school and to the TARGET year,
  // otherwise the student lands in a class of another year and never shows up there.
  const targetClass = await prisma.class.findFirst({
    where: { id: toClassId, tenantId, academicYearId: toYearId, NOT: { isDeleted: true } },
    select: { id: true },
  });
  if (!targetClass) {
    throw new Error("Selected class does not belong to the target academic year");
  }
  const targetSection = await prisma.section.findFirst({
    where: {
      id: toSectionId,
      tenantId,
      classId: toClassId,
      academicYearId: toYearId,
      isDeleted: false,
    },
    select: { id: true },
  });
  if (!targetSection) {
    throw new Error("Selected section does not belong to the target class");
  }

  return prisma.$transaction(async (tx) => {
    // Revalidate all year/class/section references using the transaction client.
    await validatePromotionContext(
      tx, tenantId, fromClassId, fromSectionId, fromYearId,
      toClassId, toSectionId, toYearId
    );

    // Re-read the active source enrollment and target-year history in the
    // transaction. The unique student/year index remains the final race guard.
    const currentSourceEnrollment = await tx.enrollment.findFirst({
      where: {
        studentId, classId: fromClassId, sectionId: fromSectionId,
        academicYearId: fromYearId, tenantId, status: "active",
        isDeleted: false,
        student: { tenantId, status: "active", isDeleted: false },
      },
      select: { id: true },
    });
    if (!currentSourceEnrollment) {
      throw new Error("Student's active From-year enrollment changed. Refresh and try again.");
    }

    const targetYearEnrollment = await tx.enrollment.findFirst({
      where: { studentId, academicYearId: toYearId, tenantId },
      select: { id: true, status: true, isDeleted: true },
    });
    let reusableTargetEnrollmentId: string | null = null;
    if (targetYearEnrollment) {
      if (targetYearEnrollment.isDeleted && targetYearEnrollment.status === "cancelled") {
        const undoHistory = await tx.studentHistory.findMany({
          where: { studentId, tenantId, action: "PROMOTION_UNDONE" },
          select: { details: true },
        });
        const matchingUndo = undoHistory.some((entry: any) => {
          try {
            const details = JSON.parse(entry.details || "{}");
            return details.toAcademicYearId === toYearId &&
              details.targetEnrollmentId === targetYearEnrollment.id;
          } catch {
            return false;
          }
        });
        if (matchingUndo) reusableTargetEnrollmentId = targetYearEnrollment.id;
      }
      if (!reusableTargetEnrollmentId) {
        throw new Error("An enrollment record already exists for this student in the target academic year.");
      }
    }
    if (undoneTargetEnrollmentId && reusableTargetEnrollmentId !== undoneTargetEnrollmentId) {
      throw new Error("The target-year enrollment changed after promotion validation. Refresh and try again.");
    }

    // 1. Mark old enrollment as "promoted"
    const closedEnrollment = await tx.enrollment.updateMany({
      where: {
        id: currentSourceEnrollment.id,
        studentId,
        classId: fromClassId,
        sectionId: fromSectionId,
        academicYearId: fromYearId,
        tenantId,
        status: "active",
        isDeleted: false,
      },
      data: {
        status: "promoted",
        updatedAt: new Date(),
      },
    });
    if (closedEnrollment.count !== 1) {
      throw new Error("Student's From-year enrollment changed during promotion. Refresh and try again.");
    }

    // 2. Create new enrollment in target class/section/year
    const newEnrollment = reusableTargetEnrollmentId
      ? await tx.enrollment.update({
          where: { id: reusableTargetEnrollmentId },
          data: {
            classId: toClassId,
            sectionId: toSectionId,
            rollNumber: rollNumber || null,
            status: "active",
            isDeleted: false,
            deletedAt: null,
          },
        })
      : await tx.enrollment.create({
          data: {
            student: { connect: { id: studentId } },
            class: { connect: { id: toClassId } },
            section: { connect: { id: toSectionId } },
            academicYear: { connect: { id: toYearId } },
            tenant: { connect: { id: tenantId } },
            rollNumber: rollNumber || null,
            status: "active",
          },
        });

    // 3. Create Promotion record
    const promotion = await tx.promotion.create({
      data: {
        student: { connect: { id: studentId } },
        tenant: { connect: { id: tenantId } },
        fromClassId,
        fromSectionId,
        fromAcademicYearId: fromYearId,
        toClassId,
        toSectionId,
        toAcademicYearId: toYearId,
        type: promotionType,
        promotionType,
        promotedBy: userId,
        promotedAt: new Date(),
      },
    });

    // 4. Log to StudentHistory
    await tx.studentHistory.create({
      data: {
        studentId,
        tenantId,
        action: promotionType === "detention" ? "DETENTION" : "PROMOTION",
        details: JSON.stringify({
          promotionType,
          fromClassId,
          fromSectionId,
          fromYearId,
          toClassId,
          toSectionId,
          toYearId,
        }),
        fromClassId,
        fromSectionId,
        toClassId,
        toSectionId,
        academicYearId: toYearId,
        performedBy: userId,
      },
    });

    return { promotion, newEnrollment };
  });
};

// ============================================
// BULK PROMOTE ENTIRE CLASS
// ============================================
export const bulkPromoteClass = async (
  fromClassId: string,
  fromSectionId: string,
  fromYearId: string,
  toClassId: string,
  toSectionId: string,
  toYearId: string,
  tenantId: string,
  userId: string,
  studentIds?: string[],
  promotionType: string = "promotion"
) => {
  // Validate the selected from/to path even when the source class has no
  // eligible students; invalid selections must not look like a successful
  // empty bulk promotion.
  await validatePromotionContext(
    prisma, tenantId, fromClassId, fromSectionId, fromYearId,
    toClassId, toSectionId, toYearId
  );

  // Omitted studentIds means Promote All. An explicitly supplied empty
  // array means the caller selected nobody and must never fall through to
  // the Promote All path.
  if (studentIds !== undefined && !Array.isArray(studentIds)) {
    throw new Error("studentIds must be an array when provided");
  }
  if (Array.isArray(studentIds) && studentIds.some((id) => typeof id !== "string" || !id.trim())) {
    throw new Error("studentIds must contain only non-empty student IDs");
  }

  const isSelectedMode = studentIds !== undefined;
  const requestedStudentIds = isSelectedMode
    ? Array.from(new Set(studentIds!.map((id) => id.trim())))
    : undefined;

  if (isSelectedMode && requestedStudentIds!.length === 0) {
    return {
      requested: 0,
      attempted: 0,
      promoted: 0,
      failed: 0,
      skipped: 0,
      errors: [],
      message: "No students selected",
    };
  }

  const enrollments = await prisma.enrollment.findMany({
    where: {
      tenantId,
      classId: fromClassId,
      sectionId: fromSectionId,
      academicYearId: fromYearId,
      status: "active",
      isDeleted: false,
      ...(requestedStudentIds ? { studentId: { in: requestedStudentIds } } : {}),
      student: { isDeleted: false, status: "active" },
    },
    select: { studentId: true },
  });

  const eligibleStudentIds = new Set(enrollments.map((enrollment) => enrollment.studentId));
  const results = {
    requested: requestedStudentIds ? requestedStudentIds.length : enrollments.length,
    attempted: enrollments.length,
    promoted: 0,
    failed: 0,
    skipped: 0,
    errors: [] as string[],
  };

  // Report selected IDs that were not eligible in this tenant/source
  // class-section-year. Do not reveal whether an ID belongs to another tenant.
  if (requestedStudentIds) {
    const missingIds = requestedStudentIds.filter((id) => !eligibleStudentIds.has(id));
    results.skipped = missingIds.length;
    results.failed += missingIds.length;
    for (const id of missingIds) {
      results.errors.push(`${id}: Student is not eligible in the selected source class/section/year`);
    }
  }

  for (const enrollment of enrollments) {
    try {
      await promoteStudent(
        enrollment.studentId,
        fromClassId,
        fromSectionId,
        fromYearId,
        toClassId,
        toSectionId,
        toYearId,
        tenantId,
        userId,
        undefined,
        promotionType
      );
      results.promoted++;
    } catch (err: any) {
      results.failed++;
      results.errors.push(`${enrollment.studentId}: ${err?.message || "Promotion failed"}`);
    }
  }

  if (results.requested === 0) {
    return { ...results, message: "No eligible students found" };
  }

  return results;
};

// ============================================
// UNDO PROMOTION
// ============================================
export const undoPromotion = async (
  promotionId: string,
  tenantId: string,
  userId: string
) => {
  const promotion = await prisma.promotion.findFirst({
    where: { id: promotionId, tenantId, isUndone: false },
  });

  if (!promotion) throw new Error("Promotion record not found");

  return prisma.$transaction(async (tx) => {
    // Resolve and validate the target enrollment inside the transaction so the
    // undo cannot silently proceed when the promoted enrollment has changed.
    const newEnrollments = await tx.enrollment.findMany({
      where: {
        studentId: promotion.studentId,
        classId: promotion.toClassId,
        sectionId: promotion.toSectionId,
        academicYearId: promotion.toAcademicYearId,
        tenantId,
        status: "active",
        isDeleted: false,
      },
      select: { id: true },
    });
    if (newEnrollments.length !== 1) {
      throw new Error("Expected exactly one active target-year enrollment. Refresh and review the student's enrollment history before undoing.");
    }

    // Fees must be unassigned before undo; otherwise fee records would be orphaned.
    const feeCount = await tx.studentFee.count({
      where: { tenantId, isDeleted: false, enrollmentId: newEnrollments[0].id },
    });
    if (feeCount > 0) {
      throw new Error("This student already has fees in the new year. Unassign the new year's fees first (Fees > Assign Structure), then undo the promotion.");
    }

    // 1. Soft-delete the exact new enrollment.
    const closedTarget = await tx.enrollment.updateMany({
      where: {
        id: newEnrollments[0].id,
        studentId: promotion.studentId,
        academicYearId: promotion.toAcademicYearId,
        tenantId,
        status: "active",
        isDeleted: false,
      },
      data: {
        isDeleted: true,
        deletedAt: new Date(),
        status: "cancelled",
      },
    });
    if (closedTarget.count !== 1) {
      throw new Error("Target-year enrollment changed during undo. Refresh and try again.");
    }

    // 2. Restore exactly one previous-year enrollment.
    const restoredSource = await tx.enrollment.updateMany({
      where: {
        studentId: promotion.studentId,
        classId: promotion.fromClassId,
        sectionId: promotion.fromSectionId,
        academicYearId: promotion.fromAcademicYearId,
        tenantId,
        status: "promoted",
        isDeleted: false,
      },
      data: {
        status: "active",
        updatedAt: new Date(),
      },
    });
    if (restoredSource.count !== 1) {
      throw new Error("Previous-year enrollment could not be restored uniquely. Undo was cancelled.");
    }

    // 3. Preserve the original promotion as an immutable audit event and
    // atomically mark it undone. A second request cannot undo it again.
    const markedUndone = await tx.promotion.updateMany({
      where: { id: promotionId, tenantId, isUndone: false },
      data: {
        isUndone: true,
        undoneAt: new Date(),
        undoneBy: userId,
      },
    });
    if (markedUndone.count !== 1) {
      throw new Error("This promotion has already been undone or changed. Refresh the promotion history.");
    }

    // 4. Log undo to history
    await tx.studentHistory.create({
      data: {
        studentId: promotion.studentId,
        tenantId,
        action: "PROMOTION_UNDONE",
        details: JSON.stringify({
          promotionId,
          targetEnrollmentId: newEnrollments[0].id,
          toAcademicYearId: promotion.toAcademicYearId,
          toClassId: promotion.toClassId,
          toSectionId: promotion.toSectionId,
          undoneAt: new Date().toISOString(),
        }),
        fromClassId: promotion.toClassId,
        toClassId: promotion.fromClassId,
        fromSectionId: promotion.toSectionId,
        toSectionId: promotion.fromSectionId,
        academicYearId: promotion.fromAcademicYearId,
        performedBy: userId,
      },
    });

    return { success: true, studentId: promotion.studentId };
  });
};

// ============================================
// SECTION CHANGE
// ============================================
export const changeSectionService = async (
  studentId: string,
  fromSectionId: string,
  toSectionId: string,
  classId: string,
  academicYearId: string,
  tenantId: string,
  userId: string
) => {
  if (fromSectionId === toSectionId) {
    throw new Error("Student is already assigned to the selected section");
  }

  return prisma.$transaction(async (tx) => {
    const [schoolYear, sourceSection, targetSection, enrollment] = await Promise.all([
      tx.academicYear.findFirst({
        where: { id: academicYearId, tenantId, isDeleted: false },
        select: { id: true },
      }),
      tx.section.findFirst({
        where: {
          id: fromSectionId,
          tenantId,
          classId,
          academicYearId,
          isDeleted: false,
        },
        select: { id: true },
      }),
      tx.section.findFirst({
        where: {
          id: toSectionId,
          tenantId,
          classId,
          academicYearId,
          isDeleted: false,
        },
        select: { id: true },
      }),
      tx.enrollment.findFirst({
        where: {
          studentId,
          classId,
          sectionId: fromSectionId,
          academicYearId,
          tenantId,
          status: "active",
          isDeleted: false,
          student: { tenantId, isDeleted: false },
        },
        select: { id: true },
      }),
    ]);

    if (!schoolYear) throw new Error("Academic year does not belong to this school");
    if (!sourceSection) throw new Error("From section does not belong to this class and academic year");
    if (!targetSection) throw new Error("To section does not belong to this class and academic year");
    if (!enrollment) throw new Error("Student has no active enrollment in the selected From section");

    const updated = await tx.enrollment.updateMany({
      where: {
        id: enrollment.id,
        tenantId,
        academicYearId,
        status: "active",
        isDeleted: false,
      },
      data: {
        sectionId: toSectionId,
        updatedAt: new Date(),
      },
    });
    if (updated.count !== 1) {
      throw new Error("Student section could not be changed because the enrollment has changed");
    }

    await tx.studentHistory.create({
      data: {
        studentId,
        tenantId,
        action: "SECTION_CHANGE",
        details: JSON.stringify({
          fromSectionId,
          toSectionId,
          classId,
          academicYearId,
        }),
        fromClassId: classId,
        toClassId: classId,
        fromSectionId,
        toSectionId,
        academicYearId,
        performedBy: userId,
      },
    });

    return { success: true };
  });
};
