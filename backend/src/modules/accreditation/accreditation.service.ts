import { accreditationRepository } from "./accreditation.repository";

// Implementation Blueprint v1.0 §6 standard — attainment calculation and
// NAAC/NIRF export aggregation live here.

const VALID_CATEGORIES = ["NAAC", "NBA", "NIRF", "IQAC"];

// Course-level attainment: % of REGULAR-attempt registrations that
// PASSED, applied uniformly to every CO mapped to this course (marks
// aren't tagged per-CO in this schema, so a finer split isn't possible
// without a bigger assessment-rubric model — flagged as a known
// simplification, not a bug).
export const computeAttainmentService = async (courseId: string, tenantId: string) => {
  const course = await accreditationRepository.courseById(tenantId, courseId);
  if (!course) throw new Error("Course not found");
  const mappings = await accreditationRepository.findCoPoMappingsForCourse(tenantId, courseId);
  if (mappings.length === 0) throw new Error("No CO-PO mappings defined for this course yet");

  const registrations = await accreditationRepository.findRegistrationsForCourse(tenantId, courseId);
  const total = registrations.length;
  const passed = registrations.filter((r) => r.status === "PASSED").length;
  const attainmentPct = total > 0 ? Math.round((passed / total) * 10000) / 100 : 0;

  const updated = await Promise.all(mappings.map((m) => accreditationRepository.updateAttainment(m.id, attainmentPct)));
  return { courseId, courseCode: course.courseCode, totalStudents: total, passed, attainmentPct, mappings: updated };
};

export const createEvidenceService = async (data: any, tenantId: string) => {
  if (!data.category || !data.title) throw new Error("category and title are required");
  if (!VALID_CATEGORIES.includes(data.category)) throw new Error(`category must be one of: ${VALID_CATEGORIES.join(", ")}`);
  return accreditationRepository.createEvidence(tenantId, data);
};

export const getEvidenceService = (tenantId: string, category?: string) => accreditationRepository.findEvidence(tenantId, category);

export const createCommitteeService = async (data: any, tenantId: string) => {
  if (!data.name) throw new Error("name is required");
  return accreditationRepository.createCommittee(tenantId, data);
};

export const getCommitteesService = (tenantId: string) => accreditationRepository.findCommittees(tenantId);

// "GET /naac-export" per blueprint §6 — aggregates every program's
// courses' CO-PO attainment + the evidence vault into one export-ready
// payload. Returns structured JSON (not a formatted PDF/Excel yet — that
// rendering layer is a follow-up, not part of this data-aggregation pass).
export const getNaacExportService = async (tenantId: string) => {
  const programs = await accreditationRepository.allPrograms(tenantId);
  const programSummaries = await Promise.all(
    programs.map(async (program) => {
      const courses = await accreditationRepository.allCoursesForProgram(tenantId, program.id);
      const courseSummaries = await Promise.all(
        courses.map(async (course) => {
          const mappings = await accreditationRepository.findCoPoMappingsForCourse(tenantId, course.id);
          const avgAttainment = mappings.length
            ? Math.round((mappings.reduce((s, m) => s + (m.attainment || 0), 0) / mappings.length) * 100) / 100
            : null;
          return { courseCode: course.courseCode, title: course.title, avgAttainment, mappingCount: mappings.length };
        })
      );
      return { programCode: program.code, programName: program.name, courses: courseSummaries };
    })
  );
  const evidence = await accreditationRepository.findEvidence(tenantId, "NAAC");
  return { generatedAt: new Date(), programs: programSummaries, evidenceCount: evidence.length, evidence };
};

// "GET /nirf-summary" per blueprint §6 — a lighter rollup (NIRF cares
// about aggregate placement/research/perception metrics more than
// CO-PO detail, but without the placements/research-phd modules' data
// wired in yet, this stays to what IS available today: program/course
// counts + NIRF-tagged evidence).
export const getNirfSummaryService = async (tenantId: string) => {
  const programs = await accreditationRepository.allPrograms(tenantId);
  const evidence = await accreditationRepository.findEvidence(tenantId, "NIRF");
  return {
    generatedAt: new Date(),
    totalPrograms: programs.length,
    programs: programs.map((p) => ({ code: p.code, name: p.name, degreeLevel: p.degreeLevel })),
    nirfEvidenceCount: evidence.length,
    evidence,
  };
};
