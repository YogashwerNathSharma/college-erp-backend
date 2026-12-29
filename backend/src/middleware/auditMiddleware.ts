import { Request, Response, NextFunction } from "express";
import prisma from "../utils/prisma";

// ─── Short-TTL cache for the userName/userEmail lookup below ───
// The JWT carries only {userId, tenantId, role} (no name/email), so this
// middleware used to run an extra prisma.user.findUnique() on EVERY single
// write request (POST/PUT/PATCH/DELETE) just to label the audit log with a
// human name. A name rarely changes within a few minutes, so cache it
// instead of hitting the DB every time.
const USER_LABEL_TTL_MS = 5 * 60 * 1000; // 5 minutes
const userLabelCache = new Map<string, { name: string; email?: string; expires: number }>();

// ══════════════════════════════════════════════════════════
// AUDIT MIDDLEWARE
// Auto-captures all write operations (POST, PUT, PATCH, DELETE)
// ══════════════════════════════════════════════════════════

/**
 * Parse user-agent for browser, device, OS info
 */
function parseUserAgent(userAgent?: string) {
  if (!userAgent) return { browser: "Unknown", device: "Unknown", os: "Unknown" };
  
  // Simple regex parsing (no external dependency)
  const browserMatch = userAgent.match(/(Chrome|Firefox|Safari|Edge|Opera|MSIE|Trident)[\/\s](\d+)/i);
  const osMatch = userAgent.match(/(Windows NT|Mac OS X|Linux|Android|iOS)[\/\s]?([0-9._]*)/i);
  const isMobile = /Mobile|Android|iPhone|iPad/i.test(userAgent);

  return {
    browser: browserMatch ? `${browserMatch[1]} ${browserMatch[2]}` : "Unknown",
    device: isMobile ? "Mobile" : "Desktop",
    os: osMatch ? `${osMatch[1]} ${osMatch[2]}`.trim() : "Unknown",
  };
}

/**
 * Get client IP address (handles proxy headers)
 * app.ts sets `app.set("trust proxy", 1)`, so req.ip already resolves the
 * real client IP correctly from X-Forwarded-For (one trusted hop only).
 * Reading the header directly (leftmost entry) is attacker-controlled —
 * an attacker can set any IP they want there. Always use req.ip instead.
 */
function getClientIP(req: Request): string {
  return req.ip || req.socket.remoteAddress || "Unknown";
}

/**
 * Determine action type from HTTP method
 */
function getActionFromMethod(method: string, path: string): string {
  if (path.includes("/login")) return "LOGIN";
  if (path.includes("/logout")) return "LOGOUT";
  if (path.includes("/export")) return "EXPORT";
  if (path.includes("/print")) return "PRINT";
  if (path.includes("/approve")) return "APPROVE";
  if (path.includes("/reject")) return "REJECT";

  switch (method) {
    case "POST": return "CREATE";
    case "PUT":
    case "PATCH": return "UPDATE";
    case "DELETE": return "DELETE";
    default: return "VIEW";
  }
}

/**
 * Extract module name from URL path
 */
function getModuleFromPath(path: string): string {
  // Pattern: /api/{module}/... or /api/tenants/:id/{module}/...
  const parts = path.split("/").filter(Boolean);
  const apiIndex = parts.indexOf("api");
  if (apiIndex === -1) return "unknown";

  // Skip "api" and "tenants/:id" if present
  let moduleIndex = apiIndex + 1;
  if (parts[moduleIndex] === "tenants") {
    moduleIndex += 2; // skip "tenants" and ":tenantId"
  }

  return parts[moduleIndex] || "unknown";
}

/**
 * Calculate changes between two objects
 */
function calculateChanges(previousData: any, newData: any): any[] {
  if (!previousData || !newData) return [];

  const changes: any[] = [];
  const allKeys = new Set([...Object.keys(previousData), ...Object.keys(newData)]);

  for (const key of allKeys) {
    // Skip internal fields
    if (["_id", "id", "createdAt", "updatedAt", "__v"].includes(key)) continue;

    const oldVal = previousData[key];
    const newVal = newData[key];

    if (JSON.stringify(oldVal) !== JSON.stringify(newVal)) {
      changes.push({
        field: key,
        oldValue: oldVal,
        newValue: newVal,
      });
    }
  }

  return changes;
}

/**
 * Audit middleware - attaches to all routes
 * Only logs write operations (POST, PUT, PATCH, DELETE)
 */
