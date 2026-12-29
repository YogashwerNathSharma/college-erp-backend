import dotenv from "dotenv";
dotenv.config();
import app from "./app";
import prisma from "./utils/prisma";
import logger from "./config/logger";
import { initializeBackupSchedules } from "./modules/backup/backup.service";
import { startKeepAlive, stopKeepAlive } from "./utils/keep-alive";

const PORT = process.env.PORT || 5000;

// M6 (production audit fix): environment check at startup. Optional/partial
// integrations only WARN, but a missing/weak secret in production now stops
// the process before it ever binds the port (fail-closed) instead of just
// logging a warning and serving traffic with a broken/guessable config.
const checkEnv = () => {
  const warn = (m: string) => logger.warn(`[env] ${m}`);
  const fail = (m: string) => logger.error(`[env] FATAL: ${m}`);
  const isProd = process.env.NODE_ENV === "production";
  const criticalFailures: string[] = [];

  for (const k of ["DATABASE_URL", "JWT_SECRET"]) {
    if (!process.env[k]) {
      if (isProd) criticalFailures.push(`${k} is not set`);
      else warn(`${k} is NOT set - the app will not work correctly`);
    }
  }

  const js = process.env.JWT_SECRET || "";
  const weakSecrets = ["supersecret", "secret", "changeme", "your-secret-key", "your-super-secret-jwt-key-change-in-production"];
  if (js) {
    // A short secret is brute-forceable. Warn in dev (so local setup isn't
    // blocked), but refuse to boot a PRODUCTION deploy with one — same
    // fail-closed treatment as a missing/well-known-weak secret.
    if (js.length < 32) {
      if (isProd) criticalFailures.push("JWT_SECRET is shorter than 32 characters - too weak/brute-forceable for production");
      else warn("JWT_SECRET is shorter than 32 characters - rotate it to a long random value when convenient (C3)");
    }
    if (weakSecrets.includes(js.toLowerCase())) {
      if (isProd) criticalFailures.push("JWT_SECRET is a well-known default/weak value");
      else warn("JWT_SECRET is a well-known weak value - change it now");
    }
  }
  if (process.env.JWT_REFRESH_SECRET && process.env.JWT_REFRESH_SECRET === js) warn("JWT_REFRESH_SECRET is the same as JWT_SECRET");
  if (isProd && !process.env.CORS_ORIGIN) warn("CORS_ORIGIN is not set in production");
  if (isProd && process.env.CORS_ORIGIN && process.env.CORS_STRICT !== "true") warn("CORS_STRICT is not 'true' - any *.onrender.com site can call the API (H5)");
  const groups: Record<string, string[]> = {
    Cloudinary: ["CLOUDINARY_CLOUD_NAME", "CLOUDINARY_API_KEY", "CLOUDINARY_API_SECRET"],
    "Razorpay (legacy)": ["RAZORPAY_KEY_ID", "RAZORPAY_KEY_SECRET"],
    "Razorpay (TEST)": ["RAZORPAY_TEST_KEY_ID", "RAZORPAY_TEST_KEY_SECRET"],
    "Razorpay (LIVE)": ["RAZORPAY_LIVE_KEY_ID", "RAZORPAY_LIVE_KEY_SECRET"],
  };
  for (const [name, keys] of Object.entries(groups)) {
    const set = keys.filter((k) => process.env[k]);
    if (set.length > 0 && set.length < keys.length) warn(`${name} is partly configured - missing: ${keys.filter((k) => !process.env[k]).join(", ")}`);
  }
  if (isProd && !process.env.REDIS_URL) warn("REDIS_URL is not set - caches and rate limits live in server memory (H2)");

  if (criticalFailures.length > 0) {
    criticalFailures.forEach(fail);
    console.error("[env] FATAL:", criticalFailures.join(" | "));
    fail("Refusing to start in production with an insecure/incomplete configuration. Fix the above (Render > Environment) and redeploy.");
    process.exit(1);
  }
};

// Run BEFORE the app binds the port, so a bad production config never serves traffic.
checkEnv();

app.listen(PORT, async () => {
  logger.info(`🚀 Server running on port ${PORT}`, { port: PORT, env: process.env.NODE_ENV });
  
  // Warm up Prisma/MongoDB connection pool
  try {
    await prisma.$runCommandRaw({ ping: 1 });
    logger.info("✅ MongoDB connection warmed up");
  } catch (err) {
    logger.warn("⚠️ MongoDB warmup failed", { error: (err as any)?.message });
  }

  // Initialize backup cron jobs (non-blocking)
  try {
    await initializeBackupSchedules();
  } catch (error) {
    logger.warn("[Backup] Scheduler init skipped", { error: (error as any)?.message });
  }

  // ⚡ Keep-Alive: Self-ping every 12 minutes to prevent Render free tier sleep
  startKeepAlive();
});

// Graceful shutdown
const gracefulShutdown = async (signal: string) => {
  logger.info(`${signal} received. Shutting down gracefully...`);
  
  stopKeepAlive();
  try {
    await prisma.$disconnect();
    logger.info("Database disconnected");
  } catch (err) {
    logger.error("Error during shutdown", { error: (err as any)?.message });
  }

  process.exit(0);
};

process.on("SIGTERM", () => gracefulShutdown("SIGTERM"));
process.on("SIGINT", () => gracefulShutdown("SIGINT"));

// Catch unhandled errors
process.on("unhandledRejection", (reason: any) => {
  logger.error("Unhandled Promise Rejection", { reason: reason?.message || reason });
});

process.on("uncaughtException", (error: Error) => {
  logger.error("Uncaught Exception", { error: error.message, stack: error.stack });
  process.exit(1);
});
