// @ts-nocheck
/**
 * 🧾 Finance Reports PDF Service
 *
 * Generates printable PDFs for the Finance module's reports, using the
 * same server-side approach already used in this repo (PDFKit) — see
 * modules/fees/fee-receipt-pdf.service.ts for the sibling pattern this
 * file mirrors (header block, bordered table rows, footer).
 */
import prisma from "../../utils/prisma";
import PDFDocument from "pdfkit";
import * as reportsService from "./financeReports.service";

const PAGE_WIDTH = 515;
const PRIMARY = "#1a365d";

const money = (n: number) => `₹ ${Math.round(n || 0).toLocaleString("en-IN")}`;

async function getHeaderInfo(tenantId: string, academicYearId?: string) {
  const [tenant, academicYear] = await Promise.all([
    prisma.tenant.findUnique({ where: { id: tenantId } }),
    academicYearId ? prisma.academicYear.findFirst({ where: { id: academicYearId, tenantId } }) : null,
  ]);
  return {
    schoolName: (tenant as any)?.name || "",
    schoolAddress: (tenant as any)?.address || "",
    academicYearName: (academicYear as any)?.name || "",
  };
}

function drawHeader(doc: PDFKit.PDFDocument, title: string, info: { schoolName: string; schoolAddress: string; academicYearName: string }, period?: { fromDate?: string | null; toDate?: string | null }) {
  doc.fontSize(16).font("Helvetica-Bold").fillColor(PRIMARY).text(info.schoolName.toUpperCase(), { align: "center" });
  if (info.schoolAddress) {
    doc.fontSize(8).font("Helvetica").fillColor("#555").text(info.schoolAddress, { align: "center" });
  }
  doc.moveDown(0.3);
  doc.moveTo(40, doc.y).lineTo(40 + PAGE_WIDTH, doc.y).lineWidth(2).strokeColor(PRIMARY).stroke();
  doc.moveDown(0.3);

  doc.fontSize(13).font("Helvetica-Bold").fillColor("#000").text(title.toUpperCase(), { align: "center" });
  doc.moveDown(0.2);

  const metaParts = [];
  if (info.academicYearName) metaParts.push(`Academic Year: ${info.academicYearName}`);
  if (period?.fromDate || period?.toDate) {
    metaParts.push(`Period: ${period.fromDate || "Beginning"} to ${period.toDate || "Date"}`);
  }
  metaParts.push(`Generated: ${new Date().toLocaleDateString("en-IN")}`);
  doc.fontSize(8).font("Helvetica").fillColor("#555").text(metaParts.join("   |   "), { align: "center" });
  doc.moveDown(0.6);
}

function drawRow(
  doc: PDFKit.PDFDocument,
  y: number,
  colW: number[],
  vals: string[],
  opts: { bold?: boolean; bg?: string; fg?: string; aligns?: string[] } = {}
) {
  const startX = 40;
  let x = startX;
  const h = 20;

  if (opts.bg) {
    doc.rect(startX, y, colW.reduce((a, b) => a + b, 0), h).fill(opts.bg);
  }

  doc.fontSize(8).font(opts.bold ? "Helvetica-Bold" : "Helvetica").fillColor(opts.fg || "#000");

  vals.forEach((v, i) => {
    doc.text(v, x + 4, y + 5, {
      width: colW[i] - 8,
      align: opts.aligns?.[i] || (i === 0 ? "left" : "right"),
    });
    x += colW[i];
  });

  x = startX;
  doc.strokeColor("#ccc").lineWidth(0.5);
  colW.forEach((w) => {
    doc.rect(x, y, w, h).stroke();
    x += w;
  });

  return y + h;
}

function newDoc(): { doc: PDFKit.PDFDocument; done: Promise<Buffer> } {
  const doc = new PDFDocument({ margin: 40, size: "A4" });
  const buffers: Buffer[] = [];
  doc.on("data", (c: Buffer) => buffers.push(c));
  const done = new Promise<Buffer>((resolve, reject) => {
    doc.on("end", () => resolve(Buffer.concat(buffers)));
    doc.on("error", reject);
  });
  return { doc, done };
}

function footer(doc: PDFKit.PDFDocument) {
  doc
    .fontSize(7)
    .fillColor("#999")
    .text("This is a computer-generated financial report.", 40, 780, { align: "center", width: PAGE_WIDTH });
}

