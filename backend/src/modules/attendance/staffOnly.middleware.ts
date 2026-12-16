import { Request, Response, NextFunction } from "express";

// Class-wide attendance reports and per-student lookups are for school staff.
// STUDENT / PARENT accounts must not read other students' attendance
// (the Student/Parent portals use their own endpoints).
export const blockStudentParent = (req: Request, res: Response, next: NextFunction) => {
  const role = String((req as any).user?.role || "").toUpperCase();
  if (role === "STUDENT" || role === "PARENT") {
    return res.status(403).json({ message: "Forbidden: Access denied" });
  }
  next();
};
