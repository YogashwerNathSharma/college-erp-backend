import { Request } from "express";
import prisma from "./prisma";

/**
 * YNCMS Error Capture — crash-isolated by design.
 *
 * Golden rule: the ERP must keep running no matter what happens inside
 * this file. This function:
 *   1. NEVER throws — every internal step is wrapped in try/catch.
 *   2. NEVER awaited by the caller — it is fired with `.catch()` only,
 *      so a slow/broken DB write can never delay or fail the real
 *      response the user is waiting for.
 *   3. Runs AFTER the response, via setImmediate, so it is fully off the
 *      request's critical path.
 *   4. Has a hard timeout — if the DB write itself hangs, it is abandoned
 *      instead of leaking a pending operation.
 *
 * If this whole module were deleted or the error_logs collection dropped,
 * every other ERP feature keeps working untouched — this is an additive,
 * side-channel observer, not a dependency of any request flow.
 */

const CAPTURE_TIMEOUT_MS = 3000;

function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error("capture-timeout")), ms);
    promise.then(
      (v) => { clearTimeout(timer); resolve(v); },
      (e) => { clearTimeout(timer); reject(e); }
    );
  });
}

/** Best-effort extraction of "file:line" from a Node/TS stack trace. */
function parseFileAndLine(stack?: string): { fileName?: string; lineNumber?: number } {
  try {
    if (!stack) return {};
    const lines = stack.split("\n").slice(1);
    for (const line of lines) {
      // match .../src/modules/xyz/foo.controller.ts:42:10
      const m = line.match(/([\w\-./\\]+\.ts):(\d+):\d+/);
      if (m) {
        const parts = m[1].split(/[\\/]/);
        // Keep everything from "src" onward (the real project-relative
        // path), not just the last 3 segments — a fixed slice count
        // silently drops the "src" folder for deeply-nested files,
        // which then makes every downstream file read/write resolve
        // to the wrong (non-existent) path.
        const srcIndex = parts.lastIndexOf("src");
        const relevant = srcIndex >= 0 ? parts.slice(srcIndex) : parts.slice(-3);
        return { fileName: relevant.join("/"), lineNumber: parseInt(m[2], 10) };
      }
    }
  } catch {
    // never let parsing break capture
  }
  return {};
}

function classifySeverity(statusCode?: number): string {
  if (!statusCode) return "HIGH";
  if (statusCode >= 500) return "CRITICAL";
  if (statusCode === 403 || statusCode === 401) return "HIGH";
  if (statusCode >= 400) return "MEDIUM";
  return "LOW";
}

/**
 * captureTenantError — call this from error.middleware.ts (and anywhere
 * else useful) with `.catch(() => {})` or fire-and-forget. Do NOT `await`
 * it on the response path.
 */
export async function captureTenantError(err: any, req: Request, statusCode?: number): Promise<void> {
  // Entire body wrapped — this function is contractually non-throwing.
  try {
    const { fileName, lineNumber } = parseFileAndLine(err?.stack);
    const user = (req as any).user || {};

    const record = {
      tenantId: user?.tenantId || undefined,
      academicYearId: (req as any).academicYearId || user?.academicYearId || undefined,
      userId: user?.userId || undefined,
      userRole: user?.role || undefined,
      method: req.method,
      pageUrl: req.originalUrl || req.url || "unknown",
      fileName,
      lineNumber,
      errorName: err?.name || "Error",
      errorMessage: String(err?.message || "Unknown error").slice(0, 2000),
      stackTrace: err?.stack ? String(err.stack).slice(0, 8000) : undefined,
      statusCode,
      severity: classifySeverity(statusCode),
      status: "OPEN",
    };

    await withTimeout(
      prisma.tenantErrorLog.create({ data: record as any }),
      CAPTURE_TIMEOUT_MS
    );
  } catch (captureError) {
    // Swallow completely. Logging a logging-failure to console only —
    // never rethrow, never reject up to the caller.
    try {
      console.error("[YNCMS] error-capture failed (non-fatal, ERP unaffected):", captureError);
    } catch {
      /* even console can't break us */
    }
  }
}

/** Fire-and-forget helper for call sites that must not `await` this. */
export function captureTenantErrorAsync(err: any, req: Request, statusCode?: number): void {
  try {
    setImmediate(() => {
      captureTenantError(err, req, statusCode).catch(() => {});
    });
  } catch {
    // setImmediate itself cannot reasonably throw, but just in case.
  }
}
