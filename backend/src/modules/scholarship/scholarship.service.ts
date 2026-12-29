import prisma from "../../utils/prisma";

// ═══════════════════════════════════════════════════════════════════════
// SCHOLARSHIP MANAGEMENT — Multi-Tenant Multi-SaaS Phase T4
// (College/University). Every query is scoped by tenantId.
//
// NOTE: `Scholarship` is a PRE-EXISTING Prisma model (schema.prisma) that
// had zero backend code using it before this feature. It has no
// isDeleted/deletedAt — only `isActive` — so "delete" here means setting
// isActive:false (soft-disable), not a hard delete and not the
// isDeleted-flag convention used by most other tenant-scoped models.
// ═══════════════════════════════════════════════════════════════════════

export const createScholarshipService = async (data: any, tenantId: string) => {
  if (!data.name || !data.provider || data.amount === undefined) {
    throw new Error("name, provider and amount are required");
  }
  return prisma.scholarship.create({
    data: {
      tenantId,
      name: data.name,
      provider: data.provider,
      type: data.type || "MERIT",
      amount: Number(data.amount),
      percentage: data.percentage !== undefined && data.percentage !== "" ? Number(data.percentage) : null,
      criteria: data.criteria || null,
      maxStudents: data.maxStudents !== undefined && data.maxStudents !== "" ? Number(data.maxStudents) : null,
    },
  });
};

export const getScholarshipsService = async (tenantId: string) => {
  return prisma.scholarship.findMany({
    where: { tenantId, isActive: true },
    include: { awards: true },
    orderBy: { createdAt: "desc" },
  });
};

export const updateScholarshipService = async (id: string, data: any, tenantId: string) => {
  const existing = await prisma.scholarship.findFirst({ where: { id, tenantId } });
  if (!existing) throw new Error("Scholarship not found");
  return prisma.scholarship.update({
    where: { id },
    data: {
      ...(data.name !== undefined && { name: data.name }),
      ...(data.provider !== undefined && { provider: data.provider }),
      ...(data.type !== undefined && { type: data.type }),
      ...(data.amount !== undefined && { amount: Number(data.amount) }),
      ...(data.percentage !== undefined && { percentage: data.percentage === "" ? null : Number(data.percentage) }),
      ...(data.criteria !== undefined && { criteria: data.criteria || null }),
      ...(data.maxStudents !== undefined && { maxStudents: data.maxStudents === "" ? null : Number(data.maxStudents) }),
      ...(data.isActive !== undefined && { isActive: !!data.isActive }),
    },
  });
};

// Soft-disable — this model has no isDeleted flag, only isActive.
export const deleteScholarshipService = async (id: string, tenantId: string) => {
  const existing = await prisma.scholarship.findFirst({ where: { id, tenantId } });
  if (!existing) throw new Error("Scholarship not found");
  return prisma.scholarship.update({ where: { id }, data: { isActive: false } });
};

// ─── Awards (a student receiving a scholarship) ───

export const createAwardService = async (scholarshipId: string, data: any, tenantId: string) => {
  const scholarship = await prisma.scholarship.findFirst({ where: { id: scholarshipId, tenantId, isActive: true } });
  if (!scholarship) throw new Error("Scholarship not found");
  if (!data.studentId || data.amountAwarded === undefined) throw new Error("studentId and amountAwarded are required");

  // studentId is a plain scalar reference — verify tenant ownership before
  // storing, so a tenant can never award another tenant's student.
  const student = await prisma.student.findFirst({ where: { id: data.studentId, tenantId, isDeleted: false } });
  if (!student) throw new Error("Student not found for this tenant");

  return prisma.scholarshipAward.create({
    data: {
      tenantId,
      scholarshipId,
      studentId: data.studentId,
      amountAwarded: Number(data.amountAwarded),
      status: data.status || "PENDING",
    },
  });
};

export const updateAwardService = async (awardId: string, data: any, tenantId: string, approverId?: string) => {
  const existing = await prisma.scholarshipAward.findFirst({ where: { id: awardId, tenantId, isDeleted: false } });
  if (!existing) throw new Error("Scholarship award not found");
  return prisma.scholarshipAward.update({
    where: { id: awardId },
    data: {
      ...(data.status !== undefined && { status: data.status }),
      ...(data.amountAwarded !== undefined && { amountAwarded: Number(data.amountAwarded) }),
      ...(data.status === "APPROVED" && approverId ? { approvedBy: approverId } : {}),
    },
  });
};

export const deleteAwardService = async (awardId: string, tenantId: string) => {
  const existing = await prisma.scholarshipAward.findFirst({ where: { id: awardId, tenantId, isDeleted: false } });
  if (!existing) throw new Error("Scholarship award not found");
  return prisma.scholarshipAward.update({ where: { id: awardId }, data: { isDeleted: true } });
};

// ═══════════════════════════════════════════════════════════════════════
// Blueprint v1.0 §2.3 "Scholarships & Finance" additions: caution deposit
// refund, education loan bonafide letters, departmental budgets. All
// additive to this same module.
// ═══════════════════════════════════════════════════════════════════════

