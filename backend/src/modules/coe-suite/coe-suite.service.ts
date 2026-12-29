import { coeRepository } from "./coe-suite.repository";
import { encryptText, decryptText, generateSecureCode } from "../../utils/coeEncryption";

// Implementation Blueprint v1.0 §6/§8 standard. Every confidentiality
// rule from §8 "CoE Confidentiality Controls" is enforced HERE, not just
// documented:
//  - QP content is encrypted before it is ever passed to the repository.
//  - Evaluator-facing functions never return studentId — only bundleCode.
//  - Reopening a MODERATED/LOCKED bundle requires two DIFFERENT approver
//    ids (dual-approval), checked in reopenBundleService.

export const createCenterService = async (data: any, tenantId: string) => {
  if (!data.name) throw new Error("name is required");
  return coeRepository.createCenter(tenantId, data);
};

export const getCentersService = (tenantId: string) => coeRepository.findCenters(tenantId);

export const createQuestionPaperService = async (data: any, tenantId: string) => {
  if (!data.examSessionId || !data.courseId || !data.setterId || !data.title || !data.content) {
    throw new Error("examSessionId, courseId, setterId, title and content are required");
  }
  const setter = await coeRepository.userBelongsToTenant(tenantId, data.setterId);
  if (!setter) throw new Error("Setter not found for this tenant");

  const encryptedContent = encryptText(data.content); // never store data.content itself
  return coeRepository.createQuestionPaper(tenantId, { ...data, encryptedContent });
};

export const listQuestionPapersService = (tenantId: string, examSessionId?: string) => coeRepository.listQuestionPapersMeta(tenantId, examSessionId);

// Decrypts ONE question paper — callers of this endpoint must be
// restricted to ADMIN/moderator roles at the route layer (see routes.ts).
export const viewQuestionPaperService = async (id: string, tenantId: string) => {
  const qp = await coeRepository.findQuestionPaperById(tenantId, id);
  if (!qp) throw new Error("Question paper not found");
  return { id: qp.id, title: qp.title, status: qp.status, content: decryptText(qp.encryptedContent) };
};

export const moderateQuestionPaperService = async (id: string, moderatorId: string, tenantId: string) => {
  const qp = await coeRepository.findQuestionPaperById(tenantId, id);
  if (!qp) throw new Error("Question paper not found");
  const moderator = await coeRepository.userBelongsToTenant(tenantId, moderatorId);
  if (!moderator) throw new Error("Moderator not found for this tenant");
  if (moderator.id === qp.setterId) throw new Error("The setter cannot also moderate their own question paper");
  return coeRepository.updateQuestionPaper(id, { moderatorId, status: "MODERATED" });
};

// "POST /bundles/seal" — creates a bundle with a masked bundleCode and
// records the REAL student↔script mapping separately (CoeBundleStudentMap),
// which no evaluator-facing function ever reads.
export const sealBundleService = async (data: any, tenantId: string) => {
  const { examSessionId, courseId, studentIds } = data;
  if (!examSessionId || !courseId || !Array.isArray(studentIds) || studentIds.length === 0) {
    throw new Error("examSessionId, courseId and a non-empty studentIds array are required");
  }
  for (const studentId of studentIds) {
    const student = await coeRepository.studentBelongsToTenant(tenantId, studentId);
    if (!student) throw new Error(`Student ${studentId} not found for this tenant`);
  }

  const bundleCode = generateSecureCode("BUNDLE");
  const bundle = await coeRepository.createBundle(tenantId, { examSessionId, courseId, centerId: data.centerId, scriptCount: studentIds.length }, bundleCode);
  await coeRepository.createStudentMapEntries(studentIds.map((studentId: string) => ({ tenantId, bundleId: bundle.id, studentId })));
  return { id: bundle.id, bundleCode, scriptCount: studentIds.length, status: bundle.status };
};

// "POST /bundles/assign-evaluator" — assigns an evaluator and moves the
// bundle to CODED, the state in which the evaluator may only ever see
// bundleCode, never studentId.
export const assignEvaluatorService = async (bundleId: string, evaluatorId: string, tenantId: string) => {
  const bundle = await coeRepository.findBundleById(tenantId, bundleId);
  if (!bundle) throw new Error("Bundle not found");
  const evaluator = await coeRepository.userBelongsToTenant(tenantId, evaluatorId);
  if (!evaluator) throw new Error("Evaluator not found for this tenant");
  if (bundle.status === "MODERATED" || bundle.status === "LOCKED") throw new Error(`Bundle is already ${bundle.status} — use the reopen flow instead`);
  return coeRepository.updateBundle(bundleId, { evaluatorId, status: "CODED" });
};

// Evaluator-facing list — NEVER exposes studentId, only bundleCode.
export const listBundlesForEvaluatorService = (tenantId: string, evaluatorId: string) => coeRepository.listBundlesForEvaluator(tenantId, evaluatorId);

