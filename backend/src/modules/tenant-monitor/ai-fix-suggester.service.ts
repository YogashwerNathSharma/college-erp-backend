/**
 * YNCMS — AI Fix-Suggestion Dispatcher (multi-provider, developer-selected)
 *
 * Rules enforced here, no exceptions:
 *  1. This module ONLY produces a text suggestion. It NEVER writes to any
 *     ERP source file and NEVER runs git/commit/deploy commands. Applying
 *     a fix stays a separate, manual, branch-only, reviewed developer step.
 *  2. Every provider call is isolated in its own try/catch + timeout. One
 *     provider being down, slow, or misconfigured can never crash the
 *     process or affect any other provider / any other ERP request.
 *  3. A missing API key is a normal, expected state (not every deployment
 *     will have every key) — it degrades to a clear message, never throws
 *     at startup or at call time.
 */

import { GoogleGenerativeAI } from "@google/generative-ai";

export type AiProvider = "GEMINI" | "OPENAI" | "ANTIGRAVITY";

export interface StructuredPatch {
  filePath: string;
  lineStart: number;
  lineEnd: number;
  oldCode: string;
  newCode: string;
}

export interface FixSuggestionResult {
  success: boolean;
  provider: AiProvider;
  suggestion?: string;
  message?: string; // error / unavailable reason, or hand-off instructions for Antigravity
  patch?: StructuredPatch | null; // only ever set by GEMINI/OPENAI, never ANTIGRAVITY
}

interface ErrorContext {
  tenantName?: string | null;
  pageUrl: string;
  method?: string | null;
  fileName?: string | null;
  lineNumber?: number | null;
  errorName?: string | null;
  errorMessage: string;
  stackTrace?: string | null;
  /** Ground-truth current file content around the error line, with real
   *  1-based line numbers, so the AI patches what is ACTUALLY there
   *  instead of guessing — the apply step re-verifies this anyway. */
  codeContext?: { filePath: string; startLine: number; lines: string[] } | null;
}

function buildPrompt(ctx: ErrorContext): string {
  const base = [
    "You are a senior Node.js/TypeScript/Prisma backend engineer reviewing a production error",
    "from a multi-tenant school/college ERP. Suggest a minimal, safe code fix.",
    "Do NOT invent file content you were not given — point to the likely cause and a concrete",
    "patch direction. Keep the answer short (bullet points): root cause, the exact fix, and any",
    "test to add. Never suggest disabling tenant isolation or security checks.",
    "",
    `Tenant: ${ctx.tenantName || "unknown"}`,
    `Route: ${ctx.method || ""} ${ctx.pageUrl}`,
    `File: ${ctx.fileName || "unknown"}  Line: ${ctx.lineNumber ?? "unknown"}`,
    `Error: ${ctx.errorName || "Error"} — ${ctx.errorMessage}`,
    ctx.stackTrace ? `Stack (truncated):\n${ctx.stackTrace.slice(0, 1500)}` : "",
  ];

  if (ctx.codeContext) {
    const numbered = ctx.codeContext.lines
      .map((l, i) => `${ctx.codeContext!.startLine + i}: ${l}`)
      .join("\n");
    base.push(
      "",
      `Current content of ${ctx.codeContext.filePath} (real, from the server right now):`,
      numbered,
      "",
      "If you are confident in a minimal fix, ALSO return a JSON object on its own line, after your",
      "explanation, in EXACTLY this shape (no markdown fences, no extra text on that line):",
      `{"patch": {"filePath": "${ctx.codeContext.filePath}", "lineStart": <int>, "lineEnd": <int>, "oldCode": "<exact current text of those lines, newline-joined>", "newCode": "<your replacement text>"}}`,
      "lineStart/lineEnd MUST be within the shown line numbers, and oldCode MUST exactly match what is shown above for those lines.",
      "If you are not confident enough to give an exact patch, omit the JSON line entirely."
    );
  }

  return base.join("\n");
}

