"use strict";
// Shared helpers for the exam module tester (no npm dependencies).
const fs = require("fs");
const path = require("path");

// backend/tests/exam-tester/lib -> repo root (4 levels up)
const ROOT = process.env.EXAM_TESTER_ROOT
  ? path.resolve(process.env.EXAM_TESTER_ROOT)
  : path.resolve(__dirname, "..", "..", "..", "..");

const SKIP_DIRS = new Set(["node_modules", ".git", "dist", "build", "coverage", ".next", "examold", "fees old", "exam-tester"]);

function walk(dir, exts, out = []) {
  if (!fs.existsSync(dir)) return out;
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    if (SKIP_DIRS.has(e.name)) continue;
    const p = path.join(dir, e.name);
    if (e.isDirectory()) walk(p, exts, out);
    else if (exts.some((x) => e.name.endsWith(x))) out.push(p);
  }
  return out;
}

const abs = (relPath) => path.join(ROOT, ...relPath.split("/"));
const rel = (file) => path.relative(ROOT, file).split(path.sep).join("/");
const exists = (file) => { try { return fs.statSync(file).isFile(); } catch { return false; } };

const _raw = new Map();
function read(file) {
  if (!_raw.has(file)) _raw.set(file, exists(file) ? fs.readFileSync(file, "utf8").replace(/\r\n/g, "\n") : "");
  return _raw.get(file);
}

// Remove comments but keep every character position + newline, so indexes
// still map to the right line numbers. Quoted strings end at a newline, so
// an apostrophe in JSX text ("Student's") can't swallow the rest of the file.
function stripComments(src) {
  let out = "";
  let i = 0;
  const n = src.length;
  let st = null;
  while (i < n) {
    const c = src[i];
    const d = src[i + 1];
    if (st) {
      if (c === "\\") { out += c + (d || ""); i += 2; continue; }
      if (c === "\n" && st !== "`") { st = null; out += c; i++; continue; }
      if (c === st) st = null;
      out += c; i++; continue;
    }
    if (c === '"' || c === "'" || c === "`") { st = c; out += c; i++; continue; }
    if (c === "/" && d === "/") { while (i < n && src[i] !== "\n") { out += " "; i++; } continue; }
    if (c === "/" && d === "*") {
      while (i < n && !(src[i] === "*" && src[i + 1] === "/")) { out += src[i] === "\n" ? "\n" : " "; i++; }
      out += "  "; i += 2; continue;
    }
    out += c; i++;
  }
  return out;
}

const _stripped = new Map();
function code(file) {
  if (!_stripped.has(file)) _stripped.set(file, stripComments(read(file)));
  return _stripped.get(file);
}

function makeLiner(src) {
  const starts = [0];
  for (let i = 0; i < src.length; i++) if (src.charCodeAt(i) === 10) starts.push(i + 1);
  return (idx) => {
    let lo = 0, hi = starts.length - 1;
    while (lo < hi) { const mid = (lo + hi + 1) >> 1; if (starts[mid] <= idx) lo = mid; else hi = mid - 1; }
    return lo + 1;
  };
}
const _liners = new Map();
function lineAt(file, idx) {
  if (!_liners.has(file)) _liners.set(file, makeLiner(read(file)));
  return _liners.get(file)(idx);
}

// Index of the bracket that closes src[openIdx] ( {, ( or [ ). -1 if none.
function matchBrace(src, openIdx) {
  const open = src[openIdx];
  const close = open === "{" ? "}" : open === "(" ? ")" : open === "[" ? "]" : null;
  if (!close) return -1;
  let depth = 0, st = null;
  for (let i = openIdx; i < src.length; i++) {
    const c = src[i];
    if (st) {
      if (c === "\\") { i++; continue; }
      if (c === "\n" && st !== "`") { st = null; continue; }
      if (c === st) st = null;
      continue;
    }
    if (c === '"' || c === "'" || c === "`") { st = c; continue; }
    if (c === "{" || c === "(" || c === "[") depth++;
    else if (c === "}" || c === ")" || c === "]") { depth--; if (depth === 0) return c === close ? i : -1; }
  }
  return -1;
}

// Split "a, b(c, d), {e, f}" on top-level commas.
function splitTopLevel(text) {
  const parts = [];
  let depth = 0, st = null, cur = "";
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (st) { cur += c; if (c === "\\") { cur += text[++i] || ""; continue; } if (c === st) st = null; continue; }
    if (c === '"' || c === "'" || c === "`") { st = c; cur += c; continue; }
    if ("{([".includes(c)) depth++;
    if ("})]".includes(c)) depth--;
    if (c === "," && depth === 0) { parts.push(cur.trim()); cur = ""; continue; }
    cur += c;
  }
  if (cur.trim()) parts.push(cur.trim());
  return parts;
}

