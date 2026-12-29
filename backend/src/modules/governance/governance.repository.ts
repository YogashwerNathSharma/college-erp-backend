import prisma from "../../utils/prisma";

// ONLY file in this module allowed to import Prisma (Implementation
// Blueprint v1.0 §6 standard). `prisma.campus.*` is the pre-existing
// model reused as-is — no schema duplication.

export const governanceRepository = {
  createCampus: (tenantId: string, data: any) =>
    prisma.campus.create({
      data: { tenantId, name: data.name, code: data.code || null, address: data.address || null, location: data.location || null, capacity: data.capacity ? Number(data.capacity) : null },
    }),

  findCampuses: (tenantId: string) =>
    prisma.campus.findMany({ where: { tenantId }, orderBy: { name: "asc" } }),

  findCampusById: (tenantId: string, id: string) =>
    prisma.campus.findFirst({ where: { id, tenantId } }),

  createFaculty: (tenantId: string, data: any) =>
    prisma.universityFaculty.create({ data: { tenantId, campusId: data.campusId || null, name: data.name, code: data.code || null } }),

  findFaculties: (tenantId: string, campusId?: string) =>
    prisma.universityFaculty.findMany({ where: { tenantId, isDeleted: false, ...(campusId && { campusId }) }, orderBy: { name: "asc" } }),

  findFacultyById: (tenantId: string, id: string) =>
    prisma.universityFaculty.findFirst({ where: { id, tenantId, isDeleted: false } }),

  createResolution: (tenantId: string, data: any) =>
    prisma.governanceResolution.create({
      data: {
        tenantId, bodyType: data.bodyType, meetingNo: data.meetingNo, meetingDate: new Date(data.meetingDate),
        title: data.title, summary: data.summary || null, documentUrl: data.documentUrl || null,
      },
    }),

  findResolutions: (tenantId: string, bodyType?: string) =>
    prisma.governanceResolution.findMany({ where: { tenantId, isDeleted: false, ...(bodyType && { bodyType }) }, orderBy: { meetingDate: "desc" } }),

  // Links an existing DepartmentGroup under a Faculty — department-group
  // itself is never duplicated, only its optional facultyId is set.
  assignDepartmentToFaculty: (tenantId: string, departmentGroupId: string, facultyId: string | null) =>
    prisma.departmentGroup.updateMany({ where: { id: departmentGroupId, tenantId }, data: { facultyId } }),

  departmentGroupBelongsToTenant: (tenantId: string, id: string) =>
    prisma.departmentGroup.findFirst({ where: { id, tenantId, isDeleted: false } }),
};
