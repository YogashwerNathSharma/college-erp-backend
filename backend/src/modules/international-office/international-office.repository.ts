import prisma from "../../utils/prisma";

// ONLY file in this module allowed to import Prisma (Implementation
// Blueprint v1.0 §6 standard).

export const internationalOfficeRepository = {
  createInternationalStudent: (tenantId: string, data: any) =>
    prisma.internationalStudent.create({
      data: {
        tenantId, studentId: data.studentId, passportNumber: data.passportNumber, nationality: data.nationality,
        visaType: data.visaType || null, visaExpiryDate: data.visaExpiryDate ? new Date(data.visaExpiryDate) : null,
        frroRegistrationNumber: data.frroRegistrationNumber || null,
      },
    }),

  findInternationalStudents: (tenantId: string, frroStatus?: string) =>
    prisma.internationalStudent.findMany({ where: { tenantId, isDeleted: false, ...(frroStatus && { frroStatus }) }, orderBy: { createdAt: "desc" } }),

  findInternationalStudentById: (tenantId: string, id: string) =>
    prisma.internationalStudent.findFirst({ where: { id, tenantId, isDeleted: false } }),

  findInternationalStudentByStudentId: (tenantId: string, studentId: string) =>
    prisma.internationalStudent.findFirst({ where: { tenantId, studentId, isDeleted: false } }),

  updateInternationalStudent: (id: string, data: any) => prisma.internationalStudent.update({ where: { id }, data }),

  createProgram: (tenantId: string, data: any) =>
    prisma.exchangeProgram.create({
      data: {
        tenantId, partnerUniversity: data.partnerUniversity, country: data.country, programName: data.programName,
        startDate: new Date(data.startDate), endDate: new Date(data.endDate), seatsAvailable: Number(data.seatsAvailable) || 0,
      },
    }),

  findPrograms: (tenantId: string, status?: string) =>
    prisma.exchangeProgram.findMany({ where: { tenantId, isDeleted: false, ...(status && { status }) }, orderBy: { startDate: "asc" } }),

  findProgramById: (tenantId: string, id: string) => prisma.exchangeProgram.findFirst({ where: { id, tenantId, isDeleted: false } }),

  updateProgram: (id: string, data: any) => prisma.exchangeProgram.update({ where: { id }, data }),

  createApplication: (tenantId: string, data: any) =>
    prisma.exchangeApplication.create({
      data: { tenantId, programId: data.programId, studentId: data.studentId, internationalStudentId: data.internationalStudentId || null },
    }),

  findApplications: (tenantId: string, filters: { programId?: string; studentId?: string; status?: string } = {}) =>
    prisma.exchangeApplication.findMany({ where: { tenantId, ...filters }, orderBy: { appliedAt: "desc" } }),

  findApplicationById: (tenantId: string, id: string) => prisma.exchangeApplication.findFirst({ where: { id, tenantId } }),

  countSelectedForProgram: (tenantId: string, programId: string) =>
    prisma.exchangeApplication.count({ where: { tenantId, programId, status: "SELECTED" } }),

  updateApplication: (id: string, data: any) => prisma.exchangeApplication.update({ where: { id }, data }),

  studentBelongsToTenant: (tenantId: string, studentId: string) => prisma.student.findFirst({ where: { id: studentId, tenantId } }),
};
