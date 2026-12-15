
import {
  getStudentsWithAssignmentStatus,
  assignFeesToSelectedStudents,
  unassignFeesForStudents,
} from "./feeAssign.service";

// GET /api/fees/assign/students?classId=xxx&academicYearId=xxx
export const getAssignStudentsController = async (req: any, res: any) => {
  try {
    const tenantId = (req as any).tenantId as string;
    const classId = req.query.classId as string;
    const academicYearId = (req as any).academicYearId as string;
    if (!tenantId) return res.status(403).json({ error: "Tenant context is required" });

    if (!classId || !academicYearId) {
      return res.status(400).json({ error: "classId and academicYearId are required" });
    }

    const result = await getStudentsWithAssignmentStatus(
      classId,
      academicYearId,
      tenantId
    );
    res.json({ success: true, data: result });
  } catch (error: any) {
    res.status(400).json({ error: error.message });
  }
};

// POST /api/fees/assign/students — Assign fees to selected students with optional fee head selection
export const assignFeesToStudentsController = async (req: any, res: any) => {
  try {
    const tenantId = (req as any).tenantId as string;
    const academicYearId = (req as any).academicYearId as string;
    const { enrollmentIds, selectedItems } = req.body;
    if (!tenantId || !academicYearId) return res.status(409).json({ error: "Tenant and academic year context are required" });

    if (!enrollmentIds || !Array.isArray(enrollmentIds) || enrollmentIds.length === 0) {
      return res.status(400).json({ error: "enrollmentIds array is required" });
    }

    // selectedItems is optional — if provided, only those fee heads are assigned to each student
    // Format: [{ feeHeadId: "...", amount: 2500, feeHeadName?: "Tuition Fee", frequency?: "PER_INSTALLMENT" }]
    const result = await assignFeesToSelectedStudents(enrollmentIds, tenantId, academicYearId, selectedItems || undefined);
    res.status(201).json({ success: true, data: result });
  } catch (error: any) {
    res.status(400).json({ error: error.message });
  }
};

// DELETE /api/fees/assign/students — Remove assigned fees (only unpaid ones)
export const unassignFeesController = async (req: any, res: any) => {
  try {
    const tenantId = (req as any).tenantId as string;
    const academicYearId = (req as any).academicYearId as string;
    const { enrollmentIds } = req.body;
    if (!tenantId || !academicYearId) return res.status(409).json({ error: "Tenant and academic year context are required" });

    if (!enrollmentIds || !Array.isArray(enrollmentIds) || enrollmentIds.length === 0) {
      return res.status(400).json({ error: "enrollmentIds array is required" });
    }

    const result = await unassignFeesForStudents(enrollmentIds, tenantId, academicYearId);
    res.json({ success: true, data: result });
  } catch (error: any) {
    res.status(400).json({ error: error.message });
  }
};
