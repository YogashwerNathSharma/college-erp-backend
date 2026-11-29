import { Request, Response } from "express";
import prisma from "../../utils/prisma";

//////////////////////////////////////////////////////
// PATCH /api/permissions/:userId/status
// Body: { isActive: boolean }
// Admin only. Activates / deactivates a tenant user.
// Safety: same tenant only, never touches ADMIN / SUPER_ADMIN.
//////////////////////////////////////////////////////
export const setUserActiveStatusController = async (req: Request, res: Response) => {
  try {
    const { tenantId, role } = req.user as any;
    const userId = req.params.userId as string;

    if (!tenantId) {
      return res.status(400).json({ success: false, message: "Tenant not found" });
    }
    if (role !== "ADMIN" && role !== "SUPER_ADMIN") {
      return res.status(403).json({ success: false, message: "Forbidden: Only admins can change user status" });
    }

    const isActive = req.body?.isActive;
    if (typeof isActive !== "boolean") {
      return res.status(400).json({ success: false, message: "isActive (boolean) is required" });
    }

    const target = await prisma.user.findFirst({
      where: { id: userId, tenantId, isDeleted: false },
      select: { id: true, role: true },
    });
    if (!target) {
      return res.status(404).json({ success: false, message: "User not found" });
    }
    if (target.role === "ADMIN" || target.role === "SUPER_ADMIN") {
      return res.status(403).json({ success: false, message: "Cannot change status of admin users" });
    }

    const updated = await prisma.user.update({
      where: { id: userId },
      data: { isActive },
      select: { id: true, isActive: true },
    });

    return res.json({
      success: true,
      data: updated,
      message: isActive ? "User activated" : "User deactivated",
    });
  } catch (error: any) {
    console.error("Set user status error:", error);
    return res.status(500).json({ success: false, message: error.message || "Failed to update status" });
  }
};
