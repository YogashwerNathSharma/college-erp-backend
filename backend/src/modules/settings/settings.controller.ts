import { isCustomRoleOfTenant } from "../super-admin/tenant-roles.service";
import { getLoginCandidates } from "./loginCandidates.service";

// Settings Controller (Enhanced v2)
// SUPER_ADMIN: apni profile update kar sake
// TENANT ADMIN: tenant settings + profile + user management (role-wise create/edit/delete)

import { Response } from "express";
import {
  getTenantSettingsService,
  updateTenantSettingsService,
  updateProfileService,
  changePasswordService,
  getUsersService,
  getUserByIdService,
  createUserService,
  updateUserService,
  deleteUserService,
  resetUserPasswordService,
  getRolesService,
  getSuperAdminProfileService,
  updateSuperAdminProfileService,
} from "./settings.service";
import prisma from "../../utils/prisma";

// ============================================================
// 📋 GET SETTINGS (role-based response)
// SUPER_ADMIN ko apni profile + platform stats milega
// TENANT ADMIN ko tenant info + profile + usage milega
// ============================================================

export const getSettings = async (req: any, res: Response) => {
  try {
    const role = req.user?.role;
    const userId = req.user?.userId;
    const tenantId = req.tenantId;

    if (role === "SUPER_ADMIN") {
      // Super Admin ko apni profile info do
      const data = await getSuperAdminProfileService(userId);
      return res.json({ success: true, data });
    }

    // Tenant Admin ko tenant + profile + usage
    const data = await getTenantSettingsService(tenantId, userId);
    res.json({ success: true, data });
  } catch (error: any) {
    res.status(400).json({ success: false, message: error.message });
  }
};

// ============================================================
// ✏️ UPDATE TENANT SETTINGS (branding/info) — Tenant ADMIN only
// ============================================================

export const updateTenantSettings = async (req: any, res: Response) => {
  try {
    const role = req.user?.role;
    if (role === "SUPER_ADMIN") {
      return res.status(403).json({
        success: false,
        message: "Super Admin cannot update tenant settings. Use platform settings.",
      });
    }

    const tenantId = req.tenantId;
    const data = await updateTenantSettingsService(tenantId, req.body);
    res.json({ success: true, data, message: "Tenant settings updated successfully" });
  } catch (error: any) {
    res.status(400).json({ success: false, message: error.message });
  }
};

// ============================================================
// 🎨 UPDATE THEME (Both SUPER_ADMIN + TENANT ADMIN)
// ============================================================

export const updateTheme = async (req: any, res: Response) => {
  try {
    const { primaryColor } = req.body;
    if (!primaryColor) {
      return res.status(400).json({ success: false, message: "primaryColor is required" });
    }

    const role = req.user?.role;
    const tenantId = req.tenantId;

    // Use raw PrismaClient to avoid $extends issues
    const { PrismaClient } = require("@prisma/client");
    const rawPrisma = new PrismaClient();

    try {
      if (role === "SUPER_ADMIN") {
        // Save to PlatformSettings
        const existing = await rawPrisma.platformSettings.findFirst();
        if (existing) {
          await rawPrisma.platformSettings.update({ where: { id: existing.id }, data: { primaryColor } });
        } else {
          await rawPrisma.platformSettings.create({ data: { primaryColor, appName: "College ERP" } });
        }
      } else if (tenantId) {
        // Tenant Admin — save to tenant
        await rawPrisma.tenant.update({
          where: { id: tenantId },
          data: { primaryColor },
        });
      }
    } finally {
      await rawPrisma.$disconnect();
    }

    res.json({ success: true, message: "Theme updated successfully" });
  } catch (error: any) {
    console.error("Theme update error:", error);
    res.status(500).json({ success: false, message: error.message || "Failed to save theme" });
  }
};

// ============================================================
// 👤 UPDATE PROFILE — Dono ke liye (Super Admin + Tenant Admin)
// ============================================================

