import os from "os";
import { exec } from "child_process";
import { promisify } from "util";
import prisma from "../../utils/prisma";
import { getRedisClient } from "../../config/redis";
import { getQueueStats } from "../../config/queue";
import {
  getResponseTimeHistoryReal,
  getHourlyStatsReal,
  getTopEndpointsReal,
  getErrorBreakdownReal,
} from "../../utils/apiMetrics.util";

const execAsync = promisify(exec);

//////////////////////////////////////////////////////
// SYSTEM METRICS — CPU/RAM were already real; only disk was simulated.
//////////////////////////////////////////////////////

export const getSystemMetricsService = async () => {
  const cpus = os.cpus();
  const totalMem = os.totalmem();
  const freeMem = os.freemem();
  const usedMem = totalMem - freeMem;
  const uptime = os.uptime();

  const cpuUsages = cpus.map((cpu) => {
    const total = Object.values(cpu.times).reduce((a, b) => a + b, 0);
    const idle = cpu.times.idle;
    return Math.round(((total - idle) / total) * 100);
  });
  const avgCPU = Math.round(cpuUsages.reduce((a, b) => a + b, 0) / cpuUsages.length);

  return {
    cpu: {
      usage: avgCPU,
      cores: cpus.length,
      model: cpus[0]?.model || "Unknown",
      speed: cpus[0]?.speed || 0,
      perCore: cpuUsages,
    },
    memory: {
      total: totalMem,
      used: usedMem,
      free: freeMem,
      usage: Math.round((usedMem / totalMem) * 100),
    },
    disk: await getRealDiskMetrics(),
    uptime,
    platform: os.platform(),
    hostname: os.hostname(),
    nodeVersion: process.version,
    pid: process.pid,
    processMemory: process.memoryUsage(),
  };
};

//////////////////////////////////////////////////////
// REAL DISK METRICS — cross-platform, with an honest "unavailable"
// fallback (never fabricated numbers) if the OS command fails.
//////////////////////////////////////////////////////

async function getRealDiskMetrics() {
  try {
    if (process.platform === "win32") {
      // The server's own drive (process.cwd() drive letter), real free/total space.
      const drive = path_parse_drive(process.cwd());
      const { stdout } = await execAsync(
        `wmic logicaldisk where "DeviceID='${drive}'" get Size,FreeSpace /format:value`
      );
      const sizeMatch = stdout.match(/Size=(\d+)/);
      const freeMatch = stdout.match(/FreeSpace=(\d+)/);
      if (sizeMatch && freeMatch) {
        const total = parseInt(sizeMatch[1], 10);
        const free = parseInt(freeMatch[1], 10);
        const used = total - free;
        return buildDiskShape(total, used, free);
      }
    } else {
      // Linux/macOS: real disk usage of the filesystem the app runs on.
      const { stdout } = await execAsync(`df -k "${process.cwd()}" | tail -1`);
      const parts = stdout.trim().split(/\s+/);
      // df -k: Filesystem 1K-blocks Used Available Use% Mounted
      const totalKb = parseInt(parts[1], 10);
      const usedKb = parseInt(parts[2], 10);
      const freeKb = parseInt(parts[3], 10);
      if (!isNaN(totalKb) && !isNaN(usedKb)) {
        return buildDiskShape(totalKb * 1024, usedKb * 1024, freeKb * 1024);
      }
    }
  } catch (error) {
    console.error("[Monitoring] Real disk check failed (non-fatal):", error);
  }

  // Honest fallback — no fabricated numbers, just "not available".
  return {
    total: 0, used: 0, free: 0, usage: 0,
    breakdown: [],
    unavailable: true,
    note: "Disk usage could not be read on this host/platform.",
  };
}

function path_parse_drive(cwd: string): string {
  const match = cwd.match(/^([A-Za-z]:)/);
  return match ? match[1] : "C:";
}

