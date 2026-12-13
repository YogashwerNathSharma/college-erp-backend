import { Response } from "express";
import {
  getTeacherListReport,
  getLeaveReport,
  getSalaryReport,
  getPerformanceReport,
  getSubjectAssignmentReport,
  getWorkloadReport,
} from "./report.service";
import logger from "../../config/logger";

// Small wrapper: tenant check + uniform JSON + error logging
const handle =
  (label: string, fn: (req: any, tenantId: string) => Promise<any>) =>
  async (req: any, res: Response) => {
    try {
      const tenantId = req.user?.tenantId;
      if (!tenantId) return res.status(401).json({ success: false, message: "Unauthorized" });
      const data = await fn(req, tenantId);
      return res.json({ success: true, data });
    } catch (e: any) {
      logger.error(`${label} REPORT ERROR:`, e);
      return res.status(500).json({ success: false, message: e.message });
    }
  };

const str = (v: any) => (typeof v === "string" && v.trim() ? v.trim() : undefined);
const int = (v: any) => {
  const n = parseInt(String(v ?? ""), 10);
  return Number.isFinite(n) && n > 0 ? n : undefined;
};

export const teacherList = handle("TEACHER LIST", (_req, tenantId) => getTeacherListReport(tenantId, (_req as any).academicYearId || undefined));

export const leave = handle("LEAVE", (req, tenantId) =>
  getLeaveReport(tenantId, {
    fromDate: str(req.query.fromDate),
    toDate: str(req.query.toDate),
    status: str(req.query.status),
    teacherId: str(req.query.teacherId),
  })
);

export const salary = handle("SALARY", (req, tenantId) =>
  getSalaryReport(tenantId, int(req.query.month), int(req.query.year))
);

export const performance = handle("PERFORMANCE", (req, tenantId) =>
  getPerformanceReport(tenantId, str(req.query.academicYearId) || (req as any).academicYearId)
);

export const subjectAssignment = handle("SUBJECT ASSIGNMENT", (_req, tenantId) =>
  getSubjectAssignmentReport(tenantId)
);

export const workload = handle("WORKLOAD", (_req, tenantId) => getWorkloadReport(tenantId));
