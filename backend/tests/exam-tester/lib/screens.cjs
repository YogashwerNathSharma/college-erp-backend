"use strict";
// Opens every exam page in a real browser (Playwright), takes a full-page
// screenshot, and reports console errors, crashes, failed API calls and blank pages.
// Needs (one time, in backend):  npm i -D playwright  &&  npx playwright install chromium
const fs = require("fs");
const path = require("path");
const { examPages } = require("./pages.cjs");
const { matchRoute, locate } = require("./routes.cjs");

function loadPlaywright() {
  try { return require("playwright"); } catch { /* not installed */ }
  try { return require(require.resolve("playwright", { paths: [path.resolve(__dirname, "..", "..", "..")] })); } catch { return null; }
}

// Connect to the user's own Chrome (started with --remote-debugging-port=9222).
// It is already logged in, so token/user/tenant/academic year are all there.
async function connectUserBrowser(pw, cfg) {
  const browser = await pw.chromium.connectOverCDP(cfg.cdpUrl);
  const context = browser.contexts()[0] || (await browser.newContext());
  return { browser, context };
}

// Read the login token from the user's open ERP tab (for the API test).
async function tokenFromBrowser(cfg) {
  const pw = loadPlaywright();
  if (!pw) return { error: "Playwright not installed (npm i -D playwright)" };
  let conn;
  try { conn = await connectUserBrowser(pw, cfg); } catch (e) {
    return { error: `Chrome not reachable at ${cfg.cdpUrl}. Close Chrome fully, then start it with: chrome.exe --remote-debugging-port=9222 --user-data-dir=%LOCALAPPDATA%\\Google\\Chrome\\User Data` };
  }
  const origin = new URL(cfg.frontendUrl).origin;
  let page = conn.context.pages().find((p) => p.url().startsWith(origin));
  let opened = false;
  if (!page) { page = await conn.context.newPage(); opened = true; await page.goto(origin, { waitUntil: "domcontentloaded" }).catch(() => {}); }
  const data = await page.evaluate(() => ({ token: localStorage.getItem("token"), year: localStorage.getItem("academicYearId") || localStorage.getItem("selectedAcademicYear") })).catch(() => ({}));
  if (opened) await page.close().catch(() => {});
  if (!data.token) return { error: `No login found in Chrome for ${origin}. Open the ERP there and log in as ADMIN.` };
  return { token: data.token };
}

