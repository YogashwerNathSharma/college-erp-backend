#!/usr/bin/env node
/**
 * ═══════════════════════════════════════════════════════════════
 * College ERP — Teacher Portal Concurrent Login Load Test
 * ═══════════════════════════════════════════════════════════════
 * Simulates N teachers logging in at the same time and opening the
 * teacher portal (same API calls the frontend makes after login):
 *
 *   1. POST /api/auth/login
 *   2. GET  /api/auth/portal-config
 *   3. GET  /api/attendance/class      (Teacher Dashboard page)
 *   4. GET  /api/teacher/dashboard     (optional, --dashboard)
 *
 * No npm packages needed — Node 18+ (built-in fetch).
 *
 * USERS FILE (CSV, header required):
 *   email,password
 *   teacher1@college.com,Pass@123
 *   ...
 *
 * USAGE (run from backend/):
 *   node scripts/load-test-login.js --base https://your-backend.onrender.com --users scripts/load-test-users.csv
 *
 * OPTIONS:
 *   --base <url>        Backend base URL (default http://localhost:5001)
 *   --users <file>      CSV of email,password (required)
 *   --count <n>         How many users to use (default: all in file, e.g. 70)
 *   --ramp <sec>        Spread logins over N seconds (default 0 = all at the SAME moment)
 *   --dashboard         Also call /api/teacher/dashboard
 *   --timeout <sec>     Per-request timeout (default 120, same as nginx)
 *   --warmup            Hit /api/health first (wakes a sleeping Render free instance)
 *
 * EXAMPLES:
 *   # Worst case: 70 teachers press "Login" at the exact same second
 *   node scripts/load-test-login.js --base https://erp.onrender.com --users scripts/load-test-users.csv --count 70 --warmup
 *
 *   # Realistic: 70 teachers spread over 60 seconds
 *   node scripts/load-test-login.js --base https://erp.onrender.com --users scripts/load-test-users.csv --count 70 --ramp 60 --warmup
 *
 * Report is printed and saved to scripts/output/load-test-<timestamp>.json
 * Passwords are never printed or saved.
 * ═══════════════════════════════════════════════════════════════
 */

const fs = require("fs");
const path = require("path");

// ─── Args ───
const argv = process.argv.slice(2);
const arg = (name, def) => {
  const i = argv.indexOf(`--${name}`);
  if (i === -1) return def;
  const v = argv[i + 1];
  return v === undefined || v.startsWith("--") ? true : v;
};

const BASE = String(arg("base", "http://localhost:5001")).replace(/\/+$/, "");
const USERS_FILE = arg("users", null);
const COUNT = arg("count", null) ? parseInt(arg("count"), 10) : null;
const RAMP_SEC = parseFloat(arg("ramp", "0")) || 0;
const WITH_DASHBOARD = !!arg("dashboard", false);
const TIMEOUT_MS = (parseFloat(arg("timeout", "120")) || 120) * 1000;
const WARMUP = !!arg("warmup", false);

if (typeof fetch !== "function") {
  console.error("❌ Node 18+ required (built-in fetch). Current:", process.version);
  process.exit(1);
}
if (!USERS_FILE) {
  console.error("❌ --users <file.csv> is required (columns: email,password)");
  process.exit(1);
}

// ─── Load users ───
const loadUsers = (file) => {
  const raw = fs.readFileSync(path.resolve(file), "utf-8").replace(/^\uFEFF/, "");
  const lines = raw.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  const header = lines.shift().toLowerCase().split(",").map((h) => h.trim());
  const ei = header.indexOf("email");
  const pi = header.indexOf("password");
  if (ei === -1 || pi === -1) throw new Error("CSV header must contain: email,password");
  return lines.map((l) => {
    const c = l.split(",");
    return { email: (c[ei] || "").trim(), password: (c[pi] || "").trim() };
  }).filter((u) => u.email && u.password);
};

let users = loadUsers(USERS_FILE);
if (COUNT) {
  if (COUNT > users.length) {
    console.warn(`⚠️  --count ${COUNT} > ${users.length} users in file; using ${users.length}.`);
  }
  users = users.slice(0, COUNT);
}
if (!users.length) {
  console.error("❌ No users found in file.");
  process.exit(1);
}

