import { Request, Response } from "express";
import fs from "fs/promises";
import {
  getTenantHealthOverviewService,
  getErrorLogsService,
  getErrorLogByIdService,
  resolveErrorLogService,
  saveSuggestedFixService,
} from "./tenant-monitor.service";
import { generateFixSuggestion, AiProvider } from "./ai-fix-suggester.service";
import { applyFixService, revertFixService, getFixHistoryService } from "./fix-apply.service";
import { resolveSafePath } from "./fix-apply.service";

/**
 * Every handler is wrapped in try/catch and always returns a response
 * (never throws past this layer) — a bug in this controller can only ever
 * produce a 500 on ITS OWN route, never crash the Express process or
 * touch any other tenant's module.
 */

export const getTenantHealth = async (req: Request, res: Response) => {
  try {
    const data = await getTenantHealthOverviewService();
    return res.status(200).json({ success: true, data });
  } catch (error: any) {
    console.error("[YNCMS] getTenantHealth controller error:", error);
    return res.status(500).json({ success: false, message: "Could not load tenant health overview." });
  }
};

export const listErrorLogs = async (req: Request, res: Response) => {
  try {
    const data = await getErrorLogsService({
      tenantId: req.query.tenantId as string | undefined,
      status: req.query.status as string | undefined,
      severity: req.query.severity as string | undefined,
      page: req.query.page ? parseInt(req.query.page as string, 10) : undefined,
      limit: req.query.limit ? parseInt(req.query.limit as string, 10) : undefined,
    });
    return res.status(200).json({ success: true, data });
  } catch (error: any) {
    console.error("[YNCMS] listErrorLogs controller error:", error);
    return res.status(500).json({ success: false, message: "Could not load error logs." });
  }
};

export const getErrorLogDetail = async (req: Request, res: Response) => {
  try {
    const data = await getErrorLogByIdService(req.params.id);
    if (!data) {
      return res.status(404).json({ success: false, message: "Error log not found." });
    }
    return res.status(200).json({ success: true, data });
  } catch (error: any) {
    console.error("[YNCMS] getErrorLogDetail controller error:", error);
    return res.status(500).json({ success: false, message: "Could not load error log detail." });
  }
};

export const resolveErrorLog = async (req: Request, res: Response) => {
  try {
    const { status, resolutionNote } = req.body || {};
    const allowed = ["ACKNOWLEDGED", "RESOLVED", "IGNORED"];
    if (!allowed.includes(status)) {
      return res.status(400).json({ success: false, message: `status must be one of ${allowed.join(", ")}` });
    }
    const resolvedBy = (req as any).user?.userId;
    const data = await resolveErrorLogService(req.params.id, status, resolvedBy, resolutionNote);
    if (!data) {
      return res.status(404).json({ success: false, message: "Error log not found or update failed." });
    }
    return res.status(200).json({ success: true, data });
  } catch (error: any) {
    console.error("[YNCMS] resolveErrorLog controller error:", error);
    return res.status(500).json({ success: false, message: "Could not update error log." });
  }
};

/** Read-only: a small window of real lines around the error for context.
 *  Never throws — returns null if the file can't be read, and the
 *  suggestion then falls back to text-only (no one-click patch). */
async function readCodeContext(fileName: string | null, lineNumber: number | null) {
  try {
    if (!fileName || !lineNumber) return null;
    const absPath = resolveSafePath(fileName);
    const raw = await fs.readFile(absPath, "utf-8");
    const lines = raw.split("\n");
    const radius = 6;
    const startLine = Math.max(1, lineNumber - radius);
    const endLine = Math.min(lines.length, lineNumber + radius);
    return {
      filePath: fileName,
      startLine,
      lines: lines.slice(startLine - 1, endLine),
    };
  } catch (error) {
    console.error("[YNCMS] readCodeContext failed (non-fatal — degrades to text-only suggestion):", error);
    return null;
  }
}

/**
 * Read-only: shows the real current code around the error line, with
 * line numbers, so the developer can see exactly what to correct without
 * waiting for an AI call. This never writes anything.
 */
export const getErrorCodeContext = async (req: Request, res: Response) => {
  try {
    const log = await getErrorLogByIdService(req.params.id);
    if (!log) {
      return res.status(404).json({ success: false, message: "Error log not found." });
    }
    const context = await readCodeContext(log.fileName, log.lineNumber);
    if (!context) {
      return res.status(200).json({ success: true, data: null, message: "File could not be read — it may not exist at this path, or was already changed." });
    }
    return res.status(200).json({ success: true, data: { ...context, errorLine: log.lineNumber } });
  } catch (error: any) {
    console.error("[YNCMS] getErrorCodeContext controller error:", error);
    return res.status(500).json({ success: false, message: "Could not load code context." });
  }
};

