import { getPagination } from "../../utils/pagination";
import prisma from "../../utils/prisma";
import { buildPaginationMeta } from "../../utils/pagination";
import { academicStartYear, generateUniqueTeacherEmail } from "../../utils/teacherEmail";

const resolveTeacherSubjectRows = async (
  db: any, teacherId: string, subjectIds: string[], classIds: string[], tenantId: string,
  academicYearId?: string, assignments?: Array<{ subjectId: string; classId: string }>
) => {
  const pairs = Array.isArray(assignments) && assignments.length
    ? assignments.map(a => ({ subjectId: a.subjectId, classId: a.classId })).filter(a => a.subjectId && a.classId)
    : [...new Set((subjectIds || []).filter(Boolean))].map(subjectId => ({ subjectId, classId: "" }));
  if (!pairs.length) return [];
  const uniqueSubjectIds = [...new Set(pairs.map(p => p.subjectId))];
  const selectedClassIds = new Set((classIds || []).filter(Boolean));
  const subjects = await db.subject.findMany({
    where: { id: { in: uniqueSubjectIds }, tenantId, ...(academicYearId ? { academicYearId } : {}) },
    select: { id: true, classId: true, academicYearId: true },
  });
  if (subjects.length !== uniqueSubjectIds.length) throw new Error("One or more selected subjects do not belong to the selected academic year");
  const subjectMap = new Map(subjects.map((s: any) => [s.id, s]));
  const seen = new Set<string>();
  return pairs.map(pair => {
    const subject: any = subjectMap.get(pair.subjectId);
    if (!subject) throw new Error("Invalid subject assignment");
    if (pair.classId && pair.classId !== subject.classId) throw new Error("Selected subject does not belong to the selected class");
    if (selectedClassIds.size && !selectedClassIds.has(subject.classId)) throw new Error("Selected subject and class do not match");
    const key = `${teacherId}:${subject.id}`;
    if (seen.has(key)) throw new Error("Duplicate subject assignment");
    seen.add(key);
    // Persist the exact class/subject pair. TeacherSubject has a required classId.
    return { teacherId, subjectId: subject.id, classId: subject.classId };
  });
};

const assignmentSubjectIds = (data: any): string[] =>
  Array.isArray(data.assignments) ? Array.from(new Set<string>(data.assignments.map((a: any) => a?.subjectId).filter((id: unknown): id is string => typeof id === "string" && id.length > 0))) : [];
const assignmentClassIds = (data: any): string[] =>
  Array.isArray(data.assignments) ? Array.from(new Set<string>(data.assignments.map((a: any) => a?.classId).filter((id: unknown): id is string => typeof id === "string" && id.length > 0))) : [];

export const createTeacher = async (data: any, tenantId: string) => {
  const assignmentIds = assignmentSubjectIds(data), assignmentClasses = assignmentClassIds(data);
  const subjectIds = data.subjectIds?.length ? data.subjectIds : assignmentIds;
  const classIds = data.classIds?.length ? data.classIds : assignmentClasses;
  if (!data.academicYearId) throw new Error("Academic year is required");
  const year = await prisma.academicYear.findFirst({ where: { id: data.academicYearId, tenantId } });
  if (!year) throw new Error("Invalid academic year");
  // Email is no longer typed by the admin: it is generated as
  // firstname+lastname+year@rms.com (see utils/teacherEmail.ts).
  // Duplicate protection therefore uses name + phone in the same year.
  if (data.phone) {
    const dup = await prisma.teacher.findFirst({ where: { tenantId, academicYearId: data.academicYearId, phone: data.phone,
      firstName: { equals: String(data.firstName || "").trim(), mode: "insensitive" }, lastName: { equals: String(data.lastName || "").trim(), mode: "insensitive" } } });
    if (dup) throw new Error("Teacher already exists with this name and phone");
  }
  const teacherEmail = await generateUniqueTeacherEmail(prisma, { firstName: data.firstName, lastName: data.lastName, year: academicStartYear(year) });
  if (subjectIds.length) {
    const subjects = await prisma.subject.findMany({ where: { id: { in: [...new Set(subjectIds)] }, tenantId, academicYearId: data.academicYearId } });
    if (subjects.length !== [...new Set(subjectIds)].length) throw new Error("Invalid subject(s) for selected academic year");
  }
  if (classIds.length) {
    const classes = await prisma.class.findMany({ where: { id: { in: [...new Set(classIds)] }, tenantId, academicYearId: data.academicYearId } });
    if (classes.length !== [...new Set(classIds)].length) throw new Error("Invalid class(es) for selected academic year");
  }
  return prisma.$transaction(async tx => {
    const teacher = await tx.teacher.create({ data: {
      firstName: data.firstName, lastName: String(data.lastName || "").trim(), name: `${String(data.firstName || "").trim()} ${String(data.lastName || "").trim()}`.trim(),
      email: teacherEmail, phone: data.phone, gender: data.gender || null, dob: data.dob ? new Date(data.dob) : null,
      employeeId: data.employeeId || null, maritalStatus: data.maritalStatus || null, photoUrl: data.photoUrl || null,
      address: data.address || null, bankAccountNumber: data.bankAccountNumber || null, bankIFSC: data.bankIFSC || null, bankName: data.bankName || null,
      tenantId, academicYearId: data.academicYearId,
    } });
    if (subjectIds.length) {
      const rows = await resolveTeacherSubjectRows(tx, teacher.id, subjectIds, classIds, tenantId, data.academicYearId, data.assignments);
      if (rows.length) await tx.teacherSubject.createMany({ data: rows });
    }
    if (classIds.length) {
      let classSections: any = data.classSections;
      if (typeof classSections === "string") { try { classSections = JSON.parse(classSections); } catch { classSections = {}; } }
      const wanted = [...new Set(Object.values(classSections || {}).flat().filter(Boolean).map(String))] as string[];
      const valid = wanted.length ? await tx.section.findMany({ where: { id: { in: wanted }, tenantId, academicYearId: data.academicYearId }, select: { id: true, classId: true } }) : [];
      const sectionsFor = (classId: string) => valid.filter((s: any) => s.classId === classId && (classSections?.[classId] || []).includes(s.id)).map((s: any) => s.id);
      await tx.teacherClass.createMany({ data: [...new Set(classIds)].map((classId: string) => ({ teacherId: teacher.id, classId, sectionIds: sectionsFor(classId) })) });
    }
    return teacher;
  });
};

