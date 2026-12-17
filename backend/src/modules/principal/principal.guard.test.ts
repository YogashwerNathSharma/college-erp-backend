import test from "node:test";
import assert from "node:assert/strict";
import { makeTenantGuard } from "./principal.guard";

// Fake DB: academic year "ayA" belongs to tenant A only.
const db = { academicYear: { findFirst: async ({ where }: any) => (where.id === "ayA" && where.tenantId === "A" ? { id: "ayA" } : null) } };
const guard = makeTenantGuard(db);
const run = async (req: any) => {
  let status = 200, called = false;
  const res: any = { status(c: number) { status = c; return this; }, json() { return this; } };
  await guard({ query: {}, headers: {}, ...req }, res, () => { called = true; });
  return { status, called };
};

test("blocks request with no tenant", async () => { const r = await run({}); assert.equal(r.status, 403); assert.equal(r.called, false); });
test("blocks token tenant != resolved tenant", async () => { const r = await run({ tenantId: "B", user: { tenantId: "A" } }); assert.equal(r.status, 403); assert.equal(r.called, false); });
test("blocks other tenant's academic year (query)", async () => { const r = await run({ tenantId: "B", user: { tenantId: "B" }, query: { academicYearId: "ayA" } }); assert.equal(r.status, 403); });
test("blocks other tenant's academic year (header)", async () => { const r = await run({ tenantId: "B", user: { tenantId: "B" }, headers: { "x-academic-year-id": "ayA" } }); assert.equal(r.status, 403); });
test("allows own tenant + own academic year", async () => { const r = await run({ tenantId: "A", user: { tenantId: "A" }, query: { academicYearId: "ayA" } }); assert.equal(r.called, true); });
test("allows own tenant without academic year", async () => { const r = await run({ tenantId: "A", user: { tenantId: "A" } }); assert.equal(r.called, true); });
test("db error fails closed", async () => {
  const bad = makeTenantGuard({ academicYear: { findFirst: async () => { throw new Error("x"); } } });
  let called = false, status = 200; const res: any = { status(c: number) { status = c; return this; }, json() { return this; } };
  await bad({ tenantId: "A", user: { tenantId: "A" }, query: { academicYearId: "z" }, headers: {} }, res, () => { called = true; });
  assert.equal(called, false); assert.equal(status, 400);
});
