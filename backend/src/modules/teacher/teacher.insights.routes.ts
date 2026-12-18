import { Router } from "express";
import { authMiddleware } from "../../middleware/auth.middleware";
import { resolveTenant } from "../../middleware/tenant.middleware";
import { resolveAcademicYear } from "../../middleware/academicYear.middleware";
import { teacherOnly, getMyClasses, getProgress, getAnalytics, getAlerts, getLessons, saveLessons, getResources, saveResources, getMyDay, getWorkload, getPerformance, savePerformance } from "./teacher.insights.controller";

const router = Router();
router.use(authMiddleware, resolveTenant, resolveAcademicYear, teacherOnly);

router.get("/classes", getMyClasses);
router.get("/myday", getMyDay);
router.get("/workload", getWorkload);
router.get("/performance", getPerformance);
router.put("/performance", savePerformance);
router.get("/progress", getProgress);
router.get("/analytics", getAnalytics);
router.get("/alerts", getAlerts);
router.get("/lessons", getLessons);
router.put("/lessons", saveLessons);
router.get("/resources", getResources);
router.put("/resources", saveResources);

export default router;
