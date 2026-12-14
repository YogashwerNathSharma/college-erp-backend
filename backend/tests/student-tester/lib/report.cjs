"use strict";
// Writes reports/latest.html (open this), latest.md (paste it to get help fixing) and latest.json
const fs = require("fs");
const path = require("path");
const { reportsDir } = require("./scope.cjs");

const H = (s) => String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const SEV = { ERROR: 0, WARN: 1, INFO: 2 };
const CAT_ORDER = ["BROKEN", "AUTH", "API", "CLICK", "CONSOLE", "MOBILE", "PRINT", "LAYOUT", "SECURITY", "DATA", "CORRECTNESS", "PERFORMANCE", "UNUSED", "MAINTAINABILITY", "OTHER"];
const PHASE = (i) => i.severity === "ERROR" ? 1 : ["SECURITY", "DATA", "CORRECTNESS", "MOBILE", "PRINT", "CLICK", "API", "BROKEN"].includes(i.category) ? 2 : i.category === "PERFORMANCE" || i.category === "LAYOUT" || i.category === "CONSOLE" ? 3 : 4;
const PHASE_NAME = { 1: "Phase 1 - Broken / wrong (fix first)", 2: "Phase 2 - Mobile, print, data, security warnings", 3: "Phase 3 - Performance & layout", 4: "Phase 4 - Cleanup (unused / maintainability)" };

function sortIssues(list) {
  return [...list].sort((a, b) => SEV[a.severity] - SEV[b.severity] || CAT_ORDER.indexOf(a.category) - CAT_ORDER.indexOf(b.category) || String(a.page).localeCompare(String(b.page)) || String(a.file).localeCompare(String(b.file)) || (a.line || 0) - (b.line || 0));
}
const count = (all, s) => all.filter((i) => i.severity === s).length;
const loc = (i) => (i.file ? `${i.file}${i.line ? ":" + i.line : ""}` : "-");

function status(v) { if (!v) return "-"; return v.ok ? "OK" : "BROKEN"; }

function toMarkdown(report, all, started) {
  const L = [];
  L.push(`# ${report.meta.label || "Student"} module test report`, "", `Run: ${started.toLocaleString("en-IN", { timeZone: "Asia/Kolkata" })} IST - ${report.meta.files || 0} files - ${report.meta.routes || 0} routes - ${report.meta.apiCalls || 0} API calls read from the code`, "");
  L.push(`**${count(all, "ERROR")} errors - ${count(all, "WARN")} warnings - ${count(all, "INFO")} info - ${report.pages.length} pages opened in browser**`, "");
  if (report.dataStats) {
    const s = report.dataStats;
    L.push("## Student data", "", `Total ${s.total} - status: ${Object.entries(s.byStatus).map(([k, v]) => `${k} ${v}`).join(", ")} - gender: ${Object.entries(s.byGender).map(([k, v]) => `${k} ${v}`).join(", ")}`, "");
  }
  for (let ph = 1; ph <= 4; ph++) {
    const list = all.filter((i) => PHASE(i) === ph);
    if (!list.length) continue;
    L.push(`## ${PHASE_NAME[ph]} (${list.length})`, "", "| Sev | Where | Problem | File:line | Fix |", "|---|---|---|---|---|");
    for (const i of list) L.push(`| ${i.severity} | ${i.page ? `\`${i.page}\` ${i.viewport || ""}` : i.category} | ${String(i.title).replace(/\|/g, "\\|")} | \`${loc(i)}\` | ${String(i.fix || "").replace(/\|/g, "\\|")} |`);
    L.push("");
  }
  return L.join("\n");
}

