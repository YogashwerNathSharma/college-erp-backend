import { affiliationRepository } from "./affiliation.repository";

// Implementation Blueprint v1.0 §6 standard — status transitions and
// inspection/exam-form workflows live here.

const VALID_STATUSES = ["PENDING", "ACTIVE", "SUSPENDED", "EXPIRED"];
const VALID_RECOMMENDATIONS = ["APPROVE", "REJECT", "CONDITIONAL"];

export const createCollegeService = async (data: any, tenantId: string) => {
  if (!data.name) throw new Error("name is required");
  return affiliationRepository.createCollege(tenantId, data);
};

export const getCollegesService = (tenantId: string, status?: string) => affiliationRepository.findColleges(tenantId, status);

// "POST /:id/inspect" per blueprint §6 — records an inspection, and
// APPROVE moves the college from PENDING to ACTIVE automatically.
export const inspectCollegeService = async (collegeId: string, data: any, tenantId: string) => {
  const college = await affiliationRepository.findCollegeById(tenantId, collegeId);
  if (!college) throw new Error("College not found");
  if (!data.inspectionDate || !data.inspectorName) throw new Error("inspectionDate and inspectorName are required");
  if (data.recommendation && !VALID_RECOMMENDATIONS.includes(data.recommendation)) {
    throw new Error(`recommendation must be one of: ${VALID_RECOMMENDATIONS.join(", ")}`);
  }
  const inspection = await affiliationRepository.createInspection(tenantId, collegeId, data);
  if (data.recommendation === "APPROVE" && college.status === "PENDING") {
    await affiliationRepository.updateCollege(collegeId, { status: "ACTIVE" });
  } else if (data.recommendation === "REJECT") {
    await affiliationRepository.updateCollege(collegeId, { status: "SUSPENDED" });
  }
  return inspection;
};

// "PUT /:id/renew" per blueprint §6 — extends affiliationValid and
// reactivates an EXPIRED/SUSPENDED college (an explicit admin action,
// not automatic — the inspection recommendation doesn't un-suspend).
export const renewCollegeService = async (collegeId: string, data: any, tenantId: string) => {
  const college = await affiliationRepository.findCollegeById(tenantId, collegeId);
  if (!college) throw new Error("College not found");
  if (!data.affiliationValid) throw new Error("affiliationValid (new expiry date) is required");
  return affiliationRepository.updateCollege(collegeId, {
    affiliationValid: new Date(data.affiliationValid),
    status: "ACTIVE",
    ...(data.approvedIntake !== undefined && { approvedIntake: Number(data.approvedIntake) }),
  });
};

export const submitExamFormBatchService = async (collegeId: string, data: any, tenantId: string) => {
  const college = await affiliationRepository.findCollegeById(tenantId, collegeId);
  if (!college) throw new Error("College not found");
  if (college.status !== "ACTIVE") throw new Error(`Cannot submit exam forms — college status is "${college.status}", not ACTIVE`);
  if (!data.examSessionLabel || !data.studentCount) throw new Error("examSessionLabel and studentCount are required");
  return affiliationRepository.createExamFormBatch(tenantId, collegeId, data);
};

export const getExamFormBatchesService = (tenantId: string, collegeId?: string) => affiliationRepository.findExamFormBatches(tenantId, collegeId);

// "POST /:id/exam-forms/approve" per blueprint §6.
export const approveExamFormBatchService = async (batchId: string, approverId: string, tenantId: string) => {
  const batch = await affiliationRepository.findExamFormBatchById(tenantId, batchId);
  if (!batch) throw new Error("Exam form batch not found");
  if (batch.status !== "SUBMITTED") throw new Error(`Batch is already "${batch.status}"`);
  return affiliationRepository.updateExamFormBatch(batchId, { status: "APPROVED", approvedBy: approverId, approvedAt: new Date() });
};
