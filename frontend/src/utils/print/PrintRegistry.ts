/**
 * ═══════════════════════════════════════════════════════════════
 * UNIFIED PRINT SYSTEM — Single Source of Truth for ALL prints
 * ═══════════════════════════════════════════════════════════════
 * 
 * This file is the ONLY place where print formats are defined.
 * Change format HERE → changes EVERYWHERE (receipts, reports, TC, certificates).
 * 
 * How it works:
 * 1. Templates defined here with HTML layout
 * 2. All print components call `printDocument(type, data)`
 * 3. YN-UDP designer can override templates via DB
 * 4. Built-in templates used as fallback
 * 
 * USAGE:
 *   import { printDocument } from "@/utils/print/PrintRegistry";
 *   printDocument("fee_receipt", { studentName: "...", amount: 57600, ... });
 */

// ═══ TYPES ═══
export type PrintDocumentType = 
  | "fee_receipt" 
  | "fee_card"
  | "report_card" 
  | "transfer_certificate" 
  | "character_certificate"
  | "bonafide_certificate"
  | "admit_card"
  | "id_card";

export interface PrintConfig {
  pageSize: "A4" | "A5" | "HALF_A4" | "LETTER";
  orientation: "portrait" | "landscape";
  copies: number; // e.g., 2 for student + school copy
  margins: { top: number; right: number; bottom: number; left: number }; // in mm
}

// ═══ GLOBAL PRINT SETTINGS ═══
// These can be overridden from Settings page and saved in localStorage/DB
export const getSchoolInfo = () => {
  const tenant = JSON.parse(localStorage.getItem("tenant") || "{}");
  const rawLogo = tenant.logoUrl || tenant.logo || '';
  const API_BASE = (import.meta as any).env?.VITE_API_URL || (window.location.hostname !== 'localhost' ? 'https://college-erp-backend-91zi.onrender.com' : '');
  const resolvedLogo = rawLogo
    ? rawLogo.startsWith('http') ? rawLogo
      : rawLogo.startsWith('/') ? `${API_BASE}${rawLogo}`
      : `${API_BASE}/uploads/${rawLogo}`
    : '';
  return {
    name: tenant.schoolName || tenant.name || "R.M.S. ACADEMY",
    address: tenant.address || "",
    phone: tenant.phone || "",
    email: tenant.email || "",
    logoUrl: resolvedLogo,
  };
};

// ═══ PAGE SIZE CONFIGS ═══
const PAGE_SIZES: Record<string, { width: string; height: string }> = {
  A4: { width: "210mm", height: "297mm" },
  A5: { width: "148mm", height: "210mm" },
  HALF_A4: { width: "210mm", height: "148mm" },
  LETTER: { width: "216mm", height: "279mm" },
};

// ═══ DEFAULT CONFIGS PER DOCUMENT TYPE ═══
const DEFAULT_CONFIGS: Record<PrintDocumentType, PrintConfig> = {
  fee_receipt: { pageSize: "A4", orientation: "portrait", copies: 2, margins: { top: 10, right: 10, bottom: 10, left: 10 } },
  fee_card: { pageSize: "A4", orientation: "portrait", copies: 1, margins: { top: 8, right: 8, bottom: 8, left: 8 } },
  report_card: { pageSize: "A4", orientation: "portrait", copies: 1, margins: { top: 15, right: 15, bottom: 15, left: 15 } },
  transfer_certificate: { pageSize: "A4", orientation: "portrait", copies: 1, margins: { top: 20, right: 20, bottom: 20, left: 20 } },
  character_certificate: { pageSize: "A4", orientation: "portrait", copies: 1, margins: { top: 20, right: 20, bottom: 20, left: 20 } },
  bonafide_certificate: { pageSize: "A4", orientation: "portrait", copies: 1, margins: { top: 20, right: 20, bottom: 20, left: 20 } },
  admit_card: { pageSize: "A4", orientation: "landscape", copies: 1, margins: { top: 10, right: 10, bottom: 10, left: 10 } },
  id_card: { pageSize: "A5", orientation: "portrait", copies: 1, margins: { top: 5, right: 5, bottom: 5, left: 5 } },
};

// ═══ GET SAVED CONFIG (from localStorage or default) ═══
export const getPrintConfig = (type: PrintDocumentType): PrintConfig => {
  try {
    const saved = localStorage.getItem(`printConfig_${type}`);
    if (saved) return JSON.parse(saved);
  } catch {}
  return DEFAULT_CONFIGS[type];
};

// ═══ SAVE CONFIG ═══
export const savePrintConfig = (type: PrintDocumentType, config: PrintConfig) => {
  localStorage.setItem(`printConfig_${type}`, JSON.stringify(config));
};

