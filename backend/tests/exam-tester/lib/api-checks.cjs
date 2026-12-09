"use strict";
// Live API flow test: logs in, walks every exam endpoint with real ids, and
// cross-checks numbers between Results, single/bulk report card, consolidated.
// Read-only by default. `--write` only touches the exam in `writeExamId`.
const { getRoutes, matchRoute, locate } = require("./routes.cjs");
const { examPages, pageFiles, apiCallsIn } = require("./pages.cjs");

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const isObj = (x) => x && typeof x === "object" && !Array.isArray(x);
const num = (x) => (x === null || x === undefined || x === "" ? null : Number(x));
const near = (a, b, tol = 0.05) => a === null || b === null || Math.abs(a - b) <= tol;

function arrayOf(json) {
  if (Array.isArray(json)) return json;
  if (!isObj(json)) return [];
  for (const k of ["data", "items", "rows", "results", "exams", "list"]) {
    const v = json[k];
    if (Array.isArray(v)) return v;
    if (isObj(v)) { const inner = arrayOf(v); if (inner.length) return inner; }
  }
  return [];
}
const unwrap = (json) => (isObj(json) && "data" in json ? json.data : json);

class Api {
  constructor(cfg, report) { this.cfg = cfg; this.report = report; this.token = null; this.yearId = null; this.results = new Map(); this.dead = false; }
  async call(method, url, { body, token = this.token, year = this.yearId, quiet } = {}) {
    if (this.dead) return { status: 0, error: new Error("backend unreachable") };
    const t0 = Date.now();
    let res, json = null, size = 0, ct = "", error = null;
    try {
      const headers = {};
      if (token) headers.Authorization = `Bearer ${token}`;
      if (year) headers["x-academic-year-id"] = year;
      if (body) headers["Content-Type"] = "application/json";
      res = await fetch(this.cfg.baseUrl + url, { method, headers, body: body ? JSON.stringify(body) : undefined, signal: AbortSignal.timeout(this.cfg.timeoutMs) });
      ct = res.headers.get("content-type") || "";
      const buf = Buffer.from(await res.arrayBuffer());
      size = buf.length;
      if (ct.includes("json")) { try { json = JSON.parse(buf.toString("utf8")); } catch { json = null; } }
    } catch (e) { error = e; }
    const out = { method, url, status: res ? res.status : 0, json, size, ms: Date.now() - t0, ct, error };
    if (!quiet) this.report.timings.push({ method, url, status: out.status, ms: out.ms, size });
    if (out.status === 429) {
      this.report.add({ severity: "WARN", category: "OTHER", rule: "rate-limit", title: "Rate limited (429) — stopped API tests", file: "backend/src/middleware/rateLimit.ts", line: 1, detail: url, fix: "Wait 15 minutes and run again." });
      this.dead = true;
    }
    if (out.status === 0 && error && /ECONNREFUSED|fetch failed|ENOTFOUND/i.test(String(error.cause?.code || error.message))) this.dead = true;
    await sleep(this.cfg.delayMs);
    return out;
  }
}

// ── issue helpers ─────────────────────────────────────────────────────
function issueAt(report, route, o) {
  const loc = locate(route);
  report.add({ file: loc.file || "backend/src/modules/exam/exam.routes.ts", line: loc.line || 1, ...o, detail: [o.detail, loc.chain && `Code path: ${loc.chain}`].filter(Boolean).join("\n") });
}
function routeFor(method, url) { return matchRoute(method, url.split("?")[0]).route; }

// Walk any JSON and flag NaN / undefined / impossible marks.
function scanValues(report, route, url, json) {
  const bad = [];
  const walk = (v, p, depth) => {
    if (depth > 8 || bad.length > 8) return;
    if (typeof v === "number" && !Number.isFinite(v)) bad.push(`${p} = ${v}`);
    if (typeof v === "string" && /^(NaN|undefined|null|Invalid Date|Infinity)$/.test(v.trim())) bad.push(`${p} = "${v}"`);
    if (Array.isArray(v)) { v.slice(0, 200).forEach((x, i) => walk(x, `${p}[${i}]`, depth + 1)); return; }
    if (isObj(v)) {
      const mo = num(v.marksObtained), mx = num(v.maxMarks);
      const absent = v.isAbsent === true || (v.status && /ABSENT|LEAVE|MEDICAL/.test(String(v.attendanceStatus || "")));
      if (mo !== null && mx !== null && mx > 0 && !absent && (mo < 0 || mo > mx)) bad.push(`${p}: marks ${mo} / max ${mx}`);
      if (typeof v.percentage === "number" && (v.percentage < 0 || v.percentage > 100.01)) bad.push(`${p}.percentage = ${v.percentage}`);
      for (const [k, x] of Object.entries(v)) walk(x, p ? `${p}.${k}` : k, depth + 1);
    }
  };
  walk(json, "", 0);
  if (bad.length) issueAt(report, route, { severity: "ERROR", category: "CORRECTNESS", rule: "bad-values", title: `Wrong values in response of ${url.split("?")[0]}`, detail: bad.slice(0, 8).join("\n"), fix: "A field is missing or divided by 0 / marks above max. Check the calculation in the service shown below." });
}

