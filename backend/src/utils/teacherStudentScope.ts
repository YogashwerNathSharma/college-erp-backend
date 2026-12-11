import prisma from "../utils/prisma";

//////////////////////////////////////////////////////
// Teacher student scope
// For a logged-in TEACHER in the current academic year, returns:
//   - sectionIds:      sections where this teacher is the CLASS TEACHER
//   - sectionClassIds: the classes those sections belong to
//   - classIds:        classes assigned to the teacher (TeacherClass)
// Non-teacher roles return null (= no restriction, existing behaviour).
// If the teacher has no record for the year, all lists are empty.
//////////////////////////////////////////////////////
export type TeacherStudentScope = {
  classIds: string[];
  sectionIds: string[];
  sectionClassIds: string[];
};

const computeTeacherStudentScope = async (
  user: { userId?: string; role?: string; tenantId?: string } | undefined,
  academicYearId: string | undefined
): Promise<TeacherStudentScope | null> => {
  if (!user || user.role !== "TEACHER") return null;
  const empty: TeacherStudentScope = { classIds: [], sectionIds: [], sectionClassIds: [] };
  if (!user.userId || !user.tenantId || !academicYearId) return empty;

  const login = await prisma.user.findFirst({
    where: { id: user.userId, tenantId: user.tenantId },
    select: { email: true },
  });
  if (!login?.email) return empty;

  const teacher = await prisma.teacher.findFirst({
    where: {
      email: { equals: login.email, mode: "insensitive" },
      tenantId: user.tenantId,
      academicYearId,
      isDeleted: false,
    },
    select: { id: true },
  });
  if (!teacher) return empty;

  const [links, sections] = await Promise.all([
    prisma.teacherClass.findMany({
      where: { teacherId: teacher.id, isDeleted: false },
      select: { classId: true },
    }),
    prisma.section.findMany({
      where: { tenantId: user.tenantId, academicYearId, classTeacherId: teacher.id, isActive: true },
      select: { id: true, classId: true },
    }),
  ]);

  return {
    classIds: links.map((l) => l.classId),
    sectionIds: sections.map((s) => s.id),
    sectionClassIds: Array.from(new Set(sections.map((s) => s.classId))),
  };
};

// ⚡ Perf: my-class / student lists call this on every request (4 DB queries
// in sequence). Cache per teacher + academic year for 60s and share one
// in-flight lookup between concurrent requests. Class-teacher reassignment
// shows up within 60s at most.
const _scopeCache = new Map<string, { data: TeacherStudentScope; expires: number }>();
const _scopeInflight = new Map<string, Promise<TeacherStudentScope>>();
const SCOPE_TTL_MS = 60 * 1000;

const copyScope = (s: TeacherStudentScope): TeacherStudentScope => ({
  ...s,
  classIds: [...s.classIds],
  sectionIds: [...s.sectionIds],
  sectionClassIds: [...s.sectionClassIds],
});

export const getTeacherStudentScope = async (
  user: { userId?: string; role?: string; tenantId?: string } | undefined,
  academicYearId: string | undefined
): Promise<TeacherStudentScope | null> => {
  if (!user || user.role !== "TEACHER") return null;
  if (!user.userId || !user.tenantId || !academicYearId) return computeTeacherStudentScope(user, academicYearId);

  const key = `${user.tenantId}:${user.userId}:${academicYearId}`;
  const hit = _scopeCache.get(key);
  if (hit && hit.expires > Date.now()) return copyScope(hit.data);

  let pending = _scopeInflight.get(key);
  if (!pending) {
    pending = computeTeacherStudentScope(user, academicYearId)
      .then((data) => {
        if (data) _scopeCache.set(key, { data, expires: Date.now() + SCOPE_TTL_MS });
        return data as TeacherStudentScope;
      })
      .finally(() => _scopeInflight.delete(key));
    _scopeInflight.set(key, pending);
  }
  const data = await pending;
  return data ? copyScope(data) : data;
};

/** Clear cached teacher scopes (call after class-teacher / teacher-class changes). */
export const clearTeacherStudentScopeCache = () => _scopeCache.clear();
