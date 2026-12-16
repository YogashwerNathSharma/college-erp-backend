#!/usr/bin/env node
"use strict";
// Workflow / security regression tester.
//   npm run test:workflow          -> live API checks (backend must be running) + code checks
//   npm run test:workflow -- --static   -> code checks only
// Safe by design: NO record is created, changed or deleted. Every write call below is sent with
// invalid / empty data and is EXPECTED to be rejected (400/401/403).
// Logins come from tests/workflow-tester/config.local.json (falls back to ../student-tester/config.local.json for admin).
const fs = require("fs");
const path = require("path");

const argv = process.argv.slice(2);
const staticOnly = argv.includes("--static");
const SRC = path.resolve(__dirname, "..", "..", "src");

function readJson(f) { try { return JSON.parse(fs.readFileSync(f, "utf8")); } catch { return {}; } }
const fallback = readJson(path.join(__dirname, "..", "student-tester", "config.local.json"));
const local = readJson(path.join(__dirname, "config.local.json"));
const cfg = {
  baseUrl: (process.env.WF_API || local.baseUrl || fallback.baseUrl || "http://localhost:5001").replace(/\/+$/, ""),
  admin: { email: local.adminEmail || fallback.email, password: local.adminPassword || fallback.password },
  teacher: { email: local.teacherEmail, password: local.teacherPassword },
  student: { email: local.studentEmail || fallback.studentEmail, password: local.studentPassword || fallback.studentPassword },
  tenantB: { email: local.tenantBEmail, password: local.tenantBPassword },
  deactivated: { email: local.deactivatedEmail, password: local.deactivatedPassword },
};

const results = [];
const rec = (group, name, ok, detail = "") => { results.push({ group, name, ok, detail }); console.log((ok ? "  PASS " : "  FAIL ") + name + (ok ? "" : "  -> " + detail)); };
const skip = (group, name, why) => { results.push({ group, name, ok: null, detail: why }); console.log("  SKIP " + name + "  (" + why + ")"); };

const read = (rel) => { try { return fs.readFileSync(path.join(SRC, rel), "utf8"); } catch { return ""; } };

