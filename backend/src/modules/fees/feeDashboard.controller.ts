
import { getFeeDashboard } from "./feeDashboard.service";

// GET /api/fees/dashboard?academicYearId=xxx
export const getFeeDashboardController = async (req: any, res: any) => {
  try {
    const tenantId = req.tenantId || req.user?.tenantId;
    if (!tenantId) return res.status(401).json({ success: false, error: "Unauthorized" });

    // Only use the academic year validated by route middleware.
    const academicYearId = (req as any).academicYearId as string | undefined;
    if (!academicYearId) return res.status(409).json({ success: false, code: "ACADEMIC_YEAR_REQUIRED" });

    const result = await getFeeDashboard(tenantId, academicYearId);
    res.json({ success: true, data: result });
  } catch (error: any) {
    console.error("Fee Dashboard Error:", error.message, error.stack);
    return res.status(500).json({ success: false, error: "Could not load fee dashboard" });
  }
};
