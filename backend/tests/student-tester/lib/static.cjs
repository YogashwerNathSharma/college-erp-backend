"use strict";
// Static scan of the Student module: every file, every route, every API call.
const fs = require("fs");
const path = require("path");
const { FRONT, BACK, ROOT, rel, walk, lines, text } = require("./util.cjs");
const { parseApp, getModule } = require("./scope.cjs");

const METHODS = ["get", "post", "put", "patch", "delete"];

// ---------- backend route table ----------
function buildRouteTable() {
  const appFile = path.join(BACK, "app.ts");
  const src = fs.readFileSync(appFile, "utf8");
  const imports = {};
  for (const m of src.matchAll(/import\s+(\w+)\s+from\s+["'](\.\/[^"']+)["']/g)) {
    const base = path.resolve(path.dirname(appFile), m[2]);
    for (const ext of [".ts", "/index.ts"]) if (fs.existsSync(base + ext)) { imports[m[1]] = base + ext; break; }
  }
  const table = [];
  const fileRoutes = {};
  const routesOf = (f) => {
    if (fileRoutes[f]) return fileRoutes[f];
    const out = [];
    const t = text(f);
    // whole-file match so routes written over several lines  router.post(\n "/me/photo", ...  are found too
    const re = /\b(?:router|r)\.(get|post|put|patch|delete)\(\s*["'`]([^"'`]*)["'`]/g;
    let m;
    while ((m = re.exec(t))) out.push({ method: m[1], sub: m[2], line: t.slice(0, m.index).split("\n").length });
    return (fileRoutes[f] = out);
  };
  // A router can mount smaller routers (router.use("/heads", feeHeadRoutes)) - follow them too
  const importsOf = (f) => {
    const m = {};
    for (const x of text(f).matchAll(/import\s+(\w+)\s+from\s+["'](\.[^"']+)["']/g)) {
      const b = path.resolve(path.dirname(f), x[2]);
      for (const ext of [".ts", "/index.ts"]) if (fs.existsSync(b + ext)) { m[x[1]] = b + ext; break; }
    }
    return m;
  };
  const expand = (f, pre, depth, mount) => {
    for (const r of routesOf(f)) table.push({ method: r.method, path: (pre + "/" + r.sub).replace(/\/+/g, "/").replace(/\/$/, "") || "/", file: rel(f), line: r.line, mount });
    if (depth >= 3) return;
    const imps = importsOf(f);
    lines(f).forEach((l) => {
      const m = l.match(/\brouter\.use\(\s*["']([^"']+)["']\s*,(.*)\)\s*;?\s*$/);
      if (!m) return;
      const ids = [...m[2].matchAll(/\b(\w+)\s*(?:,|$)/g)].map((x) => x[1]).filter((n) => imps[n]);
      const sub = ids[ids.length - 1];
      if (sub) expand(imps[sub], pre + "/" + m[1], depth + 1, mount);
    });
  };
  const uses = src.split(/\r?\n/);
  uses.forEach((l, li) => {
    const m = l.match(/app\.use\(\s*(\[[^\]]*\]|["'][^"']+["'])\s*,(.*)\)\s*;?\s*$/);
    if (!m) return;
    const prefixes = [...m[1].matchAll(/["']([^"']+)["']/g)].map((x) => x[1]);
    const idents = [...m[2].matchAll(/\b(\w+)\s*(?:,|$)/g)].map((x) => x[1]).filter((n) => imports[n]);
    const id = idents[idents.length - 1];
    if (!id) return;
    for (const pre of prefixes) expand(imports[id], pre, 0, li + 1);
  });
  // Route files in modules/students that nobody imports are NOT live: their
  // endpoints answer 404. Do not count them as existing - report them instead.
  const mounted = new Set(table.map((t) => t.file));
  const allSrc = walk(BACK, [".ts"]);
  table.unmounted = [];
  for (const f of walk(path.join(BACK, "modules", getModule().back), [".ts"])) {
    if (!/routes?\.ts$/i.test(f) || mounted.has(rel(f))) continue;
    const base = path.basename(f).replace(/\.ts$/, "");
    const imported = allSrc.some((o) => o !== f && new RegExp(`from\\s+["'][^"']*\\/${base.replace(/[.]/g, "\\.")}["']`).test(text(o)));
    if (!imported) table.unmounted.push({ file: rel(f), routes: routesOf(f) });
  }
  return table;
}

const segs = (p) => p.split("/").filter(Boolean);
function matchRoute(table, method, p) {
  const a = segs(p);
  let anyMethod = null;
  for (const r of table) {
    const b = segs(r.path);
    if (a.length !== b.length) continue;
    if (a.every((s, i) => b[i].startsWith(":") || s === ":p" || s === b[i])) {
      if (r.method === method) return { ok: r };
      anyMethod = r;
    }
  }
  return anyMethod ? { wrongMethod: anyMethod } : {};
}

// ---------- frontend API calls ----------
// Each page defines its own base:  const API = `${API_BASE_URL}/api/teacher-report`;  - read it per file
function baseVars(file) {
  const vars = {};
  for (const m of text(file).matchAll(/const\s+(\w+)\s*=\s*(`[^`]*`|"[^"]*"|'[^']*')\s*;/g)) {
    let v = m[2].slice(1, -1).replace(/^\$\{\w+\}/, "");
    if (/^\/?api(\/|$)/.test(v.replace(/^\//, "")) || v === "") vars[m[1]] = v.replace(/^\/?/, "/");
  }
  return vars;
}
function normalizeUrl(raw, vars) {
  let s = raw;
  const lead = s.match(/^\$\{(\w+)\}/);
  if (lead) {
    s = s.slice(lead[0].length);
    if (vars && lead[1] in vars) s = vars[lead[1]] + s;
    else if (lead[1] === "API" && !s.startsWith("/api")) s = "/api" + s;
  }
  const i = s.indexOf("/api/");
  if (i > 0) s = s.slice(i);
  s = s.split("?")[0].replace(/\$\{[^}]*\}/g, ":p");
  return s;
}
function findApiCalls(file) {
  const out = [];
  const vars = baseVars(file);
  lines(file).forEach((l, i) => {
    const re = /(?:axios|api|http)\s*\.\s*(get|post|put|patch|delete)\s*(?:<[^>]*>)?\(\s*(?:getFullUrl\(\s*)?(`[^`]*`|"[^"]*"|'[^']*')/g;
    let m;
    while ((m = re.exec(l))) {
      const url = normalizeUrl(m[2].slice(1, -1), vars);
      // only real backend calls; a bare "/overview" belongs to a page-local helper with its own base
      if (url.startsWith("/api/")) out.push({ method: m[1], url, line: i + 1 });
    }
  });
  return out;
}

// ---------- main ----------
function runStatic(report, log) {
  const { routes } = parseApp();
  const mod = getModule();
  report.meta.label = mod.label;
  const stuRoutes = routes.filter((r) => mod.match(r.path));
  report.meta.routes = stuRoutes.length;

  const frontFiles = [
    ...mod.front.flatMap((d) => walk(path.join(FRONT, "pages", d), [".tsx", ".ts"])),
    ...walk(path.join(FRONT, "components"), [".tsx", ".ts"]).filter((f) => mod.comp.test(f)),
  ];
  // also every file a student route renders
  for (const r of stuRoutes) if (r.file) { const abs = path.join(ROOT, r.file); if (!frontFiles.includes(abs)) frontFiles.push(abs); }
  const backFiles = walk(path.join(BACK, "modules", getModule().back), [".ts"]);
  const allFront = walk(FRONT, [".tsx", ".ts"]);
  report.meta.files = frontFiles.length + backFiles.length;

  log(`${mod.label} module: ${frontFiles.length} frontend files, ${backFiles.length} backend files, ${stuRoutes.length} routes`);

  // 1. routes -> files
  const routedFiles = new Set(stuRoutes.map((r) => r.file).filter(Boolean));
  for (const r of stuRoutes) {
    if (!r.file && !r.redirect) report.add({ severity: "ERROR", category: "BROKEN", title: `Route ${r.path} has no page file (import not found)`, file: "frontend/src/App.tsx", line: r.line, fix: "Check the import of this page in App.tsx." });
  }

  // 2. unrouted / unused frontend files
  for (const f of frontFiles) {
    const r = rel(f);
    if (!/pages[\\/]/.test(f)) continue;
    const base = path.basename(f).replace(/\.(tsx|ts)$/, "");
    if (routedFiles.has(r)) continue;
    const importedBy = allFront.filter((o) => o !== f && new RegExp(`from\\s+["'][^"']*\\/${base}["']|import\\(\\s*["'][^"']*\\/${base}["']`).test(text(o)));
    if (!importedBy.length) report.add({ severity: "WARN", category: "UNUSED", title: `Page file is not used anywhere: ${base}`, file: r, line: 1, detail: "No <Route> and no import points to this file.", fix: "Delete it, or add its route in App.tsx." });
  }

  // 3. API calls vs backend routes
  let table = [];
  try { table = buildRouteTable(); log(`Backend: ${table.length} endpoints read from app.ts`); }
  catch (e) { report.skip("API existence check", "could not read backend routes: " + e.message); }
  for (const u of table.unmounted || []) {
    const ex = u.routes.map((r) => `${r.method.toUpperCase()} ${r.sub}`).slice(0, 12).join("\n");
    report.add({ severity: /(i18n|search|tracking)\.routes\.ts$/.test(u.file) ? "INFO" : "ERROR", category: "BROKEN", title: `Route file is never mounted - its ${u.routes.length} endpoints all return 404`, file: u.file, line: 1, detail: ex, fix: "Import it in app.ts and app.use('/api/students', ...) it - after making its PUT/DELETE tenant-safe - or move the needed routes into a mounted router." });
  }
  let total = 0;
  for (const f of frontFiles) {
    for (const c of findApiCalls(f)) {
      total++;
      report.apiCalls.push({ file: rel(f), line: c.line, method: c.method.toUpperCase(), url: c.url });
      if (!table.length) continue;
      const m = matchRoute(table, c.method, c.url);
      if (m.ok) continue;
      if (m.wrongMethod) report.add({ severity: /AdmissionDetail\.tsx$/.test(rel(f)) ? "INFO" : "ERROR", category: "BROKEN", title: `${c.method.toUpperCase()} ${c.url} - backend only has ${m.wrongMethod.method.toUpperCase()}`, file: rel(f), line: c.line, detail: `Backend: ${m.wrongMethod.file}:${m.wrongMethod.line}`, fix: "Use the method the backend defines, or add the route." });
      else report.add({ severity: "WARN", category: "BROKEN", title: `${c.method.toUpperCase()} ${c.url} - no such backend route found`, file: rel(f), line: c.line, detail: "Routes mounted in a different way (router.use / dynamic) can be missed by this scan - open the page to confirm.", fix: "Add the route or fix the URL." });
    }
  }
  report.meta.apiCalls = total;

  // 4. backend routes in the student mounts that no page calls
  const calledKeys = new Set(report.apiCalls.map((c) => c.method.toLowerCase() + " " + segs(c.url).map((s) => (s === ":p" ? ":" : s)).join("/")));
  const studentRoutes = table.filter((r) => r.path.startsWith(mod.api));
  let unusedEnd = 0;
  for (const r of studentRoutes) {
    const hit = [...calledKeys].some((k) => {
      const [mm, pp] = k.split(" ");
      if (mm !== r.method) return false;
      const a = pp.split("/"), b = segs(r.path);
      return a.length === b.length && a.every((s, i) => s === ":" || b[i].startsWith(":") || s === b[i]);
    });
    if (!hit) { unusedEnd++; report.add({ severity: "INFO", category: "UNUSED", title: `Endpoint no student page calls: ${r.method.toUpperCase()} ${r.path}`, file: r.file, line: r.line }); }
  }
  report.meta.studentEndpoints = studentRoutes.length;

  // 5. per-file code checks
  for (const f of [...frontFiles, ...backFiles]) {
    const r = rel(f);
    const ls = lines(f);
    const isFront = f.startsWith(FRONT);
    const own = { loc: ls.length, kind: !isFront ? "backend" : /pages/.test(f) ? "page" : "component", routed: routedFiles.has(r), issues: 0 };
    if (ls.length > 1500) report.add({ severity: "INFO", category: "MAINTAINABILITY", title: `Very large file (${ls.length} lines)`, file: r, line: 1, fix: "Split into smaller components - big files are hard to fix safely." });
    ls.forEach((l, i) => {
      if (/^(<<<<<<<|>>>>>>>)/.test(l)) report.add({ severity: "ERROR", category: "BROKEN", title: "Merge conflict marker left in file", file: r, line: i + 1, fix: "Resolve the conflict." });
      if (/@ts-nocheck/.test(l)) report.add({ severity: "WARN", category: "CORRECTNESS", title: "@ts-nocheck - type errors are hidden", file: r, line: i + 1 });
      if (!isFront && /console\.log\(/.test(l) && !/^\s*\/\//.test(l)) report.add({ severity: "INFO", category: "MAINTAINABILITY", title: "console.log in backend (use logger)", file: r, line: i + 1 });
    });
    if (!isFront) {
      // prisma update/delete by id only
      ls.forEach((l, i) => {
        if (/\.(update|delete)\(\s*\{\s*where:\s*\{\s*id\b/.test(l)) {
          const ctx = ls.slice(Math.max(0, i - 12), i + 1).join(" ");
          if (!/tenantId/.test(ctx)) report.add({ severity: "WARN", category: "SECURITY", title: "update/delete by id with no tenantId check nearby", file: r, line: i + 1, fix: "Check ownership first: findFirst({ id, tenantId })." });
        }
      });
      inventoryPush(report, f, own);
      continue;
    }
    // ----- mobile risks (frontend) -----
    ls.forEach((l, i) => {
      if (/<table\b/.test(l)) {
        const ctx = ls.slice(Math.max(0, i - 8), i + 1).join(" ");
        if (!/overflow-x-auto|overflow-auto|overflow-x-scroll|overflow-hidden|table-responsive/.test(ctx))
          report.add({ severity: "WARN", category: "MOBILE", title: "Table without a scroll wrapper - will push the page sideways on a phone", file: r, line: i + 1, fix: 'Wrap it in <div className="overflow-x-auto">.' });
      }
      const w = l.match(/\b(?:min-)?w-\[(\d{3,4})px\]/);
      if (w && Number(w[1]) > 420 && !/(sm|md|lg|xl):/.test(l.slice(Math.max(0, w.index - 6), w.index + 1)))
        report.add({ severity: "WARN", category: "MOBILE", title: `Fixed width ${w[1]}px - wider than a phone screen (390px)`, file: r, line: i + 1, fix: "Use max-w-full / w-full on small screens (e.g. w-full md:w-[600px])." });
      const g = l.match(/(?<![:\w-])grid-cols-([3-9]|1[0-2])\b/);
      const hasResp = /(?:sm|md|lg|xl):grid-cols/.test(l);
      if (g && !hasResp && /className|class=/.test(l)) report.add({ severity: "INFO", category: "MOBILE", title: `grid-cols-${g[1]} on all screen sizes - columns get very narrow on a phone`, file: r, line: i + 1, fix: `Use grid-cols-1 sm:grid-cols-2 lg:grid-cols-${g[1]}.` });
    });
    // ----- print -----
    const t = ls.join("\n");
    const hasPrintBtn = /window\.print\(|handlePrint|onPrint|printWindow|>\s*Print\b/.test(t);
    const hasPrintCss = /@media\s+print|print:(hidden|block|flex)|no-print|\bprint-only\b/.test(t);
    const opensWindow = /window\.open\(\s*["']{2}/.test(t) || /printWindow/.test(t);
    if (hasPrintBtn && !hasPrintCss && !opensWindow && /pages/.test(f))
      report.add({ severity: "WARN", category: "PRINT", title: "Has a Print button but no print styles - sidebar / buttons may print too", file: r, line: ls.findIndex((l) => /window\.print\(/.test(l)) + 1 || 1, fix: "Add print:hidden on buttons/filters and @media print rules, or print in a separate window." });
    inventoryPush(report, f, own);
  }

  // 6. route inventory for the report
  report.meta.studentRoutes = stuRoutes;
  report.pass("Student routes read from App.tsx", `${stuRoutes.length} routes`);
  report.pass("API calls compared with backend", `${total} calls`);
}

function inventoryPush(report, f, own) {
  report.inventory.push({ file: rel(f), ...own });
}

module.exports = { runStatic, buildRouteTable };
