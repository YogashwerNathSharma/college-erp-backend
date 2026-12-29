import { meritRepository } from "./merit-admissions.repository";

// Implementation Blueprint v1.0 §6 standard — merit-list ranking,
// seat-matrix validation, and counseling allotment all live here.

const VALID_CATEGORIES = ["GENERAL", "OBC", "SC", "ST", "EWS", "OTHER"];

export const createApplicationService = async (data: any, tenantId: string) => {
  if (!data.applicantName || !data.phone || !data.programCode || data.entranceScore === undefined) {
    throw new Error("applicantName, phone, programCode and entranceScore are required");
  }
  if (data.category && !VALID_CATEGORIES.includes(data.category)) {
    throw new Error(`category must be one of: ${VALID_CATEGORIES.join(", ")}`);
  }
  return meritRepository.createApplication(tenantId, data);
};

export const getApplicationsService = (tenantId: string, filters: any) => meritRepository.findApplications(tenantId, filters);

// Ranks every APPLIED/MERIT_LISTED application within one
// programCode+category by entranceScore (highest first) and stamps
// meritRank 1..N, flipping status to MERIT_LISTED.
export const generateMeritListService = async (data: { programCode: string; category: string }, tenantId: string) => {
  const { programCode, category } = data;
  if (!programCode || !category) throw new Error("programCode and category are required");
  const applications = await meritRepository.findForMeritList(tenantId, programCode, category);
  if (applications.length === 0) return { ranked: 0 };

  const rankMap: Record<string, number> = {};
  applications.forEach((app, idx) => { rankMap[app.id] = idx + 1; });
  await meritRepository.bulkSetRankAndStatus(applications.map((a) => a.id), rankMap);
  return { ranked: applications.length, topScore: applications[0].entranceScore };
};

export const setSeatMatrixService = async (data: any, tenantId: string) => {
  const { programCode, academicYearId, category, totalSeats } = data;
  if (!programCode || !academicYearId || totalSeats === undefined) {
    throw new Error("programCode, academicYearId and totalSeats are required");
  }
  if (category && !VALID_CATEGORIES.includes(category)) throw new Error(`category must be one of: ${VALID_CATEGORIES.join(", ")}`);
  return meritRepository.upsertSeatMatrix(tenantId, programCode, academicYearId, category || "GENERAL", Number(totalSeats));
};

export const getSeatMatrixService = (tenantId: string, programCode?: string, academicYearId?: string) =>
  meritRepository.findSeatMatrix(tenantId, programCode, academicYearId);

// Counseling allotment: admits ONE applicant into a specific
// programCode+category seat, IF a seat is still available (filledSeats
// < totalSeats). Opens the counseling round record on first use.
export const allotSeatService = async (data: { applicationId: string; academicYearId: string; roundNo?: number }, tenantId: string) => {
  const { applicationId, academicYearId } = data;
  const roundNo = data.roundNo || 1;
  if (!applicationId || !academicYearId) throw new Error("applicationId and academicYearId are required");

  const application = await meritRepository.findApplicationById(tenantId, applicationId);
  if (!application) throw new Error("Application not found");
  if (application.status === "ALLOTTED") throw new Error("This applicant is already allotted a seat");
  if (application.status === "REJECTED" || application.status === "WITHDRAWN") throw new Error(`Cannot allot — application is ${application.status}`);

  const seatEntry = await meritRepository.findSeatMatrixEntry(tenantId, application.programCode, academicYearId, application.category);
  if (!seatEntry) throw new Error(`No seat matrix defined for ${application.programCode} / ${application.category}`);
  if (seatEntry.filledSeats >= seatEntry.totalSeats) throw new Error(`No seats left in ${application.programCode} / ${application.category}`);

  let round = await meritRepository.findRound(tenantId, application.programCode, roundNo);
  if (!round) round = await meritRepository.createRound(tenantId, application.programCode, roundNo);

  await meritRepository.incrementFilledSeats(seatEntry.id);
  return meritRepository.updateApplication(applicationId, { status: "ALLOTTED", allottedAt: new Date() });
};

// Links an ALLOTTED application to the actual Student record once
// they're admitted through the existing students/admission module.
export const linkApplicationToStudentService = async (applicationId: string, studentId: string, tenantId: string) => {
  const application = await meritRepository.findApplicationById(tenantId, applicationId);
  if (!application) throw new Error("Application not found");
  if (application.status !== "ALLOTTED") throw new Error("Only an ALLOTTED application can be linked to a student");
  const student = await meritRepository.studentBelongsToTenant(tenantId, studentId);
  if (!student) throw new Error("Student not found for this tenant");
  return meritRepository.updateApplication(applicationId, { convertedStudentId: studentId });
};
