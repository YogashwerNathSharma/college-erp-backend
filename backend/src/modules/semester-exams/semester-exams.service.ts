import { semesterExamsRepository } from "./semester-exams.repository";
// Attendance Eligibility Gate (Implementation Blueprint v1.0 §2.3,
// College/University only — per explicit user confirmation 28 Dec
// 2026). Read-only check; a School student (this module's own gate is
// never even registered for School) always has no record and is never
// blocked.
import { isStudentEligibleService } from "../attendance-eligibility/attendance-eligibility.service";

// Implementation Blueprint v1.0 §6 standard — grade conversion, SGPA/CGPA
// math, and ATKT/backlog detection all live here.

// Simple 10-point grade scale — tune per tenant later if needed.
const gradeFor = (percent: number): { letter: string; point: number } => {
  if (percent >= 90) return { letter: "O", point: 10 };
  if (percent >= 80) return { letter: "A+", point: 9 };
  if (percent >= 70) return { letter: "A", point: 8 };
  if (percent >= 60) return { letter: "B+", point: 7 };
  if (percent >= 50) return { letter: "B", point: 6 };
  if (percent >= 40) return { letter: "C", point: 5 };
  return { letter: "F", point: 0 };
};
const PASS_PERCENT = 40;

export const createSessionService = async (data: any, tenantId: string) => {
  if (!data.academicYearId || !data.semesterNo || !data.examName || !data.startDate || !data.endDate) {
    throw new Error("academicYearId, semesterNo, examName, startDate and endDate are required");
  }
  return semesterExamsRepository.createSession(tenantId, data);
};

export const getSessionsService = (tenantId: string) => semesterExamsRepository.findSessions(tenantId);

// "POST /marks-bulk" per blueprint §6 — array of per-student-per-course
// component marks; computes totalMarks for each row as it's saved.
export const enterMarksBulkService = async (examSessionId: string, rows: any[], tenantId: string) => {
  const session = await semesterExamsRepository.findSessionById(tenantId, examSessionId);
  if (!session) throw new Error("Exam session not found");
  if (!Array.isArray(rows) || rows.length === 0) throw new Error("rows must be a non-empty array");

  const results = [];
  for (const row of rows) {
    if (!row.studentId || !row.courseId) continue;
    const student = await semesterExamsRepository.studentBelongsToTenant(tenantId, row.studentId);
    if (!student) continue; // skip silently — cross-tenant guess never processed
    const course = await semesterExamsRepository.courseById(tenantId, row.courseId);
    if (!course) continue;

    const components = [row.ciaMarks, row.midSemMarks, row.practicalMarks, row.vivaMarks, row.externalMarks].map((v) => Number(v) || 0);
    const totalMarks = components.reduce((s, v) => s + v, 0);

    const entry = await semesterExamsRepository.upsertMarksEntry(tenantId, examSessionId, row.studentId, row.courseId, {
      ciaMarks: row.ciaMarks ?? null, midSemMarks: row.midSemMarks ?? null, practicalMarks: row.practicalMarks ?? null,
      vivaMarks: row.vivaMarks ?? null, externalMarks: row.externalMarks ?? null,
      totalMarks, maxMarks: row.maxMarks !== undefined ? Number(row.maxMarks) : 100, status: "ENTERED",
    });
    results.push(entry);
  }
  return { entered: results.length, entries: results };
};

// "POST /compute-sgpa" per blueprint §6 — converts each entered mark to a
// grade, writes it back onto the matching StudentCourseRegistration
// (REGULAR attempt), and returns the SGPA for that student+semester.
export const computeSgpaService = async (data: { studentId: string; academicYearId: string; semesterNo: number }, tenantId: string) => {
  const { studentId, academicYearId, semesterNo } = data;
  if (!studentId || !academicYearId || !semesterNo) throw new Error("studentId, academicYearId and semesterNo are required");

  const registrations = await semesterExamsRepository.findRegistrationsForStudentSemester(tenantId, studentId, academicYearId, semesterNo);
  if (registrations.length === 0) throw new Error("No course registrations found for this student/semester");

  let totalGradePoints = 0, totalCredits = 0;
  // Uses whatever is already graded on StudentCourseRegistration
  // (written by gradeMarksEntryService) — a course with no grade yet
  // simply doesn't count towards SGPA until it's graded.
  for (const reg of registrations) {
    if (reg.gradePoint !== null && reg.gradePoint !== undefined) {
      totalGradePoints += reg.gradePoint * (reg.course?.credits || 0);
      totalCredits += reg.course?.credits || 0;
      continue;
    }
  }

  const sgpa = totalCredits > 0 ? Math.round((totalGradePoints / totalCredits) * 100) / 100 : null;
  return { studentId, semesterNo, sgpa, totalCredits, registrations };
};

