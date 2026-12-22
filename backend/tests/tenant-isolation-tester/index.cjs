#!/usr/bin/env node
"use strict";
/**
 * Tenant-isolation tester
 * ------------------------------------------------------------------
 * Logs in as TWO real tenants against a running backend and checks that
 * Tenant A's token can never read (or, with --write, modify) a record
 * that belongs to Tenant B.
 *
 * This hits the REAL HTTP endpoints (routes -> middleware -> controller
 * -> service), so unlike a grep/static scan it tests the code that
 * actually runs in production, not just the `where` clause shape.
 *
 * Usage:
 *   cp config.example.json config.local.json   # then fill in 2 real tenants
 *   npm run test:tenant-isolation               # read-only (safe, default)
 *   npm run test:tenant-isolation -- --write    # also tries PUT (see WARNING below)
 *
 * WARNING about --write:
 *   If a PUT cross-tenant leak exists, the PUT in this test WILL actually
 *   modify Tenant B's real record (that is the whole point: the request
 *   would succeed with a 200 because the isolation check is missing).
 *   Only use --write against disposable/seed tenants, never production data.
 *   DELETE is intentionally never attempted by this script.
 *
 * Add new resources to CHECKS below as new modules are built — each entry
 * is ~5 lines and needs no Prisma/schema knowledge.
 */

const fs = require("fs");
const path = require("path");

function loadConfig() {
  const file = path.join(__dirname, "config.local.json");
  if (!fs.existsSync(file)) {
    console.error(
      "config.local.json not found. Copy config.example.json to config.local.json " +
        "and fill in baseUrl + two real tenant admin logins (tenantA, tenantB)."
    );
    process.exit(2);
  }
  const c = JSON.parse(fs.readFileSync(file, "utf8"));
  const env = process.env;
  return {
    baseUrl: (env.TENANT_TEST_API || c.baseUrl || "http://localhost:5000").replace(/\/+$/, ""),
    tenantA: c.tenantA,
    tenantB: c.tenantB,
    timeoutMs: c.timeoutMs || 15000,
  };
}

const argv = process.argv.slice(2);
const WRITE = argv.includes("--write");

const tty = process.stdout.isTTY;
const color = (code) => (s) => (tty ? `\x1b[${code}m${s}\x1b[0m` : s);
const red = color("31"), green = color("32"), yellow = color("33"), dim = color("2"), bold = color("1");

async function http(cfg, method, url, token, body) {
  const ctl = new AbortController();
  const to = setTimeout(() => ctl.abort(), cfg.timeoutMs);
  try {
    const res = await fetch(cfg.baseUrl + url, {
      method,
      headers: {
        Authorization: token ? `Bearer ${token}` : "",
        "Content-Type": "application/json",
        "X-Device-Fingerprint": "tenant-isolation-tester",
      },
      body: body !== undefined ? JSON.stringify(body) : undefined,
      signal: ctl.signal,
    });
    const raw = await res.text();
    let json = null;
    try { json = JSON.parse(raw); } catch { /* not json */ }
    return { status: res.status, json, raw };
  } catch (e) {
    return { status: 0, json: null, raw: "", error: String(e.message || e) };
  } finally {
    clearTimeout(to);
  }
}

async function login(cfg, email, password) {
  const r = await http(cfg, "POST", "/api/auth/login", null, { email, password });
  const token = r.json?.token || r.json?.data?.token;
  if (!token) {
    throw new Error(
      `Login failed for ${email} (HTTP ${r.status}): ${r.json?.message || r.error || "no token in response"}`
    );
  }
  return token;
}

// Pulls an array out of the common `{ success, data: [...] }` / `{ success, data: { items: [...] } }`
// response shapes used across the codebase, without needing to know each endpoint's exact shape.
function firstRecord(body) {
  const d = body?.json?.data;
  if (Array.isArray(d)) return d[0];
  if (Array.isArray(d?.items)) return d.items[0];
  if (Array.isArray(d?.books)) return d.books[0];
  if (Array.isArray(d?.assets)) return d.assets[0];
  if (Array.isArray(d?.suppliers)) return d.suppliers[0];
  if (Array.isArray(d?.tcs)) return d.tcs[0];
  return null;
}

