import dotenv from "dotenv";
dotenv.config();
import app from "./app";
import prisma from "./utils/prisma";
import logger from "./config/logger";
import { initializeBackupSchedules } from "./modules/backup/backup.service";
import { startKeepAlive, stopKeepAlive } from "./utils/keep-alive";

const PORT = process.env.PORT || 5000;

// M6: environment check at startup. WARNING ONLY - it never stops the server,
// so a missing optional value can't take a running ERP down.
const checkEnv = () => {
  const warn = (m: string) => logger.warn(`[env] ${m}`);
  const isProd = process.env.NODE_ENV === "production";
  for (const k of ["DATABASE_URL", "JWT_SECRET"]) {
    if (!process.env[k]) warn(`${k} is NOT set - the app will not work correctly`);
  }
  const js = process.env.JWT_SECRET || "";
  if (js && js.length < 32) warn("JWT_SECRET is shorter than 32 characters - rotate it to a long random value (C3)");
  if (js && ["supersecret", "secret", "changeme", "your-secret-key"].includes(js.toLowerCase())) warn("JWT_SECRET is a well-known weak value - change it now");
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
};

app.listen(PORT, async () => {
  logger.info(`🚀 Server running on port ${PORT}`, { port: PORT, env: process.env.NODE_ENV });
  try { checkEnv(); } catch { /* never block startup */ }
  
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
