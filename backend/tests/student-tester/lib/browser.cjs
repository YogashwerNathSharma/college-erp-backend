"use strict";
// Opens every student page in Chrome as DESKTOP, MOBILE and PRINT, clicks the buttons,
// and tells you what is wrong, where (file:line) and how to fix it.
// SAFE: every write request (POST/PUT/PATCH/DELETE) is blocked and answered with a fake OK.
const fs = require("fs");
const path = require("path");
const { ROOT, rel, sleep, findInSource } = require("./util.cjs");
const { isPortal, reportsDir } = require("./scope.cjs");

const DESKTOP = { width: 1366, height: 768, deviceScaleFactor: 1, isMobile: false, hasTouch: false };
const MOBILE = { width: 390, height: 844, deviceScaleFactor: 1, isMobile: true, hasTouch: true };
const PRINT = { width: 794, height: 1123, deviceScaleFactor: 1, isMobile: false, hasTouch: false };
const MOBILE_UA = "Mozilla/5.0 (iPhone; CPU iPhone OS 16_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/16.0 Mobile/15E148 Safari/604.1";

const SKIP_CLICK = /log\s?out|sign\s?out|delete|remove|permanent|clear all|reset|deactivate|suspend|trash|empty bin|\bpay\b|collect|send sms|send whatsapp|send email|broadcast/i;
const ERR_TOAST = /fail|error|invalid|not found|unable|denied|forbidden|unauthori[sz]ed|something went wrong|try again/i;

function findChrome(cfg) {
  const c = [cfg.chromePath, process.env.CHROME_PATH,
    "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
    "C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe",
    path.join(process.env.LOCALAPPDATA || "", "Google\\Chrome\\Application\\chrome.exe"),
    "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe",
    "C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe",
    "/usr/bin/google-chrome", "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"].filter(Boolean);
  return c.find((p) => { try { return fs.existsSync(p); } catch { return false; } });
}

