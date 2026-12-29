import { Router } from "express";
import {
  createCenter, getCenters, createQuestionPaper, listQuestionPapers, viewQuestionPaper,
  moderateQuestionPaper, sealBundle, assignEvaluator, listMyBundles, submitEvalMarks,
  flagUfm, applyGraceMarks, lockBundle, reopenBundle, issueDegree, verifyDegree,
} from "./coe-suite.controller";
import { authMiddleware } from "../../middleware/auth.middleware";
import { allowRoles } from "../../middleware/role.middleware";
import { resolveTenant } from "../../middleware/tenant.middleware";

// Mounted at /api/coe, gated by moduleGate("coe-suite"). Endpoints match
// Implementation Blueprint v1.0 §6: POST /bundles/seal,
// POST /bundles/assign-evaluator, POST /eval/marks,
// POST /moderation/lock, POST /degree/issue (+ centers, QP setter/
// moderator, UFM, grace marks, reopen and public degree verification —
// needed to make the above usable end to end).
//
// CONFIDENTIALITY NOTE: `/my-bundles` and `/eval/marks` are the ONLY
// evaluator-reachable routes and are intentionally restricted to
// ADMIN/TEACHER (never a bare "evaluator" that could be a student role)
// — and their controllers never return studentId, only bundleCode.
const router = Router();

router.get("/centers", authMiddleware, resolveTenant, getCenters);
router.post("/centers", authMiddleware, allowRoles("ADMIN"), resolveTenant, createCenter);

router.get("/question-papers", authMiddleware, allowRoles("ADMIN", "TEACHER"), resolveTenant, listQuestionPapers);
router.post("/question-papers", authMiddleware, allowRoles("ADMIN", "TEACHER"), resolveTenant, createQuestionPaper);
router.get("/question-papers/:id", authMiddleware, allowRoles("ADMIN"), resolveTenant, viewQuestionPaper);
router.post("/question-papers/:id/moderate", authMiddleware, allowRoles("ADMIN", "TEACHER"), resolveTenant, moderateQuestionPaper);

router.post("/bundles/seal", authMiddleware, allowRoles("ADMIN"), resolveTenant, sealBundle);
router.post("/bundles/:bundleId/assign-evaluator", authMiddleware, allowRoles("ADMIN"), resolveTenant, assignEvaluator);
router.get("/my-bundles", authMiddleware, allowRoles("ADMIN", "TEACHER"), resolveTenant, listMyBundles);
router.post("/eval/marks", authMiddleware, allowRoles("ADMIN", "TEACHER"), resolveTenant, submitEvalMarks);
router.post("/bundles/:bundleId/ufm", authMiddleware, allowRoles("ADMIN"), resolveTenant, flagUfm);
router.put("/grace-marks/:studentMapEntryId", authMiddleware, allowRoles("ADMIN"), resolveTenant, applyGraceMarks);
router.post("/moderation/lock/:bundleId", authMiddleware, allowRoles("ADMIN"), resolveTenant, lockBundle);
router.post("/bundles/:bundleId/reopen", authMiddleware, allowRoles("ADMIN"), resolveTenant, reopenBundle);

router.post("/degree/issue", authMiddleware, allowRoles("ADMIN"), resolveTenant, issueDegree);
// Public verification — no auth, deliberately: a degree certificate's
// QR code must be checkable by anyone, but the response never exposes
// the student's identity (see verifyDegreeService).
router.get("/degree/verify/:degreeCode", verifyDegree);

export default router;