function judge(report, cfg, r, route) {
  const name = `${r.method} ${r.url.split("?")[0]}`;
  const msg = r.json && (r.json.message || r.json.error);
  if (r.status === 0) {
    report.add({ severity: "ERROR", category: "BROKEN", rule: "unreachable", title: `Backend not reachable at ${cfg.baseUrl}`, file: "backend/src/server.ts", line: 1, detail: String(r.error && (r.error.cause?.code || r.error.message)), fix: "Start the backend (`npm run dev` in backend) or set baseUrl in tests/exam-tester/config.local.json." });
    return false;
  }
  if (r.status >= 500) { issueAt(report, route, { severity: "ERROR", category: "BROKEN", rule: "http-500", title: `${name} → ${r.status} server error`, detail: `Message: ${msg || "(none)"}`, fix: "The service throws for this data. Read the backend console for the stack trace; the code path is below." }); return false; }
  if (r.status === 404) { issueAt(report, route, { severity: "WARN", category: "BROKEN", rule: "http-404", title: `${name} → 404`, detail: `Message: ${msg || "route not found"}`, fix: "If the route exists, the record wasn't found for the test ids — otherwise the URL is wrong." }); return false; }
  if (r.status === 401 || r.status === 403) { issueAt(report, route, { severity: "WARN", category: "SECURITY", rule: "admin-denied", title: `${name} → ${r.status} for the admin test user`, detail: `Message: ${msg || ""}`, fix: "Give the role the needed permission (marks.view / exams.view) or check the guard on this route." }); return false; }
  if (r.status >= 400) { issueAt(report, route, { severity: "WARN", category: "BROKEN", rule: "http-400", title: `${name} → ${r.status}`, detail: `Message: ${msg || ""}`, fix: "The page must send these parameters; check the controller's required fields." }); return false; }
  if (r.json && r.json.success === false) { issueAt(report, route, { severity: "ERROR", category: "BROKEN", rule: "success-false", title: `${name} returned success:false with 200`, detail: msg || "", fix: "Return a proper error status, or fix the failure." }); return false; }
  if (r.ms > cfg.verySlowMs) issueAt(report, route, { severity: "ERROR", category: "PERFORMANCE", rule: "very-slow", title: `${name} took ${(r.ms / 1000).toFixed(1)}s`, detail: `Limit ${cfg.verySlowMs} ms.`, fix: "Look for DB queries inside loops / array .find inside loops in the service (see PERFORMANCE items for the same file)." });
  else if (r.ms > cfg.slowMs) issueAt(report, route, { severity: "WARN", category: "PERFORMANCE", rule: "slow", title: `${name} took ${r.ms} ms`, detail: `Limit ${cfg.slowMs} ms.`, fix: "Run queries in parallel (Promise.all), batch with `in: [...]`, select fewer fields." });
  if (r.size > 2_000_000) issueAt(report, route, { severity: "WARN", category: "PERFORMANCE", rule: "big-response", title: `${name} sent ${(r.size / 1e6).toFixed(1)} MB`, detail: "", fix: "Send only needed fields; paginate lists." });
  if (r.json) scanValues(report, route, r.url, r.json);
  return true;
}

