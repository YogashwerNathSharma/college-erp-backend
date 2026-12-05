import prisma from "../../utils/prisma";

//////////////////////////////////////////////////////
// Teacher's view of fee due/paid for the students in ONE section.
// Read-only: no edit/collect capability here (that stays in /api/fees).
//////////////////////////////////////////////////////

export type FeeRowStatus = "PAID" | "PARTIAL" | "DUE" | "NOT_ASSIGNED";

export interface StudentFeeSummaryRow {
  enrollmentId: string;
  studentId: string;
  name: string;
  rollNumber: string | null;
  admissionNo: string | null;
  photoUrl: string | null;
  parentPhone: string | null;
  totalFee: number;
  paidAmount: number;
  dueAmount: number;
  status: FeeRowStatus;
}

export interface SectionFeesSummary {
  students: StudentFeeSummaryRow[];
  totals: {
    totalStudents: number;
    totalFee: number;
    totalPaid: number;
    totalDue: number;
    defaultersCount: number;
  };
}

export const getSectionFeesSummary = async (
  sectionId: string,
  tenantId: string,
  academicYearId?: string
): Promise<SectionFeesSummary> => {
  const enrollments = await prisma.enrollment.findMany({
    where: {
      sectionId,
      tenantId,
      isDeleted: false,
      status: "active",
      ...(academicYearId ? { academicYearId } : {}),
    },
    include: {
      student: {
        select: { id: true, firstName: true, lastName: true, admissionNo: true, photoUrl: true, fatherPhone: true, guardianPhone: true, motherPhone: true },
      },
    },
    orderBy: { rollNumber: "asc" },
  });

  const enrollmentIds = enrollments.map((e) => e.id);

  type FeeAggRow = {
    enrollmentId: string;
    _sum: { netAmount: number | null; paidAmount: number | null; balanceAmount: number | null };
  };

  const feeAgg: FeeAggRow[] = enrollmentIds.length
    ? await prisma.studentFee.groupBy({
        by: ["enrollmentId"],
        where: { enrollmentId: { in: enrollmentIds }, tenantId, isDeleted: false },
        _sum: { netAmount: true, paidAmount: true, balanceAmount: true },
      })
    : [];

  const feeMap = new Map<string, FeeAggRow>(feeAgg.map((f) => [f.enrollmentId, f]));

  const students: StudentFeeSummaryRow[] = enrollments.map((e) => {
    const agg = feeMap.get(e.id);
    const totalFee = agg?._sum?.netAmount || 0;
    const paidAmount = agg?._sum?.paidAmount || 0;
    const dueAmount = agg ? Math.max(0, agg._sum?.balanceAmount || 0) : 0;

    const fn = e.student.firstName ?? "";
    const ln = e.student.lastName ?? "";
    const name = fn.toLowerCase() === ln.toLowerCase() ? fn : `${fn} ${ln}`.trim();

    let status: FeeRowStatus = "NOT_ASSIGNED";
    if (agg) {
      status = dueAmount <= 0 ? "PAID" : paidAmount > 0 ? "PARTIAL" : "DUE";
    }

    return {
      enrollmentId: e.id,
      studentId: e.studentId,
      name: name || "Unknown",
      rollNumber: e.rollNumber || null,
      admissionNo: e.student.admissionNo || null,
      photoUrl: e.student.photoUrl || null,
      parentPhone: e.student.fatherPhone || e.student.guardianPhone || e.student.motherPhone || null,
      totalFee,
      paidAmount,
      dueAmount,
      status,
    };
  });

  const totals = students.reduce(
    (acc, s) => {
      acc.totalFee += s.totalFee;
      acc.totalPaid += s.paidAmount;
      acc.totalDue += s.dueAmount;
      if (s.dueAmount > 0) acc.defaultersCount += 1;
      return acc;
    },
    { totalFee: 0, totalPaid: 0, totalDue: 0, defaultersCount: 0 }
  );

  return { students, totals: { ...totals, totalStudents: students.length } };
};
