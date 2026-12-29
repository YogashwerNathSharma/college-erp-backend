import { cbcsRepository } from "./cbcs-curriculum.repository";

// Implementation Blueprint v1.0 §6 standard — program/credit validation,
// elective registration, and credits-earned tracking all live here.

const VALID_DEGREE_LEVELS = ["UG", "PG", "DIPLOMA", "CERT"];
const VALID_CATEGORIES = ["CORE", "MAJOR", "MINOR", "OPEN_ELECTIVE", "LAB"];
const VALID_ATTEMPT_TYPES = ["REGULAR", "BACKLOG", "IMPROVEMENT"];

export const createProgramService = async (data: any, tenantId: string) => {
  if (!data.code || !data.name || !data.degreeLevel || !data.totalSemesters || data.totalCredits === undefined) {
    throw new Error("code, name, degreeLevel, totalSemesters and totalCredits are required");
  }
  if (!VALID_DEGREE_LEVELS.includes(data.degreeLevel)) throw new Error(`degreeLevel must be one of: ${VALID_DEGREE_LEVELS.join(", ")}`);
  return cbcsRepository.createProgram(tenantId, data);
};

export const getProgramsService = (tenantId: string) => cbcsRepository.findPrograms(tenantId);

export const addCourseService = async (programId: string, data: any, tenantId: string) => {
  const program = await cbcsRepository.findProgramById(tenantId, programId);
  if (!program) throw new Error("Program not found");
  if (!data.courseCode || !data.title || !data.category || data.credits === undefined || !data.semesterNo) {
    throw new Error("courseCode, title, category, credits and semesterNo are required");
  }
  if (!VALID_CATEGORIES.includes(data.category)) throw new Error(`category must be one of: ${VALID_CATEGORIES.join(", ")}`);
  return cbcsRepository.createCourse(tenantId, programId, data);
};

export const getCoursesForProgramService = (tenantId: string, programId: string) => cbcsRepository.findCoursesForProgram(tenantId, programId);

// Elective/course registration — enforces prerequisites and blocks a
// duplicate REGULAR registration (a BACKLOG/IMPROVEMENT re-attempt of
// the same course is explicitly allowed, tracked by its own attemptType).
export const registerElectiveService = async (data: any, tenantId: string) => {
  const { studentId, courseId, academicYearId, semesterNo } = data;
  const attemptType = data.attemptType || "REGULAR";
  if (!studentId || !courseId || !academicYearId || !semesterNo) {
    throw new Error("studentId, courseId, academicYearId and semesterNo are required");
  }
  if (!VALID_ATTEMPT_TYPES.includes(attemptType)) throw new Error(`attemptType must be one of: ${VALID_ATTEMPT_TYPES.join(", ")}`);

  const student = await cbcsRepository.studentBelongsToTenant(tenantId, studentId);
  if (!student) throw new Error("Student not found for this tenant");
  const course = await cbcsRepository.findCourseById(tenantId, courseId);
  if (!course) throw new Error("Course not found for this tenant");

  if (course.prerequisites?.length) {
    const passedPrereqs = await cbcsRepository.findRegistrationsForStudent(tenantId, studentId);
    const passedCourseCodes = new Set(passedPrereqs.filter((r: any) => r.status === "PASSED").map((r: any) => r.course.courseCode));
    const missing = course.prerequisites.filter((p: string) => !passedCourseCodes.has(p));
    if (missing.length) throw new Error(`Missing prerequisite(s): ${missing.join(", ")}`);
  }

  const existing = await cbcsRepository.findRegistration(tenantId, studentId, courseId, academicYearId, attemptType);
  if (existing) throw new Error("Student is already registered for this course (same attempt type) in this academic year");

  return cbcsRepository.createRegistration(tenantId, { ...data, attemptType });
};

// "GET /credits/:studentId" per blueprint §6 — total credits earned so
// far, grouped by semester, for transcript/CGPA purposes.
export const getStudentCreditsService = async (tenantId: string, studentId: string, academicYearId?: string) => {
  const registrations = await cbcsRepository.findRegistrationsForStudent(tenantId, studentId, academicYearId);
  const totalCreditsEarned = registrations.reduce((sum: number, r: any) => sum + (r.creditsEarned || 0), 0);
  const gradedRegs = registrations.filter((r: any) => r.gradePoint !== null && r.gradePoint !== undefined);
  const sgpaByCredits = gradedRegs.reduce((sum: number, r: any) => sum + (r.gradePoint * (r.course.credits || 0)), 0);
  const totalGradedCredits = gradedRegs.reduce((sum: number, r: any) => sum + (r.course.credits || 0), 0);
  const cgpa = totalGradedCredits > 0 ? Math.round((sgpaByCredits / totalGradedCredits) * 100) / 100 : null;
  return { registrations, totalCreditsEarned, cgpa };
};

export const recordGradeService = async (registrationId: string, data: any, tenantId: string) => {
  const registration = await cbcsRepository.findRegistrationById(tenantId, registrationId);
  if (!registration) throw new Error("Registration not found");
  if (!data.gradeLetter || data.gradePoint === undefined) throw new Error("gradeLetter and gradePoint are required");
  const status = data.gradePoint >= 4 ? "PASSED" : "ATKT"; // simple pass/backlog threshold; tune per tenant later
  return cbcsRepository.updateRegistration(registrationId, {
    gradeLetter: data.gradeLetter, gradePoint: Number(data.gradePoint),
    creditsEarned: status === "PASSED" ? data.creditsEarned : 0, status,
  });
};

export const setCoPoMappingService = async (courseId: string, data: any, tenantId: string) => {
  const course = await cbcsRepository.findCourseById(tenantId, courseId);
  if (!course) throw new Error("Course not found");
  if (!data.coCode || !data.poCode || data.level === undefined) throw new Error("coCode, poCode and level are required");
  if (![1, 2, 3].includes(Number(data.level))) throw new Error("level must be 1 (Low), 2 (Medium) or 3 (High)");
  return cbcsRepository.upsertCoPoMapping(tenantId, courseId, data.coCode, data.poCode, Number(data.level));
};

export const getCoPoMappingsService = (tenantId: string, courseId: string) => cbcsRepository.findCoPoMappingsForCourse(tenantId, courseId);
