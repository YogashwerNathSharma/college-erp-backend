import { lmsRepository } from "./lms.repository";
// Overdue-fee LMS auto-lock (Implementation Blueprint v1.0 §2.2). This is
// the ONLY coupling between LMS and fee-emi — a read-only check. A
// student with no FeeEmiPlan (i.e. every School/College/University
// student, and any Coaching student not on an EMI plan) is NEVER locked,
// so this changes nothing for anyone outside this exact feature.
import { isStudentFeeLockedService } from "../fee-emi/fee-emi.service";

// Implementation Blueprint v1.0 §6 standard — business rules live here,
// never in the controller, and this never imports Prisma directly.

const VALID_ACCESS_MODES = ["LIVE", "RECORDED", "HYBRID"];
const VALID_LECTURE_TYPES = ["LIVE", "VOD", "DPP", "PDF_NOTE"];

export const createCourseService = async (data: any, tenantId: string) => {
  if (!data.title) throw new Error("title is required");
  if (data.accessMode && !VALID_ACCESS_MODES.includes(data.accessMode)) {
    throw new Error(`Invalid accessMode. Must be one of: ${VALID_ACCESS_MODES.join(", ")}`);
  }
  return lmsRepository.createCourse(tenantId, data);
};

export const getCoursesService = (tenantId: string) => lmsRepository.findCourses(tenantId);

export const addLectureService = async (courseId: string, data: any, tenantId: string) => {
  const course = await lmsRepository.findCourseById(tenantId, courseId);
  if (!course) throw new Error("Course not found");
  if (!data.title || !data.type) throw new Error("title and type are required");
  if (!VALID_LECTURE_TYPES.includes(data.type)) {
    throw new Error(`Invalid type. Must be one of: ${VALID_LECTURE_TYPES.join(", ")}`);
  }
  return lmsRepository.createLecture(tenantId, courseId, data);
};

export const recordProgressService = async (lectureId: string, data: any, tenantId: string) => {
  const lecture = await lmsRepository.findLectureById(tenantId, lectureId);
  if (!lecture) throw new Error("Lecture not found");
  if (!data.studentId) throw new Error("studentId is required");
  const student = await lmsRepository.studentBelongsToTenant(tenantId, data.studentId);
  if (!student) throw new Error("Student not found for this tenant");

  // Overdue-fee auto-lock — fails OPEN (allows access) if the check
  // itself errors, so an unrelated fee-emi problem can never break LMS.
  try {
    if (await isStudentFeeLockedService(tenantId, data.studentId)) {
      throw new Error("Access locked: an EMI installment is overdue. Please clear the pending fee to resume.");
    }
  } catch (err: any) {
    if (err.message?.startsWith("Access locked")) throw err;
    console.error("[LMS] fee-lock check failed, failing open:", err.message);
  }

  const watchedSec = Number(data.watchedSec) || 0;
  const completed = !!data.completed || (lecture.durationSec != null && watchedSec >= lecture.durationSec * 0.9);
  return lmsRepository.upsertProgress(tenantId, lectureId, data.studentId, watchedSec, completed);
};

export const askDoubtService = async (lectureId: string, data: any, tenantId: string) => {
  const lecture = await lmsRepository.findLectureById(tenantId, lectureId);
  if (!lecture) throw new Error("Lecture not found");
  if (!data.studentId || !data.question) throw new Error("studentId and question are required");
  const student = await lmsRepository.studentBelongsToTenant(tenantId, data.studentId);
  if (!student) throw new Error("Student not found for this tenant");
  return lmsRepository.createDoubt(tenantId, lectureId, data.studentId, data.question);
};

export const getDoubtsService = (tenantId: string, lectureId?: string, status?: string) =>
  lmsRepository.findDoubts(tenantId, lectureId, status);

export const answerDoubtService = async (doubtId: string, answer: string, answererId: string, tenantId: string) => {
  const doubt = await lmsRepository.findDoubtById(tenantId, doubtId);
  if (!doubt) throw new Error("Doubt not found");
  if (!answer) throw new Error("answer is required");
  return lmsRepository.answerDoubt(doubtId, answer, answererId);
};