// ── data consistency checks ──────────────────────────────────────────
function checkResults(report, rows, route) {
  if (!rows.length) return;
  const seen = new Set();
  const groups = new Map();
  for (const r of rows) {
    if (seen.has(r.studentId)) issueAt(report, route, { severity: "ERROR", category: "DUPLICATE", rule: "dup-result", title: "Same student twice in Results", detail: `studentId ${r.studentId} (${r.studentName || ""})`, fix: "Generate Results must delete old rows before inserting (one transaction)." });
    seen.add(r.studentId);
    const pct = num(r.percentage), tot = num(r.totalMarks), max = num(r.totalMaxMarks);
    if (max && !near(pct, (tot / max) * 100, 0.06)) issueAt(report, route, { severity: "ERROR", category: "CORRECTNESS", rule: "pct-wrong", title: `Percentage wrong for ${r.studentName || r.studentId}`, detail: `${tot}/${max} = ${((tot / max) * 100).toFixed(2)}% but stored ${pct}%`, fix: "Recalculate % from total/max in generateResultService." });
    if (r.status === "PASS" && num(r.failedSubjects) > 0) issueAt(report, route, { severity: "ERROR", category: "CORRECTNESS", rule: "pass-with-fail", title: `${r.studentName || r.studentId} is PASS with ${r.failedSubjects} failed subject(s)`, detail: "", fix: "Overall status must be FAIL when any subject fails." });
    if (r.status === "FAIL" && r.division) issueAt(report, route, { severity: "WARN", category: "CORRECTNESS", rule: "fail-division", title: `${r.studentName || r.studentId} is FAIL but has division "${r.division}"`, detail: "", fix: "Division only for PASS students." });
    const g = r.sectionId || "_";
    if (!groups.has(g)) groups.set(g, []);
    groups.get(g).push(r);
  }
  let wrong = 0; const ex = [];
  for (const list of groups.values()) {
    for (const r of list) {
      if (r.rank === null || r.rank === undefined) continue;
      const expected = 1 + list.filter((o) => num(o.percentage) > num(r.percentage) + 1e-9).length;
      if (Number(r.rank) !== expected) { wrong++; if (ex.length < 5) ex.push(`${r.studentName || r.studentId}: ${r.percentage}% rank ${r.rank}, expected ${expected}`); }
    }
  }
  if (wrong) issueAt(report, route, { severity: "ERROR", category: "CORRECTNESS", rule: "rank-wrong", title: `${wrong} wrong rank(s) in Results (section-wise, ties 1,1,3)`, detail: ex.join("\n"), fix: "Regenerate results. If still wrong, check sectionCompetitionRanks in exam.service.ts." });
}

function cardSummary(card) {
  const s = card && (card.summary || card);
  return s ? { totalMarks: num(s.totalMarks), totalMaxMarks: num(s.totalMaxMarks), percentage: num(s.percentage), grade: s.grade ?? null, rank: num(s.rank), status: s.status ?? null, subjects: (card.subjectMarks || []).length } : null;
}

function checkCard(report, card, label, route) {
  const subs = card.subjectMarks || [];
  const s = card.summary || {};
  const names = subs.map((x) => x.subjectName);
  const dups = names.filter((n, i) => names.indexOf(n) !== i);
  if (dups.length) issueAt(report, route, { severity: "ERROR", category: "DUPLICATE", rule: "dup-subject", title: `${label}: subject listed twice`, detail: [...new Set(dups)].join(", "), fix: "resolveExamSubjectRows must de-duplicate by subject id/name." });
  if (names.includes("Unknown")) issueAt(report, route, { severity: "WARN", category: "CORRECTNESS", rule: "unknown-subject", title: `${label}: subject shows "Unknown"`, detail: "Exam subject points to a deleted/missing subject.", fix: "Remove the subject from Add Subjects or restore it." });
  if (!subs.length) return;
  const tot = subs.reduce((a, x) => a + (x.isAbsent ? 0 : num(x.marksObtained) || 0), 0);
  const max = subs.reduce((a, x) => a + (num(x.maxMarks) || 0), 0);
  if (s.totalMarks !== undefined && !near(tot, num(s.totalMarks), 0.02)) issueAt(report, route, { severity: "ERROR", category: "CORRECTNESS", rule: "card-total", title: `${label}: total ≠ sum of subjects`, detail: `Subjects add up to ${tot}, card shows ${s.totalMarks}`, fix: "Total must be the sum of the subject rows shown." });
  if (s.totalMaxMarks !== undefined && !near(max, num(s.totalMaxMarks), 0.02)) issueAt(report, route, { severity: "ERROR", category: "CORRECTNESS", rule: "card-max", title: `${label}: max total ≠ sum of subject max`, detail: `${max} vs ${s.totalMaxMarks}`, fix: "Use the same subject list for rows and totals." });
  if (s.status === "PASS" && subs.some((x) => x.status === "FAIL")) issueAt(report, route, { severity: "ERROR", category: "CORRECTNESS", rule: "card-pass-fail", title: `${label}: PASS but a subject is FAIL`, detail: subs.filter((x) => x.status === "FAIL").map((x) => x.subjectName).join(", "), fix: "Overall FAIL when any subject fails." });
}