export const auditMiddleware = (req: Request, res: Response, next: NextFunction) => {
  const method = req.method.toUpperCase();

  // Only audit write operations
  if (!["POST", "PUT", "PATCH", "DELETE"].includes(method)) {
    return next();
  }

  // Skip health checks and internal routes
  const path = req.originalUrl || req.url;
  if (path.includes("/health") || path.includes("/ping") || path.includes("/api/search/reindex")) {
    return next();
  }

  // Skip the audit routes themselves to prevent infinite loops
  if (path.includes("/api/audit")) {
    return next();
  }

  // Capture original response.json to intercept response data
  const originalJson = res.json.bind(res);
  const startTime = Date.now();

  res.json = function (body: any) {
    // Only log successful operations
    if (res.statusCode >= 200 && res.statusCode < 300 && body?.success !== false) {
      const user = (req as any).user;
      const tenantId = user?.tenantId || req.params.tenantId;

      if (user && tenantId) {
        const { browser, device, os } = parseUserAgent(req.headers["user-agent"]);
        const action = getActionFromMethod(method, path);
        const module = getModuleFromPath(path);
        const duration = Date.now() - startTime;

        // Determine entity info from response
        // NOTE: entityId is a REQUIRED field in the AuditLog schema. Some bulk
        // endpoints (e.g. admit-card generate) return no single id and carry no
        // :id route param, which previously made this undefined and crashed the
        // entire audit insert. Fall back to any available id, else "N/A".
        const entityId =
          body?.data?.id ||
          req.params.id ||
          req.params.studentId ||
          req.params.teacherId ||
          req.params.examId ||
          "N/A";
        const entityType = getEntityTypeFromModule(module);

        // Build audit entry.
        // NOTE: the JWT only carries { userId, tenantId, role } — it has NO
        // name/email. So user.name/user.email are undefined and logs showed
        // "Unknown". We fill userName/userEmail by looking the user up in the
        // DB by userId (below, before create).
        const auditUserId = user.userId || user.id;
        const auditData: any = {
          tenantId,
          userId: auditUserId,
          userName: user.name || user.email || undefined,
          userRole: user.role || "UNKNOWN",
          action,
          module,
          entityId,
          entityType: entityType || undefined,
          entity: entityType || module,
          ipAddress: getClientIP(req),
          userAgent: req.headers["user-agent"],
          isRollbackable: ["CREATE", "UPDATE", "DELETE"].includes(action),
          metadata: { browser, device, os, duration, path },
        };

        // For updates, try to capture previous/new data
        if (action === "UPDATE" && body?.data) {
          auditData.newValue = sanitizeData(body.data);
          // previousData would need to be set by the controller before update
          if ((req as any)._auditPreviousData) {
            auditData.oldValue = (req as any)._auditPreviousData;
          }
        } else if (action === "CREATE" && body?.data) {
          auditData.newValue = sanitizeData(body.data);
        } else if (action === "DELETE") {
          if ((req as any)._auditPreviousData) {
            auditData.oldValue = (req as any)._auditPreviousData;
          }
        }

        // Fire and forget - don't block response.
        // First resolve the actor's name/email from DB (JWT has neither),
        // then write the log. Falls back to "Unknown" only if lookup fails.
        (async () => {
          try {
            if (!auditData.userName && auditUserId) {
              let label = userLabelCache.get(auditUserId);
              if (!label || label.expires < Date.now()) {
                const u = await prisma.user.findUnique({
                  where: { id: auditUserId },
                  select: { name: true, email: true },
                });
                label = {
                  name: u?.name || u?.email || "Unknown",
                  email: u?.email,
                  expires: Date.now() + USER_LABEL_TTL_MS,
                };
                userLabelCache.set(auditUserId, label);
              }
              auditData.userName = label.name;
              // email stored inside metadata (AuditLog has no userEmail column)
              if (label.email) auditData.metadata = { ...(auditData.metadata || {}), userEmail: label.email };
            }
            if (!auditData.userName) auditData.userName = "Unknown";
            await prisma.auditLog.create({ data: auditData });
          } catch (err: any) {
            console.error("Audit log creation failed:", err.message);
          }
        })();
      }
    }

    return originalJson(body);
  } as any;

  next();
};

/**
 * Helper middleware: Capture previous data before update/delete
 * Use this in controllers: router.put("/:id", captureForAudit("Student"), updateHandler)
 */
