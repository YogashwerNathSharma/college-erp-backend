import prisma from "../../utils/prisma";
import { createAdmission } from "../admission/admission.service";

// ============================================
// ENQUIRY SERVICE — Admission CRM (enquiry -> admission funnel)
// Pattern: every query is tenantId-scoped (C1 lesson from the Dec 2026
// security audits); id-only lookups always re-check tenantId first.
// ============================================

const ACTIVE_STATUSES = ["NEW", "CONTACTED", "FOLLOW_UP", "VISIT_SCHEDULED"];

export const listEnquiries = async (
  tenantId: string,
  filters: { status?: string; source?: string; assignedTo?: string; academicYearId?: string; q?: string } = {}
) => {
  const where: any = { tenantId, isDeleted: false };
  if (filters.status) where.status = filters.status;
  if (filters.source) where.source = filters.source;
  if (filters.assignedTo) where.assignedTo = filters.assignedTo;
  if (filters.academicYearId) where.academicYearId = filters.academicYearId;
  if (filters.q) {
    where.OR = [
      { childName: { contains: filters.q, mode: "insensitive" } },
      { parentName: { contains: filters.q, mode: "insensitive" } },
      { parentPhone: { contains: filters.q, mode: "insensitive" } },
    ];
  }

  return prisma.enquiry.findMany({
    where,
    include: { interestedClass: { select: { name: true } } },
    orderBy: { createdAt: "desc" },
    take: 200,
  });
};

export const getEnquiryById = async (tenantId: string, id: string) => {
  const enquiry = await prisma.enquiry.findFirst({
    where: { id, tenantId, isDeleted: false },
    include: {
      interestedClass: { select: { name: true } },
      followUps: { orderBy: { createdAt: "desc" } },
    },
  });
  if (!enquiry) throw new Error("Enquiry not found");
  return enquiry;
};

export const createEnquiry = async (tenantId: string, createdBy: string | undefined, data: any) => {
  const { childName, childDob, parentName, parentPhone, parentEmail, interestedClassId, academicYearId, source, notes, assignedTo } = data;

  if (!childName || !parentName || !parentPhone) {
    throw new Error("Required fields missing: childName, parentName, parentPhone");
  }
  if (!academicYearId) {
    throw new Error("academicYearId is required");
  }

  const academicYear = await prisma.academicYear.findFirst({ where: { id: academicYearId, tenantId } });
  if (!academicYear) throw new Error("Academic Year not found");

  if (interestedClassId) {
    const cls = await prisma.class.findFirst({ where: { id: interestedClassId, tenantId } });
    if (!cls) throw new Error("Class not found");
  }

  return prisma.enquiry.create({
    data: {
      tenantId,
      childName,
      childDob: childDob ? new Date(childDob) : undefined,
      parentName,
      parentPhone,
      parentEmail: parentEmail || undefined,
      interestedClassId: interestedClassId || undefined,
      academicYearId,
      source: source || "WALK_IN",
      status: "NEW",
      assignedTo: assignedTo || undefined,
      notes: notes || undefined,
      createdBy,
    },
  });
};

export const updateEnquiry = async (tenantId: string, id: string, data: any) => {
  const existing = await prisma.enquiry.findFirst({ where: { id, tenantId, isDeleted: false } });
  if (!existing) throw new Error("Enquiry not found");

  if (existing.status === "ADMITTED") {
    throw new Error("This enquiry already converted to admission — it can no longer be edited");
  }

  const allowed = [
    "childName", "childDob", "parentName", "parentPhone", "parentEmail",
    "interestedClassId", "source", "status", "assignedTo", "nextFollowUpAt", "notes",
  ];
  const clean: any = {};
  for (const k of allowed) {
    if (data[k] !== undefined) clean[k] = data[k];
  }
  if (clean.childDob) clean.childDob = new Date(clean.childDob);
  if (clean.nextFollowUpAt) clean.nextFollowUpAt = new Date(clean.nextFollowUpAt);
  // status can only move within the active funnel here — ADMITTED/LOST have their own endpoints
  if (clean.status && !ACTIVE_STATUSES.includes(clean.status)) {
    delete clean.status;
  }

  return prisma.enquiry.update({ where: { id: existing.id }, data: clean });
};

