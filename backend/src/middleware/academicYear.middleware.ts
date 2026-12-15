import { Request, Response, NextFunction } from "express";
import prisma from "../utils/prisma";
import { getRedisClient } from "../config/redis";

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

// Shared Redis cache for current academic year. If Redis is unavailable,
// skip caching and read the authoritative DB value on each request; a local
// process cache could otherwise leave other backend instances stale.
const CURRENT_YEAR_CACHE_TTL_SECONDS = 300;
const currentYearCacheKey = (tenantId: string) => `academic-year:current:${tenantId}`;

/**
 * Clear the shared current-year cache after a successful year mutation.
 */
export const invalidateAcademicYearCache = async (tenantId: string): Promise<void> => {
  try {
    const redis = await getRedisClient();
    if (redis) await redis.del(currentYearCacheKey(tenantId));
  } catch (error) {
    console.warn("[AcademicYear] Redis cache invalidation failed:", error);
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
      const year = await prisma.academicYear.findFirst({
        where: {
          id: academicYearId,
          tenantId,
        },
        select: { id: true, isDeleted: true },
      });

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
    // Redis is shared by all backend instances. If it is unavailable, use
    // the database directly instead of trusting a process-local stale value.
    const redis = await getRedisClient().catch(() => null);
    const cacheKey = currentYearCacheKey(tenantId);
    if (redis) {
      try {
        const cachedId = await redis.get(cacheKey);
        if (cachedId) {
          // A cache entry can outlive a failed year-change invalidation or
          // point to a year that has since been soft-deleted. Never trust the
          // cached ID until the tenant-owned, non-deleted row is confirmed.
          const cachedYear = await prisma.academicYear.findFirst({
            where: {
              id: cachedId,
              tenantId,
              isDeleted: false,
            },
            select: { id: true },
          });

          if (cachedYear) {
            (req as any).academicYearId = cachedYear.id;
            return next();
          }

          // Remove stale/foreign cache data and continue with the authoritative
          // current-year lookup below.
          await redis.del(cacheKey).catch((cacheError) => {
            console.warn("[AcademicYear] Stale cache removal failed:", cacheError);
          });
        }
      } catch (cacheError) {
        console.warn("[AcademicYear] Redis/cache validation failed; falling back to DB:", cacheError);
      }
    }

    // Cache miss — query DB. Concurrent misses within this process share one query.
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
      if (redis) {
        await redis.setEx(cacheKey, CURRENT_YEAR_CACHE_TTL_SECONDS, currentYear.id).catch((cacheError) => {
          console.warn("[AcademicYear] Redis write failed:", cacheError);
        });
      }
      (req as any).academicYearId = currentYear.id;
    }
    // If no current year found, academicYearId stays undefined.
    // Controllers can handle this gracefully (e.g., show "No academic year set" message).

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
 * Route guard for endpoints whose data is always tied to one academic year.
 * Keep resolveAcademicYear optional for year-independent routes (profiles, documents,
 * academic-year setup), and attach this guard only to year-scoped endpoints.
 */
export const requireAcademicYear = (
  req: Request,
  res: Response,
  next: NextFunction
) => {
  const academicYearId = (req as any).academicYearId as string | undefined;
  if (!academicYearId) {
    return res.status(409).json({
      success: false,
      code: "ACADEMIC_YEAR_REQUIRED",
      message: "No academic year is selected or configured for this institution. Please select or activate an academic year and try again.",
    });
  }
  return next();
};

/**
 * Helper: Get academic-year-scoped prisma filter.
 * Use this in services to scope queries:
 *
 *   const where = { ...tenantFilter(req), ...academicYearFilter(req), ...otherFilters };
 *
 * This helper is intentionally fail-closed: a caller that needs an academic-year
 * filter must not silently turn a missing year into an unscoped query.
 */
export const academicYearFilter = (req: Request): { academicYearId: string } => {
  const yearId = (req as any).academicYearId as string | undefined;
  if (!yearId) {
    throw new Error("Academic year context is required for this query");
  }
  return { academicYearId: yearId };
};
