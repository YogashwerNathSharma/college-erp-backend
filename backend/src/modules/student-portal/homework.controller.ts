import { Response } from "express";
import { resolveStudentIdFromUser } from "../../utils/resolveStudentFromUser";
import { listAssignmentsForStudent, submitAssignment } from "../assignment/assignment.service";

// Student Portal wrapper around the Assignment module (backend/src/modules/assignment) —
// same resolve-studentId-from-logged-in-user pattern as chapterTest.controller.ts /
// complaint.controller.ts in this folder.

export const getMyHomeworkController = async (req: any, res: Response) => {
  try {
    const studentId = await resolveStudentIdFromUser(req.user?.userId, req.tenantId);
    if (!studentId) throw new Error("Student record not found for this user");
    const data = await listAssignmentsForStudent(req.tenantId, studentId);
    res.json({ success: true, data });
  } catch (error: any) {
    res.status(400).json({ success: false, message: error.message });
  }
};

export const submitMyHomeworkController = async (req: any, res: Response) => {
  try {
    const studentId = await resolveStudentIdFromUser(req.user?.userId, req.tenantId);
    if (!studentId) throw new Error("Student record not found for this user");
    const data = await submitAssignment(req.tenantId, req.params.id, studentId, req.body);
    res.status(201).json({ success: true, data });
  } catch (error: any) {
    const isValidation = /required|not found|provide/i.test(error?.message || "");
    res.status(isValidation ? 400 : 500).json({ success: false, message: error.message });
  }
};
