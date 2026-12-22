// @ts-nocheck
/**
 * 🧾 Unified ERP Finance Reports PDF Service (PDFKit)
 *
 * Every PDF includes:
 *   - Header: Tenant logo, Tenant name, address, affiliation/contact, Report name,
 *             Academic year / period, Generated date & time
 *   - Footer (every page): Developer logo (ynlogo.png) + "© YYYY YNSOFTWARE, All rights reserved."
 *             + Page X of Y
 */
import fs from "fs";
import path from "path";
import prisma from "../../utils/prisma";
import PDFDocument from "pdfkit";
import * as reportsService from "./financeReports.service";

const PAGE_WIDTH = 515;
const MARGIN_X = 40;
const PRIMARY = "#1e293b";

// PDFKit Helvetica does not include the ₹ glyph, so use "Rs." safely
const money = (n: number) => `Rs. ${Math.round(n || 0).toLocaleString("en-IN")}`;

// ─── Safe image loaders (cached in memory so 2MB logos are read only once) ───
const UPLOADS_ROOT = path.resolve(__dirname, "../../../uploads");
const DEV_LOGO_CANDIDATES = [
  path.resolve(__dirname, "../../../../frontend/public/ynlogo.png"),
  path.resolve(process.cwd(), "../frontend/public/ynlogo.png"),
  path.resolve(process.cwd(), "public/ynlogo.png"),
  path.resolve(UPLOADS_ROOT, "ynlogo.png"),
];

let cachedDevLogo: Buffer | null | undefined = undefined;
function getDevLogoBuffer(): Buffer | null {
  if (cachedDevLogo !== undefined) return cachedDevLogo;
  for (const candidate of DEV_LOGO_CANDIDATES) {
    try {
      if (fs.existsSync(candidate)) {
        cachedDevLogo = fs.readFileSync(candidate);
        return cachedDevLogo;
      }
    } catch {
      /* ignore and try next */
    }
  }
  cachedDevLogo = null;
  return null;
}

