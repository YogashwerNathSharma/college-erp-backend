//////////////////////////////////////////////////////
// 📜 TRANSFER CERTIFICATE — standalone print-window HTML
// Single source of truth for the "quick print" flows that don't go
// through the full <TCPrint/> React component (e.g. print right after
// generating a TC, or re-printing a row from TC history). Mirrors the
// exact same header, numbered-field layout and A4 page setup as
// components/print/TCPrint.tsx and the backend's tc-template.ts, so
// every place a TC gets printed looks identical.
//////////////////////////////////////////////////////

import { escapeHtml } from "./printHelper";
import { formatIndianDate, formatIndianDateLong, dateToWords } from "./printHelper";

export interface TCPrintTemplateData {
  tcNo: string;
  date: string;
  studentName: string;
  fatherName: string;
  motherName: string;
  dob?: string;
  dobInWords?: string;
  nationality?: string;
  belongsToSCST?: string;
  admissionNo: string;
  admissionDate?: string;
  admissionClass?: string;
  dateOfFirstAdmission?: string;
  class: string;
  promotedTo?: string;
  promotedToClass?: string;
  totalWorkingDays?: number | string;
  totalPresent?: number | string;
  conduct?: string;
  lastAttendance?: string;
  dateOfApplication?: string;
  reason?: string;
  pen?: string;
  affiliationNo?: string;
}

const blank = () => "……………………";

/** Resolve the tenant's logo URL the same way PrintLayout does (localhost vs production). */
function resolveLogoUrl(rawLogo: string): string {
  if (!rawLogo) return "";
  if (rawLogo.startsWith("http")) return rawLogo;
  const apiBase =
    (typeof window !== "undefined" && window.location.hostname !== "localhost")
      ? "https://college-erp-backend-91zi.onrender.com"
      : "";
  return rawLogo.startsWith("/") ? `${apiBase}${rawLogo}` : `${apiBase}/uploads/${rawLogo}`;
}