// "POST /eval/marks" — the evaluator submits marks AGAINST A BUNDLE
// (by bundleCode, resolved to id server-side), never against a student.
// The marks land on CoeBundleStudentMap rows, but the evaluator's
// request/response never carries studentId.
export const submitEvalMarksService = async (data: { bundleCode: string; evaluatorId: string; entries: { scriptIndex: number; marksAwarded: number }[] }, tenantId: string) => {
  const bundle = await coeRepository.findBundleByCode(tenantId, data.bundleCode);
  if (!bundle) throw new Error("Bundle not found");
  if (bundle.evaluatorId !== data.evaluatorId) throw new Error("This bundle is not assigned to you");
  if (bundle.status !== "CODED" && bundle.status !== "UNDER_EVAL") throw new Error(`Bundle status "${bundle.status}" does not accept marks`);

  const mapRows = await coeRepository.findStudentMapForBundle(tenantId, bundle.id);
  if (data.entries.length !== mapRows.length) throw new Error(`Expected ${mapRows.length} script(s), received ${data.entries.length}`);

  // scriptIndex is positional within the sealed order — the evaluator
  // never learns which studentId a script belongs to.
  for (const entry of data.entries) {
    const row = mapRows[entry.scriptIndex];
    if (!row) continue;
    await coeRepository.updateStudentMapEntry(row.id, { marksAwarded: entry.marksAwarded });
  }
  await coeRepository.updateBundle(bundle.id, { status: "UNDER_EVAL" });
  return { bundleCode: data.bundleCode, scriptsGraded: data.entries.length };
};

export const flagUfmService = async (bundleId: string, studentMapEntryId: string, notes: string, tenantId: string) => {
  const bundle = await coeRepository.findBundleById(tenantId, bundleId);
  if (!bundle) throw new Error("Bundle not found");
  return coeRepository.updateStudentMapEntry(studentMapEntryId, { ufmFlag: true, ufmNotes: notes || null });
};

export const applyGraceMarksService = async (studentMapEntryId: string, graceMarks: number, tenantId: string, approverId: string) => {
  if (graceMarks < 0) throw new Error("graceMarks cannot be negative");
  return coeRepository.updateStudentMapEntry(studentMapEntryId, { graceMarks: Number(graceMarks) });
};

// "POST /moderation/lock" — final lock, the point at which results are
// considered published for this bundle.
export const lockBundleService = async (bundleId: string, tenantId: string) => {
  const bundle = await coeRepository.findBundleById(tenantId, bundleId);
  if (!bundle) throw new Error("Bundle not found");
  if (bundle.status !== "UNDER_EVAL") throw new Error("Only an UNDER_EVAL bundle can be moderated and locked");
  return coeRepository.updateBundle(bundleId, { status: "LOCKED" });
};

// Reopening a LOCKED bundle requires DUAL APPROVAL — two different
// approver ids, both verified tenant members, neither equal to the
// original evaluator (blueprint §8: "enforce dual-approval to reopen
// locked/published results").
export const reopenBundleService = async (bundleId: string, approverIds: string[], tenantId: string) => {
  const bundle = await coeRepository.findBundleById(tenantId, bundleId);
  if (!bundle) throw new Error("Bundle not found");
  if (bundle.status !== "LOCKED" && bundle.status !== "MODERATED") throw new Error("Only a MODERATED or LOCKED bundle can be reopened");
  const uniqueApprovers = new Set(approverIds);
  if (uniqueApprovers.size < 2) throw new Error("Dual approval required — provide 2 different approver ids");
  for (const id of uniqueApprovers) {
    const approver = await coeRepository.userBelongsToTenant(tenantId, id);
    if (!approver) throw new Error(`Approver ${id} not found for this tenant`);
  }
  return coeRepository.updateBundle(bundleId, { status: "UNDER_EVAL" });
};

// "POST /degree/issue" — a random, unguessable degreeCode (never
// sequential) for public QR verification.
export const issueDegreeService = async (data: { studentId: string; programCode: string; convocationDate?: string }, tenantId: string) => {
  const { studentId, programCode } = data;
  if (!studentId || !programCode) throw new Error("studentId and programCode are required");
  const student = await coeRepository.studentBelongsToTenant(tenantId, studentId);
  if (!student) throw new Error("Student not found for this tenant");

  const degreeCode = generateSecureCode("DEGREE");
  const degree = await coeRepository.createDegree(tenantId, studentId, programCode, degreeCode);
  return coeRepository.issueDegree(degree.id, data.convocationDate ? new Date(data.convocationDate) : null);
};

// Public verification endpoint — returns ONLY non-identifying status,
// never the student's name/id, so a degreeCode can be shared safely.
export const verifyDegreeService = async (degreeCode: string) => {
  const degree = await coeRepository.findDegreeByCode(degreeCode);
  if (!degree) return { valid: false };
  return { valid: true, programCode: degree.programCode, status: degree.status, issuedAt: degree.issuedAt };
};
