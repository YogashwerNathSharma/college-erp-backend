import { Request, Response } from "express";
import * as assignmentService from "./assignment.service";
import { resolveStudentIdFromUser } from "../../utils/resolveStudentFromUser";

const tid = (req: any) => req.tenantId || req.user?.tenantId;
const uid = (req: any) => req.user?.userId || req.user?.id;
// Teacher record id: many teacher-side requests carry teacherId resolved by
// upstream middleware (req.teacherId); fall back to the user id otherwise.
const teacherId = (req: any) => req.teacherId || req.user?.teacherId || uid(req);

const handle = (fn: (req: any) => Promise<any>, code = 200) => async (req: Request, res: Response) => {
  try {
    const data = await fn(req);
    res.status(code).json({ success: true, data });
  } catch (err: any) {
    console.error("Assignment module error:", err?.message);
    const isValidation = /required|not found|cannot|provide/i.test(err?.message || "");
    res.status(isValidation ? 400 : 500).json({ success: false, message: err?.message || "Something went wrong" });
  }
};

// Student-portal requests: resolve the logged-in User -> their Student record
// the same way every other student-portal service does (resolveStudentFromUser.ts).
const studentIdOf = async (req: any) => {
  if (req.params.studentId) return req.params.studentId; // teacher/admin viewing a specific student
  return resolveStudentIdFromUser(uid(req), tid(req));
};

export const createAssignment = handle((req) => assignmentService.createAssignment(tid(req), teacherId(req), req.body), 201);

export const listAssignments = handle((req) =>
  assignmentService.listAssignments(tid(req), {
    classId: req.query.classId as string,
    sectionId: req.query.sectionId as string,
    subjectId: req.query.subjectId as string,
    teacherId: req.query.teacherId as string,
    academicYearId: req.query.academicYearId as string,
  })
);

export const getAssignment = handle((req) => assignmentService.getAssignmentById(tid(req), req.params.id));

export const updateAssignment = handle((req) => assignmentService.updateAssignment(tid(req), req.params.id, req.body));

export const deleteAssignment = handle((req) => assignmentService.deleteAssignment(tid(req), req.params.id));

export const listMyAssignments = handle(async (req) => {
  const sId = await studentIdOf(req);
  if (!sId) throw new Error("No student record linked to this login");
  return assignmentService.listAssignmentsForStudent(tid(req), sId);
});

export const submitAssignment = handle(async (req) => {
  const sId = await studentIdOf(req);
  if (!sId) throw new Error("No student record linked to this login");
  return assignmentService.submitAssignment(tid(req), req.params.id, sId, req.body);
}, 201);

export const gradeSubmission = handle((req) => assignmentService.gradeSubmission(tid(req), req.params.submissionId, uid(req), req.body));
