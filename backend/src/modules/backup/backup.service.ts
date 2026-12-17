
// Backup Service
// Core business logic for data backup operations
// Uses Prisma client to export all tenant collections as JSON, zipped together

import prisma from "../../utils/prisma";
import { Prisma } from "@prisma/client";
import path from "path";
import fs from "fs";
import archiver from "archiver";
import cron from "node-cron";

// Base directory for storing backups
const BACKUP_BASE_DIR = path.join(__dirname, "../../../uploads/backups");

// ============================================================
// HELPER: Ensure backup directory exists
// ============================================================
function ensureBackupDir(tenantId: string): string {
  const dir = path.join(BACKUP_BASE_DIR, tenantId);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
  return dir;
}

// ============================================================
// HELPER: Get all tenant data from all collections
// Every model that belongs to the school is exported automatically (read from the
// Prisma schema), so a module added later is never forgotten. Child tables that have
// no tenantId of their own (e.g. StudentFeeItem) are found through their parent.
// If the schema cannot be read, the old fixed list is used (same as before).
// ============================================================
const LEGACY_KEYS: Record<string, string> = {
  user: "users", student: "students", teacher: "teachers", class: "classes", section: "sections",
  subject: "subjects", academicYear: "academicYears", enrollment: "enrollments", timetable: "timetables",
  feeHead: "feeHeads", feeStructure: "feeStructures", feeDiscount: "feeDiscounts", fineRule: "fineRules",
  studentDocument: "studentDocuments", studentHistory: "studentHistories", promotion: "promotions",
  attendance: "attendances", exam: "exams", signature: "signatures", tenant: "tenant",
};
// Live login tokens and the backup list itself are never exported
const NEVER_EXPORT = new Set(["Session", "Backup"]);
// Newly added models are exported WITHOUT these secrets (the backup zip is downloadable)
const SECRET_FIELDS = ["password", "passwordHash", "apiSecret", "webhookSecret", "apiKey", "resetOtp", "token"];
// Fields left out of the backup. They are not even read from the database, so the big ones also save time.
//  - ImportJob.errors: old import error lists (one row alone was 6.6 MB; 52 rows made 49 MB)
//  - User: password hashes and reset codes must not sit inside a downloadable zip
const OMIT_FIELDS: Record<string, string[]> = {
  ImportJob: ["errors"],
  User: ["password", "passwordHash", "resetOtp", "resetOtpExpiry"],
};
const PAGE_SIZE = 5000;
// Database is remote (~0.5-1 s per query), so many models are read at the same time. BACKUP_PARALLEL can change it.
const PARALLEL = Math.max(1, Math.min(32, Number(process.env.BACKUP_PARALLEL) || 12));
// zip level 9 is very slow on big JSON for a tiny size gain; 3 is much faster
const ZIP_LEVEL = 3;

type ExportPlan = { model: string; delegate: string; key: string; where: any; idField: string; legacy: boolean; collection?: string };

function buildExportPlan(tenantId: string): ExportPlan[] | null {
  try {
    const models: any[] = (Prisma as any).dmmf?.datamodel?.models || [];
    if (!models.length) return null;
    const byName = new Map<string, any>(models.map((m: any) => [m.name, m]));
    const hasTenant = (m: any) => m.fields.some((f: any) => f.name === "tenantId");
    const plan: ExportPlan[] = [];
    for (const m of models) {
      if (NEVER_EXPORT.has(m.name)) continue;
      const idField = m.fields.find((f: any) => f.isId)?.name;
      if (!idField) continue;
      const delegate = m.name.charAt(0).toLowerCase() + m.name.slice(1);
      let where: any = null;
      if (m.name === "Tenant") where = { id: tenantId };
      else if (hasTenant(m)) where = { tenantId };
      else {
        const rel = m.fields.find(
          (f: any) =>
            f.kind === "object" && !f.isList && (f.relationFromFields || []).length > 0 &&
            byName.get(f.type) && hasTenant(byName.get(f.type))
        );
        if (rel) where = { [rel.name]: { tenantId } };
      }
      if (!where) continue; // platform-wide data (plans, templates...) is not a school's data
      const legacyKey = LEGACY_KEYS[delegate];
      plan.push({ model: m.name, delegate, key: legacyKey || delegate, where, idField, legacy: !!legacyKey, collection: m.dbName || m.name });
    }
    return plan;
  } catch {
    return null;
  }
}

