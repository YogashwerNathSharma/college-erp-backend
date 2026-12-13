"use strict";
// Live read-only checks: login, API health of every GET the student pages call, and student DATA quality.
const { sleep } = require("./util.cjs");

async function http(cfg, method, url, token) {
  const t0 = Date.now();
  const ctl = new AbortController();
  const to = setTimeout(() => ctl.abort(), cfg.timeoutMs || 60000);
  try {
    const res = await fetch(cfg.baseUrl + url, { method, headers: { Authorization: token ? `Bearer ${token}` : "", "Content-Type": "application/json" }, signal: ctl.signal });
    const raw = await res.text();
    let json = null; try { json = JSON.parse(raw); } catch { /* not json */ }
    return { status: res.status, ms: Date.now() - t0, size: raw.length, json, raw };
  } catch (e) {
    return { status: 0, ms: Date.now() - t0, size: 0, json: null, raw: "", error: String(e.message || e) };
  } finally { clearTimeout(to); }
}

async function login(cfg, email, password) {
  try {
    const res = await fetch(cfg.baseUrl + "/api/auth/login", { method: "POST", headers: { "Content-Type": "application/json", "X-Device-Fingerprint": "student-tester" }, body: JSON.stringify({ email, password }) });
    const j = await res.json().catch(() => ({}));
    const token = j.token || j.data?.token;
    if (!token) return { error: `login failed (${res.status}): ${j.message || "no token"}` };
    return { token, user: j.data || {}, tenant: j.tenant || {} };
  } catch (e) { const c = e && e.cause; return { error: `login request failed: ${e.message}${c ? " (" + (c.code || c.message) + ")" : ""} - url: ${cfg.baseUrl}/api/auth/login` }; }
}

const segs = (p) => p.split("/").filter(Boolean);

// 1. Call every GET the student pages use (with the real student id filled in)
async function apiHealth(report, cfg, token, ids, log) {
  const seen = new Set();
  const list = [];
  for (const c of report.apiCalls) {
    if (c.method !== "GET") continue;
    let url = c.url;
    if (url.includes(":p")) {
      if (!ids.studentId || !/\/students\/:p(\/|$)/.test(url)) continue;
      url = url.replace(/\/students\/:p/, `/students/${ids.studentId}`);
      if (url.includes(":p")) continue;
    }
    if (seen.has(url)) continue;
    seen.add(url); list.push({ url, file: c.file, line: c.line });
  }
  log(`API health: calling ${list.length} GET endpoints (read-only)`);
  const rows = [];
  for (const it of list) {
    const r = await http(cfg, "GET", it.url + (it.url.includes("?") ? "" : ""), token);
    rows.push({ ...it, ...r, raw: undefined, json: undefined });
    const where = `${it.file}:${it.line}`;
    if (r.status === 0) report.add({ severity: "ERROR", category: "API", title: `GET ${it.url} - no response (${r.error})`, file: it.file, line: it.line, fix: "Is the backend running / reachable?" });
    else if (r.status >= 500) report.add({ severity: "ERROR", category: "API", title: `GET ${it.url} -> ${r.status}`, file: it.file, line: it.line, detail: String(r.raw).slice(0, 200), fix: "Backend crashed on this call - see backend log." });
    else if (r.status === 404) report.add({ severity: "ERROR", category: "API", title: `GET ${it.url} -> 404 (route not found)`, file: it.file, line: it.line, fix: "Page calls a URL the backend does not have." });
    else if (r.status === 401 || r.status === 403) report.add({ severity: "WARN", category: "API", title: `GET ${it.url} -> ${r.status}`, file: it.file, line: it.line, detail: "This login is not allowed here.", fix: "Check role / permission of the test user." });
    else if (r.status >= 400) report.add({ severity: "WARN", category: "API", title: `GET ${it.url} -> ${r.status}`, file: it.file, line: it.line, detail: String(r.raw).slice(0, 160) });
    if (r.ms > (cfg.verySlowMs || 5000)) report.add({ severity: "WARN", category: "PERFORMANCE", title: `Very slow API: ${r.ms} ms - GET ${it.url}`, file: it.file, line: it.line, fix: "Add pagination / select only needed fields / index." });
    else if (r.ms > (cfg.slowMs || 1500)) report.add({ severity: "INFO", category: "PERFORMANCE", title: `Slow API: ${r.ms} ms - GET ${it.url}`, file: it.file, line: it.line });
    if (r.size > 1_500_000) report.add({ severity: "WARN", category: "PERFORMANCE", title: `Huge response (${(r.size / 1048576).toFixed(1)} MB) - GET ${it.url}`, file: it.file, line: it.line, fix: "Send fewer rows (pagination) or fewer fields." });
    if (r.raw && /\bNaN\b|"undefined"|:\s*undefined/.test(r.raw)) report.add({ severity: "WARN", category: "DATA", title: `NaN / undefined inside response - GET ${it.url}`, file: it.file, line: it.line });
    await sleep(cfg.delayMs ?? 40);
  }
  report.apiRows = rows;
  report.pass("API health", `${rows.length} endpoints called`);
}

