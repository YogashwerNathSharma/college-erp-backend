import { Request, Response, NextFunction } from "express";
import prisma from "../utils/prisma";

/**
 * Tenant Isolation Middleware
 * Ensures every authenticated request carries a valid tenantId
 * and prevents cross-tenant data access.
 * 
 * Usage: Place AFTER authMiddleware on tenant-scoped routes.
 */
export const enforceTenantIsolation = (
  req: Request,
  res: Response,
  next: NextFunction
) => {
  // If no user attached yet (auth middleware hasn't run), skip
  if (!req.user) {
    return next();
  }

  // Skip for SUPER_ADMIN (they manage all tenants)
  if (req.user?.role === "SUPER_ADMIN") {
    return next();
  }

  // Require tenantId for all other roles
  if (!req.user?.tenantId) {
    return res.status(403).json({
      success: false,
      message: "Tenant context is missing. Access denied.",
    });
  }

  // If a tenantId is provided in body/params/query, ensure it matches user's tenant
  const bodyTenantId = req.body?.tenantId;
  const paramTenantId = req.params?.tenantId;
  const queryTenantId = req.query?.tenantId;

  const providedTenantId = bodyTenantId || paramTenantId || queryTenantId;

  if (providedTenantId && providedTenantId !== req.user.tenantId) {
    return res.status(403).json({
      success: false,
      message: "Cross-tenant access is forbidden.",
    });
  }

  // Auto-inject tenantId into body for create/update operations
  if (req.body && typeof req.body === "object") {
    req.body.tenantId = req.user.tenantId;
  }

  next();
};

/**
 * Helper: Get tenant-scoped prisma filter
 * Use this in services to scope all queries:
 * 
 * const where = { ...tenantFilter(req), ...otherFilters };
 */
export const tenantFilter = (req: Request) => {
  if (req.user?.role === "SUPER_ADMIN") return {};
  return { tenantId: req.user?.tenantId };
};

/**
 * resolveTenant — resolves tenantId from JWT and injects into request.
 * Used by all module routes as middleware after authMiddleware.
 * Also enforces cross-tenant isolation.
 */
export const resolveExamTenant = async (
  req: Request,
  res: Response,
  next: NextFunction
 ) => {
  try {
    const role = req.user?.role;
    const authenticatedTenantId = req.user?.tenantId;

  // SUPER_ADMIN is intentionally cross-tenant; tenant-scoped handlers must
  // still apply an explicitly selected tenant before querying tenant data.
  if (role === "SUPER_ADMIN") {
    // Tenant-scoped routes require one explicit, validated tenant context.
    const selectedTenantId = req.headers["x-tenant-id"];
    if (typeof selectedTenantId !== "string" || !selectedTenantId.trim()) {
      return res.status(400).json({
        success: false,
        code: "TENANT_SELECTION_REQUIRED",
        message: "SUPER_ADMIN must select a tenant using the X-Tenant-ID header.",
      });
    }
    const selectedTenant = await prisma.tenant.findUnique({
      where: { id: selectedTenantId.trim() },
      select: { id: true },
    });
    if (!selectedTenant) {
      return res.status(404).json({
        success: false,
        code: "TENANT_NOT_FOUND",
        message: "The selected tenant does not exist.",
      });
    }
    (req as any).tenantId = selectedTenant.id;
    if (req.body && typeof req.body === "object") req.body.tenantId = selectedTenant.id;
    return next();
  }

  if (!authenticatedTenantId) {
    return res.status(403).json({
      success: false,
      message: "Tenant context is missing. Access denied.",
    });
  }

  // Reject, rather than silently overwrite, a client-supplied tenant selector.
  // This protects routes even when the global isolation middleware executes
  // before route-level authentication and therefore cannot see req.user.
  const suppliedTenantIds = [
    req.body?.tenantId,
    req.params?.tenantId,
    req.query?.tenantId,
    req.headers["x-tenant-id"],
  ].filter((value) => value !== undefined && value !== null && value !== "");

  const hasMismatch = suppliedTenantIds.some(
    (value) => String(value) !== String(authenticatedTenantId)
  );
  if (hasMismatch) {
    return res.status(403).json({
      success: false,
      message: "Cross-tenant access is forbidden.",
    });
  }

  (req as any).tenantId = authenticatedTenantId;

  // Keep the authenticated tenant context available to downstream create/update handlers.
  if (req.body && typeof req.body === "object") {
    req.body.tenantId = authenticatedTenantId;
  }

  return next();
  } catch (error) {
    return next(error);
  }
};


/**
 * General tenant resolver retained for non-exam modules. SUPER_ADMIN remains
 * cross-tenant here; modules needing tenant-owned data must define their own
 * explicit tenant-selection contract rather than inheriting an exam selector.
 */
export const resolveTenant = (
  req: Request,
  res: Response,
  next: NextFunction
) => {
  const role = req.user?.role;
  const authenticatedTenantId = req.user?.tenantId;
  if (role === "SUPER_ADMIN") {
    (req as any).tenantId = null;
    return next();
  }
  if (!authenticatedTenantId) {
    return res.status(403).json({
      success: false,
      message: "Tenant context is missing. Access denied.",
    });
  }
  const suppliedTenantIds = [
    req.body?.tenantId,
    req.params?.tenantId,
    req.query?.tenantId,
  ].filter((value) => value !== undefined && value !== null && value !== "");
  if (suppliedTenantIds.some((value) => String(value) !== String(authenticatedTenantId))) {
    return res.status(403).json({
      success: false,
      message: "Cross-tenant access is forbidden.",
    });
  }
  (req as any).tenantId = authenticatedTenantId;
  if (req.body && typeof req.body === "object") req.body.tenantId = authenticatedTenantId;
  return next();
};
