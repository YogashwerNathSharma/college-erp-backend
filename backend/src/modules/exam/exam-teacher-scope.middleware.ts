// exam-teacher-scope.middleware.ts
// A9: a TEACHER may only see / save exam data of classes they teach.
// Other roles (ADMIN, PRINCIPAL, SUPER_ADMIN …) are not affected.
//
// Allowed for a teacher, in the exam's academic year:
//   • whole class  → class linked in TeacherClass or TeacherSubject
//   • own section  → section where the teacher is CLASS TEACHER
//     (if that is their only link to the class, marks/report cards are
//      limited to students of that section)
// Uses the same teacher lookup as /api/section/my-class.

import prisma from "../../utils/prisma";
import { getTeacherStudentScope } from "../../utils/teacherStudentScope";

type Access = { fullClass: Set<string>; sectionIds: Set<string>; sectionClassIds: Set<string> };

const deny = (res: any, msg = "You can only access exams of your own class / subject") =>
  res.status(403).json({ success: false, message: msg });

async function teacherAccess(user: any, academicYearId: string): Promise<Access | null> {
  const scope = await getTeacherStudentScope(user, academicYearId);
  if (scope === null) return null; // not a teacher → no restriction
  let subjectClassIds: string[] = [];
  const login = await prisma.user.findFirst({ where: { id: user.userId, tenantId: user.tenantId }, select: { email: true } });
  if (login?.email) {
    const teacher = await prisma.teacher.findFirst({
      where: { email: { equals: login.email, mode: "insensitive" }, tenantId: user.tenantId, academicYearId, isDeleted: false },
      select: { id: true },
    });
    if (teacher) {
      const links = await prisma.teacherSubject.findMany({
        where: { teacherId: teacher.id, isDeleted: false },
        select: { classId: true, subject: { select: { classId: true } } },
      });
      subjectClassIds = links.map((l: any) => l.classId || l.subject?.classId).filter(Boolean);
    }
  }
  return {
    fullClass: new Set([...scope.classIds, ...subjectClassIds]),
    sectionIds: new Set(scope.sectionIds),
    sectionClassIds: new Set(scope.sectionClassIds),
  };
}

const canSeeClass = (a: Access, classId: string) => a.fullClass.has(classId) || a.sectionClassIds.has(classId);

// Students the teacher may touch in this class: null = whole class.
async function allowedStudentIds(a: Access, classId: string, academicYearId: string, tenantId: string) {
  if (a.fullClass.has(classId)) return null;
  const rows = await prisma.enrollment.findMany({
    where: { tenantId, classId, academicYearId, isDeleted: false, sectionId: { in: [...a.sectionIds] } },
    select: { studentId: true },
  });
  return new Set(rows.map((r: any) => r.studentId));
}

/** Guard for routes that carry an exam id (params.id / params.examId / body.examId). */
export const teacherExamGuard = async (req: any, res: any, next: any) => {
  try {
    if (String(req.user?.role || "").toUpperCase() !== "TEACHER") return next();
    const tenantId = req.user?.tenantId;
    const examId = req.params?.examId || req.params?.id || req.body?.examId;
    if (!examId) return next();
    const exam = await prisma.exam.findFirst({
      where: { id: examId, tenantId, isDeleted: false },
      select: { classId: true, academicYearId: true },
    });
    if (!exam) return next(); // service returns "Exam not found"
    const a = await teacherAccess(req.user, exam.academicYearId);
    if (!a) return next();
    if (!canSeeClass(a, exam.classId)) return deny(res);

    // Section-only teacher: student-level checks
    const allowed = await allowedStudentIds(a, exam.classId, exam.academicYearId, tenantId);
    if (allowed) {
      const sid = req.params?.studentId || req.body?.studentId;
      if (sid && !allowed.has(sid)) return deny(res, "This student is not in your section");
      const bodyLists = [req.body?.marks, req.body?.rows, req.body?.healthRows].filter(Array.isArray);
      const bad = bodyLists.some((list: any[]) => list.some((m: any) => m?.studentId && !allowed.has(m.studentId)));
      if (bad) return deny(res, "You can save data only for students of your section");
      req.teacherAllowedStudentIds = allowed; // for list endpoints (optional use)
    }
    next();
  } catch (e: any) {
    console.error("TEACHER EXAM GUARD ERROR:", e);
    return res.status(500).json({ success: false, message: "Permission check failed" });
  }
};

/** Guard for routes keyed by a student (report-card extras, consolidated). */
export const teacherStudentGuard = async (req: any, res: any, next: any) => {
  try {
    if (String(req.user?.role || "").toUpperCase() !== "TEACHER") return next();
    const tenantId = req.user?.tenantId;
    const academicYearId = req.academicYearId || req.query?.academicYearId || req.body?.academicYearId;
    const studentIds: string[] = [
      req.params?.studentId,
      ...String(req.query?.students || "").split(","),
      ...(Array.isArray(req.body?.students) ? req.body.students : String(req.body?.students || "").split(",")),
    ].filter(Boolean);
    if (!academicYearId || studentIds.length === 0) return next();
    const a = await teacherAccess(req.user, academicYearId);
    if (!a) return next();
    const enr = await prisma.enrollment.findMany({
      where: { tenantId, academicYearId, isDeleted: false, studentId: { in: studentIds } },
      select: { studentId: true, classId: true, sectionId: true },
    });
    const byStudent = new Map(enr.map((e: any) => [e.studentId, e]));
    for (const sid of studentIds) {
      const e: any = byStudent.get(sid);
      if (!e) return deny(res, "Student not found in this academic year");
      if (!(a.fullClass.has(e.classId) || a.sectionIds.has(e.sectionId))) {
        return deny(res, "This student is not in your class / section");
      }
    }
    next();
  } catch (e: any) {
    console.error("TEACHER STUDENT GUARD ERROR:", e);
    return res.status(500).json({ success: false, message: "Permission check failed" });
  }
};
