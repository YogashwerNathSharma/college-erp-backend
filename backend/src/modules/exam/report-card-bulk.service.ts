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
    where: { classId: exam.classId, tenantId, isActive: true, isDeleted: false },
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

// ─────────────────────────────────────────────────────
// Batched saves (speed). Before: one upsert per student × skill, one after
// another (40 students × 8 skills = 320 round trips). Now: 1 read, 1 insert
// for new rows, and updates only for rows whose value actually changed
// (20 at a time). Result in the database is the same as the old upserts.
// ─────────────────────────────────────────────────────
const UPDATE_BATCH = 20;
const nz = (v: any) => (v === undefined ? null : v);

async function runInBatches(items: any[], fn: (x: any) => Promise<any>) {
  for (let i = 0; i < items.length; i += UPDATE_BATCH) await Promise.all(items.slice(i, i + UPDATE_BATCH).map(fn));
}

export async function saveLifeSkillRowsBatched(
  tenantId: string,
  academicYearId: string,
  rows: { studentId: string; skillName: string; term1Value?: string | null; term2Value?: string | null }[]
): Promise<number> {
  const byKey = new Map<string, any>();
  for (const r of rows || []) {
    const skillName = String(r.skillName || "").trim();
    if (!r.studentId || !skillName) continue;
    byKey.set(`${r.studentId}|${skillName}`, { studentId: r.studentId, skillName, term1Value: nz(r.term1Value), term2Value: nz(r.term2Value) });
  }
  const list = [...byKey.values()];
  if (!list.length) return 0;
  const existing: any[] = await prisma.reportCardLifeSkill.findMany({
    where: { tenantId, academicYearId, studentId: { in: [...new Set(list.map((r) => r.studentId))] }, skillName: { in: [...new Set(list.map((r) => r.skillName))] } },
    select: { id: true, studentId: true, skillName: true, term1Value: true, term2Value: true },
  });
  const old = new Map<string, any>();
  for (const e of existing) old.set(`${e.studentId}|${e.skillName}`, e);
  const toCreate: any[] = [];
  const toUpdate: any[] = [];
  for (const r of list) {
    const e = old.get(`${r.studentId}|${r.skillName}`);
    if (!e) toCreate.push({ tenantId, academicYearId, ...r });
    else if (nz(e.term1Value) !== r.term1Value || nz(e.term2Value) !== r.term2Value) toUpdate.push({ id: e.id, term1Value: r.term1Value, term2Value: r.term2Value });
  }
  if (toCreate.length) {
    try {
      await prisma.reportCardLifeSkill.createMany({ data: toCreate });
    } catch {
      // someone saved the same rows at the same moment → fall back to upserts
      await runInBatches(toCreate, (r) => prisma.reportCardLifeSkill.upsert({
        where: { tenantId_studentId_academicYearId_skillName: { tenantId, studentId: r.studentId, academicYearId, skillName: r.skillName } },
        create: r,
        update: { term1Value: r.term1Value, term2Value: r.term2Value },
      }));
    }
  }
  await runInBatches(toUpdate, (u) => prisma.reportCardLifeSkill.update({ where: { id: u.id, tenantId }, data: { term1Value: u.term1Value, term2Value: u.term2Value } }));
  return list.length;
}

const HEALTH_FIELDS = ["height", "weight", "bloodGroup", "dentalHygiene"] as const;

async function saveHealthRowsBatched(tenantId: string, academicYearId: string, rows: any[]): Promise<number> {
  const byStudent = new Map<string, any>();
  for (const h of rows || []) {
    if (!h || !h.studentId) continue;
    const v: any = { studentId: h.studentId };
    for (const f of HEALTH_FIELDS) v[f] = nz(h[f]);
    byStudent.set(h.studentId, v);
  }
  const list = [...byStudent.values()];
  if (!list.length) return 0;
  const existing: any[] = await prisma.reportCardHealth.findMany({
    where: { tenantId, academicYearId, studentId: { in: list.map((r) => r.studentId) } },
    select: { id: true, studentId: true, height: true, weight: true, bloodGroup: true, dentalHygiene: true },
  });
  const old = new Map<string, any>();
  for (const e of existing) if (!old.has(e.studentId)) old.set(e.studentId, e);
  const toCreate: any[] = [];
  const toUpdate: any[] = [];
  for (const r of list) {
    const e = old.get(r.studentId);
    const data: any = {};
    for (const f of HEALTH_FIELDS) data[f] = r[f];
    if (!e) toCreate.push({ tenantId, academicYearId, studentId: r.studentId, ...data });
    else if (HEALTH_FIELDS.some((f) => nz(e[f]) !== r[f])) toUpdate.push({ id: e.id, data });
  }
  if (toCreate.length) {
    try {
      await prisma.reportCardHealth.createMany({ data: toCreate });
    } catch {
      await runInBatches(toCreate, (r) => prisma.reportCardHealth.upsert({
        where: { tenantId_studentId_academicYearId: { tenantId, studentId: r.studentId, academicYearId } },
        create: r,
        update: { height: r.height, weight: r.weight, bloodGroup: r.bloodGroup, dentalHygiene: r.dentalHygiene },
      }));
    }
  }
  await runInBatches(toUpdate, (u) => prisma.reportCardHealth.update({ where: { id: u.id, tenantId }, data: u.data }));
  return list.length;
}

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

  await saveLifeSkillRowsBatched(tenantId, exam.academicYearId, valid);
  const saved = valid.length;

  // Same 4 health fields as the single-student Class Teacher Evaluation
  // screen, saved here too so the whole form can be filled for the whole
  // class in one place. Only height/weight/bloodGroup/dentalHygiene are
  // touched — other health fields (remark, promotion status, etc.) are
  // untouched by this bulk screen and keep whatever the single-student
  // screen last saved for them.
  const validHealth = (healthRows || []).filter((h) => h && h.studentId && allowed.has(h.studentId));
  const healthSaved = await saveHealthRowsBatched(tenantId, exam.academicYearId, validHealth);

  return { saved, skipped: (rows || []).length - valid.length, healthSaved };
};