const stripSecrets = (row: any) => {
  const o = { ...row };
  for (const k of SECRET_FIELDS) if (k in o) delete o[k];
  return o;
};

// Fallback: read the collection straight from MongoDB (no schema checks), so one old row with a null in a
// required field cannot make a whole model disappear from the backup. Rows come as plain MongoDB JSON.
async function rawFindAll(p: ExportPlan, tenantId: string): Promise<any[]> {
  if (!p.collection) throw new Error("no collection name");
  const filter: any =
    p.model === "Tenant" ? { _id: { $oid: tenantId } } : p.where && p.where.tenantId ? { tenantId: { $oid: tenantId } } : null;
  if (!filter) throw new Error("no raw fallback for this model");
  const rows: any[] = [];
  const RAW_PAGE = 1000;
  for (let skip = 0; ; skip += RAW_PAGE) {
    const r: any = await (prisma as any).$runCommandRaw({ find: p.collection, filter, sort: { _id: 1 }, skip, limit: RAW_PAGE, batchSize: RAW_PAGE, ...(OMIT_FIELDS[p.model] ? { projection: Object.fromEntries(OMIT_FIELDS[p.model].map((f) => [f, 0])) } : {}) });
    const batch: any[] = r?.cursor?.firstBatch || [];
    for (const x of batch) rows.push(stripSecrets(x));
    if (batch.length < RAW_PAGE) break;
  }
  return rows;
}

async function getTenantData(
  tenantId: string,
  report: { skipped: string[]; timings?: string[] } = { skipped: [] }
): Promise<Record<string, any[]>> {
  const plan: ExportPlan[] =
    buildExportPlan(tenantId) ||
    Object.entries(LEGACY_KEYS).map(([delegate, key]) => ({
      model: delegate, delegate, key, idField: "id", legacy: true,
      where: delegate === "tenant" ? { id: tenantId } : { tenantId },
    }));

  const data: Record<string, any[]> = {};

  const exportOne = async (p: ExportPlan) => {
    try {
      const d = (prisma as any)[p.delegate];
      if (!d || typeof d.findMany !== "function") {
        report.skipped.push(`${p.model}: not available`);
        return;
      }
      const rows: any[] = [];
      let cursor: any = undefined;
      for (;;) {
        const page: any[] = await d.findMany({
          where: p.where,
          orderBy: { [p.idField]: "asc" },
          take: PAGE_SIZE,
          ...(OMIT_FIELDS[p.model] ? { omit: Object.fromEntries(OMIT_FIELDS[p.model].map((f) => [f, true])) } : {}),
          ...(cursor !== undefined ? { cursor: { [p.idField]: cursor }, skip: 1 } : {}),
        });
        for (const r of page) rows.push(p.legacy && p.model !== "User" ? r : stripSecrets(r));
        if (page.length < PAGE_SIZE) break;
        cursor = page[page.length - 1][p.idField];
      }
      if (rows.length > 0) data[p.key] = rows;
    } catch (e: any) {
      // Prisma could not read this model: try reading it directly before giving up on it
      try {
        const rows = await rawFindAll(p, tenantId);
        if (rows.length > 0) data[p.key] = rows;
        console.warn(`[Backup] ${p.model}: Prisma could not read it, exported ${rows.length} row(s) directly instead`);
        return;
      } catch { /* fall through to skipped */ }
      // one bad model must never stop the whole backup
      report.skipped.push(`${p.model}: ${String(e?.message || e).split("\n").pop()?.slice(0, 120)}`);
    }
  };

  // Worker pool: each worker takes the next model as soon as it is free, so one slow model
  // never holds up the others (the old batch loop waited for the slowest model of every batch).
  const timings: Array<{ model: string; ms: number; rows: number }> = [];
  let nextIdx = 0;
  const worker = async () => {
    for (;;) {
      const i = nextIdx++;
      if (i >= plan.length) return;
      const t = Date.now();
      await exportOne(plan[i]);
      timings.push({ model: plan[i].model, ms: Date.now() - t, rows: data[plan[i].key]?.length || 0 });
    }
  };
  const started = Date.now();
  await Promise.all(Array.from({ length: Math.min(PARALLEL, plan.length) }, worker));

  const slowest = timings.sort((a, b) => b.ms - a.ms).slice(0, 5)
    .map((x) => `${x.model} ${(x.ms / 1000).toFixed(1)}s (${x.rows} rows)`);
  report.timings = slowest;
  console.log(`[Backup] exported ${plan.length} models in ${((Date.now() - started) / 1000).toFixed(1)}s with ${PARALLEL} workers. Slowest: ${slowest.join(", ")}`);
  return data;
}