function buildDiskShape(total: number, used: number, free: number) {
  return {
    total,
    used,
    free,
    usage: total ? Math.round((used / total) * 100) : 0,
    // No per-category breakdown is available from a plain OS disk-space
    // check — being honest about that rather than inventing a split.
    breakdown: [],
  };
}

//////////////////////////////////////////////////////
// CPU / RAM HISTORY — real periodic sampling (not random). Starts
// collecting from server boot; early on there will be few points, which
// is the truth, rather than fabricating a fake last-60-minutes history.
//////////////////////////////////////////////////////

const MAX_HISTORY_POINTS = 60;
const cpuHistory: { timestamp: string; usage: number }[] = [];
const ramHistory: { timestamp: string; usage: number }[] = [];

function sampleRealUsageOnce() {
  try {
    const cpus = os.cpus();
    const cpuUsages = cpus.map((cpu) => {
      const total = Object.values(cpu.times).reduce((a, b) => a + b, 0);
      const idle = cpu.times.idle;
      return ((total - idle) / total) * 100;
    });
    const avgCPU = Math.round(cpuUsages.reduce((a, b) => a + b, 0) / cpuUsages.length);
    cpuHistory.push({ timestamp: new Date().toISOString(), usage: avgCPU });
    if (cpuHistory.length > MAX_HISTORY_POINTS) cpuHistory.shift();

    const totalMem = os.totalmem();
    const usedMem = totalMem - os.freemem();
    ramHistory.push({ timestamp: new Date().toISOString(), usage: Math.round((usedMem / totalMem) * 100) });
    if (ramHistory.length > MAX_HISTORY_POINTS) ramHistory.shift();
  } catch (error) {
    console.error("[Monitoring] Real usage sampler failed (non-fatal):", error);
  }
}

// Sample once immediately so the very first dashboard load has at least
// one real point, then every minute thereafter. Isolated — a failure
// here never touches any request path.
try {
  sampleRealUsageOnce();
  setInterval(sampleRealUsageOnce, 60_000);
} catch (error) {
  console.error("[Monitoring] Could not start real usage sampler (non-fatal):", error);
}

export const getCPUHistoryService = () => cpuHistory;
export const getRAMHistoryService = () => ramHistory;

//////////////////////////////////////////////////////
// SERVER HEALTH — real checks for the services we can actually probe.
// Anything we cannot honestly verify is labelled "not_monitored"
// instead of a fabricated random status.
//////////////////////////////////////////////////////

export const getServerHealthService = async () => {
  const services: { name: string; status: string; latency: number; uptime: number | null }[] = [];

  // API Server — we are answering this request, so it is trivially healthy.
  services.push({ name: "API Server", status: "healthy", latency: 0, uptime: null });

  // MongoDB — real ping with real latency.
  try {
    const start = Date.now();
    await prisma.$runCommandRaw({ ping: 1 });
    services.push({ name: "MongoDB", status: "healthy", latency: Date.now() - start, uptime: null });
  } catch (error) {
    services.push({ name: "MongoDB", status: "down", latency: 0, uptime: null });
  }

  // Redis — real ping if configured; honestly "not_configured" otherwise.
  try {
    const client = await getRedisClient();
    if (!client) {
      services.push({ name: "Redis Cache", status: "not_configured", latency: 0, uptime: null });
    } else {
      const start = Date.now();
      await client.ping();
      services.push({ name: "Redis Cache", status: "healthy", latency: Date.now() - start, uptime: null });
    }
  } catch (error) {
    services.push({ name: "Redis Cache", status: "down", latency: 0, uptime: null });
  }

  return services;
};

//////////////////////////////////////////////////////
// RESPONSE TIME HISTORY — real, from apiMetrics.util
//////////////////////////////////////////////////////

export const getResponseTimeHistoryService = () => getResponseTimeHistoryReal(60);

//////////////////////////////////////////////////////
// API MONITORING — real, from apiMetrics.util
//////////////////////////////////////////////////////

