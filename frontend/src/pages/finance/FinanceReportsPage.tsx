import React, { useState } from "react";
import axios from "axios";
import toast from "react-hot-toast";
import { printViaIframe, getBasePrintCSS } from "../../utils/printHelper";
import { FiPrinter, FiDownload, FiFileText, FiTrendingUp, FiTrendingDown, FiBookOpen, FiBarChart2, FiPackage } from "react-icons/fi";

// ═══════════════════════════════════════════════════════════════════════════
// FINANCE REPORTS — printable report viewer for the Finance module.
// Each report has: a JSON endpoint (rendered as a table below) and a
// matching PDF endpoint (same data, rendered server-side with PDFKit —
// see finance-pdf.service.ts). "Print" uses the same printViaIframe/
// getBasePrintCSS utilities already used across the app for other modules
// so printed output matches the rest of the ERP's look & feel.
// ═══════════════════════════════════════════════════════════════════════════

type ReportId = "income-statement" | "expense-statement" | "combined-ledger" | "trial-balance" | "inventory-valuation";

const REPORTS: { id: ReportId; name: string; icon: React.ReactNode; needsDates: boolean }[] = [
  { id: "income-statement", name: "Income Statement", icon: <FiTrendingUp />, needsDates: true },
  { id: "expense-statement", name: "Expense Statement", icon: <FiTrendingDown />, needsDates: true },
  { id: "combined-ledger", name: "Combined Income & Expense Ledger", icon: <FiBookOpen />, needsDates: true },
  { id: "trial-balance", name: "Trial Balance / Account-wise Summary", icon: <FiBarChart2 />, needsDates: true },
  { id: "inventory-valuation", name: "Inventory Valuation Summary", icon: <FiPackage />, needsDates: false },
];

const money = (n: number) => `₹ ${Math.round(n || 0).toLocaleString("en-IN")}`;

