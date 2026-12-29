import { Router } from "express";
import {
  createCampus, getCampuses, createFaculty, getFaculties, createResolution, getResolutions, assignDepartmentToFaculty,
} from "./governance.controller";
import { authMiddleware } from "../../middleware/auth.middleware";
import { allowRoles } from "../../middleware/role.middleware";
import { resolveTenant } from "../../middleware/tenant.middleware";

// Mounted at /api/governance, gated by moduleGate("governance").
// Endpoints match Implementation Blueprint v1.0 §6: GET/POST /campuses,
// GET/POST /bodies (faculties, here), GET/POST /resolutions,
// GET /ordinances (not yet built — versioning deferred).
const router = Router();

router.get("/campuses", authMiddleware, resolveTenant, getCampuses);
router.post("/campuses", authMiddleware, allowRoles("ADMIN"), resolveTenant, createCampus);
router.get("/faculties", authMiddleware, resolveTenant, getFaculties);
router.post("/faculties", authMiddleware, allowRoles("ADMIN"), resolveTenant, createFaculty);
router.put("/departments/:departmentGroupId/faculty", authMiddleware, allowRoles("ADMIN"), resolveTenant, assignDepartmentToFaculty);
router.get("/resolutions", authMiddleware, resolveTenant, getResolutions);
router.post("/resolutions", authMiddleware, allowRoles("ADMIN"), resolveTenant, createResolution);

export default router;