// ============================================================
// HELPER: Create zip file from tenant data
// ============================================================
async function createZipBackup(
  tenantId: string,
  data: Record<string, any[]>,
  report: { skipped: string[] } = { skipped: [] }
): Promise<{ filePath: string; filename: string; size: number }> {
  const dir = ensureBackupDir(tenantId);
  const timestamp = new Date().toISOString().replace(/[:.]/g, "-");
  const filename = `backup-${timestamp}.zip`;
  const filePath = path.join(dir, filename);

  return new Promise((resolve, reject) => {
    const output = fs.createWriteStream(filePath);
    const archive = archiver("zip", { zlib: { level: ZIP_LEVEL } });

    output.on("close", () => {
      const size = archive.pointer();
      resolve({ filePath, filename, size });
    });

    archive.on("error", (err) => {
      reject(err);
    });

    archive.pipe(output);

    // Add each collection as a separate JSON file
    for (const [collection, records] of Object.entries(data)) {
      const jsonContent = JSON.stringify(records, (_k, v) => (typeof v === "bigint" ? v.toString() : v));
      archive.append(jsonContent, { name: `${collection}.json` });
    }

    // Add metadata file
    const metadata = {
      tenantId,
      createdAt: new Date().toISOString(),
      collections: Object.keys(data),
      totalRecords: Object.values(data).reduce((acc, arr) => acc + arr.length, 0),
      // models that could not be exported (empty = everything was exported)
      skippedModels: report.skipped,
    };
    archive.append(JSON.stringify(metadata, null, 2), { name: "metadata.json" });

    archive.finalize();
  });
}

// ============================================================
// 📋 LIST BACKUPS SERVICE
// ============================================================
export async function listBackupsService(
  tenantId: string,
  options: { type?: string; page: number; limit: number }
) {
  const { type, page, limit } = options;

  const where: any = { tenantId };
  if (type) where.type = type;

  const [backups, total] = await Promise.all([
    prisma.backup.findMany({
      where,
      orderBy: { createdAt: "desc" },
      skip: (page - 1) * limit,
      take: limit,
    }),
    prisma.backup.count({ where }),
  ]);

  // Calculate total storage used
  const storageResult = await prisma.backup.aggregate({
    where: { tenantId },
    _sum: { size: true },
  });

  return {
    backups,
    total,
    page,
    limit,
    totalPages: Math.ceil(total / limit),
    storageUsed: storageResult._sum.size || 0,
  };
}

// A backup that has been "IN_PROGRESS" for longer than this is treated as dead (server restarted / crashed)
const BACKUP_STALE_MS = 30 * 60 * 1000;
// Schedules follow Indian time unless BACKUP_TZ says otherwise (Render runs in UTC)
const BACKUP_TZ = process.env.BACKUP_TZ || "Asia/Kolkata";
const scheduleBackup = (expr: string, fn: () => void) => cron.schedule(expr, fn, { timezone: BACKUP_TZ });