export const updateProfile = async (req: any, res: Response) => {
  try {
    const userId = req.user?.userId;
    const role = req.user?.role;

    let data;
    if (role === "SUPER_ADMIN") {
      data = await updateSuperAdminProfileService(userId, req.body);
    } else {
      data = await updateProfileService(userId, req.body);
    }

    res.json({ success: true, data, message: "Profile updated successfully" });
  } catch (error: any) {
    res.status(400).json({ success: false, message: error.message });
  }
};

// ============================================================
// 🔐 CHANGE PASSWORD — Sabke liye (old verify + new set)
// ============================================================

export const changePassword = async (req: any, res: Response) => {
  try {
    const userId = req.user?.userId;
    const { currentPassword, newPassword } = req.body;

    if (!currentPassword || !newPassword) {
      return res.status(400).json({
        success: false,
        message: "Current password and new password both required hain",
      });
    }

    if (newPassword.length < 6) {
      return res.status(400).json({
        success: false,
        message: "New password minimum 6 characters hona chahiye",
      });
    }

    const result = await changePasswordService(userId, currentPassword, newPassword);
    res.json({ success: true, message: result.message });
  } catch (error: any) {
    const statusCode =
      error.message === "Current password is incorrect" ? 400 :
      error.message === "User not found" ? 404 : 400;
    res.status(statusCode).json({ success: false, message: error.message });
  }
};

// ============================================================
// 👥 GET USERS (Tenant Admin — saare users with filters)
// ============================================================

export const getUsers = async (req: any, res: Response) => {
  try {
    const tenantId = req.tenantId;
    const { page, limit, search, role, status } = req.query;

    const filters = {
      page: page ? parseInt(page) : 1,
      limit: limit ? parseInt(limit) : 10,
      search: search as string,
      role: role as string,
      status: status as string,
    };

    const result = await getUsersService(tenantId, filters);
    res.json({
      success: true,
      data: result.data,
      pagination: result.pagination,
    });
  } catch (error: any) {
    res.status(400).json({ success: false, message: error.message });
  }
};

// ============================================================
// 👤 GET USER BY ID
// ============================================================

export const getUserById = async (req: any, res: Response) => {
  try {
    const { id } = req.params;
    const tenantId = req.tenantId;

    const user = await getUserByIdService(id, tenantId);
    res.json({ success: true, data: user });
  } catch (error: any) {
    const statusCode = error.message === "User not found" ? 404 : 400;
    res.status(statusCode).json({ success: false, message: error.message });
  }
};

// ============================================================
// ➕ CREATE USER (Tenant Admin — role-wise)
// ============================================================

// 👥 Teachers / Staff / Principal without a login (Create User dropdown)
export const getLoginCandidatesHandler = async (req: any, res: Response) => {
  try {
    const tenantId = req.tenantId || req.user?.tenantId;
    if (!tenantId) return res.status(401).json({ success: false, message: "Unauthorized" });
    const data = await getLoginCandidates(String(tenantId));
    return res.json({ success: true, data });
  } catch (error: any) {
    return res.status(500).json({ success: false, message: error?.message || "Failed to load people" });
  }
};

