import { researchRepository } from "./research-phd.repository";

// Implementation Blueprint v1.0 §6 standard — stage-transition validation,
// guide quota enforcement, and plagiarism-check recording live here.

const VALID_STAGES = ["COURSEWORK", "SYNOPSIS", "RESEARCH", "THESIS", "VIVA", "AWARDED"];
const VALID_AGENCIES = ["UGC", "DST", "ICMR", "CSR", "INDUSTRY"];
const DEFAULT_GUIDE_QUOTA = 8; // typical UGC norm ceiling; tune per tenant later if needed

export const createScholarService = async (data: any, tenantId: string) => {
  if (!data.studentId || !data.supervisorId || !data.researchArea || !data.admittedAt) {
    throw new Error("studentId, supervisorId, researchArea and admittedAt are required");
  }
  const student = await researchRepository.studentBelongsToTenant(tenantId, data.studentId);
  if (!student) throw new Error("Student not found for this tenant");
  const supervisor = await researchRepository.teacherBelongsToTenant(tenantId, data.supervisorId);
  if (!supervisor) throw new Error("Supervisor (teacher) not found for this tenant");

  const quota = data.guideQuota !== undefined ? Number(data.guideQuota) : DEFAULT_GUIDE_QUOTA;
  const activeCount = await researchRepository.countActiveForSupervisor(tenantId, data.supervisorId);
  if (activeCount >= quota) throw new Error(`Supervisor already has ${activeCount} active scholar(s), at the guide quota of ${quota}`);

  return researchRepository.createScholar(tenantId, data);
};

export const getScholarsService = (tenantId: string, filters: any) => researchRepository.findScholars(tenantId, filters);

export const updateScholarStageService = async (id: string, stage: string, tenantId: string) => {
  const scholar = await researchRepository.findScholarById(tenantId, id);
  if (!scholar) throw new Error("Scholar not found");
  if (!VALID_STAGES.includes(stage)) throw new Error(`stage must be one of: ${VALID_STAGES.join(", ")}`);
  return researchRepository.updateScholar(id, { stage, ...(stage === "AWARDED" && { awardedAt: new Date() }) });
};

// "POST /thesis/plagiarism" per blueprint §6 — records a plagiarism-check
// percentage against the scholar's thesis. No real external plagiarism
// API integration here (that would need a 3rd-party service contract) —
// this records whatever score an admin/RAC enters from running one
// externally, same scope boundary as "GET /naac-export" being JSON-only.
export const recordPlagiarismService = async (scholarId: string, plagiarismPct: number, tenantId: string) => {
  const scholar = await researchRepository.findScholarById(tenantId, scholarId);
  if (!scholar) throw new Error("Scholar not found");
  if (plagiarismPct < 0 || plagiarismPct > 100) throw new Error("plagiarismPct must be between 0 and 100");
  return researchRepository.updateScholar(scholarId, { plagiarismPct: Number(plagiarismPct) });
};

export const createGrantService = async (data: any, tenantId: string) => {
  if (!data.agency || !data.projectTitle || !data.piTeacherId || data.sanctionedAmt === undefined) {
    throw new Error("agency, projectTitle, piTeacherId and sanctionedAmt are required");
  }
  if (!VALID_AGENCIES.includes(data.agency)) throw new Error(`agency must be one of: ${VALID_AGENCIES.join(", ")}`);
  const pi = await researchRepository.teacherBelongsToTenant(tenantId, data.piTeacherId);
  if (!pi) throw new Error("Principal Investigator (teacher) not found for this tenant");
  return researchRepository.createGrant(tenantId, data);
};

export const getGrantsService = (tenantId: string, filters: any) => researchRepository.findGrants(tenantId, filters);

export const recordUtilizationService = async (grantId: string, amount: number, tenantId: string) => {
  const grant = await researchRepository.findGrantById(tenantId, grantId);
  if (!grant) throw new Error("Grant not found");
  if (amount < 0) throw new Error("amount cannot be negative");
  const newUtilized = grant.utilizedAmt + Number(amount);
  if (newUtilized > grant.sanctionedAmt) throw new Error(`Utilization (₹${newUtilized}) would exceed the sanctioned amount (₹${grant.sanctionedAmt})`);
  return researchRepository.updateGrant(grantId, { utilizedAmt: newUtilized });
};
