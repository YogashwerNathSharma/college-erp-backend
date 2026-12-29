import { Router } from "express";
import {
  createProgram, getPrograms, addCourse, getCoursesForProgram, registerElective,
  getStudentCredits, recordGrade, setCoPoMapping, getCoPoMappings,
} from "./cbcs-curriculum.controller";
import { authMiddleware } from "../../middleware/auth.middleware";
import { allowRoles } from "../../middleware/role.middleware";
import { resolveTenant } from "../../middleware/tenant.middleware";

// Mounted at /api/curriculum, gated by moduleGate("cbcs-curriculum").
// Endpoints match Implementation Blueprint v1.0 §6: GET/POST /programs,
// GET/POST /courses, POST /register-electives, GET /credits/:studentId
// (+ grade recording and CO-PO mapping, needed to make the above useful).
const router = Router();

router.get("/programs", authMiddleware, resolveTenant, getPrograms);
router.post("/programs", authMiddleware, allowRoles("ADMIN"), resolveTenant, createProgram);
router.get("/programs/:programId/courses", authMiddleware, resolveTenant, getCoursesForProgram);
router.post("/programs/:programId/courses", authMiddleware, allowRoles("ADMIN"), resolveTenant, addCourse);
router.post("/register-electives", authMiddleware, allowRoles("ADMIN"), resolveTenant, registerElective);
router.get("/credits/:studentId", authMiddleware, resolveTenant, getStudentCredits);
router.put("/registrations/:registrationId/grade", authMiddleware, allowRoles("ADMIN", "TEACHER"), resolveTenant, recordGrade);
router.put("/courses/:courseId/co-po", authMiddleware, allowRoles("ADMIN", "TEACHER"), resolveTenant, setCoPoMapping);
router.get("/courses/:courseId/co-po", authMiddleware, resolveTenant, getCoPoMappings);

export default router;
