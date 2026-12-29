import { Request, Response, NextFunction } from "express";
import jwt from "jsonwebtoken";
import prisma from ".././utils/prisma";
import { requestContext } from ".././utils/requestContext";

// C2: a deactivated / deleted user must not keep working until the token expires.
// Result is cached 45s per user so this adds ~no DB load. Fail-CLOSED: if the
// user row is missing or can't be read, the request is rejected (401 / 503).
const userStateCache = new Map<string, { blocked: boolean; expires: number }>();
const USER_STATE_TTL_MS = 45 * 1000;
const USER_STATE_MAX = 5000;

const isUserBlocked = async (userId: string): Promise<boolean> => {
  const hit = userStateCache.get(userId);
  if (hit && hit.expires > Date.now()) return hit.blocked;
  try {
    const u = await prisma.user.findUnique({
      where: { id: userId },
      select: { isActive: true, isDeleted: true, status: true, tenantId: true, role: true },
    });
    // Settings > Users deactivates by writing status = INACTIVE only, so status must be checked too
    // A school suspended / deleted by Super Admin (tenant.isActive=false) must lock out all its users
    let tenantOff = false;
    if (u && u.tenantId && u.role !== "SUPER_ADMIN") {
      const t = await prisma.tenant.findUnique({ where: { id: u.tenantId }, select: { isActive: true, isDeleted: true } });
      tenantOff = !t || t.isActive === false || t.isDeleted === true;
    }
    const blocked = tenantOff || !u || u.isActive === false || u.isDeleted === true || ["INACTIVE", "SUSPENDED", "BLOCKED"].includes(String((u as any).status || "").toUpperCase());
    if (userStateCache.size >= USER_STATE_MAX) userStateCache.clear();
    userStateCache.set(userId, { blocked, expires: Date.now() + USER_STATE_TTL_MS });
    return blocked;
  } catch (e) {
    throw e; // caller answers 503 (fail-closed)
  }
};

export const authMiddleware = async (
  req: Request,
  res: Response,
  next: NextFunction
) => {
  try {
    const authHeader = req.headers.authorization;

    if (!authHeader) {
      return res.status(401).json({ message: "Unauthorized" });
    }

    const parts = authHeader.split(" ");
    if (parts.length !== 2 || parts[0] !== "Bearer") {
      return res.status(401).json({ message: "Invalid token format" });
    }

    const token = parts[1];

    const decoded = jwt.verify(
      token,
      process.env.JWT_SECRET!
    ) as {
      userId: string;
      tenantId: string;
      role: string;
    };

    let blocked: boolean;
    try {
      blocked = await isUserBlocked(decoded.userId);
    } catch (e) {
      console.error("Auth user-state check failed:", e);
      return res.status(503).json({ message: "Could not verify account. Please try again." });
    }
    if (blocked) {
      return res.status(401).json({ message: "Account is deactivated or no longer exists." });
    }
    req.user = decoded;

    // Phase 4 Hardening, Implementation Blueprint v1.0 §9 — stash tenantId/role
    // into the SAME AsyncLocalStorage store timingMiddleware already opened for
    // every request (diagnostics). Purely additive: if the store is somehow
    // absent (shouldn't happen — timingMiddleware is the very first global
    // middleware), this silently does nothing, same as today. Read by the
    // tenant-scoping guard extension in utils/prisma.ts.
    const store = requestContext.getStore();
    if (store) {
      store.tenantId = decoded.tenantId || null;
      store.role = decoded.role || null;
    }

    next();
  } catch (error) {
    console.error("Auth Error:", error);
    return res.status(401).json({ message: "Unauthorized" });
  }
};

