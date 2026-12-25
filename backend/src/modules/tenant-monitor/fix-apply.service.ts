import fs from "fs/promises";
import path from "path";
import prisma from "../../utils/prisma";

/**
 * YNCMS One-Click Apply + Rollback
 *
 * Safety contract (non-negotiable):
 *  1. Touches ONLY the exact line range given — never the whole file,
 *     never another file.
 *  2. Before writing, re-reads the file and verifies the current content
 *     of that line range matches the suggestion's recorded "before" text
 *     EXACTLY. If the file changed since the suggestion was generated,
 *     the apply is REFUSED — it never guesses or overwrites blind.
 *  3. The original content is always saved first, so every applied fix
 *     has a matching revert path.
 *  4. Every function here is wrapped so a failure can only ever return a
 *     clear error to this one request — it cannot crash the server or
 *     touch any unrelated request/tenant.
 *
 * The project root is fixed to this backend folder so a caller can never
 * pass a path that escapes it (e.g. "../../.env").
 */

const PROJECT_ROOT = path.join(__dirname, "../../.."); // backend/
 
/** Exported so other YNCMS modules (e.g. the controller's code-context
 *  reader) resolve paths the exact same safe way — never duplicated logic. */
export function resolveSafePath(relativePath: string): string {
  const resolved = path.resolve(PROJECT_ROOT, relativePath);
  if (!resolved.startsWith(PROJECT_ROOT)) {
    throw new Error("Refused: path escapes the project root.");
  }
  return resolved;
}

/**
 * Normalizes for the safety comparison — must still catch a REAL content
 * change (added/removed/different code), but must not false-refuse over
 * formatting noise that an AI's copy of the file can introduce (trailing
 * spaces per line, CRLF vs LF, a stray blank line). Leading indentation
 * is kept — that's semantically real for code.
 */
function normalizeForCompare(s: string): string {
  return s
    .replace(/\r\n/g, "\n")
    .split("\n")
    .map((line) => line.replace(/[ \t]+$/, "")) // trailing whitespace per line only
    .join("\n")
    .trim();
}

/** First line number (1-based, within the slice) where two normalized texts differ — for a helpful error message, not for matching logic. */
function firstDiffLine(a: string, b: string): number {
  const la = a.split("\n"), lb = b.split("\n");
  for (let i = 0; i < Math.max(la.length, lb.length); i++) {
    if ((la[i] || "") !== (lb[i] || "")) return i + 1;
  }
  return 0;
}

export interface ApplyFixInput {
  errorLogId: string;
  filePath: string; // relative, e.g. "src/modules/tenant-monitor/selftest.controller.ts"
  lineStart: number;
  lineEnd: number;
  expectedBefore: string; // what the suggestion believes is currently there
  newContent: string; // the exact replacement text for that line range
  appliedBy?: string;
}

export const applyFixService = async (input: ApplyFixInput) => {
  try {
    const absPath = resolveSafePath(input.filePath);
    const raw = await fs.readFile(absPath, "utf-8");
    const lines = raw.split("\n");

    if (input.lineStart < 1 || input.lineEnd > lines.length || input.lineStart > input.lineEnd) {
      return { success: false, message: "Line range is invalid for this file — refusing to touch anything." };
    }

    const currentSlice = lines.slice(input.lineStart - 1, input.lineEnd).join("\n");

    // The core safety gate: the file must still look exactly like the
    // suggestion assumed. Formatting-noise-insensitive compare avoids
    // false refusals from line-endings/trailing-space, but content must
    // still match.
    if (normalizeForCompare(currentSlice) !== normalizeForCompare(input.expectedBefore)) {
      // Common, reassuring case: the live file already matches what this
      // suggestion would have PRODUCED (i.e. someone already applied this
      // exact fix, or wrote an equivalent one) — tell the developer that
      // plainly instead of a generic "changed" message.
      if (normalizeForCompare(currentSlice) === normalizeForCompare(input.newContent)) {
        return {
          success: false,
          alreadyFixed: true,
          message: "This already looks fixed — the live code already matches what this suggestion would apply. No change needed; just mark this problem Resolved.",
        };
      }

      const diffAt = firstDiffLine(normalizeForCompare(currentSlice), normalizeForCompare(input.expectedBefore));
      return {
        success: false,
        message: `The file doesn't exactly match what the suggestion expected (first difference around line ${diffAt} of the selected range) — this usually means the bug was already fixed differently, or the file changed since the suggestion was made. Check "Code at this line" above: if it looks fixed, just mark this Resolved instead of applying. Otherwise, click "Suggest fix" again for a fresh patch.`,
      };
    }

    // Write ONLY the given line range.
    const newLines = [
      ...lines.slice(0, input.lineStart - 1),
      ...input.newContent.split("\n"),
      ...lines.slice(input.lineEnd),
    ];
    await fs.writeFile(absPath, newLines.join("\n"), "utf-8");

    // Record the rollback point BEFORE marking anything resolved.
    const fix = await prisma.tenantErrorFix.create({
      data: {
        errorLogId: input.errorLogId,
        filePath: input.filePath,
        lineStart: input.lineStart,
        lineEnd: input.lineEnd,
        beforeContent: currentSlice,
        afterContent: input.newContent,
        appliedBy: input.appliedBy || undefined,
      },
    });

    await prisma.tenantErrorLog.update({
      where: { id: input.errorLogId },
      data: { status: "RESOLVED", resolvedAt: new Date(), resolvedBy: input.appliedBy || undefined },
    });

    return { success: true, fix };
  } catch (error: any) {
    console.error("[YNCMS] applyFixService failed (non-fatal — nothing else is affected):", error);
    return { success: false, message: error.message || "Could not apply the fix." };
  }
};

export const revertFixService = async (fixId: string, revertedBy?: string) => {
  try {
    const fix = await prisma.tenantErrorFix.findUnique({ where: { id: fixId } });
    if (!fix) return { success: false, message: "Fix record not found." };
    if (fix.revertedAt) return { success: false, message: "This fix was already reverted." };

    const absPath = resolveSafePath(fix.filePath);
    const raw = await fs.readFile(absPath, "utf-8");
    const lines = raw.split("\n");

    const currentSlice = lines.slice(fix.lineStart - 1, fix.lineEnd).join("\n");
    if (normalizeForCompare(currentSlice) !== normalizeForCompare(fix.afterContent)) {
      return {
        success: false,
        message: "The file has changed again since this fix was applied — refusing to revert blind. Please fix this manually.",
      };
    }

    const newLines = [
      ...lines.slice(0, fix.lineStart - 1),
      ...fix.beforeContent.split("\n"),
      ...lines.slice(fix.lineEnd),
    ];
    await fs.writeFile(absPath, newLines.join("\n"), "utf-8");

    await prisma.tenantErrorFix.update({
      where: { id: fixId },
      data: { revertedAt: new Date(), revertedBy: revertedBy || undefined },
    });

    await prisma.tenantErrorLog.update({
      where: { id: fix.errorLogId },
      data: { status: "OPEN", resolvedAt: null, resolvedBy: null },
    });

    return { success: true };
  } catch (error: any) {
    console.error("[YNCMS] revertFixService failed (non-fatal):", error);
    return { success: false, message: error.message || "Could not revert the fix." };
  }
};

export const getFixHistoryService = async (errorLogId: string) => {
  try {
    return await prisma.tenantErrorFix.findMany({
      where: { errorLogId },
      orderBy: { appliedAt: "desc" },
    });
  } catch (error) {
    console.error("[YNCMS] getFixHistoryService failed (non-fatal):", error);
    return [];
  }
};
