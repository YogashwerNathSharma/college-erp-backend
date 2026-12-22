import React, { useEffect, useState } from "react";
import axios from "axios";
import toast from "react-hot-toast";
import { useSearchParams } from "react-router-dom";
import {
  Printer,
  Download,
  FileText,
  TrendingUp,
  TrendingDown,
  BookOpen,
  BarChart2,
  Package,
  Landmark,
  Clock,
  Users,
  FileSpreadsheet,
} from "lucide-react";
import { money, fmtDate, escapeHtml, exportRowsToExcel, safeApiError, getTenantBrand, printFinanceDocument } from "./financeFormat";

type ReportId =
  | "income-statement"
  | "expense-statement"
  | "combined-ledger"
  | "cash-bank-book"
  | "trial-balance"
  | "dues-aging"
  | "payroll-summary"
  | "inventory-valuation";

const REPORTS: { id: ReportId; name: string; icon: React.ReactNode; needsDates: boolean }[] = [
  { id: "income-statement", name: "Income Statement", icon: <TrendingUp size={15} />, needsDates: true },
  { id: "expense-statement", name: "Expense Statement", icon: <TrendingDown size={15} />, needsDates: true },
  { id: "combined-ledger", name: "General Ledger", icon: <BookOpen size={15} />, needsDates: true },
  { id: "cash-bank-book", name: "Cash & Bank Book", icon: <Landmark size={15} />, needsDates: true },
  { id: "trial-balance", name: "Trial Balance", icon: <BarChart2 size={15} />, needsDates: true },
  { id: "dues-aging", name: "Dues & Aging", icon: <Clock size={15} />, needsDates: false },
  { id: "payroll-summary", name: "Payroll Summary", icon: <Users size={15} />, needsDates: false },
  { id: "inventory-valuation", name: "Inventory Valuation", icon: <Package size={15} />, needsDates: false },
];

