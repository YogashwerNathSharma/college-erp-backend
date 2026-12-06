// report-card-bulk.service.ts
// Bulk life-skill entry for a whole exam/class at once (Marks Entry style).
// Scope: tenant + exam (which fixes class and academic year).

import prisma from "../../utils/prisma";
import { resolveReportCardTermNames } from "./report-card-print-data.service";

// Students of this exam's class (and section, if the exam is section-wise),
// same rule as Marks Entry.
const examStudentIds = async (examId: string, tenantId: string) => {
  const exam = await prisma.exam.findFirst({ where: { id: examId, tenantId, isDeleted: false } });
  if (!exam) throw new Error("Exam not found");
  const enrollments = await prisma.enrollment.findMany({
    where: {
      classId: exam.classId,
      ...(exam.sectionId && { sectionId: exam.sectionId }),
      academicYearId: exam.academicYearId,
      tenantId,
      status: "active",
      isDeleted: false,
    },
    select: { studentId: true, sectionId: true },
  });
  // studentId -> sectionId, so the whole-class entry screen can offer a
  // Section filter (same data shape as Marks Entry's register).
  const sectionByStudent = new Map<string, string | null>();
  for (const e of enrollments as any[]) {
    if (!sectionByStudent.has(e.studentId)) sectionByStudent.set(e.studentId, e.sectionId || null);
  }
  // ALL sections of this exam's class (from the Section master), not just
  // the ones that happen to have an enrolled student right now — so the
  // filter dropdown always offers every section of the class, even one
  // with zero students currently showing in this register.
  const sectionRows = await prisma.section.findMany({
    where: { classId: exam.classId, tenantId, isActive: true },
    select: { id: true, name: true },
  });
  const sectionNameById = new Map(sectionRows.map((s: any) => [s.id, s.name]));
  const sectionsList = sectionRows.map((s: any) => ({ id: s.id, name: s.name })).sort((a: any, b: any) => a.name.localeCompare(b.name));
  return { exam, studentIds: enrollments.map((e) => e.studentId), sectionByStudent, sectionNameById, sectionsList };
};

// Returns the skills for this exam (template skills if set, else all active
// skills of the same class and academic year) plus every student's saved values.
export const getBulkLifeSkillsService = async (examId: string, tenantId: string) => {
  const { exam, studentIds, sectionByStudent, sectionNameById, sectionsList } = await examStudentIds(examId, tenantId);

  const template = await prisma.reportCardTemplate.findFirst({
    where: { tenantId, examId },
    include: { skills: { orderBy: { sortOrder: "asc" } } },
  });

  const masters = await prisma.reportCardSkillMaster.findMany({
    where: {
      tenantId,
      academicYearId: exam.academicYearId,
      classId: exam.classId,
      isActive: true,
    },
    orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }],
  });
  const masterById = new Map(masters.map((m) => [m.id, m]));

  const skills = template?.skills?.length
    ? template.skills
        .map((ts) => masterById.get(ts.skillId))
        .filter(Boolean)
        .map((m: any) => ({ id: m.id, name: m.name }))
    : masters.map((m) => ({ id: m.id, name: m.name }));

  const saved = await prisma.reportCardLifeSkill.findMany({
    where: {
      tenantId,
      academicYearId: exam.academicYearId,
      studentId: { in: studentIds },
    },
  });

  const students = await prisma.student.findMany({
    where: { id: { in: studentIds }, tenantId, isDeleted: false },
    select: { id: true, firstName: true, lastName: true, admissionNo: true },
  });

  // Health fields (Height, Weight, Blood Group, Dental Hygiene) alongside
  // the skills, so the whole Class Teacher Evaluation can be filled in
  // ONE place for the whole class instead of needing the separate
  // per-student screen just for these four fields.
  const healthRows = await prisma.reportCardHealth.findMany({
    where: { tenantId, academicYearId: exam.academicYearId, studentId: { in: studentIds } },
  });
  // Explicit `any` value type: without it, TS widens the map to the
  // Prisma result's inferred shape and later `.height`/`.weight`/etc
  // property access fails with TS2339 (confirmed — broke the Render build).
  const healthByStudent = new Map<string, any>(healthRows.map((h: any) => [h.studentId, h]));
  const health = studentIds.map((sid) => ({
    studentId: sid,
    height: healthByStudent.get(sid)?.height || "",
    weight: healthByStudent.get(sid)?.weight || "",
    bloodGroup: healthByStudent.get(sid)?.bloodGroup || "",
    dentalHygiene: healthByStudent.get(sid)?.dentalHygiene || "",
  }));

  const termNames = await resolveReportCardTermNames(tenantId, exam.academicYearId);

  return {
    skills,
    termNames,
    students: students.map((s) => ({
      studentId: s.id,
      studentName: `${s.firstName || ""} ${s.lastName || ""}`.trim(),
      admissionNo: s.admissionNo || "",
      sectionId: sectionByStudent.get(s.id) || null,
      sectionName: sectionNameById.get(sectionByStudent.get(s.id) as string) || "",
    })),
    sections: sectionsList,
    values: saved.map((v) => ({
      studentId: v.studentId,
      skillName: v.skillName,
      term1Value: v.term1Value,
      term2Value: v.term2Value,
    })),
    health,
  };
};