const runningBackupWhere = (tenantId: string) => ({
  tenantId,
  status: "IN_PROGRESS",
  createdAt: { gte: new Date(Date.now() - BACKUP_STALE_MS) },
});

// ============================================================
// 📡 BACKUP STATUS (for the "backup is running" banner)
// ============================================================
export async function getBackupStatusService(tenantId: string) {
  const [running, last] = await Promise.all([
    prisma.backup.findFirst({
      where: runningBackupWhere(tenantId),
      orderBy: { createdAt: "desc" },
      select: { type: true, createdAt: true },
    }),
    prisma.backup.findFirst({
      where: { tenantId, status: "COMPLETED" },
      orderBy: { createdAt: "desc" },
      select: { type: true, createdAt: true, size: true },
    }),
  ]);
  return {
    running: !!running,
    type: running?.type || null,
    startedAt: running?.createdAt || null,
    lastCompleted: last || null,
  };
}

// ============================================================
// 📊 BACKUP DASHBOARD (real numbers for the Backup page)
// ============================================================
const IST_OFFSET_MS = 5.5 * 60 * 60 * 1000;
const DAY_NAMES = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

const fmtSize = (bytes: number) => {
  if (!bytes) return "0 KB";
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  if (bytes < 1024 ** 3) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  return `${(bytes / 1024 ** 3).toFixed(2)} GB`;
};
const fmtDate = (d: Date) => d.toLocaleDateString("en-IN", { timeZone: BACKUP_TZ, day: "2-digit", month: "short", year: "numeric" });
const fmtTime = (d: Date) => d.toLocaleTimeString("en-IN", { timeZone: BACKUP_TZ, hour: "2-digit", minute: "2-digit", hour12: true }).toUpperCase();
const fmtHm = (hm: string) => {
  const [h, m] = String(hm || "02:00").split(":").map(Number);
  return `${h % 12 === 0 ? 12 : h % 12}:${String(m || 0).padStart(2, "0")} ${h >= 12 ? "PM" : "AM"}`;
};
const relTime = (d: Date) => {
  const mins = Math.max(0, Math.round((Date.now() - d.getTime()) / 60000));
  if (mins < 1) return "Just now";
  if (mins < 60) return `${mins} min ago`;
  const hrs = Math.round(mins / 60);
  if (hrs < 24) return `${hrs} hour${hrs === 1 ? "" : "s"} ago`;
  const days = Math.round(hrs / 24);
  return `${days} day${days === 1 ? "" : "s"} ago`;
};

// Next time any enabled schedule will fire (IST wall-clock; same rules as rescheduleBackupJobs)
function nextBackupRun(s: any): Date | null {
  if (BACKUP_TZ !== "Asia/Kolkata") return null;
  const [h, m] = String(s.dailyTime || "02:00").split(":").map(Number);
  const nowIst = new Date(Date.now() + IST_OFFSET_MS);
  const y = nowIst.getUTCFullYear(), mo = nowIst.getUTCMonth(), d = nowIst.getUTCDate();
  const at = (yy: number, mm: number, dd: number) => new Date(Date.UTC(yy, mm, dd, h, m) - IST_OFFSET_MS);
  const c: Date[] = [];
  if (s.dailyEnabled) for (let i = 0; i <= 1; i++) c.push(at(y, mo, d + i));
  if (s.weeklyEnabled) for (let i = 0; i <= 7; i++) {
    const t = at(y, mo, d + i);
    if (new Date(t.getTime() + IST_OFFSET_MS).getUTCDay() === Number(s.weeklyDay)) c.push(t);
  }
  if (s.monthlyEnabled) for (let i = 0; i <= 2; i++) c.push(at(y, mo + i, Number(s.monthlyDate)));
  if (s.yearlyEnabled) { c.push(at(y, 3, 1)); c.push(at(y + 1, 3, 1)); } // 1 April = session start
  const future = c.filter((x) => x.getTime() > Date.now()).sort((a, b) => a.getTime() - b.getTime());
  return future[0] || null;
}

