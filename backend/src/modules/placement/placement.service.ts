import prisma from "../../utils/prisma";

// ═══════════════════════════════════════════════════════════════════════
// PLACEMENT / CAREER SERVICES — Multi-Tenant Multi-SaaS Phase T4
// (College/University). Every query is scoped by tenantId.
// ═══════════════════════════════════════════════════════════════════════

export const createDriveService = async (data: any, tenantId: string) => {
  if (!data.companyName) throw new Error("companyName is required");
  return prisma.placementDrive.create({
    data: {
      tenantId,
      companyName: data.companyName,
      jobRole: data.jobRole || null,
      driveDate: data.driveDate ? new Date(data.driveDate) : null,
      eligibilityCriteria: data.eligibilityCriteria || null,
      packageOffered: data.packageOffered || null,
      status: data.status || "UPCOMING",
      notes: data.notes || null,
      minCgpa: data.minCgpa !== undefined && data.minCgpa !== "" ? Number(data.minCgpa) : null,
      maxBacklogs: data.maxBacklogs !== undefined && data.maxBacklogs !== "" ? Number(data.maxBacklogs) : null,
      eligibleBranches: Array.isArray(data.eligibleBranches) ? data.eligibleBranches : [],
    },
  });
};

export const getDrivesService = async (tenantId: string) => {
  return prisma.placementDrive.findMany({
    where: { tenantId, isDeleted: false },
    include: { records: { where: { isDeleted: false } } },
    orderBy: { driveDate: "desc" },
  });
};

export const updateDriveService = async (id: string, data: any, tenantId: string) => {
  const existing = await prisma.placementDrive.findFirst({ where: { id, tenantId, isDeleted: false } });
  if (!existing) throw new Error("Placement drive not found");
  return prisma.placementDrive.update({
    where: { id },
    data: {
      ...(data.companyName !== undefined && { companyName: data.companyName }),
      ...(data.jobRole !== undefined && { jobRole: data.jobRole || null }),
      ...(data.driveDate !== undefined && { driveDate: data.driveDate ? new Date(data.driveDate) : null }),
      ...(data.eligibilityCriteria !== undefined && { eligibilityCriteria: data.eligibilityCriteria || null }),
      ...(data.packageOffered !== undefined && { packageOffered: data.packageOffered || null }),
      ...(data.status !== undefined && { status: data.status }),
      ...(data.notes !== undefined && { notes: data.notes || null }),
    },
  });
};

export const deleteDriveService = async (id: string, tenantId: string) => {
  const existing = await prisma.placementDrive.findFirst({ where: { id, tenantId, isDeleted: false } });
  if (!existing) throw new Error("Placement drive not found");
  return prisma.placementDrive.update({ where: { id }, data: { isDeleted: true, deletedAt: new Date() } });
};

// ─── Records (student applications against a drive) ───

export const addRecordService = async (driveId: string, data: any, tenantId: string) => {
  const drive = await prisma.placementDrive.findFirst({ where: { id: driveId, tenantId, isDeleted: false } });
  if (!drive) throw new Error("Placement drive not found");
  if (!data.studentId) throw new Error("studentId is required");

  // studentId is a plain scalar reference — verify it belongs to this
  // tenant before storing it, so a tenant can never attribute a placement
  // record to another tenant's student.
  const student = await prisma.student.findFirst({ where: { id: data.studentId, tenantId, isDeleted: false } });
  if (!student) throw new Error("Student not found for this tenant");

  return prisma.placementRecord.create({
    data: {
      tenantId,
      driveId,
      studentId: data.studentId,
      status: data.status || "APPLIED",
      packageOffered: data.packageOffered || null,
      notes: data.notes || null,
    },
  });
};

export const updateRecordService = async (recordId: string, data: any, tenantId: string) => {
  const existing = await prisma.placementRecord.findFirst({ where: { id: recordId, tenantId, isDeleted: false } });
  if (!existing) throw new Error("Placement record not found");
  return prisma.placementRecord.update({
    where: { id: recordId },
    data: {
      ...(data.status !== undefined && { status: data.status }),
      ...(data.packageOffered !== undefined && { packageOffered: data.packageOffered || null }),
      ...(data.notes !== undefined && { notes: data.notes || null }),
    },
  });
};

export const deleteRecordService = async (recordId: string, tenantId: string) => {
  const existing = await prisma.placementRecord.findFirst({ where: { id: recordId, tenantId, isDeleted: false } });
  if (!existing) throw new Error("Placement record not found");
  return prisma.placementRecord.update({ where: { id: recordId }, data: { isDeleted: true } });
};

