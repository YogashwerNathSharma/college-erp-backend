// ═══════════════════════════════════════════════════════════════════════════
// SHARED ADMIT-CARD PRINT
// ───────────────────────────────────────────────────────────────────────────
// Single source of truth for how a printed admit card looks. EVERY place that
// prints admit cards (Admit Card page — single / class / school bulk — AND the
// "Admit Card Register" report in Exam Reports) imports from here, so the exact
// same card layout is produced everywhere. Do NOT duplicate this markup.
//
// Layout is configurable: orientation (portrait / landscape) and a grid of
// columns × rows per page (e.g. 2×4 = 8 cards per A4 page, 4,4 arrangement).
// ═══════════════════════════════════════════════════════════════════════════

import { getFullUrl } from "./url";

// Safely format a date that may be ISO, a Date, or an already-formatted string.
const safeDate = (val?: string): string => {
  if (!val) return "";
  const d = new Date(val);
  if (!isNaN(d.getTime())) return d.toLocaleDateString("en-IN");
  return String(val);
};

// Initials from a name, used for the photo fallback.
const nameInitials = (name?: string): string =>
  (name || "")
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => (w[0] || "").toUpperCase())
    .join("");

// Full detail shape returned by `/api/exam/:examId/admit-card/:studentId`
// and (as an array) by `/api/exam/admit-cards/bulk`.
export interface AdmitCardDetail {
  admitCard?: any;
  allottedRoom?: string;
  seatNo?: string;
  student: {
    name: string;
    fatherName?: string;
    motherName?: string;
    rollNo?: string;
    admissionNo?: string;
    dob?: string;
    photoUrl?: string;
    class?: { name: string };
    section?: { name: string } | null;
  };
  exam: { name: string; type?: string; class?: { name: string }; section?: { name: string } | null };
  tenant: { name: string; address?: string; phone?: string; email?: string; logoUrl?: string; affiliationNo?: string };
  // Optional authorized Principal signature image (from Signature Master).
  principalSignatureUrl?: string;
  schedule: {
    examDate: string;
    startTime: string;
    endTime: string;
    subject: { name: string };
    room?: { name: string };
  }[];
}

// User-configurable print layout.
export interface AdmitCardLayout {
  orientation?: "portrait" | "landscape";
  columns?: number; // cards per row
  rows?: number;    // rows per page
  // "rms" (default) = R.M.S Academy design, 4 cards on one A4 landscape page (2 x 2). "schedule" = old layout with exam schedule table.
  design?: "rms" | "schedule";
}

// Default layout: portrait, 1 column × 3 rows = 3 cards per page (old behaviour).
export const DEFAULT_LAYOUT: Required<AdmitCardLayout> = {
  orientation: "portrait",
  columns: 1,
  rows: 3,
};

// Kept for backwards-compatibility (old imports). No longer used internally.
export const CARDS_PER_PAGE = 3;