export const captureForAudit = (modelName: string) => {
  return async (req: Request, res: Response, next: NextFunction) => {
    try {
      const entityId = req.params.id as string;
      if (entityId) {
        const model = (prisma as any)[modelName.charAt(0).toLowerCase() + modelName.slice(1)];
        if (model) {
          const tenantId = (req as any).user?.tenantId || req.params.tenantId;
          let existing: any = null;
          if (tenantId) {
            try {
              // Scope to the caller's tenant so this can never read (and leak
              // into the audit log) another tenant's record by guessing/
              // iterating ids.
              existing = await model.findFirst({ where: { id: entityId, tenantId } });
            } catch {
              // Model has no tenantId field (a few global/platform models) —
              // fall back to a plain id lookup for those only.
              existing = await model.findUnique({ where: { id: entityId } });
            }
          } else {
            existing = await model.findUnique({ where: { id: entityId } });
          }
          if (existing) {
            (req as any)._auditPreviousData = sanitizeData(existing);
          }
        }
      }
    } catch (error) {
      // Don't block the request if capture fails
      console.error("Audit capture failed:", error);
    }
    next();
  };
};

/**
 * Map module names to entity types
 */
function getEntityTypeFromModule(module: string): string {
  const mapping: Record<string, string> = {
    students: "Student",
    teachers: "Teacher",
    teacher: "Teacher",
    fees: "Payment",
    attendance: "Attendance",
    exam: "Exam",
    exams: "Exam",
    timetable: "Timetable",
    transport: "Vehicle",
    library: "Book",
    hostel: "HostelRoom",
    hr: "Staff",
    communication: "Notice",
    certificates: "Certificate",
    inventory: "Asset",
    "gate-pass": "GatePass",
    events: "Event",
    helpdesk: "Ticket",
    workflow: "Workflow",
    forms: "FormTemplate",
    reports: "GeneratedReport",
    settings: "Settings",
    backup: "Backup",
    users: "User",
    classes: "Class",
    sections: "Section",
    subjects: "Subject",
  };
  return mapping[module] || module.charAt(0).toUpperCase() + module.slice(1);
}

/**
 * Remove sensitive fields from data before storing in audit log
 */
function sanitizeData(data: any): any {
  if (!data) return null;
  const sanitized = { ...data };
  // Remove sensitive fields
  delete sanitized.password;
  delete sanitized.resetOtp;
  delete sanitized.resetOtpExpiry;
  delete sanitized.apiKey;
  delete sanitized.apiSecret;
  return sanitized;
}

/**
 * Login audit helper - call from auth controller
 */
export const auditLogin = async (
  tenantId: string,
  userId: string,
  userName: string,
  userRole: string,
  req: Request,
  isSuccessful: boolean = true,
  failReason?: string
) => {
  try {
    // LoginHistory.tenantId and userId are Mongo ObjectIds. A failed login has
    // no real tenant/user, so callers pass "unknown". Writing that would throw
    // P2023, so log to console and skip the DB write instead.
    const isObjectId = (v: string) => /^[a-fA-F0-9]{24}$/.test(v || "");
    if (!isObjectId(tenantId) || !isObjectId(userId)) {
      console.warn("Login audit skipped (no valid tenant/user id):", {
        userName,
        action: isSuccessful ? "LOGIN" : "FAILED_LOGIN",
        failReason,
      });
      return;
    }

    const { browser, device, os } = parseUserAgent(req.headers["user-agent"]);
    await prisma.loginHistory.create({
      data: {
        tenantId,
        userId,
        userName,
        userRole,
        action: isSuccessful ? "LOGIN" : "FAILED_LOGIN",
        ipAddress: getClientIP(req),
        userAgent: req.headers["user-agent"],
        browser,
        device,
        os,
        isSuccessful,
        failReason,
        loginAt: new Date(),
      },
    });
  } catch (error) {
    console.error("Login audit failed:", error);
  }
};

/**
 * Logout audit helper - call from auth controller
 */
export const auditLogout = async (
  tenantId: string,
  userId: string,
  userName: string,
  userRole: string,
  req: Request
) => {
  try {
    const { browser, device, os } = parseUserAgent(req.headers["user-agent"]);

    // Find the last login for this user and update logoutAt
    const lastLogin = await prisma.loginHistory.findFirst({
      where: { tenantId, userId, action: "LOGIN", logoutAt: null },
      orderBy: { createdAt: "desc" },
    });

    if (lastLogin) {
      const duration = Math.floor((Date.now() - lastLogin.loginAt.getTime()) / 1000);
      await prisma.loginHistory.update({
        where: { id: lastLogin.id },
        data: { logoutAt: new Date(), duration },
      });
    }

    // Also create a logout entry
    await prisma.loginHistory.create({
      data: {
        tenantId,
        userId,
        userName,
        userRole,
        action: "LOGOUT",
        ipAddress: getClientIP(req),
        userAgent: req.headers["user-agent"],
        browser,
        device,
        os,
        isSuccessful: true,
      },
    });
  } catch (error) {
    console.error("Logout audit failed:", error);
  }
};