export const getTeachers = async (query: any, tenantId: string) => {
  // ?all=1 → full list for dropdowns (Assign Subject, Leave, Salary, Timetable...). Default page size is only 10.
  const wantAll = ["1", "true", "yes"].includes(String(query.all || "").toLowerCase());
  const { skip, limit, page } = wantAll ? { skip: 0, limit: 2000, page: 1 } : getPagination(query), search = query.search?.trim() || "";
  const whereClause: any = { tenantId, isDeleted: false };
  // Only teachers of the selected session
  if (query.academicYearId) whereClause.academicYearId = query.academicYearId;
  // ?status=active (default) | inactive | all — old records have no isActive field = active
  const st = String(query.status || "active").toLowerCase();
  if (st === "inactive") whereClause.isActive = false;
  else if (st !== "all") whereClause.AND = [ACTIVE_TEACHER];
  if (search) whereClause.OR = [
    { name: { contains: search, mode: "insensitive" } }, { firstName: { contains: search, mode: "insensitive" } },
    { lastName: { contains: search, mode: "insensitive" } }, { email: { contains: search, mode: "insensitive" } },
    { phone: { contains: search, mode: "insensitive" } }, { employeeId: { contains: search, mode: "insensitive" } },
  ];
  // Fetch flat teachers + total + lookup tables in parallel (avoids slow 4-level MongoDB/Prisma nested joins)
  const [rawTeachers, total, allSubjects, allClasses, allSections] = await Promise.all([
    prisma.teacher.findMany({ where: whereClause, orderBy: { createdAt: "desc" }, skip, take: limit }),
    prisma.teacher.count({ where: whereClause }),
    prisma.subject.findMany({ where: { tenantId } }),
    prisma.class.findMany({ where: { tenantId } }),
    prisma.section.findMany({
      where: { tenantId, ...(query.academicYearId ? { academicYearId: query.academicYearId } : {}) },
      select: { name: true, classId: true, classTeacherId: true },
    }),
  ]);
  const ctIds = rawTeachers.map((t: any) => t.id);
  const [tsRows, tcRows] = ctIds.length
    ? await Promise.all([
        prisma.teacherSubject.findMany({ where: { teacherId: { in: ctIds }, isDeleted: false }, select: { teacherId: true, subjectId: true, classId: true } }),
        prisma.teacherClass.findMany({ where: { teacherId: { in: ctIds }, isDeleted: false }, select: { teacherId: true, classId: true, sectionIds: true } }),
      ])
    : [[], []];

  const subjectById = new Map<string, any>(allSubjects.map((s: any) => [s.id, s]));
  const classById = new Map<string, any>(allClasses.map((c: any) => [c.id, c]));
  const tsByTeacher = new Map<string, any[]>();
  for (const r of tsRows as any[]) {
    const subj = subjectById.get(r.subjectId);
    if (!subj) continue;
    const arr = tsByTeacher.get(r.teacherId) || [];
    arr.push({ ...subj, classId: r.classId || subj.classId, assignedClassName: classById.get(r.classId)?.name || "" });
    tsByTeacher.set(r.teacherId, arr);
  }
  const tcByTeacher = new Map<string, any[]>();
  for (const r of tcRows as any[]) {
    const cls = classById.get(r.classId);
    if (!cls) continue;
    const arr = tcByTeacher.get(r.teacherId) || [];
    arr.push({ ...cls, sectionIds: r.sectionIds || [] });
    tcByTeacher.set(r.teacherId, arr);
  }
  const ctIdSet = new Set(ctIds.map(String));
  const ctLabel = new Map<string, string>();
  for (const s of allSections as any[]) {
    if (s.classTeacherId && ctIdSet.has(String(s.classTeacherId))) {
      ctLabel.set(String(s.classTeacherId), [classById.get(s.classId)?.name, s.name].filter(Boolean).join(" - "));
    }
  }
  const data = rawTeachers.map((t: any) => ({
    ...t,
    classTeacherOf: ctLabel.get(String(t.id)) || "",
    subjects: tsByTeacher.get(t.id) || [],
    classes: tcByTeacher.get(t.id) || [],
  }));
  return { data, meta: buildPaginationMeta(total, page, limit) };
};

