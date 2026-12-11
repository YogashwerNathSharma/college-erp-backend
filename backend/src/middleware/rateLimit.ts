import rateLimit, { ipKeyGenerator } from "express-rate-limit";
import type { Request } from "express";
import jwt from "jsonwebtoken";

// ─────────────────────────────────────────────────────────────
// Key helpers
// Limits are counted PER USER (verified JWT userId), not per IP —
// a whole college on one WiFi / one proxy IP must not share a bucket.
// Unauthenticated requests fall back to the client IP (IPv6-safe).
// NOTE: requires app.set("trust proxy", 1) so req.ip is the real client IP.
// ─────────────────────────────────────────────────────────────
const clientIp = (req: Request) => ipKeyGenerator(req.ip || "unknown");

const userOrIpKey = (req: Request): string => {
  const auth = req.headers.authorization;
  if (auth && auth.startsWith("Bearer ")) {
    try {
      // verify (not decode) — a forged token must not get its own bucket
      const decoded = jwt.verify(auth.slice(7), process.env.JWT_SECRET!) as { userId?: string };
      if (decoded?.userId) return `user:${decoded.userId}`;
    } catch {
      /* invalid/expired token → fall back to IP */
    }
  }
  return `ip:${clientIp(req)}`;
};

// General API limiter — 5000 requests / 15 min PER USER
export const rateLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 5000,
  keyGenerator: userOrIpKey,
  message: { success: false, message: "Too many requests, please try again later." },
  standardHeaders: true,
  legacyHeaders: false,
});

// Strict limiter for login / forgot / reset password only.
// Counted per IP + email, and ONLY failed attempts count — so 40 (or 100)
// teachers logging in together from the same college network are never blocked,
// while brute-force on any single account is still stopped.
export const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 10,
  skipSuccessfulRequests: true,
  keyGenerator: (req: Request) => {
    const email = String(req.body?.email || req.body?.username || "").toLowerCase().trim();
    return `auth:${clientIp(req)}:${email}`;
  },
  message: { success: false, message: "Too many login attempts, please try again after 15 minutes." },
  standardHeaders: true,
  legacyHeaders: false,
});

// File upload limiter — 30 uploads / 15 min PER USER
export const uploadLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 30,
  keyGenerator: userOrIpKey,
  message: { success: false, message: "Too many file uploads, please try again later." },
  standardHeaders: true,
  legacyHeaders: false,
  // Only count requests with Content-Type multipart/form-data
  skip: (req) => !req.headers["content-type"]?.includes("multipart/form-data"),
});
