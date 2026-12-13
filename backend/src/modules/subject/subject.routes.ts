import { Router } from "express";
import { createSubject, getSubjects, updateSubject, toggleSubject, bulkCreateSubjects, deleteSubject, restoreSubject, permanentDeleteSubject, getDeletedSubjects, moveSubject } from "./subject.controller";
import { authMiddleware } from "../../middleware/auth.middleware";
import { allowRoles } from "../../middleware/role.middleware";
import { resolveTenant } from "../../middleware/tenant.middleware";
import { resolveAcademicYear } from "../../middleware/academicYear.middleware";

const router = Router();

// Recycle Bin — must come before "/:id" routes so "recycle-bin" isn't read as an id.
router.get("/recycle-bin", authMiddleware, allowRoles("ADMIN"), resolveTenant, getDeletedSubjects);

router.get("/", authMiddleware, resolveTenant, resolveAcademicYear, getSubjects);
router.post("/", authMiddleware, allowRoles("ADMIN"), resolveTenant, resolveAcademicYear, createSubject);
router.post("/bulk", authMiddleware, allowRoles("ADMIN"), resolveTenant, resolveAcademicYear, bulkCreateSubjects);
router.put("/:id", authMiddleware, allowRoles("ADMIN"), resolveTenant, resolveAcademicYear, updateSubject);
router.patch("/:id/toggle", authMiddleware, allowRoles("ADMIN"), resolveTenant, resolveAcademicYear, toggleSubject);
router.patch("/:id/move", authMiddleware, allowRoles("ADMIN"), resolveTenant, moveSubject);
router.patch("/:id/restore", authMiddleware, allowRoles("ADMIN"), resolveTenant, restoreSubject);
router.delete("/:id/permanent", authMiddleware, allowRoles("ADMIN"), resolveTenant, permanentDeleteSubject);
router.delete("/:id", authMiddleware, allowRoles("ADMIN"), resolveTenant, deleteSubject);

export default router;
