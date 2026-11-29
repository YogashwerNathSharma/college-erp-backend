import express from "express";
import { authMiddleware } from "../../middleware/auth.middleware";
import {
  getUserPermissionsController,
  updateUserPermissionsController,
  grantTemporaryAdminController,
  revokeTemporaryAdminController,
  getMyPermissionsController,
  getAllUsersWithPermissionsController,
  resetUserPermissionsController,
} from "./permissions.controller";
import { setUserActiveStatusController } from "./permissions.status.controller";

const router = express.Router();

//////////////////////////////////////////////////////
// GET MY PERMISSIONS (must be above /:userId to avoid conflict)
//////////////////////////////////////////////////////
router.get("/my", authMiddleware, getMyPermissionsController);

//////////////////////////////////////////////////////
// GET ALL USERS WITH PERMISSIONS (Tenant Admin)
//////////////////////////////////////////////////////
router.get("/all-users", authMiddleware, getAllUsersWithPermissionsController);

//////////////////////////////////////////////////////
// GET USER PERMISSIONS
//////////////////////////////////////////////////////
router.get("/:userId", authMiddleware, getUserPermissionsController);

//////////////////////////////////////////////////////
// UPDATE USER PERMISSIONS (ADMIN ONLY)
//////////////////////////////////////////////////////
router.put("/:userId", authMiddleware, updateUserPermissionsController);

//////////////////////////////////////////////////////
// ACTIVATE / DEACTIVATE TENANT USER (ADMIN ONLY)
//////////////////////////////////////////////////////
router.patch("/:userId/status", authMiddleware, setUserActiveStatusController);

//////////////////////////////////////////////////////
// RESET USER PERMISSIONS TO DEFAULTS (ADMIN ONLY)
//////////////////////////////////////////////////////
router.delete("/:userId/reset", authMiddleware, resetUserPermissionsController);

//////////////////////////////////////////////////////
// GRANT TEMPORARY ADMIN
//////////////////////////////////////////////////////
router.post("/temp-admin/:userId", authMiddleware, grantTemporaryAdminController);

//////////////////////////////////////////////////////
// REVOKE TEMPORARY ADMIN
//////////////////////////////////////////////////////
router.delete("/temp-admin/:userId", authMiddleware, revokeTemporaryAdminController);

export default router;
