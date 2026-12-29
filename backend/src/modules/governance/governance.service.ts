import { governanceRepository } from "./governance.repository";

// Implementation Blueprint v1.0 §6 standard — hierarchy validation and
// resolution-body validation live here.

const VALID_BODY_TYPES = ["BOS", "ACADEMIC_COUNCIL", "SENATE", "SYNDICATE"];

export const createCampusService = async (data: any, tenantId: string) => {
  if (!data.name) throw new Error("name is required");
  return governanceRepository.createCampus(tenantId, data);
};

export const getCampusesService = (tenantId: string) => governanceRepository.findCampuses(tenantId);

export const createFacultyService = async (data: any, tenantId: string) => {
  if (!data.name) throw new Error("name is required");
  if (data.campusId) {
    const campus = await governanceRepository.findCampusById(tenantId, data.campusId);
    if (!campus) throw new Error("Campus not found for this tenant");
  }
  return governanceRepository.createFaculty(tenantId, data);
};

export const getFacultiesService = (tenantId: string, campusId?: string) => governanceRepository.findFaculties(tenantId, campusId);

export const createResolutionService = async (data: any, tenantId: string) => {
  if (!data.bodyType || !data.meetingNo || !data.meetingDate || !data.title) {
    throw new Error("bodyType, meetingNo, meetingDate and title are required");
  }
  if (!VALID_BODY_TYPES.includes(data.bodyType)) throw new Error(`bodyType must be one of: ${VALID_BODY_TYPES.join(", ")}`);
  return governanceRepository.createResolution(tenantId, data);
};

export const getResolutionsService = (tenantId: string, bodyType?: string) => governanceRepository.findResolutions(tenantId, bodyType);

export const assignDepartmentToFacultyService = async (departmentGroupId: string, facultyId: string | null, tenantId: string) => {
  const dept = await governanceRepository.departmentGroupBelongsToTenant(tenantId, departmentGroupId);
  if (!dept) throw new Error("Department not found for this tenant");
  if (facultyId) {
    const faculty = await governanceRepository.findFacultyById(tenantId, facultyId);
    if (!faculty) throw new Error("Faculty not found for this tenant");
  }
  return governanceRepository.assignDepartmentToFaculty(tenantId, departmentGroupId, facultyId);
};