const FinanceReportsPage: React.FC = () => {
  const [searchParams, setSearchParams] = useSearchParams();
  const initialReport = (searchParams.get("report") as ReportId) || "income-statement";
  const [selected, setSelected] = useState<ReportId>(
    REPORTS.some((r) => r.id === initialReport) ? initialReport : "income-statement"
  );
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");
  const [reportState, setReportState] = useState<{ forId: ReportId | null; payload: any }>({ forId: null, payload: null });
  const [loading, setLoading] = useState(false);

  const current = REPORTS.find((r) => r.id === selected)!;
  // Derived strictly: NEVER exposes stale data from a different report during tab/URL switch!
  const data = reportState.forId === selected ? reportState.payload : null;
  const activeData = data;

  // Keep report in sync if URL query param changes (e.g. clicking link from dashboard)
  useEffect(() => {
    const q = searchParams.get("report") as ReportId | null;
    if (q && REPORTS.some((r) => r.id === q) && q !== selected) {
      setSelected(q);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchParams]);

  const fetchReport = async (rep: ReportId = selected) => {
    const meta = REPORTS.find((r) => r.id === rep)!;
    try {
      setLoading(true);
      const params: any = {};
      if (meta.needsDates) {
        if (fromDate) params.fromDate = fromDate;
        if (toDate) params.toDate = toDate;
      }
      const res = await axios.get(`/api/finance/reports/${rep}`, { params });
      setReportState({ forId: rep, payload: res.data.data });
    } catch (error: any) {
      toast.error(safeApiError(error, "Failed to load report"));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchReport(selected);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selected]);

  const selectReport = (id: ReportId) => {
    setReportState({ forId: null, payload: null });
    setSelected(id);
    setSearchParams({ report: id });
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
    } catch {
      toast.error("Failed to generate PDF");
    }
  };

  const exportExcel = () => {
    if (!activeData) return toast.error("Load the report first");
    const d = activeData;
    let rows: Record<string, unknown>[] = [];
    if (selected === "income-statement") {
      rows = [
        { Source: "Student Fee Collection", Category: "Fees Module", Count: d.feeCollection?.receiptCount || 0, Amount: d.feeCollection?.total || 0 },
        { Source: "Library Fines Collected", Category: "Library Module", Count: d.libraryFines?.count || 0, Amount: d.libraryFines?.total || 0 },
        ...(d.headWise || []).map((r: any) => ({ Source: r.headName, Category: r.category, Count: r.count, Amount: r.amount })),
      ];
    } else if (selected === "expense-statement") {
      rows = [
        { Source: "HR Staff Payroll (Paid)", Category: "HR Module", Count: d.staffPayroll?.paidCount || 0, Amount: d.staffPayroll?.paid || 0 },
        { Source: "Teacher Salaries (Paid)", Category: "Teachers Module", Count: d.teacherSalary?.paidCount || 0, Amount: d.teacherSalary?.paid || 0 },
        { Source: "ERP Subscription (Paid)", Category: "Platform", Count: d.subscription?.paidCount || 0, Amount: d.subscription?.paid || 0 },
        ...(d.headWise || []).map((r: any) => ({ Source: r.headName, Category: r.category, Count: r.count, Amount: r.amount })),
      ];
    } else if (selected === "combined-ledger") {
      rows = (d.entries || []).map((e: any) => ({ Date: fmtDate(e.date), Voucher: e.voucherNo, Source: e.source, Type: e.type, Particulars: e.particulars, Mode: e.mode, Amount: e.amount, Balance: e.balance }));
    } else if (selected === "cash-bank-book") {
      rows = (d.byMode || []).map((m: any) => ({ Mode: m.mode, Inflow: m.inflow, Outflow: m.outflow, Net: m.inflow - m.outflow, Count: m.count }));
    } else if (selected === "trial-balance") {
      rows = (d.rows || []).map((r: any) => ({ Account: r.account, Category: r.category, Debit: r.debit, Credit: r.credit }));
    } else if (selected === "dues-aging") {
      rows = (d.topDefaulters || []).map((s: any) => ({ Student: s.studentName, AdmNo: s.admissionNo, Class: s.className, Phone: s.phone, MaxOverdueDays: s.maxDaysOverdue, TotalDue: s.totalDue }));
    } else if (selected === "payroll-summary") {
      rows = (d.recentRecords || []).map((r: any) => ({ Type: r.kind, Name: r.name, Period: r.period, Basic: r.basicSalary, Allowances: r.allowances, Deductions: r.deductions, NetSalary: r.netSalary, Status: r.status }));
    } else if (selected === "inventory-valuation") {
      rows = [
        ...(d.stockItems || []).map((s: any) => ({ Kind: "Stock", Name: s.name, Category: s.category, Qty: s.currentStock, UnitOrCondition: s.costPrice, Value: s.value })),
        ...(d.assets || []).map((a: any) => ({ Kind: "Asset", Name: a.name, Category: a.category, Qty: 1, UnitOrCondition: a.condition, Value: a.purchasePrice })),
      ];
    }
    exportRowsToExcel(rows, `${selected}.xlsx`, current.name.slice(0, 31));
    toast.success("Exported Excel file");
  };

  // HTML-escaped printable body (XSS-safe!) wrapped by branded tenant header + YNSOFTWARE footer
  const buildEscapedPrintBody = (): string => {
    if (!data) return "";
    const esc = escapeHtml;
    switch (selected) {
      case "income-statement":
        return `
          <table><thead><tr><th>Income Source / Head</th><th>Category</th><th class="text-right">Count</th><th class="text-right">Amount</th></tr></thead>
          <tbody>
            <tr><td>Student Fee Collection</td><td>Fees Module</td><td class="text-right">${esc(data.feeCollection.receiptCount)}</td><td class="text-right">${esc(money(data.feeCollection.total))}</td></tr>
            <tr><td>Library Fines Collected</td><td>Library Module</td><td class="text-right">${esc(data.libraryFines.count)}</td><td class="text-right">${esc(money(data.libraryFines.total))}</td></tr>
            ${(data.headWise || []).map((r: any) => `<tr><td>${esc(r.headName)}</td><td>${esc(r.category || "—")}</td><td class="text-right">${esc(r.count)}</td><td class="text-right">${esc(money(r.amount))}</td></tr>`).join("")}
          </tbody>
          <tfoot><tr class="font-bold"><td colspan="3">TOTAL REALIZED INCOME</td><td class="text-right">${esc(money(data.grandTotal))}</td></tr></tfoot></table>`;
      case "expense-statement":
        return `
          <table><thead><tr><th>Expense Source / Head</th><th>Category</th><th class="text-right">Count</th><th class="text-right">Amount</th></tr></thead>
          <tbody>
            <tr><td>HR Staff Payroll (Paid)</td><td>HR Module</td><td class="text-right">${esc(data.staffPayroll.paidCount)}</td><td class="text-right">${esc(money(data.staffPayroll.paid))}</td></tr>
            <tr><td>Teacher Salaries (Paid)</td><td>Teachers Module</td><td class="text-right">${esc(data.teacherSalary.paidCount)}</td><td class="text-right">${esc(money(data.teacherSalary.paid))}</td></tr>
            <tr><td>ERP Subscription (Paid)</td><td>Platform</td><td class="text-right">${esc(data.subscription.paidCount)}</td><td class="text-right">${esc(money(data.subscription.paid))}</td></tr>
            ${(data.headWise || []).map((r: any) => `<tr><td>${esc(r.headName)}</td><td>${esc(r.category || "—")}</td><td class="text-right">${esc(r.count)}</td><td class="text-right">${esc(money(r.amount))}</td></tr>`).join("")}
          </tbody>
          <tfoot><tr class="font-bold"><td colspan="3">TOTAL REALIZED EXPENSE</td><td class="text-right">${esc(money(data.grandTotal))}</td></tr></tfoot></table>`;
      case "combined-ledger":
        return `
          <p style="font-size:10pt;margin-bottom:6px;">Opening: <b>${esc(money(data.openingBalance))}</b> | Income: <b>${esc(money(data.totalIncome))}</b> | Expense: <b>${esc(money(data.totalExpense))}</b> | Closing: <b>${esc(money(data.closingBalance))}</b></p>
          <table><thead><tr><th>Date</th><th>Voucher</th><th>Source</th><th>Particulars</th><th class="text-right">Amount</th><th class="text-right">Balance</th></tr></thead>
          <tbody>${(data.entries || []).map((e: any) => `<tr><td>${esc(fmtDate(e.date))}</td><td>${esc(e.voucherNo)}</td><td>${esc(e.source)}</td><td>${esc(e.particulars)}</td><td class="text-right">${e.type === "EXPENSE" ? "- " : "+ "}${esc(money(e.amount))}</td><td class="text-right">${esc(money(e.balance))}</td></tr>`).join("")}</tbody></table>`;
      case "cash-bank-book":
        return `
          <table><thead><tr><th>Book</th><th class="text-right">Opening</th><th class="text-right">Inflow</th><th class="text-right">Outflow</th><th class="text-right">Closing</th></tr></thead>
          <tbody>
            <tr><td>Cash in Hand</td><td class="text-right">${esc(money(data.cash.opening))}</td><td class="text-right">${esc(money(data.cash.inflow))}</td><td class="text-right">${esc(money(data.cash.outflow))}</td><td class="text-right">${esc(money(data.cash.closing))}</td></tr>
            <tr><td>Bank &amp; Digital</td><td class="text-right">${esc(money(data.bank.opening))}</td><td class="text-right">${esc(money(data.bank.inflow))}</td><td class="text-right">${esc(money(data.bank.outflow))}</td><td class="text-right">${esc(money(data.bank.closing))}</td></tr>
          </tbody></table>`;
      case "trial-balance":
        return `
          <table><thead><tr><th>Account</th><th>Category</th><th class="text-right">Debit</th><th class="text-right">Credit</th></tr></thead>
          <tbody>${(data.rows || []).map((r: any) => `<tr><td>${esc(r.account)}</td><td>${esc(r.category || "—")}</td><td class="text-right">${r.debit ? esc(money(r.debit)) : "—"}</td><td class="text-right">${r.credit ? esc(money(r.credit)) : "—"}</td></tr>`).join("")}</tbody>
          <tfoot><tr class="font-bold"><td colspan="2">TOTAL</td><td class="text-right">${esc(money(data.totalDebit))}</td><td class="text-right">${esc(money(data.totalCredit))}</td></tr></tfoot></table>`;
      case "dues-aging":
        return `
          <table><thead><tr><th>Bucket</th><th class="text-right">Installments</th><th class="text-right">Amount</th></tr></thead>
          <tbody>${(data.agingBuckets || []).map((b: any) => `<tr><td>${esc(b.label)}</td><td class="text-right">${esc(b.count)}</td><td class="text-right">${esc(money(b.amount))}</td></tr>`).join("")}</tbody></table>`;
      case "payroll-summary":
        return `
          <table><thead><tr><th>Category</th><th class="text-right">Basic</th><th class="text-right">Paid</th><th class="text-right">Pending</th></tr></thead>
          <tbody>
            <tr><td>Staff Payroll</td><td class="text-right">${esc(money(data.staff.basic))}</td><td class="text-right">${esc(money(data.staff.paid))}</td><td class="text-right">${esc(money(data.staff.pending))}</td></tr>
            <tr><td>Teacher Salaries</td><td class="text-right">${esc(money(data.teacher.basic))}</td><td class="text-right">${esc(money(data.teacher.paid))}</td><td class="text-right">${esc(money(data.teacher.pending))}</td></tr>
          </tbody></table>`;
      case "inventory-valuation":
        return `
          <p style="font-size:10pt;margin-bottom:6px;">Stock Total: <b>${esc(money(data.stockTotalValue))}</b> | Assets Total: <b>${esc(money(data.assetTotalValue))}</b> | Grand Total: <b>${esc(money(data.grandTotal))}</b></p>
          <table><thead><tr><th>Item</th><th>SKU</th><th class="text-right">Qty</th><th class="text-right">Value</th></tr></thead>
          <tbody>${(data.stockItems || []).map((s: any) => `<tr><td>${esc(s.name)}</td><td>${esc(s.sku || "—")}</td><td class="text-right">${esc(s.currentStock)}</td><td class="text-right">${esc(money(s.value))}</td></tr>`).join("")}</tbody></table>`;
      default:
        return "";
    }
  };

  const brand = getTenantBrand();
  const reportSubtitle = [
    data?.academicYearName ? `Academic Year: ${data.academicYearName}` : "",
    current.needsDates && (fromDate || toDate) ? `Period: ${fromDate || "Beginning"} to ${toDate || "Date"}` : "",
  ].filter(Boolean).join(" | ");

  const handlePrint = async () => {
    if (!data) return toast.error("Load the report first");
    await printFinanceDocument(current.name, buildEscapedPrintBody(), {
      subtitle: reportSubtitle || undefined,
      orientation: selected === "combined-ledger" ? "landscape" : "portrait",
    });
  };

  return (
    <div className="p-4 md:p-6 space-y-5 max-w-[1500px] mx-auto">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Finance Reports</h1>
        <p className="text-sm text-slate-500">Printable statements, PDF downloads, and Excel exports pulling live data from every ERP module.</p>
      </div>

      {/* Report Selector */}
      <div className="flex flex-wrap gap-2">
        {REPORTS.map((r) => (
          <button
            key={r.id}
            onClick={() => selectReport(r.id)}
            className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-lg text-sm font-medium border transition ${
              selected === r.id
                ? "bg-slate-900 text-white border-slate-900"
                : "bg-white text-slate-700 border-slate-200 hover:bg-slate-50"
            }`}
          >
            {r.icon} {r.name}
          </button>
        ))}
      </div>

      {/* Action Bar */}
      <div className="bg-white rounded-xl shadow-sm border border-slate-200 p-4 flex flex-wrap items-end gap-3">
        {current.needsDates && (
          <>
            <div>
              <label className="block text-[11px] font-semibold text-slate-500 mb-1">From Date</label>
              <input type="date" value={fromDate} onChange={(e) => setFromDate(e.target.value)} className="border border-slate-200 rounded-lg px-3 py-2 text-sm" />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-500 mb-1">To Date</label>
              <input type="date" value={toDate} onChange={(e) => setToDate(e.target.value)} className="border border-slate-200 rounded-lg px-3 py-2 text-sm" />
            </div>
          </>
        )}
        <button onClick={() => fetchReport(selected)} className="inline-flex items-center gap-1.5 bg-indigo-600 text-white px-4 py-2 rounded-lg text-sm font-medium hover:bg-indigo-700">
          <FileText size={15} /> Refresh
        </button>
        <button onClick={handlePrint} className="inline-flex items-center gap-1.5 bg-slate-800 text-white px-4 py-2 rounded-lg text-sm font-medium hover:bg-slate-900">
          <Printer size={15} /> Print
        </button>
        <button onClick={downloadPdf} className="inline-flex items-center gap-1.5 border border-slate-300 text-slate-700 px-4 py-2 rounded-lg text-sm font-medium hover:bg-slate-50">
          <Download size={15} /> PDF
        </button>
        <button onClick={exportExcel} className="inline-flex items-center gap-1.5 border border-emerald-300 bg-emerald-50 text-emerald-700 px-4 py-2 rounded-lg text-sm font-medium hover:bg-emerald-100">
          <FileSpreadsheet size={15} /> Excel
        </button>
      </div>

      {/* Report Body — Branded Tenant Header + Safe React JSX + YNSOFTWARE Footer */}
      <div className="bg-white rounded-xl shadow-sm border border-slate-200 p-5 overflow-x-auto">
        {data && (
          <div className="flex items-start justify-between gap-4 border-b-2 border-slate-900 pb-3 mb-4">
            <div className="w-14 shrink-0">
              {brand.logoUrl ? (
                <img src={brand.logoUrl} alt="" className="w-14 h-14 object-contain rounded" />
              ) : (
                <div className="w-14 h-14 rounded-lg bg-slate-800 text-white font-bold text-xl flex items-center justify-center">
                  {brand.name.charAt(0).toUpperCase()}
                </div>
              )}
            </div>
            <div className="flex-1 text-center">
              <h2 className="text-lg font-extrabold uppercase tracking-wide text-slate-900">{brand.name}</h2>
              {brand.address && <p className="text-xs text-slate-600">{brand.address}</p>}
              {(brand.affiliationNo || brand.phone || brand.email) && (
                <p className="text-[11px] text-slate-500">
                  {[brand.affiliationNo ? `Affiliation No: ${brand.affiliationNo}` : "", brand.phone ? `Ph: ${brand.phone}` : "", brand.email].filter(Boolean).join(" | ")}
                </p>
              )}
              <p className="text-sm font-bold uppercase tracking-wider text-slate-900 underline mt-1">{current.name}</p>
              {reportSubtitle && <p className="text-[11px] text-slate-500 mt-0.5">{reportSubtitle}</p>}
            </div>
            <div className="w-32 shrink-0 text-right text-[11px] text-slate-500">
              <div><b>Printed by:</b> {brand.printedBy}</div>
              <div><b>Date:</b> {new Date().toLocaleDateString("en-IN")}</div>
            </div>
          </div>
        )}
        {loading ? (
          <div className="text-center py-12 text-slate-400">Loading {current.name}…</div>
        ) : !data ? (
          <div className="text-center py-12 text-slate-400">No data loaded yet.</div>
        ) : selected === "income-statement" ? (
          <table className="w-full text-sm">
            <thead className="bg-slate-50 text-slate-600 text-xs uppercase">
              <tr>
                <th className="text-left px-4 py-3">Income Source / Head</th>
                <th className="text-left px-4 py-3">Category</th>
                <th className="text-right px-4 py-3">Count</th>
                <th className="text-right px-4 py-3">Amount</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              <tr>
                <td className="px-4 py-3 font-medium">Student Fee Collection</td>
                <td className="px-4 py-3 text-slate-500">Fees Module</td>
                <td className="px-4 py-3 text-right">{data.feeCollection.receiptCount}</td>
                <td className="px-4 py-3 text-right font-semibold tabular-nums">{money(data.feeCollection.total)}</td>
              </tr>
              <tr>
                <td className="px-4 py-3 font-medium">Library Fines Collected</td>
                <td className="px-4 py-3 text-slate-500">Library Module</td>
                <td className="px-4 py-3 text-right">{data.libraryFines.count}</td>
                <td className="px-4 py-3 text-right font-semibold tabular-nums">{money(data.libraryFines.total)}</td>
              </tr>
              {(data.headWise || []).map((r: any) => (
                <tr key={r.headId}>
                  <td className="px-4 py-3">{r.headName}</td>
                  <td className="px-4 py-3 text-slate-500">{r.category || "—"}</td>
                  <td className="px-4 py-3 text-right">{r.count}</td>
                  <td className="px-4 py-3 text-right tabular-nums">{money(r.amount)}</td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr className="bg-emerald-50 font-bold text-emerald-900">
                <td colSpan={3} className="px-4 py-3">TOTAL REALIZED INCOME</td>
                <td className="px-4 py-3 text-right tabular-nums">{money(data.grandTotal)}</td>
              </tr>
            </tfoot>
          </table>
        ) : selected === "expense-statement" ? (
          <div className="space-y-3">
            <table className="w-full text-sm">
              <thead className="bg-slate-50 text-slate-600 text-xs uppercase">
                <tr>
                  <th className="text-left px-4 py-3">Expense Source / Head</th>
                  <th className="text-left px-4 py-3">Category</th>
                  <th className="text-right px-4 py-3">Count</th>
                  <th className="text-right px-4 py-3">Amount</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                <tr>
                  <td className="px-4 py-3 font-medium">HR Staff Payroll (Paid)</td>
                  <td className="px-4 py-3 text-slate-500">HR Module</td>
                  <td className="px-4 py-3 text-right">{data.staffPayroll.paidCount}</td>
                  <td className="px-4 py-3 text-right font-semibold tabular-nums">{money(data.staffPayroll.paid)}</td>
                </tr>
                <tr>
                  <td className="px-4 py-3 font-medium">Teacher Salaries (Paid)</td>
                  <td className="px-4 py-3 text-slate-500">Teachers Module</td>
                  <td className="px-4 py-3 text-right">{data.teacherSalary.paidCount}</td>
                  <td className="px-4 py-3 text-right font-semibold tabular-nums">{money(data.teacherSalary.paid)}</td>
                </tr>
                <tr>
                  <td className="px-4 py-3 font-medium">ERP SaaS Subscription (Paid)</td>
                  <td className="px-4 py-3 text-slate-500">Platform</td>
                  <td className="px-4 py-3 text-right">{data.subscription.paidCount}</td>
                  <td className="px-4 py-3 text-right font-semibold tabular-nums">{money(data.subscription.paid)}</td>
                </tr>
                {(data.headWise || []).map((r: any) => (
                  <tr key={r.headId}>
                    <td className="px-4 py-3">{r.headName}</td>
                    <td className="px-4 py-3 text-slate-500">{r.category || "—"}</td>
                    <td className="px-4 py-3 text-right">{r.count}</td>
                    <td className="px-4 py-3 text-right tabular-nums">{money(r.amount)}</td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr className="bg-rose-50 font-bold text-rose-900">
                  <td colSpan={3} className="px-4 py-3">TOTAL REALIZED EXPENSE</td>
                  <td className="px-4 py-3 text-right tabular-nums">{money(data.grandTotal)}</td>
                </tr>
              </tfoot>
            </table>
            {data.pendingLiabilitiesTotal > 0 && (
              <div className="p-3 rounded-lg bg-amber-50 border border-amber-200 text-xs text-amber-900">
                <b>Memo — Unpaid Payroll Liabilities:</b> {money(data.pendingLiabilitiesTotal)} (Staff: {money(data.staffPayroll.pending)} · Teachers: {money(data.teacherSalary.pending)})
              </div>
            )}
          </div>
        ) : selected === "combined-ledger" ? (
          <div className="space-y-3">
            <div className="flex flex-wrap gap-4 text-xs font-semibold text-slate-700">
              <span>Opening: {money(data.openingBalance)}</span>
              <span className="text-emerald-700">Income: +{money(data.totalIncome)}</span>
              <span className="text-rose-700">Expense: -{money(data.totalExpense)}</span>
              <span className="text-indigo-700">Closing: {money(data.closingBalance)}</span>
            </div>
            <table className="w-full text-sm">
              <thead className="bg-slate-50 text-slate-600 text-xs uppercase">
                <tr>
                  <th className="text-left px-3 py-2.5">Date</th>
                  <th className="text-left px-3 py-2.5">Voucher</th>
                  <th className="text-left px-3 py-2.5">Source</th>
                  <th className="text-left px-3 py-2.5">Particulars</th>
                  <th className="text-right px-3 py-2.5">Amount</th>
                  <th className="text-right px-3 py-2.5">Balance</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {(data.entries || []).map((e: any) => (
                  <tr key={e.id}>
                    <td className="px-3 py-2 whitespace-nowrap text-slate-600">{fmtDate(e.date)}</td>
                    <td className="px-3 py-2 font-mono text-xs">{e.voucherNo}</td>
                    <td className="px-3 py-2 text-xs text-slate-500">{e.source}</td>
                    <td className="px-3 py-2">{e.particulars}</td>
                    <td className={`px-3 py-2 text-right font-semibold tabular-nums ${e.type === "INCOME" ? "text-emerald-600" : "text-rose-600"}`}>
                      {e.type === "EXPENSE" ? "- " : "+ "}{money(e.amount)}
                    </td>
                    <td className="px-3 py-2 text-right tabular-nums">{money(e.balance)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : selected === "cash-bank-book" ? (
          <div className="space-y-5">
            <table className="w-full text-sm">
              <thead className="bg-slate-50 text-slate-600 text-xs uppercase">
                <tr>
                  <th className="text-left px-4 py-3">Book</th>
                  <th className="text-right px-4 py-3">Opening</th>
                  <th className="text-right px-4 py-3">Inflow</th>
                  <th className="text-right px-4 py-3">Outflow</th>
                  <th className="text-right px-4 py-3">Closing</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                <tr>
                  <td className="px-4 py-3 font-medium">Cash in Hand</td>
                  <td className="px-4 py-3 text-right tabular-nums">{money(data.cash.opening)}</td>
                  <td className="px-4 py-3 text-right tabular-nums text-emerald-600">+{money(data.cash.inflow)}</td>
                  <td className="px-4 py-3 text-right tabular-nums text-rose-600">-{money(data.cash.outflow)}</td>
                  <td className="px-4 py-3 text-right tabular-nums font-bold">{money(data.cash.closing)}</td>
                </tr>
                <tr>
                  <td className="px-4 py-3 font-medium">Bank & Digital</td>
                  <td className="px-4 py-3 text-right tabular-nums">{money(data.bank.opening)}</td>
                  <td className="px-4 py-3 text-right tabular-nums text-emerald-600">+{money(data.bank.inflow)}</td>
                  <td className="px-4 py-3 text-right tabular-nums text-rose-600">-{money(data.bank.outflow)}</td>
                  <td className="px-4 py-3 text-right tabular-nums font-bold">{money(data.bank.closing)}</td>
                </tr>
              </tbody>
              <tfoot>
                <tr className="bg-indigo-50 font-bold text-indigo-900">
                  <td className="px-4 py-3">TOTAL LIQUIDITY</td>
                  <td className="px-4 py-3 text-right tabular-nums">{money(data.cash.opening + data.bank.opening)}</td>
                  <td className="px-4 py-3 text-right tabular-nums">{money(data.cash.inflow + data.bank.inflow)}</td>
                  <td className="px-4 py-3 text-right tabular-nums">{money(data.cash.outflow + data.bank.outflow)}</td>
                  <td className="px-4 py-3 text-right tabular-nums">{money(data.totalLiquidity)}</td>
                </tr>
              </tfoot>
            </table>
            <div>
              <h3 className="text-sm font-bold text-slate-900 mb-2">By Payment Mode</h3>
              <table className="w-full text-sm">
                <thead className="bg-slate-50 text-slate-600 text-xs uppercase">
                  <tr>
                    <th className="text-left px-4 py-2.5">Mode</th>
                    <th className="text-right px-4 py-2.5">Inflow</th>
                    <th className="text-right px-4 py-2.5">Outflow</th>
                    <th className="text-right px-4 py-2.5">Count</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {(data.byMode || []).map((m: any) => (
                    <tr key={m.mode}>
                      <td className="px-4 py-2.5 font-medium">{m.mode}</td>
                      <td className="px-4 py-2.5 text-right tabular-nums text-emerald-600">{money(m.inflow)}</td>
                      <td className="px-4 py-2.5 text-right tabular-nums text-rose-600">{money(m.outflow)}</td>
                      <td className="px-4 py-2.5 text-right">{m.count}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        ) : selected === "trial-balance" ? (
          <div className="space-y-4">
            <table className="w-full text-sm">
              <thead className="bg-slate-50 text-slate-600 text-xs uppercase">
                <tr>
                  <th className="text-left px-4 py-3">Account</th>
                  <th className="text-left px-4 py-3">Category</th>
                  <th className="text-right px-4 py-3">Debit</th>
                  <th className="text-right px-4 py-3">Credit</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {(data.rows || []).map((r: any, idx: number) => (
                  <tr key={idx}>
                    <td className="px-4 py-2.5 font-medium">{r.account}</td>
                    <td className="px-4 py-2.5 text-slate-500">{r.category || "—"}</td>
                    <td className="px-4 py-2.5 text-right tabular-nums text-rose-700">{r.debit ? money(r.debit) : "—"}</td>
                    <td className="px-4 py-2.5 text-right tabular-nums text-emerald-700">{r.credit ? money(r.credit) : "—"}</td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr className="bg-slate-100 font-bold">
                  <td colSpan={2} className="px-4 py-3">TOTAL</td>
                  <td className="px-4 py-3 text-right tabular-nums">{money(data.totalDebit)}</td>
                  <td className="px-4 py-3 text-right tabular-nums">{money(data.totalCredit)}</td>
                </tr>
              </tfoot>
            </table>
            <div className={`text-sm font-bold ${data.netSurplusOrDeficit >= 0 ? "text-emerald-700" : "text-rose-700"}`}>
              Net {data.netSurplusOrDeficit >= 0 ? "Surplus" : "Deficit"}: {money(Math.abs(data.netSurplusOrDeficit))}
            </div>
            {data.memo && (
              <div className="grid grid-cols-2 md:grid-cols-4 gap-3 text-xs pt-2 border-t border-slate-100">
                <div className="p-3 rounded-lg bg-slate-50">Closing Cash: <b>{money(data.memo.closingCash)}</b></div>
                <div className="p-3 rounded-lg bg-slate-50">Closing Bank: <b>{money(data.memo.closingBank)}</b></div>
                <div className="p-3 rounded-lg bg-amber-50">Fee + Lib Receivables: <b>{money(data.memo.receivablesFeeDues + data.memo.receivablesLibraryFines)}</b></div>
                <div className="p-3 rounded-lg bg-rose-50">Payroll Payables: <b>{money(data.memo.payablesPendingPayroll)}</b></div>
              </div>
            )}
          </div>
        ) : selected === "dues-aging" ? (
          <div className="space-y-5">
            <table className="w-full text-sm">
              <thead className="bg-slate-50 text-slate-600 text-xs uppercase">
                <tr>
                  <th className="text-left px-4 py-2.5">Aging Bucket</th>
                  <th className="text-right px-4 py-2.5">Installments</th>
                  <th className="text-right px-4 py-2.5">Amount Due</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {(data.agingBuckets || []).map((b: any) => (
                  <tr key={b.label}>
                    <td className="px-4 py-2.5 font-medium">{b.label}</td>
                    <td className="px-4 py-2.5 text-right">{b.count}</td>
                    <td className="px-4 py-2.5 text-right font-semibold tabular-nums">{money(b.amount)}</td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr className="bg-amber-50 font-bold text-amber-900">
                  <td className="px-4 py-3">TOTAL RECEIVABLE DUES</td>
                  <td className="px-4 py-3 text-right">{data.summary.defaulterCount} students</td>
                  <td className="px-4 py-3 text-right tabular-nums">{money(data.summary.totalBalance)}</td>
                </tr>
              </tfoot>
            </table>
            <table className="w-full text-sm">
              <thead className="bg-slate-50 text-slate-600 text-xs uppercase">
                <tr>
                  <th className="text-left px-4 py-2.5">Student</th>
                  <th className="text-left px-4 py-2.5">Adm No</th>
                  <th className="text-left px-4 py-2.5">Class</th>
                  <th className="text-right px-4 py-2.5">Overdue Days</th>
                  <th className="text-right px-4 py-2.5">Due</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {(data.topDefaulters || []).map((s: any, idx: number) => (
                  <tr key={idx}>
                    <td className="px-4 py-2.5 font-medium">{s.studentName}</td>
                    <td className="px-4 py-2.5">{s.admissionNo}</td>
                    <td className="px-4 py-2.5">{s.className}</td>
                    <td className="px-4 py-2.5 text-right">{s.maxDaysOverdue || "—"}</td>
                    <td className="px-4 py-2.5 text-right font-bold text-amber-700 tabular-nums">{money(s.totalDue)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : selected === "payroll-summary" ? (
          <table className="w-full text-sm">
            <thead className="bg-slate-50 text-slate-600 text-xs uppercase">
              <tr>
                <th className="text-left px-4 py-3">Category</th>
                <th className="text-right px-4 py-3">Basic</th>
                <th className="text-right px-4 py-3">Allowances</th>
                <th className="text-right px-4 py-3">Deductions</th>
                <th className="text-right px-4 py-3">Paid</th>
                <th className="text-right px-4 py-3">Pending</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              <tr>
                <td className="px-4 py-3 font-medium">HR Staff Payroll</td>
                <td className="px-4 py-3 text-right tabular-nums">{money(data.staff.basic)}</td>
                <td className="px-4 py-3 text-right tabular-nums">{money(data.staff.allowances)}</td>
                <td className="px-4 py-3 text-right tabular-nums">{money(data.staff.deductions)}</td>
                <td className="px-4 py-3 text-right tabular-nums text-emerald-700 font-semibold">{money(data.staff.paid)}</td>
                <td className="px-4 py-3 text-right tabular-nums text-amber-700 font-semibold">{money(data.staff.pending)}</td>
              </tr>
              <tr>
                <td className="px-4 py-3 font-medium">Teacher Salaries</td>
                <td className="px-4 py-3 text-right tabular-nums">{money(data.teacher.basic)}</td>
                <td className="px-4 py-3 text-right tabular-nums">{money(data.teacher.allowances)}</td>
                <td className="px-4 py-3 text-right tabular-nums">{money(data.teacher.deductions)}</td>
                <td className="px-4 py-3 text-right tabular-nums text-emerald-700 font-semibold">{money(data.teacher.paid)}</td>
                <td className="px-4 py-3 text-right tabular-nums text-amber-700 font-semibold">{money(data.teacher.pending)}</td>
              </tr>
            </tbody>
            <tfoot>
              <tr className="bg-indigo-50 font-bold text-indigo-900">
                <td className="px-4 py-3">COMBINED</td>
                <td className="px-4 py-3 text-right tabular-nums">{money(data.combined.basic)}</td>
                <td className="px-4 py-3 text-right tabular-nums">{money(data.combined.allowances)}</td>
                <td className="px-4 py-3 text-right tabular-nums">{money(data.combined.deductions)}</td>
                <td className="px-4 py-3 text-right tabular-nums">{money(data.combined.paid)}</td>
                <td className="px-4 py-3 text-right tabular-nums">{money(data.combined.pending)}</td>
              </tr>
            </tfoot>
          </table>
        ) : (
          <div className="space-y-5">
            <div className="text-sm font-bold text-slate-900">
              Grand Total Valuation: {money(data.grandTotal)} (Stock: {money(data.stockTotalValue)} · Assets: {money(data.assetTotalValue)})
            </div>
            <table className="w-full text-sm">
              <thead className="bg-slate-50 text-slate-600 text-xs uppercase">
                <tr>
                  <th className="text-left px-4 py-2.5">Stock Item</th>
                  <th className="text-left px-4 py-2.5">SKU</th>
                  <th className="text-right px-4 py-2.5">Qty</th>
                  <th className="text-right px-4 py-2.5">Cost/Unit</th>
                  <th className="text-right px-4 py-2.5">Value</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {(data.stockItems || []).map((s: any) => (
                  <tr key={s.id}>
                    <td className="px-4 py-2.5 font-medium">{s.name}</td>
                    <td className="px-4 py-2.5 font-mono text-xs">{s.sku || "—"}</td>
                    <td className="px-4 py-2.5 text-right">{s.currentStock}</td>
                    <td className="px-4 py-2.5 text-right tabular-nums">{money(s.costPrice)}</td>
                    <td className="px-4 py-2.5 text-right font-semibold tabular-nums">{money(s.value)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <table className="w-full text-sm">
              <thead className="bg-slate-50 text-slate-600 text-xs uppercase">
                <tr>
                  <th className="text-left px-4 py-2.5">Fixed Asset</th>
                  <th className="text-left px-4 py-2.5">Category</th>
                  <th className="text-left px-4 py-2.5">Condition</th>
                  <th className="text-right px-4 py-2.5">Purchase Price</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {(data.assets || []).map((a: any) => (
                  <tr key={a.id}>
                    <td className="px-4 py-2.5 font-medium">{a.name}</td>
                    <td className="px-4 py-2.5">{a.category}</td>
                    <td className="px-4 py-2.5">{a.condition}</td>
                    <td className="px-4 py-2.5 text-right font-semibold tabular-nums">{money(a.purchasePrice)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {data && (
          <div className="mt-6 pt-3 border-t border-slate-200 flex items-center justify-center gap-2 text-xs text-slate-500">
            <img src={brand.devLogoUrl} alt="" className="w-4 h-4 object-contain" />
            <span><strong>© {new Date().getFullYear()} YNSOFTWARE</strong>, All rights reserved.</span>
          </div>
        )}
      </div>
    </div>
  );
};

export default FinanceReportsPage;