function compare(report, a, b, labelA, labelB, route, keys) {
  const diffs = keys.filter((k) => {
    const x = a[k], y = b[k];
    if (x === null || x === undefined || y === null || y === undefined) return false;
    return typeof x === "number" || typeof y === "number" ? !near(num(x), num(y), 0.02) : String(x) !== String(y);
  });
  if (diffs.length) issueAt(report, route, { severity: "ERROR", category: "CORRECTNESS", rule: "mismatch", title: `${labelA} and ${labelB} show different numbers`, detail: diffs.map((k) => `${k}: ${a[k]} vs ${b[k]}`).join("\n"), fix: "Both must come from the same function. Find where they are calculated separately and use one." });
}

// ── main flow ─────────────────────────────────────────────────────────
async function runApi(report, cfg, log = () => {}) {
  const api = new Api(cfg, report);
  const routes = getRoutes();
  const done = new Map(); // route.key -> response

  // 0. security without login
  const anon = await api.call("GET", "/api/exam", { token: null });
  if (anon.status === 0) { judge(report, cfg, anon, null); return; }
  if (anon.status !== 401 && anon.status !== 403) issueAt(report, routeFor("GET", "/api/exam"), { severity: "ERROR", category: "SECURITY", rule: "no-auth", title: `GET /api/exam without login → ${anon.status} (expected 401)`, detail: "", fix: "authMiddleware must run on every exam route." });
  else report.pass("Exam API refuses requests without login");

  // 1. login (or use the token from your browser)
  if (cfg.token) {
    api.token = cfg.token;
    const who = await api.call("GET", "/api/exam", { quiet: true });
    if (who.status === 401) { report.add({ severity: "ERROR", category: "BROKEN", rule: "login", title: "Browser login token is expired", file: "backend/src/middleware/auth.middleware.ts", line: 1, detail: "", fix: "Log in again in the browser and re-run." }); return; }
    report.pass("Using login from your browser");
  } else {
  log("Logging in...");
  const login = await api.call("POST", "/api/auth/login", { body: { email: cfg.email, password: cfg.password }, token: null });
  api.token = login.json && (login.json.token || login.json.data?.token);
  if (!api.token) {
    report.add({ severity: "ERROR", category: "BROKEN", rule: "login", title: `Login failed for ${cfg.email} (${login.status})`, file: "backend/src/modules/auth/auth.controller.ts", line: 1, detail: login.json?.message || "", fix: "Check email/password in tests/exam-tester/config.local.json (an ADMIN user)." });
    return;
  }
  report.pass(`Logged in as ${cfg.email}`);
  }

  // 2. pick an exam
  const ctx = { scope: "full" };
  if (cfg.academicYearId) api.yearId = cfg.academicYearId;
  const list = await api.call("GET", "/api/exam");
  judge(report, cfg, list, routeFor("GET", "/api/exam"));
  done.set("GET /api/exam", list);
  const exams = arrayOf(list.json);
  let examId = cfg.examId;
  if (!examId) {
    for (const e of exams.slice(0, 15)) {
      const r = await api.call("GET", `/api/exam/${e.id}/results`, { quiet: true });
      if (arrayOf(r.json).length) { examId = e.id; break; }
    }
    examId = examId || (exams[0] && exams[0].id);
  }
  if (!examId) { report.skip("API flow", "No exam found for this user/year. Set examId in config.local.json."); return; }
  ctx.id = ctx.examId = examId;

  const detail = await api.call("GET", `/api/exam/${examId}`);
  done.set("GET /api/exam/:id", detail);
  const exam = unwrap(detail.json) || {};
  ctx.classId = exam.classId || exam.class?.id;
  ctx.academicYearId = exam.academicYearId || exam.academicYear?.id;
  if (ctx.academicYearId) api.yearId = ctx.academicYearId;
  ctx.sectionId = exam.sectionId || undefined;
  report.meta.exam = `${exam.name || examId} (${examId})`;
  log(`Testing exam: ${report.meta.exam}`);

  const resultsRes = await api.call("GET", `/api/exam/${examId}/results`);
  done.set("GET /api/exam/:id/results", resultsRes);
  const results = arrayOf(resultsRes.json);
  const outdated = !!(resultsRes.json && resultsRes.json.resultsOutdated);
  if (outdated) issueAt(report, routeFor("GET", `/api/exam/${examId}/results`), { severity: "WARN", category: "DATA", rule: "results-outdated", title: "Marks changed after results were generated", detail: "Results page / report cards may show old numbers.", fix: "Open Results → Generate Results again." });
  let studentIds = results.map((r) => r.studentId).filter(Boolean);
  if (!studentIds.length) {
    const marks = await api.call("GET", `/api/exam/${examId}/marks`, { quiet: true });
    const ids = new Set();
    JSON.stringify(marks.json || {}, (k, v) => { if (k === "studentId" && typeof v === "string") ids.add(v); return v; });
    studentIds = [...ids];
    report.skip("Results checks", "No results generated for this exam yet.");
  }
  ctx.studentId = studentIds[0];
  ctx.studentIds = ctx.students = studentIds.slice(0, cfg.maxStudents).join(",");
  ctx.sectionId = ctx.sectionId || (results.find((r) => r.sectionId) || {}).sectionId;
  const sched = await api.call("GET", `/api/exam/${examId}/schedule`, { quiet: true });
  ctx.scheduleId = (arrayOf(sched.json)[0] || {}).id;
  const tpl = await api.call("GET", `/api/exam/${examId}/report-card-template`, { quiet: true });
  ctx.templateId = (unwrap(tpl.json) || {}).id;
  report.meta.ctx = ctx;

  // 3. every GET route
  log(`Calling ${routes.filter((r) => r.method === "GET").length} GET endpoints...`);
  for (const r of routes) {
    if (r.method !== "GET" || done.has(r.key)) continue;
    const missing = r.paramNames.filter((p) => !ctx[p]);
    if (missing.length) { report.skip(r.key, `no test value for :${missing.join(", :")}`); continue; }
    let url = r.path.replace(/:([\w$]+)/g, (_, p) => encodeURIComponent(ctx[p]));
    const qs = new URLSearchParams();
    for (const q of r.query) if (ctx[q] !== undefined && ctx[q] !== null) qs.set(q, ctx[q]);
    if (/report-cards-bulk|consolidated-report-bulk|admit-cards\/bulk/.test(r.path)) { if (!qs.has("studentIds") && ctx.studentIds) qs.set("studentIds", ctx.studentIds); if (!qs.has("examId")) qs.set("examId", ctx.examId); }
    if (qs.toString()) url += "?" + qs.toString();
    const res = await api.call("GET", url);
    done.set(r.key, res);
    if (judge(report, cfg, res, r)) report.pass(r.key, `${res.status} in ${res.ms} ms`);
    if (api.dead) return;
  }

  // 4. cross-checks
  log("Cross-checking numbers between pages...");
  const resultsRoute = routeFor("GET", `/api/exam/${examId}/results`);
  checkResults(report, results, routeFor("POST", `/api/exam/${examId}/generate-results`) || resultsRoute);
  const single = done.get("GET /api/exam/:examId/report-card/:studentId");
  const bulk = done.get("GET /api/exam/:examId/report-cards-bulk");
  const cardRoute = routeFor("GET", `/api/exam/${examId}/report-card/x`);
  const bulkRoute = routeFor("GET", `/api/exam/${examId}/report-cards-bulk`);
  const singleCard = single && unwrap(single.json);
  if (isObj(singleCard)) {
    checkCard(report, singleCard, "Report card", cardRoute);
    const bulkCards = bulk ? arrayOf(bulk.json) : [];
    bulkCards.forEach((c) => checkCard(report, c, `Bulk report card (${c.student?.name || ""})`, bulkRoute));
    const twin = bulkCards.find((c) => (c.student?.id || c.studentId) === ctx.studentId);
    if (twin) compare(report, cardSummary(singleCard), cardSummary(twin), "Single report card", "Bulk report card", bulkRoute, ["totalMarks", "totalMaxMarks", "percentage", "grade", "rank", "status", "subjects"]);
    const row = results.find((r) => r.studentId === ctx.studentId);
    if (row && !outdated) compare(report, { totalMarks: num(row.totalMarks), totalMaxMarks: num(row.totalMaxMarks), percentage: num(row.percentage), grade: row.grade, rank: num(row.rank), status: row.status }, cardSummary(singleCard), "Results page", "Report card", cardRoute, ["totalMarks", "totalMaxMarks", "percentage", "grade", "rank", "status"]);
    if (!twin && bulkCards.length === 0 && bulk) report.skip("Single vs bulk card", "Bulk endpoint returned no cards.");
  }
  const cs = done.get("GET /api/exam/consolidated-report/:studentId");
  const cb = done.get("GET /api/exam/consolidated-report-bulk");
  const cons = cs && unwrap(cs.json);
  const consBulk = cb ? arrayOf(cb.json) : [];
  if (isObj(cons) && consBulk.length) {
    const twin = consBulk.find((c) => (c.student?.id) === (cons.student?.id || ctx.studentId)) || consBulk[0];
    const pick = (c) => ({ grand: num(c.grandTotal?.totalMarks ?? c.grandTotalMarks ?? c.totalMarks), max: num(c.grandTotal?.totalMaxMarks ?? c.grandTotalMaxMarks), pct: num(c.grandTotal?.percentage ?? c.overallPercentage ?? c.percentage), grade: c.grandTotal?.grade ?? c.overallGrade ?? null, rank: num(c.grandTotal?.rank ?? c.rank), status: c.grandTotal?.status ?? c.overallStatus ?? null, subjects: (c.subjects || c.subjectsReport || []).length });
    compare(report, pick(cons), pick(twin), "Consolidated card (single)", "Consolidated card (bulk)", routeFor("GET", "/api/exam/consolidated-report-bulk"), ["grand", "max", "pct", "grade", "rank", "status", "subjects"]);
  }

  // 5. role checks
  for (const [role, email, password] of [["STUDENT", cfg.studentEmail, cfg.studentPassword], ["PARENT", cfg.parentEmail, cfg.parentPassword]]) {
    if (!email) { report.skip(`${role} blocked from exam API`, `set ${role.toLowerCase()}Email in config.local.json`); continue; }
    const l = await api.call("POST", "/api/auth/login", { body: { email, password }, token: null, quiet: true });
    const t = l.json && (l.json.token || l.json.data?.token);
    if (!t) { report.skip(`${role} blocked from exam API`, `login failed for ${email}`); continue; }
    const r = await api.call("GET", `/api/exam/${examId}/results`, { token: t });
    if (r.status === 200) issueAt(report, resultsRoute, { severity: "ERROR", category: "SECURITY", rule: "role-leak", title: `${role} can open exam results of the whole class`, detail: `GET /api/exam/${examId}/results → 200`, fix: "staffOnly middleware in exam.routes.ts must block STUDENT/PARENT." });
    else report.pass(`${role} blocked from exam API (${r.status})`);
  }
  if (cfg.teacherEmail && cfg.teacherForeignExamId) {
    const l = await api.call("POST", "/api/auth/login", { body: { email: cfg.teacherEmail, password: cfg.teacherPassword }, token: null, quiet: true });
    const t = l.json && (l.json.token || l.json.data?.token);
    if (t) {
      const r = await api.call("GET", `/api/exam/${cfg.teacherForeignExamId}/marks`, { token: t });
      if (r.status === 200) issueAt(report, routeFor("GET", `/api/exam/x/marks`), { severity: "ERROR", category: "SECURITY", rule: "teacher-scope", title: "Teacher can open marks of a class they don't teach", detail: `exam ${cfg.teacherForeignExamId} → 200`, fix: "Check teacherExamGuard in exam-teacher-scope.middleware.ts." });
      else report.pass(`Teacher blocked from other class (${r.status})`);
    }
  } else report.skip("Teacher scope", "set teacherEmail + teacherPassword + teacherForeignExamId in config.local.json");

  // 6. write tests (only on the exam you name)
  if (cfg.write) await writeTests(api, report, cfg, log);
  else report.skip("Write tests (marks validation, Generate Results)", "run with --write and set writeExamId (use a TEST exam)");

  // 7. per-page status
  pageStatus(report, done, ctx);
}

