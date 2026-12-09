#!/usr/bin/env node
"use strict";
// Exam module tester
//   npm run test:exam            → code scan + live API test (if config has login)
//   npm run test:exam -- --static   → only code scan (no backend needed)
//   npm run test:exam -- --api      → only live API test
//   npm run test:exam -- --write    → also write tests on config.writeExamId
//   --only=PERFORMANCE,DUPLICATE   → show only these categories
//   --min=WARN                     → hide INFO
const fs = require("fs");
const path = require("path");
const { Report, rel, ROOT } = require("./lib/util.cjs");

const argv = process.argv.slice(2);
const flag = (f) => argv.includes(f);
const opt = (name) => { const a = argv.find((x) => x.startsWith(`--${name}=`)); return a ? a.split("=").slice(1).join("=") : null; };

function loadConfig() {
  const file = path.join(__dirname, "config.local.json");
  let c = {};
  if (fs.existsSync(file)) {
    try { c = JSON.parse(fs.readFileSync(file, "utf8")); } catch (e) { console.error(`config.local.json is not valid JSON: ${e.message}`); process.exit(2); }
  }
  const env = process.env;
  return {
    baseUrl: (env.EXAM_TEST_URL || c.baseUrl || "http://localhost:5000").replace(/\/+$/, ""),
    email: env.EXAM_TEST_EMAIL || c.email,
    password: env.EXAM_TEST_PASSWORD || c.password,
    examId: env.EXAM_TEST_EXAM_ID || c.examId || null,
    academicYearId: c.academicYearId || null,
    writeExamId: env.EXAM_TEST_WRITE_EXAM_ID || c.writeExamId || null,
    teacherEmail: c.teacherEmail, teacherPassword: c.teacherPassword, teacherForeignExamId: c.teacherForeignExamId,
    studentEmail: c.studentEmail, studentPassword: c.studentPassword,
    parentEmail: c.parentEmail, parentPassword: c.parentPassword,
    slowMs: c.slowMs || 1500, verySlowMs: c.verySlowMs || 5000, timeoutMs: c.timeoutMs || 60000,
    delayMs: c.delayMs ?? 40, maxStudents: c.maxStudents || 3,
    write: flag("--write"),
    screens: flag("--screens"), headed: flag("--headed"),
    cdp: flag("--browser") || !!c.useMyBrowser, cdpUrl: c.cdpUrl || "http://localhost:9222",
    token: opt("token") || env.EXAM_TEST_TOKEN || c.token || null,
    frontendUrl: (env.EXAM_TEST_FRONTEND_URL || c.frontendUrl || "http://localhost:5173").replace(/\/+$/, ""),
    pageTimeoutMs: c.pageTimeoutMs || 30000, slowPageMs: c.slowPageMs || 4000,
  };
}

const tty = process.stdout.isTTY && !flag("--no-color");
const C = (code) => (s) => (tty ? `\x1b[${code}m${s}\x1b[0m` : s);
const red = C("31"), yellow = C("33"), cyan = C("36"), green = C("32"), dim = C("2"), bold = C("1");
const SEV_ORDER = { ERROR: 0, WARN: 1, INFO: 2 };
const CAT_ORDER = ["BROKEN", "SECURITY", "CORRECTNESS", "DATA", "PERFORMANCE", "DUPLICATE", "UNUSED", "MAINTAINABILITY", "CLEANUP", "OTHER"];
const PHASE = (i) => (i.severity === "ERROR" ? 1 : ["SECURITY", "CORRECTNESS", "BROKEN", "DATA"].includes(i.category) ? 2 : i.category === "PERFORMANCE" ? 3 : ["DUPLICATE", "UNUSED"].includes(i.category) ? 4 : 5);
const PHASE_NAME = { 1: "Phase 1 – Broken / wrong results (fix first)", 2: "Phase 2 – Security & correctness warnings", 3: "Phase 3 – Performance", 4: "Phase 4 – Duplicate & unused code (cleanup)", 5: "Phase 5 – Maintainability / small cleanup" };

function sortIssues(list) {
  return list.sort((a, b) => SEV_ORDER[a.severity] - SEV_ORDER[b.severity] || CAT_ORDER.indexOf(a.category) - CAT_ORDER.indexOf(b.category) || String(a.file).localeCompare(String(b.file)) || (a.line || 0) - (b.line || 0));
}

