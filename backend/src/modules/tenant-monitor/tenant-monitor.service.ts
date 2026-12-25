import prisma from "../../utils/prisma";

/**
 * YNCMS Tenant Monitor — read/manage side of the error-capture pipeline.
 *
 * Isolation rule: every exported function here is wrapped in its own
 * try/catch and returns a safe fallback value on failure instead of
 * throwing past this file. The controller layer also wraps every call,
 * so a problem in this module degrades to "dashboard shows stale/empty
 * data" — it can never crash the ERP process or block any other route.
 */

type HealthColor = "GREEN" | "YELLOW" | "RED";

function computeHealth(openCritical: number, openHigh: number, openOther: number): HealthColor {
  if (openCritical > 0) return "RED";
  if (openHigh > 0) return "YELLOW";
  if (openOther > 0) return "YELLOW";
  return "GREEN";
}

/** Per-tenant rollup: how many open problems, at what severity, health icon. */
export const getTenantHealthOverviewService = async () => {
  try {
    const tenants = await prisma.tenant.findMany({
      select: { id: true, name: true, type: true },
    });

    // Scale safety for 1000s/10000s of tenants: never pull an unbounded
    // result set into memory. Only the most recent open problems are
    // needed to compute each tenant's health color.
    const openLogs = await prisma.tenantErrorLog.findMany({
      where: { status: { in: ["OPEN", "ACKNOWLEDGED"] }, tenantId: { not: null } },
      select: { tenantId: true, severity: true, createdAt: true },
      orderBy: { createdAt: "desc" },
      take: 20000,
    });

    const byTenant = new Map<string, { critical: number; high: number; other: number; lastErrorAt?: Date }>();
    for (const log of openLogs) {
      if (!log.tenantId) continue;
      const bucket = byTenant.get(log.tenantId) || { critical: 0, high: 0, other: 0 };
      if (log.severity === "CRITICAL") bucket.critical++;
      else if (log.severity === "HIGH") bucket.high++;
      else bucket.other++;
      if (!bucket.lastErrorAt || log.createdAt > bucket.lastErrorAt) bucket.lastErrorAt = log.createdAt;
      byTenant.set(log.tenantId, bucket);
    }

    return tenants.map((t) => {
      const bucket = byTenant.get(t.id) || { critical: 0, high: 0, other: 0 };
      return {
        tenantId: t.id,
        tenantName: t.name,
        tenantType: t.type,
        openProblems: bucket.critical + bucket.high + bucket.other,
        critical: bucket.critical,
        high: bucket.high,
        other: bucket.other,
        lastErrorAt: bucket.lastErrorAt || null,
        health: computeHealth(bucket.critical, bucket.high, bucket.other),
      };
    });
  } catch (error) {
    console.error("[YNCMS] getTenantHealthOverviewService failed (non-fatal):", error);
    return []; // Dashboard degrades to empty, never throws upward.
  }
};

export const getErrorLogsService = async (filters: {
  tenantId?: string;
  status?: string;
  severity?: string;
  page?: number;
  limit?: number;
}) => {
  try {
    const page = Math.max(1, filters.page || 1);
    const limit = Math.min(100, Math.max(1, filters.limit || 25));

    const where: any = {};
    if (filters.tenantId) where.tenantId = filters.tenantId;
    if (filters.status) where.status = filters.status;
    if (filters.severity) where.severity = filters.severity;

    const [items, total] = await Promise.all([
      prisma.tenantErrorLog.findMany({
        where,
        orderBy: { createdAt: "desc" },
        skip: (page - 1) * limit,
        take: limit,
        include: { tenant: { select: { name: true, type: true } } },
      }),
      prisma.tenantErrorLog.count({ where }),
    ]);

    return { items, total, page, limit, pages: Math.ceil(total / limit) || 1 };
  } catch (error) {
    console.error("[YNCMS] getErrorLogsService failed (non-fatal):", error);
    return { items: [], total: 0, page: 1, limit: 25, pages: 1 };
  }
};

export const getErrorLogByIdService = async (id: string) => {
  try {
    return await prisma.tenantErrorLog.findUnique({
      where: { id },
      include: { tenant: { select: { name: true, type: true } } },
    });
  } catch (error) {
    console.error("[YNCMS] getErrorLogByIdService failed (non-fatal):", error);
    return null;
  }
};

/**
 * Human-in-the-loop resolve. This NEVER applies a code fix itself — it only
 * records the developer's decision (acknowledge/resolve/ignore + note).
 * Actually patching code stays a manual, reviewed, branch-only action per
 * the YNCMS safety rules — this endpoint only tracks that decision.
 */
export const resolveErrorLogService = async (
  id: string,
  status: "ACKNOWLEDGED" | "RESOLVED" | "IGNORED",
  resolvedBy?: string,
  resolutionNote?: string
) => {
  try {
    return await prisma.tenantErrorLog.update({
      where: { id },
      data: {
        status,
        resolvedBy: resolvedBy || undefined,
        resolvedAt: status === "RESOLVED" ? new Date() : undefined,
        resolutionNote: resolutionNote || undefined,
      },
    });
  } catch (error) {
    console.error("[YNCMS] resolveErrorLogService failed (non-fatal):", error);
    return null;
  }
};

/**
 * Stores an AI-generated suggestion text against the error log. This is
 * ONLY a note for the developer to read — it never touches ERP source
 * files and never changes `status` on its own (resolve is a separate,
 * explicit developer action).
 */
export const saveSuggestedFixService = async (id: string, suggestedFix: string) => {
  try {
    return await prisma.tenantErrorLog.update({
      where: { id },
      data: { suggestedFix },
    });
  } catch (error) {
    console.error("[YNCMS] saveSuggestedFixService failed (non-fatal):", error);
    return null;
  }
};
