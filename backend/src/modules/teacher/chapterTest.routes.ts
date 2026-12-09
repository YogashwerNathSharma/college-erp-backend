// ─────────────────────────────────────────────────────────────
// TEACHER — CHAPTER TEST ROUTES
// Class teacher: pick a subject for their class, enter chapter-test
// marks for every student in their section at once. Additive module
// — registered BEFORE teacher.routes.ts's catch-all `/:id` route in
// app.ts (same ordering rule as complaint/application/studentCredential).
// ─────────────────────────────────────────────────────────────

import { Router } from "express";
import { authMiddleware } from "../../middleware/auth.middleware";
import { resolveTenant } from "../../middleware/tenant.middleware";
import { resolveAcademicYear } from "../../middleware/academicYear.middleware";
import { allowRoles } from "../../middleware/role.middleware";
import {
  getMyClassSubjectsController,
  getMyClassRosterForChapterTestController,
  getMyChapterTestHistoryController,
  bulkSaveChapterTestController,
} from "./chapterTest.controller";

const router = Router();

router.use("/chapter-tests", authMiddleware, resolveTenant, resolveAcademicYear, allowRoles("TEACHER"));

router.get("/chapter-tests/subjects", getMyClassSubjectsController);
router.get("/chapter-tests/history", getMyChapterTestHistoryController);
router.get("/chapter-tests/roster", getMyClassRosterForChapterTestController);
router.post("/chapter-tests/bulk-save", bulkSaveChapterTestController);

export default router;
