import { AsyncLocalStorage } from "async_hooks";

// Per-request DB metrics (diagnostics only — never affects responses or logic)
export type RequestMetrics = { dbCount: number; dbMs: number };
export const requestContext = new AsyncLocalStorage<RequestMetrics>();
