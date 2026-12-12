#!/usr/bin/env node
/**
 * ═══════════════════════════════════════════════════════════════
 * College ERP — Module-wise Speed Test (READ-ONLY, GET requests only)
 * ═══════════════════════════════════════════════════════════════
 * Logs in once, then calls the main list/dashboard API of every module
 * and reports per module: status, time, server time, DB queries, DB time.
 * No create/update/delete, no export/backup/file generation.
 *
 * USAGE (run from backend/):
 *   node scripts/module-speed-test.js --base https://ynsoftware-college-erp-api.onrender.com --email admin@college.com --password "Admin@123"
 *
 * OPTIONS:
 *   --base <url>      Backend URL (default http://localhost:5001)
 *   --email / --password   Login (ADMIN recommended — sees all modules)
 *   --runs <n>        Calls per endpoint, one by one (default 3: 1 cold + 2 warm)
 *   --users <n>       Simulate N users hitting each endpoint TOGETHER (default 1)
 *   --only <a,b>      Only these modules (e.g. --only fees,exam,students)
 *   --slow <ms>       Mark endpoints slower than this (default 2000)
 *
 * 403 = this login has no access to that module (not a failure).
 * Report saved to scripts/output/module-speed-<timestamp>.json and .csv
 * ═══════════════════════════════════════════════════════════════
 */
const fs = require("fs");
const path = require("path");

const argv = process.argv.slice(2);
const arg = (n, d) => { const i = argv.indexOf(`--${n}`); return i === -1 ? d : (argv[i + 1] ?? d); };
const BASE = String(arg("base", "http://localhost:5001")).replace(/\/+$/, "");
const EMAIL = arg("email", process.env.TEST_EMAIL || "");
const PASSWORD = arg("password", process.env.TEST_PASSWORD || "");
const RUNS = Math.max(1, parseInt(arg("runs", "3"), 10));
const USERS = Math.max(1, parseInt(arg("users", "1"), 10));
const ONLY = String(arg("only", "")).split(",").map((s) => s.trim().toLowerCase()).filter(Boolean);
const SLOW = parseInt(arg("slow", "2000"), 10);

if (!EMAIL || !PASSWORD) {
  console.error('❌ --email and --password required (use an ADMIN login).');
  process.exit(1);
}

// ── Module → read-only endpoints (from app.ts route mounts) ──
const MODULES = {
  dashboard:      ["/api/dashboard", "/api/modules/permitted", "/api/notification/unread-count"],
  academic:       ["/api/academic", "/api/class", "/api/section", "/api/subject"],
  students:       ["/api/students/stats", "/api/students/class-strength", "/api/students/recent-admissions", "/api/students/full", "/api/students/fee-pending"],
  "student-reports": ["/api/students/strength", "/api/students/gender", "/api/students/category"],
  enrollment:     ["/api/enrollment", "/api/enrollment/count"],
  teachers:       ["/api/teacher", "/api/teacher/stats", "/api/teacher/overview", "/api/teacher/leaves"],
  principal:      ["/api/principal/overview", "/api/principal/classes", "/api/principal/attendance"],
  attendance:     ["/api/attendance/dashboard", "/api/attendance/summary", "/api/attendance/school"],
  timetable:      ["/api/timetable"],
  fees:           ["/api/fees/dashboard", "/api/fees/due-summary", "/api/fees/reports/daily-collection", "/api/fees/reports/monthly-collection"],
  exam:           ["/api/exam", "/api/exam/dashboard", "/api/grade", "/api/room"],
  library:        ["/api/library/dashboard", "/api/library/books", "/api/library/members"],
  transport:      ["/api/transport/dashboard", "/api/transport/vehicles", "/api/transport/routes"],
  hostel:         ["/api/hostel/hostels", "/api/hostel/rooms", "/api/hostel/allocations"],
  hr:             ["/api/hr/staff", "/api/hr/payroll", "/api/hr/leave"],
  inventory:      ["/api/inventory/dashboard", "/api/inventory/assets", "/api/inventory/stock"],
  certificate:    ["/api/certificate/stats", "/api/certificate/tc"],
  communication:  ["/api/communication/notices", "/api/communication/logs"],
  events:         ["/api/events/dashboard", "/api/events"],
  "gate-pass":    ["/api/gate-pass/dashboard", "/api/gate-pass"],
  reports:        ["/api/report/templates", "/api/report/students", "/api/report/fees", "/api/report/attendance"],
  workflow:       ["/api/workflow/stats", "/api/approvals/stats"],
  audit:          ["/api/audit/stats", "/api/audit/login-history"],
  settings:       ["/api/tenant/profile", "/api/tenant/my-subscription", "/api/theme", "/api/permissions/my", "/api/signature"],
  misc:           ["/api/file-manager/stats", "/api/import-export/stats", "/api/scheduler/stats", "/api/payment-gateway/stats", "/api/qr/stats"],
};

const call = async (url, token) => {
  const t0 = performance.now();
  try {
    const res = await fetch(BASE + url, { headers: { Authorization: `Bearer ${token}` }, signal: AbortSignal.timeout(120000) });
    await res.arrayBuffer().catch(() => {});
    const h = (k) => res.headers.get(k);
    return {
      status: res.status, ms: performance.now() - t0,
      serverMs: parseInt(h("x-response-time") || "", 10) || null,
      dbCount: h("x-db-count") != null ? +h("x-db-count") : null,
      dbMs: h("x-db-ms") != null ? +h("x-db-ms") : null,
    };
  } catch (e) {
    return { status: e.name === "TimeoutError" ? "TIMEOUT" : "NETWORK", ms: performance.now() - t0 };
  }
};

