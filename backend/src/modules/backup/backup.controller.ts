
// Backup Controller
// Handles HTTP request/response for backup operations

import { Response } from "express";
import {
  listBackupsService,
  createBackupService,
  downloadBackupService,
  deleteBackupService,
  getBackupSettingsService,
  updateBackupSettingsService,
  getBackupStatusService,
  getBackupDashboardService,
} from "./backup.service";

// ============================================================
// FRIENDLY ERRORS
// Users never see database / server details. Only the plain messages below are shown;
// everything else becomes a short generic message and the real error goes to the server log.
// ============================================================
const FRIENDLY: Array<[RegExp, string]> = [
  [/already running/i, "A backup is already running. Please wait for it to finish."],
  [/Backup not found/i, "This backup was not found. It may have been deleted."],
  [/not available for download/i, "This backup is not ready to download."],
  [/file not found on disk/i, "The backup file is no longer on the server. Please take a new backup."],
];

const sendError = (res: Response, error: any, fallback: string, where: string) => {
  console.error(`[Backup] ${where}:`, error);
  const raw = String(error?.message || "");
  const hit = FRIENDLY.find(([re]) => re.test(raw));
  res.status(400).json({ success: false, message: hit ? hit[1] : fallback });
};

// ============================================================
// 📋 LIST ALL BACKUPS
// ============================================================
export const listBackups = async (req: any, res: Response) => {
  try {
    const tenantId = req.tenantId;
    const { type, page = 1, limit = 20 } = req.query;

    const data = await listBackupsService(tenantId, {
      type: type as string,
      page: Number(page),
      limit: Number(limit),
    });

    res.json({ success: true, data });
  } catch (error: any) {
    sendError(res, error, "Could not load the backups. Please try again.", "listBackups");
  }
};

// ============================================================
// 🔄 CREATE BACKUP (Manual trigger)
// ============================================================
export const createBackup = async (req: any, res: Response) => {
  try {
    const tenantId = req.tenantId;
    const { notes } = req.body;

    const data = await createBackupService(tenantId, "MANUAL", notes);

    res.json({ success: true, data, message: "Backup created successfully" });
  } catch (error: any) {
    sendError(res, error, "The backup could not be completed. Please try again.", "createBackup");
  }
};

// ============================================================
// 📥 DOWNLOAD BACKUP
// ============================================================
export const downloadBackup = async (req: any, res: Response) => {
  try {
    const tenantId = req.tenantId;
    const { id } = req.params;

    const { filePath, filename } = await downloadBackupService(tenantId, id);

    res.download(filePath, filename);
  } catch (error: any) {
    sendError(res, error, "Could not download this backup. Please try again.", "downloadBackup");
  }
};

// ============================================================
// 🗑️ DELETE BACKUP
// ============================================================
export const deleteBackup = async (req: any, res: Response) => {
  try {
    const tenantId = req.tenantId;
    const { id } = req.params;

    await deleteBackupService(tenantId, id);

    res.json({ success: true, message: "Backup deleted successfully" });
  } catch (error: any) {
    sendError(res, error, "Could not delete this backup. Please try again.", "deleteBackup");
  }
};

// ============================================================
// ⚙️ GET BACKUP SETTINGS
// ============================================================
export const getBackupSettings = async (req: any, res: Response) => {
  try {
    const tenantId = req.tenantId;

    const data = await getBackupSettingsService(tenantId);

    res.json({ success: true, data });
  } catch (error: any) {
    sendError(res, error, "Could not load the backup settings. Please try again.", "getBackupSettings");
  }
};

// ============================================================
// ⚙️ UPDATE BACKUP SETTINGS
// ============================================================
export const updateBackupSettings = async (req: any, res: Response) => {
  try {
    const tenantId = req.tenantId;
    const settings = req.body;

    const data = await updateBackupSettingsService(tenantId, settings);

    res.json({ success: true, data, message: "Backup settings updated successfully" });
  } catch (error: any) {
    sendError(res, error, "Could not save the settings. Please try again.", "updateBackupSettings");
  }
};

// ============================================================
// 📡 BACKUP STATUS (is a backup running right now?)
// ============================================================
export const getBackupStatus = async (req: any, res: Response) => {
  try {
    const data = await getBackupStatusService(req.tenantId);
    res.json({ success: true, data });
  } catch (error: any) {
    sendError(res, error, "Could not check the backup status.", "getBackupStatus");
  }
};

// ============================================================
// 📊 BACKUP DASHBOARD (real stats, chart and history for the Backup page)
// ============================================================
export const getBackupDashboard = async (req: any, res: Response) => {
  try {
    const data = await getBackupDashboardService(req.tenantId);
    res.json({ success: true, ...data });
  } catch (error: any) {
    sendError(res, error, "Could not load the backup details. Please try again.", "getBackupDashboard");
  }
};
