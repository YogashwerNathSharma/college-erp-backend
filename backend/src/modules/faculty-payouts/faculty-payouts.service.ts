import { payoutsRepository } from "./faculty-payouts.repository";

// Implementation Blueprint v1.0 §6 standard — pay-model validation and
// the monthly calculation formula live here.

const VALID_MODELS = ["SALARIED", "PER_LECTURE", "HOURLY"];
const MONTH_RE = /^\d{4}-(0[1-9]|1[0-2])$/;

export const createRuleService = async (data: any, tenantId: string) => {
  if (!data.teacherId || !data.model || data.rateAmount === undefined || !data.effectiveFrom) {
    throw new Error("teacherId, model, rateAmount and effectiveFrom are required");
  }
  if (!VALID_MODELS.includes(data.model)) throw new Error(`model must be one of: ${VALID_MODELS.join(", ")}`);
  const teacher = await payoutsRepository.teacherBelongsToTenant(tenantId, data.teacherId);
  if (!teacher) throw new Error("Teacher not found for this tenant");

  const rule = await payoutsRepository.createRule(tenantId, data);
  // Only one ACTIVE rule per teacher at a time — the newest one wins.
  await payoutsRepository.deactivateOtherRules(tenantId, data.teacherId, rule.id);
  return rule;
};

export const getRulesService = (tenantId: string, teacherId?: string) => payoutsRepository.findRules(tenantId, teacherId);

// Computes ONE teacher's payout for a given month from their current
// active rule + admin-entered units worked (lecture count for
// PER_LECTURE, hours for HOURLY; ignored/0 for SALARIED — a flat
// rateAmount is used as-is). Safe to re-run for the same teacher/month —
// it upserts, so recalculating just overwrites the DRAFT statement.
export const calculateMonthlyPayoutService = async (data: { teacherId: string; month: string; unitsWorked?: number }, tenantId: string) => {
  const { teacherId, month } = data;
  if (!teacherId || !month) throw new Error("teacherId and month are required");
  if (!MONTH_RE.test(month)) throw new Error('month must be in "YYYY-MM" format');

  const teacher = await payoutsRepository.teacherBelongsToTenant(tenantId, teacherId);
  if (!teacher) throw new Error("Teacher not found for this tenant");

  const rule = await payoutsRepository.findActiveRuleForTeacher(tenantId, teacherId);
  if (!rule) throw new Error("No active payout rule found for this teacher — create one first");

  const existing = await payoutsRepository.findStatements(tenantId, { teacherId, month });
  if (existing.length && existing[0].status !== "DRAFT") {
    throw new Error(`This month's statement is already "${existing[0].status}" — cannot recalculate. Revert it to DRAFT first if you need to change it.`);
  }

  const unitsWorked = rule.model === "SALARIED" ? 0 : Number(data.unitsWorked) || 0;
  const computedAmount = rule.model === "SALARIED" ? rule.rateAmount : rule.rateAmount * unitsWorked;

  return payoutsRepository.upsertStatement(tenantId, teacherId, month, {
    model: rule.model,
    rateAmount: rule.rateAmount,
    unitsWorked,
    computedAmount,
    status: "DRAFT",
  });
};

export const getStatementsService = (tenantId: string, filters: { teacherId?: string; month?: string; status?: string }) =>
  payoutsRepository.findStatements(tenantId, filters);

export const approveStatementService = async (id: string, approverId: string, tenantId: string) => {
  const statement = await payoutsRepository.findStatementById(tenantId, id);
  if (!statement) throw new Error("Statement not found");
  if (statement.status !== "DRAFT") throw new Error(`Statement is already "${statement.status}"`);
  return payoutsRepository.updateStatementStatus(id, "APPROVED", approverId);
};

export const markStatementPaidService = async (id: string, approverId: string, tenantId: string) => {
  const statement = await payoutsRepository.findStatementById(tenantId, id);
  if (!statement) throw new Error("Statement not found");
  if (statement.status !== "APPROVED") throw new Error("Only an APPROVED statement can be marked PAID");
  return payoutsRepository.updateStatementStatus(id, "PAID", approverId);
};