// Build the print stylesheet for a given layout. The grid is driven by the
// chosen columns × rows so the cards tile the page evenly.
const buildStyles = (layout: Required<AdmitCardLayout>): string => {
  const { orientation, columns, rows } = layout;
  // Gap between cards (mm). Account for it when sizing card height.
  const gap = 3;
  return `
  @page { size: A4 ${orientation}; margin: 6mm; }
  * { -webkit-print-color-adjust: exact !important; print-color-adjust: exact !important; color-adjust: exact !important; box-sizing: border-box; }
  body { margin: 0; padding: 0; font-family: Arial, sans-serif; }

  .page {
    width: 100%;
    display: grid;
    grid-template-columns: repeat(${columns}, 1fr);
    grid-auto-rows: 1fr;
    gap: ${gap}mm;
    page-break-after: always;
    break-after: page;
    /* Fill the printable height so rows divide evenly. A4 printable height is
       ~285mm portrait / ~198mm landscape after 6mm margins. */
    height: ${orientation === "portrait" ? 285 : 198}mm;
  }
  .page:last-child { page-break-after: avoid; break-after: avoid; }

  .card {
    border: 1.5px solid #333;
    border-radius: 5px;
    padding: 5px 8px 8px;
    overflow: hidden;
    display: flex;
    flex-direction: column;
    break-inside: avoid;
    page-break-inside: avoid;
  }
  .school-header { display: flex; align-items: center; gap: 6px; margin-bottom: 3px; }
  .school-header img { width: 36px; height: 36px; object-fit: contain; }
  .school-header .spacer { width: 36px; flex-shrink: 0; }
  .school-info { flex: 1; text-align: center; }
  .school-name { font-size: 11px; font-weight: bold; }
  .school-sub { font-size: 8px; color: #555; }
  .title-bar { background: #1e3a8a !important; color: white !important; text-align: center; padding: 2px 4px; border-radius: 3px; margin: 3px 0; }
  .title-bar h2 { margin: 0; font-size: 10px; }
  .title-bar p  { margin: 0; font-size: 8px; }
  .info-photo { display: flex; gap: 10px; align-items: flex-start; margin-bottom: 3px; }
  .info-table { flex: 1; border-collapse: collapse; font-size: 8px; }
  .info-table td { padding: 1px 2px; }
  .info-table .lbl { color: #555; white-space: nowrap; font-weight: 600; width: 30%; }
  .photo { width: 50px; height: 60px; border: 1px solid #ccc; display: flex; align-items: center; justify-content: center; border-radius: 3px; overflow: hidden; font-size: 7px; color: #888; text-align: center; flex-shrink: 0; margin-right: 5px; }
  .photo img { width: 100%; height: 100%; object-fit: cover; }
  .schedule-table { width: 100%; border-collapse: collapse; font-size: 7.5px; margin-top: 2px; }
  .schedule-table th { background: #1e3a8a !important; color: white !important; padding: 2px 3px; text-align: left; }
  .schedule-table td { padding: 2px 3px; border-bottom: 0.5px solid #ddd; }
  .sigs { display: flex; justify-content: space-between; margin-top: auto; padding: 8px 15px 0; font-size: 7.5px; text-align: center; }
  .sig-line { border-top: 0.5px solid #333; width: 70px; margin: 0 auto 2px; }
`;
};

// The canonical portrait 1×3 stylesheet (kept exported for backwards-compat).
export const ADMIT_CARD_PRINT_STYLES = buildStyles(DEFAULT_LAYOUT);

// ───────────────────────────────────────────────────────────────────────────
// R.M.S design: 4 cards on one A4 landscape page (2 columns x 2 rows)
// ───────────────────────────────────────────────────────────────────────────
// Background tint (0 = white, 100 = full colour). Set from the Admit Card page, kept in the browser.
export const getAdmitBgLevel = (): number => {
  const v = Number(localStorage.getItem("admitBgLevel"));
  return Number.isFinite(v) && localStorage.getItem("admitBgLevel") !== null ? Math.min(100, Math.max(0, v)) : 0;
};
const mixWhite = (hex: string, level: number): string => {
  const n = parseInt(hex.slice(1), 16), k = level / 100;
  const c = (v: number) => Math.round(255 - (255 - v) * k).toString(16).padStart(2, "0");
  return `#${c((n >> 16) & 255)}${c((n >> 8) & 255)}${c(n & 255)}`;
};

