import { Request, Response } from "express";
import prisma from "../../utils/prisma";

/**
 * TENANT ROLES — created by SUPER_ADMIN only, assigned to one tenant.
 * Stored in SystemSetting (no schema change): tenantId + module "custom-roles" + key = ROLE_CODE
 * value = JSON { name, code, description, permissions: string[], isActive }
 * Tenant admins can only READ their own tenant's roles (see getAssignedRoles).
 */
export const CUSTOM_ROLE_MODULE = "custom-roles";
const RESERVED = new Set([
  "SUPER_ADMIN", "ADMIN", "TENANT_ADMIN", "PRINCIPAL", "FOUNDER", "TEACHER", "STUDENT", "PARENT", "ACCOUNTANT", "LIBRARIAN",
  "TRANSPORT_MANAGER", "DRIVER", "HOSTEL_WARDEN", "HR_MANAGER", "RECEPTIONIST", "STAFF",
]);
const OID = /^[a-fA-F0-9]{24}$/;
const CODE = /^[A-Z][A-Z0-9_]{2,29}$/;
const PERM = /^[a-z][a-z-]{1,30}\.[a-z][a-z-]{1,30}$/;

const parse = (v?: string | null) => { try { return v ? JSON.parse(v) : null; } catch { return null; } };
const clean = (p: any): string[] =>
  Array.isArray(p) ? Array.from(new Set(p.filter((x: any) => typeof x === "string" && PERM.test(x)))).slice(0, 80) as string[] : [];

/** Roles assigned to a tenant (used by login/permission checks and the dropdown). */
export const getTenantCustomRoles = async (tenantId: string) => {
  const rows = await prisma.systemSetting.findMany({ where: { tenantId, module: CUSTOM_ROLE_MODULE }, select: { key: true, value: true } });
  return rows.map((r: any) => ({ ...parse(r.value), code: r.key })).filter((r: any) => r && r.isActive !== false);
};

export const isCustomRoleOfTenant = async (tenantId: string, role: string) => {
  if (!tenantId || !role) return false;
  const row = await prisma.systemSetting.findFirst({ where: { tenantId, module: CUSTOM_ROLE_MODULE, key: String(role) }, select: { value: true } });
  const v = parse(row?.value);
  return !!v && v.isActive !== false;
};

const tenantOf = async (id: any) => {
  if (typeof id !== "string" || !OID.test(id)) return null;
  return prisma.tenant.findFirst({ where: { id }, select: { id: true, name: true } });
};

// ── SUPER_ADMIN endpoints ──
export const listTenantRoles = async (req: Request, res: Response) => {
  try {
    const t = await tenantOf(req.query.tenantId);
    if (!t) return res.status(400).json({ success: false, message: "Valid tenantId required" });
    return res.json({ success: true, data: await getTenantCustomRoles(t.id) });
  } catch (e: any) { return res.status(500).json({ success: false, message: e.message }); }
};

export const saveTenantRole = async (req: Request, res: Response) => {
  try {
    const b: any = req.body || {};
    const t = await tenantOf(b.tenantId);
    if (!t) return res.status(400).json({ success: false, message: "Valid tenantId required" });
    const code = String(b.code || "").toUpperCase().trim();
    if (!CODE.test(code)) return res.status(400).json({ success: false, message: "Role code: 3-30 chars, A-Z, 0-9, _ ; must start with a letter" });
    if (RESERVED.has(code)) return res.status(400).json({ success: false, message: "This role name is reserved" });
    const name = String(b.name || "").trim().slice(0, 60);
    if (!name) return res.status(400).json({ success: false, message: "Role name required" });
    const value = JSON.stringify({
      name, code, description: String(b.description || "").slice(0, 200), permissions: clean(b.permissions),
      isActive: b.isActive !== false, updatedAt: new Date().toISOString(),
    });
    await prisma.systemSetting.upsert({
      where: { tenantId_module_key: { tenantId: t.id, module: CUSTOM_ROLE_MODULE, key: code } },
      update: { value },
      create: { tenantId: t.id, module: CUSTOM_ROLE_MODULE, key: code, value, type: "JSON", description: "Custom role (assigned by super admin)" },
    });
    return res.json({ success: true, data: JSON.parse(value) });
  } catch (e: any) { return res.status(500).json({ success: false, message: e.message || "Could not save role" }); }
};

export const deleteTenantRole = async (req: Request, res: Response) => {
  try {
    const t = await tenantOf(req.query.tenantId);
    const code = String(req.params.code || "").toUpperCase();
    if (!t || !CODE.test(code)) return res.status(400).json({ success: false, message: "tenantId and code required" });
    const inUse = await prisma.user.count({ where: { tenantId: t.id, role: code } });
    if (inUse) return res.status(409).json({ success: false, message: `${inUse} user(s) still use this role. Deactivate it instead.` });
    await prisma.systemSetting.deleteMany({ where: { tenantId: t.id, module: CUSTOM_ROLE_MODULE, key: code } });
    return res.json({ success: true });
  } catch (e: any) { return res.status(500).json({ success: false, message: e.message }); }
};

// ── Tenant admin: read-only, own tenant only (tenantId from token) ──
export const getAssignedRoles = async (req: Request, res: Response) => {
  const tenantId = (req.user as any)?.tenantId;
  if (!tenantId) return res.status(400).json({ success: false, message: "Tenant not found" });
  try {
    const roles = (await getTenantCustomRoles(tenantId)).map((r: any) => ({ code: r.code, name: r.name, description: r.description }));
    return res.json({ success: true, data: roles });
  } catch (e: any) { return res.status(500).json({ success: false, message: e.message }); }
};