async function writeTests(api, report, cfg, log) {
  const id = cfg.writeExamId;
  if (!id) { report.skip("Write tests", "set writeExamId in config.local.json"); return; }
  log(`Write tests on exam ${id}...`);
  const subs = arrayOf((await api.call("GET", `/api/exam/${id}/subjects`, { quiet: true })).json);
  const res = arrayOf((await api.call("GET", `/api/exam/${id}/results`, { quiet: true })).json);
  let studentId = (res[0] || {}).studentId;
  if (!studentId) {
    const mk = await api.call("GET", `/api/exam/${id}/marks`, { quiet: true });
    JSON.stringify(mk.json || {}, (k, v) => { if (!studentId && k === "studentId") studentId = v; return v; });
  }
  const subjectId = (subs[0] || {}).subjectId || (subs[0] || {}).id;
  const route = routeFor("POST", `/api/exam/${id}/marks/student`);
  if (studentId && subjectId) {
    const r = await api.call("POST", `/api/exam/${id}/marks/student`, { body: { studentId, marks: [{ subjectId, marksObtained: 99999, status: "PRESENT" }] } });
    if (r.status >= 200 && r.status < 300) issueAt(report, route, { severity: "ERROR", category: "CORRECTNESS", rule: "marks-validation", title: "Server ACCEPTED 99999 marks", detail: `student ${studentId}, subject ${subjectId} now has 99999 — fix it in Marks Entry.`, fix: "validateMarksPayload must reject marks above the subject max." });
    else report.pass("Marks above max are refused", `${r.status}`);
    const r2 = await api.call("POST", `/api/exam/${id}/marks/student`, { body: { studentId, marks: [{ subjectId: "000000000000000000000000", marksObtained: 1, status: "PRESENT" }] } });
    if (r2.status >= 200 && r2.status < 300) issueAt(report, route, { severity: "ERROR", category: "SECURITY", rule: "subject-validation", title: "Server accepted marks for a subject that doesn't exist", detail: "", fix: "validateMarksPayload must check the subject belongs to the exam's class." });
    else report.pass("Marks for unknown subject are refused", `${r2.status}`);
  } else report.skip("Marks validation", "write exam has no subjects/students");
  const gRoute = routeFor("POST", `/api/exam/${id}/generate-results`);
  const g = await api.call("POST", `/api/exam/${id}/generate-results`);
  const msg = String(g.json?.message || "");
  if (/replica set|transaction/i.test(msg)) issueAt(report, gRoute, { severity: "ERROR", category: "BROKEN", rule: "transaction", title: "Generate Results fails: MongoDB transactions not available", detail: msg, fix: "Your MongoDB is not a replica set. Use Atlas / start mongod with --replSet, or switch these writes to non-transaction code." });
  else if (judge(report, cfg, g, gRoute)) {
    report.pass("Generate Results works", `${g.ms} ms`);
    checkResults(report, arrayOf((await api.call("GET", `/api/exam/${id}/results`)).json), gRoute);
  }
}

