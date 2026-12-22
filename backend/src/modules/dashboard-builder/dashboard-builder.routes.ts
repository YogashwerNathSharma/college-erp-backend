import { Router } from "express";
import {
  getLayouts,
  getLayoutById,
  createLayout,
  updateLayout,
  deleteLayout,
  getWidgets,
  createWidget,
  deleteWidget,
  getWidgetData,
} from "./dashboard-builder.controller";

import { authMiddleware } from '../../middleware/auth.middleware';
import { resolveTenant } from '../../middleware/tenant.middleware';
import { allowRoles } from '../../middleware/role.middleware';

const router = Router();
const BUILDER_WRITE_ROLES = allowRoles("ADMIN", "TENANT_ADMIN", "FOUNDER", "PRINCIPAL", "SUPER_ADMIN");

// Auth + Tenant middleware
router.use(authMiddleware);
router.use(resolveTenant);


// Layout CRUD
router.get("/layouts", getLayouts);
router.get("/layouts/:id", getLayoutById);
router.post("/layouts", BUILDER_WRITE_ROLES, createLayout);
router.put("/layouts/:id", BUILDER_WRITE_ROLES, updateLayout);
router.delete("/layouts/:id", BUILDER_WRITE_ROLES, deleteLayout);

// Widget catalog
router.get("/widgets", getWidgets);
router.post("/widgets", BUILDER_WRITE_ROLES, createWidget);
router.delete("/widgets/:id", BUILDER_WRITE_ROLES, deleteWidget);

// Widget data provider
router.get("/data/:widgetType", getWidgetData);

export default router;