function printConsole(report, shown) {
  const sevColor = { ERROR: red, WARN: yellow, INFO: cyan };
  let lastCat = null;
  for (const i of shown) {
    if (i.category !== lastCat) { console.log("\n" + bold(`━━ ${i.category} ━━`)); lastCat = i.category; }
    console.log(`${sevColor[i.severity](`[${i.severity}]`)} ${i.title}`);
    console.log(`   ${bold("at")} ${i.file}:${i.line}`);
    if (i.detail) for (const l of String(i.detail).split("\n")) console.log(dim(`   ${l}`));
    if (i.fix) console.log(green(`   Fix: ${i.fix}`));
  }
  if (report.pages.length) {
    console.log("\n" + bold("━━ PAGES ━━"));
    for (const p of report.pages) {
      const col = p.status === "OK" ? green : p.status === "SLOW" ? yellow : p.status === "BROKEN" ? red : dim;
      console.log(`${col(p.status.padEnd(7))} ${p.route}  ${dim(p.file)}`);
      for (const c of p.calls.filter((c) => !/^2\d\d/.test(c.result))) console.log(dim(`          ${c.call} → ${c.result}  (${c.at})`));
    }
  }
}

function toMarkdown(report, all, started) {
  const count = (s) => all.filter((i) => i.severity === s).length;
  const esc = (s) => String(s ?? "").replace(/\|/g, "\\|").replace(/\n/g, "<br>");
  const L = [];
  L.push(`# Exam module test report`, "", `Run: ${started.toLocaleString("en-IN", { timeZone: "Asia/Kolkata" })} IST · ${report.meta.files || 0} files · ${report.meta.routes || 0} endpoints${report.meta.exam ? ` · exam tested: ${report.meta.exam}` : ""}`, "");
  L.push(`**${count("ERROR")} errors · ${count("WARN")} warnings · ${count("INFO")} info · ${report.passed.length} checks passed · ${report.skipped.length} skipped**`, "");
  const byCat = {};
  for (const i of all) byCat[i.category] = byCat[i.category] || { ERROR: 0, WARN: 0, INFO: 0 }, byCat[i.category][i.severity]++;
  L.push("| Category | Errors | Warnings | Info |", "|---|---|---|---|");
  for (const c of CAT_ORDER) if (byCat[c]) L.push(`| ${c} | ${byCat[c].ERROR} | ${byCat[c].WARN} | ${byCat[c].INFO} |`);
  L.push("");
  if (report.pages.length) {
    L.push("## Pages", "", "| Status | Page | File | Problem calls |", "|---|---|---|---|");
    for (const p of report.pages) L.push(`| ${p.status} | \`${p.route}\` | ${p.file} | ${esc(p.calls.filter((c) => !/^2\d\d/.test(c.result) && c.result !== "write (not called)").map((c) => `${c.call} → ${c.result} (${c.at})`).join("\n"))} |`);
    L.push("");
  }
  for (let ph = 1; ph <= 5; ph++) {
    const list = all.filter((i) => PHASE(i) === ph);
    if (!list.length) continue;
    L.push(`## ${PHASE_NAME[ph]} (${list.length})`, "", "| # | Sev | Category | Problem | File:line | Fix |", "|---|---|---|---|---|---|");
    list.forEach((i, n) => L.push(`| ${n + 1} | ${i.severity} | ${i.category} | **${esc(i.title)}**${i.detail ? "<br>" + esc(i.detail) : ""} | \`${i.file}:${i.line}\` | ${esc(i.fix)} |`));
    L.push("");
  }
  if (report.screens && report.screens.length) {
    L.push("## Page screenshots", "", "| Status | Page | Load | Screenshot |", "|---|---|---|---|");
    for (const s of report.screens) L.push(`| ${s.status} | \`${s.route}\` | ${s.ms} ms | [${s.shot.split("/").pop()}](${s.shot.replace(/^reports\//, "")}) |`);
    L.push("");
  }
  if (report.timings.length) {
    L.push("## Slowest API calls", "", "| ms | status | call |", "|---|---|---|");
    [...report.timings].sort((a, b) => b.ms - a.ms).slice(0, 15).forEach((t) => L.push(`| ${t.ms} | ${t.status} | ${t.method} ${esc(t.url.split("?")[0])} |`));
    L.push("");
  }
  if (report.skipped.length) { L.push("## Skipped", ""); report.skipped.forEach((s) => L.push(`- ${s.name} — ${s.why}`)); L.push(""); }
  if (report.passed.length) { L.push("## Passed", ""); report.passed.forEach((s) => L.push(`- ✅ ${s.name}${s.detail ? ` (${s.detail})` : ""}`)); }
  return L.join("\n");
}

