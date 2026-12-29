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

// Lagatar mahino ki same fee ko EK line me jodo (receipt chhoti rahe):
// "April 2026 to January 2027 – Tuition Fee (10 × 950)" = 9,500
const fmAmt = (n: any) => (Math.round((Number(n) || 0) * 100) / 100).toLocaleString("en-IN");
const groupMonthHeads = (ml: any[]): { name: string; amount: number }[] => {
  const runs: { name: string; unit: number; first: string; last: string; lastIdx: number; count: number; start: number; order: number }[] = [];
  let order = 0;
  ml.forEach((m, i) => (m.heads || []).forEach((h: any) => {
    const unit = Number(h.amount) || 0;
    const run = runs.find((r) => r.name === h.name && r.unit === unit && r.lastIdx === i - 1);
    if (run) { run.last = m.month; run.lastIdx = i; run.count += 1; }
    else runs.push({ name: h.name, unit, first: m.month, last: m.month, lastIdx: i, count: 1, start: i, order: order++ });
  }));
  runs.sort((a, b) => a.start - b.start || a.order - b.order);
  return runs.map((r) => ({
    name: r.count === 1 ? `${r.first} – ${r.name}` : `${r.first} to ${r.last} – ${r.name} (${r.count} × ${fmAmt(r.unit)})`,
    amount: Math.round(r.unit * r.count * 100) / 100,
  }));
};
const monthRange = (ml: any[]) => ml.length > 2 ? `${ml[0].month} to ${ml[ml.length - 1].month}` : ml.map((m) => m.month).join(" | ");