export async function getBackupDashboardService(tenantId: string) {
  const settings: any = await getBackupSettingsService(tenantId);
  const monthStart = new Date();
  monthStart.setDate(1);
  monthStart.setHours(0, 0, 0, 0);

  const [records, sizeAgg, monthCount] = await Promise.all([
    prisma.backup.findMany({ where: { tenantId }, orderBy: { createdAt: "desc" }, take: 100 }),
    prisma.backup.aggregate({ where: { tenantId, status: "COMPLETED" }, _sum: { size: true }, _count: true }),
    prisma.backup.count({ where: { tenantId, createdAt: { gte: monthStart } } }),
  ]);

  const staleBefore = Date.now() - BACKUP_STALE_MS;
  const backupRecords = records.map((r: any) => ({
    id: r.id,
    date: fmtDate(r.createdAt),
    time: fmtTime(r.createdAt),
    size: fmtSize(r.size),
    type: r.type === "MANUAL" ? "Manual" : "Auto",
    status: r.status === "COMPLETED" ? "Success"
      : r.status === "IN_PROGRESS" && r.createdAt.getTime() >= staleBefore ? "In Progress" : "Failed",
    modules: ["Full ERP data"],
  }));

  const completed = records.filter((r: any) => r.status === "COMPLETED");
  const historyChart = completed.slice(0, 30).reverse().map((r: any) => ({
    date: r.createdAt.toLocaleDateString("en-IN", { timeZone: BACKUP_TZ, day: "numeric", month: "short" }),
    size: Number((r.size / (1024 * 1024)).toFixed(2)),
  }));

  const last = completed[0];
  const next = nextBackupRun(settings);
  const time = fmtHm(settings.dailyTime);
  const frequency = [
    settings.dailyEnabled && `Daily at ${time}`,
    settings.weeklyEnabled && `Weekly on ${DAY_NAMES[Number(settings.weeklyDay)] || "Sunday"} at ${time}`,
    settings.monthlyEnabled && `Monthly on day ${settings.monthlyDate} at ${time}`,
    settings.yearlyEnabled && `Yearly on 1 April (new session) at ${time}`,
  ].filter(Boolean).join(", ") || "Off";

  return {
    stats: {
      lastBackup: last ? relTime(last.createdAt) : "No backup yet",
      lastBackupDate: last ? `${fmtDate(last.createdAt)}, ${fmtTime(last.createdAt)}` : "Click Backup Now to take one",
      totalBackups: monthCount,
      storageUsed: fmtSize(sizeAgg._sum.size || 0),
      storageNote: `${sizeAgg._count} saved backup${sizeAgg._count === 1 ? "" : "s"}`,
      nextScheduled: next ? `${next.toLocaleDateString("en-IN", { timeZone: BACKUP_TZ, weekday: "short", day: "2-digit", month: "short" })}, ${fmtTime(next)}` : "Not scheduled",
      autoBackupEnabled: !!(settings.dailyEnabled || settings.weeklyEnabled || settings.monthlyEnabled || settings.yearlyEnabled),
    },
    historyChart,
    backupRecords,
    config: { frequency, retention: `${settings.retentionDays} Days (Monthly 13 months, Yearly kept)` },
  };
}

