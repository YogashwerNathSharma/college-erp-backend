
import prisma from "../../utils/prisma";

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
    where: { id: fromClassId, tenantId, academicYearId: fromYearId },
    select: { id: true },
  });
  if (!fromClass) {
    throw new Error("Selected From class does not belong to the From academic year");
  }
  const fromEnrollment = await prisma.enrollment.findFirst({
    where: {
      studentId, classId: fromClassId, sectionId: fromSectionId, academicYearId: fromYearId,
      tenantId, status: "active", isDeleted: false,
    },
    select: { id: true },
  });
  if (!fromEnrollment) {
    throw new Error("Student has no active enrollment in the From class/section/year");
  }

  // ...and must not already be enrolled in the target year (no duplicate enrollment)
  const alreadyInTarget = await prisma.enrollment.findFirst({
    where: { studentId, academicYearId: toYearId, tenantId, status: "active", isDeleted: false },
    select: { id: true },
  });
  if (alreadyInTarget) {
    throw new Error("Student is already enrolled in the target academic year");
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
    where: { id: toSectionId, tenantId, classId: toClassId },
    select: { id: true },
  });
  if (!targetSection) {
    throw new Error("Selected section does not belong to the target class");
  }

  return prisma.$transaction(async (tx) => {
    // 1. Mark old enrollment as "promoted" - this is the atomic "claim".
    //    A concurrent/retried request finds 0 active rows and is rejected, so a
    //    student can never get two enrollments / two promotion records.
    const claimed = await tx.enrollment.updateMany({
      where: {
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
    if (claimed.count !== 1) {
      throw new Error("Student was already promoted or has no active enrollment (duplicate request blocked)");
    }

    // Re-check inside the transaction (the check above ran before it started)
    const dupTarget = await tx.enrollment.findFirst({
      where: { studentId, academicYearId: toYearId, tenantId, status: "active", isDeleted: false },
      select: { id: true },
    });
    if (dupTarget) {
      throw new Error("Student is already enrolled in the target academic year");
    }

    // 2. Create new enrollment in target class/section/year
    const newEnrollment = await tx.enrollment.create({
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
  let enrollments;

  if (studentIds && studentIds.length > 0) {
    enrollments = await prisma.enrollment.findMany({
      where: {
        tenantId,
        classId: fromClassId,
        sectionId: fromSectionId,
        academicYearId: fromYearId,
        status: "active",
        isDeleted: false,
        studentId: { in: studentIds },
        student: { isDeleted: false, status: "active" },
      },
      select: { studentId: true },
    });
  } else {
    enrollments = await prisma.enrollment.findMany({
      where: {
        tenantId,
        classId: fromClassId,
        sectionId: fromSectionId,
        academicYearId: fromYearId,
        status: "active",
        isDeleted: false,
        student: { isDeleted: false, status: "active" },
      },
      select: { studentId: true },
    });
  }

  if (enrollments.length === 0) {
    return { promoted: 0, failed: 0, errors: [], message: "No eligible students found" };
  }

  const results = { promoted: 0, failed: 0, errors: [] as string[] };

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
      results.errors.push(`${enrollment.studentId}: ${err.message}`);
    }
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
    where: { id: promotionId, tenantId },
  });

  if (!promotion) throw new Error("Promotion record not found");

  // Do not undo while the new year already has fees for this student - they would be left orphaned.
  const newEnrollments = await prisma.enrollment.findMany({
    where: {
      studentId: promotion.studentId, classId: promotion.toClassId, sectionId: promotion.toSectionId,
      academicYearId: promotion.toAcademicYearId, tenantId, status: "active", isDeleted: false,
    },
    select: { id: true },
  });
  if (newEnrollments.length > 0) {
    const feeCount = await prisma.studentFee.count({
      where: { tenantId, isDeleted: false, enrollmentId: { in: newEnrollments.map((e) => e.id) } },
    });
    if (feeCount > 0) {
      throw new Error("This student already has fees in the new year. Unassign the new year's fees first (Fees > Assign Structure), then undo the promotion.");
    }
  }

  return prisma.$transaction(async (tx) => {
    // 1. Soft-delete new enrollment
    await tx.enrollment.updateMany({
      where: {
        studentId: promotion.studentId,
        classId: promotion.toClassId,
        sectionId: promotion.toSectionId,
        academicYearId: promotion.toAcademicYearId,
        tenantId,
        status: "active",
      },
      data: {
        isDeleted: true,
        deletedAt: new Date(),
        status: "cancelled",
      },
    });

    // 2. Restore old enrollment to "active"
    await tx.enrollment.updateMany({
      where: {
        studentId: promotion.studentId,
        classId: promotion.fromClassId,
        sectionId: promotion.fromSectionId,
        academicYearId: promotion.fromAcademicYearId,
        tenantId,
        status: "promoted",
      },
      data: {
        status: "active",
        updatedAt: new Date(),
      },
    });

    // 3. Delete promotion record
    await tx.promotion.delete({ where: { id: promotionId, tenantId } });

    // 4. Log undo to history
    await tx.studentHistory.create({
      data: {
        studentId: promotion.studentId,
        tenantId,
        action: "PROMOTION_UNDONE",
        details: JSON.stringify({
          promotionId,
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
  if (!studentId || !fromSectionId || !toSectionId || !classId || !academicYearId) {
    throw new Error("studentId, fromSectionId, toSectionId, classId and academicYearId are required");
  }
  if (fromSectionId === toSectionId) {
    throw new Error("New section must be different from the current section");
  }

  // Target section must belong to the SAME school, class and academic year
  const targetSection = await prisma.section.findFirst({
    where: { id: toSectionId, tenantId, classId, academicYearId },
    select: { id: true },
  });
  if (!targetSection) {
    throw new Error("Selected section does not belong to this class and academic year");
  }

  // Student must really be active in the FROM section of this class/year
  const currentEnrollment = await prisma.enrollment.findFirst({
    where: {
      studentId, classId, sectionId: fromSectionId, academicYearId,
      tenantId, status: "active", isDeleted: false,
    },
    select: { id: true },
  });
  if (!currentEnrollment) {
    throw new Error("Student has no active enrollment in the current class/section/year");
  }

  return prisma.$transaction(async (tx) => {
    const updated = await tx.enrollment.updateMany({
      where: {
        studentId,
        classId,
        sectionId: fromSectionId,
        academicYearId,
        tenantId,
        status: "active",
        isDeleted: false,
      },
      data: {
        sectionId: toSectionId,
        updatedAt: new Date(),
      },
    });
    if (updated.count === 0) {
      throw new Error("Section change failed: enrollment not found");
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
