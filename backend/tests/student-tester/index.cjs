#!/usr/bin/env node
"use strict";
// Student module tester
//   npm run test:student          -> code scan + live API + student DATA analysis (no browser)
//   npm run test:student:static   -> code scan only (backend need not run)
//   npm run test:student:pages    -> everything + opens every page in Chrome (desktop, mobile, print) and clicks the buttons
// Options (after --):  --desktop-only  --no-print  --no-clicks  --only=reports,promotion  --limit=5  --headed  --browser (use your logged-in Chrome)  --token=...
const fs = require("fs");
const path = require("path");
const { Report, ROOT } = require("./lib/util.cjs");

const argv = process.argv.slice(2);
const flag = (f) => argv.includes(f);
const opt = (n) => { const a = argv.find((x) => x.startsWith(`--${n}=`)); return a ? a.split("=").slice(1).join("=") : null; };

function loadConfig() {
  const file = path.join(__dirname, "config.local.json");
  let c = {};
  if (fs.existsSync(file)) { try { c = JSON.parse(fs.readFileSync(file, "utf8")); } catch (e) { console.error("config.local.json is not valid JSON: " + e.message); process.exit(2); } }
  const env = process.env;
  const only = opt("only");
  return {
    baseUrl: (env.STU_TEST_API || c.baseUrl || "http://localhost:5000").replace(/\/+$/, ""),
    frontendUrl: (env.STU_TEST_URL || c.frontendUrl || "http://localhost:5173").replace(/\/+$/, ""),
    email: env.STU_TEST_EMAIL || c.email, password: env.STU_TEST_PASSWORD || c.password,
    studentEmail: c.studentEmail, studentPassword: c.studentPassword,
    studentId: c.studentId || null, admissionId: c.admissionId || null,
    token: opt("token") || env.STU_TEST_TOKEN || c.token || null,
    chromePath: c.chromePath, cdp: flag("--browser") || !!c.useMyBrowser, cdpUrl: c.cdpUrl || "http://localhost:9222",
    headed: flag("--headed"),
    pages: flag("--pages"), staticOnly: flag("--static"),
    desktopOnly: flag("--desktop-only"), noPrint: flag("--no-print"), noPrintClick: flag("--no-print-click"),
    maxClicks: flag("--no-clicks") ? 0 : Number(opt("clicks") || c.maxClicks || 30),
    clickMobile: flag("--click-mobile"),
    module: opt("module") || "students",
    only: only ? only.split(",").map((s) => s.trim()).filter(Boolean) : null,
    limit: Number(opt("limit") || 0) || null,
    slowMs: c.slowMs || 1500, verySlowMs: c.verySlowMs || 5000, timeoutMs: c.timeoutMs || 60000, delayMs: c.delayMs ?? 40,
    pageTimeoutMs: c.pageTimeoutMs || 30000, slowPageMs: c.slowPageMs || 4000,
  };
}

const tty = process.stdout.isTTY && !flag("--no-color");
const C = (code) => (s) => (tty ? `\x1b[${code}m${s}\x1b[0m` : s);
const red = C("31"), yellow = C("33"), green = C("32"), dim = C("2"), bold = C("1");

async function main() {
  const started = new Date();
  const cfg = loadConfig();
  require("./lib/scope.cjs").setModule(cfg.module);
  const report = new Report();
  const log = (m) => console.log(dim("- " + m));
  console.log(bold(`${require("./lib/scope.cjs").getModule().label} module tester`) + dim(`  (repo: ${ROOT})`));
  console.log(dim(`  site: ${cfg.frontendUrl}   api: ${cfg.baseUrl}`));

  // 1. code scan
  const { runStatic } = require("./lib/static.cjs");
  runStatic(report, log);

  // 2. live checks
  let ids = { studentId: cfg.studentId };
  const auths = { admin: null, student: null };
  if (!cfg.staticOnly) {
    const live = require("./lib/live.cjs");
    if (cfg.token) auths.admin = { token: cfg.token };
    else if (cfg.email && cfg.password) {
      const r = await live.login(cfg, cfg.email, cfg.password);
      if (r.error) { console.log(yellow("! " + r.error)); report.skip("Admin login", r.error); } else { auths.admin = r; log("Admin login OK"); }
    }
    if (cfg.cdp && !auths.admin) {
      try {
        const { tokenFromBrowser } = require("./lib/browser.cjs");
        const t = await tokenFromBrowser(cfg);
        if (t) { auths.admin = { token: t }; log("Took the login from your Chrome"); }
      } catch { /* ignore */ }
    }
    if (cfg.studentEmail && cfg.studentPassword) {
      const r = await live.login(cfg, cfg.studentEmail, cfg.studentPassword);
      if (r.error) report.skip("Student-portal login", r.error); else { auths.student = r; log("Student login OK"); }
    }
    if (auths.admin && auths.admin.token) {
      try {
        const q = cfg.module === "students" ? await live.dataQuality(report, cfg, auths.admin.token, log) : null;
        if (q && q.studentId && !ids.studentId) ids.studentId = q.studentId;
        await live.apiHealth(report, cfg, auths.admin.token, ids, log);
      } catch (e) { report.add({ severity: "ERROR", category: "OTHER", title: "Tester crashed in live checks: " + e.message, file: "backend/tests/student-tester/lib/live.cjs", line: 1, detail: String(e.stack || "").slice(0, 500), fix: "Send this message to fix the tester." }); }
    } else {
      report.skip("Live API + data analysis", "no login - put email/password in config.local.json (see config.example.json) or use --browser / --token=");
      console.log(yellow("! Live checks skipped: no login. See README."));
    }
  }

  // 3. browser
  if (cfg.pages && !cfg.staticOnly) {
    const { runBrowser } = require("./lib/browser.cjs");
    try { await runBrowser(report, cfg, auths, ids, log); }
    catch (e) { report.add({ severity: "ERROR", category: "OTHER", title: "Tester crashed in browser test: " + e.message, file: "backend/tests/student-tester/lib/browser.cjs", line: 1, detail: String(e.stack || "").slice(0, 500), fix: "Send this message to fix the tester." }); console.log(red("Browser test crashed: " + e.message)); }
  } else if (!cfg.staticOnly) report.skip("Browser test (desktop / mobile / print / clicks)", "run npm run test:student:pages");

  // 4. reports
  const { writeReports, count } = require("./lib/report.cjs");
  const { dir, all } = writeReports(report, cfg, started);
  const e = count(all, "ERROR"), w = count(all, "WARN"), n = count(all, "INFO");
  console.log("\n" + bold("Result: ") + red(`${e} errors`) + "  " + yellow(`${w} warnings`) + "  " + `${n} info` + dim(`   (${report.pages.length} pages opened, ${report.passed.length} checks passed)`));
  const top = all.filter((i) => i.severity === "ERROR").slice(0, 12);
  for (const i of top) console.log(red("[ERROR] ") + (i.page ? `${i.page} ${i.viewport || ""} - ` : "") + i.title + dim(`\n        ${i.file}:${i.line}`));
  if (all.filter((i) => i.severity === "ERROR").length > top.length) console.log(dim(`  ... and ${all.filter((i) => i.severity === "ERROR").length - top.length} more errors in the report`));
  console.log("\n" + green("Open this report: ") + path.join(dir, "latest.html"));
  console.log(dim("Paste reports/latest.md to get the fixes written for you."));
  process.exit(e ? 1 : 0);
}

main().catch((e) => { console.error(red("Tester crashed: ") + (e && e.stack || e)); process.exit(2); });
