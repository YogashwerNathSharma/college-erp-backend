"use strict";
// Static code checks for the exam module. Every finding has file + line + fix.
const path = require("path");
const fs = require("fs");
const U = require("./util.cjs");
const { abs, rel, exists, read, code, lineAt, matchBrace, functionSpan, parseImports, walk } = U;
const S = require("./scope.cjs");
const { getRoutes, getAllRoutes, matchRoute, GUARD_NAMES } = require("./routes.cjs");
const { apiCallsIn, examPages } = require("./pages.cjs");

// ── Prisma schema: which models have tenantId / isDeleted ──────────────
function parseSchema() {
  const files = [abs("backend/prisma/schema.prisma"), ...walk(abs("backend/prisma/masters"), [".prisma"])];
  const models = new Map();
  for (const f of files) {
    const src = read(f);
    const re = /model\s+(\w+)\s*\{([\s\S]*?)\n\}/g;
    let m;
    while ((m = re.exec(src))) {
      const fields = new Set();
      for (const line of m[2].split("\n")) { const fm = /^\s*(\w+)\s+\w/.exec(line); if (fm) fields.add(fm[1]); }
      const accessor = m[1][0].toLowerCase() + m[1].slice(1);
      models.set(accessor, { name: m[1], fields });
    }
  }
  return models;
}

