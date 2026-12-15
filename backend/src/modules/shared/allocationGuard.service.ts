import prisma from "../../config/prisma";

export const claimAllocationGuard = async (tx: any, tenantId: string, studentId: string, academicYearId: string, allocationType: "TRANSPORT" | "HOSTEL") => {
  try {
    await tx.allocationGuard.create({ data: { tenantId, studentId, academicYearId, allocationType } });
  } catch (error: any) {
    if (error?.code === "P2002" || error?.code === 11000) {
      throw new Error(allocationType === "TRANSPORT"
        ? "Student already has an active transport assignment in this academic year"
        : "Student already has an active hostel allocation in this academic year");
    }
    throw error;
  }
};

export const releaseAllocationGuard = async (tx: any, tenantId: string, studentId: string, academicYearId: string, allocationType: "TRANSPORT" | "HOSTEL") => {
  await tx.allocationGuard.deleteMany({ where: { tenantId, studentId, academicYearId, allocationType } });
};