// ═══ NUMBER TO WORDS ═══
const numberToWords = (num: number): string => {
  if (num === 0) return "Zero";
  const ones = ["", "One", "Two", "Three", "Four", "Five", "Six", "Seven", "Eight", "Nine",
    "Ten", "Eleven", "Twelve", "Thirteen", "Fourteen", "Fifteen", "Sixteen", "Seventeen", "Eighteen", "Nineteen"];
  const tens = ["", "", "Twenty", "Thirty", "Forty", "Fifty", "Sixty", "Seventy", "Eighty", "Ninety"];
  const convert = (n: number): string => {
    if (n < 20) return ones[n];
    if (n < 100) return tens[Math.floor(n / 10)] + (n % 10 ? " " + ones[n % 10] : "");
    if (n < 1000) return ones[Math.floor(n / 100)] + " Hundred" + (n % 100 ? " " + convert(n % 100) : "");
    if (n < 100000) return convert(Math.floor(n / 1000)) + " Thousand" + (n % 1000 ? " " + convert(n % 1000) : "");
    if (n < 10000000) return convert(Math.floor(n / 100000)) + " Lakh" + (n % 100000 ? " " + convert(n % 100000) : "");
    return convert(Math.floor(n / 10000000)) + " Crore" + (n % 10000000 ? " " + convert(n % 10000000) : "");
  };
  return "Rs. " + convert(Math.round(num)) + " only.";
};

// ═══ GET FEE PERIOD TEXT ═══
const getFeePeriod = (installmentNo: number, dueDate?: string, session?: string): string => {
  const months = ["Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec", "Jan", "Feb", "Mar"];
  if (dueDate) {
    const d = new Date(dueDate);
    const monthName = d.toLocaleString("en-IN", { month: "long", year: "numeric" });
    return `${monthName} (Installment #${installmentNo} of 12)`;
  }
  const monthIdx = ((installmentNo - 1) % 12);
  let startYear: number;
  if (session) {
    startYear = parseInt(session.split("-")[0]) || new Date().getFullYear();
  } else {
    const now = new Date();
    startYear = now.getMonth() >= 3 ? now.getFullYear() : now.getFullYear() - 1;
  }
  const displayYear = monthIdx >= 9 ? startYear + 1 : startYear;
  return `${months[monthIdx]} ${displayYear} (Installment #${installmentNo} of 12)`;
};

