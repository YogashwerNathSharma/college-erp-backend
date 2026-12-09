"use strict";
// Finds exam pages (App.tsx routes) and every API call each page makes.
const { abs, rel, exists, read, code, lineAt, parseImports } = require("./util.cjs");
const { APP_TSX, API_PREFIXES, frontendScope } = require("./scope.cjs");

const METHOD_RE = /(?:axios|api|http|client|instance)\s*\.\s*(get|post|put|patch|delete)\s*(?:<[^>]*>)?\s*\(|\bfetch\s*\(/gi;

function normalizeUrl(raw) {
  let u = raw;
  // `${API}/exam/...` where API already ends in /api
  if (!u.includes("/api/")) u = u.replace(/^\$\{[^}]*\}(?=\/(exam|grade|report)\b)/, "/api");
  const i = u.indexOf("/api/");
  if (i < 0) return null;
  u = u.slice(i);
  u = u.replace(/\$\{[^}]*\}/g, ":p");
  u = u.split("?")[0].split("#")[0];
  u = u.replace(/\/+$/, "");
  return u;
}

// Every string literal in src (pairs quotes correctly, handles `${...}`).
function stringTokens(src) {
  const out = [];
  let i = 0;
  const n = src.length;
  while (i < n) {
    const c = src[i];
    if (c !== '"' && c !== "'" && c !== "`") { i++; continue; }
    const start = i;
    i++;
    let text = "";
    let depth = 0;
    while (i < n) {
      const d = src[i];
      if (d === "\\") { text += d + (src[i + 1] || ""); i += 2; continue; }
      if (c === "`") {
        if (depth === 0 && d === "$" && src[i + 1] === "{") { depth = 1; text += "${"; i += 2; continue; }
        if (depth > 0) { if (d === "{") depth++; if (d === "}") depth--; text += d; i++; continue; }
      } else if (d === "\n") break;
      if (d === c && depth === 0) { i++; break; }
      text += d; i++;
    }
    out.push({ index: start, end: i, text, quote: c });
  }
  return out;
}

// All API calls in one frontend file -> [{file, line, method, url, raw}]
function apiCallsIn(file) {
  const src = code(file);
  const calls = [];
  for (const tok of stringTokens(src)) {
    let text = tok.text;
    const before = src.slice(Math.max(0, tok.index - 160), tok.index);
    // apiClient.get("/exam/...") — client base URL already ends in /api
    const clientCall = /(?:apiClient|api|http|client|instance)\s*\.\s*(get|post|put|patch|delete)\s*(?:<[^>]*>)?\(\s*$/i.exec(before);
    if (clientCall && /^\/(exam|grade|report)(\/|$)/.test(text)) text = "/api" + text;
    if (!/\/api\/|\}\/(exam|grade|report)\//.test(text)) continue;
    if (tok.quote !== "`") {
      const tail = src.slice(tok.end, tok.end + 120);
      const cat = /^\s*\+\s*[\w$.?\[\]()!]+\s*(?:\+\s*["'`]([^"'`]*)["'`])?/.exec(tail);
      if (cat && text.endsWith("/")) text = text + "${x}" + (cat[1] || "");
    }
    const url = normalizeUrl(text);
    if (!url || !API_PREFIXES.some((p) => url === p || url.startsWith(p + "/"))) continue;
    let method = null, mm, last = null;
    METHOD_RE.lastIndex = 0;
    while ((mm = METHOD_RE.exec(before))) last = mm;
    if (last) {
      if (last[1]) method = last[1].toUpperCase();
      else {
        const fm = /method\s*:\s*["'`](\w+)["'`]/i.exec(src.slice(tok.index, tok.index + 400));
        method = fm ? fm[1].toUpperCase() : "GET";
      }
    }
    if (!method && /window\.open|href|location/.test(before.slice(-80))) method = "GET";
    calls.push({ file: rel(file), line: lineAt(file, tok.index), method, url, raw: text.slice(0, 160) });
  }
  return calls;
}

// Pages registered in App.tsx that belong to the exam module.
function examPages() {
  const app = abs(APP_TSX);
  if (!exists(app)) return { pages: [], appImports: [] };
  const src = code(app);
  const imports = parseImports(app);
  const compFile = new Map();
  for (const i of imports) if (i.local && i.resolved) compFile.set(i.local, { file: i.resolved, line: i.line });
  const lazyRe = /const\s+([\w$]+)\s*=\s*[\w$]*[lL]azy[\w$]*\(\s*\(\)\s*=>\s*import\(\s*["']([^"']+)["']\s*\)\s*\)/g;
  let m;
  const { resolveModule } = require("./util.cjs");
  while ((m = lazyRe.exec(src))) {
    const r = resolveModule(app, m[2]);
    if (r) compFile.set(m[1], { file: r, line: lineAt(app, m.index) });
  }
  const scope = new Set(frontendScope());
  const pages = [];
  const routeRe = /<Route\s+[^>]*?path=["']([^"']+)["'][^>]*?element=\{\s*<([\w$]+)/g;
  while ((m = routeRe.exec(src))) {
    const info = compFile.get(m[2]);
    if (!info || !scope.has(info.file)) continue;
    pages.push({ route: m[1], component: m[2], file: rel(info.file), appLine: lineAt(app, m.index) });
  }
  const appImports = [...compFile.entries()].map(([name, v]) => ({ name, file: rel(v.file), line: v.line }));
  return { pages, appImports };
}

// Page file + the child components it imports from the exam folders (one level).
function pageFiles(pageFile) {
  const files = [abs(pageFile)];
  const scope = new Set(frontendScope());
  for (const i of parseImports(abs(pageFile))) if (i.resolved && scope.has(i.resolved) && !files.includes(i.resolved)) files.push(i.resolved);
  return files;
}

module.exports = { apiCallsIn, examPages, pageFiles, normalizeUrl };
