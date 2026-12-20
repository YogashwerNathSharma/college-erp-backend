import { Request, Response, NextFunction } from "express";
import prisma from "../utils/prisma";

/**
 * Academic Year Resolution Middleware
 * ═══════════════════════════════════════════════════════════════
 * Resolves and validates the selected academic year for every
 * tenant-scoped request. Places the validated academicYearId
 * onto `req.academicYearId` for downstream controllers/services.
 *
 * Resolution order:
 *   1. x-academic-year-id header (set by frontend interceptor)
 *   2. academicYearId query parameter
 *   3. academicYearId in request body
 *   4. Auto-resolve: tenant's current active year (isCurrent: true)
 *
 * Usage: Place AFTER authMiddleware and resolveTenant.
 *
 *   router.use(authMiddleware, resolveTenant, resolveAcademicYear);
 *
 * Or in app.ts as a global middleware for tenant routes.
 * ═══════════════════════════════════════════════════════════════
 */

// In-memory cache for tenant -> current academic year ID
// Avoids a DB hit on every single request when no year header is sent.
// Invalidated when academic year is created/toggled/set-active.
const currentYearCache = new Map<string, { id: string; expiry: number }>();
const validYearCache = new Map<string, { valid: boolean; isDeleted: boolean; expiry: number }>();
const CACHE_TTL_MS = 5 * 60 * 1000; // 5 minutes
const MAX_VALID_YEAR_CACHE = 2000;

/**
 * Clear the current-year and validation caches for a tenant.
 * Call this whenever an academic year is created, toggled, deleted, or set active.
 */
export const invalidateAcademicYearCache = (tenantId: string): void => {
  currentYearCache.delete(tenantId);
  const prefix = `${tenantId}:`;
  for (const key of validYearCache.keys()) {
    if (key.startsWith(prefix)) validYearCache.delete(key);
  }
};

/**
 * Main middleware: resolves and validates academicYearId.
 */
const currentYearInflight = new Map<string, Promise<{ id: string } | null>>();

export const resolveAcademicYear = async (
  req: Request,
  res: Response,
  next: NextFunction
) => {
  try {
    // ─── Skip for SUPER_ADMIN (they operate cross-tenant) ───
    if (req.user?.role === "SUPER_ADMIN") {
      return next();
    }

    const tenantId = (req as any).tenantId || req.user?.tenantId;

    // If no tenantId available, skip (unauthenticated or system route)
    if (!tenantId) {
      return next();
    }

    // ─── 1. Extract academicYearId from request ───
    let academicYearId: string | undefined =
      (req.headers["x-academic-year-id"] as string) ||
      (req.query.academicYearId as string) ||
      req.body?.academicYearId ||
      undefined;

    // ─── 2. If provided, validate it belongs to this tenant ───
    if (academicYearId) {
      // Malformed id (not a 24-char Mongo ObjectId) is a client error, not a 500
      if (typeof academicYearId !== "string" || !/^[a-fA-F0-9]{24}$/.test(academicYearId)) {
        return res.status(400).json({
          success: false,
          message: "Invalid academic year id.",
        });
      }

      const cacheKey = `${tenantId}:${academicYearId}`;
      const nowMs = Date.now();
      const cachedValid = validYearCache.get(cacheKey);
      let year: { id?: string; isDeleted: boolean } | null;
      if (cachedValid && cachedValid.expiry > nowMs) {
        year = cachedValid.valid ? { isDeleted: cachedValid.isDeleted } : null;
      } else {
        year = await prisma.academicYear.findFirst({
          where: {
            id: academicYearId,
            tenantId,
          },
          select: { id: true, isDeleted: true },
        });
        if (validYearCache.size >= MAX_VALID_YEAR_CACHE) validYearCache.clear();
        validYearCache.set(cacheKey, {
          valid: !!year,
          isDeleted: !!year?.isDeleted,
          expiry: nowMs + CACHE_TTL_MS,
        });
      }

      if (!year) {
        return res.status(400).json({
          success: false,
          message: "Invalid academic year. It does not belong to your institution.",
        });
      }

      if (year.isDeleted) {
        return res.status(400).json({
          success: false,
          message: "The selected academic year has been deleted. Please select an active year.",
        });
      }

      // Valid — inject onto request
      (req as any).academicYearId = academicYearId;
      return next();
    }

    // ─── 3. Auto-resolve: find tenant's current active year ───
    // Check in-memory cache first
    const now = Date.now();
    const cached = currentYearCache.get(tenantId);
    if (cached && cached.expiry > now) {
      (req as any).academicYearId = cached.id;
      return next();
    }

    // Cache miss — query DB
    // ⚡ Perf: concurrent misses for the same tenant share ONE query
    let pendingYear = currentYearInflight.get(tenantId);
    if (!pendingYear) {
      pendingYear = Promise.resolve(
        prisma.academicYear.findFirst({
          where: {
            tenantId,
            isCurrent: true,
            isDeleted: false,
          },
          select: { id: true },
        })
      ).finally(() => currentYearInflight.delete(tenantId));
      currentYearInflight.set(tenantId, pendingYear);
    }
    const currentYear = await pendingYear;

    if (currentYear) {
      // Cache it
      currentYearCache.set(tenantId, {
        id: currentYear.id,
        expiry: now + CACHE_TTL_MS,
      });
      (req as any).academicYearId = currentYear.id;
    }
    // No current year: fail CLOSED for data-changing requests, otherwise records
    // would be written with no academic year. Reads continue (empty-state pages).
    if (!currentYear && req.method !== "GET" && req.method !== "HEAD" && req.method !== "OPTIONS") {
      return res.status(400).json({
        success: false,
        message: "No active academic year is set. Please set a current academic year first.",
      });
    }

    next();
  } catch (error) {
    console.error("AcademicYear Middleware Error:", error);
    // Fail CLOSED: never continue without a validated academic year, otherwise
    // downstream queries could mix data from every year.
    return res.status(500).json({
      success: false,
      message: "Could not verify the academic year. Please try again.",
    });
  }
};

/**
 * Helper: Get academic-year-scoped prisma filter.
 * Use this in services to scope queries:
 *
 *   const where = { ...tenantFilter(req), ...academicYearFilter(req), ...otherFilters };
 *
 * Returns {} if no academicYearId is set (graceful fallback).
 */
export const academicYearFilter = (req: Request): { academicYearId?: string } => {
  const yearId = (req as any).academicYearId;
  if (!yearId) {
    // SUPER_ADMIN works cross-tenant; everyone else must never see mixed years.
    if (req.user?.role === "SUPER_ADMIN") return {};
    return { academicYearId: "000000000000000000000000" }; // matches nothing
  }
  return { academicYearId: yearId };
};