export const getTeacherById = async (id: string, tenantId: string, academicYearId?: string) => {
  const teacher = await prisma.teacher.findFirst({ where: { id, tenantId, isDeleted: false }, include: { subjects: { where: { isDeleted: false }, include: { subject: true } }, classes: { where: { isDeleted: false }, include: { class: true } } } });
  if (!teacher) return null;
  return {
    ...teacher,
    subjects: (teacher.subjects || []).filter((s: any) => s?.subject && (!academicYearId || s.subject.academicYearId === academicYearId)).map((s: any) => ({ ...s.subject, classId: s.subject.classId })),
    classes: (teacher.classes || []).filter((c: any) => c?.class && (!academicYearId || c.class.academicYearId === academicYearId)).map((c: any) => ({ ...c.class, sectionIds: c.sectionIds || [] })),
  };
};

export const updateTeacher = async (id: string, data: any, tenantId: string) => {
  const existing = await prisma.teacher.findFirst({ where: { id, tenantId, isDeleted: false } });
  if (!existing) throw new Error("Teacher not found");
  // Email (login ID) is fixed after creation: the Teacher profile is matched
  // to its login User by email, so changing it here would break the login.
  // Use scripts/migrate-teacher-emails.ts to change emails safely.
  const yearId = data.academicYearId || existing.academicYearId;
  const year = await prisma.academicYear.findFirst({ where: { id: yearId, tenantId } });
  if (!year) throw new Error("Invalid academic year");
  const assignmentIds = assignmentSubjectIds(data), assignmentClasses = assignmentClassIds(data);
  const hasExactAssignments = Array.isArray(data.assignments);
  const subjectIds = data.subjectIds?.length ? data.subjectIds : assignmentIds;
  const classIds = data.classIds?.length ? data.classIds : assignmentClasses;
  if (subjectIds.length) {
    const subjects = await prisma.subject.findMany({ where: { id: { in: [...new Set(subjectIds)] }, tenantId, academicYearId: yearId }, select: { id: true, classId: true, academicYearId: true } });
    if (subjects.length !== [...new Set(subjectIds)].length) throw new Error("Invalid subject(s) for selected academic year");
  }
  if (classIds.length) {
    const classes = await prisma.class.findMany({ where: { id: { in: [...new Set(classIds)] }, tenantId, academicYearId: yearId }, select: { id: true } });
    if (classes.length !== [...new Set(classIds)].length) throw new Error("Invalid class(es) for selected academic year");
  }
  return prisma.$transaction(async tx => {
    const teacher = await tx.teacher.update({ where: { id, tenantId }, data: {
      firstName: data.firstName || existing.firstName, lastName: data.lastName !== undefined ? String(data.lastName).trim() : existing.lastName,
      name: data.firstName ? `${String(data.firstName).trim()} ${data.lastName !== undefined ? String(data.lastName).trim() : existing.lastName || ""}`.trim() : existing.name,
      email: existing.email, phone: data.phone || existing.phone,
      gender: data.gender !== undefined ? data.gender : existing.gender, dob: data.dob ? new Date(data.dob) : existing.dob,
      employeeId: data.employeeId !== undefined ? data.employeeId : existing.employeeId,
      maritalStatus: data.maritalStatus !== undefined ? data.maritalStatus : existing.maritalStatus,
      address: data.address !== undefined ? data.address : existing.address,
      bankAccountNumber: data.bankAccountNumber !== undefined ? data.bankAccountNumber : existing.bankAccountNumber,
      bankIFSC: data.bankIFSC !== undefined ? data.bankIFSC : existing.bankIFSC,
      bankName: data.bankName !== undefined ? data.bankName : existing.bankName,
      photoUrl: data.photoUrl !== undefined ? data.photoUrl : existing.photoUrl, academicYearId: yearId,
    } });
    if (hasExactAssignments || data.subjectIds !== undefined) {
      const rows = (hasExactAssignments || data.subjectIds !== undefined)
        ? await resolveTeacherSubjectRows(tx, id, subjectIds, classIds, tenantId, yearId, data.assignments)
        : [];
      const desiredSubjectIds = new Set(rows.map((r: any) => r.subjectId));
      const current = await tx.teacherSubject.findMany({ where: { teacherId: id, isDeleted: false }, include: { subject: { select: { academicYearId: true } } } });
      for (const rel of current) {
        if (rel.subject?.academicYearId === yearId && !desiredSubjectIds.has(rel.subjectId)) await tx.teacherSubject.update({ where: { id: rel.id }, data: { isDeleted: true, deletedAt: new Date() } });
      }
      for (const row of rows) {
        const existingRel = await tx.teacherSubject.findFirst({ where: { teacherId: id, subjectId: row.subjectId } });
        if (existingRel) await tx.teacherSubject.update({ where: { id: existingRel.id }, data: { isDeleted: false, deletedAt: null, classId: row.classId } });
        else await tx.teacherSubject.create({ data: row });
      }
    }
    if (hasExactAssignments || data.classIds !== undefined) {
      const currentClasses = await tx.teacherClass.findMany({ where: { teacherId: id, isDeleted: false }, include: { class: { select: { academicYearId: true } } } });
      const desiredClassIds = new Set(classIds);
      for (const rel of currentClasses) if (rel.class?.academicYearId === yearId && !desiredClassIds.has(rel.classId)) await tx.teacherClass.update({ where: { id: rel.id }, data: { isDeleted: true, deletedAt: new Date() } });
      for (const classId of desiredClassIds) {
        const existingRel = await tx.teacherClass.findFirst({ where: { teacherId: id, classId } });
        if (existingRel) await tx.teacherClass.update({ where: { id: existingRel.id }, data: { isDeleted: false, deletedAt: null } });
        else await tx.teacherClass.create({ data: { teacherId: id, classId } });
      }
    }
    return teacher;
  });
};