// ─── Caution deposit refund ───
export const requestCautionRefundService = async (data: any, tenantId: string) => {
  if (!data.studentId || data.amount === undefined) throw new Error("studentId and amount are required");
  const student = await prisma.student.findFirst({ where: { id: data.studentId, tenantId, isDeleted: false } });
  if (!student) throw new Error("Student not found for this tenant");
  return prisma.cautionDepositRefund.create({
    data: { tenantId, studentId: data.studentId, amount: Number(data.amount), bankAccountRef: data.bankAccountRef || null },
  });
};

export const getCautionRefundsService = (tenantId: string, status?: string) =>
  prisma.cautionDepositRefund.findMany({ where: { tenantId, ...(status && { status }) }, orderBy: { requestedAt: "desc" } });

const VALID_REFUND_STATUSES = ["REQUESTED", "APPROVED", "PAID", "REJECTED"];
export const updateCautionRefundService = async (id: string, data: any, tenantId: string, approverId?: string) => {
  const existing = await prisma.cautionDepositRefund.findFirst({ where: { id, tenantId } });
  if (!existing) throw new Error("Refund request not found");
  if (data.status && !VALID_REFUND_STATUSES.includes(data.status)) throw new Error(`status must be one of: ${VALID_REFUND_STATUSES.join(", ")}`);
  return prisma.cautionDepositRefund.update({
    where: { id },
    data: {
      ...(data.status !== undefined && { status: data.status }),
      ...(data.status === "PAID" && { processedAt: new Date(), ...(approverId && { processedBy: approverId }) }),
    },
  });
};

// ─── Education loan bonafide letters ───
export const requestBonafideLetterService = async (data: any, tenantId: string) => {
  if (!data.studentId) throw new Error("studentId is required");
  const student = await prisma.student.findFirst({ where: { id: data.studentId, tenantId, isDeleted: false } });
  if (!student) throw new Error("Student not found for this tenant");
  return prisma.bonafideLetterRequest.create({
    data: {
      tenantId,
      studentId: data.studentId,
      purpose: data.purpose || "EDUCATION_LOAN",
      bankName: data.bankName || null,
      loanAmount: data.loanAmount !== undefined && data.loanAmount !== "" ? Number(data.loanAmount) : null,
    },
  });
};

export const getBonafideLettersService = (tenantId: string, status?: string) =>
  prisma.bonafideLetterRequest.findMany({ where: { tenantId, ...(status && { status }) }, orderBy: { createdAt: "desc" } });

export const issueBonafideLetterService = async (id: string, data: any, tenantId: string, issuerId?: string) => {
  const existing = await prisma.bonafideLetterRequest.findFirst({ where: { id, tenantId } });
  if (!existing) throw new Error("Bonafide letter request not found");
  if (existing.status === "ISSUED") throw new Error("Letter already issued");
  return prisma.bonafideLetterRequest.update({
    where: { id },
    data: { status: "ISSUED", issuedUrl: data.issuedUrl || null, issuedAt: new Date(), ...(issuerId && { issuedBy: issuerId }) },
  });
};

export const rejectBonafideLetterService = async (id: string, tenantId: string) => {
  const existing = await prisma.bonafideLetterRequest.findFirst({ where: { id, tenantId } });
  if (!existing) throw new Error("Bonafide letter request not found");
  return prisma.bonafideLetterRequest.update({ where: { id }, data: { status: "REJECTED" } });
};

// ─── Departmental budgets — plain scalar ref to DepartmentGroup ───
export const createDepartmentBudgetService = async (data: any, tenantId: string) => {
  if (!data.departmentId || !data.academicYearId || data.allocatedAmount === undefined) {
    throw new Error("departmentId, academicYearId and allocatedAmount are required");
  }
  const dept = await prisma.departmentGroup.findFirst({ where: { id: data.departmentId, tenantId } });
  if (!dept) throw new Error("Department not found for this tenant");
  return prisma.departmentBudget.create({
    data: {
      tenantId,
      departmentId: data.departmentId,
      academicYearId: data.academicYearId,
      category: data.category || "GENERAL",
      allocatedAmount: Number(data.allocatedAmount),
      notes: data.notes || null,
    },
  });
};

export const getDepartmentBudgetsService = (tenantId: string, departmentId?: string, academicYearId?: string) =>
  prisma.departmentBudget.findMany({ where: { tenantId, ...(departmentId && { departmentId }), ...(academicYearId && { academicYearId }) }, orderBy: { createdAt: "desc" } });

export const updateDepartmentBudgetUtilizationService = async (id: string, utilizedDelta: number, tenantId: string) => {
  const existing = await prisma.departmentBudget.findFirst({ where: { id, tenantId } });
  if (!existing) throw new Error("Department budget not found");
  const newUtilized = existing.utilizedAmount + Number(utilizedDelta);
  if (newUtilized > existing.allocatedAmount) throw new Error("Utilization would exceed allocated budget");
  if (newUtilized < 0) throw new Error("Utilization cannot go negative");
  return prisma.departmentBudget.update({ where: { id }, data: { utilizedAmount: newUtilized } });
};