// ═══════════════════════════════════════════════════════════════
// 1. Income Statement PDF
// ═══════════════════════════════════════════════════════════════
export async function generateIncomeStatementPDF(tenantId: string, academicYearId: string, options: { fromDate?: string; toDate?: string }) {
  const [data, info] = await Promise.all([
    reportsService.getIncomeStatement(tenantId, academicYearId, options),
    getHeaderInfo(tenantId, academicYearId),
  ]);

  const { doc, done } = newDoc();
  drawHeader(doc, "Income Statement", info, data);

  let y = doc.y;
  y = drawRow(doc, y, [220, 140, 155], ["Income Head", "Category", "Amount"], { bold: true, bg: PRIMARY, fg: "#FFFFFF" });
  y = drawRow(doc, y, [220, 140, 155], ["Fee Collection", "Fees", money(data.feeCollection.total)], { bg: "#F9F9F9" });
  data.headWise.forEach((r: any, i: number) => {
    y = drawRow(doc, y, [220, 140, 155], [r.headName, r.category || "—", money(r.amount)], { bg: i % 2 === 0 ? "#FFF" : "#F9F9F9" });
  });
  y += 5;
  drawRow(doc, y, [220, 140, 155], ["TOTAL INCOME", "", money(data.grandTotal)], { bold: true, bg: "#E8F5E9" });

  footer(doc);
  doc.end();
  return done;
}

// ═══════════════════════════════════════════════════════════════
// 2. Expense Statement PDF
// ═══════════════════════════════════════════════════════════════
export async function generateExpenseStatementPDF(tenantId: string, academicYearId: string, options: { fromDate?: string; toDate?: string }) {
  const [data, info] = await Promise.all([
    reportsService.getExpenseStatement(tenantId, academicYearId, options),
    getHeaderInfo(tenantId, academicYearId),
  ]);

  const { doc, done } = newDoc();
  drawHeader(doc, "Expense Statement", info, data);

  let y = doc.y;
  y = drawRow(doc, y, [220, 140, 155], ["Expense Head", "Category", "Amount"], { bold: true, bg: PRIMARY, fg: "#FFFFFF" });
  data.headWise.forEach((r: any, i: number) => {
    y = drawRow(doc, y, [220, 140, 155], [r.headName, r.category || "—", money(r.amount)], { bg: i % 2 === 0 ? "#FFF" : "#F9F9F9" });
  });
  y += 5;
  drawRow(doc, y, [220, 140, 155], ["TOTAL EXPENSE", "", money(data.grandTotal)], { bold: true, bg: "#FDECEA" });

  footer(doc);
  doc.end();
  return done;
}

// ═══════════════════════════════════════════════════════════════
// 3. Combined Ledger PDF
// ═══════════════════════════════════════════════════════════════
export async function generateCombinedLedgerPDF(tenantId: string, academicYearId: string, options: { fromDate?: string; toDate?: string }) {
  const [data, info] = await Promise.all([
    reportsService.getCombinedLedger(tenantId, academicYearId, { ...options, limit: 1000 }),
    getHeaderInfo(tenantId, academicYearId),
  ]);

  const { doc, done } = newDoc();
  drawHeader(doc, "Combined Income & Expense Ledger", info, data);

  doc.fontSize(9).font("Helvetica-Bold").text(`Opening Balance: ${money(data.openingBalance)}`, 40, doc.y);
  doc.moveDown(0.5);

  let y = doc.y;
  const colW = [55, 70, 55, 195, 70, 70];
  y = drawRow(doc, y, colW, ["Date", "Voucher", "Type", "Particulars", "Amount", "Balance"], { bold: true, bg: PRIMARY, fg: "#FFFFFF" });

  data.entries.forEach((e: any, i: number) => {
    if (y > 730) {
      doc.addPage();
      y = 40;
      y = drawRow(doc, y, colW, ["Date", "Voucher", "Type", "Particulars", "Amount", "Balance"], { bold: true, bg: PRIMARY, fg: "#FFFFFF" });
    }
    y = drawRow(
      doc,
      y,
      colW,
      [
        new Date(e.date).toLocaleDateString("en-IN"),
        e.voucherNo,
        e.type,
        e.particulars,
        (e.type === "EXPENSE" ? "- " : "") + money(e.amount),
        money(e.balance),
      ],
      { bg: i % 2 === 0 ? "#FFF" : "#F9F9F9", aligns: ["left", "left", "center", "left", "right", "right"] }
    );
  });

  y += 10;
  doc.fontSize(9).font("Helvetica-Bold").fillColor("#000");
  doc.text(`Total Income: ${money(data.totalIncome)}`, 40, y);
  doc.text(`Total Expense: ${money(data.totalExpense)}`, 220, y);
  doc.text(`Closing Balance: ${money(data.closingBalance)}`, 400, y);

  footer(doc);
  doc.end();
  return done;
}