// ─── HTTP helper with timing ───
const timedFetch = async (method, url, { token, body } = {}) => {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), TIMEOUT_MS);
  const start = performance.now();
  try {
    const res = await fetch(BASE + url, {
      method,
      headers: {
        "Content-Type": "application/json",
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: body ? JSON.stringify(body) : undefined,
      signal: ctrl.signal,
    });
    let json = null;
    try { json = await res.json(); } catch { /* non-JSON */ }
    return {
      ok: res.ok,
      status: res.status,
      ms: performance.now() - start,
      json,
      serverMs: parseInt(res.headers.get("x-response-time") || "", 10) || null,
      dbCount: res.headers.get("x-db-count") != null ? parseInt(res.headers.get("x-db-count"), 10) : null,
      dbMs: res.headers.get("x-db-ms") != null ? parseInt(res.headers.get("x-db-ms"), 10) : null,
      rateLimit: res.headers.get("ratelimit-limit") || res.headers.get("ratelimit") || null,
      rateRemaining: res.headers.get("ratelimit-remaining"),
    };
  } catch (e) {
    return {
      ok: false,
      status: e.name === "AbortError" ? "TIMEOUT" : "NETWORK",
      ms: performance.now() - start,
      error: e.message,
    };
  } finally {
    clearTimeout(t);
  }
};

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// ─── One teacher session ───
const runUser = async (u, idx, delayMs) => {
  if (delayMs) await sleep(delayMs);
  const steps = [];
  const sessionStart = performance.now();

  const login = await timedFetch("POST", "/api/auth/login", { body: { email: u.email, password: u.password } });
  steps.push({ step: "login", ...pick(login) });
  const token = login.json && login.json.token;

  if (login.ok && token) {
    const followUps = [
      ["portal-config", "/api/auth/portal-config"],
      ["my-class", "/api/section/my-class"],
    ];
    if (WITH_DASHBOARD) followUps.push(["teacher-dashboard", "/api/teacher/dashboard"]);

    // Frontend fires these in parallel after login
    const results = await Promise.all(followUps.map(([, url]) => timedFetch("GET", url, { token })));
    results.forEach((r, i) => steps.push({ step: followUps[i][0], ...pick(r) }));

    // Teacher Dashboard page: class attendance for today (needs my-class result)
    const myClass = results[1];
    const sec = myClass.json && myClass.json.data && myClass.json.data.section;
    if (sec && sec.id && sec.classId) {
      const d = new Date();
      const today = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
      const q = `classId=${encodeURIComponent(sec.classId)}&sectionId=${encodeURIComponent(sec.id)}&date=${today}`;
      const att = await timedFetch("GET", `/api/attendance/class?${q}`, { token });
      steps.push({ step: "attendance-class", ...pick(att) });
    }
  }

  return {
    idx,
    email: maskEmail(u.email),
    loginOk: !!(login.ok && token),
    subscriptionExpired: !!(login.json && login.json.subscriptionExpired),
    totalMs: performance.now() - sessionStart,
    steps,
  };
};

const pick = (r) => ({
  status: r.status,
  ok: r.ok,
  ms: Math.round(r.ms),
  ...(r.serverMs != null ? { serverMs: r.serverMs } : {}),
  ...(r.dbCount != null ? { dbCount: r.dbCount, dbMs: r.dbMs } : {}),
  ...(r.rateLimit ? { rateLimit: r.rateLimit, rateRemaining: r.rateRemaining } : {}),
  ...(r.error ? { error: r.error } : {}),
  ...(!r.ok && r.json && r.json.message ? { message: r.json.message } : {}),
});

const maskEmail = (e) => {
  const [n, d] = e.split("@");
  return (n.length <= 2 ? n[0] + "*" : n.slice(0, 2) + "***") + "@" + (d || "");
};

// ─── Stats ───
const pct = (arr, p) => {
  if (!arr.length) return 0;
  const s = [...arr].sort((a, b) => a - b);
  return Math.round(s[Math.min(s.length - 1, Math.ceil((p / 100) * s.length) - 1)]);
};

const summarize = (results) => {
  const byStep = {};
  for (const r of results) {
    for (const s of r.steps) {
      byStep[s.step] = byStep[s.step] || { times: [], server: [], dbc: [], dbm: [], statuses: {} };
      byStep[s.step].times.push(s.ms);
      if (s.serverMs != null) byStep[s.step].server.push(s.serverMs);
      if (s.dbCount != null) { byStep[s.step].dbc.push(s.dbCount); byStep[s.step].dbm.push(s.dbMs); }
      byStep[s.step].statuses[s.status] = (byStep[s.step].statuses[s.status] || 0) + 1;
    }
  }
  return byStep;
};