// ------------------------------------------------------------------
// Resources to check. `list` must be a GET that returns at least one
// record when logged in as Tenant B (seed Tenant B with one of each
// before running). `get`/`put` build the single-record URL from an id.
// ------------------------------------------------------------------
const CHECKS = [
  {
    name: "Library book",
    list: "/api/library/books",
    get: (id) => `/api/library/books/${id}`,
    put: (id) => ({ url: `/api/library/books/${id}`, body: { description: "tenant-isolation-tester no-op" } }),
  },
  {
    name: "Library member",
    list: "/api/library/members",
    get: (id) => `/api/library/members/${id}`,
  },
  {
    name: "Inventory asset",
    list: "/api/inventory/assets",
    get: (id) => `/api/inventory/assets/${id}`,
    put: (id) => ({ url: `/api/inventory/assets/${id}`, body: {} }),
  },
  {
    name: "Inventory stock item",
    list: "/api/inventory/stock",
    get: (id) => `/api/inventory/stock/${id}`,
    put: (id) => ({ url: `/api/inventory/stock/${id}`, body: {} }),
  },
  {
    name: "Inventory supplier",
    list: "/api/inventory/suppliers",
    get: (id) => null, // no single-GET route; PUT-only resource
    put: (id) => ({ url: `/api/inventory/suppliers/${id}`, body: {} }),
  },
  {
    name: "Transfer certificate",
    list: "/api/certificate/tc",
    get: (id) => `/api/certificate/tc/${id}`,
  },
  {
    name: "Hostel",
    list: "/api/hostel/hostels",
    get: (id) => `/api/hostel/${id}`,
    put: (id) => ({ url: `/api/hostel/${id}`, body: {} }),
  },
];

const PASS = [], FAIL = [], SKIP = [];

function verdict(name, op, r, note) {
  // A correctly-isolated backend must answer 403/404 — the record must not
  // be visible to Tenant A at all. 401 would mean the login itself failed.
  if (r.status === 404 || r.status === 403) {
    PASS.push(`${name} ${op}: blocked (${r.status})`);
  } else if (r.status === 200 || r.status === 201) {
    FAIL.push(`${name} ${op}: Tenant A got HTTP ${r.status} on Tenant B's record${note ? " — " + note : ""}`);
  } else {
    SKIP.push(`${name} ${op}: inconclusive (HTTP ${r.status}, ${r.json?.message || r.error || "no message"})`);
  }
}

async function main() {
  const cfg = loadConfig();
  if (!cfg.tenantA?.email || !cfg.tenantB?.email) {
    console.error("config.local.json needs tenantA and tenantB, each with a real email+password.");
    process.exit(2);
  }

  console.log(bold(`Tenant isolation tester  (${cfg.baseUrl})  mode: ${WRITE ? red("READ+WRITE") : green("READ-ONLY")}`));
  if (WRITE) console.log(yellow("--write is on: a FAILING PUT check will really modify Tenant B's data. Use disposable tenants only.\n"));

  const [tokenA, tokenB] = await Promise.all([
    login(cfg, cfg.tenantA.email, cfg.tenantA.password),
    login(cfg, cfg.tenantB.email, cfg.tenantB.password),
  ]);
  console.log(dim("Logged in as both tenants.\n"));

  for (const check of CHECKS) {
    const listRes = await http(cfg, "GET", check.list, tokenB);
    const record = firstRecord(listRes);
    const id = record?.id || record?._id;
    if (!id) {
      SKIP.push(`${check.name}: no record found for Tenant B at ${check.list} — seed one to test this resource`);
      continue;
    }

    if (check.get) {
      const url = check.get(id);
      if (url) {
        const r = await http(cfg, "GET", url, tokenA);
        verdict(check.name, "GET", r, r.json?.data ? "response body contains the record" : undefined);
      }
    }

    if (WRITE && check.put) {
      const { url, body } = check.put(id);
      const r = await http(cfg, "PUT", url, tokenA, body);
      verdict(check.name, "PUT", r);
    }
  }

  console.log(bold("\n=== RESULTS ==="));
  for (const p of PASS) console.log(green("PASS  ") + p);
  for (const s of SKIP) console.log(yellow("SKIP  ") + s);
  for (const f of FAIL) console.log(red("FAIL  ") + f);

  console.log(
    bold(
      `\n${PASS.length} passed, ${SKIP.length} skipped, ${FAIL.length} failed` +
        (WRITE ? "" : "  (read-only run — add --write to also check PUT)")
    )
  );

  if (FAIL.length > 0) {
    console.log(red("\nCross-tenant data leak confirmed above. Fix: add tenantId to the `where` of the failing endpoint's query before deploying."));
    process.exit(1);
  }
}

main().catch((e) => {
  console.error(red("Tester crashed: " + (e?.message || e)));
  process.exit(2);
});