// Span of a function whose definition starts at idx (name already matched).
function functionSpan(src, idx, requireArrow) {
  const p = src.indexOf("(", idx);
  if (p < 0) return null;
  const pc = matchBrace(src, p);
  if (pc < 0) return null;
  const brace = src.indexOf("{", pc);
  if (brace < 0) return null;
  const between = src.slice(pc + 1, brace);
  if (requireArrow && !between.includes("=>")) return null;
  if (/[;]/.test(between)) return null;
  const end = matchBrace(src, brace);
  if (end < 0) return null;
  return { start: idx, bodyStart: brace, end };
}

const MODULE_EXTS = ["", ".ts", ".tsx", ".js", ".jsx", ".cjs", "/index.ts", "/index.tsx", "/index.js"];
const _resolved = new Map();
function resolveModule(fromFile, spec) {
  if (!spec || !spec.startsWith(".")) return null;
  const key = fromFile + "|" + spec;
  if (_resolved.has(key)) return _resolved.get(key);
  const base = path.resolve(path.dirname(fromFile), spec);
  let hit = null;
  for (const ext of MODULE_EXTS) { if (exists(base + ext)) { hit = base + ext; break; } }
  _resolved.set(key, hit);
  return hit;
}

// import X, { a, b as c } from "./y"   +  import("./y")  +  require("./y")
function parseImports(file) {
  const src = code(file);
  const out = [];
  const re = /import\s+(type\s+)?([\w$]+)?\s*,?\s*(?:\{([^}]*)\})?\s*(?:\*\s+as\s+([\w$]+))?\s*from\s*["']([^"']+)["']/g;
  let m;
  while ((m = re.exec(src))) {
    const spec = m[5];
    const resolved = resolveModule(file, spec);
    const line = lineAt(file, m.index);
    if (m[2] && m[2] !== "type") out.push({ local: m[2], imported: "default", spec, resolved, line, index: m.index, stmt: m[0] });
    if (m[4]) out.push({ local: m[4], imported: "*", spec, resolved, line, index: m.index, stmt: m[0] });
    if (m[3]) {
      for (const part of m[3].split(",")) {
        const t = part.trim().replace(/^type\s+/, "");
        if (!t) continue;
        const [imported, local] = t.split(/\s+as\s+/).map((x) => x.trim());
        out.push({ local: local || imported, imported, spec, resolved, line, index: m.index, stmt: m[0] });
      }
    }
  }
  // export { default as X } from "./X"   /   export * from "./y"  (barrel files)
  const rex = /export\s+(?:type\s+)?(?:\*|\{[^}]*\})\s*from\s*["']([^"']+)["']/g;
  while ((m = rex.exec(src))) {
    out.push({ local: null, imported: "reexport", spec: m[1], resolved: resolveModule(file, m[1]), line: lineAt(file, m.index), index: m.index, stmt: m[0] });
  }
  const dyn = /(?:import|require)\(\s*["']([^"']+)["']\s*\)/g;
  while ((m = dyn.exec(src))) {
    out.push({ local: null, imported: "dynamic", spec: m[1], resolved: resolveModule(file, m[1]), line: lineAt(file, m.index), index: m.index, stmt: m[0] });
  }
  return out;
}

// Where is `name` defined in `file`? (exported or local)
function findDef(file, name) {
  if (!file || !name) return null;
  const src = code(file);
  const esc = name.replace(/[$]/g, "\\$");
  const patterns = [
    [new RegExp(`export\\s+(?:const|let|var)\\s+${esc}\\b`), true],
    [new RegExp(`export\\s+(?:default\\s+)?(?:async\\s+)?function\\s+${esc}\\b`), false],
    [new RegExp(`(?:^|\\n)\\s*(?:const|let|var)\\s+${esc}\\b`), true],
    [new RegExp(`(?:^|\\n)\\s*(?:async\\s+)?function\\s+${esc}\\b`), false],
    [new RegExp(`export\\s+class\\s+${esc}\\b`), false],
  ];
  for (const [re, arrow] of patterns) {
    const m = re.exec(src);
    if (m) {
      const idx = m.index + (m[0].startsWith("\n") ? 1 : 0);
      const span = functionSpan(src, idx, arrow);
      return { file, name, index: idx, line: lineAt(file, idx), span, body: span ? src.slice(span.bodyStart, span.end + 1) : "" };
    }
  }
  return null;
}

// Collects issues / passes / skips for the final report.
class Report {
  constructor() { this.issues = []; this.passed = []; this.skipped = []; this.timings = []; this.pages = []; this._keys = new Set(); this.meta = {}; }
  add(issue) {
    const key = [issue.rule, issue.file, issue.line, issue.title, issue.detail].join("|");
    if (this._keys.has(key)) return;
    this._keys.add(key);
    this.issues.push({ severity: "WARN", category: "OTHER", ...issue });
  }
  pass(name, detail = "") { this.passed.push({ name, detail }); }
  skip(name, why) { this.skipped.push({ name, why }); }
}

module.exports = {
  ROOT, walk, abs, rel, exists, read, code, stripComments, lineAt, makeLiner,
  matchBrace, splitTopLevel, functionSpan, resolveModule, parseImports, findDef, Report,
};