// 👥 BULK: create logins for all Teachers / Staff / Principal without one
// body: { types?: ["TEACHER","STAFF","PRINCIPAL"] }  (empty = all)
export const bulkCreateLoginsHandler = async (req: any, res: Response) => {
  try {
    const tenantId = req.tenantId || req.user?.tenantId;
    if (!tenantId) return res.status(401).json({ success: false, message: "Unauthorized" });
    const types: string[] = Array.isArray(req.body?.types) ? req.body.types.map((t: any) => String(t).toUpperCase()) : [];
    const wanted = (c: any) => !types.length
      || (types.includes("TEACHER") && c.type === "TEACHER")
      || (types.includes("PRINCIPAL") && c.type === "STAFF" && c.role === "PRINCIPAL")
      || (types.includes("STAFF") && c.type === "STAFF" && c.role !== "PRINCIPAL");
    const list = (await getLoginCandidates(String(tenantId))).filter(wanted);
    const results: any[] = [];
    for (const c of list) {
      try {
        const r = await createUserService(String(tenantId), { name: c.name, email: c.email, phone: c.phone || undefined, role: c.role });
        if (c.type === "STAFF" && c.emailGenerated) {
          await prisma.staff.update({ where: { id: c.id }, data: { email: c.email } }).catch(() => null);
        }
        results.push({ name: c.name, type: c.type, role: c.role, employeeId: c.employeeId, email: c.email, password: r.generatedPassword || "", status: "CREATED" });
      } catch (e: any) {
        results.push({ name: c.name, type: c.type, role: c.role, employeeId: c.employeeId, email: c.email, password: "", status: `ERROR: ${e?.message || e}` });
      }
    }
    const created = results.filter((r) => r.status === "CREATED").length;
    return res.json({ success: true, data: { total: list.length, created, failed: list.length - created, results } });
  } catch (error: any) {
    return res.status(500).json({ success: false, message: error?.message || "Bulk login failed" });
  }
};

export const createUser = async (req: any, res: Response) => {
  try {
    const tenantId = req.tenantId;
    const { name, email, phone, role, password, staffId } = req.body;
    console.log("=== CREATE USER ===");
    console.log("tenantId:", req.tenantId);
    console.log("body (redacted):", { name, email, phone, role, staffId, hasPassword: !!password });
    // Validation
    if (!name || !email || !role) {
      return res.status(400).json({
        success: false,
        message: "Name, email, and role are required",
      });
    }

    // Allowed roles check
    const allowedRoles = ["STUDENT", "TEACHER", "FOUNDER", "PRINCIPAL", "ACCOUNTANT", "LIBRARIAN", "TRANSPORT_MANAGER", "DRIVER", "HOSTEL_WARDEN", "HR_MANAGER", "RECEPTIONIST", "PARENT", "STAFF"];
    // Custom roles are valid only if the super admin assigned them to THIS tenant
    const roleOk = allowedRoles.includes(role) || (await isCustomRoleOfTenant(tenantId, String(role)));
    if (!roleOk) {
      return res.status(400).json({
        success: false,
        message: `Invalid role. Allowed: ${allowedRoles.join(", ")}`,
      });
    }

    const result = await createUserService(tenantId, { name, email, phone, role, password });

    // Staff picked from dropdown without own email -> keep login email on the Staff record
    if (staffId) {
      try {
        const st = await prisma.staff.findFirst({ where: { id: String(staffId), tenantId } });
        if (st && !st.email) await prisma.staff.update({ where: { id: st.id }, data: { email: String(email).toLowerCase().trim() } });
      } catch (e) { console.error("Staff email link failed:", e); }
    }

    res.status(201).json({
      success: true,
      data: result.user,
      generatedPassword: result.generatedPassword || undefined,
      message: result.generatedPassword
        ? "User created! Auto-generated password provided (share with user)."
        : "User created successfully",
    });
  } catch (error: any) {
    const statusCode =
      error.message === "User with this email already exists" ? 409 : 400;
    res.status(statusCode).json({ success: false, message: error.message });
  }
};

// ============================================================
// ✏️ UPDATE USER (Tenant Admin)
// ============================================================

export const updateUser = async (req: any, res: Response) => {
  try {
    const { id } = req.params;
    const tenantId = req.tenantId;
    const { name, email, phone, role, status } = req.body;

    const updatedUser = await updateUserService(id, tenantId, {
      name,
      email,
      phone,
      role,
      status,
    });

    res.json({ success: true, data: updatedUser, message: "User updated successfully" });
  } catch (error: any) {
    const statusCode =
      error.message === "User not found" ? 404 :
      error.message === "Email already in use" ? 409 : 400;
    res.status(statusCode).json({ success: false, message: error.message });
  }
};