async function main() {
  const started = new Date();
  const cfg = loadConfig();
  const report = new Report();
  const wantStatic = !flag("--api");
  const wantApi = !flag("--static");
  const log = (m) => console.log(dim("• " + m));
  console.log(bold("Exam module tester") + dim(`  (repo: ${ROOT})`));

  if (wantStatic) {
    const { runStatic } = require("./lib/static-checks.cjs");
    runStatic(report, log);
  }
  if (wantApi && cfg.cdp && !cfg.token) {
    const { tokenFromBrowser } = require("./lib/screens.cjs");
    const t = await tokenFromBrowser(cfg);
    if (t.token) { cfg.token = t.token; log("Took login from your Chrome"); }
    else console.log(yellow("! " + t.error));
  }
  if (wantApi) {
    if (!cfg.token && (!cfg.email || !cfg.password)) {
      report.skip("Live API test", "no login — use --browser (your logged-in Chrome), --token=..., or email/password in config.local.json");
      console.log(yellow("! Live API test skipped: no login. Easiest: npm run test:exam:browser (see README)"));
    } else {
      const { runApi } = require("./lib/api-checks.cjs");
      try { await runApi(report, cfg, log); }
      catch (e) { report.add({ severity: "ERROR", category: "OTHER", rule: "tester-crash", title: "Tester crashed during API test", file: "backend/tests/exam-tester/lib/api-checks.cjs", line: 1, detail: String(e && e.stack || e).slice(0, 600), fix: "Send this message to fix the tester." }); }
      if (cfg.screens) {
        const { runScreens } = require("./lib/screens.cjs");
        try { await runScreens(report, cfg, log); } catch (e) { report.add({ severity: "ERROR", category: "OTHER", rule: "tester-crash", title: "Tester crashed while taking screenshots", file: "backend/tests/exam-tester/lib/screens.cjs", line: 1, detail: String(e && e.stack || e).slice(0, 600), fix: "Is the frontend running at frontendUrl? Send this message if it still fails." }); }
      } else report.skip("Page screenshots", "run with --screens (npm run test:exam:screens)");
    }
  }

  const all = sortIssues(report.issues);
  const only = (opt("only") || "").toUpperCase().split(",").filter(Boolean);
  const min = SEV_ORDER[(opt("min") || "INFO").toUpperCase()] ?? 2;
  const shown = all.filter((i) => (!only.length || only.includes(i.category)) && SEV_ORDER[i.severity] <= min);
  printConsole(report, shown);

  const dir = path.join(__dirname, "reports");
  fs.mkdirSync(dir, { recursive: true });
  const md = toMarkdown(report, all, started);
  fs.writeFileSync(path.join(dir, "latest.md"), md);
  fs.writeFileSync(path.join(dir, "latest.json"), JSON.stringify({ startedAt: started.toISOString(), meta: report.meta, issues: all, pages: report.pages, passed: report.passed, skipped: report.skipped, timings: report.timings }, null, 2));

  const n = (s) => all.filter((i) => i.severity === s).length;
  console.log("\n" + bold("Summary: ") + red(`${n("ERROR")} errors`) + " · " + yellow(`${n("WARN")} warnings`) + " · " + cyan(`${n("INFO")} info`) + " · " + green(`${report.passed.length} passed`) + dim(` · ${report.skipped.length} skipped`));
  console.log(dim(`Full report: ${rel(path.join(dir, "latest.md"))}  (shown here: ${shown.length}; use --min=WARN to hide info)`));
  process.exitCode = n("ERROR") ? 1 : 0;
}

main().catch((e) => { console.error(e); process.exit(2); });