export const getAPIMonitoringService = () => ({
  history: getHourlyStatsReal(24),
  endpoints: getTopEndpointsReal(10),
  errorBreakdown: getErrorBreakdownReal(10),
});

//////////////////////////////////////////////////////
// QUEUE MONITORING — real, from the app's own in-memory job queue
// (backend/src/config/queue.ts). No fabricated per-queue numbers.
// Kept as a 1-item array so the existing frontend QueuesTab (which maps
// over an array of queues) keeps working unmodified.
//////////////////////////////////////////////////////

export const getQueueMonitoringService = () => {
  try {
    const stats = getQueueStats();
    return [
      {
        name: stats.registeredHandlers.length
          ? `In-Memory Job Queue (${stats.registeredHandlers.join(", ")})`
          : "In-Memory Job Queue (no handlers registered yet)",
        pending: 0, // this simple queue has no separate "pending" count — jobs run immediately
        processing: stats.activeJobs,
        completed: stats.totalProcessed,
        failed: 0, // not tracked by the current queue implementation
        avgProcessTime: 0, // not tracked by the current queue implementation
      },
    ];
  } catch (error) {
    console.error("[Monitoring] getQueueMonitoringService failed (non-fatal):", error);
    return [];
  }
};

//////////////////////////////////////////////////////
// BACKGROUND JOBS — real. This ERP currently only has ONE real
// platform-level cron job (scheduled backups via node-cron). Rather
// than listing 8 fabricated jobs, we honestly report what exists: the
// backup schedule plus the most recent real Backup record from the DB.
// Shape matches the existing frontend BackgroundJob type.
//////////////////////////////////////////////////////

export const getBackgroundJobsService = async () => {
  try {
    const lastBackup = await prisma.backup.findFirst({
      orderBy: { createdAt: "desc" },
      select: { createdAt: true, status: true, type: true },
    });

    return [
      {
        id: "backup-cron",
        name: "Scheduled Database Backup",
        schedule: "see BACKUP_TZ / cron expressions in backup.service.ts",
        lastRun: lastBackup?.createdAt?.toISOString() || new Date(0).toISOString(),
        nextRun: new Date(0).toISOString(), // not computed from the cron expression yet
        status: lastBackup?.status || "no runs recorded yet",
        duration: 0, // not tracked by the current backup job
        success: lastBackup ? lastBackup.status !== "FAILED" : true,
      },
    ];
  } catch (error) {
    console.error("[Monitoring] getBackgroundJobsService failed (non-fatal):", error);
    return [];
  }
};

//////////////////////////////////////////////////////
// FULL MONITORING DASHBOARD
//////////////////////////////////////////////////////

export const getMonitoringDashboardService = async () => {
  const [metrics, health, queues, jobs] = await Promise.all([
    getSystemMetricsService(),
    getServerHealthService(),
    Promise.resolve(getQueueMonitoringService()),
    getBackgroundJobsService(),
  ]);

  const healthyServices = health.filter((s) => s.status === "healthy").length;
  const monitoredServices = health.filter((s) => s.status !== "not_configured" && s.status !== "not_monitored").length;

  return {
    metrics,
    health,
    queues,
    jobs,
    summary: {
      overallStatus: healthyServices === monitoredServices ? "healthy" : "degraded",
      healthyServices,
      totalServices: monitoredServices,
      totalQueuePending: queues.reduce((a: number, q: any) => a + (q.pending || 0), 0),
      totalJobsFailed: jobs.filter((j: any) => !j.success).length,
      uptimeFormatted: formatUptime(metrics.uptime),
    },
  };
};

function formatUptime(seconds: number): string {
  const days = Math.floor(seconds / 86400);
  const hours = Math.floor((seconds % 86400) / 3600);
  const mins = Math.floor((seconds % 3600) / 60);
  return `${days}d ${hours}h ${mins}m`;
}
