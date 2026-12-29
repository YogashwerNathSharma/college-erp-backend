import prisma from "../../utils/prisma";
export const getEnrollments = async (user: any, academicYearId?: string) => {
  const where: any = {
    tenantId: user.tenantId,
    isDeleted: false,
  };
  // Scope by academic year when provided
  if (academicYearId) where.academicYearId = academicYearId;

  return await prisma.enrollment.findMany({
    where,
    include: {
      student: true,
      class: true,
      section: true,
      academicYear: { select: { id: true, name: true } },
    },
  });
};
export const createEnrollment = async (body: any, user: any) => {
  const { studentId, classId, sectionId, academicYearId } = body;
  const tenantId = user?.tenantId;

  if (!studentId || !classId || !sectionId || !academicYearId || !tenantId) {
    throw new Error("All fields are required");
  }

  /////////////////////////
  // FETCH DATA
  /////////////////////////
  const [student, classData, section, year] = await Promise.all([
    prisma.student.findFirst({
      where: { id: studentId, tenantId, isDeleted: false },
    }),

    prisma.class.findFirst({
      where: { id: classId, tenantId },
    }),

    prisma.section.findFirst({
      where: {
        id: sectionId,
        classId,
        academicYearId,
        tenantId,
      },
    }),

    prisma.academicYear.findFirst({
      where: { id: academicYearId, tenantId },
    }),
  ]);

  /////////////////////////
  // DEBUG LOGS 🔥
  /////////////////////////
  console.log("===== DEBUG START =====");
  // (debug logging that dumped studentId/classId/tenantId + full student/
  // class/section records on every call removed — PII/internal-id noise
  // in production logs, not gated behind any debug flag)

  /////////////////////////
  // VALIDATION WITH CLEAR ERRORS
  /////////////////////////
  if (!student) throw new Error("❌ Student not found / deleted / tenant mismatch");

  if (!classData) throw new Error("❌ Class not found / tenant mismatch");

  if (!section)
    throw new Error(
      "❌ Section invalid → check classId + academicYearId + tenantId match"
    );

  if (!year) throw new Error("❌ Academic year not found");

  /////////////////////////
  // DUPLICATE CHECK
  /////////////////////////
  const existing = await prisma.enrollment.findFirst({
    where: {
      studentId,
      academicYearId,
      tenantId,
    },
  });

  if (existing) {
    throw new Error("❌ Student already enrolled in this academic year");
  }

  /////////////////////////
  // FEE STRUCTURE CHECK
  /////////////////////////
  const feeStructure = await prisma.feeStructure.findFirst({
    where: {
      classId,
      academicYearId,
      tenantId,
      isDeleted: false,
    },
  });

  if (!feeStructure) {
    throw new Error(
      "❌ Fee structure not found → check classId + academicYearId + tenantId"
    );
  }

  /////////////////////////
  // TRANSACTION
  /////////////////////////
  try {
    return await prisma.$transaction(async (tx) => {
      const enrollment = await tx.enrollment.create({
        data: {
          student: { connect: { id: studentId } },
          class: { connect: { id: classId } },
          section: { connect: { id: sectionId } },
          academicYear: { connect: { id: academicYearId } },
          tenant: { connect: { id: tenantId } },
        },
      });

      const totalAmount = Number(feeStructure.totalAmount);

      const studentFee = await tx.studentFee.create({
        data: {
          tenantId,

          enrollmentId: enrollment.id,
          feeStructureId: feeStructure.id,

          totalAmount,
          netAmount: totalAmount,

          paidAmount: 0,
          balanceAmount: totalAmount,

          installmentNo: 1,

          status: "PENDING",
          dueDate: new Date(),
        }
      });

      return { enrollment, studentFee };
    });
  } catch (err: any) {
    // A concurrent duplicate-enrollment request can lose the race against
    // the pre-check above and hit the @@unique([studentId, academicYearId])
    // constraint here instead — translate that into the same friendly
    // message instead of a raw Prisma P2002 error.
    if (err?.code === "P2002") throw new Error("❌ Student already enrolled in this academic year");
    throw err;
  }
};


/////////////////////////
// COUNT ENROLLMENTS BY CLASS
/////////////////////////
export const getEnrollmentCountByClass = async (classId: string, tenantId: string, academicYearId?: string) => {
  const count = await prisma.enrollment.count({
    where: {
      classId,
      tenantId,
      status: "active",
      isDeleted: false,
      ...(academicYearId && { academicYearId }),
    },
  });
  return count;
};
