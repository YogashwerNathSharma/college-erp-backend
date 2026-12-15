import { Response } from "express";
import { saveTeacherAssignments } from "./teacher.assignment.service";

export const saveAssignments = async (req: any, res: Response) => {
  try {
    const tenantId = req.user?.tenantId;
    if (!tenantId) return res.status(401).json({ success: false, message: "Unauthorized" });

    const teacherId = String(req.params.id || "");
    // resolveAcademicYear has already validated header/query/body or selected
    // the tenant's current year. Use that trusted context, not raw request input.
    const academicYearId = String(req.academicYearId || "");

    let assignments = req.body?.assignments;
    if (typeof assignments === "string") {
      try { assignments = JSON.parse(assignments); } catch { assignments = []; }
    }
    if (!Array.isArray(assignments)) assignments = [];

    const normalized = assignments
      .filter((a: any) => a?.classId && a?.subjectId)
      .map((a: any) => ({ classId: String(a.classId), subjectId: String(a.subjectId) }));

    let classIds = req.body?.classIds;
    if (typeof classIds === "string") { try { classIds = JSON.parse(classIds); } catch { classIds = [classIds]; } }
    if (!Array.isArray(classIds)) classIds = [];

    let classSections = req.body?.classSections;
    if (typeof classSections === "string") { try { classSections = JSON.parse(classSections); } catch { classSections = {}; } }
    if (!classSections || typeof classSections !== "object" || Array.isArray(classSections)) classSections = {};

    const result = await saveTeacherAssignments(teacherId, tenantId, academicYearId, normalized, classIds.map(String), classSections);
    return res.json({ success: true, data: result, message: "Subject assignments saved successfully" });
  } catch (e: any) {
    console.error("Teacher subject assignment save failed:", e);
    return res.status(400).json({ success: false, message: e?.message || "Failed to save subject assignments" });
  }
};
