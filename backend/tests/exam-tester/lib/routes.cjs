"use strict";
// Reads backend route files and maps every endpoint to:
//   route file:line -> controller function:line -> service function(s):line
const { abs, rel, exists, code, lineAt, matchBrace, splitTopLevel, parseImports, findDef } = require("./util.cjs");
const { ROUTE_FILES } = require("./scope.cjs");

const GUARD_NAMES = /allowRoles|requirePermission|requireAnyPermission|canView|canEdit|canManage|isAdmin|adminOnly|Guard$/;

function namesRead(body, objName) {
  // req.query.x  |  const { a, b: c } = req.query  |  src = {...req.query} ; src.x
  const out = new Set();
  const esc = objName.replace(".", "\\.");
  let m;
  const dot = new RegExp(`${esc}\\.([\\w$]+)`, "g");
  while ((m = dot.exec(body))) out.add(m[1]);
  const destr = new RegExp(`(?:const|let|var)\\s*\\{([^}]*)\\}\\s*=\\s*${esc}\\b`, "g");
  while ((m = destr.exec(body))) {
    for (const p of m[1].split(",")) { const k = p.split(/[:=]/)[0].trim().replace(/^\.\.\./, ""); if (k) out.add(k); }
  }
  // aliases:  const src = req.method === "POST" ? {...req.query, ...req.body} : req.query;
  const alias = new RegExp(`(?:const|let|var)\\s+([\\w$]+)\\s*=[^;]*${esc}[^;]*;`, "g");
  while ((m = alias.exec(body))) {
    const a = m[1];
    if (["tenantId", "result", "data"].includes(a)) continue;
    const ad = new RegExp(`\\b${a.replace(/[$]/g, "\\$")}\\.([\\w$]+)`, "g");
    let k; while ((k = ad.exec(body))) out.add(k[1]);
  }
  return [...out].filter((x) => !["length", "toString", "trim", "split", "map"].includes(x));
}

let _routes = null;
function getRoutes() {
  if (_routes) return _routes;
  const routes = [];
  let order = 0;
  for (const rf of ROUTE_FILES) {
    const file = abs(rf.file);
    if (!exists(file)) continue;
    const src = code(file);
    const imports = parseImports(file);
    const impByLocal = new Map(imports.filter((i) => i.local).map((i) => [i.local, i]));
    const routerUse = [];
    const useRe = /router\.use\(/g;
    let m;
    while ((m = useRe.exec(src))) {
      const open = m.index + m[0].length - 1;
      const close = matchBrace(src, open);
      if (close > 0) routerUse.push(...splitTopLevel(src.slice(open + 1, close)));
    }
    const re = /router\.(get|post|put|patch|delete)\(\s*(["'`])([^"'`]*)\2\s*,/g;
    while ((m = re.exec(src))) {
      const method = m[1].toUpperCase();
      const subPath = m[3];
      const open = src.indexOf("(", m.index);
      const close = matchBrace(src, open);
      if (close < 0) continue;
      const args = splitTopLevel(src.slice(open + 1, close)).slice(1);
      const handlerExpr = args[args.length - 1] || "";
      const guards = args.slice(0, -1);
      const full = (rf.mount + (subPath === "/" ? "" : subPath)).replace(/\/+$/, "") || rf.mount;
      const paramNames = [...full.matchAll(/:([\w$]+)/g)].map((x) => x[1]);
      const regex = new RegExp("^" + full.replace(/[.+*?^$()[\]{}|\\]/g, "\\$&").replace(/:([\w$]+)/g, "([^/]+)") + "/?$");
      const route = {
        key: `${method} ${full}`, method, path: full, subPath, regex, paramNames, order: order++,
        file: rf.file, line: lineAt(file, m.index), guards, routerUse,
        handler: /^[\w$]+$/.test(handlerExpr) ? handlerExpr : null,
        handlerFile: null, handlerLine: null, handlerExported: null,
        services: [], params: [], query: [], body: [],
      };
      if (route.handler) {
        const imp = impByLocal.get(route.handler);
        const target = imp ? imp.resolved : file;
        const def = target ? findDef(target, imp ? (imp.imported === "default" ? route.handler : imp.imported) : route.handler) : null;
        if (target) route.handlerFile = rel(target);
        route.handlerExported = !!def;
        if (def) {
          route.handlerLine = def.line;
          const body = def.body;
          route.params = namesRead(body, "req.params");
          route.query = namesRead(body, "req.query");
          route.body = namesRead(body, "req.body");
          route.handlerBody = body;
          route.handlerBodyIndex = def.span ? def.span.bodyStart : def.index;
          // services the controller calls
          const cImports = parseImports(target);
          const seen = new Set();
          for (const ci of cImports) {
            if (!ci.local || !ci.resolved || seen.has(ci.local)) continue;
            if (!/service/i.test(ci.resolved) && !/Service$/.test(ci.local)) continue;
            if (!new RegExp(`\\b${ci.local.replace(/[$]/g, "\\$")}\\s*\\(`).test(body)) continue;
            seen.add(ci.local);
            const sdef = findDef(ci.resolved, ci.imported === "default" ? ci.local : ci.imported);
            route.services.push({ name: ci.local, file: rel(ci.resolved), line: sdef ? sdef.line : null });
          }
        }
      } else {
        route.handlerFile = rf.file;
        route.handlerLine = route.line;
      }
      route.outOfScope = !!(rf.only && !rf.only.test(full));
      routes.push(route);
    }
  }
  _all = routes;
  _routes = routes.filter((r) => !r.outOfScope);
  return _routes;
}
let _all = null;
function getAllRoutes() { getRoutes(); return _all; }

function matchRoute(method, urlPath) {
  const p = urlPath.split("?")[0].replace(/\/+$/, "");
  let other = null;
  for (const r of getAllRoutes()) {
    if (!r.regex.test(p)) continue;
    if (!method || r.method === method) return { route: r };
    if (!other) other = r;
  }
  return { route: null, otherMethod: other };
}

// "where to look" for a route: deepest place first
function locate(route) {
  if (!route) return { file: null, line: null, chain: "" };
  const parts = [`${route.file}:${route.line}`];
  if (route.handlerFile && route.handlerLine) parts.push(`${route.handler} ${route.handlerFile}:${route.handlerLine}`);
  for (const s of route.services) parts.push(`${s.name} ${s.file}:${s.line ?? "?"}`);
  const svc = route.services[0];
  const file = svc && svc.line ? svc.file : route.handlerFile && route.handlerLine ? route.handlerFile : route.file;
  const line = svc && svc.line ? svc.line : route.handlerLine || route.line;
  return { file, line, chain: parts.join("  ->  ") };
}

module.exports = { getRoutes, getAllRoutes, matchRoute, locate, GUARD_NAMES };
