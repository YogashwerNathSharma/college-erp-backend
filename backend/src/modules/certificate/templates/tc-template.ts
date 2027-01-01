/**
 * 📜 Transfer Certificate — HTML Template
 *
 * Matches the school's official printed TC layout: letterhead, numbered
 * fields with underlined blanks, certification line and Principal
 * signature block with seal. Used by certificate.service.ts to render
 * the printable/PDF Transfer Certificate for the "TC / Leaving
 * Certificate" section.
 */

export interface TCTemplateData {
  schoolName: string;
  schoolAddress: string;
  schoolLogo?: string;
  affiliationNo?: string;
  tcNumber: string;
  admissionNo: string;
  /** Permanent Education Number */
  pen?: string;
  studentName: string;
  fatherName: string;
  motherName: string;
  nationality?: string;
  /** Whether the candidate belongs to Scheduled Caste / Scheduled Tribe */
  belongsToSCST?: string;
  dateOfFirstAdmission?: string;
  classAtAdmission?: string;
  dob: string;
  dobInWords?: string;
  classAtLeaving: string;
  qualifiedForPromotion?: string;
  promotedToClass?: string;
  totalWorkingDays?: number | string;
  totalPresent?: number | string;
  conduct?: string;
  lastAttendanceDate: string;
  dateOfApplication?: string;
  issueDate: string;
  reason: string;
  admissionDate?: string;
}

export function generateTCHTML(data: TCTemplateData): string {
  const dash = (v?: string | number) => (v === undefined || v === null || v === "" ? "……………………" : String(v));

  const rows: Array<[string, string, boolean?]> = [
    ["Name of Student", dash(data.studentName)],
    ["Father's / Guardian's Name", dash(data.fatherName)],
    ["Mother's Name", dash(data.motherName)],
    ["Nationality", dash(data.nationality || "Indian")],
    ["Whether the candidate belongs to Scheduled Caste or Scheduled Tribe", dash(data.belongsToSCST || "No")],
    ["Date of First Admission in the school", `${dash(data.dateOfFirstAdmission || data.admissionDate)}&nbsp;&nbsp;&nbsp;Class: ${dash(data.classAtAdmission)}`],
    ["Date of Birth according to Admission Register (in figures)", dash(data.dob)],
    ["( in words )", dash(data.dobInWords), true],
    ["Class in which the student last studied (in figures)", dash(data.classAtLeaving)],
    ["Whether qualified for promotion to the higher class", dash(data.qualifiedForPromotion || "Yes")],
    ["If so, to which class (in figures)", dash(data.promotedToClass), true],
    ["Total no. of working days", dash(data.totalWorkingDays)],
    ["Total no. of days student attended", dash(data.totalPresent)],
    ["General Conduct", dash(data.conduct || "Good")],
    ["Last date of school attend", dash(data.lastAttendanceDate)],
    ["Date of application for certificate", dash(data.dateOfApplication)],
    ["Date of issue of certificate", dash(data.issueDate)],
    ["Reason for leaving the school", dash(data.reason)],
  ];

  let rowNum = 0;
  const rowsHtml = rows
    .map(
      ([label, value, sub]) => {
        if (!sub) rowNum += 1;
        return `
      <div class="field-row${sub ? " sub" : ""}">
        <span class="field-num">${sub ? "" : `${rowNum}.`}</span>
        <span class="field-label">${label}</span>
        <span class="field-value">${value}</span>
      </div>`;
      }
    )
    .join("\n");

  return `<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <style>
    @page { size: A4; margin: 15mm; }
    * { box-sizing: border-box; margin: 0; padding: 0; }
    body { font-family: Calibri, Arial, sans-serif; color: #111; background: #fff; }
    .tc-page { width: 210mm; min-height: 297mm; padding: 10mm 14mm; }
    .header { text-align: center; margin-bottom: 4px; }
    .header img.logo { width: 54px; height: 54px; object-fit: contain; margin-bottom: 4px; }
    .school-name { font-size: 26px; font-weight: 800; letter-spacing: 1px; color: #1F3864; }
    .school-addr { font-size: 11px; letter-spacing: 1px; color: #1F3864; margin-top: 2px; }
    .rule { border-top: 2px solid #1F3864; border-bottom: 1px solid #1F3864; height: 3px; margin: 6px 0 14px; }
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
    .sig-block .role { margin-top: 2px; }
    .sig-block .seal { font-size: 9.5px; color: #666; margin-top: 2px; }
    @media print {
      body { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
    }
  </style>
</head>
<body>
  <div class="tc-page">
    <div class="header">
      ${data.schoolLogo ? `<img class="logo" src="${data.schoolLogo}" alt="Logo">` : ""}
      <div class="school-name">${data.schoolName}</div>
      ${data.schoolAddress ? `<div class="school-addr">${data.schoolAddress}</div>` : ""}
    </div>
    <div class="rule"></div>

    <div class="tc-title">Transfer Certificate</div>

    <div class="meta-row">
      <span><strong>Affiliation No.</strong> ${dash(data.affiliationNo)}</span>
      <span><strong>Admission No.</strong> ${dash(data.admissionNo)}</span>
    </div>
    <div class="pen-row">PEN:- ${data.pen ? data.pen : ""}</div>

    ${rowsHtml}

    <div class="certify-note">This is certify that above information is given as per the Admission Register.</div>

    <div class="sig-section">
      <div class="sig-block">
        <div class="role"><strong>Principal</strong></div>
        <div class="seal">(with seal impression)</div>
      </div>
    </div>
  </div>
</body>
</html>`;
}
