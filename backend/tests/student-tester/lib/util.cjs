"use strict";
// Shared helpers for the Student module tester
const fs = require("fs");
const path = require("path");

// .../backend/tests/student-tester/lib  ->  repo root
const ROOT = path.resolve(__dirname, "..", "..", "..", "..");
const FRONT = path.join(ROOT, "frontend", "src");
const BACK = path.join(ROOT, "backend", "src");

const rel = (p) => path.relative(ROOT, p).split(path.sep).join("/");
const isBak = (n) => /\.bak/i.test(n);
const esc = (s) => String(s).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function walk(dir, exts, out = []) {
  let ents = [];
  try { ents = fs.readdirSync(dir, { withFileTypes: true }); } catch { return out; }
  for (const e of ents) {
    if (e.name === "node_modules" || e.name === "dist" || e.name === ".git") continue;
    const p = path.join(dir, e.name);
    if (e.isDirectory()) walk(p, exts, out);
    else if (!isBak(e.name) && exts.some((x) => e.name.endsWith(x))) out.push(p);
  }
  return out;
}

const cache = new Map();
function lines(p) {
  if (!cache.has(p)) cache.set(p, fs.readFileSync(p, "utf8").split(/\r?\n/));
  return cache.get(p);
}
const text = (p) => lines(p).join("\n");

// Find where a visible label (button text etc.) is written in the frontend source.
let frontFiles = null;
function findInSource(label, preferFile) {
  const t = String(label || "").trim();
  if (t.length < 2) return null;
  if (!frontFiles) frontFiles = walk(FRONT, [".tsx", ".ts"]);
  const order = [];
  if (preferFile) { const abs = path.join(ROOT, preferFile); if (fs.existsSync(abs)) order.push(abs); }
  for (const f of frontFiles) if (!order.includes(f)) order.push(f);
  for (const f of order) {
    const ls = lines(f);
    for (let i = 0; i < ls.length; i++) {
      if (ls[i].includes(t) && /["'`>]/.test(ls[i])) return { file: rel(f), line: i + 1 };
    }
  }
  return null;
}

class Report {
  constructor() {
    this.issues = []; this.passed = []; this.skipped = []; this.pages = [];
    this.meta = {}; this.inventory = []; this.apiCalls = []; this.blocked = [];
    this._seen = new Set();
  }
  add(i) {
    const o = { severity: "INFO", category: "OTHER", page: "", viewport: "", file: "", line: 0, detail: "", fix: "", shot: "", ...i };
    const key = [o.severity, o.category, o.page, o.viewport, o.title, o.file, o.line].join("|");
    if (this._seen.has(key)) return;
    this._seen.add(key);
    this.issues.push(o);
  }
  pass(name, detail) { this.passed.push({ name, detail }); }
  skip(name, why) { this.skipped.push({ name, why }); }
}

module.exports = { ROOT, FRONT, BACK, rel, walk, lines, text, esc, sleep, findInSource, Report };
