import { Response } from "express";
import logger from "../../config/logger";
import { getTeacherStudentScope } from "../../utils/teacherStudentScope";
import { getSectionFeesSummary } from "./studentFees.service";

//////////////////////////////////////////////////////
// GET /api/teacher/student-fees?sectionId=...
// Read-only fee due/paid summary for the students of ONE section.
// TEACHER role may only request a section where they are the class teacher
// (enforced via getTeacherStudentScope). ADMIN/SUPER_ADMIN/PRINCIPAL are not
// restricted here \u2014 requireAnyPermission on the route already gates access.
//////////////////////////////////////////////////////
export const getStudentFeesSummary = async (req: any, res: Response) => {
  try {
    const user = req.user;
    const tenantId = user?.tenantId;
    const academicYearId = (req as any).academicYearId as string | undefined;
    const sectionId = req.query?.sectionId as string | undefined;

    if (!tenantId) return res.status(401).json({ success: false, message: "Unauthorized" });
    if (!sectionId) return res.status(400).json({ success: false, message: "sectionId is required" });

    if (user?.role === "TEACHER") {
      const scope = await getTeacherStudentScope(user, academicYearId);
      if (!scope || !scope.sectionIds.includes(sectionId)) {
        return res.status(403).json({ success: false, message: "You can only view fees for your own class." });
      }
    }

    const data = await getSectionFeesSummary(sectionId, tenantId, academicYearId);
    return res.json({ success: true, data });
  } catch (e: any) {
    logger.error("Teacher student-fees summary error", { error: e?.message, tenantId: req.user?.tenantId });
    return res.status(500).json({ success: false, message: e?.message || "Failed to load fee summary" });
  }
};