function toHtml(report, all, started, cfg) {
  const e = count(all, "ERROR"), w = count(all, "WARN"), n = count(all, "INFO");
  const byPage = {};
  for (const i of all) if (i.page) (byPage[i.page] = byPage[i.page] || []).push(i);
  const noPage = all.filter((i) => !i.page);
  const byFile = {};
  for (const i of all.filter((x) => x.severity !== "INFO" && x.file)) (byFile[i.file] = byFile[i.file] || []).push(i);

  const badge = (s) => `<span class="b ${s}">${s}</span>`;
  const thumb = (src, label) => src ? `<a href="${H(src)}" target="_blank" title="${H(label)}"><img loading="lazy" src="${H(src)}" alt="${H(label)}"></a>` : "";
  const issueRow = (i) => `<div class="iss ${i.severity}"><div>${badge(i.severity)} <span class="cat">${H(i.category)}</span>${i.viewport ? ` <span class="vp">${H(i.viewport)}</span>` : ""} <b>${H(i.title)}</b></div>
    <div class="at">File to open: <code>${H(loc(i))}</code>${i.shot ? ` - <a href="${H(i.shot)}" target="_blank">screenshot</a>` : ""}</div>
    ${i.detail ? `<pre>${H(i.detail)}</pre>` : ""}${i.fix ? `<div class="fix">Fix: ${H(i.fix)}</div>` : ""}</div>`;

  const css = `body{font:14px/1.45 system-ui,Segoe UI,Arial;margin:0;background:#f4f6f9;color:#1d2433}header{background:#1e293b;color:#fff;padding:16px 24px}h1{margin:0;font-size:20px}h2{margin:28px 0 10px;font-size:17px}main{padding:16px 24px;max-width:1500px;margin:auto}
  .cards{display:flex;gap:10px;flex-wrap:wrap;margin:14px 0}.card{background:#fff;border-radius:10px;padding:12px 18px;box-shadow:0 1px 3px #0002;min-width:120px}.card b{font-size:26px;display:block}
  table{border-collapse:collapse;width:100%;background:#fff;border-radius:8px;overflow:hidden;box-shadow:0 1px 3px #0002}th,td{padding:7px 10px;border-bottom:1px solid #eef0f3;text-align:left;vertical-align:top}th{background:#eef1f6;font-size:12px;text-transform:uppercase;color:#556}
  .b{display:inline-block;padding:1px 7px;border-radius:9px;font-size:11px;font-weight:700;color:#fff}.ERROR{--c:#dc2626}.WARN{--c:#d97706}.INFO{--c:#2563eb}.b.ERROR{background:#dc2626}.b.WARN{background:#d97706}.b.INFO{background:#2563eb}.OK{color:#15803d;font-weight:600}.BAD{color:#dc2626;font-weight:600}
  .cat{font-size:11px;background:#e5e9f0;border-radius:4px;padding:1px 6px}.vp{font-size:11px;background:#dbeafe;border-radius:4px;padding:1px 6px}
  .iss{background:#fff;border-left:4px solid var(--c);border-radius:6px;padding:8px 12px;margin:6px 0;box-shadow:0 1px 2px #0001}.at{font-size:12px;color:#445;margin-top:3px}code{background:#eef1f6;padding:1px 5px;border-radius:4px}.fix{color:#15803d;font-size:13px;margin-top:3px}pre{background:#f7f8fa;padding:6px 8px;margin:4px 0;white-space:pre-wrap;font-size:12px;border-radius:4px}
  .shots img{height:150px;border:1px solid #cbd2dc;border-radius:4px;margin-right:6px;background:#fff}.shots{white-space:nowrap;overflow-x:auto;padding:4px 0}details{background:#fff;border-radius:8px;margin:8px 0;box-shadow:0 1px 3px #0002}summary{padding:10px 14px;cursor:pointer;font-weight:600}details>div{padding:0 14px 12px}
  .small{font-size:12px;color:#667}`;

  let h = `<!doctype html><html><head><meta charset="utf-8"><title>${report.meta.label || "Student"} module test report</title><meta name="viewport" content="width=device-width,initial-scale=1"><style>${css}</style></head><body>
<header><h1>${report.meta.label || "Student"} module - test report</h1><div class="small" style="color:#cbd5e1">${H(started.toLocaleString("en-IN", { timeZone: "Asia/Kolkata" }))} IST - site: ${H(cfg.frontendUrl)} - ${report.meta.files || 0} files, ${report.meta.routes || 0} routes, ${report.meta.apiCalls || 0} API calls checked</div></header><main>`;
  h += `<div class="cards"><div class="card"><b style="color:#dc2626">${e}</b>errors</div><div class="card"><b style="color:#d97706">${w}</b>warnings</div><div class="card"><b style="color:#2563eb">${n}</b>info</div><div class="card"><b>${report.pages.length}</b>pages opened</div><div class="card"><b>${Object.keys(byPage).filter((p) => byPage[p].some((i) => i.severity === "ERROR")).length}</b>pages with errors</div>${report.dataStats ? `<div class="card"><b>${report.dataStats.total}</b>students checked</div>` : ""}<div class="card"><b>${report.blocked.length}</b>writes blocked (safe)</div></div>`;
  h += `<p class="small">Read-only run: every save / delete / update the buttons tried was blocked, so no data was changed. Fix the red items first. Each item shows the exact <b>file:line</b> to open.</p>`;

  // page matrix
  if (report.pages.length) {
    h += `<h2>Pages: desktop / mobile / print</h2><table><tr><th>Page</th><th>Source file</th><th>Desktop</th><th>Mobile</th><th>Print</th><th>Buttons clicked</th><th>Issues</th><th>Screens</th></tr>`;
    for (const p of report.pages) {
      const iss = byPage[p.route] || [];
      const er = iss.filter((i) => i.severity === "ERROR").length, wa = iss.filter((i) => i.severity === "WARN").length;
      const pr = p.desktop && p.desktop.print;
      h += `<tr><td><b>${H(p.route)}</b></td><td><code>${H(p.file)}</code></td>
      <td class="${p.desktop && p.desktop.ok ? "OK" : "BAD"}">${status(p.desktop)}<div class="small">${p.desktop ? p.desktop.ms + " ms" : ""}</div></td>
      <td class="${p.mobile && p.mobile.ok ? "OK" : "BAD"}">${status(p.mobile)}<div class="small">${p.mobile ? p.mobile.ms + " ms" : ""}</div></td>
      <td class="small">${pr ? `${pr.pdfPages ? pr.pdfPages + " page(s)" : "~" + pr.pages + " page(s)"}${pr.chrome && pr.chrome.length ? "<br>menu prints" : ""}${pr.overflow ? "<br>cut off" : ""}` : "-"}</td>
      <td class="small">${p.desktop && p.desktop.clicked !== undefined ? `${p.desktop.clicked} of ${p.desktop.buttons}` : "-"}</td>
      <td>${er ? `<span class="b ERROR">${er}</span> ` : ""}${wa ? `<span class="b WARN">${wa}</span>` : ""}${!er && !wa ? '<span class="OK">clean</span>' : ""}</td>
      <td class="shots">${thumb(p.desktop && p.desktop.shot, "desktop")}${thumb(p.mobile && p.mobile.shot, "mobile")}${thumb(p.desktop && p.desktop.printShot, "print")}</td></tr>`;
    }
    h += `</table>`;
  }

  // issues grouped by page
  h += `<h2>Problems page by page</h2>`;
  const pages = Object.keys(byPage).sort((a, b) => byPage[b].filter((i) => i.severity === "ERROR").length - byPage[a].filter((i) => i.severity === "ERROR").length);
  for (const pg of pages) {
    const list = sortIssues(byPage[pg]);
    const er = list.filter((i) => i.severity === "ERROR").length;
    h += `<details ${er ? "open" : ""}><summary>${H(pg)} - ${er} errors, ${list.filter((i) => i.severity === "WARN").length} warnings</summary><div>${list.map(issueRow).join("")}</div></details>`;
  }
  if (!pages.length) h += `<p>No page problems found (or the browser test was not run - use <code>npm run test:student:pages</code>).</p>`;

  // by file
  h += `<h2>Fix list by file (open the file once, fix everything in it)</h2><table><tr><th>File</th><th>Errors</th><th>Warnings</th><th>What to fix</th></tr>`;
  for (const [f, list] of Object.entries(byFile).sort((a, b) => b[1].filter((i) => i.severity === "ERROR").length - a[1].filter((i) => i.severity === "ERROR").length || b[1].length - a[1].length).slice(0, 80)) {
    h += `<tr><td><code>${H(f)}</code></td><td>${list.filter((i) => i.severity === "ERROR").length}</td><td>${list.filter((i) => i.severity === "WARN").length}</td><td class="small">${list.slice(0, 6).map((i) => `line ${i.line || "?"}: ${H(i.title)}${i.viewport ? " [" + i.viewport + "]" : ""}`).join("<br>")}${list.length > 6 ? `<br>... ${list.length - 6} more` : ""}</td></tr>`;
  }
  h += `</table>`;

  // code-level issues without a page
  h += `<h2>Code scan and data problems</h2>${sortIssues(noPage).map(issueRow).join("") || "<p>None.</p>"}`;

  // data analysis
  if (report.dataStats) {
    const s = report.dataStats;
    h += `<h2>Student data analysis</h2><div class="cards"><div class="card"><b>${s.total}</b>students</div>${Object.entries(s.byStatus).map(([k, v]) => `<div class="card"><b>${v}</b>${H(k)}</div>`).join("")}${Object.entries(s.byGender).map(([k, v]) => `<div class="card"><b>${v}</b>${H(k)}</div>`).join("")}</div>`;
    h += `<table><tr><th>Class</th><th>Students</th></tr>${Object.entries(s.byClass).sort((a, b) => a[0].localeCompare(b[0], undefined, { numeric: true })).map(([k, v]) => `<tr><td>${H(k)}</td><td>${v}</td></tr>`).join("")}</table>`;
    h += `<h2 style="margin-top:16px">Missing fields</h2><table><tr><th>Field</th><th>Students without it</th><th>%</th></tr>${Object.entries(s.missing).sort((a, b) => b[1] - a[1]).map(([k, v]) => `<tr><td>${H(k)}</td><td>${v}</td><td>${((v / s.total) * 100).toFixed(0)}%</td></tr>`).join("")}</table>`;
  }

  // print windows
  if (report.printWindows && report.printWindows.length) {
    h += `<h2>Print buttons that opened a print window</h2><table><tr><th>Page</th><th>Button</th><th>Rows</th><th>Preview</th></tr>${report.printWindows.map((p) => `<tr><td>${H(p.page)}</td><td>${H(p.button)}</td><td>${p.rows}</td><td class="shots">${thumb(p.shot, "print window")}</td></tr>`).join("")}</table>`;
  }
  // blocked writes
  if (report.blocked.length) {
    h += `<h2>What the buttons would save (blocked, nothing was changed)</h2><table><tr><th>Page</th><th>Button</th><th>Would call</th></tr>${report.blocked.slice(0, 120).map((b) => `<tr><td>${H(b.page)}</td><td>${H(b.button)}</td><td><code>${H(b.call)}</code></td></tr>`).join("")}</table>`;
  }
  // API health
  if (report.apiRows) {
    h += `<h2>API health (every GET the student pages use)</h2><table><tr><th>Endpoint</th><th>Status</th><th>Time</th><th>Size</th><th>Used in</th></tr>${[...report.apiRows].sort((a, b) => b.ms - a.ms).map((r) => `<tr><td><code>${H(r.url)}</code></td><td class="${r.status >= 200 && r.status < 300 ? "OK" : "BAD"}">${r.status}</td><td>${r.ms} ms</td><td>${(r.size / 1024).toFixed(0)} KB</td><td class="small"><code>${H(r.file)}:${r.line}</code></td></tr>`).join("")}</table>`;
  }
  // inventory
  h += `<h2>Every student file (${report.inventory.length})</h2><table><tr><th>File</th><th>Type</th><th>Lines</th><th>Has route</th></tr>${report.inventory.sort((a, b) => b.loc - a.loc).map((f) => `<tr><td><code>${H(f.file)}</code></td><td>${f.kind}</td><td>${f.loc}</td><td>${f.kind === "page" ? (f.routed ? "yes" : "no") : ""}</td></tr>`).join("")}</table>`;
  if (report.skipped.length) h += `<h2>Skipped</h2><ul>${report.skipped.map((s) => `<li>${H(s.name)} - ${H(s.why)}</li>`).join("")}</ul>`;
  if (report.passed.length) h += `<h2>Passed</h2><ul>${report.passed.slice(0, 80).map((s) => `<li class="OK">${H(s.name)}${s.detail ? ` <span class="small">(${H(s.detail)})</span>` : ""}</li>`).join("")}</ul>`;
  h += `</main></body></html>`;
  return h;
}

function writeReports(report, cfg, started) {
  const dir = reportsDir();
  fs.mkdirSync(dir, { recursive: true });
  const all = sortIssues(report.issues);
  fs.writeFileSync(path.join(dir, "latest.md"), toMarkdown(report, all, started));
  fs.writeFileSync(path.join(dir, "latest.html"), toHtml(report, all, started, cfg));
  fs.writeFileSync(path.join(dir, "latest.json"), JSON.stringify({ meta: report.meta, issues: all, pages: report.pages, passed: report.passed, skipped: report.skipped }, null, 1));
  return { dir, all };
}

module.exports = { writeReports, sortIssues, count };