// ═══════════════════════════════════════════════════════════════
// 4. Trial Balance / Account-wise Summary PDF
// ═══════════════════════════════════════════════════════════════
export async function generateTrialBalancePDF(tenantId: string, academicYearId: string, options: { fromDate?: string; toDate?: string }) {
  const [data, info] = await Promise.all([
    reportsService.getTrialBalance(tenantId, academicYearId, options),
    getHeaderInfo(tenantId, academicYearId),
  ]);

  const { doc, done } = newDoc();
  drawHeader(doc, "Trial Balance (Account-wise Summary)", info, data);

  let y = doc.y;
  const colW = [220, 115, 90, 90];
  y = drawRow(doc, y, colW, ["Account", "Category", "Debit", "Credit"], { bold: true, bg: PRIMARY, fg: "#FFFFFF" });

  data.rows.forEach((r: any, i: number) => {
    y = drawRow(
      doc,
      y,
      colW,
      [r.account, r.category || "—", r.debit ? money(r.debit) : "—", r.credit ? money(r.credit) : "—"],
      { bg: i % 2 === 0 ? "#FFF" : "#F9F9F9", aligns: ["left", "left", "right", "right"] }
    );
  });

  y += 5;
  drawRow(doc, y, colW, ["TOTAL", "", money(data.totalDebit), money(data.totalCredit)], { bold: true, bg: "#F0F0F0" });
  y += 25;
  doc.fontSize(10).font("Helvetica-Bold").fillColor(data.netSurplusOrDeficit >= 0 ? "#1b5e20" : "#b71c1c")
    .text(`Net ${data.netSurplusOrDeficit >= 0 ? "Surplus" : "Deficit"}: ${money(Math.abs(data.netSurplusOrDeficit))}`, 40, y);

  footer(doc);
  doc.end();
  return done;
}

// ═══════════════════════════════════════════════════════════════
// 5. Inventory Valuation Summary PDF (reads Inventory module data only)
// ═══════════════════════════════════════════════════════════════
export async function generateInventoryValuationPDF(tenantId: string) {
  const [data, info] = await Promise.all([
    reportsService.getInventoryValuationSummary(tenantId),
    getHeaderInfo(tenantId),
  ]);

  const { doc, done } = newDoc();
  drawHeader(doc, "Inventory Valuation Summary", info);

  doc.fontSize(10).font("Helvetica-Bold").text("Stock Items", 40, doc.y);
  doc.moveDown(0.3);
  let y = doc.y;
  const colW = [180, 80, 85, 85, 85];
  y = drawRow(doc, y, colW, ["Item", "SKU", "Qty", "Cost/Unit", "Value"], { bold: true, bg: PRIMARY, fg: "#FFFFFF" });
  data.stockItems.forEach((s: any, i: number) => {
    if (y > 700) { doc.addPage(); y = 40; }
    y = drawRow(doc, y, colW, [s.name, s.sku || "—", String(s.currentStock), money(s.costPrice), money(s.value)], {
      bg: i % 2 === 0 ? "#FFF" : "#F9F9F9",
      aligns: ["left", "left", "right", "right", "right"],
    });
  });
  y += 5;
  drawRow(doc, y, colW, ["TOTAL STOCK VALUE", "", "", "", money(data.stockTotalValue)], { bold: true, bg: "#E8F5E9" });

  y += 35;
  doc.fontSize(10).font("Helvetica-Bold").text("Fixed Assets", 40, y);
  y += 20;
  const colW2 = [230, 110, 80, 95];
  y = drawRow(doc, y, colW2, ["Asset", "Category", "Condition", "Purchase Price"], { bold: true, bg: PRIMARY, fg: "#FFFFFF" });
  data.assets.forEach((a: any, i: number) => {
    if (y > 700) { doc.addPage(); y = 40; }
    y = drawRow(doc, y, colW2, [a.name, a.category, a.condition, money(a.purchasePrice)], {
      bg: i % 2 === 0 ? "#FFF" : "#F9F9F9",
      aligns: ["left", "left", "left", "right"],
    });
  });
  y += 5;
  drawRow(doc, y, colW2, ["TOTAL ASSET VALUE", "", "", money(data.assetTotalValue)], { bold: true, bg: "#E8F5E9" });

  y += 35;
  doc.fontSize(12).font("Helvetica-Bold").fillColor(PRIMARY).text(`GRAND TOTAL INVENTORY VALUE: ${money(data.grandTotal)}`, 40, y);

  footer(doc);
  doc.end();
  return done;
}