// ═══════════════════════════════════════════════════════════════════════
// Blueprint v1.0 §2.3 "Training & Placement (TPO)" additions: resume
// builder, eligibility check, round tracking, offer vault, internship
// logs, placement analytics. All additive to this same module.
// ═══════════════════════════════════════════════════════════════════════

// ─── Resume builder ───
export const upsertResumeService = async (data: any, tenantId: string) => {
  if (!data.studentId) throw new Error("studentId is required");
  const student = await prisma.student.findFirst({ where: { id: data.studentId, tenantId, isDeleted: false } });
  if (!student) throw new Error("Student not found for this tenant");
  return prisma.placementResume.upsert({
    where: { tenantId_studentId: { tenantId, studentId: data.studentId } },
    update: {
      resumeUrl: data.resumeUrl !== undefined ? data.resumeUrl || null : undefined,
      skills: Array.isArray(data.skills) ? data.skills : undefined,
      cgpaSnapshot: data.cgpaSnapshot !== undefined && data.cgpaSnapshot !== "" ? Number(data.cgpaSnapshot) : undefined,
      branchSnapshot: data.branchSnapshot !== undefined ? data.branchSnapshot || null : undefined,
      backlogsSnapshot: data.backlogsSnapshot !== undefined && data.backlogsSnapshot !== "" ? Number(data.backlogsSnapshot) : undefined,
    },
    create: {
      tenantId,
      studentId: data.studentId,
      resumeUrl: data.resumeUrl || null,
      skills: Array.isArray(data.skills) ? data.skills : [],
      cgpaSnapshot: data.cgpaSnapshot !== undefined && data.cgpaSnapshot !== "" ? Number(data.cgpaSnapshot) : null,
      branchSnapshot: data.branchSnapshot || null,
      backlogsSnapshot: data.backlogsSnapshot !== undefined && data.backlogsSnapshot !== "" ? Number(data.backlogsSnapshot) : 0,
    },
  });
};

export const getResumeService = (studentId: string, tenantId: string) =>
  prisma.placementResume.findFirst({ where: { tenantId, studentId } });

// ─── Eligibility check — structured filter against PlacementDrive ───
export const checkEligibilityService = async (driveId: string, studentId: string, tenantId: string) => {
  const drive = await prisma.placementDrive.findFirst({ where: { id: driveId, tenantId, isDeleted: false } });
  if (!drive) throw new Error("Placement drive not found");
  const resume = await prisma.placementResume.findFirst({ where: { tenantId, studentId } });
  if (!resume) return { eligible: false, reason: "No resume/profile found — CGPA, branch and backlog data required." };

  if (drive.minCgpa != null && (resume.cgpaSnapshot == null || resume.cgpaSnapshot < drive.minCgpa)) {
    return { eligible: false, reason: `Minimum CGPA ${drive.minCgpa} required` };
  }
  if (drive.maxBacklogs != null && (resume.backlogsSnapshot ?? 0) > drive.maxBacklogs) {
    return { eligible: false, reason: `Maximum ${drive.maxBacklogs} backlog(s) allowed` };
  }
  if (drive.eligibleBranches?.length && resume.branchSnapshot && !drive.eligibleBranches.includes(resume.branchSnapshot)) {
    return { eligible: false, reason: `Branch "${resume.branchSnapshot}" not eligible for this drive` };
  }
  return { eligible: true };
};

// ─── Round tracking ───
export const createRoundService = async (driveId: string, data: any, tenantId: string) => {
  const drive = await prisma.placementDrive.findFirst({ where: { id: driveId, tenantId, isDeleted: false } });
  if (!drive) throw new Error("Placement drive not found");
  if (!data.roundName || data.roundNumber === undefined) throw new Error("roundName and roundNumber are required");
  return prisma.placementRound.create({
    data: { tenantId, driveId, roundName: data.roundName, roundNumber: Number(data.roundNumber), roundDate: data.roundDate ? new Date(data.roundDate) : null },
  });
};

export const getRoundsService = (driveId: string, tenantId: string) =>
  prisma.placementRound.findMany({ where: { tenantId, driveId }, orderBy: { roundNumber: "asc" } });

export const setRoundResultService = async (recordId: string, roundId: string, data: any, tenantId: string) => {
  const record = await prisma.placementRecord.findFirst({ where: { id: recordId, tenantId, isDeleted: false } });
  if (!record) throw new Error("Placement record not found");
  const round = await prisma.placementRound.findFirst({ where: { id: roundId, tenantId } });
  if (!round) throw new Error("Placement round not found");
  return prisma.placementRoundResult.upsert({
    where: { tenantId_recordId_roundId: { tenantId, recordId, roundId } },
    update: { status: data.status || "PENDING", remarks: data.remarks || null },
    create: { tenantId, recordId, roundId, status: data.status || "PENDING", remarks: data.remarks || null },
  });
};