// Old teacher records were saved before isActive existed — treat "not set" as active
export const ACTIVE_TEACHER: any = { OR: [{ isActive: true }, { isActive: { isSet: false } }] };

// Free everything a teacher holds so another teacher can be assigned:
// subjects, class/section links, class-teacher post, timetable periods.
const freeTeacherWork = async (tx: any, id: string, tenantId: string) => {
  const now = new Date();
  const [subjects, classes, classTeacherOf, periods, slots] = await Promise.all([
    tx.teacherSubject.updateMany({ where: { teacherId: id, isDeleted: false }, data: { isDeleted: true, deletedAt: now } }),
    tx.teacherClass.updateMany({ where: { teacherId: id, isDeleted: false }, data: { isDeleted: true, deletedAt: now } }),
    tx.section.updateMany({ where: { tenantId, classTeacherId: id }, data: { classTeacherId: null } }),
    tx.timetable.updateMany({ where: { tenantId, teacherId: id, isDeleted: false }, data: { isDeleted: true, deletedAt: now } }),
    tx.timetableSlot.updateMany({ where: { tenantId, teacherId: id }, data: { teacherId: null } }),
  ]);
  return { subjects: subjects.count, classes: classes.count, classTeacherOf: classTeacherOf.count, periods: periods.count + slots.count };
};

export const setTeacherActive = async (id: string, tenantId: string, active: boolean) => {
  const existing = await prisma.teacher.findFirst({ where: { id, tenantId, isDeleted: false }, select: { id: true, email: true, isActive: true } });
  if (!existing) throw new Error("Teacher not found");
  return prisma.$transaction(async (tx: any) => {
    await tx.teacher.update({ where: { id, tenantId }, data: { isActive: active, deactivatedAt: active ? null : new Date() } });
    // Block / allow this teacher's login
    if (existing.email) await tx.user.updateMany({ where: { tenantId, email: existing.email }, data: { isActive: active } });
    const freed = active ? { subjects: 0, classes: 0, classTeacherOf: 0, periods: 0 } : await freeTeacherWork(tx, id, tenantId);
    return { id, isActive: active, freed };
  });
};

export const deleteTeacher = async (id: string, tenantId: string, academicYearId?: string) => {
  const existing = await prisma.teacher.findFirst({ where: { id, tenantId, isDeleted: false, ...(academicYearId ? { academicYearId } : {}) } });
  if (!existing) throw new Error("Teacher not found");
  await prisma.$transaction(async tx => {
    await tx.teacher.update({ where: { id, tenantId }, data: { isDeleted: true, deletedAt: new Date() } });
    await freeTeacherWork(tx, id, tenantId);
    if (existing.email) await tx.user.updateMany({ where: { tenantId, email: existing.email }, data: { isActive: false } });
  });
};
