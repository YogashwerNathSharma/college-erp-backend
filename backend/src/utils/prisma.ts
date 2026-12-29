import { requestContext } from "./requestContext";
import { PrismaClient } from "@prisma/client";
import { TENANT_SCOPED_MODELS } from "./tenantScopedModels.generated";

// ⚡ P6: Enable query event logging in development for slow query detection
const prismaBase = new PrismaClient({
  log: process.env.NODE_ENV === "development"
    ? [
        { level: "query", emit: "event" },
        { level: "warn", emit: "stdout" },
      ]
    : [{ level: "error", emit: "stdout" }],
}).$extends({

  query: {

    /////////////////////////////////////////////////////////
    // SOFT DELETE FILTER
    /////////////////////////////////////////////////////////

    student: {

      async findMany({ args, query }) {

        args.where = {
          ...args.where,
          isDeleted: false,
        };

        return query(args);

      },

      async findFirst({ args, query }) {

        args.where = {
          ...args.where,
          isDeleted: false,
        };

        return query(args);

      },

    },

    teacher: {

      async findMany({ args, query }) {

        args.where = {
          ...args.where,
          isDeleted: false,
        };

        return query(args);

      },

      async findFirst({ args, query }) {

        args.where = {
          ...args.where,
          isDeleted: false,
        };

        return query(args);

      },

    },

    feeStructure: {

      async findMany({ args, query }) {

        args.where = {
          ...args.where,
          isDeleted: false,
        };

        return query(args);

      },

      async findFirst({ args, query }) {

        args.where = {
          ...args.where,
          isDeleted: false,
        };

        return query(args);

      },

    },

    /////////////////////////////////////////////////////////
    // SCHOOL MASTER COMPATIBILITY
    // School Master fields are intentionally scoped to this
    // master only. The build step adds these optional fields
    // to the Prisma School model without touching ERP models.
    /////////////////////////////////////////////////////////

    school: {

      async update({ args, query }) {
        const data: any = args.data || {};
        const persistedFields = new Set([
          "name",
          "code",
          "address",
          "city",
          "state",
          "pincode",
          "phone",
          "email",
          "website",
          "logo",
          "affiliation",
          "establishedYear",
          "principalName",
        ]);

        for (const key of Object.keys(data)) {
          if (!persistedFields.has(key)) delete data[key];
        }

        args.data = data;
        return query(args);
      },

    },

    /////////////////////////////////////////////////////////
    // IMPORT JOB COMPATIBILITY
    // The active schema does not yet contain createdBy,
    // mapping, startedAt or completedAt on ImportJob, while
    // the import controller still uses those workflow fields.
    // Keep the controller API intact by persisting mapping in
    // the existing Json `errors` field until the schema is
    // formally expanded.
    /////////////////////////////////////////////////////////

    importJob: {

      async create({ args, query }) {
        const data: any = args.data || {};
        delete data.createdBy;
        delete data.mapping;
        delete data.startedAt;
        delete data.completedAt;
        args.data = data;
        return query(args);
      },

      async update({ args, query }) {
        const data: any = args.data || {};

        if (data.mapping !== undefined) {
          const mapping = data.mapping;
          delete data.mapping;
          // ImportJob currently has no mapping column. Store it in
          // the existing JSON field so the next process request can
          // reconstruct the exact column mapping.
          if (data.errors === undefined) data.errors = { __mapping: mapping };
        }

        delete data.startedAt;
        delete data.completedAt;
        delete data.createdBy;
        args.data = data;
        return query(args);
      },

      async findFirst({ args, query }) {
        const result: any = await query(args);
        if (result && result.errors && !Array.isArray(result.errors) && result.errors.__mapping) {
          result.mapping = result.errors.__mapping;
        }
        return result;
      },

      async findMany({ args, query }) {
        const results: any[] = await query(args);
        for (const result of results || []) {
          if (result && result.errors && !Array.isArray(result.errors) && result.errors.__mapping) {
            result.mapping = result.errors.__mapping;
          }
        }
        return results;
      },

    },

  },

});

// ⚡ P6: Log slow Prisma queries (> 200ms) in development
// Uses $on on the base client before extension wrapping
if (process.env.NODE_ENV === "development") {
  try {
    (prismaBase as any).$on?.("query", (e: any) => {
      if (e.duration > 200) {
        console.warn(`🐢 Slow Query (${e.duration}ms): ${e.query?.slice(0, 200)}`);
      }
    });
  } catch {} // Silently ignore if $on not available on extended client
}

// Export as any to bypass strict Prisma type checking for models  
// that exist in DB but may have been renamed/merged in schema
// ⚡ Diagnostics: count DB queries + DB time per HTTP request (sent as
// X-DB-Count / X-DB-Ms headers by timing middleware). Pure measurement —
// the query itself runs unchanged.
const prismaWithDiagnostics: any = (prismaBase as any).$extends({
  query: {
    $allModels: {
      async $allOperations({ args, query }: any) {
        const m = requestContext.getStore();
        if (!m) return query(args);
        const t0 = Date.now();
        try {
          return await query(args);
        } finally {
          m.dbCount += 1;
          m.dbMs += Date.now() - t0;
        }
      },
    },
  },
});