// 2. Data quality of the students themselves
async function dataQuality(report, cfg, token, log) {
  const r = await http(cfg, "GET", "/api/students?limit=99999&status=all", token);
  const students = r.json?.data?.students || r.json?.data?.data || (Array.isArray(r.json?.data) ? r.json.data : null);
  if (!students) { report.skip("Student data analysis", `could not read /api/students (status ${r.status})`); return null; }
  log(`Data analysis: ${students.length} students`);
  const FILE = "backend/src/modules/students (data)";
  const stats = { total: students.length, byStatus: {}, byGender: {}, byClass: {}, missing: {}, dupAdm: [], dupPerson: [], badPhone: [], badDob: [], noEnroll: [], dupRoll: [] };
  const miss = (k) => (stats.missing[k] = (stats.missing[k] || 0) + 1);
  const adm = new Map(), person = new Map(), roll = new Map();
  const now = new Date();
  const name = (s) => `${s.firstName || ""} ${s.lastName || ""}`.trim() || s.name || "(no name)";
  for (const s of students) {
    const st = String(s.status || "unknown").toLowerCase();
    stats.byStatus[st] = (stats.byStatus[st] || 0) + 1;
    const g = String(s.gender || "unknown").toUpperCase().startsWith("M") ? "Male" : String(s.gender || "").toUpperCase().startsWith("F") ? "Female" : "Unknown";
    stats.byGender[g] = (stats.byGender[g] || 0) + 1;
    const en = (s.enrollments || [])[0];
    const cls = en?.class?.name || "No class";
    stats.byClass[cls] = (stats.byClass[cls] || 0) + 1;
    if (!en) { if (st === "active") stats.noEnroll.push(name(s)); }
    if (!s.firstName) miss("First name"); if (!s.admissionNo) miss("Admission no");
    if (!s.dob) miss("Date of birth"); if (!s.gender) miss("Gender");
    if (!s.fatherName) miss("Father name"); if (!(s.fatherPhone || s.phone)) miss("Phone");
    if (!s.address) miss("Address"); if (!s.category) miss("Category"); if (!s.motherName) miss("Mother name");
    if (!s.srNo) miss("SR no");
    if (en && !en.section) miss("Section");
    if (s.admissionNo) { const k = String(s.admissionNo).trim().toLowerCase(); (adm.get(k) || adm.set(k, []).get(k)).push(name(s)); }
    if (s.dob) {
      const d = new Date(s.dob); const age = (now - d) / 31557600000;
      if (isNaN(d.getTime()) || d > now || age < 2 || age > 30) stats.badDob.push(`${name(s)} (${String(s.dob).slice(0, 10)})`);
      const pk = `${name(s).toLowerCase()}|${String(s.dob).slice(0, 10)}|${String(s.fatherName || "").toLowerCase()}`;
      (person.get(pk) || person.set(pk, []).get(pk)).push(s.admissionNo || name(s));
    }
    const ph = String(s.fatherPhone || s.phone || "").replace(/\D/g, "");
    if (ph && !/^[6-9]\d{9}$/.test(ph.slice(-10)) ) stats.badPhone.push(`${name(s)} (${ph})`);
    if (en?.rollNumber && en.class?.id && en.section?.id) { const k = `${en.class.id}|${en.section.id}|${String(en.rollNumber).trim()}`; (roll.get(k) || roll.set(k, []).get(k)).push(`${name(s)} [${cls} ${en.section.name} #${en.rollNumber}]`); }
  }
  stats.dupAdm = [...adm.entries()].filter(([, v]) => v.length > 1).map(([k, v]) => `${k}: ${v.join(", ")}`);
  stats.dupPerson = [...person.entries()].filter(([, v]) => v.length > 1).map(([, v]) => v.join(" / "));
  stats.dupRoll = [...roll.values()].filter((v) => v.length > 1).map((v) => v.join(" | "));

  const add = (sev, title, list, fix) => list.length && report.add({ severity: sev, category: "DATA", title: `${title} (${list.length})`, file: FILE, line: 0, detail: list.slice(0, 8).join("\n") + (list.length > 8 ? `\n... and ${list.length - 8} more` : ""), fix });
  add("ERROR", "Duplicate admission numbers", stats.dupAdm, "Admission no must be unique - fix in Students -> Duplicates.");
  add("WARN", "Same student entered twice (same name + DOB + father)", stats.dupPerson, "Use Students -> Duplicates to merge.");
  add("WARN", "Same roll number twice in one class-section", stats.dupRoll, "Re-number the roll numbers of that section.");
  add("WARN", "Active students with no class enrollment", stats.noEnroll, "They will not appear in class lists / fees / reports. Enroll them.");
  add("WARN", "Impossible date of birth (future, under 2 or over 30 years)", stats.badDob, "Correct the DOB.");
  add("INFO", "Phone number is not a valid 10-digit Indian mobile", stats.badPhone, "Correct the number - SMS / WhatsApp will fail.");
  for (const [k, n] of Object.entries(stats.missing)) {
    const pct = ((n / students.length) * 100).toFixed(0);
    const critical = ["Admission no", "Date of birth", "Gender", "First name"].includes(k);
    report.add({ severity: critical ? "WARN" : "INFO", category: "DATA", title: `${n} of ${students.length} students (${pct}%) have no ${k}`, file: FILE, line: 0, fix: critical ? "Required for reports / certificates / ID card." : "Fill in before real use if printed anywhere." });
  }
  // cross-check with stats endpoint
  const st = await http(cfg, "GET", "/api/students/stats", token);
  const d = st.json?.data;
  if (d) {
    const total = d.totalStudents ?? d.total;
    const active = d.activeStudents ?? d.active;
    if (typeof total === "number" && total !== students.length) report.add({ severity: "WARN", category: "DATA", title: `Dashboard total (${total}) does not match student list (${students.length})`, file: "backend/src/modules/students", line: 0, fix: "One of the two queries filters differently (deleted / status)." });
    const act = stats.byStatus.active || 0;
    if (typeof active === "number" && active !== act) report.add({ severity: "WARN", category: "DATA", title: `Dashboard active (${active}) does not match active in list (${act})`, file: "backend/src/modules/students", line: 0 });
    const boys = d.boysCount ?? d.boys, girls = d.girlsCount ?? d.girls;
    if (typeof boys === "number" && typeof girls === "number" && boys + girls > (d.totalStudents ?? d.total ?? Infinity))
      report.add({ severity: "WARN", category: "DATA", title: `Boys + Girls (${boys + girls}) is more than total students`, file: "backend/src/modules/students", line: 0 });
  }
  report.dataStats = stats;
  const first = students.find((s) => s.status === "active") || students[0];
  return { studentId: first?.id, count: students.length };
}

module.exports = { http, login, apiHealth, dataQuality };