// ───────────── code checks (no server needed) ─────────────
function staticChecks() {
  console.log("\n[code] guards are still in the source");
  const auth = read("middleware/auth.middleware.ts");
  rec("auth", "authMiddleware blocks deactivated users", /await isUserBlocked\(/.test(auth) && /isActive === false/.test(auth));
  rec("auth", "missing user row is blocked (fail-closed)", /blocked = (tenantOff \|\| )?!u \|\|/.test(auth));
  const refresh = read("modules/auth/auth.refresh.ts");
  rec("auth", "refresh token re-checks the user in DB", /prisma\.user\.findUnique/.test(refresh) && /isActive === false/.test(refresh));
  const login = read("modules/auth/auth.service.ts");
  rec("auth", "login rejects deactivated account", /Account is deactivated/.test(login));
  const ay = read("middleware/academicYear.middleware.ts");
  rec("academic-year", "no current year -> writes blocked", /No active academic year is set/.test(ay));
  rec("academic-year", "year id must belong to tenant", /id: academicYearId,\s*tenantId/.test(ay));
  rec("academic-year", "filter never returns unscoped for non-superadmin", /000000000000000000000000/.test(ay));
  const dir = path.join(SRC, "modules", "fees");
  for (const f of ["feeHead.routes.ts", "feeStructure.routes.ts", "feeDiscount.routes.ts", "fineRule.routes.ts", "feeCollection.routes.ts"]) {
    const s = read("modules/fees/" + f); const routes = (s.match(/router\.(get|post|put|patch|delete)\(/g) || []).length; const guarded = (s.match(/requirePermission\(/g) || []).length;
    rec("fees", `${f}: every route has requirePermission (${guarded}/${routes})`, routes > 0 && guarded >= routes);
  }
  const promo = read("modules/students/promotion.service.ts");
  rec("students", "promotion claims the old enrollment atomically", /claimed\.count !== 1/.test(promo));
  rec("students", "section change validates target section", /id: toSectionId, tenantId, classId, academicYearId/.test(promo) && /fromSectionId === toSectionId/.test(promo));
  const fc = read("modules/fees/feeCollection.service.ts");
  rec("fees", "fee is re-read inside the payment transaction", /Re-read the fee INSIDE the transaction/.test(fc));
  rec("fees", "receipt number retried on duplicate (P2002)", (fc.match(/P2002/g) || []).length >= 2);
  rec("fees", "receipt series follows the academic session", /RCP\/\$\{session\}\//.test(fc));
  const pay = read("modules/payment-gateway/payment.controller.ts");
  rec("fees", "online payment updates the student fee", /Update the fee itself/.test(pay));
  rec("fees", "online payment uses the same receipt series", /generateReceiptNo/.test(pay));
  const sec = read("modules/teacher/teacherSelfScope.middleware.ts");
  rec("teacher", "salary/leave/performance/documents are self-scoped", /ownTeacherId/.test(sec) && /teacherSelfScope\(/.test(read("modules/teacher/salary.routes.ts")));
  rec("attendance", "attendance mark validates section + enrollment", /validateAttendanceTarget/.test(read("modules/attendance/attendance.service.ts")));
  rec("attendance", "student/parent blocked on attendance reads", /blockStudentParent/.test(read("modules/attendance/attendance.routes.ts")));
  rec("exam", "createExam checks class + year tenant", /Class not found for this school and academic year/.test(read("modules/exam/exam.service.ts")));
}

// ───────────── live checks ─────────────
async function call(method, url, { token, body, headers } = {}) {
  try {
    const r = await fetch(cfg.baseUrl + url, { method, headers: { "Content-Type": "application/json", ...(token ? { Authorization: "Bearer " + token } : {}), ...(headers || {}) }, body: body ? JSON.stringify(body) : undefined });
    let j = null; try { j = await r.json(); } catch {}
    return { status: r.status, json: j };
  } catch (e) { return { status: 0, error: e.message }; }
}
async function login(c) {
  if (!c.email || !c.password) return null;
  const r = await call("POST", "/api/auth/login", { body: { email: c.email, password: c.password } });
  return r.json && r.json.token ? { token: r.json.token, refresh: r.json.refreshToken, status: r.status, json: r.json } : { status: r.status, json: r.json };
}
const expect = (group, name, r, ...codes) => rec(group, name, codes.includes(r.status), `expected ${codes.join("/")} got ${r.status}${r.error ? " (" + r.error + ")" : ""}`);

async function liveChecks() {
  const ping = await call("GET", "/api/maintenance-status");
  if (!ping.status) { console.log("\n[live] backend not reachable at " + cfg.baseUrl + " - start it with npm run dev. Skipping live checks."); return; }

  console.log("\n[live] authentication");
  expect("auth", "no token -> 401", await call("GET", "/api/fees/heads"), 401);
  expect("auth", "garbage token -> 401", await call("GET", "/api/fees/heads", { token: "abc.def.ghi" }), 401);
  const admin = await login(cfg.admin);
  const teacher = await login(cfg.teacher);
  const student = await login(cfg.student);
  // Say WHY a configured login did not work (wrong password / deactivated / subscription), instead of a vague SKIP
  const whyFailed = (label, c, r) => {
    if (!c.email) return;
    if (r && r.token) return;
    const msg = r && r.json && (r.json.message || r.json.error) ? " - " + (r.json.message || r.json.error) : "";
    console.log(`  NOTE ${label} login (${c.email}) did not return a token: HTTP ${r ? r.status : "none"}${msg}`);
  };
  whyFailed("teacher", cfg.teacher, teacher);
  whyFailed("student", cfg.student, student);
  whyFailed("school B", cfg.tenantB, await login(cfg.tenantB));
  if (cfg.deactivated.email) {
    const d = await login(cfg.deactivated);
    rec("auth", "deactivated user cannot log in (403)", d && d.status === 403, `got ${d && d.status}`);
    if (d && d.status === 200 && d.json) {
      // Show what the server says about this account so we can see WHY it was let in (no secrets printed)
      const u = d.json.data || {};
      console.log(`  NOTE deactivated test user as the server sees it: role=${u.role} isActive=${u.isActive} isDeleted=${u.isDeleted} status=${u.status} tenantId=${u.tenantId ? "set" : "none"} subscriptionExpired=${!!d.json.subscriptionExpired}`);
    }
  } else skip("auth", "deactivated user cannot log in", "set deactivatedEmail/deactivatedPassword in config.local.json");

  if (admin && admin.token) {
    console.log("\n[live] academic year");
    expect("academic-year", "malformed x-academic-year-id -> 400", await call("GET", "/api/class", { token: admin.token, headers: { "x-academic-year-id": "not-an-id" } }), 400);
    expect("academic-year", "valid-looking but foreign year id -> 400", await call("GET", "/api/class", { token: admin.token, headers: { "x-academic-year-id": "000000000000000000000001" } }), 400);
    console.log("\n[live] students (invalid input must be rejected, nothing is written)");
    expect("students", "section change with empty body -> 400", await call("POST", "/api/students/promote/section-change", { token: admin.token, body: {} }), 400);
    expect("students", "section change with same from/to section -> 400", await call("POST", "/api/students/promote/section-change", { token: admin.token, body: { studentId: "000000000000000000000001", fromSectionId: "000000000000000000000002", toSectionId: "000000000000000000000002", classId: "000000000000000000000003", academicYearId: "000000000000000000000004" } }), 400);
    console.log("\n[live] exam / fees input validation");
    expect("exam", "create exam with foreign class -> 400", await call("POST", "/api/exam", { token: admin.token, body: { name: "x", classId: "000000000000000000000001", academicYearId: "000000000000000000000002" } }), 400);
    expect("fees", "create fee structure with foreign class/heads -> 400", await call("POST", "/api/fees/structures", { token: admin.token, body: { name: "x", classId: "000000000000000000000001", academicYearId: "000000000000000000000002", items: [{ feeHeadId: "000000000000000000000003", amount: 1 }] } }), 400, 404);
    if (admin.refresh) {
      const rr = await call("POST", "/api/auth/refresh-token", { body: { refreshToken: admin.refresh } });
      rec("auth", "refresh token for an active user works", rr.status === 200 && !!(rr.json && rr.json.token), `got ${rr.status}`);
    }
  } else skip("live", "admin checks", "no admin login in config");

  if (teacher && teacher.token) {
    console.log("\n[live] teacher");
    expect("fees", "teacher cannot collect fees -> 403", await call("POST", "/api/fees/collection/collect", { token: teacher.token, body: {} }), 403);
    expect("fees", "teacher cannot create fee head -> 403", await call("POST", "/api/fees/heads", { token: teacher.token, body: {} }), 403);
    expect("teacher", "teacher cannot read another teacher's payslip -> 403", await call("GET", "/api/teacher-salary/000000000000000000000001/slip?month=1&year=2026", { token: teacher.token }), 403);
    expect("exam", "teacher cannot create exam -> 403", await call("POST", "/api/exam", { token: teacher.token, body: {} }), 403);
  } else skip("teacher", "teacher checks", "set teacherEmail/teacherPassword in config.local.json");

  if (student && student.token) {
    console.log("\n[live] student");
    expect("attendance", "student cannot read attendance of a student -> 403", await call("GET", "/api/attendance/student?studentId=000000000000000000000001", { token: student.token }), 403);
    expect("attendance", "student cannot mark attendance -> 403", await call("POST", "/api/attendance/mark", { token: student.token, body: {} }), 403);
    expect("teacher", "student cannot read salaries -> 403", await call("GET", "/api/teacher-salary", { token: student.token }), 403);
    expect("exam", "student cannot open the exam module -> 403", await call("GET", "/api/exam", { token: student.token }), 403);
    expect("fees", "student cannot collect fees -> 403", await call("POST", "/api/fees/collection/collect", { token: student.token, body: {} }), 403);
  } else skip("student", "student checks", "set studentEmail/studentPassword in config.local.json");

  const b = await login(cfg.tenantB);
  if (b && b.token && admin && admin.token) {
    console.log("\n[live] second school (tenant isolation)");
    const list = await call("GET", "/api/students?limit=1", { token: admin.token });
    const sid = list.json && ((list.json.data && (list.json.data.students || list.json.data)) || [])[0];
    const id = sid && (sid.id || sid._id);
    if (id) expect("tenant", "school B cannot open a student of school A", await call("GET", "/api/students/" + id, { token: b.token }), 403, 404);
    else skip("tenant", "school B cannot open a student of school A", "could not read a student id from school A");
  } else skip("tenant", "cross-school checks", "set tenantBEmail/tenantBPassword in config.local.json");
}

(async () => {
  console.log("Workflow tester  (API: " + cfg.baseUrl + ")");
  staticChecks();
  if (!staticOnly) await liveChecks();
  const pass = results.filter((r) => r.ok === true).length, fail = results.filter((r) => r.ok === false).length, sk = results.filter((r) => r.ok === null).length;
  console.log(`\nResult: ${pass} passed, ${fail} FAILED, ${sk} skipped`);
  const dir = path.join(__dirname, "reports"); fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, "latest.json"), JSON.stringify({ at: new Date().toISOString(), pass, fail, skipped: sk, results }, null, 2));
  process.exit(fail ? 1 : 0);
})();