const tenantLogoCache = new Map<string, { buf: Buffer | null; expiry: number }>();
function getTenantLogoBuffer(logoUrl?: string | null): Buffer | null {
  if (!logoUrl || typeof logoUrl !== "string") return null;
  // Local relative /uploads/... path only (never fetch arbitrary remote URLs inside PDF gen)
  const raw = logoUrl.trim();
  if (/^https?:\/\//i.test(raw)) return null;

  const cached = tenantLogoCache.get(raw);
  if (cached && cached.expiry > Date.now()) return cached.buf;

  const rel = raw.replace(/^\/+/, "").replace(/^uploads[\\/]/i, "");
  const resolved = path.resolve(UPLOADS_ROOT, rel);
  let buf: Buffer | null = null;
  // Strict path-traversal guard: must stay inside UPLOADS_ROOT
  if (resolved.startsWith(UPLOADS_ROOT + path.sep) && fs.existsSync(resolved)) {
    try {
      buf = fs.readFileSync(resolved);
    } catch {
      buf = null;
    }
  }
  if (tenantLogoCache.size > 100) tenantLogoCache.clear();
  tenantLogoCache.set(raw, { buf, expiry: Date.now() + 5 * 60_000 });
  return buf;
}

interface HeaderInfo {
  schoolName: string;
  schoolAddress: string;
  schoolPhone: string;
  schoolEmail: string;
  affiliationNo: string;
  logoUrl: string | null;
  academicYearName: string;
}

async function getHeaderInfo(tenantId: string, academicYearId?: string): Promise<HeaderInfo> {
  const [tenant, academicYear] = await Promise.all([
    prisma.tenant.findUnique({
      where: { id: tenantId },
      select: { name: true, address: true, phone: true, email: true, affiliationNo: true, logoUrl: true },
    }),
    academicYearId && /^[a-fA-F0-9]{24}$/.test(academicYearId)
      ? prisma.academicYear.findFirst({ where: { id: academicYearId, tenantId }, select: { name: true } })
      : null,
  ]);
  return {
    schoolName: (tenant as any)?.name || "Institution",
    schoolAddress: (tenant as any)?.address || "",
    schoolPhone: (tenant as any)?.phone || "",
    schoolEmail: (tenant as any)?.email || "",
    affiliationNo: (tenant as any)?.affiliationNo || "",
    logoUrl: (tenant as any)?.logoUrl || null,
    academicYearName: (academicYear as any)?.name || "",
  };
}

function drawHeader(
  doc: PDFKit.PDFDocument,
  title: string,
  info: HeaderInfo,
  period?: { fromDate?: string | null; toDate?: string | null }
) {
  const topY = 34;
  const logoSize = 48;
  const tenantLogo = getTenantLogoBuffer(info.logoUrl);

  // LEFT: Tenant Logo (or crisp initial badge)
  if (tenantLogo) {
    try {
      doc.image(tenantLogo, MARGIN_X, topY, { fit: [logoSize, logoSize], align: "center", valign: "center" });
    } catch {
      drawInitialBadge(doc, MARGIN_X, topY, logoSize, info.schoolName);
    }
  } else {
    drawInitialBadge(doc, MARGIN_X, topY, logoSize, info.schoolName);
  }

  // RIGHT: Generated Date & Time
  const now = new Date();
  const dateStr = now.toLocaleDateString("en-IN", { day: "2-digit", month: "2-digit", year: "numeric" });
  const timeStr = now.toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit", hour12: true });
  doc.fontSize(7).font("Helvetica").fillColor("#475569");
  doc.text(`Date: ${dateStr}`, MARGIN_X + PAGE_WIDTH - 105, topY + 4, { width: 105, align: "right" });
  doc.text(`Time: ${timeStr}`, MARGIN_X + PAGE_WIDTH - 105, topY + 15, { width: 105, align: "right" });
  if (info.academicYearName) {
    doc.font("Helvetica-Bold").text(`AY: ${info.academicYearName}`, MARGIN_X + PAGE_WIDTH - 105, topY + 27, { width: 105, align: "right" });
  }

  // CENTER: Tenant Name, Address, Affiliation/Contact
  const centerX = MARGIN_X + logoSize + 10;
  const centerW = PAGE_WIDTH - logoSize - 125;
  doc.fontSize(14).font("Helvetica-Bold").fillColor(PRIMARY).text(info.schoolName.toUpperCase(), centerX, topY + 2, {
    width: centerW,
    align: "center",
  });
  let cy = doc.y;
  if (info.schoolAddress) {
    doc.fontSize(7.5).font("Helvetica").fillColor("#475569").text(info.schoolAddress, centerX, cy + 1, {
      width: centerW,
      align: "center",
    });
    cy = doc.y;
  }
  const subContact = [
    info.affiliationNo ? `Affiliation No: ${info.affiliationNo}` : "",
    info.schoolPhone ? `Ph: ${info.schoolPhone}` : "",
    info.schoolEmail || "",
  ].filter(Boolean).join("  |  ");
  if (subContact) {
    doc.fontSize(6.8).font("Helvetica").fillColor("#64748b").text(subContact, centerX, cy + 1, {
      width: centerW,
      align: "center",
    });
    cy = doc.y;
  }

  const lineY = Math.max(topY + logoSize + 6, cy + 6);
  doc.moveTo(MARGIN_X, lineY).lineTo(MARGIN_X + PAGE_WIDTH, lineY).lineWidth(1.5).strokeColor(PRIMARY).stroke();

  // REPORT NAME BAR
  doc.fontSize(11).font("Helvetica-Bold").fillColor("#0f172a").text(title.toUpperCase(), MARGIN_X, lineY + 7, {
    width: PAGE_WIDTH,
    align: "center",
  });
  const metaParts: string[] = [];
  if (info.academicYearName) metaParts.push(`Academic Year: ${info.academicYearName}`);
  if (period?.fromDate || period?.toDate) {
    metaParts.push(`Period: ${period.fromDate || "Beginning"} to ${period.toDate || "Date"}`);
  }
  if (metaParts.length > 0) {
    doc.fontSize(7.5).font("Helvetica").fillColor("#64748b").text(metaParts.join("   |   "), MARGIN_X, doc.y + 1, {
      width: PAGE_WIDTH,
      align: "center",
    });
  }
  doc.moveDown(0.7);
}

function drawInitialBadge(doc: PDFKit.PDFDocument, x: number, y: number, size: number, name: string) {
  doc.roundedRect(x, y, size, size, 6).fill("#334155");
  doc.fontSize(18).font("Helvetica-Bold").fillColor("#FFFFFF").text(
    (name || "I").trim().charAt(0).toUpperCase(),
    x,
    y + 14,
    { width: size, align: "center" }
  );
}

function drawRow(
  doc: PDFKit.PDFDocument,
  y: number,
  colW: number[],
  vals: string[],
  opts: { bold?: boolean; bg?: string; fg?: string; aligns?: string[] } = {}
) {
  let x = MARGIN_X;
  const h = 19;

  if (opts.bg) {
    doc.rect(MARGIN_X, y, colW.reduce((a, b) => a + b, 0), h).fill(opts.bg);
  }

  doc.fontSize(7.5).font(opts.bold ? "Helvetica-Bold" : "Helvetica").fillColor(opts.fg || "#0f172a");

  vals.forEach((v, i) => {
    doc.text(String(v ?? ""), x + 4, y + 5, {
      width: colW[i] - 8,
      height: h - 4,
      ellipsis: true,
      align: opts.aligns?.[i] || (i === 0 ? "left" : "right"),
    });
    x += colW[i];
  });

  x = MARGIN_X;
  doc.strokeColor("#cbd5e1").lineWidth(0.4);
  colW.forEach((w) => {
    doc.rect(x, y, w, h).stroke();
    x += w;
  });

  return y + h;
}

function newDoc(): { doc: PDFKit.PDFDocument; done: Promise<Buffer> } {
  const doc = new PDFDocument({ margin: MARGIN_X, size: "A4", bufferPages: true });
  const buffers: Buffer[] = [];
  doc.on("data", (c: Buffer) => buffers.push(c));
  const done = new Promise<Buffer>((resolve, reject) => {
    doc.on("end", () => resolve(Buffer.concat(buffers)));
    doc.on("error", reject);
  });
  return { doc, done };
}

/**
 * Stamps Developer Logo + "© YYYY YNSOFTWARE, All rights reserved." + Page X of Y
 * on EVERY page of the PDF before finalizing.
 */
function finalizeWithFooter(doc: PDFKit.PDFDocument) {
  const range = doc.bufferedPageRange();
  const year = new Date().getFullYear();
  const devLogo = getDevLogoBuffer();
  const footerLineY = 782;
  const footerTextY = 790;
  const brandText = `© ${year} YNSOFTWARE, All rights reserved.`;

  for (let i = range.start; i < range.start + range.count; i++) {
    doc.switchToPage(i);
    // Separator line
    doc.moveTo(MARGIN_X, footerLineY).lineTo(MARGIN_X + PAGE_WIDTH, footerLineY).lineWidth(0.5).strokeColor("#cbd5e1").stroke();

    // Left: Computer-generated note
    doc.fontSize(6.5).font("Helvetica").fillColor("#94a3b8").text(
      "Computer-generated financial report",
      MARGIN_X,
      footerTextY + 1,
      { width: 150, align: "left", lineBreak: false }
    );

    // Center: Developer Logo + YNSOFTWARE, All rights reserved.
    doc.fontSize(7).font("Helvetica-Bold").fillColor("#475569");
    const textWidth = doc.widthOfString(brandText);
    const logoSize = 11;
    const gap = 4;
    const groupW = devLogo ? logoSize + gap + textWidth : textWidth;
    const groupStartX = MARGIN_X + (PAGE_WIDTH - groupW) / 2;

    if (devLogo) {
      try {
        doc.image(devLogo, groupStartX, footerTextY - 1, { fit: [logoSize, logoSize] });
      } catch {
        /* ignore corrupt image */
      }
      doc.text(brandText, groupStartX + logoSize + gap, footerTextY + 1, { lineBreak: false });
    } else {
      doc.text(brandText, groupStartX, footerTextY + 1, { lineBreak: false });
    }

    // Right: Page X of Y
    doc.fontSize(6.5).font("Helvetica").fillColor("#94a3b8").text(
      `Page ${i + 1} of ${range.count}`,
      MARGIN_X + PAGE_WIDTH - 80,
      footerTextY + 1,
      { width: 80, align: "right", lineBreak: false }
    );
  }
  doc.end();
}

export async function generateIncomeStatementPDF(tenantId: string, academicYearId: string | undefined, options: { fromDate?: string; toDate?: string }) {
  const [data, info] = await Promise.all([
    reportsService.getIncomeStatement(tenantId, academicYearId, options),
    getHeaderInfo(tenantId, academicYearId),
  ]);

  const { doc, done } = newDoc();
  drawHeader(doc, "Unified Income Statement", info, data);

  let y = doc.y;
  y = drawRow(doc, y, [240, 145, 130], ["Income Source / Head", "Category", "Amount"], { bold: true, bg: PRIMARY, fg: "#FFFFFF" });
  y = drawRow(doc, y, [240, 145, 130], [`Student Fee Collection (${data.feeCollection.receiptCount} receipts)`, "Fees Module", money(data.feeCollection.total)], { bg: "#F8FAFC" });
  if (data.libraryFines.total > 0) {
    y = drawRow(doc, y, [240, 145, 130], [`Library Fines Collected (${data.libraryFines.count})`, "Library Module", money(data.libraryFines.total)], { bg: "#FFFFFF" });
  }
  data.headWise.forEach((r: any, i: number) => {
    if (y > 740) { doc.addPage(); y = 40; }
    y = drawRow(doc, y, [240, 145, 130], [r.headName, r.category || "Manual Income", money(r.amount)], { bg: i % 2 === 0 ? "#FFFFFF" : "#F8FAFC" });
  });
  y += 4;
  drawRow(doc, y, [240, 145, 130], ["TOTAL REALIZED INCOME", "", money(data.grandTotal)], { bold: true, bg: "#DCFCE7" });

  finalizeWithFooter(doc);
  return done;
}

export async function generateExpenseStatementPDF(tenantId: string, academicYearId: string | undefined, options: { fromDate?: string; toDate?: string }) {
  const [data, info] = await Promise.all([
    reportsService.getExpenseStatement(tenantId, academicYearId, options),
    getHeaderInfo(tenantId, academicYearId),
  ]);

  const { doc, done } = newDoc();
  drawHeader(doc, "Unified Expense Statement", info, data);

  let y = doc.y;
  y = drawRow(doc, y, [240, 145, 130], ["Expense Source / Head", "Category", "Amount"], { bold: true, bg: PRIMARY, fg: "#FFFFFF" });
  if (data.staffPayroll.paid > 0) {
    y = drawRow(doc, y, [240, 145, 130], [`HR Staff Payroll (${data.staffPayroll.paidCount} paid)`, "HR Module", money(data.staffPayroll.paid)], { bg: "#F8FAFC" });
  }
  if (data.teacherSalary.paid > 0) {
    y = drawRow(doc, y, [240, 145, 130], [`Teacher Salaries (${data.teacherSalary.paidCount} paid)`, "Teachers Module", money(data.teacherSalary.paid)], { bg: "#FFFFFF" });
  }
  if (data.subscription.paid > 0) {
    y = drawRow(doc, y, [240, 145, 130], [`ERP Subscription (${data.subscription.paidCount} paid)`, "Platform", money(data.subscription.paid)], { bg: "#F8FAFC" });
  }
  data.headWise.forEach((r: any, i: number) => {
    if (y > 740) { doc.addPage(); y = 40; }
    y = drawRow(doc, y, [240, 145, 130], [r.headName, r.category || "Manual Expense", money(r.amount)], { bg: i % 2 === 0 ? "#FFFFFF" : "#F8FAFC" });
  });
  y += 4;
  y = drawRow(doc, y, [240, 145, 130], ["TOTAL REALIZED EXPENSE", "", money(data.grandTotal)], { bold: true, bg: "#FEE2E2" });

  if (data.pendingLiabilitiesTotal > 0) {
    y += 12;
    doc.fontSize(8.5).font("Helvetica-Bold").fillColor("#92400e")
      .text(`Memo — Unpaid Accrued Payroll Liabilities: ${money(data.pendingLiabilitiesTotal)} (Staff: ${money(data.staffPayroll.pending)} | Teachers: ${money(data.teacherSalary.pending)})`, MARGIN_X, y);
  }

  finalizeWithFooter(doc);
  return done;
}

export async function generateCombinedLedgerPDF(tenantId: string, academicYearId: string | undefined, options: { fromDate?: string; toDate?: string }) {
  const [data, info] = await Promise.all([
    reportsService.getCombinedLedger(tenantId, academicYearId, { ...options, limit: 1000 }),
    getHeaderInfo(tenantId, academicYearId),
  ]);

  const { doc, done } = newDoc();
  drawHeader(doc, "Unified ERP General Ledger", info, data);

  doc.fontSize(8.5).font("Helvetica-Bold").fillColor("#0f172a")
    .text(`Opening Balance: ${money(data.openingBalance)}  (Cash: ${money(data.openingCashBalance)} | Bank: ${money(data.openingBankBalance)})`, MARGIN_X, doc.y);
  doc.moveDown(0.5);

  let y = doc.y;
  const colW = [52, 72, 62, 189, 70, 70];
  y = drawRow(doc, y, colW, ["Date", "Voucher", "Source", "Particulars", "Amount", "Balance"], { bold: true, bg: PRIMARY, fg: "#FFFFFF", aligns: ["left", "left", "left", "left", "right", "right"] });

  data.entries.forEach((e: any, i: number) => {
    if (y > 740) {
      doc.addPage();
      y = 40;
      y = drawRow(doc, y, colW, ["Date", "Voucher", "Source", "Particulars", "Amount", "Balance"], { bold: true, bg: PRIMARY, fg: "#FFFFFF", aligns: ["left", "left", "left", "left", "right", "right"] });
    }
    y = drawRow(
      doc,
      y,
      colW,
      [
        new Date(e.date).toLocaleDateString("en-IN"),
        e.voucherNo,
        e.sourceKey.replace(/_/g, " "),
        e.particulars,
        (e.type === "EXPENSE" ? "- " : "+ ") + money(e.amount),
        money(e.balance),
      ],
      { bg: i % 2 === 0 ? "#FFFFFF" : "#F8FAFC", aligns: ["left", "left", "left", "left", "right", "right"] }
    );
  });

  y += 10;
  if (y > 750) { doc.addPage(); y = 40; }
  doc.fontSize(9).font("Helvetica-Bold").fillColor("#0f172a");
  doc.text(`Total Income: ${money(data.totalIncome)}`, MARGIN_X, y);
  doc.text(`Total Expense: ${money(data.totalExpense)}`, 215, y);
  doc.text(`Closing Balance: ${money(data.closingBalance)}`, 380, y);

  finalizeWithFooter(doc);
  return done;
}

export async function generateCashBankBookPDF(tenantId: string, academicYearId: string | undefined, options: { fromDate?: string; toDate?: string }) {
  const [data, info] = await Promise.all([
    reportsService.getCashBankBook(tenantId, academicYearId, options),
    getHeaderInfo(tenantId, academicYearId),
  ]);

  const { doc, done } = newDoc();
  drawHeader(doc, "Cash & Bank Book Summary", info, data);

  let y = doc.y;
  const sumW = [140, 95, 95, 95, 90];
  y = drawRow(doc, y, sumW, ["Book", "Opening", "Inflow", "Outflow", "Closing"], { bold: true, bg: PRIMARY, fg: "#FFFFFF" });
  y = drawRow(doc, y, sumW, ["Cash in Hand", money(data.cash.opening), money(data.cash.inflow), money(data.cash.outflow), money(data.cash.closing)], { bg: "#F8FAFC" });
  y = drawRow(doc, y, sumW, ["Bank & Digital", money(data.bank.opening), money(data.bank.inflow), money(data.bank.outflow), money(data.bank.closing)], { bg: "#FFFFFF" });
  y = drawRow(doc, y, sumW, ["TOTAL LIQUIDITY", money(data.cash.opening + data.bank.opening), money(data.cash.inflow + data.bank.inflow), money(data.cash.outflow + data.bank.outflow), money(data.totalLiquidity)], { bold: true, bg: "#E0E7FF" });

  y += 22;
  doc.fontSize(10).font("Helvetica-Bold").fillColor(PRIMARY).text("Payment Mode Breakdown", MARGIN_X, y);
  y += 16;
  const modeW = [180, 120, 120, 95];
  y = drawRow(doc, y, modeW, ["Mode", "Inflow", "Outflow", "Transactions"], { bold: true, bg: PRIMARY, fg: "#FFFFFF" });
  data.byMode.forEach((m: any, i: number) => {
    if (y > 740) { doc.addPage(); y = 40; }
    y = drawRow(doc, y, modeW, [m.mode, money(m.inflow), money(m.outflow), String(m.count)], { bg: i % 2 === 0 ? "#FFFFFF" : "#F8FAFC" });
  });

  finalizeWithFooter(doc);
  return done;
}

export async function generateDuesAgingPDF(tenantId: string, academicYearId?: string) {
  const [data, info] = await Promise.all([
    reportsService.getDuesAgingSummary(tenantId, academicYearId),
    getHeaderInfo(tenantId, academicYearId),
  ]);

  const { doc, done } = newDoc();
  drawHeader(doc, "Fee Receivables & Overdue Aging Report", info);

  let y = doc.y;
  const bW = [225, 130, 160];
  y = drawRow(doc, y, bW, ["Aging Bucket", "Installments", "Amount Due"], { bold: true, bg: PRIMARY, fg: "#FFFFFF" });
  data.agingBuckets.forEach((b: any, i: number) => {
    y = drawRow(doc, y, bW, [b.label, String(b.count), money(b.amount)], { bg: i % 2 === 0 ? "#FFFFFF" : "#F8FAFC" });
  });
  y = drawRow(doc, y, bW, ["TOTAL RECEIVABLE DUES", `${data.summary.defaulterCount} students`, money(data.summary.totalBalance)], { bold: true, bg: "#FEF3C7" });

  y += 22;
  doc.fontSize(10).font("Helvetica-Bold").fillColor(PRIMARY).text("Top Students With Pending Dues", MARGIN_X, y);
  y += 16;
  const dW = [165, 80, 90, 90, 90];
  y = drawRow(doc, y, dW, ["Student", "Adm No", "Class", "Overdue Days", "Total Due"], { bold: true, bg: PRIMARY, fg: "#FFFFFF", aligns: ["left", "left", "left", "right", "right"] });
  data.topDefaulters.forEach((s: any, i: number) => {
    if (y > 740) { doc.addPage(); y = 40; }
    y = drawRow(doc, y, dW, [s.studentName, s.admissionNo, s.className, String(s.maxDaysOverdue || 0), money(s.totalDue)], { bg: i % 2 === 0 ? "#FFFFFF" : "#F8FAFC", aligns: ["left", "left", "left", "right", "right"] });
  });

  finalizeWithFooter(doc);
  return done;
}

export async function generatePayrollSummaryPDF(tenantId: string, academicYearId?: string) {
  const [data, info] = await Promise.all([
    reportsService.getPayrollSummary(tenantId, academicYearId),
    getHeaderInfo(tenantId, academicYearId),
  ]);

  const { doc, done } = newDoc();
  drawHeader(doc, "Unified Staff & Teacher Payroll Summary", info);

  let y = doc.y;
  const sW = [135, 95, 95, 95, 95];
  y = drawRow(doc, y, sW, ["Category", "Basic", "Allowances", "Paid", "Pending"], { bold: true, bg: PRIMARY, fg: "#FFFFFF" });
  y = drawRow(doc, y, sW, ["HR Staff Payroll", money(data.staff.basic), money(data.staff.allowances), money(data.staff.paid), money(data.staff.pending)], { bg: "#F8FAFC" });
  y = drawRow(doc, y, sW, ["Teacher Salaries", money(data.teacher.basic), money(data.teacher.allowances), money(data.teacher.paid), money(data.teacher.pending)], { bg: "#FFFFFF" });
  y = drawRow(doc, y, sW, ["COMBINED", money(data.combined.basic), money(data.combined.allowances), money(data.combined.paid), money(data.combined.pending)], { bold: true, bg: "#E0E7FF" });

  y += 22;
  doc.fontSize(10).font("Helvetica-Bold").fillColor(PRIMARY).text("Recent Payroll Records", MARGIN_X, y);
  y += 16;
  const rW = [65, 160, 85, 105, 100];
  y = drawRow(doc, y, rW, ["Type", "Employee", "Period", "Status", "Net Salary"], { bold: true, bg: PRIMARY, fg: "#FFFFFF", aligns: ["left", "left", "left", "center", "right"] });
  data.recentRecords.slice(0, 30).forEach((r: any, i: number) => {
    if (y > 740) { doc.addPage(); y = 40; }
    y = drawRow(doc, y, rW, [r.kind, r.name, r.period, r.status, money(r.netSalary)], { bg: i % 2 === 0 ? "#FFFFFF" : "#F8FAFC", aligns: ["left", "left", "left", "center", "right"] });
  });

  finalizeWithFooter(doc);
  return done;
}

export async function generateTrialBalancePDF(tenantId: string, academicYearId: string | undefined, options: { fromDate?: string; toDate?: string }) {
  const [data, info] = await Promise.all([
    reportsService.getTrialBalance(tenantId, academicYearId, options),
    getHeaderInfo(tenantId, academicYearId),
  ]);

  const { doc, done } = newDoc();
  drawHeader(doc, "Trial Balance (All ERP Accounts)", info, data);

  let y = doc.y;
  const colW = [220, 115, 90, 90];
  y = drawRow(doc, y, colW, ["Account", "Category", "Debit", "Credit"], { bold: true, bg: PRIMARY, fg: "#FFFFFF" });

  data.rows.forEach((r: any, i: number) => {
    if (y > 740) { doc.addPage(); y = 40; }
    y = drawRow(
      doc,
      y,
      colW,
      [r.account, r.category || "—", r.debit ? money(r.debit) : "—", r.credit ? money(r.credit) : "—"],
      { bg: i % 2 === 0 ? "#FFFFFF" : "#F8FAFC", aligns: ["left", "left", "right", "right"] }
    );
  });

  y += 4;
  drawRow(doc, y, colW, ["TOTAL", "", money(data.totalDebit), money(data.totalCredit)], { bold: true, bg: "#E2E8F0" });
  y += 24;
  doc.fontSize(10).font("Helvetica-Bold").fillColor(data.netSurplusOrDeficit >= 0 ? "#166534" : "#991b1b")
    .text(`Net ${data.netSurplusOrDeficit >= 0 ? "Surplus" : "Deficit"}: ${money(Math.abs(data.netSurplusOrDeficit))}`, MARGIN_X, y);

  finalizeWithFooter(doc);
  return done;
}

export async function generateInventoryValuationPDF(tenantId: string) {
  const [data, info] = await Promise.all([
    reportsService.getInventoryValuationSummary(tenantId),
    getHeaderInfo(tenantId),
  ]);

  const { doc, done } = newDoc();
  drawHeader(doc, "Inventory & Fixed Assets Valuation", info);

  doc.fontSize(10).font("Helvetica-Bold").text("Stock Items", MARGIN_X, doc.y);
  doc.moveDown(0.3);
  let y = doc.y;
  const colW = [180, 80, 85, 85, 85];
  y = drawRow(doc, y, colW, ["Item", "SKU", "Qty", "Cost/Unit", "Value"], { bold: true, bg: PRIMARY, fg: "#FFFFFF" });
  data.stockItems.forEach((s: any, i: number) => {
    if (y > 740) { doc.addPage(); y = 40; }
    y = drawRow(doc, y, colW, [s.name, s.sku || "—", String(s.currentStock), money(s.costPrice), money(s.value)], {
      bg: i % 2 === 0 ? "#FFFFFF" : "#F8FAFC",
      aligns: ["left", "left", "right", "right", "right"],
    });
  });
  y += 4;
  drawRow(doc, y, colW, ["TOTAL STOCK VALUE", "", "", "", money(data.stockTotalValue)], { bold: true, bg: "#DCFCE7" });

  y += 30;
  if (y > 700) { doc.addPage(); y = 40; }
  doc.fontSize(10).font("Helvetica-Bold").text("Fixed Assets", MARGIN_X, y);
  y += 18;
  const colW2 = [230, 110, 80, 95];
  y = drawRow(doc, y, colW2, ["Asset", "Category", "Condition", "Purchase Price"], { bold: true, bg: PRIMARY, fg: "#FFFFFF" });
  data.assets.forEach((a: any, i: number) => {
    if (y > 740) { doc.addPage(); y = 40; }
    y = drawRow(doc, y, colW2, [a.name, a.category, a.condition, money(a.purchasePrice)], {
      bg: i % 2 === 0 ? "#FFFFFF" : "#F8FAFC",
      aligns: ["left", "left", "left", "right"],
    });
  });
  y += 4;
  drawRow(doc, y, colW2, ["TOTAL ASSET VALUE", "", "", money(data.assetTotalValue)], { bold: true, bg: "#DCFCE7" });

  y += 30;
  if (y > 740) { doc.addPage(); y = 40; }
  doc.fontSize(12).font("Helvetica-Bold").fillColor(PRIMARY).text(`GRAND TOTAL INVENTORY VALUE: ${money(data.grandTotal)}`, MARGIN_X, y);

  finalizeWithFooter(doc);
  return done;
}