/**
 * Developer picks which engine suggests the fix — Gemini, OpenAI, or a
 * hand-off bundle for Google Antigravity. Whichever one is chosen, this
 * endpoint only ever RECORDS a suggestion text; it never applies code.
 */
export const suggestFix = async (req: Request, res: Response) => {
  try {
    const provider = String(req.body?.provider || "").toUpperCase() as AiProvider;
    const allowed: AiProvider[] = ["GEMINI", "OPENAI", "ANTIGRAVITY"];
    if (!allowed.includes(provider)) {
      return res.status(400).json({ success: false, message: `provider must be one of ${allowed.join(", ")}` });
    }

    const log = await getErrorLogByIdService(req.params.id);
    if (!log) {
      return res.status(404).json({ success: false, message: "Error log not found." });
    }

    const codeContext = await readCodeContext(log.fileName, log.lineNumber);

    const result = await generateFixSuggestion(provider, {
      tenantName: (log as any).tenant?.name,
      pageUrl: log.pageUrl,
      method: log.method,
      fileName: log.fileName,
      lineNumber: log.lineNumber,
      errorName: log.errorName,
      errorMessage: log.errorMessage,
      stackTrace: log.stackTrace,
      codeContext,
    });

    if (result.success && result.suggestion) {
      // Store prose + patch together as JSON so the dashboard can offer
      // "Apply Fix" when a patch is present, and plain text otherwise.
      await saveSuggestedFixService(log.id, JSON.stringify({ suggestion: result.suggestion, patch: result.patch || null }));
    }

    return res.status(200).json({ success: true, data: result });
  } catch (error: any) {
    console.error("[YNCMS] suggestFix controller error:", error);
    return res.status(500).json({ success: false, message: "Fix suggestion failed." });
  }
};

/**
 * One-click apply. Only works when the stored suggestion has a structured
 * patch (GEMINI/OPENAI only) — the real safety gate lives in
 * fix-apply.service (exact-match check before any write).
 */
export const applyFix = async (req: Request, res: Response) => {
  try {
    const log = await getErrorLogByIdService(req.params.id);
    if (!log || !log.suggestedFix) {
      return res.status(400).json({ success: false, message: "No suggestion available to apply yet — click 'Suggest fix' first." });
    }
    let parsed: any;
    try { parsed = JSON.parse(log.suggestedFix); } catch { parsed = null; }
    const patch = parsed?.patch;
    if (!patch) {
      return res.status(400).json({ success: false, message: "This suggestion has no exact, one-click-safe patch (e.g. it's an Antigravity hand-off, or the AI wasn't confident enough). Apply it manually." });
    }

    const appliedBy = (req as any).user?.userId;
    const result = await applyFixService({
      errorLogId: log.id,
      filePath: patch.filePath,
      lineStart: patch.lineStart,
      lineEnd: patch.lineEnd,
      expectedBefore: patch.oldCode,
      newContent: patch.newCode,
      appliedBy,
    });

    // Always 200 here — a refused apply (file changed / already fixed) is
    // an expected business outcome, not an HTTP error. A non-2xx status
    // makes axios throw and skip straight to the frontend's generic catch
    // block, which hid this exact friendly message from the developer.
    return res.status(200).json({ success: result.success, data: result });
  } catch (error: any) {
    console.error("[YNCMS] applyFix controller error:", error);
    return res.status(500).json({ success: false, message: "Could not apply the fix." });
  }
};

export const revertFix = async (req: Request, res: Response) => {
  try {
    const revertedBy = (req as any).user?.userId;
    const result = await revertFixService(req.params.fixId, revertedBy);
    return res.status(200).json({ success: result.success, data: result });
  } catch (error: any) {
    console.error("[YNCMS] revertFix controller error:", error);
    return res.status(500).json({ success: false, message: "Could not revert the fix." });
  }
};

export const getFixHistory = async (req: Request, res: Response) => {
  try {
    const data = await getFixHistoryService(req.params.id);
    return res.status(200).json({ success: true, data });
  } catch (error: any) {
    console.error("[YNCMS] getFixHistory controller error:", error);
    return res.status(500).json({ success: false, message: "Could not load fix history." });
  }
};