// ── Loops in a source (for N+1 and O(n²) checks) ───────────────────────
function loopSpans(src) {
  const spans = [];
  let m;
  const kw = /\b(for|while)\s*(await\s*)?\(/g;
  while ((m = kw.exec(src))) {
    const open = m.index + m[0].length - 1;
    const close = matchBrace(src, open);
    if (close < 0) continue;
    let j = close + 1;
    while (/\s/.test(src[j] || "")) j++;
    const end = src[j] === "{" ? matchBrace(src, j) : src.indexOf(";", j);
    if (end > 0) spans.push({ kind: m[1], start: close + 1, end, at: m.index });
  }
  const it = /\.(forEach|map|flatMap|reduce|filter|every|some)\s*\(/g;
  while ((m = it.exec(src))) {
    const open = m.index + m[0].length - 1;
    const close = matchBrace(src, open);
    if (close < 0) continue;
    const head = src.slice(open + 1, open + 40);
    const before = src.slice(Math.max(0, m.index - 200), m.index);
    spans.push({ kind: m[1], start: open + 1, end: close, at: m.index, async: /^\s*async\b/.test(head), inPromiseAll: /Promise\.all(Settled)?\(\s*[\w$.\[\]()]*$/.test(before.replace(/\s+/g, "")) || /Promise\.all(Settled)?\(\s*$/.test(before) });
  }
  return spans;
}
const inside = (spans, idx) => spans.filter((s) => idx > s.start && idx < s.end);

function add(report, file, idx, o) {
  report.add({ file: rel(file), line: typeof idx === "number" ? lineAt(file, idx) : o.line, ...o });
}

// ── 1. Per-file text checks ────────────────────────────────────────────
function fileChecks(report, file, isBackend) {
  const raw = read(file);
  const src = code(file);
  const lines = raw.split("\n");
  lines.forEach((l, i) => {
    if (/^(<<<<<<<|>>>>>>>)( |$)|^=======$/.test(l)) report.add({ severity: "ERROR", category: "BROKEN", rule: "merge-marker", title: "Git merge conflict marker left in file", file: rel(file), line: i + 1, detail: l.slice(0, 60), fix: "Resolve the conflict: keep the correct side and delete the <<<<<<< ======= >>>>>>> lines." });
    if (/@ts-nocheck/.test(l)) report.add({ severity: "WARN", category: "CORRECTNESS", rule: "ts-nocheck", title: "Type checking is switched off for the whole file", file: rel(file), line: i + 1, detail: "@ts-nocheck hides real bugs (wrong field names, undefined values).", fix: "Delete this line, run `npx tsc --noEmit -p .` and fix the errors it shows." });
    if (/\b(TODO|FIXME|HACK|XXX)\b/.test(l)) report.add({ severity: "INFO", category: "CLEANUP", rule: "todo", title: "TODO / FIXME left in code", file: rel(file), line: i + 1, detail: l.trim().slice(0, 120), fix: "Finish it or delete the note." });
  });
  // console.log (backend): one finding per file
  if (isBackend) {
    const logs = [...src.matchAll(/console\.log\(/g)];
    if (logs.length) add(report, file, logs[0].index, { severity: "INFO", category: "PERFORMANCE", rule: "console-log", title: `${logs.length} console.log call(s) in backend code`, detail: "Logging on every request slows the server and fills logs.", fix: "Remove them or use console.error only for real errors." });
  }
  // hard-coded Mongo ids
  for (const m of src.matchAll(/["'`]([a-f0-9]{24})["'`]/gi)) {
    add(report, file, m.index, { severity: m[1] === "000000000000000000000000" ? "INFO" : "WARN", category: "CORRECTNESS", rule: "hardcoded-id", title: "Hard-coded database id", detail: m[1], fix: "Read the id from data/config. A fixed id breaks for every other school/year." });
  }
  // forEach(async ...) — not awaited
  for (const m of src.matchAll(/\.forEach\(\s*async\b/g)) {
    add(report, file, m.index, { severity: "ERROR", category: "CORRECTNESS", rule: "foreach-async", title: "forEach with async callback is not awaited", detail: "Code after the loop runs before the saves finish; errors are lost.", fix: "Use `for (const x of list) { await ... }` or `await Promise.all(list.map(async x => ...))`." });
  }
  // file size
  const n = lines.length;
  const big = isBackend ? [1200, 2500] : [800, 1500];
  if (n > big[0]) report.add({ severity: n > big[1] ? "WARN" : "INFO", category: "MAINTAINABILITY", rule: "big-file", title: `Very large file (${n} lines)`, file: rel(file), line: 1, detail: "Hard to review; same logic tends to get copied inside it.", fix: isBackend ? "Split by feature (marks / results / report card / seating / admit card) into separate service files." : "Move tables, print templates and helpers into components/ and utils/." });
}

// ── 2. Backend: Prisma queries (tenant, soft delete, N+1, select) ──────
function prismaChecks(report, file, models) {
  const src = code(file);
  const spans = loopSpans(src);
  const re = /\b(prisma|tx|this\.prisma|db)\s*\.\s*(\w+)\s*\.\s*(findMany|findFirst|findUnique|findFirstOrThrow|findUniqueOrThrow|count|aggregate|groupBy|updateMany|deleteMany|update|delete|upsert|create|createMany)\s*\(/g;
  let m;
  while ((m = re.exec(src))) {
    const model = models.get(m[2]);
    const op = m[3];
    const open = m.index + m[0].length - 1;
    const close = matchBrace(src, open);
    let args = close > 0 ? src.slice(open + 1, close) : "";
    // `where: enrollWhere` → also read what that variable contains
    const wv = /\bwhere\s*:\s*([\w$]+)\s*[,}]/.exec(args) || (/^\s*([\w$]+)\s*$/.test(args) ? [null, args.trim()] : null);
    let varSeen = false;
    if (wv) {
      const dm = new RegExp(`(?:const|let|var)\\s+${wv[1].replace(/[$]/g, "\\$")}\\b[^=]*=\\s*\\{`).exec(src.slice(0, m.index));
      if (dm) { const ob = dm.index + dm[0].length - 1; const oc = matchBrace(src, ob); if (oc > 0) { args += " " + src.slice(ob, oc + 1) + " " + src.slice(oc, m.index).split("\n").filter((l) => l.includes(wv[1] + ".")).join(" "); varSeen = true; } }
    }
    const opaque = (!args.trim().startsWith("{") && !varSeen) || /\.\.\./.test(args) || (wv && !varSeen);
    // id-based lookup only to show names (marks/seats already exist)
    const nameLookup = /\bid\s*:\s*\{\s*in\s*:/.test(args) || /\bwhere\s*:\s*\{\s*id\s*:\s*[\w$.?]+\s*\}/.test(args);
    const q = `prisma.${m[2]}.${op}`;
    if (model && !opaque) {
      const hasTenant = /tenantId/.test(args);
      if (model.fields.has("tenantId") && !hasTenant && ["findMany", "findFirst", "count", "aggregate", "groupBy", "updateMany", "deleteMany"].includes(op)) {
        const byIds = /\bid\s*:/.test(args) || nameLookup;
        add(report, file, m.index, { severity: byIds ? "INFO" : "WARN", category: "SECURITY", rule: "no-tenant", title: `${q} without tenantId`, detail: "Can read/change another school's data if the id comes from the request.", fix: "Add `tenantId` to the `where`." });
      }
      if (model.fields.has("tenantId") && !hasTenant && ["update", "delete"].includes(op)) {
        add(report, file, m.index, { severity: "INFO", category: "SECURITY", rule: "no-tenant-write", title: `${q} by id without tenantId`, detail: "Safe only if the row was loaded with a tenant check just before.", fix: "Use updateMany/deleteMany with `{ id, tenantId }`, or check the row's tenant first." });
      }
      if (model.fields.has("isDeleted") && ["findMany", "findFirst", "count"].includes(op) && !/isDeleted/.test(args) && !(nameLookup && op !== "count") && !(op === "findFirst" && !/findMany|count/.test(op) && nameLookup)) {
        add(report, file, m.index, { severity: op === "findFirst" ? "INFO" : "WARN", category: "CORRECTNESS", rule: "no-soft-delete", title: `${q} includes deleted rows`, detail: "No `isDeleted: false` — deleted records can show up / be counted.", fix: "Add `isDeleted: false` to the `where`." });
      }
      if (op === "findMany" && m[2] === "student" && !/\bselect\b|\binclude\b/.test(args)) {
        add(report, file, m.index, { severity: "INFO", category: "PERFORMANCE", rule: "no-select", title: "prisma.student.findMany loads every column", detail: "Student rows are big (address, documents, custom fields...).", fix: "Add `select: { id: true, firstName: true, ... }` with only the fields used." });
      }
    }
    // N+1
    const loops = inside(spans, m.index);
    if (loops.length) {
      const awaited = /await\s*$/.test(src.slice(Math.max(0, m.index - 12), m.index));
      const seqLoop = loops.find((l) => l.kind === "for" || l.kind === "while" || l.kind === "reduce");
      const asyncMap = loops.find((l) => l.async && (l.kind === "map" || l.kind === "flatMap"));
      if (seqLoop && awaited) {
        add(report, file, m.index, { severity: "WARN", category: "PERFORMANCE", rule: "n-plus-1", title: `DB query inside a loop (${q})`, detail: `One query per item, one after another (loop at line ${lineAt(file, seqLoop.at)}). N items = N database round trips.`, fix: "Load all rows once before the loop with `where: { id: { in: ids } }` and use a Map; for writes use createMany / one transaction." });
      } else if (asyncMap) {
        add(report, file, m.index, { severity: "INFO", category: "PERFORMANCE", rule: "n-parallel", title: `One DB query per item (${q}) in parallel`, detail: `map(async) at line ${lineAt(file, asyncMap.at)} — faster than a loop but still N queries.`, fix: "Batch into one query with `in: [...]` when the list can be large." });
      }
    }
  }
}

// ── 3. O(n²) lookups: list.find(x => x.id === ...) inside a loop ────────
function quadraticChecks(report, file) {
  const src = code(file);
  const spans = loopSpans(src).filter((s) => ["for", "while", "forEach", "map", "flatMap", "reduce", "filter"].includes(s.kind));
  const re = /\b([\w$.]+)\.(find|findIndex|filter|some)\(\s*\(?\s*([\w$]+)\s*(?::\s*[\w$<>\[\]]+)?\s*\)?\s*=>\s*[^;\n]{0,80}?\b\3\.(id|_id|studentId|subjectId|examId|classId|sectionId|examSubjectId|scheduleId)\s*===/g;
  let m;
  while ((m = re.exec(src))) {
    const loops = inside(spans, m.index);
    if (!loops.length) continue;
    add(report, file, m.index, { severity: "WARN", category: "PERFORMANCE", rule: "o-n2", title: `Array search inside a loop: ${m[1]}.${m[2]}(... .${m[4]} === ...)`, detail: `Runs once per item of the loop at line ${lineAt(file, loops[loops.length - 1].at)} → slow for big classes (n × n).`, fix: `Build once before the loop: \`const byId = new Map(${m[1]}.map(x => [x.${m[4]}, x]))\` then use \`byId.get(...)\`.` });
  }
}

// ── 4. Frontend-only checks ────────────────────────────────────────────
function frontendChecks(report, file) {
  const raw = read(file);
  const src = code(file);
  // useEffect without dependency array
  for (const m of src.matchAll(/useEffect\(\s*(?:async\s*)?\(\s*\)\s*=>\s*\{/g)) {
    const open = m.index + m[0].length - 1;
    const close = matchBrace(src, open);
    if (close < 0) continue;
    let j = close + 1;
    while (/\s/.test(src[j] || "")) j++;
    if (src[j] === ")") add(report, file, m.index, { severity: "WARN", category: "PERFORMANCE", rule: "effect-no-deps", title: "useEffect without dependency array", detail: "Runs after EVERY render — can refetch data in a loop.", fix: "Add the dependency list, e.g. `}, [examId]);` (or `[]` to run once)." });
  }
  // JSON.parse(localStorage...) inside JSX / expressions → runs every render
  raw.split("\n").forEach((l, i) => {
    const at = l.search(/JSON\.parse\(\s*localStorage\.getItem/);
    if (at >= 0 && !/(=|return|=>)\s*$/.test(l.slice(0, at).trimEnd()) && /<|&&|\|\||\?/.test(l.slice(0, at))) {
      report.add({ severity: "WARN", category: "PERFORMANCE", rule: "localstorage-render", title: "localStorage JSON parsed inside render", file: rel(file), line: i + 1, detail: l.trim().slice(0, 120), fix: "Read it once: `const tenantLocal = useMemo(() => JSON.parse(localStorage.getItem(\"tenant\") || \"{}\"), [])` or use the API data." });
    }
  });
  // sequential API calls in a loop
  const spans = loopSpans(src).filter((s) => s.kind === "for" || s.kind === "while");
  for (const m of src.matchAll(/await\s+(?:axios|api|fetch)\b/g)) {
    if (inside(spans, m.index).length) add(report, file, m.index, { severity: "WARN", category: "PERFORMANCE", rule: "api-in-loop", title: "API call awaited inside a loop", detail: "Requests go one by one — page waits N × request time.", fix: "Use one bulk endpoint, or `await Promise.all(list.map(...))` in small batches." });
  }
  // useState never used
  for (const m of src.matchAll(/const\s*\[\s*([\w$]+)\s*,\s*([\w$]+)\s*\]\s*=\s*useState/g)) {
    const [, v, setter] = m;
    const vUses = (src.match(new RegExp(`\\b${v.replace(/[$]/g, "\\$")}\\b`, "g")) || []).length;
    const sUses = (src.match(new RegExp(`\\b${setter.replace(/[$]/g, "\\$")}\\b`, "g")) || []).length;
    if (vUses <= 1 && sUses <= 1) add(report, file, m.index, { severity: "INFO", category: "UNUSED", rule: "unused-state", title: `State "${v}" is never used`, detail: "", fix: "Delete this useState line." });
    else if (vUses <= 1) add(report, file, m.index, { severity: "INFO", category: "UNUSED", rule: "unread-state", title: `State "${v}" is set but never read`, detail: `${setter} is called but the value is not shown/used — extra re-renders.`, fix: "Delete the state and its setter calls." });
  }
}

// ── 5. Unused imports ───────────────────────────────────────────────────
function unusedImports(report, file) {
  const src = code(file);
  const imports = parseImports(file).filter((i) => i.local && i.imported !== "dynamic");
  let body = src;
  for (const i of imports) body = body.replace(i.stmt, " ".repeat(i.stmt.length));
  for (const i of imports) {
    if (i.local === "React") continue;
    const uses = (body.match(new RegExp(`(?<![\\w$.])${i.local.replace(/[$]/g, "\\$")}\\b`, "g")) || []).length;
    if (uses === 0) report.add({ severity: "INFO", category: "UNUSED", rule: "unused-import", title: `Unused import "${i.local}"`, file: rel(file), line: i.line, detail: `from "${i.spec}"`, fix: "Remove it from the import line." });
  }
}

// ── 6. Unused exports + dead files (needs the whole repo) ───────────────
function usageChecks(report, scopeFiles) {
  const corpus = S.corpus();
  const tokenFiles = new Map();
  const importedFiles = new Set();
  for (const f of corpus) {
    const src = code(f);
    for (const t of new Set(src.match(/[A-Za-z_$][\w$]*/g) || [])) {
      if (!tokenFiles.has(t)) tokenFiles.set(t, new Set());
      tokenFiles.get(t).add(f);
    }
    for (const i of parseImports(f)) if (i.resolved) importedFiles.add(i.resolved);
  }
  const entry = /(?:^|\/)(app|server|main|index)\.(ts|tsx)$/;
  for (const f of scopeFiles) {
    const src = code(f);
    // dead file
    if (!importedFiles.has(f) && !entry.test(rel(f))) {
      report.add({ severity: "WARN", category: "UNUSED", rule: "dead-file", title: "File is not imported anywhere", file: rel(f), line: 1, detail: "No page/route/service uses it — it never runs.", fix: "Delete it (it stays in git history) or wire it up if it was meant to be used." });
    }
    // exports
    const re = /export\s+(?:default\s+)?(?:declare\s+)?(const|let|var|async\s+function|function|class|interface|type|enum)\s+([\w$]+)/g;
    let m;
    while ((m = re.exec(src))) {
      const name = m[2];
      if (/^export\s+default/.test(m[0])) continue;
      const users = [...(tokenFiles.get(name) || [])].filter((x) => x !== f);
      const internal = (src.match(new RegExp(`\\b${name.replace(/[$]/g, "\\$")}\\b`, "g")) || []).length - 1;
      const isType = /interface|type|enum/.test(m[1]);
      if (users.length === 0 && internal <= 0) {
        add(report, f, m.index, { severity: isType ? "INFO" : "WARN", category: "UNUSED", rule: "unused-export", title: `"${name}" is exported but never used anywhere`, detail: "Dead code.", fix: "Delete it." });
      } else if (users.length === 0 && !isType) {
        add(report, f, m.index, { severity: "INFO", category: "UNUSED", rule: "export-internal", title: `"${name}" is only used inside this file`, detail: "", fix: "Remove the `export` keyword." });
      }
    }
  }
}

// ── 7. Duplicates: same helper name in many files + copy-pasted blocks ──
function duplicateChecks(report, scopeFiles) {
  const defs = new Map();
  const fnRe = /(?:export\s+)?(?:default\s+)?(?:async\s+)?function\s+([\w$]+)\s*\(|(?:export\s+)?const\s+([\w$]+)\s*=\s*(?:async\s*)?\(/g;
  const bodies = new Map();
  for (const f of scopeFiles) {
    const src = code(f);
    let m;
    while ((m = fnRe.exec(src))) {
      const name = m[1] || m[2];
      const span = functionSpan(src, m.index, !!m[2]);
      if (!span) continue;
      const body = src.slice(span.bodyStart, span.end + 1);
      const lines = body.split("\n").length;
      const isComponent = /^[A-Z]/.test(name);
      if (!/^(handle|on)[A-Z]/.test(name) && !isComponent && !["fetchData", "load", "init"].includes(name)) {
        if (!defs.has(name)) defs.set(name, []);
        defs.get(name).push({ file: f, line: lineAt(f, m.index), lines });
      }
      const norm = body.replace(/\s+/g, "");
      if (lines >= 8 && norm.length > 300) {
        if (!bodies.has(norm)) bodies.set(norm, []);
        bodies.get(norm).push({ file: f, line: lineAt(f, m.index), name, lines });
      }
      // long backend function
      if (/backend\//.test(rel(f)) && lines > 150) {
        report.add({ severity: lines > 300 ? "WARN" : "INFO", category: "MAINTAINABILITY", rule: "long-function", title: `Function "${name}" is ${lines} lines long`, file: rel(f), line: lineAt(f, m.index), detail: "Too much in one place — bugs hide and code gets copied.", fix: "Split into small helpers (load data / calculate / format)." });
      }
    }
  }
  for (const [name, all] of defs) {
   for (const side of ["backend/", "frontend/"]) {
    const list = all.filter((x) => rel(x.file).startsWith(side) || (side === "frontend/" && !rel(x.file).startsWith("backend/")));
    const files = new Set(list.map((x) => x.file));
    if (files.size < 2) continue;
    const [first, ...rest] = list;
    const sev = /^(fetch|load|get[A-Z]\w*s$|reset|add|remove|update|set|toggle)/.test(name) ? "INFO" : "WARN";
    report.add({ severity: sev, category: "DUPLICATE", rule: "dup-helper", title: `"${name}" is defined in ${files.size} files`, file: rel(first.file), line: first.line, detail: "Also at: " + rest.map((r) => `${rel(r.file)}:${r.line}`).join(", ") + ". Copies drift apart → pages show different numbers.", fix: sev === "INFO" ? "Same small helper in several pages — move it into one shared hook/util (e.g. useExams(), useRows())." : "Keep ONE copy in a shared utils file (or the backend) and import it everywhere." });
   }
  }
  for (const [, list] of bodies) {
    if (list.length < 2) continue;
    const [first, ...rest] = list;
    report.add({ severity: "WARN", category: "DUPLICATE", rule: "dup-function", title: `Identical function body: "${first.name}" (${first.lines} lines)`, file: rel(first.file), line: first.line, detail: "Same code at: " + rest.map((r) => `${r.name} ${rel(r.file)}:${r.line}`).join(", "), fix: "Delete the copies and call one shared function." });
  }

  // copy-pasted blocks (8+ meaningful lines)
  const W = 8;
  const seqs = scopeFiles.map((f) => {
    const out = [];
    code(f).split("\n").forEach((l, i) => {
      const t = l.trim().replace(/\s+/g, " ");
      if (t.length < 14 || /^(import|export \{|\}|\)|\]|<\/)/.test(t) || /^[\s{}()[\];,<>/]*$/.test(t)) return;
      out.push({ t, line: i + 1 });
    });
    return { f, out };
  });
  const win = new Map();
  for (const { f, out } of seqs) {
    for (let i = 0; i + W <= out.length; i++) {
      const key = out.slice(i, i + W).map((x) => x.t).join("\n");
      if (!win.has(key)) win.set(key, []);
      win.get(key).push({ f, i });
    }
  }
  const pairs = new Map();
  for (const [, occ] of win) {
    if (occ.length < 2 || occ.length > 5) continue;
    for (let a = 0; a < occ.length; a++) for (let b = a + 1; b < occ.length; b++) {
      const A = occ[a], B = occ[b];
      if (A.f === B.f && Math.abs(A.i - B.i) < W) continue;
      const k = `${A.f}|${B.f}|${B.i - A.i}`;
      if (!pairs.has(k)) pairs.set(k, []);
      pairs.get(k).push(A.i);
    }
  }
  const regions = [];
  for (const [k, starts] of pairs) {
    const [fa, fb, off] = k.split("|");
    starts.sort((x, y) => x - y);
    let s = starts[0], prev = starts[0];
    const flush = () => regions.push({ fa, fb, ia: s, ja: prev + W - 1, off: Number(off) });
    for (let i = 1; i < starts.length; i++) { if (starts[i] === prev + 1) prev = starts[i]; else { flush(); s = prev = starts[i]; } }
    flush();
  }
  const seqOf = new Map(seqs.map((x) => [x.f, x.out]));
  regions
    .map((r) => ({ ...r, size: r.ja - r.ia + 1 }))
    .filter((r) => r.size >= 10)
    .sort((a, b) => b.size - a.size)
    .slice(0, 40)
    .forEach((r) => {
      const A = seqOf.get(r.fa), B = seqOf.get(r.fb);
      const aStart = A[r.ia].line, aEnd = A[r.ja].line;
      const bStart = B[r.ia + r.off].line, bEnd = B[Math.min(r.ja + r.off, B.length - 1)].line;
      report.add({ severity: r.size >= 25 ? "WARN" : "INFO", category: "DUPLICATE", rule: "dup-block", title: `Copy-pasted block (${aEnd - aStart + 1} lines)`, file: rel(r.fa), line: aStart, detail: `Lines ${aStart}-${aEnd} are the same as ${rel(r.fb)}:${bStart}-${bEnd}`, fix: "Move it into one shared function/component and use it in both places." });
    });
}

// ── 8. Routes: guards, duplicates, shadowing, controller mismatches ─────
function routeChecks(report) {
  const routes = getRoutes();
  const writeGuarded = (r) => r.guards.some((g) => GUARD_NAMES.test(g)) || r.routerUse.some((g) => /allowRoles|requirePermission/.test(g));
  for (const r of routes) {
    const where = { file: r.file, line: r.line };
    if (["POST", "PUT", "PATCH", "DELETE"].includes(r.method) && !writeGuarded(r)) {
      report.add({ ...where, severity: "WARN", category: "SECURITY", rule: "write-no-role", title: `${r.key} has no role/permission check`, detail: "Any logged-in staff user can call it.", fix: "Add `allowRoles(\"ADMIN\", \"SUPER_ADMIN\")` or `requirePermission(\"marks.entry\")` before the handler." });
    }
    if (r.handler && r.handlerFile && r.handlerExported === false) {
      report.add({ ...where, severity: "ERROR", category: "BROKEN", rule: "handler-missing", title: `Handler "${r.handler}" not found in ${r.handlerFile}`, detail: "", fix: "Export the function or fix the import name." });
    }
    // controller reads a :param the route doesn't have
    for (const p of r.params) {
      const fallback = new RegExp(`req\\.params\\.${p}\\s*\\|\\||\\|\\|\\s*req\\.params\\.${p}\\b`).test(r.handlerBody || "");
      if (!r.paramNames.includes(p) && !fallback) report.add({ file: r.handlerFile || r.file, line: r.handlerLine || r.line, severity: "ERROR", category: "BROKEN", rule: "param-mismatch", title: `Controller reads req.params.${p} but route is "${r.path}"`, detail: `Route params: ${r.paramNames.join(", ") || "none"} → ${p} is always undefined.`, fix: `Rename the route param to :${p} or read req.params.${r.paramNames[0] || "id"} in the controller.` });
    }
    // missing await on service call
    if (r.handlerBody) {
      for (const m of r.handlerBody.matchAll(/(?:(?:const|let)\s+[\w${}\[\],\s]+=\s*|res\.json\(\s*)([\w$]+Service)\s*\(/g)) {
        if (/await\s*$/.test(r.handlerBody.slice(Math.max(0, m.index), m.index + m[0].length - m[1].length - 1))) continue;
        report.add({ file: r.handlerFile, line: r.handlerLine, severity: "ERROR", category: "BROKEN", rule: "missing-await", title: `${m[1]}() called without await in ${r.handler}`, detail: "Response gets a Promise / errors are not caught.", fix: `Write \`await ${m[1]}(...)\`.` });
      }
    }
  }
  // duplicate / shadowed routes
  for (let i = 0; i < routes.length; i++) {
    const r = routes[i];
    const sample = r.path.replace(/:([\w$]+)/g, "SAMPLE_$1");
    for (let j = 0; j < i; j++) {
      const e = routes[j];
      if (e.method !== r.method || e.file !== r.file) continue;
      const shape = (p) => p.replace(/:[\w$]+/g, ":p");
      if (shape(e.path) === shape(r.path)) {
        report.add({ file: r.file, line: r.line, severity: "ERROR", category: "DUPLICATE", rule: "dup-route", title: `${r.method} ${r.path} is declared twice`, detail: `First at ${e.file}:${e.line} (${e.handler}) — this one (${r.handler}) never runs.`, fix: "Delete one of them." });
        break;
      }
      if (e.regex.test(sample) && e.paramNames.length > 0) {
        report.add({ file: r.file, line: r.line, severity: "ERROR", category: "BROKEN", rule: "shadowed-route", title: `${r.method} ${r.path} is hidden by an earlier route`, detail: `${e.method} ${e.path} at line ${e.line} matches first, so ${r.handler} is never reached.`, fix: "Move this route ABOVE the dynamic /:id route." });
        break;
      }
    }
  }
  // exported controller functions with no route
  const all = getAllRoutes();
  const routed = new Set(all.map((r) => `${r.handlerFile}|${r.handler}`));
  const ctrlFiles = new Set(routes.map((r) => r.handlerFile).filter(Boolean));
  for (const cf of ctrlFiles) {
    if (!/controller/i.test(cf)) continue;
    const f = abs(cf);
    const src = code(f);
    for (const m of src.matchAll(/export\s+(?:const|async\s+function|function)\s+([\w$]+)/g)) {
      if (routed.has(`${cf}|${m[1]}`)) continue;
      if ((src.match(new RegExp(`\\b${m[1].replace(/[$]/g, "\\$")}\\b`, "g")) || []).length > 1) continue; // used inside the file
      add(report, f, m.index, { severity: "WARN", category: "UNUSED", rule: "unrouted-controller", title: `Controller "${m[1]}" has no route`, detail: "Nobody can call it.", fix: "Delete it, or add the route if a page needs it." });
    }
  }
}

// ── 9. Frontend ↔ backend: broken calls, unused endpoints, dead pages ───
function apiLinkChecks(report) {
  const routes = getRoutes();
  const used = new Set();
  for (const f of S.frontendCorpus()) {
    for (const c of apiCallsIn(f)) {
      const concrete = c.url.replace(/:p/g, "x1");
      const { route, otherMethod } = matchRoute(c.method, concrete);
      if (route) { used.add(route.key); continue; }
      if (otherMethod) used.add(otherMethod.key);
      const inScope = S.frontendScope().includes(f);
      if (!inScope && !otherMethod) continue; // non-exam page calling something else under /api/report etc.
      const dynamicTail = /:p$/.test(c.url);
      report.add({ file: c.file, line: c.line, severity: dynamicTail && !otherMethod ? "WARN" : "ERROR", category: "BROKEN", rule: "missing-endpoint",
        title: otherMethod ? `Page calls ${c.method} ${c.url} but backend only has ${otherMethod.method}` : `Page calls ${c.method || "?"} ${c.url} — no such backend route`,
        detail: otherMethod ? `Backend route: ${otherMethod.key} at ${otherMethod.file}:${otherMethod.line}` : "Request will get 404 → button/page silently fails.",
        fix: otherMethod ? `Change the call to axios.${otherMethod.method.toLowerCase()} or add a ${c.method} route.` : "Fix the URL, or add the route in exam.routes.ts." });
    }
  }
  for (const r of routes) {
    if (!used.has(r.key)) report.add({ file: r.file, line: r.line, severity: "INFO", category: "UNUSED", rule: "unused-endpoint", title: `${r.key} is not called by any page`, detail: `Handler: ${r.handler || "inline"}`, fix: "If no app/portal uses it, delete the route + controller + service code." });
  }
  // pages imported in App.tsx but never used in a <Route>
  const app = abs(S.APP_TSX);
  if (exists(app)) {
    const src = code(app);
    const scope = new Set(S.frontendScope().map(rel));
    for (const imp of examPages().appImports) {
      if (!scope.has(imp.file)) continue;
      const uses = (src.match(new RegExp(`\\b${imp.name}\\b`, "g")) || []).length;
      if (uses <= 1) report.add({ file: S.APP_TSX, line: imp.line, severity: "WARN", category: "UNUSED", rule: "page-no-route", title: `Page "${imp.name}" is imported but has no <Route>`, detail: imp.file, fix: "Add a route for it or delete the import and the page file." });
    }
  }
}

// ── 10. Old one-off scripts not used by package.json ────────────────────
function scriptChecks(report) {
  for (const side of ["backend", "frontend"]) {
    const pkg = abs(`${side}/package.json`);
    if (!exists(pkg)) continue;
    const scripts = JSON.stringify(JSON.parse(read(pkg)).scripts || {});
    for (const f of walk(abs(`${side}/scripts`), [".js", ".cjs", ".mjs", ".ts"])) {
      const name = path.basename(f);
      if (scripts.includes(name)) continue;
      const exam = /exam|result|marks|report-card|grade|seating|admit|master-table/i.test(name);
      if (!exam) continue;
      report.add({ file: rel(f), line: 1, severity: "WARN", category: "UNUSED", rule: "orphan-script", title: `Script "${name}" is not used by ${side}/package.json`, detail: exam ? "Exam-related one-off/debug script." : "", fix: "Delete it if it was a one-time fix (git keeps the history)." });
    }
  }
}

function runStatic(report, log = () => {}) {
  const models = parseSchema();
  const back = S.backendScope();
  const front = S.frontendScope();
  log(`Scanning ${back.length} backend + ${front.length} frontend exam files...`);
  for (const f of back) { fileChecks(report, f, true); prismaChecks(report, f, models); quadraticChecks(report, f); unusedImports(report, f); }
  for (const f of front) { fileChecks(report, f, false); frontendChecks(report, f); quadraticChecks(report, f); unusedImports(report, f); }
  log("Checking routes...");
  routeChecks(report);
  log("Checking page ↔ API links...");
  apiLinkChecks(report);
  log("Looking for unused + duplicate code...");
  usageChecks(report, [...back, ...front]);
  duplicateChecks(report, [...back, ...front]);
  scriptChecks(report);
  report.meta.routes = getRoutes().length;
  report.meta.files = back.length + front.length;
}

module.exports = { runStatic, parseSchema };
void fs;