// ═══════════════════════════════════════════════════════════════
// TEMPLATE: FEE RECEIPT (Dual Copy — Student + School)
// ═══════════════════════════════════════════════════════════════
const feeReceiptTemplate = (data: any): string => {
  const school = getSchoolInfo();
  // School/student/parent fields are tenant/user-entered data destined for
  // document.write — escape before interpolating (the "modern" template
  // below already did this; the classic dual-copy one didn't).
  const esc = (s: any) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" } as any)[c]);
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

  // ═══ NAYA UPAR WALA HISSA: Fee -> Discount -> Net Payable -> (Pehle Jama) -> Abhi Jama -> Baki ═══
  // Sirf tab jab server monthLines bheje; warna purana format (kuch nahi tootega)
  const ml: any[] = Array.isArray(data.monthLines) ? data.monthLines : [];
  const useMl = ml.length > 0;
  const fm = (n: any) => (Math.round((Number(n) || 0) * 100) / 100).toLocaleString("en-IN");
  const td = (v: string, st = "") => `<td style="border:1px solid #000;padding:2px;font-size:10px;${st}">${v}</td>`;
  const mlSum = (k: string) => Math.round(ml.reduce((s, m) => s + (Number(m[k]) || 0), 0) * 100) / 100;
  const mlFee = mlSum("fee"), mlDisc = mlSum("discount"), mlNet = mlSum("net"), mlPrev = mlSum("paidBefore"), mlNow = mlSum("paidNow"), mlBal = mlSum("balance");
  const one = ml.length === 1;
  const stText = (m: any) => m.status === "PAID"
    ? `<strong style="color:green;">(FULL PAID)</strong>`
    : `<strong style="color:#b45309;">(PARTIAL - Balance ${fm(m.balance)})</strong>`;
  const mlMonth = ml.length > 2
    ? `${monthRange(ml)} ${mlBal > 0.009 ? `<strong style="color:#b45309;">(PARTIAL - Balance ${fm(mlBal)})</strong>` : `<strong style="color:green;">(FULL PAID)</strong>`}`
    : ml.map((m) => `${m.month} ${stText(m)}`).join(", ");
  let mlSn = 0;
  const mlLine = (label: string, amt: string, bg: string, color: string) =>
    `<tr style="background:${bg};">${td("")}${td(label, `font-weight:bold;color:${color};`)}${td(amt, `text-align:right;font-weight:bold;color:${color};`)}</tr>`;
  const mlUpper = !useMl ? "" :
    groupMonthHeads(ml).map((l) =>
      `<tr>${td(String(++mlSn))}${td(l.name)}${td(fm(l.amount), "text-align:right;")}</tr>`).join("")
    + mlLine(one ? "Total Fee (This Month)" : "Total Fee (These Months)", fm(mlFee), "#f0f0f0", "#000")
    + (mlDisc > 0 ? mlLine("(-) Discount / Concession", "- " + fm(mlDisc), "#fef3c7", "#92400e") : "")
    + mlLine(one ? "Net Payable (This Month)" : "Net Payable (These Months)", fm(mlNet), "#e0e7ff", "#1e3a8a")
    + (mlPrev > 0 ? mlLine("(-) Previously Paid", "- " + fm(mlPrev), "#f1f5f9", "#334155") : "")
    + mlLine("(-) Paid Amount (This Receipt)", fm(mlNow), "#d4edda", "green")
    + (mlBal > 0.009 ? mlLine(one ? "Balance Due (This Month)" : "Balance Due (These Months)", fm(mlBal), "#fff3cd", "#b45309") : "")
    + `<tr><td colspan="3" style="border:1px solid #000;padding:3px;font-size:9px;background:#f8fafc;"><strong>Calculation:</strong> ${fm(mlFee)} Fee${mlDisc > 0 ? ` - ${fm(mlDisc)} Discount` : ""} = ${fm(mlNet)} Payable${mlPrev > 0 ? ` - ${fm(mlPrev)} Previously Paid` : ""} - ${fm(mlNow)} Paid Now${mlBal > 0.009 ? ` = <strong style="color:#b45309;">${fm(mlBal)} Balance Due</strong>` : ""}</td></tr>`;

  const singleCopy = (copyType: string) => `
    <div class="rc-classic" style="width:49%;min-width:0;max-width:49%;border:1px solid #000;padding:8px;font-size:11px;font-family:'Courier New',monospace;box-sizing:border-box;overflow:hidden;overflow-wrap:anywhere;word-break:break-word;">
      <div style="text-align:center;border-bottom:1px solid #000;padding-bottom:5px;margin-bottom:5px;">
        ${school.logoUrl ? `<img src="${esc(school.logoUrl)}" style="width:40px;height:40px;float:left;" />` : ""}
        <h2 style="margin:0;font-size:14px;letter-spacing:1px;">${esc(school.name)}</h2>
        <p style="margin:0;font-size:9px;">${esc(school.address)}</p>
        <p style="margin:0;font-size:9px;">${esc(school.phone)}${school.email ? " | " + esc(school.email) : ""}</p>
      </div>
      <div style="text-align:center;background:#000;color:#fff;padding:2px;font-size:10px;margin-bottom:5px;">
        FEE RECEIPT (${copyType})
      </div>
      <div style="text-align:center;font-size:10px;margin-bottom:5px;">Session : ${data.session || (() => { const now = new Date(); const y = now.getMonth() >= 3 ? now.getFullYear() : now.getFullYear() - 1; return y + "-" + String(y + 1).slice(2); })()}</div>
      <table style="width:100%;table-layout:fixed;font-size:10px;margin-bottom:5px;border-collapse:collapse;" cellpadding="2">
        <colgroup><col style="width:62%" /><col style="width:38%" /></colgroup>
        <tr><td style="padding:1px 0;white-space:normal;overflow-wrap:anywhere;"><strong>Receipt No.</strong> ${data.receiptNo || "—"}</td><td style="padding:1px 0;text-align:right;white-space:normal;"><strong>Date.</strong> ${payDate}</td></tr>
        <tr><td style="padding:1px 0;white-space:normal;overflow-wrap:anywhere;"><strong>Student.</strong> ${esc(data.studentName || "—")}</td><td style="padding:1px 0;text-align:right;white-space:normal;overflow-wrap:anywhere;"><strong>Adm.No.</strong> ${esc(data.admissionNo || "—")}</td></tr>
        <tr><td style="padding:1px 0;white-space:normal;overflow-wrap:anywhere;"><strong>Father.</strong> ${esc(data.fatherName || "—")}</td><td style="padding:1px 0;text-align:right;white-space:normal;overflow-wrap:anywhere;"><strong>Mode.</strong> ${esc(data.method || "CASH")}</td></tr>
        <tr><td style="padding:1px 0;white-space:normal;overflow-wrap:anywhere;" colspan="2"><strong>Class.</strong> ${esc(data.className || "—")} ${esc(data.section || "")}  &nbsp; <strong>Roll.</strong> ${esc(data.rollNumber || "—")}</td></tr>
        <tr><td style="padding:1px 0;overflow-wrap:anywhere;" colspan="2"><strong>Month.</strong> ${useMl ? mlMonth : period}</td></tr>
      </table>
      <table style="width:100%;border-collapse:collapse;border:1px solid #000;margin-bottom:5px;">
        <thead><tr style="background:#f0f0f0;"><th style="border:1px solid #000;padding:2px;text-align:left;font-size:10px;">S.No</th><th style="border:1px solid #000;padding:2px;text-align:left;font-size:10px;">Particulars</th><th style="border:1px solid #000;padding:2px;text-align:right;font-size:10px;">Amount (Rs)</th></tr></thead>
        <tbody>
          ${useMl ? mlUpper : `
          ${data.feeItems && data.feeItems.length > 0
            ? data.feeItems.map((item: any, idx: number) =>
                `<tr><td style="border:1px solid #000;padding:2px;font-size:10px;">${idx + 1}</td><td style="border:1px solid #000;padding:2px;font-size:10px;">${esc(item.name || "Fee")}</td><td style="border:1px solid #000;padding:2px;text-align:right;font-size:10px;">${(item.amount || 0).toLocaleString("en-IN")}</td></tr>`
              ).join("")
            : `<tr><td style="border:1px solid #000;padding:2px;">1</td><td style="border:1px solid #000;padding:2px;">${esc(data.feeHead || "Fee")}</td><td style="border:1px solid #000;padding:2px;text-align:right;">${totalItemsAmount.toLocaleString("en-IN")}</td></tr>`
          }
          <tr style="background:#f0f0f0;"><td style="border:1px solid #000;padding:2px;"></td><td style="border:1px solid #000;padding:2px;font-weight:bold;font-size:10px;">Total Amount</td><td style="border:1px solid #000;padding:2px;text-align:right;font-weight:bold;font-size:10px;">${totalItemsAmount.toLocaleString("en-IN")}</td></tr>
          ${discountAmount > 0 ? `<tr style="background:#fef3c7;"><td style="border:1px solid #000;padding:2px;"></td><td style="border:1px solid #000;padding:2px;font-weight:bold;color:#92400e;font-size:10px;">Discount${data.discountName ? " (" + data.discountName + ")" : ""}</td><td style="border:1px solid #000;padding:2px;text-align:right;font-weight:bold;color:#92400e;font-size:10px;">- ${discountAmount.toLocaleString("en-IN")}</td></tr>` : ""}
          ${discountAmount > 0 ? `<tr style="background:#f0f0f0;"><td style="border:1px solid #000;padding:2px;"></td><td style="border:1px solid #000;padding:2px;font-weight:bold;font-size:10px;">Net Payable</td><td style="border:1px solid #000;padding:2px;text-align:right;font-weight:bold;font-size:10px;">${(totalItemsAmount - discountAmount).toLocaleString("en-IN")}</td></tr>` : ""}
          <tr style="background:#d4edda;"><td style="border:1px solid #000;padding:2px;"></td><td style="border:1px solid #000;padding:2px;font-weight:bold;color:green;font-size:10px;">Paid Amount (This Receipt)</td><td style="border:1px solid #000;padding:2px;text-align:right;font-weight:bold;color:green;font-size:10px;">${paidAmount.toLocaleString("en-IN")}</td></tr>
          ${installmentBalance > 0 ? `<tr style="background:#fff3cd;"><td style="border:1px solid #000;padding:2px;"></td><td style="border:1px solid #000;padding:2px;font-weight:bold;color:#b45309;font-size:10px;">Installment Balance</td><td style="border:1px solid #000;padding:2px;text-align:right;font-weight:bold;color:#b45309;font-size:10px;">${installmentBalance.toLocaleString("en-IN")}</td></tr>` : ""}
          `}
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
// RECEIPT DESIGN — "classic" (purana) ya "modern" — Fee Settings > Receipt se
// ═══════════════════════════════════════════════════════════════
export type ReceiptDesign = "classic" | "modern";
export const getReceiptDesign = (): ReceiptDesign => {
  try {
    const s = JSON.parse(localStorage.getItem("feeSettings") || "{}");
    return s?.receipt?.receiptDesign === "modern" ? "modern" : "classic";
  } catch { return "classic"; }
};
// Modern receipt background: 0 = no colour (white), 100 = full colour. Default 40 (light)
export const getReceiptBgLevel = (): number => {
  try {
    const v = Number(JSON.parse(localStorage.getItem("feeSettings") || "{}")?.receipt?.receiptBgLevel);
    return Number.isFinite(v) ? Math.min(100, Math.max(0, v)) : 40;
  } catch { return 40; }
};
const pickReceiptTemplate = (data: any) =>
  ((data?._design as ReceiptDesign) || getReceiptDesign()) === "modern" ? modernReceiptTemplate(data) : feeReceiptTemplate(data);

// ═══════════════════════════════════════════════════════════════
// TEMPLATE: FEE RECEIPT — MODERN DESIGN (Dual Copy — Student + School)
// Same numbers as classic: Fee -> Discount -> Net Payable -> Previously Paid -> Paid Now -> Balance
// ═══════════════════════════════════════════════════════════════
const modernReceiptTemplate = (data: any): string => {
  const school = getSchoolInfo();
  const esc = (s: any) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" } as any)[c]);
  const fm = (n: any) => (Math.round((Number(n) || 0) * 100) / 100).toLocaleString("en-IN");
  const r2 = (n: number) => Math.round(n * 100) / 100;
  const API_BASE = (import.meta as any).env?.VITE_API_URL || (window.location.hostname !== 'localhost' ? 'https://college-erp-backend-91zi.onrender.com' : '');
  const resolveUrl = (u: string) => !u ? "" : u.startsWith("http") || u.startsWith("data:") ? u : u.startsWith("/") ? `${API_BASE}${u}` : `${API_BASE}/uploads/${u}`;

  // ── Numbers (monthLines from server; warna purane receipt data se) ──
  const ml: any[] = Array.isArray(data.monthLines) ? data.monthLines : [];
  let lines: { name: string; amount: number }[];
  let fee = 0, disc = 0, net = 0, prev = 0, now = 0, bal = 0, monthText = "";
  if (ml.length) {
    lines = groupMonthHeads(ml);
    const s = (k: string) => r2(ml.reduce((a, m) => a + (Number(m[k]) || 0), 0));
    fee = s("fee"); disc = s("discount"); net = s("net"); prev = s("paidBefore"); now = s("paidNow"); bal = s("balance");
    monthText = esc(monthRange(ml));
  } else {
    lines = (data.feeItems?.length ? data.feeItems : [{ name: data.feeHead || "Fee", amount: data.amount || 0 }])
      .map((i: any) => ({ name: i.name || "Fee", amount: Number(i.amount) || 0 }));
    fee = r2(lines.reduce((a, l) => a + l.amount, 0));
    disc = Number(data.discountAmount) || 0;
    net = Number(data.installmentNet) || r2(fee - disc);
    now = Number(data.amount) || 0;
    bal = data.balance ?? Math.max(0, r2(net - now));
    monthText = esc(data.feePeriod || getFeePeriod(data.installmentNo || 1, data.dueDate, data.session));
  }
  const multi = ml.length > 1;
  const span = multi ? "These Months" : "This Month";
  const full = bal <= 0.009;
  const annualFee = data.annualFee || data.totalDue || 0;
  const annualDiscount = data.annualDiscount || 0;
  const totalPaidTillDate = data.totalPaidTillDate || now;
  const annualBalance = data.annualBalance ?? (annualFee - totalPaidTillDate);
  const payDate = data.paymentDate ? new Date(data.paymentDate).toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" }) : "—";
  const session = data.session || (() => { const d = new Date(); const y = d.getMonth() >= 3 ? d.getFullYear() : d.getFullYear() - 1; return y + "-" + String(y + 1).slice(2); })();

  // ── Colours ──
  const NAVY = "#0b3a82";
  // Background level (Fee Settings > Receipt): colour ko white ke saath mix karo
  const lvlRaw = Number(data?._bgLevel ?? getReceiptBgLevel());
  const lvl = (Number.isFinite(lvlRaw) ? Math.min(100, Math.max(0, lvlRaw)) : 40) / 100;
  const mix = (hex: string) => {
    const n = parseInt(hex.slice(1), 16);
    const ch = (c: number) => Math.round(255 - (255 - c) * lvl).toString(16).padStart(2, "0");
    return `#${ch((n >> 16) & 255)}${ch((n >> 8) & 255)}${ch(n & 255)}`;
  };
  const LB = mix("#e8f1fd"), LAV = mix("#ecebfb"), LG = mix("#eaf7e6"), ORG = mix("#fde7c2");
  const LDISC = mix("#fff7e6"), LPREV = mix("#f6fbf4");
  const BAR = mix(NAVY);                    // dark bars (heading, table head, annual fee)
  const BAR_TXT = lvl < 0.45 ? NAVY : "#fff"; // halke bar par navy text
  const qrText = `${school.name}\nReceipt: ${data.receiptNo || ""}\nStudent: ${data.studentName || ""} (${data.admissionNo || ""})\nPaid: Rs ${fm(now)}\nDate: ${payDate}`;
  const qr = `https://api.qrserver.com/v1/create-qr-code/?size=120x120&margin=0&data=${encodeURIComponent(qrText)}`;
  const photo = resolveUrl(data.photoUrl || "");
  const initials = String(data.studentName || "S").trim().split(/\s+/).map((w) => w[0]).slice(0, 2).join("").toUpperCase();
  const check = (sz: number, bg = "#16a34a") => `<span style="display:inline-flex;align-items:center;justify-content:center;width:${sz}px;height:${sz}px;border-radius:50%;background:${bg};color:#fff;font-weight:bold;font-size:${Math.round(sz * 0.62)}px;vertical-align:middle;">✓</span>`;
  const td = (v: string, st = "") => `<td style="padding:2px 6px;border-bottom:1px solid #d7deea;${st}">${v}</td>`;

  let sn = 0;
  const lineRows = lines.map((l) => `<tr>${td(String(++sn), "text-align:center;border-right:1px solid #d7deea;")}${td(esc(l.name), "border-right:1px solid #d7deea;")}${td(fm(l.amount), "text-align:right;")}</tr>`).join("");
  const sumRow = (no: string, label: string, amt: string, bg: string, color = "#111", bold = false) =>
    `<tr style="background:${bg};">${td(no, "text-align:center;border-right:1px solid #d7deea;")}${td(label, `border-right:1px solid #d7deea;color:${color};${bold ? "font-weight:bold;" : ""}`)}${td(amt, `text-align:right;color:${color};${bold ? "font-weight:bold;font-size:12px;" : ""}`)}</tr>`;
  const calcRows =
    sumRow("", `Total Fee (${span})`, fm(fee), LB, "#111", true)
    + (disc > 0 ? sumRow(String(++sn), "(–) Discount / Concession", fm(disc), LDISC, "#b45309") : "")
    + sumRow(String(++sn), `Net Payable (${span})`, fm(net), LAV)
    + (prev > 0 ? sumRow(String(++sn), "(–) Previously Paid", fm(prev), LPREV) : "")
    + sumRow(String(++sn), "(+) Paid Amount (This Receipt)", fm(now), LG, "#15803d", true);

  const copy = (copyType: string) => `
  <div style="width:49%;box-sizing:border-box;border:1.5px solid #9db8e6;border-radius:10px;padding:8px;font-family:Arial,Helvetica,sans-serif;font-size:10.5px;color:#111;-webkit-print-color-adjust:exact;print-color-adjust:exact;">
    <!-- Header -->
    <div style="display:flex;align-items:center;gap:8px;">
      ${school.logoUrl ? `<img src="${school.logoUrl}" style="width:48px;height:48px;object-fit:contain;" />` : `<div style="width:58px;height:58px;border-radius:50%;background:${NAVY};color:#fff;display:flex;align-items:center;justify-content:center;font-weight:bold;">LOGO</div>`}
      <div style="flex:1;text-align:center;">
        <div style="font-size:18px;font-weight:900;color:${NAVY};letter-spacing:.5px;line-height:1.1;">${esc(school.name)}</div>
        <div style="font-size:9.5px;margin-top:2px;">${esc(school.address)}</div>
        <div style="font-size:9.5px;margin-top:2px;">${school.phone ? `&#9742; ${esc(school.phone)}` : ""}${school.phone && school.email ? " &nbsp;|&nbsp; " : ""}${school.email ? `&#9993; ${esc(school.email)}` : ""}</div>
      </div>
      <img src="${qr}" style="width:48px;height:48px;" onerror="this.style.display='none'" />
    </div>
    <div style="background:${BAR};color:${BAR_TXT};border:1px solid ${NAVY};text-align:center;border-radius:6px;padding:4px;margin:6px 0;font-size:13px;font-weight:bold;">FEE RECEIPT <span style="font-weight:normal;">(${copyType})</span></div>
    <div style="text-align:center;font-size:9.5px;color:#334155;margin:-2px 0 4px;">Session : ${esc(session)}</div>

    <!-- Student info -->
    <div style="display:flex;gap:6px;background:${LB};border:1px solid #bcd0f0;border-radius:8px;padding:5px;">
      <div style="width:54px;height:64px;border-radius:6px;overflow:hidden;border:1px solid #9db8e6;background:#fff;display:flex;align-items:center;justify-content:center;flex-shrink:0;">
        ${photo ? `<img src="${photo}" style="width:100%;height:100%;object-fit:cover;" onerror="this.outerHTML='<span style=&quot;font-size:22px;font-weight:bold;color:${NAVY};&quot;>${esc(initials)}</span>'" />` : `<span style="font-size:22px;font-weight:bold;color:${NAVY};">${esc(initials)}</span>`}
      </div>
      <table style="flex:1;border-collapse:collapse;font-size:10.5px;">
        <tr><td style="color:#1e3a8a;width:62px;">Receipt No.</td><td>: ${esc(data.receiptNo || "—")}</td><td style="text-align:right;white-space:nowrap;"><span style="color:#1e3a8a;">Date</span> : ${payDate}</td></tr>
        <tr><td style="color:#1e3a8a;">Student</td><td>: <strong>${esc(data.studentName || "—")}</strong></td><td style="text-align:right;white-space:nowrap;color:#1e3a8a;">Adm. No. : ${esc(data.admissionNo || "—")}</td></tr>
        <tr><td style="color:#1e3a8a;">Father</td><td colspan="2">: ${esc(data.fatherName || "—")}</td></tr>
        <tr><td style="color:#1e3a8a;">Class</td><td colspan="2">: <strong>${esc(data.className || "—")} ${esc(data.section || "")}</strong> &nbsp;&nbsp; Roll : ${esc(data.rollNumber || "—")}</td></tr>
        <tr><td style="color:#1e3a8a;">Mode</td><td colspan="2">: ${esc(data.method || "CASH")}${data.reference ? ` (Ref: ${esc(data.reference)})` : ""}</td></tr>
      </table>
    </div>
    <div style="text-align:center;margin:5px 0;background:${LB};border:1px solid #bcd0f0;border-radius:14px;padding:3px 6px;font-size:10.5px;">
      <strong>Month :</strong> ${monthText}
      ${full
        ? `<span style="margin-left:5px;background:#16a34a;color:#fff;border-radius:10px;padding:1px 8px;font-weight:bold;">(FULL PAID)</span>`
        : `<span style="margin-left:5px;background:#f59e0b;color:#fff;border-radius:10px;padding:1px 8px;font-weight:bold;">(PARTIAL – Balance ${fm(bal)})</span>`}
    </div>

    <!-- Fee table -->
    <table style="width:100%;border-collapse:collapse;border:1px solid #9db8e6;border-radius:6px;overflow:hidden;font-size:10.5px;">
      <thead><tr style="background:${BAR};color:${BAR_TXT};border-bottom:1px solid ${NAVY};">
        <th style="padding:4px;width:34px;">S.No.</th><th style="padding:4px;text-align:left;">Particulars</th><th style="padding:4px;text-align:right;">Amount (Rs.)</th>
      </tr></thead>
      <tbody>${lineRows}${calcRows}</tbody>
    </table>
    ${full ? "" : `<div style="margin-top:-1px;border:1px solid #9db8e6;border-top:none;background:${ORG};text-align:center;padding:5px;font-size:12.5px;font-weight:bold;color:#b45309;border-radius:0 0 6px 6px;">
      Balance Due (${span}) : ${fm(bal)}
    </div>`}

    <!-- Annual (same figures as classic) -->
    <table style="width:100%;border-collapse:collapse;border:1px solid #9db8e6;margin-top:6px;font-size:10.5px;">
      <tr><td style="background:${BAR};color:${BAR_TXT};padding:4px 6px;font-weight:bold;">&#128197; Annual Fee (Full Year)</td><td style="background:${LB};padding:4px 6px;text-align:right;font-weight:bold;font-size:12px;width:34%;">${fm(annualFee)}</td></tr>
      <tr><td style="padding:3px 6px 3px 24px;border-bottom:1px solid #d7deea;">Total Discount</td><td style="padding:3px 6px;text-align:right;color:#15803d;font-weight:bold;border-bottom:1px solid #d7deea;">${fm(annualDiscount)}</td></tr>
      <tr><td style="padding:3px 6px 3px 24px;border-bottom:1px solid #d7deea;">Total Paid Till Date</td><td style="padding:3px 6px;text-align:right;border-bottom:1px solid #d7deea;">${fm(totalPaidTillDate)}</td></tr>
      <tr style="background:${ORG};"><td style="padding:4px 6px 4px 24px;color:#c2410c;font-weight:bold;font-size:12px;">Annual Balance Remaining</td><td style="padding:4px 6px;text-align:right;color:#c2410c;font-weight:bold;font-size:12px;">${annualBalance > 0 ? fm(annualBalance) : "0"}</td></tr>
    </table>
    <div style="margin-top:5px;background:${LB};border:1px solid #bcd0f0;border-radius:6px;padding:3px 6px;font-size:10px;">
      <span style="display:inline-flex;width:14px;height:14px;border-radius:50%;background:${NAVY};color:#fff;align-items:center;justify-content:center;font-size:9px;font-weight:bold;">i</span>
      <strong style="color:${NAVY};">In Words</strong> : ${numberToWords(now).replace(" only.", " Only.")}
    </div>

    <!-- Footer -->
    <div style="display:flex;align-items:center;margin-top:8px;">
      <div style="flex:1;display:flex;align-items:center;gap:6px;justify-content:center;border-right:1px solid #9db8e6;">
        ${check(24)}
        <div style="text-align:center;">
          <div style="font-family:'Brush Script MT','Segoe Script','Lucida Handwriting',cursive;font-size:18px;color:${NAVY};font-weight:bold;">Thank you for your Payment!</div>
          <div style="font-size:9px;font-style:italic;color:#334155;">Together for a Better Tomorrow...</div>
        </div>
      </div>
      <div style="width:32%;text-align:center;padding-top:12px;">
        <div style="border-top:1px solid #111;margin:0 12px;padding-top:2px;font-size:10px;">Authorized Sign.</div>
      </div>
    </div>
  </div>`;

  return `
    <div style="display:flex;gap:2%;width:100%;">
      ${copy("Student Copy")}
      ${copy("School Copy")}
    </div>
  `;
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
      bodyHTML = pickReceiptTemplate(data);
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
            .rc-classic { overflow:hidden; page-break-inside:avoid; break-inside:avoid; }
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
      <button onclick="window.print()" style="padding:10px 30px;font-size:16px;background:#4f46e5;color:#fff;border:none;border-radius:8px;cursor:pointer;">🖨️ Print Receipt</button>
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
  for (let i = 0; i < items.length; i++) {
    pages += `<div style="margin-bottom: 10px;page-break-inside:avoid;">${pickReceiptTemplate(items[i])}</div>`;
    // After every 2nd receipt, add page break
    if ((i + 1) % 2 === 0 && i < items.length - 1) {
      pages += '<div style="page-break-after: always;"></div>';
    }
  }

  printWindow.document.write(`<!DOCTYPE html><html><head>
    <title>Print - ${items.length} Receipts</title>
    <style>
      * { margin: 0; padding: 0; box-sizing: border-box; }
      body { font-family: 'Courier New', monospace; padding: 5mm; }
            .rc-classic { overflow:hidden; page-break-inside:avoid; break-inside:avoid; }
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