// ============================================================
// 🔄 CREATE BACKUP SERVICE
// ============================================================
export async function createBackupService(
  tenantId: string,
  type: string = "MANUAL",
  notes?: string
) {
  // Only one backup at a time per school (double click / manual + scheduled together)
  const alreadyRunning = await prisma.backup.findFirst({ where: runningBackupWhere(tenantId), select: { id: true } });
  if (alreadyRunning) throw new Error("A backup is already running. Please wait for it to finish.");

  // Create backup record with IN_PROGRESS status
  const backupRecord = await prisma.backup.create({
    data: {
      tenantId,
      filename: "pending...",
      size: 0,
      type,
      status: "IN_PROGRESS",
      notes: notes || null,
    },
  });

  try {
    // Fetch all tenant data
    const report = { skipped: [] as string[] };
    const tenantData = await getTenantData(tenantId, report);
    if (report.skipped.length) console.warn(`[Backup] ${tenantId}: skipped ${report.skipped.length} model(s):`, report.skipped);

    // Create zip file
    const { filePath, filename, size } = await createZipBackup(tenantId, tenantData, report);

    // Update backup record with completed info
    const updatedBackup = await prisma.backup.update({
      where: { id: backupRecord.id },
      data: {
        filename,
        size,
        status: "COMPLETED",
      },
    });

    return updatedBackup;
  } catch (error: any) {
    // Mark backup as failed
    await prisma.backup.update({
      where: { id: backupRecord.id },
      data: {
        status: "FAILED",
        notes: `${notes || ""} | Error: ${error.message}`.trim(),
      },
    });

    throw new Error(`Backup failed: ${error.message}`);
  }
}

// ============================================================
// 📥 DOWNLOAD BACKUP SERVICE
// ============================================================
export async function downloadBackupService(tenantId: string, backupId: string) {
  const backup = await prisma.backup.findFirst({
    where: { id: backupId, tenantId },
  });

  if (!backup) {
    throw new Error("Backup not found");
  }

  if (backup.status !== "COMPLETED") {
    throw new Error("Backup is not available for download");
  }

  const filePath = path.join(BACKUP_BASE_DIR, tenantId, backup.filename);

  if (!fs.existsSync(filePath)) {
    throw new Error("Backup file not found on disk");
  }

  return { filePath, filename: backup.filename };
}

// ============================================================
// 🗑️ DELETE BACKUP SERVICE
// ============================================================
export async function deleteBackupService(tenantId: string, backupId: string) {
  const backup = await prisma.backup.findFirst({
    where: { id: backupId, tenantId },
  });

  if (!backup) {
    throw new Error("Backup not found");
  }

  // Delete file from disk
  const filePath = path.join(BACKUP_BASE_DIR, tenantId, backup.filename);
  if (fs.existsSync(filePath)) {
    fs.unlinkSync(filePath);
  }

  // Delete record from DB
  await prisma.backup.delete({ where: { id: backupId } });

  return { deleted: true };
}

// ============================================================
// ⚙️ GET BACKUP SETTINGS SERVICE
// ============================================================
export async function getBackupSettingsService(tenantId: string) {
  let settings = await prisma.backupSettings.findFirst({
    where: { tenantId },
  });

  // If no settings exist, create default
  if (!settings) {
    settings = await prisma.backupSettings.create({
      data: {
        tenantId,
        dailyEnabled: false,
        weeklyEnabled: true,
        monthlyEnabled: false,
        yearlyEnabled: false,
        dailyTime: "02:00",
        weeklyDay: 0,
        monthlyDate: 1,
        retentionDays: 30,
      },
    });
    await rescheduleBackupJobs(tenantId);
  }

  return settings;
}

