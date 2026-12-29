import { eligibilityRepository } from "./attendance-eligibility.repository";

// Implementation Blueprint v1.0 §6 standard — threshold resolution,
// percentage computation, and the debar/condonation workflow all live
// here. The Attendance model itself is only ever READ (via the
// repository's countAttendanceForStudent) — never written.

const pickRule = (rules: any[]): number => {
  const yearSpecific = rules.find((r) => r.academicYearId);
  if (yearSpecific) return yearSpecific.minAttendancePct;
  const tenantWide = rules.find((r) => !r.academicYearId);
  return tenantWide ? tenantWide.minAttendancePct : 75; // blueprint default
};

export const setRuleService = async (data: any, tenantId: string) => {
  const minAttendancePct = data.minAttendancePct !== undefined ? Number(data.minAttendancePct) : 75;
  if (minAttendancePct < 0 || minAttendancePct > 100) throw new Error("minAttendancePct must be between 0 and 100");
  return eligibilityRepository.upsertRule(tenantId, data.academicYearId || null, minAttendancePct);
};

// Evaluates ONE student's eligibility for a class+academicYear+semester,
// reading their attendance % (read-only) and comparing to the active
// threshold. Always safe to re-run (upserts the record).
export const evaluateStudentService = async (
  data: { studentId: string; classId: string; academicYearId: string; semesterNo: number },
  tenantId: string
) => {
  const { studentId, classId, academicYearId, semesterNo } = data;
  if (!studentId || !classId || !academicYearId || !semesterNo) {
    throw new Error("studentId, classId, academicYearId and semesterNo are required");
  }
  const student = await eligibilityRepository.studentBelongsToTenant(tenantId, studentId);
  if (!student) throw new Error("Student not found for this tenant");

  const { total, present } = await eligibilityRepository.countAttendanceForStudent(tenantId, studentId, classId, academicYearId);
  const attendancePct = total > 0 ? Math.round((present / total) * 10000) / 100 : 0;

  const rules = await eligibilityRepository.findRules(tenantId, academicYearId);
  const threshold = pickRule(rules);
  const isEligible = attendancePct >= threshold;

  return eligibilityRepository.upsertRecord(tenantId, studentId, academicYearId, semesterNo, {
    classId, attendancePct, isEligible, condonationStatus: "NONE",
  });
};

// Bulk version — evaluates every actively-enrolled student in a class.
export const evaluateClassService = async (
  data: { classId: string; academicYearId: string; semesterNo: number },
  tenantId: string
) => {
  const { classId, academicYearId, semesterNo } = data;
  if (!classId || !academicYearId || !semesterNo) throw new Error("classId, academicYearId and semesterNo are required");
  const enrollments = await eligibilityRepository.studentsEnrolledInClass(tenantId, classId, academicYearId);
  const results = [];
  for (const e of enrollments) {
    try {
      results.push(await evaluateStudentService({ studentId: e.studentId, classId, academicYearId, semesterNo }, tenantId));
    } catch (err: any) {
      console.error(`[AttendanceEligibility] failed for student ${e.studentId}:`, err.message);
    }
  }
  return { evaluated: results.length, debarred: results.filter((r: any) => !r.isEligible).length };
};

export const getDebarredListService = (tenantId: string, classId: string, academicYearId: string, semesterNo: number) =>
  eligibilityRepository.findDebarredForClass(tenantId, classId, academicYearId, semesterNo);

export const requestCondonationService = async (recordId: string, reason: string, tenantId: string) => {
  const record = await eligibilityRepository.findRecordById(tenantId, recordId);
  if (!record) throw new Error("Eligibility record not found");
  if (!reason) throw new Error("reason is required");
  return eligibilityRepository.updateRecord(recordId, { condonationStatus: "REQUESTED", condonationReason: reason });
};

export const resolveCondonationService = async (recordId: string, approve: boolean, tenantId: string) => {
  const record = await eligibilityRepository.findRecordById(tenantId, recordId);
  if (!record) throw new Error("Eligibility record not found");
  if (record.condonationStatus !== "REQUESTED") throw new Error("No pending condonation request on this record");
  return eligibilityRepository.updateRecord(recordId, {
    condonationStatus: approve ? "APPROVED" : "REJECTED",
    isEligible: approve ? true : record.isEligible, // approval overrides the debar; rejection leaves it as computed
    resolvedAt: new Date(),
  });
};

// Used by OTHER modules (e.g. semester-exams' hall-ticket) as a
// read-only gate check. Fails OPEN (never blocks) when no record
// exists yet — a School student (this module is College/University-only
// by template) will simply never have a record, so they are never
// affected, exactly as confirmed by the user.
export const isStudentEligibleService = async (tenantId: string, studentId: string, academicYearId: string, semesterNo: number): Promise<boolean> => {
  const record = await eligibilityRepository.findRecord(tenantId, studentId, academicYearId, semesterNo);
  return !record || record.isEligible; // no record yet = not evaluated = allowed
};
