import { internationalOfficeRepository } from "./international-office.repository";

// Implementation Blueprint v1.0 §6 standard.

const VALID_FRRO_STATUSES = ["PENDING", "REGISTERED", "EXPIRED"];

export const createInternationalStudentService = async (data: any, tenantId: string) => {
  if (!data.studentId || !data.passportNumber || !data.nationality) throw new Error("studentId, passportNumber, and nationality are required");
  const student = await internationalOfficeRepository.studentBelongsToTenant(tenantId, data.studentId);
  if (!student) throw new Error("Student not found");
  const existing = await internationalOfficeRepository.findInternationalStudentByStudentId(tenantId, data.studentId);
  if (existing) throw new Error("This student already has an international student record");
  return internationalOfficeRepository.createInternationalStudent(tenantId, data);
};

export const getInternationalStudentsService = (tenantId: string, frroStatus?: string) =>
  internationalOfficeRepository.findInternationalStudents(tenantId, frroStatus);

export const updateFrroService = async (id: string, data: any, tenantId: string) => {
  const record = await internationalOfficeRepository.findInternationalStudentById(tenantId, id);
  if (!record) throw new Error("International student record not found");
  if (!data.frroStatus || !VALID_FRRO_STATUSES.includes(data.frroStatus)) throw new Error(`frroStatus must be one of: ${VALID_FRRO_STATUSES.join(", ")}`);
  return internationalOfficeRepository.updateInternationalStudent(id, {
    frroStatus: data.frroStatus,
    ...(data.frroRegistrationNumber !== undefined && { frroRegistrationNumber: data.frroRegistrationNumber }),
    ...(data.visaExpiryDate && { visaExpiryDate: new Date(data.visaExpiryDate) }),
  });
};

export const createProgramService = async (data: any, tenantId: string) => {
  if (!data.partnerUniversity || !data.country || !data.programName || !data.startDate || !data.endDate) {
    throw new Error("partnerUniversity, country, programName, startDate, and endDate are required");
  }
  return internationalOfficeRepository.createProgram(tenantId, data);
};

export const getProgramsService = (tenantId: string, status?: string) => internationalOfficeRepository.findPrograms(tenantId, status);

export const closeProgramService = async (id: string, tenantId: string) => {
  const program = await internationalOfficeRepository.findProgramById(tenantId, id);
  if (!program) throw new Error("Exchange program not found");
  return internationalOfficeRepository.updateProgram(id, { status: "CLOSED" });
};

export const applyToProgramService = async (data: any, tenantId: string) => {
  if (!data.programId || !data.studentId) throw new Error("programId and studentId are required");
  const program = await internationalOfficeRepository.findProgramById(tenantId, data.programId);
  if (!program) throw new Error("Exchange program not found");
  if (program.status !== "ACTIVE") throw new Error(`Program is "${program.status}", not accepting applications`);
  const student = await internationalOfficeRepository.studentBelongsToTenant(tenantId, data.studentId);
  if (!student) throw new Error("Student not found");
  return internationalOfficeRepository.createApplication(tenantId, data);
};

export const getApplicationsService = (tenantId: string, programId?: string, studentId?: string, status?: string) =>
  internationalOfficeRepository.findApplications(tenantId, { ...(programId && { programId }), ...(studentId && { studentId }), ...(status && { status }) });

// Selecting is seat-checked against the program's seatsAvailable — a
// program can never end up over-selected.
export const selectApplicationService = async (id: string, tenantId: string) => {
  const application = await internationalOfficeRepository.findApplicationById(tenantId, id);
  if (!application) throw new Error("Application not found");
  if (application.status !== "APPLIED") throw new Error(`Application is already "${application.status}"`);
  const program = await internationalOfficeRepository.findProgramById(tenantId, application.programId);
  if (!program) throw new Error("Exchange program not found");
  const selectedCount = await internationalOfficeRepository.countSelectedForProgram(tenantId, application.programId);
  if (selectedCount >= program.seatsAvailable) throw new Error("No seats remaining in this exchange program");
  return internationalOfficeRepository.updateApplication(id, { status: "SELECTED" });
};

export const rejectApplicationService = async (id: string, tenantId: string) => {
  const application = await internationalOfficeRepository.findApplicationById(tenantId, id);
  if (!application) throw new Error("Application not found");
  if (application.status !== "APPLIED") throw new Error(`Application is already "${application.status}"`);
  return internationalOfficeRepository.updateApplication(id, { status: "REJECTED" });
};

export const completeApplicationService = async (id: string, tenantId: string) => {
  const application = await internationalOfficeRepository.findApplicationById(tenantId, id);
  if (!application) throw new Error("Application not found");
  if (application.status !== "SELECTED") throw new Error("Application must be SELECTED before it can be completed");
  return internationalOfficeRepository.updateApplication(id, { status: "COMPLETED" });
};