// ─── Main ───
(async () => {
  console.log("═══════════════════════════════════════════════");
  console.log(" College ERP — Concurrent Teacher Login Test");
  console.log("═══════════════════════════════════════════════");
  console.log(` Target    : ${BASE}`);
  console.log(` Users     : ${users.length}`);
  console.log(` Mode      : ${RAMP_SEC ? `ramp over ${RAMP_SEC}s` : "BURST (all at the same moment)"}`);
  console.log(` Dashboard : ${WITH_DASHBOARD ? "yes" : "no"}`);
  console.log("");

  if (WARMUP) {
    process.stdout.write(" Warm-up /api/health ... ");
    const h = await timedFetch("GET", "/api/health");
    console.log(`${h.status} in ${Math.round(h.ms)} ms`);
    if (!h.ok) console.log(" ⚠️  Health check failed — server may be down or sleeping.");
    console.log("");
  }

  const t0 = performance.now();
  const step = users.length > 1 ? (RAMP_SEC * 1000) / (users.length - 1) : 0;
  let done = 0;
  const results = await Promise.all(
    users.map((u, i) =>
      runUser(u, i, Math.round(i * step)).then((r) => {
        done++;
        process.stdout.write(`\r Progress: ${done}/${users.length}`);
        return r;
      })
    )
  );
  const wall = performance.now() - t0;
  console.log("\n");

  // ── Per-step table ──
  const byStep = summarize(results);
  console.log(" Step               |  min  |  p50  |  p95  |  max  | server p50 | db queries | db ms p50 | statuses");
  console.log(" -------------------+-------+-------+-------+-------+------------+------------+-----------+----------------");
  for (const [name, s] of Object.entries(byStep)) {
    const t = s.times;
    console.log(
      ` ${name.padEnd(18)} | ${String(Math.min(...t)).padStart(5)} | ${String(pct(t, 50)).padStart(5)} | ${String(pct(t, 95)).padStart(5)} | ${String(Math.max(...t)).padStart(5)} | ${String(s.server.length ? pct(s.server, 50) : "-").padStart(10)} | ${String(s.dbc.length ? pct(s.dbc, 50) : "-").padStart(10)} | ${String(s.dbm.length ? pct(s.dbm, 50) : "-").padStart(9)} | ${JSON.stringify(s.statuses)}`
    );
  }
  console.log("   (times in ms; 'server p50' = time spent inside Express, from X-Response-Time)\n");

  // ── Verdict ──
  const loginOk = results.filter((r) => r.loginOk).length;
  const all = results.flatMap((r) => r.steps);
  const n429 = all.filter((s) => s.status === 429).length;
  const n5xx = all.filter((s) => typeof s.status === "number" && s.status >= 500).length;
  const nTimeout = all.filter((s) => s.status === "TIMEOUT" || s.status === "NETWORK").length;
  const n401 = results.filter((r) => r.steps[0] && r.steps[0].status === 401).length;
  const expired = results.filter((r) => r.subscriptionExpired).length;
  const loginTimes = (byStep.login && byStep.login.times) || [];
  const rl = all.find((s) => s.rateLimit);

  console.log(` Login success      : ${loginOk}/${users.length}`);
  console.log(` Wrong credentials  : ${n401}`);
  console.log(` 429 rate-limited   : ${n429}`);
  console.log(` 5xx server errors  : ${n5xx}`);
  console.log(` Timeouts/network   : ${nTimeout}`);
  if (expired) console.log(` ⚠️  Subscription expired for ${expired} users`);
  console.log(` Slowest login      : ${loginTimes.length ? Math.max(...loginTimes) : 0} ms`);
  console.log(` Total wall time    : ${Math.round(wall)} ms`);
  if (rl) console.log(` RateLimit header   : limit=${rl.rateLimit} remaining=${rl.rateRemaining}`);
  console.log("");

  if (n429) console.log(" ❌ Rate limiter is blocking users — check trust proxy / limiter deploy.");
  if (n5xx || nTimeout) console.log(" ❌ Server errors/timeouts — check Render CPU/RAM and Atlas tier.");
  if (n401) console.log(" ⚠️  Some logins failed with wrong email/password — fix the CSV.");
  const p95 = pct(loginTimes, 95);
  if (!n429 && !n5xx && !nTimeout && loginOk === users.length) {
    console.log(p95 <= 5000
      ? ` ✅ PASS — all ${users.length} teachers logged in (p95 login ${p95} ms).`
      : ` 🟡 PASS but slow — p95 login ${p95} ms. Consider a bigger Render plan.`);
  }

  // ── Save report (no passwords) ──
  const outDir = path.join(__dirname, "output");
  fs.mkdirSync(outDir, { recursive: true });
  const file = path.join(outDir, `load-test-${new Date().toISOString().replace(/[:.]/g, "-")}.json`);
  fs.writeFileSync(
    file,
    JSON.stringify({ base: BASE, users: users.length, rampSec: RAMP_SEC, wallMs: Math.round(wall), byStep, results }, null, 2)
  );
  console.log(`\n Report saved: ${path.relative(process.cwd(), file)}`);

  process.exit(n429 || n5xx || nTimeout ? 1 : 0);
})();