/////////////////////////
// SUBSCRIPTION CHECK MIDDLEWARE
/////////////////////////
// ⚡ Perf: only a confirmed ACTIVE subscription is cached (60s, per tenant).
// endDate is still compared on every request, so expiry is never missed;
// expired / missing subscriptions are never cached (always hit the DB).
const activeSubCache = new Map<string, { endDate: number; expires: number }>();
const ACTIVE_SUB_TTL_MS = 60 * 1000;
export const subscriptionCheckMiddleware = async (
  req: Request,
  res: Response,
  next: NextFunction
) => {
  try {
    // IMPORTANT: this middleware is registered globally (app.use(subscriptionCheckMiddleware))
    // at a point in the stack BEFORE many route groups attach their own authMiddleware
    // (e.g. app.use("/api/students", authMiddleware, ...) is registered further down).
    // Relying on req.user set by a prior authMiddleware meant this check silently did
    // nothing for most routes (req.user was always undefined here, so it always hit the
    // "no user attached" early-return below and skipped the subscription check entirely).
    // Decode the token ourselves so the check is self-contained regardless of middleware order.
    let user = req.user;
    if (!user) {
      const authHeader = req.headers.authorization;
      if (authHeader) {
        const parts = authHeader.split(" ");
        if (parts.length === 2 && parts[0] === "Bearer") {
          try {
            const decoded = jwt.verify(parts[1], process.env.JWT_SECRET!) as {
              userId: string;
              tenantId: string;
              role: string;
            };
            user = decoded;
            req.user = decoded;
          } catch {
            // Invalid/expired token — let the route's own authMiddleware (or lack of
            // one, for public routes) decide what happens; this check has nothing to do.
          }
        }
      }
    }

    // If no user attached (no auth), skip
    if (!user) {
      return next();
    }

    // Skip for SUPER_ADMIN
    if (user.role === "SUPER_ADMIN") {
      return next();
    }

    // Skip for these routes (so expired user can still pay)
    const skipPaths = [
  "/api/subscriptions",
  "/api/subscription-payments",
  "/api/auth",
  "/api/settings",
  "/api/super-admin",
];

    const shouldSkip = skipPaths.some((path) =>
      req.originalUrl.startsWith(path)
    );

    if (shouldSkip) {
      return next();
    }

    // Skip if no tenantId
    if (!user.tenantId) {
      return next();
    }

    // ═══ Check active subscription ═══
    // Skip for print/report routes (needed for offline access)
    // IMPORTANT: check only the URL PATH, not the full originalUrl (which
    // includes the query string) — otherwise any route could bypass the
    // subscription check simply by appending e.g. "?x=/print" to its URL.
    const reqPath = ((req.originalUrl || req.path || "").split("?")[0]) || "";
    if (reqPath.includes("/report-card") || reqPath.includes("/consolidated") || reqPath.includes("/print")) {
      return next();
    }

    const subHit = activeSubCache.get(user.tenantId);
    if (subHit && subHit.expires > Date.now() && subHit.endDate >= Date.now()) {
      return next();
    }

    const activeSubscription = await prisma.tenantSubscription.findFirst({
      where: {
        tenantId: user.tenantId,
        isActive: true,
        status: "ACTIVE",
      },
    });

    if (activeSubscription && new Date(activeSubscription.endDate) >= new Date()) {
      activeSubCache.set(user.tenantId, {
        endDate: new Date(activeSubscription.endDate).getTime(),
        expires: Date.now() + ACTIVE_SUB_TTL_MS,
      });
    } else {
      activeSubCache.delete(user.tenantId);
    }

    if (!activeSubscription || new Date(activeSubscription.endDate) < new Date()) {
      // Check 7-day grace period
      if (activeSubscription) {
        const endDate = new Date(activeSubscription.endDate);
        const gracePeriodEnd = new Date(endDate);
        gracePeriodEnd.setDate(gracePeriodEnd.getDate() + 7);

        // Within grace period — allow read-only (GET requests)
        if (new Date() < gracePeriodEnd && req.method === "GET") {
          return next();
        }
      }

      // Auto-expire if date passed beyond grace period
      if (activeSubscription) {
        await prisma.tenantSubscription.update({
          where: { id: activeSubscription.id },
          data: {
            isActive: false,
            status: "EXPIRED",
          },
        });
      }

      return res.status(403).json({
        success: false,
        subscriptionExpired: true,
        message: "Your subscription has expired. Please renew to continue.",
      });
    }

    next();
  } catch (error) {
    console.error("Subscription Check Error:", error);
    // Fail-closed (smart): subscription verify nahi ho paaya.
    // Read-only GET allow (reliability) — par koi bhi data-changing
    // request block, taaki unverified subscription par protected write na ho.
    // Ref: Zero-Trust blueprint SEC-009 (fail-closed).
    if (req.method === "GET") {
      return next();
    }
    return res.status(503).json({
      success: false,
      message:
        "Subscription verification temporarily unavailable. Please try again shortly.",
    });
  }
};