// ═══════════════════════════════════════════════════════════════
// TEMPLATE: FEE RECEIPT (Dual Copy — Student + School)
// ═══════════════════════════════════════════════════════════════
const feeReceiptTemplate = (data: any): string => {
  const school = getSchoolInfo();
  const period = data.feePeriod || getFeePeriod(data.installmentNo || 1, data.dueDate, data.session);
  // Installment total = sum of fee items (particulars) for this installment
  const totalItemsAmount = data.feeItems?.length > 0 
    ? data.feeItems.reduce((sum: number, item: any) => sum + (item.amount || 0), 0) 
    : (data.amount || 0);
  // Discount Amount
  const discountAmount = data.discountAmount || 0;
  // Net payable for this installment = total - discount
  const installmentNet = data.installmentNet || (totalItemsAmount - discountAmount);
  // Paid amount (this transaction)
  const paidAmount = data.amount || 0;
  // Balance for THIS installment (after this payment)
  const installmentBalance = data.balance ?? Math.max(0, installmentNet - paidAmount);
  // Annual totals
  const annualFee = data.annualFee || data.totalDue || 0;
  const annualDiscount = data.annualDiscount || 0;
  const annualBalance = data.annualBalance ?? (annualFee - (data.totalPaidTillDate || paidAmount));
  // Total paid till date (across all installments)
  const totalPaidTillDate = data.totalPaidTillDate || paidAmount;
  
  const payDate = data.paymentDate ? new Date(data.paymentDate).toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" }) : "—";

  const singleCopy = (copyType: string) => `
    <div style="width:49%;border:1px solid #000;padding:8px;font-size:11px;font-family:'Courier New',monospace;box-sizing:border-box;">
      <div style="text-align:center;border-bottom:1px solid #000;padding-bottom:5px;margin-bottom:5px;">
        ${school.logoUrl ? `<img src="${school.logoUrl}" style="width:40px;height:40px;float:left;" />` : ""}
        <h2 style="margin:0;font-size:14px;letter-spacing:1px;">${school.name}</h2>
        <p style="margin:0;font-size:9px;">${school.address}</p>
        <p style="margin:0;font-size:9px;">${school.phone}${school.email ? " | " + school.email : ""}</p>
      </div>
      <div style="text-align:center;background:#000;color:#fff;padding:2px;font-size:10px;margin-bottom:5px;">
        FEE RECEIPT (${copyType})
      </div>
      <div style="text-align:center;font-size:10px;margin-bottom:5px;">Session : ${data.session || (() => { const now = new Date(); const y = now.getMonth() >= 3 ? now.getFullYear() : now.getFullYear() - 1; return y + "-" + String(y + 1).slice(2); })()}</div>
      <table style="width:100%;font-size:10px;margin-bottom:5px;border-collapse:collapse;" cellpadding="2">
        <tr><td style="padding:1px 0;white-space:nowrap;"><strong>Receipt No.</strong> ${data.receiptNo || "—"}</td><td style="padding:1px 0;text-align:right;white-space:nowrap;"><strong>Date.</strong> ${payDate}</td></tr>
        <tr><td style="padding:1px 0;"><strong>Student.</strong> ${data.studentName || "—"}</td><td style="padding:1px 0;text-align:right;"><strong>Adm.No.</strong> ${data.admissionNo || "—"}</td></tr>
        <tr><td style="padding:1px 0;" colspan="2"><strong>Father.</strong> ${data.fatherName || "—"}</td></tr>
        <tr><td style="padding:1px 0;white-space:nowrap;"><strong>Class.</strong> ${data.className || "—"} ${data.section || ""}  &nbsp; <strong>Roll.</strong> ${data.rollNumber || "—"}</td><td style="padding:1px 0;text-align:right;white-space:nowrap;"><strong>Mode.</strong> ${data.method || "CASH"}</td></tr>
        <tr><td style="padding:1px 0;" colspan="2"><strong>Month.</strong> ${period}</td></tr>
      </table>
      <table style="width:100%;border-collapse:collapse;border:1px solid #000;margin-bottom:5px;">
        <thead><tr style="background:#f0f0f0;"><th style="border:1px solid #000;padding:2px;text-align:left;font-size:10px;">S.No</th><th style="border:1px solid #000;padding:2px;text-align:left;font-size:10px;">Particulars</th><th style="border:1px solid #000;padding:2px;text-align:right;font-size:10px;">Amount (Rs)</th></tr></thead>
        <tbody>
          ${data.feeItems && data.feeItems.length > 0
            ? data.feeItems.map((item: any, idx: number) =>
                `<tr><td style="border:1px solid #000;padding:2px;font-size:10px;">${idx + 1}</td><td style="border:1px solid #000;padding:2px;font-size:10px;">${item.name || "Fee"}</td><td style="border:1px solid #000;padding:2px;text-align:right;font-size:10px;">${(item.amount || 0).toLocaleString("en-IN")}</td></tr>`
              ).join("")
            : `<tr><td style="border:1px solid #000;padding:2px;">1</td><td style="border:1px solid #000;padding:2px;">${data.feeHead || "Fee"}</td><td style="border:1px solid #000;padding:2px;text-align:right;">${totalItemsAmount.toLocaleString("en-IN")}</td></tr>`
          }
          <tr style="background:#f0f0f0;"><td style="border:1px solid #000;padding:2px;"></td><td style="border:1px solid #000;padding:2px;font-weight:bold;font-size:10px;">Total Amount</td><td style="border:1px solid #000;padding:2px;text-align:right;font-weight:bold;font-size:10px;">${totalItemsAmount.toLocaleString("en-IN")}</td></tr>
          ${discountAmount > 0 ? `<tr style="background:#fef3c7;"><td style="border:1px solid #000;padding:2px;"></td><td style="border:1px solid #000;padding:2px;font-weight:bold;color:#92400e;font-size:10px;">Discount${data.discountName ? " (" + data.discountName + ")" : ""}</td><td style="border:1px solid #000;padding:2px;text-align:right;font-weight:bold;color:#92400e;font-size:10px;">- ${discountAmount.toLocaleString("en-IN")}</td></tr>` : ""}
          ${discountAmount > 0 ? `<tr style="background:#f0f0f0;"><td style="border:1px solid #000;padding:2px;"></td><td style="border:1px solid #000;padding:2px;font-weight:bold;font-size:10px;">Net Payable</td><td style="border:1px solid #000;padding:2px;text-align:right;font-weight:bold;font-size:10px;">${(totalItemsAmount - discountAmount).toLocaleString("en-IN")}</td></tr>` : ""}
          <tr style="background:#d4edda;"><td style="border:1px solid #000;padding:2px;"></td><td style="border:1px solid #000;padding:2px;font-weight:bold;color:green;font-size:10px;">Paid Amount (This Receipt)</td><td style="border:1px solid #000;padding:2px;text-align:right;font-weight:bold;color:green;font-size:10px;">${paidAmount.toLocaleString("en-IN")}</td></tr>
          ${installmentBalance > 0 ? `<tr style="background:#fff3cd;"><td style="border:1px solid #000;padding:2px;"></td><td style="border:1px solid #000;padding:2px;font-weight:bold;color:#b45309;font-size:10px;">Installment Balance</td><td style="border:1px solid #000;padding:2px;text-align:right;font-weight:bold;color:#b45309;font-size:10px;">${installmentBalance.toLocaleString("en-IN")}</td></tr>` : ""}
          <tr style="border-top:2px solid #000;"><td style="border:1px solid #000;padding:2px;" colspan="3"><hr style="border:none;border-top:1px dashed #999;margin:0;"/></td></tr>
          <tr style="background:#e8f4fd;"><td style="border:1px solid #000;padding:2px;"></td><td style="border:1px solid #000;padding:2px;font-weight:bold;font-size:10px;">Annual Fee (Full Year)</td><td style="border:1px solid #000;padding:2px;text-align:right;font-weight:bold;font-size:10px;">${annualFee.toLocaleString("en-IN")}</td></tr>
          ${annualDiscount > 0 ? `<tr style="background:#fef3c7;"><td style="border:1px solid #000;padding:2px;"></td><td style="border:1px solid #000;padding:2px;font-size:10px;color:#92400e;">Total Discount</td><td style="border:1px solid #000;padding:2px;text-align:right;font-size:10px;color:#92400e;">- ${annualDiscount.toLocaleString("en-IN")}</td></tr>` : ""}
          <tr style="background:#e8f4fd;"><td style="border:1px solid #000;padding:2px;"></td><td style="border:1px solid #000;padding:2px;font-size:10px;">Total Paid Till Date</td><td style="border:1px solid #000;padding:2px;text-align:right;font-size:10px;">${totalPaidTillDate.toLocaleString("en-IN")}</td></tr>
          <tr style="background:#fff3cd;"><td style="border:1px solid #000;padding:2px;"></td><td style="border:1px solid #000;padding:2px;font-weight:bold;color:red;font-size:10px;">Annual Balance Remaining</td><td style="border:1px solid #000;padding:2px;text-align:right;font-weight:bold;color:red;font-size:10px;">${annualBalance > 0 ? annualBalance.toLocaleString("en-IN") : "0"}</td></tr>
        </tbody>
      </table>
      <p style="font-size:9px;margin-bottom:3px;"><strong>In Words:</strong> ${numberToWords(paidAmount)}</p>
      <div style="margin-top:10px;display:flex;justify-content:space-between;font-size:9px;">
        <span style="border-top:1px solid #000;padding-top:3px;">Student/Guardian</span>
        <span style="border-top:1px solid #000;padding-top:3px;">Authorised Sign.</span>
      </div>
    </div>
  `;

  return `
    <div style="display:flex;gap:2%;width:100%;">
      ${singleCopy("Student Copy")}
      ${singleCopy("School Copy")}
    </div>
  `;
};