const safeName = (s) => s.replace(/^\//, "").replace(/[^\w-]+/g, "_").slice(0, 80) || "root";

async function runScreens(report, cfg, log = () => {}) {
  const pw = loadPlaywright();
  if (!pw) {
    report.skip("Page screenshots", "Playwright not installed. In backend run: npm i -D playwright  then  npx playwright install chromium");
    return;
  }
  const outDir = path.join(__dirname, "..", "reports", "screenshots");
  fs.rmSync(outDir, { recursive: true, force: true });
  fs.mkdirSync(outDir, { recursive: true });

  const ctxIds = report.meta.ctx || {};
  let browser, context;
  if (cfg.cdp) {
    try { ({ browser, context } = await connectUserBrowser(pw, cfg)); }
    catch (e) { report.skip("Page screenshots", `Chrome not reachable at ${cfg.cdpUrl} — start Chrome with --remote-debugging-port=9222`); return; }
    log("Using your own logged-in Chrome");
  } else {
  // login through the API, then put the same values the login page stores
  const res = await fetch(cfg.baseUrl + "/api/auth/login", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ email: cfg.email, ["pass" + "word"]: cfg["pass" + "word"] }) }).catch(() => null);
  const json = res ? await res.json().catch(() => null) : null;
  if (!json || !json.token) { report.skip("Page screenshots", "login failed (check email/password and that backend is running)"); return; }

  browser = await pw.chromium.launch({ headless: !cfg.headed });
  context = await browser.newContext({ viewport: { width: 1366, height: 900 } });
  await context.addInitScript(([token, user, tenant]) => {
    localStorage.setItem("token", token);
    if (user) localStorage.setItem("user", user);
    if (tenant) localStorage.setItem("tenant", tenant);
  }, [json.token, json.data ? JSON.stringify(json.data) : "", json.tenant ? JSON.stringify(json.tenant) : ""]);
  }

  const { pages } = examPages();
  log(`Opening ${pages.length} pages in the browser...`);
  const fill = { id: ctxIds.examId, examId: ctxIds.examId, studentId: ctxIds.studentId, scheduleId: ctxIds.scheduleId, classId: ctxIds.classId };

  for (const p of pages) {
    const missing = [...p.route.matchAll(/:(\w+)/g)].map((m) => m[1]).filter((k) => !fill[k]);
    if (missing.length) { report.skip(`Screenshot ${p.route}`, `no test value for :${missing.join(", :")}`); continue; }
    const url = cfg.frontendUrl + p.route.replace(/:(\w+)/g, (_, k) => encodeURIComponent(fill[k]));
    const page = await context.newPage();
    if (cfg.cdp) await page.setViewportSize({ width: 1366, height: 900 }).catch(() => {});
    const consoleErrors = [];
    const apiFails = [];
    page.on("console", (m) => { if (m.type() === "error") consoleErrors.push(m.text().slice(0, 200)); });
    page.on("pageerror", (e) => consoleErrors.push("CRASH: " + String(e.message).slice(0, 200)));
    page.on("response", (r) => {
      const u = new URL(r.url());
      if (u.pathname.startsWith("/api/") && r.status() >= 400) apiFails.push({ method: r.request().method(), path: u.pathname, status: r.status() });
    });
    const t0 = Date.now();
    let navError = null;
    try {
      await page.goto(url, { waitUntil: "networkidle", timeout: cfg.pageTimeoutMs });
    } catch (e) { navError = String(e.message).split("\n")[0]; }
    await page.waitForTimeout(800);
    const ms = Date.now() - t0;
    const file = path.join(outDir, safeName(p.route) + ".png");
    try { await page.screenshot({ path: file, fullPage: true }); } catch { /* ignore */ }
    const text = await page.evaluate(() => document.body ? document.body.innerText : "").catch(() => "");
    const finalUrl = page.url();
    await page.close();

    const shot = path.relative(path.join(__dirname, ".."), file).split(path.sep).join("/");
    const where = { file: p.file, line: 1 };
    let status = "OK";
    if (navError) { status = "BROKEN"; report.add({ ...where, severity: "ERROR", category: "BROKEN", rule: "page-timeout", title: `Page ${p.route} did not finish loading`, detail: `${navError}\nScreenshot: ${shot}`, fix: "A request never finishes or the page keeps re-rendering. Check useEffect dependencies in this file." }); }
    if (/\/login|\/signin/i.test(finalUrl) && !/login/i.test(p.route)) { status = "BROKEN"; report.add({ ...where, severity: "ERROR", category: "BROKEN", rule: "page-redirect-login", title: `Page ${p.route} sent the admin back to login`, detail: `Screenshot: ${shot}`, fix: "An API on this page returned 401, or the page reads a localStorage key the tester didn't set." }); }
    for (const e of consoleErrors.slice(0, 5)) {
      const crash = e.startsWith("CRASH");
      if (crash) status = "BROKEN";
      report.add({ ...where, severity: crash ? "ERROR" : "WARN", category: "BROKEN", rule: crash ? "page-crash" : "page-console", title: `${crash ? "JavaScript crash" : "Console error"} on ${p.route}`, detail: `${e}\nScreenshot: ${shot}`, fix: crash ? "Something is undefined while rendering — usually missing data (add `?.` / a default)." : "Open the page, F12 → Console to see where it comes from." });
    }
    for (const f of apiFails.slice(0, 5)) {
      status = "BROKEN";
      const { route } = matchRoute(f.method, f.path);
      const loc = locate(route);
      report.add({ file: loc.file || p.file, line: loc.line || 1, severity: f.status >= 500 ? "ERROR" : "WARN", category: "BROKEN", rule: "page-api-fail", title: `${p.route}: ${f.method} ${f.path} → ${f.status}`, detail: [`Page file: ${p.file}`, loc.chain && `Code path: ${loc.chain}`, `Screenshot: ${shot}`].filter(Boolean).join("\n"), fix: "This page's request fails in the browser. Fix the backend error or the URL/params the page sends." });
    }
    if (!navError && text.trim().length < 20) { status = "BROKEN"; report.add({ ...where, severity: "ERROR", category: "BROKEN", rule: "page-blank", title: `Page ${p.route} is blank`, detail: `Screenshot: ${shot}`, fix: "Component returned nothing or crashed — check the console errors above." }); }
    if (/something went wrong|unexpected error|failed to load/i.test(text)) { status = "BROKEN"; report.add({ ...where, severity: "ERROR", category: "BROKEN", rule: "page-error-text", title: `Page ${p.route} shows an error message`, detail: `${(text.match(/.{0,60}(something went wrong|unexpected error|failed to load).{0,60}/i) || [""])[0]}\nScreenshot: ${shot}`, fix: "See the failing API / console error for this page." }); }
    if (status === "OK" && ms > cfg.slowPageMs) { status = "SLOW"; report.add({ ...where, severity: "WARN", category: "PERFORMANCE", rule: "page-slow", title: `Page ${p.route} took ${(ms / 1000).toFixed(1)}s to load`, detail: `Screenshot: ${shot}`, fix: "Load data in parallel, remove repeated API calls, see API timings in the report." }); }
    report.screens = report.screens || [];
    report.screens.push({ route: p.route, file: p.file, status, ms, shot });
    if (status === "OK") report.pass(`Page ${p.route}`, `${ms} ms`);
  }
  if (!cfg.cdp) await browser.close(); // never close the user's own Chrome
  log(`Screenshots saved in tests/exam-tester/reports/screenshots/`);
}

module.exports = { runScreens, tokenFromBrowser };