async function withTimeout<T>(p: Promise<T>, ms: number): Promise<T> {
  return Promise.race([
    p,
    new Promise<T>((_, reject) => setTimeout(() => reject(new Error("ai-provider-timeout")), ms)),
  ]);
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/** Best-effort extraction of the {"patch": {...}} JSON line from a model's prose+JSON reply. */
function extractPatch(text: string): StructuredPatch | null {
  try {
    const match = text.match(/\{\s*"patch"\s*:\s*\{[\s\S]*?\}\s*\}/);
    if (!match) return null;
    const parsed = JSON.parse(match[0]);
    const p = parsed?.patch;
    if (
      p && typeof p.filePath === "string" && Number.isInteger(p.lineStart) &&
      Number.isInteger(p.lineEnd) && typeof p.oldCode === "string" && typeof p.newCode === "string"
    ) {
      return p as StructuredPatch;
    }
    return null;
  } catch {
    return null; // Malformed JSON from the model — degrade to text-only suggestion, never throw.
  }
}

async function suggestFixWithGemini(ctx: ErrorContext): Promise<FixSuggestionResult> {
  try {
    const key = process.env.GEMINI_API_KEY;
    if (!key) {
      return { success: false, provider: "GEMINI", message: "GEMINI_API_KEY not configured on this server." };
    }
    const genAI = new GoogleGenerativeAI(key);
    // gemini-2.0-flash was retired by Google. Google also retired
    // gemini-2.5-flash/pro on 2026-12-01 and rerouted ALL of that traffic
    // onto gemini-3.8-flash — which is why it's been persistently
    // overloaded (503) since. gemini-3.5-flash-lite carries less of that
    // redirected load, so we try it as a second model, not just a blind
    // retry of the same busy one.
    const primaryModel = process.env.GEMINI_MODEL || "gemini-3.8-flash";
    const fallbackModel = process.env.GEMINI_FALLBACK_MODEL || "gemini-3.5-flash-lite";
    const modelsToTry = [primaryModel, fallbackModel];

    // Google's "high demand" 503 is transient — one short retry clears
    // most of these without the developer having to click the button
    // again, and a different (less-loaded) model is tried on the second
    // attempt. Still bounded (2 attempts total) so this can never hang
    // indefinitely.
    let lastError: any = null;
    for (let attempt = 0; attempt < modelsToTry.length; attempt++) {
      try {
        if (attempt > 0) await sleep(2500);
        const model = genAI.getGenerativeModel({ model: modelsToTry[attempt] });
        const result = await withTimeout(model.generateContent([{ text: buildPrompt(ctx) }]), 35000);
        const text = result.response.text();
        return { success: true, provider: "GEMINI", suggestion: text, patch: extractPatch(text), message: attempt > 0 ? `Answered by fallback model ${modelsToTry[attempt]} (primary was busy).` : undefined };
      } catch (err: any) {
        lastError = err;
        const isOverloaded = String(err?.message || "").includes("503") || String(err?.message || "").includes("overload");
        if (!isOverloaded) break; // don't retry non-transient errors (bad key, 404, etc.)
      }
    }
    throw lastError;
  } catch (error: any) {
    console.error("[YNCMS] Gemini fix-suggestion failed (non-fatal):", error?.message || error);
    const msg = String(error?.message || "");
    let friendly: string;
    if (msg.includes("503") || msg.includes("overload")) {
      friendly = "Gemini is temporarily overloaded (Google's own 503 'high demand' response) — this already retried once; try again shortly, or switch to OpenAI/Antigravity for now.";
    } else if (msg === "ai-provider-timeout") {
      friendly = "Gemini did not respond within 35 seconds — try again, or switch to OpenAI/Antigravity for now.";
    } else {
      // Show the REAL error instead of a generic message — otherwise an
      // invalid/rotated key, a wrong model name, etc. all look identical
      // and can only be diagnosed by reading the server terminal.
      friendly = `Gemini request failed: ${msg.slice(0, 300) || "unknown error"}`;
    }
    return { success: false, provider: "GEMINI", message: friendly };
  }
}

async function suggestFixWithOpenAI(ctx: ErrorContext): Promise<FixSuggestionResult> {
  try {
    const key = process.env.OPENAI_API_KEY;
    if (!key) {
      return { success: false, provider: "OPENAI", message: "OPENAI_API_KEY not configured on this server." };
    }
    const model = process.env.OPENAI_MODEL || "gpt-4o-mini";
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 35000);
    try {
      const resp = await fetch("https://api.openai.com/v1/chat/completions", {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${key}` },
        body: JSON.stringify({
          model,
          messages: [{ role: "user", content: buildPrompt(ctx) }],
          temperature: 0.2,
        }),
        signal: controller.signal,
      });
      if (!resp.ok) {
        const text = await resp.text().catch(() => "");
        return { success: false, provider: "OPENAI", message: `OpenAI API error ${resp.status}: ${text.slice(0, 300)}` };
      }
      const json: any = await resp.json();
      const suggestion = json?.choices?.[0]?.message?.content;
      return { success: true, provider: "OPENAI", suggestion: suggestion || "No suggestion returned.", patch: extractPatch(suggestion || "") };
    } finally {
      clearTimeout(timer);
    }
  } catch (error: any) {
    console.error("[YNCMS] OpenAI fix-suggestion failed (non-fatal):", error?.message || error);
    return { success: false, provider: "OPENAI", message: "OpenAI request failed or timed out." };
  }
}

/**
 * Antigravity is a developer-run IDE/agent, not a server-callable API — we
 * genuinely cannot invoke Antigravity itself from the server. To still show
 * "what exact code to write" here (not just a vague hand-off note), we
 * generate the real suggestion with Gemini (the same model family
 * Antigravity itself runs on) and present it as a ready-to-paste
 * Antigravity prompt — with the same Before/After patch as the GEMINI
 * option, so "Apply this exact change" also works here. If no Gemini key
 * is configured, this honestly falls back to a plain hand-off bundle with
 * no fabricated code.
 */
async function prepareAntigravityHandoff(ctx: ErrorContext): Promise<FixSuggestionResult> {
  const key = process.env.GEMINI_API_KEY;
  if (!key) {
    const bundle = [
      "# Open this in Google Antigravity (IDE or editor extension) and ask it to fix:",
      "",
      buildPrompt(ctx),
      "",
      "(No GEMINI_API_KEY is configured here, so this server could not pre-draft an exact",
      "code suggestion for you — paste the prompt above into Antigravity yourself to get one.)",
    ].join("\n");
    return { success: true, provider: "ANTIGRAVITY", suggestion: bundle, message: "Hand-off bundle prepared (no pre-drafted code — configure GEMINI_API_KEY for that)." };
  }

  const drafted = await suggestFixWithGemini(ctx);
  const bundle = [
    "# Drafted for Google Antigravity hand-off (generated here with Gemini — verify before trusting):",
    "",
    drafted.suggestion || "(No suggestion could be drafted — paste the raw context into Antigravity instead.)",
    "",
    "Reminder: paste/verify this in Antigravity yourself before trusting it, apply on a",
    "dedicated branch (e.g. fix/tenant-<id>-bug), run tests/staging, then merge yourself.",
    "Do not let any agent push directly to main/production.",
  ].join("\n");

  return {
    success: true,
    provider: "ANTIGRAVITY",
    suggestion: bundle,
    patch: drafted.patch || null,
    message: drafted.success
      ? "Drafted with Gemini for Antigravity hand-off — review it (or use Apply below) before trusting it."
      : "Could not pre-draft a suggestion — showing the raw hand-off prompt instead.",
  };
}

export async function generateFixSuggestion(
  provider: AiProvider,
  ctx: ErrorContext
): Promise<FixSuggestionResult> {
  try {
    switch (provider) {
      case "GEMINI":
        return await suggestFixWithGemini(ctx);
      case "OPENAI":
        return await suggestFixWithOpenAI(ctx);
      case "ANTIGRAVITY":
        return await prepareAntigravityHandoff(ctx);
      default:
        return { success: false, provider, message: "Unknown provider." };
    }
  } catch (error: any) {
    // Final safety net — this function must never throw, whatever happens above.
    console.error("[YNCMS] generateFixSuggestion top-level failure (non-fatal):", error?.message || error);
    return { success: false, provider, message: "Suggestion generation failed unexpectedly." };
  }
}