// Save many students x many skills in one request.
// rows: [{ studentId, skillName, term1Value, term2Value }]
export const saveBulkLifeSkillsService = async (
  examId: string,
  rows: { studentId: string; skillName: string; term1Value?: string | null; term2Value?: string | null }[],
  tenantId: string,
  healthRows?: { studentId: string; height?: string | null; weight?: string | null; bloodGroup?: string | null; dentalHygiene?: string | null }[]
) => {
  const { exam, studentIds } = await examStudentIds(examId, tenantId);
  const allowed = new Set(studentIds);
  const valid = (rows || []).filter(
    (r) => r && r.studentId && r.skillName && allowed.has(r.studentId)
  );

  let saved = 0;
  for (const r of valid) {
    await prisma.reportCardLifeSkill.upsert({
      where: {
        tenantId_studentId_academicYearId_skillName: {
          tenantId,
          studentId: r.studentId,
          academicYearId: exam.academicYearId,
          skillName: r.skillName.trim(),
        },
      },
      create: {
        tenantId,
        studentId: r.studentId,
        academicYearId: exam.academicYearId,
        skillName: r.skillName.trim(),
        term1Value: r.term1Value ?? null,
        term2Value: r.term2Value ?? null,
      },
      update: {
        term1Value: r.term1Value ?? null,
        term2Value: r.term2Value ?? null,
      },
    });
    saved++;
  }

  // Same 4 health fields as the single-student Class Teacher Evaluation
  // screen, saved here too so the whole form can be filled for the whole
  // class in one place. Only height/weight/bloodGroup/dentalHygiene are
  // touched — other health fields (remark, promotion status, etc.) are
  // untouched by this bulk screen and keep whatever the single-student
  // screen last saved for them.
  let healthSaved = 0;
  const validHealth = (healthRows || []).filter((h) => h && h.studentId && allowed.has(h.studentId));
  for (const h of validHealth) {
    await prisma.reportCardHealth.upsert({
      where: { tenantId_studentId_academicYearId: { tenantId, studentId: h.studentId, academicYearId: exam.academicYearId } },
      create: {
        tenantId, studentId: h.studentId, academicYearId: exam.academicYearId,
        height: h.height ?? null, weight: h.weight ?? null, bloodGroup: h.bloodGroup ?? null, dentalHygiene: h.dentalHygiene ?? null,
      },
      update: {
        height: h.height ?? null, weight: h.weight ?? null, bloodGroup: h.bloodGroup ?? null, dentalHygiene: h.dentalHygiene ?? null,
      },
    });
    healthSaved++;
  }

  return { saved, skipped: (rows || []).length - valid.length, healthSaved };
};