const FinanceReportsPage: React.FC = () => {
  const [selected, setSelected] = useState<ReportId>("income-statement");
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(false);

  const current = REPORTS.find((r) => r.id === selected)!;

  const fetchReport = async () => {
    try {
      setLoading(true);
      const params: any = {};
      if (current.needsDates) {
        if (fromDate) params.fromDate = fromDate;
        if (toDate) params.toDate = toDate;
      }
      const res = await axios.get(`/api/finance/reports/${selected}`, { params });
      setData(res.data.data);
    } catch (error: any) {
      toast.error(error.response?.data?.message || "Failed to load report");
    } finally {
      setLoading(false);
    }
  };

  const downloadPdf = async () => {
    try {
      const params: any = {};
      if (current.needsDates) {
        if (fromDate) params.fromDate = fromDate;
        if (toDate) params.toDate = toDate;
      }
      const res = await axios.get(`/api/finance/reports/${selected}/pdf`, { params, responseType: "blob" });
      const url = URL.createObjectURL(new Blob([res.data], { type: "application/pdf" }));
      window.open(url, "_blank");
    } catch (error: any) {
      toast.error("Failed to generate PDF");
    }
  };

  const buildPrintHtml = (): string => {
    if (!data) return "";
    switch (selected) {
      case "income-statement":
        return `
          <div class="print-header"><div class="doc-title">Income Statement</div></div>
          <table><thead><tr><th>Income Head</th><th>Category</th><th class="text-right">Amount</th></tr></thead>
          <tbody>
            <tr><td>Fee Collection</td><td>Fees</td><td class="text-right">${money(data.feeCollection.total)}</td></tr>
            ${data.headWise.map((r: any) => `<tr><td>${r.headName}</td><td>${r.category || "—"}</td><td class="text-right">${money(r.amount)}</td></tr>`).join("")}
          </tbody>
          <tfoot><tr class="font-bold"><td colspan="2">TOTAL INCOME</td><td class="text-right">${money(data.grandTotal)}</td></tr></tfoot>
          </table>`;
      case "expense-statement":
        return `
          <div class="print-header"><div class="doc-title">Expense Statement</div></div>
          <table><thead><tr><th>Expense Head</th><th>Category</th><th class="text-right">Amount</th></tr></thead>
          <tbody>${data.headWise.map((r: any) => `<tr><td>${r.headName}</td><td>${r.category || "—"}</td><td class="text-right">${money(r.amount)}</td></tr>`).join("")}</tbody>
          <tfoot><tr class="font-bold"><td colspan="2">TOTAL EXPENSE</td><td class="text-right">${money(data.grandTotal)}</td></tr></tfoot>
          </table>`;
      case "combined-ledger":
        return `
          <div class="print-header"><div class="doc-title">Combined Income &amp; Expense Ledger</div></div>
          <p>Opening Balance: <b>${money(data.openingBalance)}</b></p>
          <table><thead><tr><th>Date</th><th>Voucher</th><th>Type</th><th>Particulars</th><th class="text-right">Amount</th><th class="text-right">Balance</th></tr></thead>
          <tbody>${data.entries.map((e: any) => `<tr><td>${new Date(e.date).toLocaleDateString("en-IN")}</td><td>${e.voucherNo}</td><td>${e.type}</td><td>${e.particulars}</td><td class="text-right">${e.type === "EXPENSE" ? "- " : ""}${money(e.amount)}</td><td class="text-right">${money(e.balance)}</td></tr>`).join("")}</tbody>
          </table>
          <p class="font-bold mt-4">Total Income: ${money(data.totalIncome)} &nbsp;|&nbsp; Total Expense: ${money(data.totalExpense)} &nbsp;|&nbsp; Closing Balance: ${money(data.closingBalance)}</p>`;
      case "trial-balance":
        return `
          <div class="print-header"><div class="doc-title">Trial Balance / Account-wise Summary</div></div>
          <table><thead><tr><th>Account</th><th>Category</th><th class="text-right">Debit</th><th class="text-right">Credit</th></tr></thead>
          <tbody>${data.rows.map((r: any) => `<tr><td>${r.account}</td><td>${r.category || "—"}</td><td class="text-right">${r.debit ? money(r.debit) : "—"}</td><td class="text-right">${r.credit ? money(r.credit) : "—"}</td></tr>`).join("")}</tbody>
          <tfoot><tr class="font-bold"><td colspan="2">TOTAL</td><td class="text-right">${money(data.totalDebit)}</td><td class="text-right">${money(data.totalCredit)}</td></tr></tfoot>
          </table>
          <p class="font-bold mt-4">Net ${data.netSurplusOrDeficit >= 0 ? "Surplus" : "Deficit"}: ${money(Math.abs(data.netSurplusOrDeficit))}</p>`;
      case "inventory-valuation":
        return `
          <div class="print-header"><div class="doc-title">Inventory Valuation Summary</div></div>
          <h3>Stock Items</h3>
          <table><thead><tr><th>Item</th><th>SKU</th><th class="text-right">Qty</th><th class="text-right">Cost/Unit</th><th class="text-right">Value</th></tr></thead>
          <tbody>${data.stockItems.map((s: any) => `<tr><td>${s.name}</td><td>${s.sku || "—"}</td><td class="text-right">${s.currentStock}</td><td class="text-right">${money(s.costPrice)}</td><td class="text-right">${money(s.value)}</td></tr>`).join("")}</tbody>
          <tfoot><tr class="font-bold"><td colspan="4">TOTAL STOCK VALUE</td><td class="text-right">${money(data.stockTotalValue)}</td></tr></tfoot>
          </table>
          <h3 class="mt-4">Fixed Assets</h3>
          <table><thead><tr><th>Asset</th><th>Category</th><th>Condition</th><th class="text-right">Purchase Price</th></tr></thead>
          <tbody>${data.assets.map((a: any) => `<tr><td>${a.name}</td><td>${a.category}</td><td>${a.condition}</td><td class="text-right">${money(a.purchasePrice)}</td></tr>`).join("")}</tbody>
          <tfoot><tr class="font-bold"><td colspan="3">TOTAL ASSET VALUE</td><td class="text-right">${money(data.assetTotalValue)}</td></tr></tfoot>
          </table>
          <p class="font-bold mt-4">GRAND TOTAL INVENTORY VALUE: ${money(data.grandTotal)}</p>`;
      default:
        return "";
    }
  };

  const handlePrint = async () => {
    if (!data) {
      toast.error("Load the report first");
      return;
    }
    await printViaIframe(buildPrintHtml(), { title: current.name });
  };

  return (
    <div className="p-6">
      <h1 className="text-2xl font-bold text-gray-800 mb-4">Finance Reports</h1>

      <div className="flex flex-wrap gap-2 mb-4">
        {REPORTS.map((r) => (
          <button
            key={r.id}
            onClick={() => { setSelected(r.id); setData(null); }}
            className={`flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium border ${
              selected === r.id ? "bg-blue-600 text-white border-blue-600" : "bg-white text-gray-700 border-gray-200 hover:bg-gray-50"
            }`}
          >
            {r.icon} {r.name}
          </button>
        ))}
      </div>

      <div className="bg-white rounded-xl shadow-sm border border-gray-100 p-4 mb-4 flex flex-wrap items-end gap-3">
        {current.needsDates && (
          <>
            <div>
              <label className="block text-xs text-gray-500 mb-1">From Date</label>
              <input type="date" value={fromDate} onChange={(e) => setFromDate(e.target.value)} className="border border-gray-200 rounded-lg px-3 py-2 text-sm" />
            </div>
            <div>
              <label className="block text-xs text-gray-500 mb-1">To Date</label>
              <input type="date" value={toDate} onChange={(e) => setToDate(e.target.value)} className="border border-gray-200 rounded-lg px-3 py-2 text-sm" />
            </div>
          </>
        )}
        <button onClick={fetchReport} className="flex items-center gap-2 bg-blue-600 text-white px-4 py-2 rounded-lg text-sm font-medium"><FiFileText /> Load Report</button>
        <button onClick={handlePrint} className="flex items-center gap-2 bg-gray-700 text-white px-4 py-2 rounded-lg text-sm font-medium"><FiPrinter /> Print</button>
        <button onClick={downloadPdf} className="flex items-center gap-2 border border-gray-300 text-gray-700 px-4 py-2 rounded-lg text-sm font-medium"><FiDownload /> Download PDF</button>
      </div>

      <div className="bg-white rounded-xl shadow-sm border border-gray-100 p-4 overflow-x-auto">
        {loading ? (
          <div className="text-center py-8 text-gray-400">Loading…</div>
        ) : !data ? (
          <div className="text-center py-8 text-gray-400">Choose a report and click "Load Report"</div>
        ) : (
          <div className="text-sm text-gray-700" dangerouslySetInnerHTML={{ __html: buildPrintHtml() }} style={{ overflowX: "auto" }} />
        )}
      </div>
    </div>
  );
};

export default FinanceReportsPage;
