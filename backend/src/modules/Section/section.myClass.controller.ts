import { Request, Response } from "express";
import prisma from "../../utils/prisma";
import { getTeacherStudentScope } from "../../utils/teacherStudentScope";

//////////////////////////////////////////////////////
// GET /api/section/my-class
// For the logged-in TEACHER: the ONE section where they are class teacher
// (current academic year), with its class name and academic year.
// Non-teacher roles get { isClassTeacher: false, section: null }.
//////////////////////////////////////////////////////
// ⚡ Perf: the section lookup result is cached per teacher + year for 60s
// (same TTL as the teacher scope cache it is built from).
const _myClassSectionCache = new Map<string, { data: any; expires: number }>();
const _myClassSectionInflight = new Map<string, Promise<any>>();
const MY_CLASS_TTL_MS = 60 * 1000;

export const getMyClassTeacherSection = async (req: Request, res: Response) => {
  try {
    const user = (req as any).user;
    const tenantId = (req as any).tenantId || user?.tenantId;
    const academicYearId =
      (req as any).academicYearId || (req.query.academicYearId as string | undefined);

    if (!tenantId) return res.status(401).json({ success: false, message: "Unauthorized" });

    const scope = await getTeacherStudentScope(user, academicYearId);
    if (scope === null) {
      return res.json({ success: true, data: { isClassTeacher: false, section: null } });
    }

    const sectionKey = `${tenantId}:${user?.userId}:${academicYearId}:${scope.sectionIds.join(",")}`;
    const sectionHit = _myClassSectionCache.get(sectionKey);
    let section: any;
    if (sectionHit && sectionHit.expires > Date.now()) {
      section = sectionHit.data;
    } else {
      let pendingSection = _myClassSectionInflight.get(sectionKey);
      if (!pendingSection) {
        pendingSection = Promise.resolve(
          scope.sectionIds.length
            ? prisma.section.findFirst({
                where: { id: { in: scope.sectionIds }, tenantId, academicYearId, isActive: true },
                select: {
                  id: true,
                  name: true,
                  classId: true,
                  academicYearId: true,
                  class: { select: { name: true } },
                },
              })
            : null
        )
          .then((data: any) => {
            _myClassSectionCache.set(sectionKey, { data, expires: Date.now() + MY_CLASS_TTL_MS });
            return data;
          })
          .finally(() => _myClassSectionInflight.delete(sectionKey));
        _myClassSectionInflight.set(sectionKey, pendingSection);
      }
      section = await pendingSection;
    }

    return res.json({
      success: true,
      data: {
        isClassTeacher: !!section,
        section: section
          ? {
              id: section.id,
              name: section.name,
              classId: section.classId,
              academicYearId: section.academicYearId,
              className: section.class?.name || null,
              label: section.class?.name ? `${section.class.name} - ${section.name}` : section.name,
            }
          : null,
      },
    });
  } catch (error: any) {
    console.error("MY CLASS TEACHER ERROR", error);
    return res
      .status(500)
      .json({ success: false, message: error?.message || "Failed to load class teacher info" });
  }
};
