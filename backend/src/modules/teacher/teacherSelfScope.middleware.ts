import { Request, Response, NextFunction } from "express";
import prisma from "../../utils/prisma";

// Salary / leave / performance / documents hold private staff data.
// - ADMIN, SUPER_ADMIN, PRINCIPAL, HR_MANAGER: see everything of their school
// - TEACHER: only their OWN records (teacher is matched by login email, same rule as teacher.me.controller)
// - everyone else (student, parent, ...): blocked
// For a TEACHER the own teacher id is put on req.ownTeacherId; controllers use it instead of the query value.
const FULL_ACCESS_ROLES = ["ADMIN", "SUPER_ADMIN", "PRINCIPAL", "HR_MANAGER"];

const findOwnTeacherId = async (req: any): Promise<string | null> => {
  const user = req.user;
  const tenantId = req.tenantId || user?.tenantId;
  if (!user?.userId || !tenantId) return null;
  const login = await prisma.user.findFirst({ where: { id: user.userId, tenantId }, select: { email: true } });
  if (!login?.email) return null;
  const teacher = await prisma.teacher.findFirst({
    where: {
      email: { equals: login.email, mode: "insensitive" },
      tenantId,
      isDeleted: false,
      ...(req.academicYearId ? { academicYearId: req.academicYearId } : {}),
    },
    select: { id: true },
  });
  return teacher?.id || null;
};

export const teacherSelfScope = (opts: { leaveById?: boolean } = {}) =>
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const user: any = (req as any).user;
      if (!user) return res.status(401).json({ success: false, message: "Unauthorized" });
      if (FULL_ACCESS_ROLES.includes(user.role)) return next();
      if (user.role !== "TEACHER") {
        return res.status(403).json({ success: false, message: "Forbidden: Access denied" });
      }

      const ownId = await findOwnTeacherId(req);
      if (!ownId) return res.status(403).json({ success: false, message: "Teacher record not found" });

      if (req.params.teacherId && req.params.teacherId !== ownId) {
        return res.status(403).json({ success: false, message: "Forbidden: you can only view your own record" });
      }
      if (opts.leaveById && req.params.id) {
        const leave = await prisma.leave.findFirst({
          where: { id: req.params.id, tenantId: user.tenantId, isDeleted: false },
          select: { teacherId: true },
        });
        if (!leave || leave.teacherId !== ownId) {
          return res.status(403).json({ success: false, message: "Forbidden: you can only cancel your own leave" });
        }
      }

      (req as any).ownTeacherId = ownId;
      next();
    } catch (e: any) {
      return res.status(500).json({ success: false, message: "Could not verify access" });
    }
  };