// Grades ONE marks entry directly — the practical path an admin uses:
// enter marks (marks-bulk), then grade each entry, which updates the
// matching StudentCourseRegistration so compute-sgpa has data to use.
export const gradeMarksEntryService = async (marksEntryId: string, tenantId: string) => {
  const entry = await semesterExamsRepository.findMarksEntryById(tenantId, marksEntryId);
  if (!entry) throw new Error("Marks entry not found");
  if (entry.totalMarks === null || entry.totalMarks === undefined) throw new Error("This entry has no marks recorded yet");

  const percent = (entry.totalMarks / entry.maxMarks) * 100;
  const { letter, point } = gradeFor(percent);
  const passed = percent >= PASS_PERCENT;

  const session = await semesterExamsRepository.findSessionById(tenantId, entry.examSessionId);
  const registration = session
    ? await semesterExamsRepository.findRegistration(tenantId, entry.studentId, entry.courseId, session.academicYearId)
    : null;
  if (registration) {
    const course = await semesterExamsRepository.courseById(tenantId, entry.courseId);
    await semesterExamsRepository.updateRegistration(registration.id, {
      gradeLetter: letter, gradePoint: point,
      creditsEarned: passed ? (course?.credits || 0) : 0,
      status: passed ? "PASSED" : "ATKT",
    });
  }

  return { marksEntryId, percent: Math.round(percent * 100) / 100, gradeLetter: letter, gradePoint: point, passed };
};

export const getBacklogsService = (tenantId: string, studentId: string) => semesterExamsRepository.findBacklogs(tenantId, studentId);

export const requestRevaluationService = async (marksEntryId: string, tenantId: string) => {
  const entry = await semesterExamsRepository.findMarksEntryById(tenantId, marksEntryId);
  if (!entry) throw new Error("Marks entry not found");
  if (entry.totalMarks === null) throw new Error("No marks recorded yet to revaluate");
  await semesterExamsRepository.upsertMarksEntry(tenantId, entry.examSessionId, entry.studentId, entry.courseId, { status: "REVALUATION_REQUESTED" });
  return semesterExamsRepository.createRevaluation(tenantId, marksEntryId, entry.studentId, entry.totalMarks);
};

export const resolveRevaluationService = async (revaluationId: string, data: { revisedTotal?: number; status: string }, tenantId: string) => {
  const revaluation = await semesterExamsRepository.findRevaluationById(tenantId, revaluationId);
  if (!revaluation) throw new Error("Revaluation request not found");
  const updated = await semesterExamsRepository.updateRevaluation(revaluationId, {
    status: data.status, revisedTotal: data.revisedTotal ?? null, resolvedAt: new Date(),
  });
  if (data.status === "COMPLETED" && data.revisedTotal !== undefined) {
    const entry = await semesterExamsRepository.findMarksEntryById(tenantId, revaluation.marksEntryId);
    if (entry) {
      await semesterExamsRepository.upsertMarksEntry(tenantId, entry.examSessionId, entry.studentId, entry.courseId, {
        totalMarks: data.revisedTotal, status: "REVALUATED",
      });
    }
  }
  return updated;
};

// "GET /hall-ticket/:studentId" per blueprint §6 — the student's
// registered courses for the session's academic year + semester, as the
// data a printable/QR hall ticket needs. No separate eligibility
// check here (that's the "Attendance Eligibility Gate" item, not built
// yet) — this just returns the registration list.
export const getHallTicketService = async (studentId: string, academicYearId: string, semesterNo: number, tenantId: string) => {
  const student = await semesterExamsRepository.studentBelongsToTenant(tenantId, studentId);
  if (!student) throw new Error("Student not found for this tenant");

  // Attendance eligibility gate — fails OPEN (never blocks) if the check
  // itself errors, so an unrelated problem there can never break the
  // hall ticket. Only blocks when a record EXISTS and says ineligible.
  try {
    const eligible = await isStudentEligibleService(tenantId, studentId, academicYearId, semesterNo);
    if (!eligible) throw new Error("DEBARRED: attendance is below the required threshold for this semester. Apply for condonation or contact your department.");
  } catch (err: any) {
    if (err.message?.startsWith("DEBARRED")) throw err;
    console.error("[SemesterExams] eligibility check failed, failing open:", err.message);
  }

  const registrations = await semesterExamsRepository.findRegistrationsForStudentSemester(tenantId, studentId, academicYearId, semesterNo);
  return {
    studentId,
    studentName: student.firstName ? `${student.firstName} ${student.lastName || ""}`.trim() : (student as any).name,
    semesterNo,
    courses: registrations.map((r: any) => ({ courseCode: r.course.courseCode, title: r.course.title, credits: r.course.credits })),
  };
};
