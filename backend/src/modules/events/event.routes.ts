import express from "express";
import { authMiddleware } from "../../middleware/auth.middleware";
import { resolveTenant } from "../../middleware/tenant.middleware";
import { resolveAcademicYear } from "../../middleware/academicYear.middleware";
import { allowRoles } from "../../middleware/role.middleware";
import {
  getEventDashboard,
  getAcademicCalendar,
  getAllEvents,
  getEventById,
  createEvent,
  updateEvent,
  deleteEvent,
  getEventCategories,
  createEventCategory,
  deleteEventCategory,
  getHolidays,
  createHoliday,
  deleteHoliday,
} from "./event.controller";

const router = express.Router();

const WRITE_ROLES = ["ADMIN", "TENANT_ADMIN", "PRINCIPAL", "SUPER_ADMIN"];

router.use(authMiddleware, resolveTenant, resolveAcademicYear);

// Static routes MUST come before /:id
router.get("/dashboard", getEventDashboard);
router.get("/calendar", getAcademicCalendar);

// Categories
router.get("/categories", getEventCategories);
router.post("/categories", allowRoles(...WRITE_ROLES), createEventCategory);
router.delete("/categories/:id", allowRoles(...WRITE_ROLES), deleteEventCategory);

// Holidays
router.get("/holidays", getHolidays);
router.post("/holidays", allowRoles(...WRITE_ROLES), createHoliday);
router.delete("/holidays/:id", allowRoles(...WRITE_ROLES), deleteHoliday);

// Events CRUD
router.get("/", getAllEvents);
router.get("/:id", getEventById);
router.post("/", allowRoles(...WRITE_ROLES), createEvent);
router.put("/:id", allowRoles(...WRITE_ROLES), updateEvent);
router.delete("/:id", allowRoles(...WRITE_ROLES), deleteEvent);

export default router;
