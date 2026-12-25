/**
 * YNCMS-style real metrics collector for the System Monitoring page.
 *
 * Replaces the previous Math.random()-based fake "API Monitoring" and
 * "Response Time" data with genuine in-memory counters built from real
 * requests. Everything here is additive and isolated:
 *   - No existing middleware/logger is modified or removed.
 *   - Every public function is wrapped so a problem here can only ever
 *     return an empty/safe result — it can never throw into the request
 *     path or crash the server.
 *   - Memory is bounded (ring buffers / capped maps) so this can never
 *     grow unbounded on a long-running server.
 */

interface RequestSample {
  timestampMinute: number; // epoch minutes, for per-minute bucketing
  path: string;
  method: string;
  statusCode: number;
  durationMs: number;
}

const MAX_MINUTE_BUCKETS = 180; // 3 hours of per-minute response-time history
const MAX_HOUR_BUCKETS = 48; // 2 days of hourly request-volume history
const MAX_ENDPOINTS_TRACKED = 200; // cap distinct path+method combos

const perMinute = new Map<number, { total: number; sum: number; samples: number[] }>();
const perHour = new Map<number, { total: number; success: number; errors: number }>();
const perEndpoint = new Map<string, { calls: number; totalLatency: number; errors: number }>();
const errorCodeCounts = new Map<number, number>();

function nowMinuteBucket(): number {
  return Math.floor(Date.now() / 60000);
}
function nowHourBucket(): number {
  return Math.floor(Date.now() / 3600000);
}

function prune<K>(map: Map<K, any>, maxSize: number) {
  if (map.size <= maxSize) return;
  const keys = Array.from(map.keys()).sort((a: any, b: any) => a - b);
  const toRemove = keys.slice(0, map.size - maxSize);
  for (const k of toRemove) map.delete(k);
}

/** Record one completed request. Never throws. */
export function recordApiRequest(sample: RequestSample): void {
  try {
    const minute = sample.timestampMinute;
    const hour = Math.floor((minute * 60000) / 3600000);

    // Per-minute response-time bucket
    const mBucket = perMinute.get(minute) || { total: 0, sum: 0, samples: [] };
    mBucket.total += 1;
    mBucket.sum += sample.durationMs;
    mBucket.samples.push(sample.durationMs);
    if (mBucket.samples.length > 500) mBucket.samples.shift(); // cap per-bucket memory
    perMinute.set(minute, mBucket);
    prune(perMinute, MAX_MINUTE_BUCKETS);

    // Per-hour volume/error bucket
    const hBucket = perHour.get(hour) || { total: 0, success: 0, errors: 0 };
    hBucket.total += 1;
    if (sample.statusCode >= 400) hBucket.errors += 1;
    else hBucket.success += 1;
    perHour.set(hour, hBucket);
    prune(perHour, MAX_HOUR_BUCKETS);

    // Per-endpoint rollup
    const key = `${sample.method} ${sample.path}`;
    const eBucket = perEndpoint.get(key) || { calls: 0, totalLatency: 0, errors: 0 };
    eBucket.calls += 1;
    eBucket.totalLatency += sample.durationMs;
    if (sample.statusCode >= 400) eBucket.errors += 1;
    perEndpoint.set(key, eBucket);
    if (perEndpoint.size > MAX_ENDPOINTS_TRACKED) {
      // Drop the least-called endpoint to bound memory.
      let minKey: string | null = null;
      let minCalls = Infinity;
      for (const [k, v] of perEndpoint) {
        if (v.calls < minCalls) { minCalls = v.calls; minKey = k; }
      }
      if (minKey) perEndpoint.delete(minKey);
    }

    // Error code breakdown
    if (sample.statusCode >= 400) {
      errorCodeCounts.set(sample.statusCode, (errorCodeCounts.get(sample.statusCode) || 0) + 1);
    }
  } catch {
    // Metrics must never affect the real request — swallow silently.
  }
}

/** Real per-minute response time history (avg/p95/p99), oldest first. */
export function getResponseTimeHistoryReal(limit = 60) {
  try {
    const minutes = Array.from(perMinute.keys()).sort((a, b) => a - b).slice(-limit);
    return minutes.map((m) => {
      const bucket = perMinute.get(m)!;
      const sorted = [...bucket.samples].sort((a, b) => a - b);
      const pct = (p: number) => (sorted.length ? sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * p))] : 0);
      return {
        timestamp: new Date(m * 60000).toISOString(),
        avg: bucket.total ? Math.round(bucket.sum / bucket.total) : 0,
        p95: pct(0.95),
        p99: pct(0.99),
      };
    });
  } catch {
    return [];
  }
}

/** Real hourly request-volume + error-rate history, oldest first. */
export function getHourlyStatsReal(limit = 24) {
  try {
    const hours = Array.from(perHour.keys()).sort((a, b) => a - b).slice(-limit);
    return hours.map((h) => {
      const bucket = perHour.get(h)!;
      return {
        hour: new Date(h * 3600000).toISOString(),
        total: bucket.total,
        success: bucket.success,
        errors: bucket.errors,
        errorRate: bucket.total ? Math.round((bucket.errors / bucket.total) * 10000) / 100 : 0,
      };
    });
  } catch {
    return [];
  }
}

/** Real top endpoints by call volume. */
export function getTopEndpointsReal(limit = 10) {
  try {
    return Array.from(perEndpoint.entries())
      .map(([path, v]) => ({
        path,
        calls: v.calls,
        avgLatency: v.calls ? Math.round(v.totalLatency / v.calls) : 0,
        errorRate: v.calls ? Math.round((v.errors / v.calls) * 10000) / 100 : 0,
      }))
      .sort((a, b) => b.calls - a.calls)
      .slice(0, limit);
  } catch {
    return [];
  }
}

/** Real error-code breakdown, highest count first. */
export function getErrorBreakdownReal(limit = 10) {
  const LABELS: Record<number, string> = {
    400: "Bad Request", 401: "Unauthorized", 403: "Forbidden", 404: "Not Found",
    409: "Conflict", 422: "Unprocessable", 429: "Rate Limited", 500: "Server Error",
    502: "Bad Gateway", 503: "Service Unavailable",
  };
  try {
    return Array.from(errorCodeCounts.entries())
      .map(([code, count]) => ({ code, label: LABELS[code] || `HTTP ${code}`, count }))
      .sort((a, b) => b.count - a.count)
      .slice(0, limit);
  } catch {
    return [];
  }
}

export function currentMinuteBucket(): number {
  return nowMinuteBucket();
}
export function currentHourBucket(): number {
  return nowHourBucket();
}