/** Builds the full printable HTML document for one Transfer Certificate. */
export function buildTCPrintHTML(data: TCPrintTemplateData): string {
  const tenant = JSON.parse(localStorage.getItem("tenant") || "{}");
  const schoolName = tenant.name || "School Name";
  const schoolAddress = tenant.address || "";
  const affiliationNo = data.affiliationNo || tenant.affiliationNo || "";
  const logo = resolveLogoUrl(tenant.logoUrl || tenant.logo || "");
  const primaryColor = tenant.primaryColor || "#1a365d";

  const dobWords = data.dobInWords || (data.dob ? dateToWords(data.dob) : "");
  const e = escapeHtml;

  type Row = { label: string; value: string; sub?: boolean };
  const rows: Row[] = [
    { label: "Name of Student", value: e(data.studentName) || blank() },
    { label: "Father's / Guardian's Name", value: e(data.fatherName) || blank() },
    { label: "Mother's Name", value: e(data.motherName) || blank() },
    { label: "Nationality", value: e(data.nationality || "Indian") },
    { label: "Whether the candidate belongs to Scheduled Caste or Scheduled Tribe", value: e(data.belongsToSCST || "No") },
    {
      label: "Date of First Admission in the school",
      value: `${formatIndianDate(data.dateOfFirstAdmission || data.admissionDate || "") || blank()}&nbsp;&nbsp;&nbsp;Class: ${e(data.admissionClass) || blank()}`,
    },
    { label: "Date of Birth according to Admission Register (in figures)", value: formatIndianDate(data.dob || "") || blank() },
    { label: "( in words )", value: e(dobWords) || blank(), sub: true },
    { label: "Class in which the student last studied (in figures)", value: e(data.class) || blank() },
    { label: "Whether qualified for promotion to the higher class", value: e(data.promotedTo || "Yes") },
    { label: "If so, to which class (in figures)", value: e(data.promotedToClass) || blank(), sub: true },
    { label: "Total no. of working days", value: data.totalWorkingDays != null && data.totalWorkingDays !== "" ? e(data.totalWorkingDays) : blank() },
    { label: "Total no. of days student attended", value: data.totalPresent != null && data.totalPresent !== "" ? e(data.totalPresent) : blank() },
    { label: "General Conduct", value: e(data.conduct || "Good") },
    { label: "Last date of school attend", value: formatIndianDate(data.lastAttendance || "") || blank() },
    { label: "Date of application for certificate", value: formatIndianDate(data.dateOfApplication || "") || blank() },
    { label: "Date of issue of certificate", value: formatIndianDate(data.date) || blank() },
    { label: "Reason for leaving the school", value: e(data.reason) || blank() },
  ];

  let rowNum = 0;
  const rowsHtml = rows
    .map((row) => {
      if (!row.sub) rowNum += 1;
      return `
      <div class="field-row${row.sub ? " sub" : ""}">
        <span class="field-num">${row.sub ? "" : `${rowNum}.`}</span>
        <span class="field-label">${row.label}</span>
        <span class="field-value">${row.value}</span>
      </div>`;
    })
    .join("\n");

  return `<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <title>Transfer Certificate - ${e(data.tcNo)}</title>
  <style>
    @page { size: A4; margin: 15mm 12mm; }
    * { box-sizing: border-box; margin: 0; padding: 0; }
    body { font-family: Calibri, Arial, sans-serif; color: #111; background: #fff; }
    .tc-page { width: 210mm; min-height: 297mm; padding: 10mm 14mm; position: relative; }
    .header { text-align: center; margin-bottom: 4px; }
    .header-flex { display: flex; align-items: center; justify-content: flex-start; gap: 12pt; }
    .header img.logo { width: 20mm; height: 20mm; object-fit: contain; }
    .school-block { flex: 1; text-align: center; }
    .school-name { font-size: 22px; font-weight: 800; letter-spacing: 0.5px; color: ${primaryColor}; text-transform: uppercase; }
    .school-addr { font-size: 10px; letter-spacing: 0.5px; color: #444; margin-top: 2px; }
    .school-aff { font-size: 8px; color: #666; margin-top: 1px; }
    .rule { border-top: 2px solid ${primaryColor}; border-bottom: 1px solid ${primaryColor}; height: 3px; margin: 6px 0 14px; }
    .tc-title { font-size: 15px; font-weight: 700; text-align: center; text-decoration: underline; margin-bottom: 14px; }
    .meta-row { display: flex; justify-content: space-between; font-size: 12px; margin-bottom: 8px; }
    .pen-row { font-size: 12px; font-weight: 700; margin-bottom: 14px; }
    .field-row { display: flex; font-size: 11.5px; margin-bottom: 11px; line-height: 1.5; }
    .field-row.sub { margin-left: 22px; }
    .field-num { width: 22px; flex-shrink: 0; }
    .field-label { flex-shrink: 0; }
    .field-value { flex: 1; border-bottom: 1px solid #000; font-weight: 700; margin-left: 6px; padding-left: 6px; }
    .certify-note { font-size: 11.5px; margin-top: 10px; }
    .sig-section { display: flex; justify-content: flex-end; margin-top: 46px; }
    .sig-block { text-align: center; font-size: 11px; }
    .sig-block .seal { font-size: 9.5px; color: #666; margin-top: 2px; }
    .footer-note { margin-top: 12mm; padding-top: 4pt; border-top: 0.5pt solid #ccc; text-align: center; font-size: 7pt; color: #888; }
    @media print {
      body { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
    }
  </style>
</head>
<body>
  <div class="tc-page">
    <div class="header">
      <div class="header-flex">
        ${logo ? `<img class="logo" src="${logo}" alt="Logo">` : ""}
        <div class="school-block">
          <div class="school-name">${e(schoolName)}</div>
          ${schoolAddress ? `<div class="school-addr">${e(schoolAddress)}</div>` : ""}
          ${affiliationNo ? `<div class="school-aff">Affiliation No: ${e(affiliationNo)}</div>` : ""}
        </div>
      </div>
    </div>
    <div class="rule"></div>

    <div class="tc-title">Transfer Certificate</div>

    <div class="meta-row">
      <span><strong>Affiliation No.</strong> ${e(affiliationNo) || blank()}</span>
      <span><strong>Admission No.</strong> ${e(data.admissionNo) || blank()}</span>
    </div>
    <div class="pen-row">PEN:- ${data.pen ? e(data.pen) : ""}</div>

    ${rowsHtml}

    <div class="certify-note">This is certify that above information is given as per the Admission Register.</div>

    <div class="sig-section">
      <div class="sig-block">
        <div><strong>Principal</strong></div>
        <div class="seal">(with seal impression)</div>
      </div>
    </div>

    <div class="footer-note">TC No: ${e(data.tcNo)} | Date: ${formatIndianDateLong(data.date)}</div>
  </div>
  <script>
    window.onload = function () {
      setTimeout(function () {
        try { window.focus(); window.print(); } catch (e) {}
      }, 400);
    };
  </script>
</body>
</html>`;
}

/** Opens a new window with the certificate and triggers the browser's print dialog automatically. */
export function printTCCertificate(data: TCPrintTemplateData): void {
  const html = buildTCPrintHTML(data);
  const w = window.open("", "_blank");
  if (!w) return;
  w.document.write(html);
  w.document.close();
}