function pageStatus(report, done, ctx) {
  const { pages } = examPages();
  const byKey = new Map();
  for (const [k, v] of done) byKey.set(k, v);
  for (const p of pages) {
    const calls = [];
    for (const f of pageFiles(p.file)) calls.push(...apiCallsIn(f));
    const rows = [];
    let status = "OK";
    for (const c of calls) {
      const { route } = matchRoute(c.method, c.url.replace(/:p/g, "x1"));
      if (!route) { rows.push({ call: `${c.method || "?"} ${c.url}`, at: `${c.file}:${c.line}`, result: "NO BACKEND ROUTE" }); status = "BROKEN"; continue; }
      const r = byKey.get(route.key);
      if (route.method !== "GET") { rows.push({ call: route.key, at: `${c.file}:${c.line}`, result: "write (not called)" }); continue; }
      if (!r) { rows.push({ call: route.key, at: `${c.file}:${c.line}`, result: "not tested" }); continue; }
      const ok = r.status >= 200 && r.status < 300;
      if (!ok) status = "BROKEN";
      else if (r.ms > 1500 && status === "OK") status = "SLOW";
      rows.push({ call: route.key, at: `${c.file}:${c.line}`, result: `${r.status} · ${r.ms} ms` });
    }
    report.pages.push({ route: p.route, file: p.file, status: calls.length ? status : "NO API", calls: rows });
  }
  void ctx;
}

module.exports = { runApi };
