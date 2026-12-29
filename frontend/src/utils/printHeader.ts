/**
 * ═══════════════════════════════════════════════════════════════
 * UNIFIED PRINT HEADER — Used by ALL print pages across the ERP
 * ═══════════════════════════════════════════════════════════════
 * 
 * Format (LOCKED):
 * ┌─────────────────────────────────────────────────────────────┐
 * │ [LOGO]    Tenant Name              Printed by: Admin Name   │
 * │           Tenant Address            Date: DD/MM/YYYY        │
 * │                                     Time: HH:MM AM/PM       │
 * └─────────────────────────────────────────────────────────────┘
 */

import { getCopyrightFooterHTML, escapeHtml as esc } from "./printHelper";

export const getPrintHeaderHTML = (reportLine?: string): string => {
  const tenant = JSON.parse(localStorage.getItem("tenant") || "{}");
  const user = JSON.parse(localStorage.getItem("user") || "{}");

  const schoolName = tenant.name || tenant.schoolName || "School Name";
  const address = tenant.address || "";
  const affiliationNo = tenant.affiliationNo || "";
  const logoUrl = tenant.logoUrl
    ? tenant.logoUrl.startsWith("http")
      ? tenant.logoUrl
      : tenant.logoUrl
    : "";

  const adminName = user.name || user.firstName || "Admin";
  const now = new Date();
  const date = now.toLocaleDateString("en-IN", { day: "2-digit", month: "2-digit", year: "numeric" });
  const time = now.toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit", hour12: true });

  return `
    <div style="display:flex;align-items:flex-start;justify-content:space-between;border-bottom:2px solid #000;padding-bottom:8px;margin-bottom:8px;">
      <!-- LEFT: Logo -->
      <div style="flex-shrink:0;width:60px;">
        ${logoUrl ? `<img src="${esc(logoUrl)}" style="width:55px;height:55px;object-fit:contain;border-radius:4px;" crossorigin="anonymous" />` : `<div style="width:55px;height:55px;background:#4f46e5;border-radius:8px;display:flex;align-items:center;justify-content:center;color:white;font-weight:bold;font-size:20px;">${esc(schoolName.charAt(0))}</div>`}
      </div>
      <!-- CENTER: School Name + Address -->
      <div style="flex:1;text-align:center;padding:0 15px;">
        <h1 style="margin:0;font-size:22px;font-weight:bold;letter-spacing:0.5px;text-transform:uppercase;">${esc(schoolName)}</h1>
        ${address ? `<p style="margin:2px 0 0;font-size:11px;color:#444;">${esc(address)}</p>` : ""}
        ${affiliationNo ? `<p style="margin:2px 0 0;font-size:10px;color:#555;">Affiliation No: ${esc(affiliationNo)}</p>` : ""}
        ${reportLine ? `<p style="margin:4px 0 0;font-size:12px;font-weight:bold;color:#111;">${esc(reportLine)}</p>` : ""}
      </div>
      <!-- RIGHT: Printed by + Date/Time -->
      <div style="flex-shrink:0;text-align:right;font-size:10px;color:#555;min-width:130px;">
        <p style="margin:0;"><strong>Printed by:</strong> ${esc(adminName)}</p>
        <p style="margin:3px 0 0;"><strong>Date:</strong> ${date}</p>
        <p style="margin:3px 0 0;"><strong>Time:</strong> ${time}</p>
      </div>
    </div>
  `;
};

/**
 * Full print page wrapper with header
 * Use: const html = wrapWithPrintHeader("Fee Record", bodyHTML);
 *
 * Always ends with the YNSoftware copyright footer (same one used by usePrint/PrintLayout —
 * see getCopyrightFooterHTML in printHelper.ts). It is baked into the page itself, so it
 * cannot be removed by the browser's print "Headers and footers" toggle.
 */
export const wrapWithPrintHeader = (title: string, bodyHTML: string, totalRecords?: number, subtitle?: string): string => {
  // NOTE: do NOT esc() here — getPrintHeaderHTML() already escapes the
  // reportLine it's given (it's reused by callers that pass raw text too).
  // Escaping twice would double-encode (e.g. "&" -> "&amp;" -> "&amp;amp;").
  const reportLine = `${title}${subtitle ? ` | ${subtitle}` : ""}${totalRecords !== undefined ? ` | Total Records: ${totalRecords}` : ""}`;
  const header = getPrintHeaderHTML(reportLine);
  const footer = getCopyrightFooterHTML();

  return `<!DOCTYPE html>
<html>
<head>
  <title>${esc(title)}</title>
  <style>
    * { margin: 0; padding: 0; box-sizing: border-box; }
    body { font-family: 'Segoe UI', Arial, sans-serif; padding: 15mm; padding-bottom: 20mm; font-size: 12px; color: #222; }
    @media print {
      body { padding: 10mm; }
      @page { size: A4; margin: 10mm; }
      -webkit-print-color-adjust: exact !important;
      print-color-adjust: exact !important;
    }
    table { width: 100%; border-collapse: collapse; margin-top: 0; }
    th, td { border: 1px solid #333; padding: 6px 8px; text-align: left; font-size: 11px; }
    th { background: #f0f0f0; font-weight: 600; }
    .no-print { }
    @media print { .no-print { display: none !important; } }
  </style>
</head>
<body>
  ${header}
  ${bodyHTML}
  ${footer}
</body>
</html>`;
};
