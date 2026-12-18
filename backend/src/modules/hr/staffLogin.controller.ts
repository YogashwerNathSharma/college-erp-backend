//////////////////////////////////////////////////////
// STAFF LOGIN ROLE (HR -> Staff List)
//   GET /api/hr/staff-logins            -> { [staffId]: { userId, role, email } }
//   PUT /api/hr/staff/:id/login-role    body { role }
//       role ""/"NONE" -> login deactivated
//       login exists   -> role changed
//       no login       -> login created (password returned ONCE)
// Staff <-> User link = same email in the same tenant.
//////////////////////////////////////////////////////
import { Response } from "express";
import prisma from "../../utils/prisma";
import { createUserService } from "../settings/settings.service";
import { clearPermissionCache } from "../../middleware/permission.middleware";
import { academicStartYear, generateUniqueTeacherEmail } from "../../utils/teacherEmail";

export const STAFF_LOGIN_ROLES = ["PRINCIPAL", "ACCOUNTANT", "LIBRARIAN", "TRANSPORT_MANAGER", "DRIVER", "HOSTEL_WARDEN", "HR_MANAGER", "RECEPTIONIST", "STAFF", "TEACHER"];

export const getStaffLoginsHandler = async (req: any, res: Response) => {
  try {
    const tenantId = String(req.tenantId);
    const staff = await prisma.staff.findMany({ where: { tenantId, isDeleted: false }, select: { id: true, email: true } });
    const emails = staff.map((s: any) => String(s.email || "").toLowerCase()).filter(Boolean);
    const users = emails.length
      ? await prisma.user.findMany({ where: { tenantId, email: { in: emails } }, select: { id: true, email: true, role: true, isActive: true } })
      : [];
    const byEmail = new Map<string, any>();
    for (const u of users as any[]) byEmail.set(String(u.email).toLowerCase(), u);
    const data: Record<string, any> = {};
    for (const s of staff as any[]) {
      const u = byEmail.get(String(s.email || "").toLowerCase());
      if (u) data[s.id] = { userId: u.id, role: u.isActive === false ? "" : u.role, email: u.email };
    }
    return res.json({ success: true, data });
  } catch (e: any) {
    return res.status(500).json({ success: false, message: e?.message || "Failed" });
  }
};

export const setStaffLoginRoleHandler = async (req: any, res: Response) => {
  try {
    const tenantId = String(req.tenantId);
    const role = String(req.body?.role || "").toUpperCase();
    if (role && role !== "NONE" && !STAFF_LOGIN_ROLES.includes(role)) {
      return res.status(400).json({ success: false, message: `Invalid role. Allowed: ${STAFF_LOGIN_ROLES.join(", ")}` });
    }
    const st: any = await prisma.staff.findFirst({ where: { id: String(req.params.id), tenantId, isDeleted: false } });
    if (!st) return res.status(404).json({ success: false, message: "Staff not found" });

    const email = String(st.email || "").toLowerCase().trim();
    const user: any = email ? await prisma.user.findFirst({ where: { tenantId, email } }) : null;
    if (user && ["ADMIN", "SUPER_ADMIN"].includes(user.role)) {
      return res.status(400).json({ success: false, message: "Admin ka role yahan se nahi badla ja sakta" });
    }

    // Remove login access
    if (!role || role === "NONE") {
      if (user) await prisma.user.update({ where: { id: user.id }, data: { isActive: false } });
      return res.json({ success: true, data: { role: "" }, message: "Login band kar diya" });
    }

    // Change role of existing login
    if (user) {
      await prisma.user.update({ where: { id: user.id }, data: { role, isActive: true } });
      // Old per-user permission row belongs to the old role -> reset to new role defaults
      await prisma.rolePermission.deleteMany({ where: { tenantId, userId: user.id } }).catch(() => null);
      clearPermissionCache(user.id, tenantId);
      return res.json({ success: true, data: { role, email: user.email }, message: `Role ${role} kar diya` });
    }

    // Create a new login
    if (role === "TEACHER") {
      return res.status(400).json({ success: false, message: "Teacher login Teachers module se banta hai (teacher profile zaroori hai)" });
    }
    let loginEmail = email;
    if (!loginEmail) {
      const ay = await prisma.academicYear.findFirst({ where: { tenantId, OR: [{ isCurrent: true }, { isActive: true }] }, select: { name: true, startDate: true } });
      loginEmail = await generateUniqueTeacherEmail(prisma, { firstName: st.firstName, lastName: st.lastName, year: academicStartYear(ay) });
      await prisma.staff.update({ where: { id: st.id }, data: { email: loginEmail } });
    }
    const name = `${st.firstName || ""} ${st.lastName || ""}`.trim();
    const r: any = await createUserService(tenantId, { name, email: loginEmail, phone: st.phone || undefined, role });
    return res.json({ success: true, data: { role, email: loginEmail, password: r.generatedPassword || "" }, message: "Login ban gaya" });
  } catch (e: any) {
    return res.status(400).json({ success: false, message: e?.message || "Failed" });
  }
};
