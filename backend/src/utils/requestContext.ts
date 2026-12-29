import { AsyncLocalStorage } from "async_hooks";

// Per-request DB metrics (diagnostics only — never affects responses or logic)
// `tenantId`/`role` are additive (Phase 4 Hardening, Implementation Blueprint
// v1.0 §9) — set by authMiddleware right after JWT decode, read by the
// tenant-scoping guard extension in utils/prisma.ts. Optional so nothing
// that reads only {dbCount, dbMs} (the original diagnostics use) is affected.
export type RequestMetrics = { dbCount: number; dbMs: number; tenantId?: string | null; role?: string | null };
export const requestContext = new AsyncLocalStorage<RequestMetrics>();
