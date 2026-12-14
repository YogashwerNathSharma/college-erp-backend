"use strict";
// Reads frontend/src/App.tsx and lists every route + the file that renders it.
const fs = require("fs");
const path = require("path");
const { FRONT, rel } = require("./util.cjs");

const APP = path.join(FRONT, "App.tsx");

function resolveImport(fromDir, spec) {
  const base = path.resolve(fromDir, spec);
  for (const ext of ["", ".tsx", ".ts", "/index.tsx", "/index.ts"]) {
    const p = base + ext;
    try { if (fs.statSync(p).isFile()) return p; } catch { /* try next */ }
  }
  return null;
}

function parseApp() {
  const src = fs.readFileSync(APP, "utf8");
  const ls = src.split(/\r?\n/);
  const comps = {};
  const lazyRe = /const\s+(\w+)\s*=\s*\w+\(\s*\(\)\s*=>\s*import\(\s*["']([^"']+)["']\s*\)/;
  const impRe = /^import\s+(\w+)\s+from\s+["'](\.[^"']+)["']/;
  for (const l of ls) {
    const m = l.match(lazyRe) || l.match(impRe);
    if (m) comps[m[1]] = resolveImport(path.dirname(APP), m[2]);
  }
  // components written inside App.tsx itself (function RoleDashboard() {...}) are not imports
  for (const m of src.matchAll(/^(?:export\s+)?function\s+([A-Z]\w*)\s*\(/gm)) if (!(m[1] in comps)) comps[m[1]] = APP;
  const routes = [];
  ls.forEach((l, i) => {
    const m = l.match(/<Route\s+path=["']([^"']+)["']/);
    if (!m) return;
    // only this route's own lines (stop at the next <Route) - else the NEXT route's page gets picked
    let end = i + 1;
    while (end < ls.length && end < i + 6 && !/<Route\b/.test(ls[end])) end++;
    const chunk = ls.slice(i, end).join(" ");
    const names = [...chunk.matchAll(/<([A-Z]\w*)/g)].map((x) => x[1]).filter((n) => n !== "Route" && n !== "Navigate");
    const known = names.filter((n) => n in comps);
    const comp = known.length ? known[0] : names[0] || "";
    routes.push({
      path: m[1], comp, line: i + 1, redirect: /<Navigate\b/.test(chunk) && !known.length,
      file: comps[comp] ? rel(comps[comp]) : "",
      missing: !!comp && !(comp in comps) ? false : !!comp && !comps[comp],
    });
  });
  return { routes, comps };
}

const isAdminStudent = (p) => p === "/student-dashboard" || p === "/student-profile" || p.startsWith("/students") || p.startsWith("/admission");
const isPortal = (p) => p.startsWith("/student-portal");

// Which routes / folders belong to which module (add Teacher / Exam here later)
let CUR = "students";
const MODULES = {
  students: { label: "Student", front: ["students", "admission", "studentPortal", "student-portal"], comp: /student/i, back: "students", api: "/api/students", match: (p) => isAdminStudent(p) || isPortal(p) },
  // whole ERP: every route in App.tsx except other-login portals / super admin / login pages
  all: { label: "Full ERP", front: [""], comp: /./, back: "", api: "/api", match: (p) => !p.includes("*") && p !== "/" && !/^\/(login|logout|forgot|reset|register|teacher-portal|student-portal|parent|principal|super-admin|superadmin|select-|change-password|unauthorized|not-found)/i.test(p) },
  fees: { label: "Fees", front: ["fees"], comp: /fee/i, back: "fees", api: "/api/fees", match: (p) => p === "/fees" || p.startsWith("/fees/") || p === "/payment-gateway" },
};
const setModule = (n) => { if (!MODULES[n]) throw new Error(`Unknown module "${n}". Use: ${Object.keys(MODULES).join(", ")}`); CUR = n; };
const getModule = () => ({ name: CUR, ...MODULES[CUR] });
const reportsDir = () => path.join(__dirname, "..", "reports" + (CUR === "students" ? "" : "-" + CUR));

module.exports = { parseApp, isAdminStudent, isPortal, APP, setModule, getModule, reportsDir };