const buildRmsStyles = (full = false): string => {
  const lvl = getAdmitBgLevel();
  const cardBg = mixWhite("#9cc4f2", lvl);
  const wave2 = mixWhite("#8fc0f5", Math.max(lvl, 40));
  return `
  @page { size: A4 landscape; margin: 6mm; }
  * { -webkit-print-color-adjust: exact !important; print-color-adjust: exact !important; box-sizing: border-box; }
  body { margin: 0; padding: 0; font-family: Arial, Helvetica, sans-serif; color: #0b1f4d; }
  .page { position: relative; width: 285mm; height: 198mm; display: grid; grid-template-columns: 1fr 1fr; grid-template-rows: 1fr 1fr; gap: 4mm; page-break-after: always; break-after: page; }
  .page:last-child { page-break-after: avoid; break-after: avoid; }
  /* dashed cut lines */
  .page::before { content: ""; position: absolute; left: 50%; top: 0; bottom: 0; border-left: 0.3mm dashed #777; z-index: 5; }
  .page::after { content: ""; position: absolute; top: 50%; left: 0; right: 0; border-top: 0.3mm dashed #777; z-index: 5; }

  .rms { position: relative; overflow: hidden; border: 0.6mm solid #1f4aa8; border-radius: 4mm; background: ${cardBg} !important; padding: 2.5mm 3mm 0; display: flex; flex-direction: column; break-inside: avoid; page-break-inside: avoid; }
  .rms-head { display: flex; align-items: center; gap: 2mm; position: relative; }
  .rms-head img { width: 23mm; height: 23mm; object-fit: contain; flex: none; }
  .rms-head .ph { width: 23mm; flex: none; }
  .rms-title { flex: 1; min-width: 0; text-align: center; line-height: 1.12; padding-right: 23mm; }
  .rms-name { font-size: 19pt; font-weight: 900; color: #0b2a78; letter-spacing: 0.2pt; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .rms-sub { font-size: 8.5pt; font-weight: 700; color: #0b2a78; text-transform: uppercase; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .rms-exam { font-size: 10pt; font-weight: 700; color: #0b2a78; }
  .rms-pill { display: flex; align-items: center; gap: 2mm; margin: 1.2mm 0 1.5mm; }
  .rms-pill::before, .rms-pill::after { content: ""; flex: 1; border-top: 0.4mm solid #1f4aa8; }
  .rms-pill span { background: #0b2a78 !important; color: #fff !important; font-size: 15pt; font-weight: 900; padding: 0.4mm 7mm; border-radius: 2.5mm; letter-spacing: 0.3pt; }
  .rms-body { display: flex; gap: 3mm; flex: 1; min-height: 0; }
  .rms-fields { flex: 1; min-width: 0; display: flex; flex-direction: column; justify-content: center; gap: 2.2mm; }
  .rms-row { display: flex; gap: 4mm; align-items: flex-end; }
  .rms-f { display: flex; align-items: flex-end; min-width: 0; font-size: 9.5pt; color: #111; }
  .rms-f .lb { white-space: nowrap; }
  .rms-f .vl { flex: 1; min-width: 0; margin-left: 1mm; border-bottom: 0.3mm dotted #333; padding: 0 1mm; font-family: "Segoe Script", "Segoe Print", "Bradley Hand", "Comic Sans MS", cursive; font-size: 11pt; color: #1a3bb3; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; line-height: 1.25; min-height: 5.5mm; }
  .rms-nocase { text-transform: none; }
  .rms-f.wide { flex: 1.7; }
  .rms-f.narrow { flex: 1; }
  .rms-photo { width: 27mm; height: 33mm; background: #2f8fe8 !important; border: 0.4mm solid #1f4aa8; flex: none; align-self: flex-start; display: flex; align-items: center; justify-content: center; overflow: hidden; color: #fff; font-weight: 700; font-size: 14pt; }
  .rms-photo img { width: 100%; height: 100%; object-fit: cover; }
  .rms-line { border-top: 0.3mm solid #1f4aa8; margin: 1mm 0 0; }
  .rms-sigs { display: flex; justify-content: space-between; padding: 0 3mm 1.5mm; height: 16mm; align-items: flex-end; font-size: 9.5pt; font-weight: 700; color: #0b2a78; }
  .rms-sigs .sg { position: relative; padding-top: 1mm; }
  .rms-sigs .sg img { position: absolute; left: 50%; transform: translateX(-50%); bottom: 4.5mm; height: 8.5mm; max-width: 30mm; object-fit: contain; mix-blend-mode: darken; }
  .rms-note { position: relative; z-index: 2; border-top: 0.3mm solid #1f4aa8; padding: 1.2mm 0 1.5mm; margin-top: 0.5mm; font-size: 8pt; line-height: 1.25; color: #111; width: 72%; margin-top: 0; }
  .rms-wave1 { position: absolute; right: -6mm; bottom: -6mm; width: 52%; height: 15mm; background: #1f4aa8 !important; border-top-left-radius: 100% 100%; }
  .rms-wave2 { position: absolute; right: -6mm; bottom: -6mm; width: 58%; height: 17mm; background: ${wave2} !important; border-top-left-radius: 100% 100%; z-index: 0; }
  .rms-wave1 { z-index: 1; }
  ${full ? `
  /* Full card with exam schedule: 2 cards per A4 landscape page, side by side */
  .page { grid-template-columns: 1fr 1fr; grid-template-rows: 1fr; }
  .page::after { display: none; }
  .rms-name { font-size: 15pt; }
  .rms-sub { font-size: 7.5pt; }
  .rms-exam { font-size: 9pt; }
  .rms-pill span { font-size: 12.5pt; padding: 0.3mm 5mm; }
  .rms-body { flex: none; }
  .rms-fields { gap: 1.6mm; }
  .rms-f { font-size: 8.5pt; }
  .rms-f .vl { font-size: 9.5pt; min-height: 5mm; }
  .rms-photo { width: 22mm; height: 27mm; }
  .rms-sch { width: 100%; border-collapse: collapse; margin: 2mm 0 0; font-size: 8pt; color: #111; }
  .rms-sch th { background: #0b2a78 !important; color: #fff !important; padding: 1mm 2mm; text-align: left; font-size: 8pt; }
  .rms-sch td { padding: 0.9mm 2mm; border-bottom: 0.25mm solid #b9c8e6; }
  .rms-sch tr:nth-child(even) td { background: rgba(31,74,168,0.06) !important; }
  .rms-gap { flex: 1; min-height: 1mm; }
  ` : ""}
`;
};

// R.M.S design card (no exam schedule table, as in the approved design)
export const renderRmsCardHTML = (data: AdmitCardDetail, full = false): string => {
  const logoUrl = getFullUrl(data.tenant?.logoUrl);
  const photoUrl = getFullUrl(data.student?.photoUrl);
  const sigUrl = getFullUrl(data.principalSignatureUrl);
  const fb = nameInitials(data.student?.name) || "Photo";
  const cls = [data.student?.class?.name || data.exam?.class?.name || "", data.student?.section?.name || ""].filter(Boolean).join("-");
  const phones = data.tenant?.phone || "";
  const logo = logoUrl ? `<img src="${logoUrl}" alt="" onerror="this.style.visibility='hidden'" />` : `<div class="ph"></div>`;
  return `
    <div class="rms">
      <div class="rms-head">
        ${logo}
        <div class="rms-title">
          <div class="rms-name">${data.tenant?.name || "School Name"}</div>
          ${data.tenant?.address ? `<div class="rms-sub">${data.tenant.address}</div>` : ""}
          ${data.tenant?.affiliationNo ? `<div class="rms-sub">Affiliation No. : ${data.tenant.affiliationNo}</div>` : ""}
          ${(phones || data.tenant?.email) ? `<div class="rms-sub rms-nocase">${phones ? `&#9742; ${phones}` : ""}${phones && data.tenant?.email ? " &nbsp;|&nbsp; " : ""}${data.tenant?.email ? `&#9993; ${data.tenant.email}` : ""}</div>` : ""}
        </div>
      </div>
      <div class="rms-pill"><span>ADMIT CARD${data.exam?.name ? " - " + data.exam.name + " Exam" : ""}</span></div>
      <div class="rms-body">
        <div class="rms-fields">
          <div class="rms-row">
            <div class="rms-f wide"><span class="lb">Name</span><span class="vl">${data.student?.name || ""}</span></div>
            <div class="rms-f narrow"><span class="lb">Class</span><span class="vl">${cls}</span></div>
          </div>
          <div class="rms-row">
            <div class="rms-f wide"><span class="lb">Father's Name :</span><span class="vl">${data.student?.fatherName || ""}</span></div>
            <div class="rms-f narrow"><span class="lb">Roll no.</span><span class="vl">${data.student?.rollNo || ""}</span></div>
          </div>
          <div class="rms-row">
            <div class="rms-f wide"><span class="lb">Admission No. :</span><span class="vl">${data.student?.admissionNo || ""}</span></div>
          </div>
        </div>
        <div class="rms-photo">${photoUrl ? `<img src="${photoUrl}" alt="" onerror="this.style.display='none';this.parentNode.innerText=this.getAttribute('data-fb');" data-fb="${fb}" />` : fb}</div>
      </div>
      ${full ? `<table class="rms-sch"><thead><tr><th>Subject</th><th>Date</th><th>Time</th></tr></thead><tbody>${(data.schedule || []).map((x) => `<tr><td>${x.subject?.name || ""}</td><td>${safeDate(x.examDate)}</td><td>${x.startTime || ""}${x.endTime ? " – " + x.endTime : ""}</td></tr>`).join("")}</tbody></table><div class="rms-gap"></div>` : ""}
      <div class="rms-line"></div>
      <div class="rms-sigs">
        <div class="sg">${sigUrl ? `<img src="${sigUrl}" alt="" />` : ""}Sign. Principal</div>
        <div class="sg" style="margin-right:12mm">Sign. Class Teacher</div>
      </div>
      <div class="rms-note">Note:-This Admit card must be carried in the exam hall,<br/>without this card no will be allowed to sit for the exam.</div>
      <div class="rms-wave2"></div><div class="rms-wave1"></div>
    </div>`;
};

// Render ONE admit card to an HTML string (the canonical card markup).
export const renderAdmitCardHTML = (data: AdmitCardDetail): string => {
  const logoUrl = getFullUrl(data.tenant?.logoUrl);
  const photoUrl = getFullUrl(data.student?.photoUrl);
  const principalSigUrl = getFullUrl(data.principalSignatureUrl);
  const photoFallback = nameInitials(data.student?.name) || "Photo";
  const scheduleRows = (data.schedule || [])
    .map(
      (s) => `
      <tr>
        <td>${s.subject?.name || ""}</td>
        <td>${safeDate(s.examDate)}</td>
        <td>${s.startTime || ""} – ${s.endTime || ""}</td>
      </tr>`
    )
    .join("");

  return `
    <div class="card">
      <div class="school-header">
        ${logoUrl ? `<img src="${logoUrl}" alt="logo" />` : ""}
        <div class="school-info">
          <div class="school-name">${data.tenant?.name || "School Name"}</div>
          ${data.tenant?.address ? `<div class="school-sub">${data.tenant.address}</div>` : ""}
          ${data.tenant?.phone ? `<div class="school-sub">Ph: ${data.tenant.phone}</div>` : ""}
        </div>
        <div class="spacer"></div>
      </div>
      <div class="title-bar">
        <h2>ADMIT CARD</h2>
        <p>${data.exam?.name || ""}</p>
      </div>
      <div class="info-photo">
        <table class="info-table">
          <tr>
            <td class="lbl">Name</td><td>: ${data.student?.name || ""}</td>
            <td class="lbl" style="padding-left:8px">Roll No</td><td>: ${data.student?.rollNo || ""}</td>
          </tr>
          <tr>
            <td class="lbl">Father</td><td>: ${data.student?.fatherName || ""}</td>
            <td class="lbl" style="padding-left:8px">Adm No</td><td>: ${data.student?.admissionNo || ""}</td>
          </tr>
          <tr>
            <td class="lbl">Class</td><td>: ${data.student?.class?.name || data.exam?.class?.name || ""}${data.student?.section?.name ? " - " + data.student.section.name : ""}</td>
            <td class="lbl" style="padding-left:8px">DOB</td><td>: ${safeDate(data.student?.dob)}</td>
          </tr>
          ${data.allottedRoom ? `<tr><td class="lbl">Room</td><td colspan="3">: ${data.allottedRoom}${data.seatNo ? " (Seat: " + data.seatNo + ")" : ""}</td></tr>` : ""}
        </table>
        <div class="photo">${photoUrl ? `<img src="${photoUrl}" alt="photo" onerror="this.style.display='none';this.parentNode.innerText=this.getAttribute('data-fb');" data-fb="${photoFallback}" />` : photoFallback}</div>
      </div>
      ${
        scheduleRows
          ? `
        <table class="schedule-table">
          <thead><tr><th>Subject</th><th>Date</th><th>Time</th></tr></thead>
          <tbody>${scheduleRows}</tbody>
        </table>`
          : ""
      }
      <div class="sigs">
        <div><div class="sig-line"></div>Class Teacher</div>
        <div>${principalSigUrl ? `<img src="${principalSigUrl}" alt="Principal Signature" style="height:34px;display:block;margin:0 auto 2px;object-fit:contain;mix-blend-mode:darken;" />` : ""}<div class="sig-line"></div>Principal</div>
      </div>
    </div>`;
};

// Open a print window and render the given admit cards using the chosen layout
// (orientation + columns × rows per page). Waits for images (logo / photos) to
// load before invoking print.
export const printAdmitCards = (
  allCards: AdmitCardDetail[],
  title: string,
  onError?: (msg: string) => void,
  layout?: AdmitCardLayout
): boolean => {
  const printWindow = window.open("", "_blank");
  if (!printWindow) {
    onError?.("Popup blocked! Please allow popups for this site and try again.");
    return false;
  }

  // R.M.S design (default): 4 cards on one A4 landscape page (2 x 2)
  const fullMode = layout?.design === "schedule";
  const useRms = true;

  // Resolve layout with sane bounds (1-6 columns, 1-10 rows).
  const resolved: Required<AdmitCardLayout> = {
    orientation: layout?.orientation || DEFAULT_LAYOUT.orientation,
    columns: Math.min(6, Math.max(1, layout?.columns || DEFAULT_LAYOUT.columns)),
    rows: Math.min(10, Math.max(1, layout?.rows || DEFAULT_LAYOUT.rows)),
  };
  const perPage = fullMode ? 2 : 4;

  let pagesHTML = "";
  for (let i = 0; i < allCards.length; i += perPage) {
    const chunk = allCards.slice(i, i + perPage);
    pagesHTML += `<div class="page">${chunk.map((c) => renderRmsCardHTML(c, fullMode)).join("")}</div>`;
  }

  // Write the full document in one shot. Writing synchronously (not relying on
  // window.onload, which can fail to fire for about:blank windows and leave the
  // print preview stuck on "Loading preview…") is more reliable.
  printWindow.document.open();
  printWindow.document.write(`
    <!DOCTYPE html><html><head><meta charset="UTF-8">
    <title>${title}</title>
    <style>${buildRmsStyles(fullMode)}</style>
    </head><body>${pagesHTML}</body></html>
  `);
  printWindow.document.close();

  let printed = false;
  const triggerPrint = () => {
    if (printed || printWindow.closed) return;
    printed = true;
    try {
      printWindow.focus();
      printWindow.print();
    } catch {
      /* ignore */
    }
  };

  const waitForImagesThenPrint = () => {
    const images = Array.from(printWindow.document.images);
    if (images.length === 0) {
      triggerPrint();
      return;
    }
    let remaining = images.length;
    const onOne = () => {
      if (--remaining <= 0) triggerPrint();
    };
    images.forEach((img) => {
      if (img.complete) onOne();
      else {
        img.addEventListener("load", onOne);
        img.addEventListener("error", onOne);
      }
    });
    // Hard fallback so it never hangs on "Loading preview…" if an image stalls.
    setTimeout(triggerPrint, 3000);
  };

  // Document is already written & closed, so images are discoverable now.
  // Give the layout a tick, then wait for images. Also a last-resort timeout.
  setTimeout(waitForImagesThenPrint, 200);
  setTimeout(triggerPrint, 5000);
  return true;
};