// ============================================================
// ⚙️ UPDATE BACKUP SETTINGS SERVICE
// ============================================================
export async function updateBackupSettingsService(
  tenantId: string,
  settingsData: {
    dailyEnabled?: boolean;
    weeklyEnabled?: boolean;
    monthlyEnabled?: boolean;
    yearlyEnabled?: boolean;
    dailyTime?: string;
    weeklyDay?: number;
    monthlyDate?: number;
    retentionDays?: number;
  }
) {
  const d: any = settingsData || {};
  const clean: any = { weeklyEnabled: true }; // weekly auto backup is mandatory
  for (const k of ["dailyEnabled", "monthlyEnabled", "yearlyEnabled"]) if (typeof d[k] === "boolean") clean[k] = d[k];
  if (typeof d.dailyTime === "string" && /^([01]\d|2[0-3]):[0-5]\d$/.test(d.dailyTime)) clean.dailyTime = d.dailyTime;
  if (Number.isInteger(d.weeklyDay) && d.weeklyDay >= 0 && d.weeklyDay <= 6) clean.weeklyDay = d.weeklyDay;
  // up to 28 so the backup also runs in February
  if (Number.isInteger(d.monthlyDate) && d.monthlyDate >= 1 && d.monthlyDate <= 28) clean.monthlyDate = d.monthlyDate;
  if (Number.isInteger(d.retentionDays) && d.retentionDays >= 7 && d.retentionDays <= 3650) clean.retentionDays = d.retentionDays;

  // tenantId is not a unique column in the schema, so upsert({ where: { tenantId } }) is rejected by Prisma.
  // Find the school's row (by id) and update it, or create it the first time.
  const existing = await prisma.backupSettings.findFirst({ where: { tenantId }, select: { id: true } });
  const settings = existing
    ? await prisma.backupSettings.update({ where: { id: existing.id }, data: clean })
    : await prisma.backupSettings.create({ data: { tenantId, ...clean } });

  // Reschedule cron jobs after settings update
  await rescheduleBackupJobs(tenantId);

  return settings;
}

// ============================================================
// 🕐 CRON JOB SCHEDULING
// ============================================================

// Store active cron jobs per tenant
const cronJobs: Map<string, cron.ScheduledTask[]> = new Map();

// Cancel existing jobs for a tenant
function cancelTenantJobs(tenantId: string) {
  const jobs = cronJobs.get(tenantId);
  if (jobs) {
    jobs.forEach((job) => job.stop());
    cronJobs.delete(tenantId);
  }
}

// Reschedule backup jobs for a tenant based on their settings
async function rescheduleBackupJobs(tenantId: string) {
  cancelTenantJobs(tenantId);

  const settings = await prisma.backupSettings.findFirst({
    where: { tenantId },
  });

  if (!settings) return;

  const jobs: cron.ScheduledTask[] = [];

  // Daily backup
  if (settings.dailyEnabled) {
    const [hour, minute] = settings.dailyTime.split(":").map(Number);
    const cronExpr = `${minute} ${hour} * * *`;
    const job = scheduleBackup(cronExpr, async () => {
      try {
        await createBackupService(tenantId, "DAILY");
        await cleanupOldBackups(tenantId, settings.retentionDays);
      } catch (error) {
        console.error(`[Backup] Daily backup failed for tenant ${tenantId}:`, error);
      }
    });
    jobs.push(job);
  }

  // Weekly backup (on specified day)
  if (settings.weeklyEnabled) {
    const [hour, minute] = settings.dailyTime.split(":").map(Number);
    const cronExpr = `${minute} ${hour} * * ${settings.weeklyDay}`;
    const job = scheduleBackup(cronExpr, async () => {
      try {
        await createBackupService(tenantId, "WEEKLY");
        await cleanupOldBackups(tenantId, settings.retentionDays);
      } catch (error) {
        console.error(`[Backup] Weekly backup failed for tenant ${tenantId}:`, error);
      }
    });
    jobs.push(job);
  }

  // Monthly backup (on specified date)
  if (settings.monthlyEnabled) {
    const [hour, minute] = settings.dailyTime.split(":").map(Number);
    const cronExpr = `${minute} ${hour} ${settings.monthlyDate} * *`;
    const job = scheduleBackup(cronExpr, async () => {
      try {
        await createBackupService(tenantId, "MONTHLY");
        await cleanupOldBackups(tenantId, settings.retentionDays);
      } catch (error) {
        console.error(`[Backup] Monthly backup failed for tenant ${tenantId}:`, error);
      }
    });
    jobs.push(job);
  }

  // Yearly backup: follows the academic SESSION (April-March), so it runs on 1 April when the new session starts
  if (settings.yearlyEnabled) {
    const [hour, minute] = settings.dailyTime.split(":").map(Number);
    const cronExpr = `${minute} ${hour} 1 4 *`;
    const job = scheduleBackup(cronExpr, async () => {
      try {
        await createBackupService(tenantId, "YEARLY");
        await cleanupOldBackups(tenantId, settings.retentionDays);
      } catch (error) {
        console.error(`[Backup] Yearly backup failed for tenant ${tenantId}:`, error);
      }
    });
    jobs.push(job);
  }

  if (jobs.length > 0) {
    cronJobs.set(tenantId, jobs);
  }
}