// ═══════════════════════════════════════════════════════════════
// SHARED HELPERS (detailed receipt + fee card)
// ═══════════════════════════════════════════════════════════════
const fmtAmt = (n: any) => (Math.round((Number(n) || 0) * 100) / 100).toLocaleString("en-IN");
const escHtml = (s: any) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" } as any)[c]);
const currentSession = () => { const now = new Date(); const y = now.getMonth() >= 3 ? now.getFullYear() : now.getFullYear() - 1; return y + "-" + String(y + 1).slice(2); };
const fmtDate = (d: any) => (d ? new Date(d).toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" }) : "—");
const schoolHead = (title: string) => {
  const school = getSchoolInfo();
  return `
    <div style="text-align:center;border-bottom:1px solid #000;padding-bottom:5px;margin-bottom:5px;">
      ${school.logoUrl ? `<img src="${school.logoUrl}" style="width:40px;height:40px;float:left;" />` : ""}
      <h2 style="margin:0;font-size:15px;letter-spacing:1px;">${escHtml(school.name)}</h2>
      <p style="margin:0;font-size:9px;">${escHtml(school.address)}</p>
      <p style="margin:0;font-size:9px;">${escHtml(school.phone)}${school.email ? " | " + escHtml(school.email) : ""}</p>
    </div>
    <div style="text-align:center;background:#000;color:#fff;padding:2px;font-size:10px;margin-bottom:5px;-webkit-print-color-adjust:exact;print-color-adjust:exact;">${title}</div>`;
};
const cell = (v: any, style = "") => `<td style="border:1px solid #000;padding:2px 3px;font-size:10px;${style}">${v}</td>`;
const hcell = (v: any, style = "") => `<th style="border:1px solid #000;padding:2px 3px;font-size:10px;background:#f0f0f0;${style}">${v}</th>`;
const RT = "text-align:right;";

// ═══════════════════════════════════════════════════════════════
// TEMPLATE: PAYMENT RECEIPT — DETAILED (month-wise)
// Is payment me kis mahine ka, kis head (Tuition/Transport/...) ka kitna jama hua,
// kitne me se partial hua aur us mahine ka kitna baki bacha. Discount bhi dikhta hai.
// Used when data.months[] is present (combined-receipt / collect-auto se aata hai)
// ═══════════════════════════════════════════════════════════════
const detailedReceiptTemplate = (data: any): string => {
  const months: any[] = Array.isArray(data.months) ? data.months : [];
  const paidNow = Number(data.amount ?? months.reduce((s, m) => s + (m.paidNow || 0), 0)) || 0;
  const monthsNet = months.reduce((s, m) => s + (m.netAmount || 0), 0);
  const monthsDisc = months.reduce((s, m) => s + (m.discountAmount || 0), 0);
  const monthsDue = months.reduce((s, m) => s + (m.balanceAfter || 0), 0);
  const annualFee = data.annualFee || 0;
  const annualDiscount = data.annualDiscount || 0;
  const totalPaidTillDate = data.totalPaidTillDate || paidNow;
  const annualBalance = data.annualBalance ?? Math.max(0, annualFee - annualDiscount - totalPaidTillDate);

  const monthRows = months.map((m: any, mi: number) => {
    const paidTotal = (m.paidBefore || 0) + (m.paidNow || 0);
    const status = m.status === "PAID"
      ? `<span style="color:green;font-weight:bold;">FULL PAID</span>`
      : `<span style="color:#b45309;font-weight:bold;">PARTIAL</span> — ${fmtAmt(m.netAmount)} me se ${fmtAmt(paidTotal)} jama, <span style="color:red;font-weight:bold;">${fmtAmt(m.balanceAfter)} baki</span>`;
    const disc = (m.discountNames || []).length ? ` <span style="color:#92400e;">(Discount: ${escHtml(m.discountNames.join(", "))})</span>` : "";
    const heads = (m.heads || []).map((h: any) => {
      const partial = h.due > 0.009 && (h.paidBefore + h.paidNow) > 0.009;
      const tone = h.due > 0.009 ? (partial ? "background:#fff7ed;" : "") : "";
      return `<tr style="${tone}">
        ${cell("&nbsp;&nbsp;" + escHtml(h.name) + (partial ? ' <em style="color:#b45309;">(Partial)</em>' : ""))}
        ${cell(fmtAmt(h.amount), RT)}
        ${cell(h.concession > 0 ? "- " + fmtAmt(h.concession) : "—", RT + "color:#92400e;")}
        ${cell(fmtAmt(h.payable), RT)}
        ${cell(h.paidBefore > 0 ? fmtAmt(h.paidBefore) : "—", RT)}
        ${cell(h.paidNow > 0 ? `<strong>${fmtAmt(h.paidNow)}</strong>` : "—", RT + "color:green;")}
        ${cell(h.due > 0 ? `<strong>${fmtAmt(h.due)}</strong>` : "0", RT + (h.due > 0 ? "color:red;" : ""))}
      </tr>`;
    }).join("");
    return `
      <tr style="background:#eef2ff;-webkit-print-color-adjust:exact;print-color-adjust:exact;">
        <td colspan="7" style="border:1px solid #000;padding:3px;font-size:10px;"><strong>${mi + 1}. ${escHtml(m.month)}</strong>${disc} &nbsp;|&nbsp; ${status}</td>
      </tr>
      ${heads}
      <tr style="background:#f8fafc;font-weight:bold;">
        ${cell(escHtml(m.month) + " Total")}
        ${cell(fmtAmt((m.totalAmount || 0) + (m.fineAmount || 0)), RT)}
        ${cell(m.discountAmount > 0 ? "- " + fmtAmt(m.discountAmount) : "—", RT + "color:#92400e;")}
        ${cell(fmtAmt(m.netAmount), RT)}
        ${cell(m.paidBefore > 0 ? fmtAmt(m.paidBefore) : "—", RT)}
        ${cell(fmtAmt(m.paidNow), RT + "color:green;")}
        ${cell(fmtAmt(m.balanceAfter), RT + (m.balanceAfter > 0 ? "color:red;" : ""))}
      </tr>`;
  }).join("");

  const copy = (copyType: string) => `
    <div style="border:1px solid #000;padding:8px;font-family:'Courier New',monospace;page-break-inside:avoid;margin-bottom:6px;">
      ${schoolHead(`FEE RECEIPT (${copyType})`)}
      <div style="text-align:center;font-size:10px;margin-bottom:5px;">Session : ${escHtml(data.session || currentSession())}</div>
      <table style="width:100%;font-size:10px;margin-bottom:5px;border-collapse:collapse;">
        <tr><td><strong>Receipt No.</strong> ${escHtml(data.receiptNo || "—")}</td><td style="text-align:right;"><strong>Date.</strong> ${fmtDate(data.paymentDate)}</td></tr>
        <tr><td><strong>Student.</strong> ${escHtml(data.studentName || "—")}</td><td style="text-align:right;"><strong>Adm.No.</strong> ${escHtml(data.admissionNo || "—")}</td></tr>
        <tr><td><strong>Father.</strong> ${escHtml(data.fatherName || "—")}</td><td style="text-align:right;"><strong>Class.</strong> ${escHtml(data.className || "—")} ${escHtml(data.section || "")} &nbsp; <strong>Roll.</strong> ${escHtml(data.rollNumber || "—")}</td></tr>
        <tr><td><strong>Mode.</strong> ${escHtml(data.method || "CASH")}${data.reference ? " (Ref: " + escHtml(data.reference) + ")" : ""}</td><td style="text-align:right;"><strong>Months.</strong> ${escHtml(data.feePeriod || months.map((m) => m.month).join(", "))}</td></tr>
      </table>
      <table style="width:100%;border-collapse:collapse;border:1px solid #000;margin-bottom:5px;">
        <thead><tr>
          ${hcell("Month / Particulars", "text-align:left;")}${hcell("Fee", RT)}${hcell("Discount", RT)}${hcell("Payable", RT)}${hcell("Pehle Jama", RT)}${hcell("Abhi Jama", RT)}${hcell("Baki", RT)}
        </tr></thead>
        <tbody>${monthRows}</tbody>
      </table>
      <table style="width:100%;border-collapse:collapse;border:1px solid #000;margin-bottom:5px;">
        <tr style="background:#d4edda;">${cell("<strong>Is Receipt me Jama (Paid Now)</strong>", "color:green;")}${cell(`<strong>${fmtAmt(paidNow)}</strong>`, RT + "color:green;")}</tr>
        <tr>${cell("In mahino ki Net Fee")}${cell(fmtAmt(monthsNet), RT)}</tr>
        ${monthsDisc > 0 ? `<tr style="background:#fef3c7;">${cell("In mahino me Discount", "color:#92400e;")}${cell("- " + fmtAmt(monthsDisc), RT + "color:#92400e;")}</tr>` : ""}
        <tr style="background:#fff3cd;">${cell("<strong>In mahino ka Baki</strong>", "color:#b45309;")}${cell(`<strong>${fmtAmt(monthsDue)}</strong>`, RT + "color:#b45309;")}</tr>
        <tr style="background:#e8f4fd;">${cell("Annual Fee (Full Year)")}${cell(fmtAmt(annualFee), RT)}</tr>
        ${annualDiscount > 0 ? `<tr style="background:#fef3c7;">${cell("Total Discount (Session)", "color:#92400e;")}${cell("- " + fmtAmt(annualDiscount), RT + "color:#92400e;")}</tr>` : ""}
        <tr style="background:#e8f4fd;">${cell("Total Paid Till Date")}${cell(fmtAmt(totalPaidTillDate), RT)}</tr>
        <tr style="background:#fff3cd;">${cell("<strong>Kul Baki (Session Balance)</strong>", "color:red;")}${cell(`<strong>${fmtAmt(Math.max(0, annualBalance))}</strong>`, RT + "color:red;")}</tr>
      </table>
      <p style="font-size:9px;margin-bottom:3px;"><strong>In Words:</strong> ${numberToWords(paidNow)}</p>
      <div style="margin-top:12px;display:flex;justify-content:space-between;font-size:9px;">
        <span style="border-top:1px solid #000;padding-top:3px;">Student/Guardian</span>
        <span style="border-top:1px solid #000;padding-top:3px;">Authorised Sign.</span>
      </div>
    </div>`;

  return `${copy("Student Copy")}<div style="border-top:1px dashed #666;margin:6px 0;"></div>${copy("School Copy")}`;
};

// ═══════════════════════════════════════════════════════════════
// TEMPLATE: STUDENT FEE CARD — poore session ki EK receipt
// Har mahine ki ek line: head-wise fee (Tuition, Transport ...), discount, fine,
// net, jama, baki, status (partial ho to kitne me se kitna jama + kis head ka baki)
// ═══════════════════════════════════════════════════════════════
const feeCardTemplate = (data: any): string => {
  const months: any[] = Array.isArray(data.months) ? data.months : [];
  const allHeads: string[] = [];
  months.forEach((m) => (m.heads || []).forEach((h: any) => { if (h.name !== "Late Fine" && !allHeads.includes(h.name)) allHeads.push(h.name); }));
  // Bahut zyada heads ho to pehle 4 alag, baaki "Other" me
  const shown = allHeads.length > 5 ? allHeads.slice(0, 4) : allHeads;
  const hasOther = allHeads.length > shown.length;
  const headAmt = (m: any, name: string) => (m.heads || []).filter((h: any) => h.name === name).reduce((s: number, h: any) => s + (h.amount || 0), 0);
  const otherAmt = (m: any) => (m.heads || []).filter((h: any) => h.name !== "Late Fine" && !shown.includes(h.name)).reduce((s: number, h: any) => s + (h.amount || 0), 0);
  const t = data.totals || {};

  const rows = months.map((m: any, i: number) => {
    const paid = (m.paidBefore || 0) + (m.paidNow || 0);
    const dueHeads = (m.heads || []).filter((h: any) => h.due > 0.009);
    let status = "";
    if (m.status === "PAID") status = `<span style="color:green;font-weight:bold;">Paid</span>`;
    else if (m.status === "PARTIAL") status = `<span style="color:#b45309;font-weight:bold;">Partial</span><br/><span style="font-size:9px;">${fmtAmt(m.netAmount)} me se ${fmtAmt(paid)} jama${dueHeads.length ? "<br/>Baki: " + dueHeads.map((h: any) => `${escHtml(h.name)} ${fmtAmt(h.due)}`).join(", ") : ""}</span>`;
    else status = `<span style="color:red;font-weight:bold;">Due</span>`;
    const tone = m.status === "PAID" ? "" : m.status === "PARTIAL" ? "background:#fff7ed;" : "";
    return `<tr style="${tone}">
      ${cell(i + 1)}
      ${cell(escHtml(m.month) + ((m.discountNames || []).length ? `<br/><span style="font-size:8px;color:#92400e;">${escHtml(m.discountNames.join(", "))}</span>` : ""))}
      ${shown.map((h) => cell(headAmt(m, h) ? fmtAmt(headAmt(m, h)) : "—", RT)).join("")}
      ${hasOther ? cell(otherAmt(m) ? fmtAmt(otherAmt(m)) : "—", RT) : ""}
      ${cell(m.discountAmount > 0 ? "- " + fmtAmt(m.discountAmount) : "—", RT + "color:#92400e;")}
      ${cell(m.fineAmount > 0 ? fmtAmt(m.fineAmount) : "—", RT)}
      ${cell(`<strong>${fmtAmt(m.netAmount)}</strong>`, RT)}
      ${cell(paid > 0 ? fmtAmt(paid) : "—", RT + "color:green;")}
      ${cell(m.balanceAfter > 0 ? `<strong>${fmtAmt(m.balanceAfter)}</strong>` : "0", RT + (m.balanceAfter > 0 ? "color:red;" : ""))}
      ${cell(status)}
    </tr>`;
  }).join("");

  const colTotal = (h: string) => months.reduce((s, m) => s + headAmt(m, h), 0);
  const otherTotal = months.reduce((s, m) => s + otherAmt(m), 0);
  const payments: any[] = Array.isArray(data.payments) ? data.payments : [];

  return `
    <div style="border:1px solid #000;padding:8px;font-family:'Courier New',monospace;">
      ${schoolHead("STUDENT FEE CARD")}
      <div style="text-align:center;font-size:10px;margin-bottom:5px;">Session : ${escHtml(data.session || currentSession())}</div>
      <table style="width:100%;font-size:10px;margin-bottom:6px;border-collapse:collapse;">
        <tr><td><strong>Student.</strong> ${escHtml(data.studentName || "—")}</td><td><strong>Adm.No.</strong> ${escHtml(data.admissionNo || "—")}</td><td style="text-align:right;"><strong>Date.</strong> ${fmtDate(data.generatedAt || new Date())}</td></tr>
        <tr><td><strong>Father.</strong> ${escHtml(data.fatherName || "—")}</td><td><strong>Class.</strong> ${escHtml(data.className || "—")} ${escHtml(data.section || "")} &nbsp; <strong>Roll.</strong> ${escHtml(data.rollNumber || "—")}</td><td style="text-align:right;">${data.phone ? "<strong>Ph.</strong> " + escHtml(data.phone) : ""}</td></tr>
      </table>
      <table style="width:100%;border-collapse:collapse;border:1px solid #000;margin-bottom:6px;">
        <thead><tr>
          ${hcell("#")}${hcell("Month", "text-align:left;")}
          ${shown.map((h) => hcell(escHtml(h), RT)).join("")}${hasOther ? hcell("Other", RT) : ""}
          ${hcell("Discount", RT)}${hcell("Fine", RT)}${hcell("Net", RT)}${hcell("Paid", RT)}${hcell("Baki", RT)}${hcell("Status", "text-align:left;")}
        </tr></thead>
        <tbody>${rows}</tbody>
        <tfoot><tr style="background:#f0f0f0;font-weight:bold;">
          ${cell("")}${cell("TOTAL")}
          ${shown.map((h) => cell(fmtAmt(colTotal(h)), RT)).join("")}${hasOther ? cell(fmtAmt(otherTotal), RT) : ""}
          ${cell(t.discountAmount > 0 ? "- " + fmtAmt(t.discountAmount) : "—", RT + "color:#92400e;")}
          ${cell(t.fineAmount > 0 ? fmtAmt(t.fineAmount) : "—", RT)}
          ${cell(fmtAmt(t.netAmount), RT)}
          ${cell(fmtAmt(t.paidAmount), RT + "color:green;")}
          ${cell(fmtAmt(t.balanceAmount), RT + "color:red;")}
          ${cell("")}
        </tr></tfoot>
      </table>
      <div style="display:flex;gap:8px;align-items:flex-start;">
        <table style="flex:1;border-collapse:collapse;border:1px solid #000;">
          <thead><tr>${hcell("Receipt No", "text-align:left;")}${hcell("Date", "text-align:left;")}${hcell("Mode", "text-align:left;")}${hcell("Months", "text-align:left;")}${hcell("Amount", RT)}</tr></thead>
          <tbody>${payments.length ? payments.map((p) => `<tr>${cell(escHtml(p.receiptNo))}${cell(fmtDate(p.paymentDate))}${cell(escHtml(p.method || ""))}${cell(escHtml((p.months || []).join(", ")))}${cell(fmtAmt(p.amount), RT)}</tr>`).join("") : `<tr>${cell("Abhi tak koi payment nahi", "text-align:center;")}${cell("")}${cell("")}${cell("")}${cell("")}</tr>`}</tbody>
        </table>
        <table style="width:42%;border-collapse:collapse;border:1px solid #000;">
          <tr>${cell("Kul Fee (Session)")}${cell(fmtAmt(t.totalAmount), RT)}</tr>
          ${t.discountAmount > 0 ? `<tr style="background:#fef3c7;">${cell("Kul Discount", "color:#92400e;")}${cell("- " + fmtAmt(t.discountAmount), RT + "color:#92400e;")}</tr>` : ""}
          ${t.fineAmount > 0 ? `<tr>${cell("Fine")}${cell(fmtAmt(t.fineAmount), RT)}</tr>` : ""}
          <tr style="background:#e8f4fd;">${cell("<strong>Net Payable</strong>")}${cell(`<strong>${fmtAmt(t.netAmount)}</strong>`, RT)}</tr>
          <tr style="background:#d4edda;">${cell("<strong>Kul Jama</strong>", "color:green;")}${cell(`<strong>${fmtAmt(t.paidAmount)}</strong>`, RT + "color:green;")}</tr>
          <tr style="background:#fff3cd;">${cell("<strong>Kul Baki</strong>", "color:red;")}${cell(`<strong>${fmtAmt(t.balanceAmount)}</strong>`, RT + "color:red;")}</tr>
        </table>
      </div>
      <div style="margin-top:16px;display:flex;justify-content:space-between;font-size:9px;">
        <span style="border-top:1px solid #000;padding-top:3px;">Student/Guardian</span>
        <span style="border-top:1px solid #000;padding-top:3px;">Accountant</span>
        <span style="border-top:1px solid #000;padding-top:3px;">Authorised Sign.</span>
      </div>
    </div>`;
};

// ═══════════════════════════════════════════════════════════════
// MAIN PRINT FUNCTION — SINGLE ENTRY POINT
// ═══════════════════════════════════════════════════════════════
export const printDocument = (type: PrintDocumentType, data: any, targetWindow?: Window | null) => {
  const config = getPrintConfig(type);
  const pageSize = PAGE_SIZES[config.pageSize] || PAGE_SIZES.A4;

  let bodyHTML = "";

  switch (type) {
    case "fee_receipt":
      // Month-wise detail aaya ho to naya detailed receipt, warna purana wala (kuch nahi tootega)
      bodyHTML = Array.isArray(data?.months) && data.months.length > 0 ? detailedReceiptTemplate(data) : feeReceiptTemplate(data);
      break;
    case "fee_card":
      bodyHTML = feeCardTemplate(data);
      break;
    // Future templates will be added here:
    // case "report_card": bodyHTML = reportCardTemplate(data); break;
    // case "transfer_certificate": bodyHTML = tcTemplate(data); break;
    default:
      bodyHTML = `<p>Template not found for: ${type}</p>`;
  }

  // Open print window (reuse a window opened on click, so popup blocker does not stop it)
  const printWindow = targetWindow && !targetWindow.closed ? targetWindow : window.open("", "_blank", "width=900,height=700");
  if (printWindow && printWindow === targetWindow) printWindow.document.open();
  if (!printWindow) { alert("Please allow popups to print"); return; }

  printWindow.document.write(`<!DOCTYPE html><html><head>
    <title>Print - ${type}</title>
    <style>
      * { margin: 0; padding: 0; box-sizing: border-box; }
      body { font-family: 'Courier New', monospace; padding: ${config.margins.top}mm ${config.margins.right}mm ${config.margins.bottom}mm ${config.margins.left}mm; }
      @media print {
        body { padding: 0; }
        .no-print { display: none !important; }
        @page { size: ${pageSize.width} ${pageSize.height}; margin: ${config.margins.top}mm ${config.margins.right}mm ${config.margins.bottom}mm ${config.margins.left}mm; }
        -webkit-print-color-adjust: exact !important;
        print-color-adjust: exact !important;
      }
    </style>
  </head><body>
    <div class="no-print" style="text-align:center;padding:15px;background:#f8f9fa;margin-bottom:20px;">
      <button onclick="window.print()" style="padding:10px 30px;font-size:16px;background:#4f46e5;color:#fff;border:none;border-radius:8px;cursor:pointer;">🖨️ ${type === "fee_card" ? "Print Fee Card" : "Print Receipt"}</button>
    </div>
    ${bodyHTML}
  </body></html>`);
  printWindow.document.close();
};

// ═══════════════════════════════════════════════════════════════
// PRINT MULTIPLE RECEIPTS — All in one window with page breaks
// ═══════════════════════════════════════════════════════════════
export const printMultipleReceipts = (items: any[], targetWindow?: Window | null) => {
  const config = getPrintConfig("fee_receipt");
  const printWindow = targetWindow && !targetWindow.closed ? targetWindow : window.open("", "_blank", "width=900,height=700");
  if (printWindow && printWindow === targetWindow) printWindow.document.open();
  if (!printWindow) { alert("Please allow popups to print"); return; }

  // 2 receipts per A4 page — each receipt is a dual-copy (student+school) row
  // Group items in pairs: [0,1], [2,3], [4,5]...
  let pages = "";
  let pair = 0;
  for (let i = 0; i < items.length; i++) {
    if (Array.isArray(items[i]?.months) && items[i].months.length > 0) {
      // Detailed (month-wise) receipt lamba hota hai — har receipt alag page par
      pages += `<div style="${i < items.length - 1 ? "page-break-after: always;" : ""}">${detailedReceiptTemplate(items[i])}</div>`;
      pair = 0;
      continue;
    }
    pages += `<div style="margin-bottom: 10px;">${feeReceiptTemplate(items[i])}</div>`;
    pair++;
    // After every 2nd receipt, add page break
    if (pair % 2 === 0 && i < items.length - 1) {
      pages += '<div style="page-break-after: always;"></div>';
    }
  }

  printWindow.document.write(`<!DOCTYPE html><html><head>
    <title>Print - ${items.length} Receipts</title>
    <style>
      * { margin: 0; padding: 0; box-sizing: border-box; }
      body { font-family: 'Courier New', monospace; padding: 5mm; }
      @media print {
        body { padding: 0; }
        .no-print { display: none !important; }
        @page { size: A4; margin: 5mm; }
        -webkit-print-color-adjust: exact !important;
        print-color-adjust: exact !important;
      }
    </style>
  </head><body>
    <div class="no-print" style="text-align:center;padding:15px;background:#f8f9fa;margin-bottom:20px;">
      <button onclick="window.print()" style="padding:10px 30px;font-size:16px;background:#4f46e5;color:#fff;border:none;border-radius:8px;cursor:pointer;">🖨️ Print All ${items.length} Receipts</button>
    </div>
    ${pages}
  </body></html>`);
  printWindow.document.close();
};
