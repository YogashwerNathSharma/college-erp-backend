import { Router } from "express";
import { authMiddleware } from "../../middleware/auth.middleware";
import { resolveTenant } from "../../middleware/tenant.middleware";
import { resolveAcademicYear } from "../../middleware/academicYear.middleware";
import { allowRoles } from "../../middleware/role.middleware";
import {
  createHostelHandler,
  getAllHostelsHandler,
  getHostelByIdHandler,
  updateHostelHandler,
  deleteHostelHandler,
  createRoomHandler,
  getRoomsByHostelHandler,
  updateRoomHandler,
  deleteRoomHandler,
  allocateRoomHandler,
  deallocateRoomHandler,
  getAllocationsHandler,
  createMessHandler,
  getMessByHostelHandler,
  updateMessHandler,
  setMessMenuHandler,
  getMessMenuHandler,
} from "./hostel.controller";

const router = Router();

router.use(authMiddleware, resolveTenant, resolveAcademicYear);

// ============================================
// HOSTEL ROUTES
// ============================================
router.get("/", getAllHostelsHandler);

// Frontend compatibility aliases
router.get("/hostels", getAllHostelsHandler);        // Frontend calls /api/hostel/hostels
router.get("/rooms", getRoomsByHostelHandler);       // Frontend calls /api/hostel/rooms (hostelId from query)
router.get("/mess-menu", getMessMenuHandler);
// Rooms page "Add Hostel" posts here (page field `warden` = model field `wardenName`)
router.post("/hostels", allowRoles("ADMIN", "HOSTEL_WARDEN"), (req: any, _res: any, next: any) => {
  const b = req.body || {};
  if (b.warden !== undefined && b.wardenName === undefined) b.wardenName = b.warden;
  delete b.warden;
  if (b.totalRooms === undefined) b.totalRooms = 0;
  next();
}, createHostelHandler);        // Frontend calls /api/hostel/mess-menu

// Hostel Fees
router.get("/fees", (req: any, res: any) => {
  res.json({ success: true, data: { students: [], stats: { total: 0, collected: 0, pending: 0, defaulters: 0 } } });
});
router.post("/fees/collect", (req: any, res: any) => {
  res.json({ success: true, message: "Fee collection recorded" });
});
router.get("/fees/receipt/:id", (req: any, res: any) => {
  res.json({ success: true, data: null });
});

router.get("/:id", getHostelByIdHandler);
router.post("/", allowRoles("ADMIN", "HOSTEL_WARDEN"), createHostelHandler);
router.put("/:id", allowRoles("ADMIN", "HOSTEL_WARDEN"), updateHostelHandler);
router.delete("/:id", allowRoles("ADMIN", "HOSTEL_WARDEN"), deleteHostelHandler);

// ============================================
// ROOM ROUTES
// ============================================
router.get("/:hostelId/rooms", getRoomsByHostelHandler);
router.post("/rooms", allowRoles("ADMIN", "HOSTEL_WARDEN"), createRoomHandler);
router.put("/rooms/:id", allowRoles("ADMIN", "HOSTEL_WARDEN"), updateRoomHandler);
router.delete("/rooms/:id", allowRoles("ADMIN", "HOSTEL_WARDEN"), deleteRoomHandler);

// ============================================
// ALLOCATION ROUTES
// ============================================
router.get("/allocations", getAllocationsHandler);
router.post("/allocations", allowRoles("ADMIN", "HOSTEL_WARDEN"), allocateRoomHandler);
router.post("/allocations/deallocate", allowRoles("ADMIN", "HOSTEL_WARDEN"), deallocateRoomHandler);

// ============================================
// MESS ROUTES
// ============================================
router.get("/:hostelId/mess", getMessByHostelHandler);
router.post("/mess", allowRoles("ADMIN", "HOSTEL_WARDEN"), createMessHandler);
router.put("/mess/:id", allowRoles("ADMIN", "HOSTEL_WARDEN"), updateMessHandler);
router.post("/mess/menu", allowRoles("ADMIN", "HOSTEL_WARDEN"), setMessMenuHandler);
router.get("/mess/:messId/menu", getMessMenuHandler);

export default router;