export const addFollowUp = async (tenantId: string, enquiryId: string, doneBy: string | undefined, note: string, nextAction?: string, nextFollowUpAt?: string) => {
  const enquiry = await prisma.enquiry.findFirst({ where: { id: enquiryId, tenantId, isDeleted: false } });
  if (!enquiry) throw new Error("Enquiry not found");
  if (!note) throw new Error("note is required");

  const [followUp] = await prisma.$transaction([
    prisma.enquiryFollowUp.create({
      data: { enquiryId: enquiry.id, tenantId, note, nextAction: nextAction || undefined, doneBy },
    }),
    prisma.enquiry.update({
      where: { id: enquiry.id },
      data: {
        status: enquiry.status === "NEW" ? "CONTACTED" : enquiry.status,
        nextFollowUpAt: nextFollowUpAt ? new Date(nextFollowUpAt) : enquiry.nextFollowUpAt,
      },
    }),
  ]);

  return followUp;
};

export const markLost = async (tenantId: string, id: string, lostReason?: string) => {
  const enquiry = await prisma.enquiry.findFirst({ where: { id, tenantId, isDeleted: false } });
  if (!enquiry) throw new Error("Enquiry not found");
  if (enquiry.status === "ADMITTED") throw new Error("Cannot mark an already-admitted enquiry as lost");

  return prisma.enquiry.update({
    where: { id: enquiry.id },
    data: { status: "LOST", lostReason: lostReason || "Not specified" },
  });
};

// Converts an enquiry into a real Student via the existing admission flow.
// classId/sectionId are supplied at convert time (an Enquiry only tracks
// "interested class", not a confirmed section).
export const convertEnquiryToAdmission = async (
  tenantId: string,
  id: string,
  payload: { classId: string; sectionId: string; feeStructureId?: string; feeAmount?: number; studentOverrides?: any }
) => {
  const enquiry = await prisma.enquiry.findFirst({ where: { id, tenantId, isDeleted: false } });
  if (!enquiry) throw new Error("Enquiry not found");
  if (enquiry.status === "ADMITTED") throw new Error("This enquiry is already converted");
  if (!payload.classId || !payload.sectionId) throw new Error("classId and sectionId are required to convert");

  const [firstName, ...rest] = enquiry.childName.trim().split(/\s+/);
  const lastName = rest.join(" ") || "-";

  const studentPayload = {
    firstName,
    lastName,
    dob: enquiry.childDob || new Date("2010-01-01"),
    fatherName: enquiry.parentName,
    fatherPhone: enquiry.parentPhone,
    email: enquiry.parentEmail || undefined,
    ...(payload.studentOverrides || {}),
  };

  const result = await createAdmission(
    {
      student: studentPayload,
      classId: payload.classId,
      sectionId: payload.sectionId,
      academicYearId: enquiry.academicYearId,
      feeStructureId: payload.feeStructureId,
      feeAmount: payload.feeAmount,
    },
    { tenantId }
  );

  await prisma.enquiry.update({
    where: { id: enquiry.id },
    data: { status: "ADMITTED", convertedStudentId: result.student.id, convertedAt: new Date() },
  });

  return result;
};

// Funnel stats for the Founder dashboard (replaces the previous
// "enquiry data not stored" placeholder in founder.controller.ts).
export const getEnquiryStats = async (tenantId: string, academicYearId?: string) => {
  const where: any = { tenantId, isDeleted: false };
  if (academicYearId) where.academicYearId = academicYearId;

  const byStatus = await prisma.enquiry.groupBy({
    by: ["status"],
    where,
    _count: { _all: true },
  });

  const counts: Record<string, number> = { NEW: 0, CONTACTED: 0, FOLLOW_UP: 0, VISIT_SCHEDULED: 0, ADMITTED: 0, LOST: 0 };
  for (const row of byStatus) counts[row.status] = row._count._all;

  const total = Object.values(counts).reduce((a, b) => a + b, 0);
  const decided = counts.ADMITTED + counts.LOST;
  const conversionRate = decided > 0 ? Number(((counts.ADMITTED / decided) * 100).toFixed(1)) : null;

  return { counts, total, conversionRate };
};
