import { Request, Response } from "express";
import { setSectionClassTeacherService } from "./section.service";

//////////////////////////////////////////////////////
// PUT /api/section/:id/class-teacher
// Body: { classTeacherId: string | null, academicYearId?: string }
// Admin only. Sets or removes the class teacher of one section.
//////////////////////////////////////////////////////
export const setSectionClassTeacher = async (req: Request, res: Response) => {
  try {
    const tenantId = (req as any).tenantId;
    if (!tenantId) return res.status(401).json({ success: false, message: "Unauthorized" });

    const sectionId = req.params.id as string;
    const academicYearId =
      (req as any).academicYearId || (req.body?.academicYearId as string | undefined);
    if (!sectionId) return res.status(400).json({ success: false, message: "Section id required" });
    if (!academicYearId) {
      return res.status(400).json({ success: false, message: "academicYearId is required" });
    }

    const raw = req.body?.classTeacherId;
    const classTeacherId: string | null =
      raw === null || raw === undefined || raw === "" ? null : String(raw);

    const updated = await setSectionClassTeacherService(
      sectionId,
      classTeacherId,
      tenantId,
      academicYearId
    );

    return res.status(200).json({
      success: true,
      data: updated,
      message: classTeacherId ? "Class teacher assigned" : "Class teacher removed",
    });
  } catch (error: any) {
    console.error("SET CLASS TEACHER ERROR", error);
    // Business-rule errors (not found / already class teacher) are client errors
    const msg = error?.message || "Failed to set class teacher";
    const status = /not found|already class teacher/i.test(msg) ? 400 : 500;
    return res.status(status).json({ success: false, message: msg });
  }
};
