
import { Request, Response } from "express";
import { getTeacherStudentScope } from "../../utils/teacherStudentScope";
import {
  createClassService,
  getClassesService,
  getDeletedClassesService,
  updateClassService,
  toggleClassStatusService,
  softDeleteClassService,
  restoreClassService,
} from "./class.service";

// ─── Create Class ────────────────────────────────────────────────────────────────

export const createClass = async (req: Request, res: Response) => {
  try {
    const tenantId = (req as any).tenantId;
    const { name, level } = req.body;
    // ✅ Use middleware-injected academicYearId as primary, fallback to body
    const academicYearId = req.body.academicYearId || (req as any).academicYearId;

    if (!name || !academicYearId) {
      return res.status(400).json({
        success: false,
        message: "Name and academicYearId required",
      });
    }

    // departmentId is optional (College/University only) — undefined for School/Coaching.
    const newClass = await createClassService({ name, level, academicYearId, departmentId: req.body.departmentId }, tenantId);

    return res.status(201).json({
      success: true,
      data: newClass,
    });
  } catch (error: any) {
    console.error("CREATE CLASS ERROR:", error);
    return res.status(500).json({
      success: false,
      message: error.message || "Failed to create class",
    });
  }
};

// ─── Get All Classes (non-deleted) ───────────────────────────────────────────────
// ✅ FIXED: Uses req.academicYearId from middleware as primary source

export const getClasses = async (req: Request, res: Response) => {
  try {
    const tenantId = (req as any).tenantId;
    // Year the user is currently working in (header) - used for teacher scope
    const academicYearId = (req as any).academicYearId || (req.query.academicYearId as string | undefined);
    // The Classes page can ask for one specific year, or every year (tenantId always applies below)
    const listYearId = req.query.allYears === "true"
      ? undefined
      : ((req.query.academicYearId as string | undefined) || academicYearId);

    let classes = await getClassesService(tenantId, listYearId);

    // Teacher: only the class(es) where this teacher is the CLASS TEACHER (current year)
    const scope = await getTeacherStudentScope((req as any).user, academicYearId);
    if (scope !== null) {
      const allowed = new Set(scope.sectionClassIds);
      classes = classes.filter((c: any) => allowed.has(c.id));
    }

    return res.status(200).json({
      success: true,
      data: classes,
    });
  } catch (error: any) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

// ─── Get Deleted Classes (Recycle Bin) ───────────────────────────────────────────

export const getDeletedClasses = async (req: Request, res: Response) => {
  try {
    const tenantId = (req as any).tenantId;
    const data = await getDeletedClassesService(tenantId);

    return res.status(200).json({
      success: true,
      data,
    });
  } catch (error: any) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

// ─── Update Class ────────────────────────────────────────────────────────────────

export const updateClass = async (req: Request, res: Response) => {
  try {
    const tenantId = (req as any).tenantId;
    const id = req.params.id as string;
    const { name, level } = req.body;

    if (!name) {
      return res.status(400).json({ success: false, message: "Name required" });
    }

    const updated = await updateClassService(id, { name, level }, tenantId);

    return res.status(200).json({ success: true, data: updated });
  } catch (error: any) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

// ─── Toggle Active/Inactive ─────────────────────────────────────────────────────

export const toggleClassStatus = async (req: Request, res: Response) => {
  try {
    const tenantId = (req as any).tenantId;
    const id = req.params.id as string;

    const updated = await toggleClassStatusService(id, tenantId);

    return res.status(200).json({
      success: true,
      data: updated,
      message: updated.isActive ? "Class activated" : "Class deactivated",
    });
  } catch (error: any) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

// ─── Soft Delete (Move to Recycle Bin) ───────────────────────────────────────────

export const softDeleteClass = async (req: Request, res: Response) => {
  try {
    const tenantId = (req as any).tenantId;
    const id = req.params.id as string;

    const deleted = await softDeleteClassService(id, tenantId);

    return res.status(200).json({
      success: true,
      data: deleted,
      message: "Class moved to recycle bin",
    });
  } catch (error: any) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

// ─── Restore from Recycle Bin ────────────────────────────────────────────────────

export const restoreClass = async (req: Request, res: Response) => {
  try {
    const tenantId = (req as any).tenantId;
    const id = req.params.id as string;

    const restored = await restoreClassService(id, tenantId);

    return res.status(200).json({
      success: true,
      data: restored,
      message: "Class restored successfully",
    });
  } catch (error: any) {
    return res.status(500).json({ success: false, message: error.message });
  }
};