/////////////////////////////////////////////////////////////////////////
// TENANT-SCOPING GUARD — Phase 4 Hardening, Implementation Blueprint v1.0
// §9. A defense-in-depth safety net on top of (never a replacement for)
// every service's own explicit `tenantId` filtering.
//
// Design, chosen deliberately to make REGRESSION STRUCTURALLY IMPOSSIBLE
// for any correctly-written existing query (every service in this repo
// already filters/passes tenantId explicitly on every call):
//
//   - No request context (script/seed/backfill run outside Express, or
//     SUPER_ADMIN) → full passthrough, zero enforcement, zero risk.
//   - Model has no `tenantId` field (not in TENANT_SCOPED_MODELS) →
//     full passthrough.
//   - findMany / findFirst / count / updateMany / deleteMany: `where` is
//     always a flexible filter object for these operations (never a
//     unique selector), so it is SAFE to merge `tenantId` into it. If a
//     service already filters by the correct tenantId (100% of existing
//     call sites), the merge is a complete no-op — identical query,
//     zero behavior change. If a service ever forgets the filter, this
//     now adds it automatically (the actual "auto-scoping" value). If a
//     mismatched tenantId is ever already present, that is a real bug —
//     THROW instead of silently returning/mutating the wrong tenant's data.
//   - findUnique / findUniqueOrThrow / update / delete / upsert: these
//     REQUIRE a pure unique-selector `where` (e.g. `{ id }` or a compound
//     unique key) — Prisma rejects any extra field merged in, so `args`
//     is never touched here. Instead the result is checked AFTER the
//     query: if it carries a `tenantId` that doesn't match the request's,
//     throw before returning it to the caller. KNOWN LIMITATION: for
//     update/delete/upsert this check runs after the write already
//     happened — it cannot prevent a wrong-tenant mutation in the single
//     request where a developer forgets the lookup-by-tenant-first
//     pattern this whole codebase otherwise always follows; it converts
//     that bug into an immediate, loud failure instead of a silent leak,
//     which is what makes it safe to ship without a parallel rewrite of
//     every unique-where call site.
//   - create: pre-checked against `data.tenantId` (not `where` — no
//     unique-selector constraint applies to `data`), so this is a true
//     pre-write guard. Every existing repository in this codebase already
//     passes tenantId on create, so this is a no-op for all of them.
//   - aggregate / groupBy: intentionally NOT enforced (lower-risk
//     analytics reads, result shape too variable to safely inspect) —
//     documented gap, not a silent omission.
/////////////////////////////////////////////////////////////////////////

const WHERE_MERGE_OPS = new Set(["findMany", "findFirst", "count", "updateMany", "deleteMany"]);
const RESULT_CHECK_OPS = new Set(["findUnique", "findUniqueOrThrow", "update", "delete", "upsert"]);

const prisma: any = (prismaWithDiagnostics as any).$extends({
  name: "tenantScopingGuard",
  query: {
    $allModels: {
      async $allOperations({ model, operation, args, query }: any) {
        const store = requestContext.getStore();
        const ctxTenantId = store?.tenantId;
        const ctxRole = store?.role;

        // No tenant context (script/seed/backfill/unauthenticated) or
        // SUPER_ADMIN (legitimately cross-tenant) → no enforcement.
        if (!ctxTenantId || ctxRole === "SUPER_ADMIN") return query(args);
        if (!model || !TENANT_SCOPED_MODELS.has(model)) return query(args);

        if (operation === "create") {
          const data: any = args.data || {};
          if (data.tenantId && data.tenantId !== ctxTenantId) {
            throw new Error(`Tenant isolation violation: attempted to create a ${model} for a different tenant.`);
          }
          return query(args);
        }

        if (WHERE_MERGE_OPS.has(operation)) {
          const where: any = args.where || {};
          if (where.tenantId && where.tenantId !== ctxTenantId) {
            throw new Error(`Tenant isolation violation: ${model}.${operation} filtered by a different tenant.`);
          }
          args.where = { ...where, tenantId: ctxTenantId };
          return query(args);
        }

        if (RESULT_CHECK_OPS.has(operation)) {
          const result: any = await query(args);
          const row = result && Array.isArray(result) ? result[0] : result;
          if (row && row.tenantId && row.tenantId !== ctxTenantId) {
            throw new Error(`Tenant isolation violation: ${model}.${operation} touched a different tenant's row.`);
          }
          return result;
        }

        // aggregate / groupBy / any future operation not covered above —
        // intentionally unenforced (see design notes).
        return query(args);
      },
    },
  },
});

export default prisma;
