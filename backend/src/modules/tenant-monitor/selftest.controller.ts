import { Request, Response } from "express";

/**
 * YNCMS Self-Test — a REAL, reproducible bug for demoing the full pipeline:
 * crash-safe capture → dashboard → AI suggest-fix → developer fix → resolve.
 *
 * This file is intentionally isolated: it does not touch any tenant-facing
 * module, any Prisma model used by real features, or any shared service.
 * Hitting this route cannot affect any tenant's real data — it only proves
 * the YNCMS pipeline works end-to-end on a genuine unhandled exception.
 *
 * ── THE BUG — always at this one spot, line ~29 ─────────────────────────
 * `tenantConfig` is undefined. Reading `.billingPlan` off it throws a real
 * TypeError, synchronously, inside this handler. Express 4 catches a
 * synchronous throw from a route handler automatically and forwards it to
 * the global error middleware — the exact path captureTenantErrorAsync
 * hooks into. Nothing here is faked or simulated.
 *
 * ── TENANT ATTRIBUTION FOR TESTING ───────────────────────────────────────
 * This route is normally hit by Super Admin (who has no tenant of their
 * own), so a triggered error would show tenantId = null ("platform-level").
 * To test the per-tenant health rollup with SEVERAL real tenants, pass
 * ?tenantId=<id> — this ONLY relabels which tenant this ONE test error is
 * attributed to in the dashboard. It does not touch that tenant's real
 * data, does not run any of their code, and does not change who is
 * actually logged in (req.user stays the real Super Admin for every other
 * purpose — only the field the capture hook reads for attribution is
 * temporarily overridden, and only for this one deliberately-thrown error).
 */
export const triggerSelfTestError = (req: Request, res: Response) => {
  const simulatedTenantId = typeof req.query.tenantId === "string" ? req.query.tenantId : undefined;
  if (simulatedTenantId && (req as any).user) {
    (req as any).user.tenantId = simulatedTenantId;
  }

  // 🐛 THE BUG (always here — selftest.controller.ts, this exact line):
  // tenantConfig is undefined, so reading .billingPlan throws for real.
  const tenantConfig: { billingPlan?: string } | undefined = (req as any).tenantConfig;
  const plan = tenantConfig?.billingPlan ?? 'STANDARD';

  res.status(200).json({ success: true, plan });
};