const med = (a) => { const s = a.filter((x) => x != null).sort((x, y) => x - y); return s.length ? Math.round(s[Math.floor(s.length / 2)]) : null; };
const fmt = (v, w) => String(v ?? "-").padStart(w);

(async () => {
  console.log("═══════════════════════════════════════════════");
  console.log(" College ERP — Module-wise Speed Test (read-only)");
  console.log("═══════════════════════════════════════════════");
  console.log(` Target : ${BASE}`);
  console.log(` Runs   : ${RUNS} per endpoint   Users together: ${USERS}\n`);

  await call("/api/health", "x"); // wake server
  const lr = await fetch(BASE + "/api/auth/login", {
    method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email: EMAIL, password: PASSWORD }),
  });
  const lj = await lr.json().catch(() => ({}));
  if (!lj.token) { console.error(`❌ Login failed (${lr.status}): ${lj.message || ""}`); process.exit(1); }
  console.log(` Logged in as role: ${lj.data?.role || "?"}\n`);
  const token = lj.token;

  const rows = [];
  const entries = Object.entries(MODULES).filter(([m]) => !ONLY.length || ONLY.includes(m));
  for (const [mod, urls] of entries) {
    for (const url of urls) {
      const results = [];
      for (let r = 0; r < RUNS; r++) {
        const batch = await Promise.all(Array.from({ length: USERS }, () => call(url, token)));
        results.push(...batch.map((b) => ({ ...b, run: r })));
      }
      const cold = results.filter((x) => x.run === 0);
      const warm = results.filter((x) => x.run > 0);
      const statuses = [...new Set(results.map((x) => x.status))].join("/");
      const row = {
        module: mod, url, statuses,
        coldMs: med(cold.map((x) => x.ms)),
        warmMs: med((warm.length ? warm : cold).map((x) => x.ms)),
        maxMs: Math.round(Math.max(...results.map((x) => x.ms))),
        serverMs: med(results.map((x) => x.serverMs)),
        dbQueries: med(results.map((x) => x.dbCount)),
        dbMs: med(results.map((x) => x.dbMs)),
      };
      rows.push(row);
      const flag = /5\d\d|TIMEOUT|NETWORK/.test(statuses) ? "❌" : statuses === "403" ? "🔒" : row.warmMs > SLOW ? "🐢" : "✅";
      console.log(` ${flag} ${mod.padEnd(16)} ${url.padEnd(42)} ${fmt(statuses, 7)} cold ${fmt(row.coldMs, 6)}  warm ${fmt(row.warmMs, 6)}  srv ${fmt(row.serverMs, 6)}  db ${fmt(row.dbQueries, 3)}q/${fmt(row.dbMs, 5)}ms`);
    }
  }

  // ── Module summary ──
  console.log("\n ── Module summary (warm, slowest endpoint) ──");
  const byMod = {};
  for (const r of rows) if (r.statuses !== "403") (byMod[r.module] ||= []).push(r);
  const summary = Object.entries(byMod).map(([m, rs]) => {
    const worst = rs.reduce((a, b) => ((b.warmMs ?? 0) > (a.warmMs ?? 0) ? b : a));
    return { module: m, worstMs: worst.warmMs, worstUrl: worst.url, totalQueries: rs.reduce((s, x) => s + (x.dbQueries || 0), 0) };
  }).sort((a, b) => (b.worstMs ?? 0) - (a.worstMs ?? 0));
  for (const s of summary) {
    const f = s.worstMs > SLOW ? "🐢" : "✅";
    console.log(` ${f} ${s.module.padEnd(16)} ${fmt(s.worstMs, 6)} ms   ${s.worstUrl}`);
  }

  const errors = rows.filter((r) => /5\d\d|TIMEOUT|NETWORK/.test(r.statuses));
  const slow = rows.filter((r) => r.warmMs > SLOW && r.statuses !== "403");
  const locked = rows.filter((r) => r.statuses === "403");
  console.log(`\n Endpoints: ${rows.length}   ❌ errors: ${errors.length}   🐢 slow (>${SLOW}ms): ${slow.length}   🔒 no access: ${locked.length}`);
  if (slow.length) console.log(" Top slow:\n" + slow.sort((a, b) => b.warmMs - a.warmMs).slice(0, 5).map((r) => `   ${r.warmMs} ms  ${r.url}  (${r.dbQueries ?? "?"} queries)`).join("\n"));

  const outDir = path.join(__dirname, "output");
  fs.mkdirSync(outDir, { recursive: true });
  const stamp = new Date().toISOString().replace(/[:.]/g, "-");
  fs.writeFileSync(path.join(outDir, `module-speed-${stamp}.json`), JSON.stringify({ base: BASE, runs: RUNS, users: USERS, rows, summary }, null, 2));
  const csv = ["module,url,statuses,coldMs,warmMs,maxMs,serverMs,dbQueries,dbMs", ...rows.map((r) => [r.module, r.url, r.statuses, r.coldMs, r.warmMs, r.maxMs, r.serverMs, r.dbQueries, r.dbMs].join(","))].join("\n");
  fs.writeFileSync(path.join(outDir, `module-speed-${stamp}.csv`), csv);
  console.log(`\n Report: scripts\\output\\module-speed-${stamp}.csv (Excel me khul jayega)`);
})();
