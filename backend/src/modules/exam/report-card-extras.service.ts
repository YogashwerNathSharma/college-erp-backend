// report-card-extras.service.ts
// Life Skills + Health data for the report card. Everything is stored in the
// database (no hard-coded skill names). Tenant-scoped.

import prisma from "../../utils/prisma";
import { resolveReportCardTermNames } from "./report-card-print-data.service";
import { saveLifeSkillRowsBatched } from "./report-card-bulk.service";

export interface LifeSkillInput {
  skillName: string;
  term1Value?: string | null;
  term2Value?: string | null;
}

export interface HealthInput {
  height?: string | null;
  weight?: string | null;
  bloodGroup?: string | null;
  dentalHygiene?: string | null;
  passedPromotedToClass?: string | null;
  schoolReopen?: string | null;
  totalWorkingDays?: string | null;
  totalPresents?: string | null;
  classTeacherRemark?: string | null;
}

// A report-card extras row is valid only for a student actively enrolled
// in the requested tenant and academic year. Never trust the URL studentId
// alone: historical or foreign-year IDs must not create orphaned annual data.
const assertStudentEnrollment = async (studentId: string, academicYearId: string, tenantId: string) => {
  const enrollment = await prisma.enrollment.findFirst({
    where: {
      studentId,
      academicYearId,
      tenantId,
      status: "active",
      isDeleted: false,
    },
    select: { id: true },
  });
  if (!enrollment) {
    const error: any = new Error("Student is not actively enrolled in the selected academic year");
    error.statusCode = 404;
    throw error;
  }
};

export const getReportCardExtrasService = async (
  studentId: string,
  academicYearId: string,
  tenantId: string
) => {
  await assertStudentEnrollment(studentId, academicYearId, tenantId);
  const [lifeSkills, health, termNames] = await Promise.all([
    prisma.reportCardLifeSkill.findMany({
      where: { tenantId, studentId, academicYearId },
      orderBy: { createdAt: "asc" },
    }),
    prisma.reportCardHealth.findFirst({
      where: { tenantId, studentId, academicYearId },
    }),
    resolveReportCardTermNames(tenantId, academicYearId),
  ]);
  return { lifeSkills, health, termNames };
};

export const saveLifeSkillsService = async (
  studentId: string,
  academicYearId: string,
  skills: LifeSkillInput[],
  tenantId: string
) => {
  await assertStudentEnrollment(studentId, academicYearId, tenantId);
  const clean = (skills || []).filter((s) => s && s.skillName && s.skillName.trim());
  await saveLifeSkillRowsBatched(tenantId, academicYearId, clean.map((x) => ({ studentId, ...x })));
  return { saved: clean.length };
};

export const saveHealthService = async (
  studentId: string,
  academicYearId: string,
  data: HealthInput,
  tenantId: string
) => {
  await assertStudentEnrollment(studentId, academicYearId, tenantId);
  const values = {
    height: data.height ?? null,
    weight: data.weight ?? null,
    bloodGroup: data.bloodGroup ?? null,
    dentalHygiene: data.dentalHygiene ?? null,
    passedPromotedToClass: data.passedPromotedToClass ?? null,
    schoolReopen: data.schoolReopen ?? null,
    totalWorkingDays: data.totalWorkingDays ?? null,
    totalPresents: data.totalPresents ?? null,
    classTeacherRemark: data.classTeacherRemark ?? null,
  };
  return prisma.reportCardHealth.upsert({
    where: {
      tenantId_studentId_academicYearId: { tenantId, studentId, academicYearId },
    },
    create: { tenantId, studentId, academicYearId, ...values },
    update: values,
  });
};
