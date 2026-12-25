import { Request, Response, NextFunction } from "express";
import { recordApiRequest, currentMinuteBucket } from "../utils/apiMetrics.util";

/**
 * Records every request's real method/path/status/duration for the
 * System Monitoring dashboard's "API Monitoring" + "Response Time" tabs.
 *
 * Isolation: wrapped in try/catch, never awaited by anything, and the
 * `finish` handler only ever calls the (self-isolated) recorder — a
 * problem here can never delay, alter, or fail the real response.
 */
export function apiMetricsMiddleware(req: Request, res: Response, next: NextFunction) {
  try {
    const start = Date.now();
    res.on("finish", () => {
      try {
        recordApiRequest({
          timestampMinute: currentMinuteBucket(),
          path: req.route?.path ? `${req.baseUrl}${req.route.path}` : req.path,
          method: req.method,
          statusCode: res.statusCode,
          durationMs: Date.now() - start,
        });
      } catch {
        // Never let metrics recording affect anything post-response.
      }
    });
  } catch {
    // Even middleware setup must never block the request.
  }
  next();
}

export default apiMetricsMiddleware;
