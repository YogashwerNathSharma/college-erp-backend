import { Request, Response, NextFunction } from "express";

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
  if (req.user?.role === "SUPER_ADMIN") {
    const chosen = String(req.query?.tenantId || "");
    return chosen ? { tenantId: chosen } : {};
  }
  return { tenantId: req.user?.tenantId };
};

/**
 * resolveTenant — resolves tenantId from JWT and injects into request.
 * Used by all module routes as middleware after authMiddleware.
 * Also enforces cross-tenant isolation.
 */
export const resolveTenant = (
  req: Request,
  res: Response,
  next: NextFunction
) => {
  // Inject tenantId directly on req for route handlers that read req.tenantId.
  // SUPER_ADMIN has no tenant of their own (their JWT carries none) -- for them ONLY, an
  // explicit ?tenantId=<id> query param lets them view one tenant's data (e.g. "emergency"
  // access to a school's reports from the Reports Center's tenant picker). Any other role
  // passing a tenantId is ignored here -- enforceTenantIsolation above already rejects a
  // mismatched one for them, so this never widens a normal user's access.
  const superAdminOverride = req.user?.role === "SUPER_ADMIN" ? String(req.query?.tenantId || "") : "";
  (req as any).tenantId = superAdminOverride || req.user?.tenantId || null;

  // For authenticated users, tenantId already comes from JWT (set by authMiddleware)
  // This middleware ensures it's also available in req.body for downstream services
  if (req.user?.tenantId && req.body && typeof req.body === "object") {
    req.body.tenantId = req.user.tenantId;
  }
  next();
};
