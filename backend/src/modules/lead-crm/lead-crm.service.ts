import { leadRepository } from "./lead-crm.repository";

// ═══════════════════════════════════════════════════════════════════════
// LEAD CRM — Service (Implementation Blueprint v1.0, §6 standard)
// Business rules, stage-transition validation, and ownership checks.
// Never imports Prisma directly — always goes through leadRepository.
// ═══════════════════════════════════════════════════════════════════════

const VALID_SOURCES = ["WALK_IN", "WEBSITE", "META_AD", "GOOGLE_AD", "REFERRAL", "IVR"];
const VALID_STAGES = ["NEW", "CONTACTED", "DEMO", "HOT", "CONVERTED", "LOST"];

export const createLeadService = async (data: any, tenantId: string) => {
  if (!data.fullName || !data.phone) throw new Error("fullName and phone are required");
  if (data.source && !VALID_SOURCES.includes(data.source)) {
    throw new Error(`Invalid source. Must be one of: ${VALID_SOURCES.join(", ")}`);
  }
  if (data.counselorId) {
    const counselor = await leadRepository.userBelongsToTenant(tenantId, data.counselorId);
    if (!counselor) throw new Error("Counselor not found for this tenant");
  }
  return leadRepository.create(tenantId, { ...data, source: data.source || "WALK_IN" });
};

export const getLeadsService = (tenantId: string, filters: { stage?: string; counselorId?: string; search?: string }) =>
  leadRepository.findMany(tenantId, filters);

export const getPipelineService = (tenantId: string) => leadRepository.pipeline(tenantId);

export const updateLeadStageService = async (id: string, stage: string, tenantId: string) => {
  if (!VALID_STAGES.includes(stage)) throw new Error(`Invalid stage. Must be one of: ${VALID_STAGES.join(", ")}`);
  const lead = await leadRepository.findById(tenantId, id);
  if (!lead) throw new Error("Lead not found");
  if (stage === "CONVERTED") throw new Error("Use the /convert endpoint to mark a lead as converted (it links the student record).");
  return leadRepository.update(id, { stage });
};

// Logs a follow-up: appends a timestamped note and optionally schedules
// the next follow-up date. Lead has no separate FollowUp model (per
// blueprint §5.1 schema) — notes/nextFollowUp live directly on Lead.
export const addFollowUpService = async (id: string, data: any, tenantId: string) => {
  const lead = await leadRepository.findById(tenantId, id);
  if (!lead) throw new Error("Lead not found");
  if (!data.note) throw new Error("note is required");
  const stamp = new Date().toISOString().slice(0, 16).replace("T", " ");
  const appendedNotes = `${lead.notes ? lead.notes + "\n" : ""}[${stamp}] ${data.note}`;
  return leadRepository.update(id, {
    notes: appendedNotes,
    ...(data.nextFollowUp !== undefined && { nextFollowUp: data.nextFollowUp ? new Date(data.nextFollowUp) : null }),
    ...(data.stage && VALID_STAGES.includes(data.stage) && data.stage !== "CONVERTED" ? { stage: data.stage } : {}),
  });
};

// Converts a lead into CONVERTED stage, linking an EXISTING student record
// that already belongs to this tenant (admission itself happens through
// the existing students/admission module — this just records the link).
export const convertLeadService = async (id: string, studentId: string, tenantId: string) => {
  if (!studentId) throw new Error("studentId is required");
  const lead = await leadRepository.findById(tenantId, id);
  if (!lead) throw new Error("Lead not found");
  const student = await leadRepository.studentBelongsToTenant(tenantId, studentId);
  if (!student) throw new Error("Student not found for this tenant");
  return leadRepository.update(id, { stage: "CONVERTED", convertedStudentId: studentId });
};

export const deleteLeadService = async (id: string, tenantId: string) => {
  const lead = await leadRepository.findById(tenantId, id);
  if (!lead) throw new Error("Lead not found");
  return leadRepository.softDelete(id);
};
