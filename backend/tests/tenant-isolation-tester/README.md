# Tenant-isolation tester

Checks — against a **real running backend** — that Tenant A can never read or
modify a record that belongs to Tenant B. Unlike a grep/static code scan,
this calls the actual HTTP routes, so it exercises the real
route -> middleware -> controller -> service path that production traffic
uses.

## Setup

1. You need **two tenants** that already exist with at least one admin login
   each, and Tenant B should have at least one record in the resources you
   want to check (a library book, an inventory asset, etc.) — the script reads
   that record's id from Tenant B's own list endpoint, then tries to reach it
   as Tenant A.
2. `cp config.example.json config.local.json` and fill in `baseUrl` plus both
   tenants' real admin email/password.
3. Make sure the backend is running (`npm run dev`, or point `baseUrl` at a
   staging deployment).

## Run

```bash
npm run test:tenant-isolation            # read-only GET checks (safe, default)
npm run test:tenant-isolation:write      # also tries PUT (see warning below)
```

Exit code is non-zero if any check fails, so it can be wired into CI once you
have a disposable two-tenant seed environment.

## What a PASS/FAIL/SKIP means

- **PASS** — the endpoint answered 403/404 for Tenant A on Tenant B's record.
  Isolation is working for that resource.
- **FAIL** — the endpoint answered 200/201: Tenant A could read or write
  Tenant B's data. This is the exact bug class the Dec 2026 security audits
  (C1) were tracking. The fix is to add `tenantId` to that query's `where`.
- **SKIP** — Tenant B has no record of that type yet, so there was nothing to
  test. Seed one and re-run.

## WARNING about `--write`

If a PUT isolation check is actually broken, running with `--write` makes the
PUT **succeed** against Tenant B's real record (that is what "FAIL" means:
the request went through). Only run `--write` against disposable/seed
tenants — never against real customer data. `DELETE` is intentionally never
attempted by this script, on any flag.

## Adding more resources

Add an entry to `CHECKS` in `index.cjs`:

```js
{
  name: "My resource",
  list: "/api/my-module/things",          // a GET Tenant B can call to get >=1 record
  get: (id) => `/api/my-module/things/${id}`,
  put: (id) => ({ url: `/api/my-module/things/${id}`, body: {} }), // optional
}
```

No Prisma schema or relation knowledge needed — it only talks HTTP.