// ============================================================
// 🧹 CLEANUP OLD BACKUPS (based on retention days)
// ============================================================
async function cleanupOldBackups(tenantId: string, retentionDays: number) {
  const cutoffDate = new Date();
  cutoffDate.setDate(cutoffDate.getDate() - retentionDays);

  // Monthly backups are kept 13 months and YEARLY backups are never auto-deleted,
  // otherwise a 30-day retention would remove them right away.
  const monthlyCutoff = new Date();
  monthlyCutoff.setDate(monthlyCutoff.getDate() - 400);
  const oldBackups = await prisma.backup.findMany({
    where: {
      tenantId,
      OR: [
        { type: { in: ["DAILY", "WEEKLY", "MANUAL"] }, createdAt: { lt: cutoffDate } },
        { type: "MONTHLY", createdAt: { lt: monthlyCutoff } },
      ],
    },
  });

  for (const backup of oldBackups) {
    try {
      const filePath = path.join(BACKUP_BASE_DIR, tenantId, backup.filename);
      if (fs.existsSync(filePath)) {
        fs.unlinkSync(filePath);
      }
      await prisma.backup.delete({ where: { id: backup.id } });
    } catch (error) {
      console.error(`[Backup] Failed to cleanup backup ${backup.id}:`, error);
    }
  }
}

// ============================================================
// 🚀 INITIALIZE ALL BACKUP SCHEDULES ON SERVER START
// ============================================================
export async function initializeBackupSchedules() {
  try {
    // The server just started, so nothing can really be running: a leftover IN_PROGRESS row means the
    // server stopped in the middle of a backup. Mark it failed so the dashboard does not show it forever.
    await prisma.backup.updateMany({
      where: { status: "IN_PROGRESS" },
      data: { status: "FAILED", notes: "Server restarted while the backup was running" },
    });

    // Every active school without backup settings gets a WEEKLY auto backup (Sunday, 02:00).
    // Schools that already have settings are left exactly as they chose.
    const [activeTenants, haveSettings] = await Promise.all([
      prisma.tenant.findMany({ where: { isActive: true, isDeleted: false }, select: { id: true } }),
      prisma.backupSettings.findMany({ select: { tenantId: true } }),
    ]);
    const have = new Set(haveSettings.map((x: any) => x.tenantId));
    const missing = activeTenants.filter((t: any) => !have.has(t.id));
    if (missing.length) {
      await prisma.backupSettings.createMany({
        data: missing.map((t: any) => ({ tenantId: t.id, weeklyEnabled: true })),
      });
    }
    // Weekly backup is mandatory: switch it back ON where it was turned off earlier
    await prisma.backupSettings.updateMany({
      where: { weeklyEnabled: false, tenantId: { in: activeTenants.map((t: any) => t.id) } },
      data: { weeklyEnabled: true },
    });

    const allSettings = await prisma.backupSettings.findMany({
      where: {
        OR: [
          { dailyEnabled: true },
          { weeklyEnabled: true },
          { monthlyEnabled: true },
          { yearlyEnabled: true },
        ],
      },
    });

    for (const settings of allSettings) {
      await rescheduleBackupJobs(settings.tenantId);
    }

    console.log(`[Backup] Initialized backup schedules for ${allSettings.length} tenant(s)`);
  } catch (error) {
    console.error("[Backup] Failed to initialize backup schedules:", error);
  }
}