// ============================================================
// 🗑️ DELETE USER (Soft delete — deactivate)
// ============================================================

// ============================================================
// 🔑 RESET USER PASSWORD (Admin resets, gets new password to share)
// ============================================================
export const resetUserPassword = async (req: any, res: Response) => {
  try {
    const tenantId = req.tenantId || req.user?.tenantId;
    const userId = req.params.id;

    if (!tenantId || !userId) {
      return res.status(400).json({ success: false, message: "Missing tenantId or userId" });
    }

    const result = await resetUserPasswordService(tenantId, userId);

    res.json({
      success: true,
      data: {
        userId: result.userId,
        email: result.email,
        name: result.name,
        newPassword: result.newPassword,
      },
      message: "Password reset successfully. Share the new password with the user.",
    });
  } catch (error: any) {
    res.status(400).json({ success: false, message: error.message });
  }
};

export const deleteUser = async (req: any, res: Response) => {
  try {
    const { id } = req.params;
    const tenantId = req.tenantId;

    const result = await deleteUserService(id, tenantId);
    res.json({ success: true, message: result.message });
  } catch (error: any) {
    const statusCode =
      error.message === "User not found" ? 404 :
      error.message === "Cannot deactivate an Admin user" ? 403 : 400;
    res.status(statusCode).json({ success: false, message: error.message });
  }
};

// ============================================================
// 📜 GET AVAILABLE ROLES
// ============================================================

export const getRoles = async (req: any, res: Response) => {
  try {
    const roles = getRolesService();
    res.json({ success: true, data: roles });
  } catch (error: any) {
    res.status(400).json({ success: false, message: error.message });
  }
};



// ============================================================
// 🎨 CERTIFICATE TEMPLATE STYLE (Settings > Certificates)
// Stored in the generic system_settings table (module: "certificates",
// key: "template") — same list of 10 style ids used by
// student-certificate.controller.ts's CERT_STYLES.
// ============================================================

const CERT_STYLE_OPTIONS = [
  { id: "classic", label: "Classic Indigo" },
  { id: "modern-blue", label: "Modern Blue" },
  { id: "ornate-gold", label: "Ornate Gold" },
  { id: "minimalist", label: "Minimalist" },
  { id: "elegant-green", label: "Elegant Green" },
  { id: "royal-purple", label: "Royal Purple" },
  { id: "corporate-navy", label: "Corporate Navy" },
  { id: "vintage-sepia", label: "Vintage Sepia" },
  { id: "bordered-maroon", label: "Bordered Maroon" },
  { id: "festive-red", label: "Festive Red/Gold" },
];

export const getCertificateTemplate = async (req: any, res: Response) => {
  try {
    const tenantId = req.tenantId;
    const row = await (prisma as any).systemSetting.findFirst({
      where: { tenantId, module: "certificates", key: "template" },
    });
    res.json({
      success: true,
      data: { selected: row?.value || "classic", options: CERT_STYLE_OPTIONS },
    });
  } catch (error: any) {
    res.status(400).json({ success: false, message: error.message });
  }
};

export const updateCertificateTemplate = async (req: any, res: Response) => {
  try {
    const tenantId = req.tenantId;
    const { template } = req.body;
    if (!CERT_STYLE_OPTIONS.some((o) => o.id === template)) {
      return res.status(400).json({ success: false, message: "Invalid template id" });
    }
    const existing = await (prisma as any).systemSetting.findFirst({
      where: { tenantId, module: "certificates", key: "template" },
    });
    if (existing) {
      await (prisma as any).systemSetting.update({
        where: { id: existing.id },
        data: { value: template },
      });
    } else {
      await (prisma as any).systemSetting.create({
        data: { tenantId, module: "certificates", key: "template", value: template, type: "STRING" },
      });
    }
    res.json({ success: true, data: { selected: template }, message: "Certificate template updated" });
  } catch (error: any) {
    res.status(400).json({ success: false, message: error.message });
  }
};