export const getRoundResultsService = (recordId: string, tenantId: string) =>
  prisma.placementRoundResult.findMany({ where: { tenantId, recordId }, include: { round: true } });

// ─── Offer vault ───
export const createOfferService = async (data: any, tenantId: string) => {
  if (!data.recordId) throw new Error("recordId is required");
  const record = await prisma.placementRecord.findFirst({ where: { id: data.recordId, tenantId, isDeleted: false } });
  if (!record) throw new Error("Placement record not found");
  return prisma.placementOffer.create({
    data: {
      tenantId,
      recordId: data.recordId,
      driveId: record.driveId,
      studentId: record.studentId,
      designation: data.designation || null,
      ctc: data.ctc !== undefined && data.ctc !== "" ? Number(data.ctc) : null,
      offerLetterUrl: data.offerLetterUrl || null,
    },
  });
};

export const getOffersService = (tenantId: string, studentId?: string) =>
  prisma.placementOffer.findMany({ where: { tenantId, isDeleted: false, ...(studentId && { studentId }) }, orderBy: { offerDate: "desc" } });

export const updateOfferStatusService = async (offerId: string, status: string, tenantId: string) => {
  const offer = await prisma.placementOffer.findFirst({ where: { id: offerId, tenantId, isDeleted: false } });
  if (!offer) throw new Error("Offer not found");
  if (!["ISSUED", "ACCEPTED", "DECLINED", "WITHDRAWN"].includes(status)) throw new Error("Invalid status");
  return prisma.placementOffer.update({ where: { id: offerId }, data: { status } });
};

// ─── Internship logs ───
export const createInternshipService = async (data: any, tenantId: string) => {
  if (!data.studentId || !data.companyName || !data.startDate) throw new Error("studentId, companyName and startDate are required");
  const student = await prisma.student.findFirst({ where: { id: data.studentId, tenantId, isDeleted: false } });
  if (!student) throw new Error("Student not found for this tenant");
  return prisma.internshipRecord.create({
    data: {
      tenantId,
      studentId: data.studentId,
      companyName: data.companyName,
      role: data.role || null,
      startDate: new Date(data.startDate),
      endDate: data.endDate ? new Date(data.endDate) : null,
      stipend: data.stipend !== undefined && data.stipend !== "" ? Number(data.stipend) : null,
      certificateUrl: data.certificateUrl || null,
    },
  });
};

export const getInternshipsService = (tenantId: string, studentId?: string) =>
  prisma.internshipRecord.findMany({ where: { tenantId, isDeleted: false, ...(studentId && { studentId }) }, orderBy: { startDate: "desc" } });

export const updateInternshipService = async (id: string, data: any, tenantId: string) => {
  const existing = await prisma.internshipRecord.findFirst({ where: { id, tenantId, isDeleted: false } });
  if (!existing) throw new Error("Internship record not found");
  return prisma.internshipRecord.update({
    where: { id },
    data: {
      ...(data.status !== undefined && { status: data.status }),
      ...(data.endDate !== undefined && { endDate: data.endDate ? new Date(data.endDate) : null }),
      ...(data.certificateUrl !== undefined && { certificateUrl: data.certificateUrl || null }),
    },
  });
};

// ─── Placement analytics ───
export const getPlacementAnalyticsService = async (tenantId: string) => {
  const [totalDrives, totalRecords, selected, offersAccepted, avgCtcAgg] = await Promise.all([
    prisma.placementDrive.count({ where: { tenantId, isDeleted: false } }),
    prisma.placementRecord.count({ where: { tenantId, isDeleted: false } }),
    prisma.placementRecord.count({ where: { tenantId, isDeleted: false, status: "SELECTED" } }),
    prisma.placementOffer.count({ where: { tenantId, isDeleted: false, status: "ACCEPTED" } }),
    prisma.placementOffer.aggregate({ where: { tenantId, isDeleted: false, ctc: { not: null } }, _avg: { ctc: true }, _max: { ctc: true } }),
  ]);
  return {
    totalDrives,
    totalApplications: totalRecords,
    totalSelected: selected,
    totalOffersAccepted: offersAccepted,
    averageCtc: avgCtcAgg._avg.ctc || 0,
    highestCtc: avgCtcAgg._max.ctc || 0,
  };
};