const slug = (s) => (s.replace(/^\//, "").replace(/[^\w]+/g, "-").replace(/^-|-$/g, "") || "home").slice(0, 60);
const UUID = /[0-9a-f]{24}/g;
const segs = (p) => p.split("/").filter(Boolean);

// real URL of an API call -> "file:line" of the page code that makes it
function codeOfApi(report, method, urlStr) {
  let p;
  try { p = new URL(urlStr).pathname; } catch { p = urlStr; }
  const a = segs(p.replace(UUID, ":p"));
  const hit = report.apiCalls.find((c) => {
    if (c.method !== method) return false;
    const b = segs(c.url);
    return a.length === b.length && a.every((s, i) => s === ":p" || b[i] === ":p" || s === b[i]);
  });
  return hit ? { file: hit.file, line: hit.line } : null;
}

// console message location -> frontend source file:line (dev server only)
function codeOfLocation(loc, fallback) {
  const u = String((loc && loc.url) || "");
  const m = u.match(/\/(src\/[^?#]+)/);
  if (m) return { file: "frontend/" + m[1], line: loc.lineNumber || 1 };
  return fallback;
}

async function setupPage(browser, cfg, report, auth, state) {
  const page = await browser.newPage();
  page.setDefaultTimeout(cfg.pageTimeoutMs);
  await page.evaluateOnNewDocument((t, u, tn) => {
    try {
      if (t) localStorage.setItem("token", t);
      if (u) localStorage.setItem("user", u);
      if (tn) localStorage.setItem("tenant", tn);
      window.print = () => { window.__printCalled = (window.__printCalled || 0) + 1; };
    } catch (e) { /* ignore */ }
  }, auth.token || "", auth.user ? JSON.stringify(auth.user) : "", auth.tenant ? JSON.stringify(auth.tenant) : "");

  await page.setRequestInterception(true);
  page.on("request", (req) => {
    const m = req.method();
    const url = req.url();
    const isApi = /\/api\//.test(url);
    if (isApi && !["GET", "HEAD", "OPTIONS"].includes(m) && !/refresh-token/.test(url)) {
      state.blocked.push({ method: m, url, at: Date.now() });
      return req.respond({ status: 200, contentType: "application/json", headers: { "access-control-allow-origin": req.headers().origin || "*", "access-control-allow-credentials": "true" }, body: JSON.stringify({ success: true, message: "blocked by tester (read-only)", data: {} }) }).catch(() => {});
    }
    if (isApi) req.__t0 = Date.now();
    req.continue().catch(() => {});
  });
  page.on("response", (res) => {
    const url = res.url();
    if (!/\/api\//.test(url)) return;
    const st = res.status();
    const req = res.request();
    state.apis.push({ method: req.method(), url, status: st, ms: req.__t0 ? Date.now() - req.__t0 : 0 });
  });
  page.on("requestfailed", (req) => {
    const url = req.url();
    const why = req.failure() && req.failure().errorText;
    if (/ERR_ABORTED|net::ERR_FAILED/.test(String(why)) && !/\/api\//.test(url)) return;
    if (/\/api\//.test(url)) state.apis.push({ method: req.method(), url, status: 0, ms: 0, why });
    else if (/\.(png|jpe?g|svg|webp|gif|woff2?|css|js)(\?|$)/i.test(url)) state.assets.push({ url, why });
  });
  page.on("console", (msg) => {
    if (msg.type() !== "error") return;
    const t = msg.text();
    if (/favicon|Failed to load resource|DevTools|\[vite\]|ERR_BLOCKED_BY_CLIENT|Download the React DevTools/i.test(t)) return;
    state.console.push({ text: t.slice(0, 260), loc: msg.location() });
  });
  page.on("pageerror", (e) => state.crashes.push({ text: String((e && e.message) || e).slice(0, 260), stack: String((e && e.stack) || "").slice(0, 400) }));
  return page;
}

const newState = () => ({ apis: [], console: [], crashes: [], assets: [], blocked: [] });

async function settle(page, cfg) {
  await page.waitForNetworkIdle({ idleTime: 700, timeout: cfg.pageTimeoutMs }).catch(() => {});
  await sleep(300);
}

// ---------- in-page analysis ----------
async function analyse(page, kind) {
  return page.evaluate((kind) => {
    const vis = (el) => { const r = el.getBoundingClientRect(); const s = getComputedStyle(el); return r.width > 0 && r.height > 0 && s.visibility !== "hidden" && s.display !== "none" && s.opacity !== "0"; };
    const desc = (el) => { const c = (typeof el.className === "string" ? el.className : "").trim().split(/\s+/).slice(0, 3).join("."); return `<${el.tagName.toLowerCase()}${c ? "." + c : ""}> "${(el.innerText || el.alt || el.title || "").trim().replace(/\s+/g, " ").slice(0, 40)}"`; };
    const lum = (rgb) => { const m = String(rgb).match(/[\d.]+/g); if (!m) return 1; const [r, g, b] = m.map(Number).map((v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
    const out = { text: (document.body.innerText || "").trim(), vw: window.innerWidth, sw: document.documentElement.scrollWidth, sh: document.documentElement.scrollHeight };
    out.title = document.title;
    out.path = location.pathname + location.search;
    out.errorBoundary = /something went wrong|application error|error boundary|unexpected error|cannot read prop|is not a function|chunk.*failed|failed to fetch dynamically/i.test(out.text.slice(0, 3000));
    out.stillLoading = /^\s*(loading|please wait)[.…\s]*$/im.test(out.text) || !!document.querySelector(".animate-spin");
    out.brokenImgs = [...document.images].filter((i) => vis(i) && i.complete && i.naturalWidth === 0 && i.src && !i.src.startsWith("data:")).map((i) => i.src.slice(0, 120)).slice(0, 5);

    // horizontal overflow
    out.overflow = [];
    if (out.sw > out.vw + 1) {
      for (const el of document.querySelectorAll("body *")) {
        if (out.overflow.length >= 6) break;
        const r = el.getBoundingClientRect();
        if (r.width > 0 && r.right > out.vw + 1 && vis(el)) {
          let p = el.parentElement, inScroll = false;
          while (p && p !== document.body) { const o = getComputedStyle(p).overflowX; if (o === "auto" || o === "scroll" || o === "hidden") { inScroll = true; break; } p = p.parentElement; }
          if (!inScroll) out.overflow.push({ el: desc(el), right: Math.round(r.right), width: Math.round(r.width) });
        }
      }
    }
    // tables wider than screen without a scroll box
    out.wideTables = [...document.querySelectorAll("table")].filter(vis).map((t) => {
      const r = t.getBoundingClientRect(); let p = t.parentElement, inScroll = false;
      while (p && p !== document.body) { const o = getComputedStyle(p).overflowX; if (o === "auto" || o === "scroll") { inScroll = true; break; } p = p.parentElement; }
      return { w: Math.round(r.width), inScroll, cols: (t.rows[0] ? t.rows[0].cells.length : 0), d: desc(t) };
    }).filter((t) => t.w > out.vw && !t.inScroll).slice(0, 3);

    if (kind === "mobile") {
      // tap targets
      out.tiny = [...document.querySelectorAll("button, a[href], input:not([type=hidden]), select, [role=button], [role=tab], textarea")].filter(vis).map((el) => ({ el, r: el.getBoundingClientRect() })).filter((o) => (o.r.width < 32 || o.r.height < 32) && !(o.el.type === "checkbox" || o.el.type === "radio")).map((o) => `${desc(o.el)} ${Math.round(o.r.width)}x${Math.round(o.r.height)}`).slice(0, 8);
      out.tinyCount = out.tiny.length;
      // small text
      let small = 0; const smallEx = [];
      for (const el of document.querySelectorAll("body *")) {
        if (!el.childNodes.length) continue;
        const own = [...el.childNodes].filter((n) => n.nodeType === 3 && n.textContent.trim().length > 2).length;
        if (!own || !vis(el)) continue;
        const fs = parseFloat(getComputedStyle(el).fontSize);
        if (fs < 11) { small++; if (smallEx.length < 3) smallEx.push(`${desc(el)} ${fs}px`); }
      }
      out.smallText = small; out.smallEx = smallEx;
      out.hasViewportMeta = !!document.querySelector('meta[name=viewport]');
      // sticky / fixed bars eating the screen
      let fixedH = 0;
      for (const el of document.querySelectorAll("body *")) { const s = getComputedStyle(el); if ((s.position === "fixed" || s.position === "sticky") && vis(el)) { const r = el.getBoundingClientRect(); /* only bars really on screen and bar-shaped (not the slide-in sidebar or full-page overlays) */ if (r.width > window.innerWidth * 0.6 && r.height < 200 && r.bottom > 0 && r.top < window.innerHeight) fixedH += r.height; } }
      out.fixedBars = Math.round(fixedH);
    }

    if (kind === "print") {
      const sel = "aside, nav, header, [class*=sidebar i], [class*=navbar i], [class*=topbar i]";
      out.chrome = [...document.querySelectorAll(sel)].filter(vis).map(desc).slice(0, 4);
      out.buttons = [...document.querySelectorAll("button, select, input:not([type=hidden]):not([type=checkbox]), [role=tab]")].filter(vis).length;
      out.fixedEls = [...document.querySelectorAll("body *")].filter((e) => getComputedStyle(e).position === "fixed" && vis(e)).map(desc).slice(0, 3);
      const bg = getComputedStyle(document.body).backgroundColor, htmlBg = getComputedStyle(document.documentElement).backgroundColor;
      out.bgLum = lum(bg === "rgba(0, 0, 0, 0)" ? htmlBg : bg);
      let light = 0, n = 0;
      for (const el of document.querySelectorAll("body *")) {
        const own = [...el.childNodes].filter((x) => x.nodeType === 3 && x.textContent.trim().length > 1).length;
        if (!own || !vis(el)) continue;
        n++; if (lum(getComputedStyle(el).color) > 0.7) light++;
        if (n >= 400) break;
      }
      out.lightTextPct = n ? Math.round((light / n) * 100) : 0;
      out.approxPages = Math.max(1, Math.ceil(out.sh / 1060));
    }
    return out;
  }, kind);
}

function errTexts(page) {
  return page.evaluate((re) => {
    const r = new RegExp(re, "i");
    return [...document.querySelectorAll('[role="status"], [role="alert"], [class*="toast" i], [class*="Toastify"]')].map((e) => (e.innerText || "").trim()).filter((t) => t && t.length < 200 && r.test(t));
  }, ERR_TOAST.source).catch(() => []);
}

// ---------- one page, one viewport ----------
async function visit(browser, cfg, report, auth, route, url, vp, outDir, tag) {
  const state = newState();
  const page = await setupPage(browser, cfg, report, auth, state);
  const fileRef = { file: route.file || "frontend/src/App.tsx", line: 1 };
  const res = { tag, ok: true, ms: 0, shot: "", issues: 0, state };
  const add = (i) => { res.issues++; report.add({ page: route.path, viewport: tag, shot: res.shot, ...i }); };
  try {
    await page.setViewport(vp);
    if (tag === "mobile") await page.setUserAgent(MOBILE_UA);
    const t0 = Date.now();
    const resp = await page.goto(url, { waitUntil: "domcontentloaded", timeout: cfg.pageTimeoutMs }).catch((e) => ({ _err: e }));
    if (resp && resp._err) {
      res.ok = false;
      report.add({ severity: "ERROR", category: "BROKEN", page: route.path, viewport: tag, title: "Page did not load (" + String(resp._err.message).slice(0, 80) + ")", file: fileRef.file, line: 1, fix: "Is the frontend running at frontendUrl?" });
      await page.close().catch(() => {}); return res;
    }
    await settle(page, cfg);
    res.ms = Date.now() - t0;

    const kind = tag === "mobile" ? "mobile" : "desktop";
    const a = await analyse(page, kind);
    res.a = a;
    const shotFile = path.join(outDir, `${slug(route.path)}-${tag}.png`);
    await page.screenshot({ path: shotFile, fullPage: true, captureBeyondViewport: false }).catch(() => page.screenshot({ path: shotFile }).catch(() => {}));
    res.shot = "screenshots/" + path.basename(shotFile);

    // sent back to login?
    if (/^\/login|^\/$/.test(new URL(page.url()).pathname) && !/login/.test(route.path) && route.path !== "/") {
      res.ok = false;
      add({ severity: "ERROR", category: "AUTH", title: `Sent back to login (${new URL(page.url()).pathname}) - session / role not accepted`, file: fileRef.file, line: 1, fix: "Login user may not have access to this page (role), or token invalid." });
    }
    if (a.errorBoundary) { res.ok = false; add({ severity: "ERROR", category: "BROKEN", title: "Page shows an error message / crashed", detail: a.text.slice(0, 200).replace(/\n+/g, " | "), file: fileRef.file, line: 1, fix: "Open this page in Chrome with F12 -> Console and fix the first red error." }); }
    else if (a.text.length < 25) { res.ok = false; add({ severity: "ERROR", category: "BROKEN", title: "Blank page (nothing rendered)", file: fileRef.file, line: 1, fix: "A crash on load - see console errors listed for this page." }); }
    if (a.stillLoading && res.ms > 2000) add({ severity: "WARN", category: "PERFORMANCE", title: "Spinner / 'Loading' still showing after the page settled", file: fileRef.file, line: 1, fix: "A request never finishes, or loading state is not reset in finally{}." });
    for (const src of a.brokenImgs || []) add({ severity: "WARN", category: "BROKEN", title: "Image does not load: " + src, file: fileRef.file, line: 1, fix: "Fix the image URL / upload path." });
    for (const x of state.assets.slice(0, 5)) add({ severity: "WARN", category: "BROKEN", title: "File failed to load: " + x.url.slice(0, 100), file: fileRef.file, line: 1 });

    // console + crashes + API
    for (const c of state.crashes) { res.ok = false; add({ severity: "ERROR", category: "BROKEN", title: "JavaScript crash: " + c.text, detail: c.stack, ...codeOfLocation(null, fileRef) }); }
    for (const c of state.console.slice(0, 6)) add({ severity: "WARN", category: "CONSOLE", title: "Console error: " + c.text, ...codeOfLocation(c.loc, fileRef), fix: "Fix this error in the browser console (F12)." });
    for (const x of state.apis) {
      const where = codeOfApi(report, x.method, x.url) || fileRef;
      const short = x.url.replace(/^https?:\/\/[^/]+/, "").split("?")[0];
      if (x.status === 0) add({ severity: "ERROR", category: "API", title: `${x.method} ${short} - request failed (${x.why || "network"})`, ...where, fix: "Backend not reachable or CORS blocked." });
      else if (x.status >= 500) add({ severity: "ERROR", category: "API", title: `${x.method} ${short} -> ${x.status}`, ...where, fix: "Backend error - see backend log." });
      else if (x.status === 404) add({ severity: "ERROR", category: "API", title: `${x.method} ${short} -> 404 route not found`, ...where, fix: "Page calls a URL that does not exist." });
      else if (x.status === 401 || x.status === 403) add({ severity: "WARN", category: "API", title: `${x.method} ${short} -> ${x.status} (not allowed)`, ...where });
      else if (x.status >= 400) add({ severity: "WARN", category: "API", title: `${x.method} ${short} -> ${x.status}`, ...where });
      else if (x.ms > (cfg.verySlowMs || 5000)) add({ severity: "WARN", category: "PERFORMANCE", title: `Slow API ${x.ms} ms: ${x.method} ${short}`, ...where, fix: "Pagination / select fields / index." });
    }
    if (res.ms > (cfg.slowPageMs || 4000)) add({ severity: "WARN", category: "PERFORMANCE", title: `Page took ${(res.ms / 1000).toFixed(1)}s to load`, file: fileRef.file, line: 1 });

    // layout
    if (a.overflow && a.overflow.length) {
      const first = a.overflow[0];
      const src = findInSource((first.el.match(/"([^"]{3,})"/) || [])[1], route.file) || fileRef;
      add({ severity: tag === "mobile" ? "ERROR" : "WARN", category: tag === "mobile" ? "MOBILE" : "LAYOUT", title: `Page is wider than the screen (${a.sw}px content in a ${a.vw}px window) - sideways scrolling`, detail: a.overflow.map((o) => `${o.el} reaches ${o.right}px`).join("\n"), ...src, fix: "Make that element w-full / max-w-full, add flex-wrap, or put it in overflow-x-auto." });
    }
    for (const t of a.wideTables || []) add({ severity: tag === "mobile" ? "ERROR" : "WARN", category: tag === "mobile" ? "MOBILE" : "LAYOUT", title: `Table (${t.cols} columns, ${t.w}px) is wider than screen and not scrollable`, ...fileRef, fix: 'Wrap the <table> in <div className="overflow-x-auto">.' });
    if (tag === "mobile") {
      if (a.hasViewportMeta === false) add({ severity: "ERROR", category: "MOBILE", title: "No <meta name=viewport> - page renders zoomed-out on phones", file: "frontend/index.html", line: 1, fix: 'Add <meta name="viewport" content="width=device-width, initial-scale=1">.' });
      if (a.tinyCount >= 4) add({ severity: "WARN", category: "MOBILE", title: `${a.tinyCount}+ tap targets smaller than 32px (hard to press with a finger)`, detail: a.tiny.join("\n"), ...(findInSource((a.tiny[0].match(/"([^"]{3,})"/) || [])[1], route.file) || fileRef), fix: "Give buttons min 36-44px height/width (p-2, h-10)." });
      if (a.smallText > 6) add({ severity: "INFO", category: "MOBILE", title: `${a.smallText} text pieces are under 11px - hard to read on a phone`, detail: (a.smallEx || []).join("\n"), ...fileRef, fix: "Use text-xs (12px) or larger for readable content." });
      if (a.fixedBars > 160) add({ severity: "WARN", category: "MOBILE", title: `Fixed / sticky bars use ${a.fixedBars}px of the 844px screen height`, ...fileRef, fix: "Shrink or un-stick headers on small screens." });
    }
    if (tag === "desktop") res.links = await page.evaluate(() => [...new Set([...document.querySelectorAll("a[href^='/']")].map((a) => a.getAttribute("href").split("?")[0]))].slice(0, 80)).catch(() => []);

    // ---------- click every safe button ----------
    if ((tag === "desktop" || cfg.clickMobile) && cfg.maxClicks > 0) await clickAll(page, cfg, report, route, url, tag, state, fileRef, res, outDir);

    // ---------- print ----------
    if (tag === "desktop" && !cfg.noPrint) await printCheck(page, cfg, report, route, outDir, fileRef, res);
  } catch (e) {
    res.ok = false;
    report.add({ severity: "ERROR", category: "OTHER", page: route.path, viewport: tag, title: "Tester error on this page: " + String(e.message).slice(0, 120), file: fileRef.file, line: 1, detail: String(e.stack || "").slice(0, 300), fix: "Send this message to fix the tester." });
  }
  await page.close().catch(() => {});
  return res;
}

// ---------- click test ----------
async function tagButtons(page) {
  return page.evaluate((skipSrc) => {
    const skip = new RegExp(skipSrc, "i");
    const vis = (el) => { const r = el.getBoundingClientRect(); const s = getComputedStyle(el); return r.width > 0 && r.height > 0 && s.visibility !== "hidden" && s.display !== "none" && !el.disabled && r.bottom > 0; };
    const out = []; const seen = new Set(); let i = 0;
    document.querySelectorAll("[data-qt]").forEach((e) => e.removeAttribute("data-qt"));
    for (const el of document.querySelectorAll('button, [role="tab"], [role="button"], summary, a[href^="/"], [role="menuitem"]')) {
      if (!vis(el)) continue;
      if (el.closest("aside, nav, [class*=sidebar i]")) continue; // menu is tested by visiting routes
      const text = (el.innerText || el.getAttribute("aria-label") || el.title || "").trim().replace(/\s+/g, " ").slice(0, 60);
      if (el.type === "submit" || skip.test(text) || skip.test(el.title || "") || skip.test(el.getAttribute("aria-label") || "")) continue;
      if (el.tagName === "A" && /^\/(login|logout)/.test(el.getAttribute("href"))) continue;
      const key = el.tagName + "|" + text + "|" + (el.getAttribute("href") || "");
      if (seen.has(key)) continue; seen.add(key);
      el.setAttribute("data-qt", String(i));
      out.push({ i: i++, text: text || `(${el.tagName.toLowerCase()} with icon only)`, href: el.getAttribute("href") || "", tag: el.tagName });
    }
    return out;
  }, SKIP_CLICK.source);
}

async function clickAll(page, cfg, report, route, url, tag, state, fileRef, res, outDir) {
  let list = await tagButtons(page);
  res.buttons = list.length;
  const todo = list.slice(0, cfg.maxClicks);
  res.clicked = 0;
  for (const b of todo) {
    const h = await page.$(`[data-qt="${b.i}"]`);
    if (!h) continue;
    const before = { api: state.apis.length, con: state.console.length, crash: state.crashes.length, blocked: state.blocked.length };
    const toastBefore = await errTexts(page);
    const urlBefore = page.url();
    try { await h.evaluate((el) => el.scrollIntoView({ block: "center" })); await h.click({ delay: 20 }); } catch { continue; }
    res.clicked++;
    await sleep(750);
    await page.waitForNetworkIdle({ idleTime: 400, timeout: 6000 }).catch(() => {});
    const src = findInSource(b.text, route.file) || fileRef;
    const label = `Clicking "${b.text}"`;
    const apis = state.apis.slice(before.api);
    for (const x of apis) {
      const short = x.url.replace(/^https?:\/\/[^/]+/, "").split("?")[0];
      const where = codeOfApi(report, x.method, x.url) || src;
      if (x.status === 0 || x.status >= 500 || x.status === 404) report.add({ severity: "ERROR", category: "CLICK", page: route.path, viewport: tag, title: `${label} -> ${x.method} ${short} failed (${x.status || x.why})`, ...where, shot: res.shot, fix: "Fix the API this button calls." });
      else if (x.status >= 400 && x.status !== 401) report.add({ severity: "WARN", category: "CLICK", page: route.path, viewport: tag, title: `${label} -> ${x.method} ${short} returned ${x.status}`, ...where, shot: res.shot });
    }
    for (const c of state.crashes.slice(before.crash)) report.add({ severity: "ERROR", category: "CLICK", page: route.path, viewport: tag, title: `${label} -> JavaScript crash: ${c.text}`, ...src, detail: c.stack, shot: res.shot, fix: "Fix the handler of this button." });
    for (const c of state.console.slice(before.con).slice(0, 3)) report.add({ severity: "WARN", category: "CLICK", page: route.path, viewport: tag, title: `${label} -> console error: ${c.text}`, ...codeOfLocation(c.loc, src), shot: res.shot });
    const newToasts = (await errTexts(page)).filter((t) => !toastBefore.includes(t));
    for (const t of newToasts.slice(0, 2)) report.add({ severity: "WARN", category: "CLICK", page: route.path, viewport: tag, title: `${label} -> error message shown: "${t.slice(0, 100)}"`, ...src, shot: res.shot });
    if (state.blocked.length > before.blocked) {
      const w = state.blocked.slice(before.blocked)[0];
      report.blocked.push({ page: route.path, button: b.text, call: `${w.method} ${w.url.replace(/^https?:\/\/[^/]+/, "").split("?")[0]}` });
    }
    // popup / dialog checks (mobile friendliness of modals)
    const dlg = await page.evaluate(() => {
      const d = document.querySelector('[role="dialog"], [class*="modal" i][class*="fixed" i], .fixed.inset-0');
      if (!d) return null;
      const inner = d.querySelector("[class*=rounded], [class*=bg-white], [class*=bg-gray], div > div") || d;
      const r = inner.getBoundingClientRect();
      return { w: Math.round(r.width), h: Math.round(r.height), vw: innerWidth, vh: innerHeight, scrolls: getComputedStyle(inner).overflowY === "auto" || getComputedStyle(d).overflowY === "auto" || getComputedStyle(inner).overflowY === "scroll" };
    }).catch(() => null);
    if (dlg && tag === "mobile" && (dlg.w > dlg.vw + 1 || (dlg.h > dlg.vh && !dlg.scrolls)))
      report.add({ severity: "ERROR", category: "MOBILE", page: route.path, viewport: tag, title: `${label} opens a popup that does not fit the phone (${dlg.w}x${dlg.h} in ${dlg.vw}x${dlg.vh}) and cannot scroll`, ...src, shot: res.shot, fix: "Add max-h-[90vh] overflow-y-auto and w-full max-w-lg to the popup." });
    if (dlg) { await page.keyboard.press("Escape").catch(() => {}); await sleep(200); }
    // navigated away? record and come back
    const now = page.url();
    if (new URL(now).pathname !== new URL(urlBefore).pathname) {
      (res.nav = res.nav || []).push(`${b.text} -> ${new URL(now).pathname}`);
      await page.goto(url, { waitUntil: "domcontentloaded", timeout: cfg.pageTimeoutMs }).catch(() => {});
      await settle(page, cfg);
      await tagButtons(page);
    }
  }
}

// ---------- print ----------
async function printCheck(page, cfg, report, route, outDir, fileRef, res) {
  const tag = "print";
  const add = (i) => report.add({ page: route.path, viewport: tag, ...i });
  try {
    await page.setViewport(PRINT);
    await page.emulateMediaType("print");
    await sleep(500);
    const a = await analyse(page, "print");
    const shot = path.join(outDir, `${slug(route.path)}-print.png`);
    await page.screenshot({ path: shot, fullPage: true }).catch(() => {});
    res.printShot = "screenshots/" + path.basename(shot);
    res.print = { chrome: a.chrome, buttons: a.buttons, pages: a.approxPages, bgLum: a.bgLum, lightTextPct: a.lightTextPct, overflow: a.sw > 796 };
    // real PDF page count (headless only)
    if (!cfg.cdp) {
      try {
        const pdf = await page.pdf({ format: "A4", printBackground: false, margin: { top: "10mm", bottom: "10mm", left: "8mm", right: "8mm" } });
        const n = (pdf.toString("latin1").match(/\/Type\s*\/Page[^s]/g) || []).length;
        res.print.pdfPages = n;
        fs.mkdirSync(path.join(outDir, "..", "pdf"), { recursive: true });
        fs.writeFileSync(path.join(outDir, "..", "pdf", `${slug(route.path)}.pdf`), pdf);
        if (n > 25) add({ severity: "WARN", category: "PRINT", title: `Prints on ${n} pages - check that long lists are meant to print all at once`, ...fileRef });
      } catch { /* pdf not available */ }
    }
    const body = (a.text || "").length;
    if (a.chrome && a.chrome.length) add({ severity: "ERROR", category: "PRINT", title: "Sidebar / top bar is visible in print (wastes space, prints menu)", detail: a.chrome.join("\n"), shot: res.printShot, ...fileRef, fix: "Add print:hidden to the sidebar / header / filter bars (or @media print { aside, nav, header { display:none } })." });
    if (a.buttons > 3) add({ severity: "WARN", category: "PRINT", title: `${a.buttons} buttons / dropdowns / inputs are visible in print`, shot: res.printShot, ...fileRef, fix: "Add print:hidden to action buttons and filter controls." });
    if (a.sw > 796) add({ severity: "ERROR", category: "PRINT", title: `Content is ${a.sw}px wide - A4 paper is 794px, so the right part is cut off when printing`, shot: res.printShot, ...fileRef, fix: "Use w-full / table-fixed, smaller font, or landscape (@page { size: A4 landscape })." });
    if (a.bgLum !== undefined && a.bgLum < 0.2) add({ severity: "WARN", category: "PRINT", title: "Dark page background in print - uses a lot of ink and is unreadable on paper", shot: res.printShot, ...fileRef, fix: "In @media print force background:#fff; color:#000 (or print from a separate light window)." });
    if (a.lightTextPct > 30) add({ severity: "INFO", category: "PRINT", title: `${a.lightTextPct}% light text if you press Ctrl+P on this dark screen (the page's own Print buttons use a white window - ignore if those look fine)`, shot: res.printShot, ...fileRef, fix: "Force dark text in print: @media print { * { color:#000 !important; background:transparent !important } }." });
    if (a.fixedEls && a.fixedEls.length) add({ severity: "INFO", category: "PRINT", title: "Fixed / floating elements appear in print: " + a.fixedEls.join("; "), shot: res.printShot, ...fileRef, fix: "print:hidden on floating buttons / chat widgets." });
    void body;
  } catch (e) { res.printErr = String(e.message).slice(0, 100); }
  await page.emulateMediaType("screen").catch(() => {});
}

// click real "Print" buttons (headless only): checks the print window / print call
async function printButtons(browser, cfg, report, auth, route, url, outDir) {
  const state = newState();
  const page = await setupPage(browser, cfg, report, auth, state);
  try {
    await page.setViewport(DESKTOP);
    await page.goto(url, { waitUntil: "domcontentloaded", timeout: cfg.pageTimeoutMs }).catch(() => {});
    await settle(page, cfg);
    const btns = await page.evaluate(() => {
      const out = []; let i = 0;
      for (const el of document.querySelectorAll("button, a, [role=button]")) {
        const t = (el.innerText || el.title || el.getAttribute("aria-label") || "").trim().replace(/\s+/g, " ");
        const r = el.getBoundingClientRect();
        if (/print|pdf/i.test(t) && t.length < 40 && r.width > 0 && !el.disabled && !el.closest("aside,nav")) { el.setAttribute("data-qp", String(i)); out.push({ i: i++, t }); }
      }
      return out;
    });
    for (const b of btns.slice(0, 3)) {
      const h = await page.$(`[data-qp="${b.i}"]`); if (!h) continue;
      const popups = [];
      const onT = async (t) => { if (t.type() === "page") { const p = await t.page().catch(() => null); if (p) popups.push(p); } };
      browser.on("targetcreated", onT);
      const printedBefore = await page.evaluate(() => window.__printCalled || 0);
      await h.click().catch(() => {});
      await sleep(1800);
      browser.off("targetcreated", onT);
      const src = findInSource(b.t, route.file) || { file: route.file, line: 1 };
      const printedAfter = await page.evaluate(() => window.__printCalled || 0).catch(() => 0);
      if (popups.length) {
        const p = popups[0];
        await sleep(600);
        const info = await p.evaluate(() => ({ len: (document.body.innerText || "").trim().length, rows: document.querySelectorAll("tr").length, sw: document.documentElement.scrollWidth, text: (document.body.innerText || "").slice(0, 120) })).catch(() => null);
        if (info) {
          const shot = path.join(outDir, `${slug(route.path)}-printwindow-${b.i}.png`);
          await p.setViewport({ width: 794, height: 1123 }).catch(() => {});
          await p.screenshot({ path: shot, fullPage: true }).catch(() => {});
          report.printWindows.push({ page: route.path, button: b.t, rows: info.rows, shot: "screenshots/" + path.basename(shot) });
          if (info.len < 20) report.add({ severity: "ERROR", category: "PRINT", page: route.path, viewport: "print", title: `"${b.t}" opens an EMPTY print window`, ...src, fix: "Print HTML is built from empty data - generate / select data first or fix the template." });
          else if (info.sw > 800) report.add({ severity: "WARN", category: "PRINT", page: route.path, viewport: "print", title: `"${b.t}" print window is ${info.sw}px wide - cut off on A4`, ...src, shot: "screenshots/" + path.basename(shot), fix: "Use width:100% and table-layout:fixed in the print HTML." });
          else report.pass(`Print window OK: ${route.path} -> "${b.t}"`, `${info.rows} rows`);
        }
        await p.close().catch(() => {});
      } else if (printedAfter > printedBefore) report.pass(`Print button OK: ${route.path} -> "${b.t}"`, "calls window.print()");
      else report.add({ severity: "INFO", category: "PRINT", page: route.path, viewport: "print", title: `"${b.t}" did nothing (no print window, no print call)`, ...src, detail: "Often normal: the report must be generated / a row selected first.", fix: "If the button should work straight away, check its onClick." });
    }
  } catch { /* ignore */ }
  await page.close().catch(() => {});
}

// ---------- main ----------
async function runBrowser(report, cfg, auths, ids, log) {
  let puppeteer;
  try { puppeteer = require("puppeteer-core"); } catch { report.skip("Browser test", "puppeteer-core is not installed (cd backend && npm i puppeteer-core)"); return; }

  let browser, ownBrowser = false;
  if (cfg.cdp) {
    try { browser = await puppeteer.connect({ browserURL: cfg.cdpUrl, defaultViewport: null }); log("Connected to your Chrome at " + cfg.cdpUrl); }
    catch (e) { report.skip("Browser test", `cannot connect to Chrome at ${cfg.cdpUrl} - start it with --remote-debugging-port=9222 (see README)`); return; }
  } else {
    const exe = findChrome(cfg);
    if (!exe) { report.skip("Browser test", "Chrome / Edge not found - set chromePath in config.local.json"); return; }
    browser = await puppeteer.launch({ executablePath: exe, headless: cfg.headed ? false : true, args: ["--no-sandbox", "--disable-gpu", "--disable-dev-shm-usage", "--font-render-hinting=none"] });
    ownBrowser = true; log("Chrome started: " + path.basename(exe));
  }

  const outDir = path.join(reportsDir(), "screenshots");
  fs.mkdirSync(outDir, { recursive: true });
  report.printWindows = report.printWindows || [];

  const routes = (report.meta.studentRoutes || []).filter((r) => !r.path.includes("*"));
  let queue = [];
  for (const r of routes) {
    const portal = isPortal(r.path);
    const auth = (portal ? auths.student : auths.admin) || (cfg.cdp && !portal ? {} : null);
    if (!auth || (!auth.token && !cfg.cdp)) { report.skip(`Page ${r.path}`, portal ? "no student login in config (studentEmail / studentPassword)" : "no admin login"); continue; }
    let p = r.path;
    if (p.includes(":id")) {
      const id = p.startsWith("/admission") ? cfg.admissionId : ids.studentId;
      if (!id) { report.skip(`Page ${r.path}`, "needs a real id - no student found / admissionId not set"); continue; }
      p = p.replace(":id", id);
    }
    if (p.includes(":")) { report.skip(`Page ${r.path}`, "route needs a parameter the tester does not know"); continue; }
    queue.push({ route: r, auth, url: cfg.frontendUrl + p, shownPath: r.path });
  }
  if (cfg.only) queue = queue.filter((q) => cfg.only.some((k) => q.shownPath.includes(k)));
  if (cfg.limit) queue = queue.slice(0, cfg.limit);
  log(`Browser: testing ${queue.length} pages x ${cfg.desktopOnly ? 1 : 2} screens (+ print)`);

  let n = 0;
  for (const q of queue) {
    n++;
    process.stdout.write(`  [${n}/${queue.length}] ${q.shownPath} `);
    const row = { route: q.shownPath, file: q.route.file, url: q.url, desktop: null, mobile: null };
    row.desktop = await visit(browser, cfg, report, q.auth, q.route, q.url, DESKTOP, outDir, "desktop");
    if (!cfg.desktopOnly) row.mobile = await visit(browser, cfg, report, q.auth, q.route, q.url, MOBILE, outDir, "mobile");
    if (!cfg.cdp && !cfg.noPrint && !cfg.noPrintClick) await printButtons(browser, cfg, report, q.auth, q.route, q.url, outDir);
    for (const k of ["desktop", "mobile"]) if (row[k]) { delete row[k].state; delete row[k].a; }
    report.pages.push(row);
    const bad = [row.desktop, row.mobile].filter((x) => x && !x.ok).length;
    const issues = report.issues.filter((i) => i.page === q.shownPath);
    const errs = issues.filter((i) => i.severity === "ERROR").length;
    console.log(bad || errs ? `-> ${errs} errors` : "-> ok");
  }
  report.blockedTotal = report.blocked.length;
  if (ownBrowser) await browser.close().catch(() => {}); else await browser.disconnect().catch(() => {});
  report.pass("Browser test", `${queue.length} pages, desktop + mobile + print`);
}

// read the login token from the user's own Chrome (started with --remote-debugging-port=9222)
async function tokenFromBrowser(cfg) {
  const puppeteer = require("puppeteer-core");
  const browser = await puppeteer.connect({ browserURL: cfg.cdpUrl, defaultViewport: null });
  try {
    const page = await browser.newPage();
    await page.goto(cfg.frontendUrl + "/", { waitUntil: "domcontentloaded", timeout: 20000 }).catch(() => {});
    const t = await page.evaluate(() => localStorage.getItem("token")).catch(() => null);
    await page.close().catch(() => {});
    return t;
  } finally { await browser.disconnect().catch(() => {}); }
}

module.exports = { runBrowser, tokenFromBrowser };
