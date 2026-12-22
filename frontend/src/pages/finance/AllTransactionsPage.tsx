import React, { useEffect, useState } from "react";
import axios from "axios";
import toast from "react-hot-toast";
import { Link, useSearchParams } from "react-router-dom";
import {
  Search,
  Download,
  Printer,
  ChevronLeft,
  ChevronRight,
  ArrowUpDown,
  Filter,
  ExternalLink,
} from "lucide-react";
import { money, fmtDate, escapeHtml, MODES, SOURCE_META, exportRowsToExcel, safeApiError, printFinanceDocument } from "./financeFormat";

const SOURCES = [
  { key: "ALL", label: "All Sources" },
  { key: "FEES", label: "Fees Collection" },
  { key: "LIBRARY", label: "Library Fines" },
  { key: "FINANCE_INCOME", label: "Manual Income" },
  { key: "FINANCE_EXPENSE", label: "Manual Expense" },
  { key: "STAFF_PAYROLL", label: "HR Staff Payroll" },
  { key: "TEACHER_SALARY", label: "Teacher Salaries" },
  { key: "SUBSCRIPTION", label: "ERP Subscription" },
];

const AllTransactionsPage: React.FC = () => {
  const [searchParams] = useSearchParams();
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState(1);
  const [type, setType] = useState(searchParams.get("type") || "ALL");
  const [source, setSource] = useState(searchParams.get("source") || "ALL");
  const [mode, setMode] = useState("ALL");
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");
  const [search, setSearch] = useState("");
  const [sort, setSort] = useState<"desc" | "asc">("desc");

  const fetchLedger = async (p = page) => {
    try {
      setLoading(true);
      const res = await axios.get("/api/finance/reports/combined-ledger", {
        params: {
          page: p,
          limit: 50,
          sort,
          ...(type !== "ALL" ? { type } : {}),
          ...(source !== "ALL" ? { source } : {}),
          ...(mode !== "ALL" ? { mode } : {}),
          ...(fromDate ? { fromDate } : {}),
          ...(toDate ? { toDate } : {}),
          ...(search.trim() ? { search: search.trim() } : {}),
        },
      });
      setData(res.data.data);
    } catch (err: any) {
      toast.error(safeApiError(err, "Failed to load unified ERP ledger"));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchLedger(page);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [page, type, source, mode, sort]);

  const applyFilters = () => {
    if (page === 1) fetchLedger(1);
    else setPage(1);
  };

  const resetFilters = () => {
    setType("ALL");
    setSource("ALL");
    setMode("ALL");
    setFromDate("");
    setToDate("");
    setSearch("");
    setPage(1);
    setTimeout(() => fetchLedger(1), 0);
  };

  const handleExport = async () => {
    try {
      const res = await axios.get("/api/finance/reports/combined-ledger", {
        params: {
          page: 1,
          limit: 1000,
          sort,
          ...(type !== "ALL" ? { type } : {}),
          ...(source !== "ALL" ? { source } : {}),
          ...(mode !== "ALL" ? { mode } : {}),
          ...(fromDate ? { fromDate } : {}),
          ...(toDate ? { toDate } : {}),
          ...(search.trim() ? { search: search.trim() } : {}),
        },
      });
      const rows = (res.data.data?.entries || []).map((e: any) => ({
        Date: fmtDate(e.date),
        Voucher: e.voucherNo,
        Type: e.type,
        Source: e.source,
        Particulars: e.particulars,
        Mode: e.mode,
        Reference: e.referenceNo || "",
        Amount: e.type === "EXPENSE" ? -e.amount : e.amount,
        RunningBalance: e.balance,
      }));
      exportRowsToExcel(rows, "erp-unified-ledger.xlsx", "Unified Ledger");
      toast.success(`Exported ${rows.length} transactions`);
    } catch (err: any) {
      toast.error(safeApiError(err, "Export failed"));
    }
  };

  const handlePrint = async () => {
    const entries = data?.entries || [];
    const subtitleParts = [
      data?.academicYearName ? `Academic Year: ${data.academicYearName}` : "",
      fromDate || toDate ? `Period: ${fromDate || "Beginning"} to ${toDate || "Date"}` : "",
    ].filter(Boolean);
    const html = `
      <p style="font-size:10pt;margin-bottom:6px;">Opening Balance: <b>${escapeHtml(money(data?.openingBalance))}</b> &nbsp;|&nbsp;
      Income: <b>${escapeHtml(money(data?.totalIncome))}</b> &nbsp;|&nbsp;
      Expense: <b>${escapeHtml(money(data?.totalExpense))}</b> &nbsp;|&nbsp;
      Closing: <b>${escapeHtml(money(data?.closingBalance))}</b></p>
      <table>
        <thead><tr><th>Date</th><th>Voucher</th><th>Source</th><th>Particulars</th><th>Mode</th><th class="text-right">Amount</th><th class="text-right">Balance</th></tr></thead>
        <tbody>
          ${entries.map((e: any) => `
            <tr>
              <td>${escapeHtml(fmtDate(e.date))}</td>
              <td>${escapeHtml(e.voucherNo)}</td>
              <td>${escapeHtml(SOURCE_META[e.sourceKey]?.label || e.source)}</td>
              <td>${escapeHtml(e.particulars)}</td>
              <td>${escapeHtml(e.mode)}</td>
              <td class="text-right">${e.type === "EXPENSE" ? "- " : "+ "}${escapeHtml(money(e.amount))}</td>
              <td class="text-right">${escapeHtml(money(e.balance))}</td>
            </tr>`).join("")}
        </tbody>
      </table>`;
    await printFinanceDocument("Unified ERP General Ledger", html, {
      subtitle: subtitleParts.join(" | ") || undefined,
      orientation: "landscape",
    });
  };

  return (
    <div className="p-4 md:p-6 space-y-5 max-w-[1600px] mx-auto">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Unified ERP Transactions Ledger</h1>
          <p className="text-sm text-slate-500">
            Every realized money movement from Fees, Library, HR Payroll, Teacher Salaries, ERP Subscription & Manual Vouchers.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={() => setSort((s) => (s === "desc" ? "asc" : "desc"))}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 bg-white text-sm font-medium text-slate-700 hover:bg-slate-50"
          >
            <ArrowUpDown size={15} /> {sort === "desc" ? "Newest First" : "Oldest First"}
          </button>
          <button
            onClick={handleExport}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-emerald-200 bg-emerald-50 text-sm font-medium text-emerald-700 hover:bg-emerald-100"
          >
            <Download size={15} /> Excel
          </button>
          <button
            onClick={handlePrint}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-slate-900 text-white text-sm font-medium hover:bg-slate-800"
          >
            <Printer size={15} /> Print
          </button>
        </div>
      </div>

      {/* Summary Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
        <div className="bg-white rounded-xl border border-slate-200 p-4">
          <div className="text-xs text-slate-500 font-medium">Opening Balance</div>
          <div className="text-lg font-bold text-slate-800 tabular-nums mt-1">{money(data?.openingBalance)}</div>
        </div>
        <div className="bg-emerald-50/70 rounded-xl border border-emerald-200 p-4">
          <div className="text-xs text-emerald-700 font-medium">Filtered Income</div>
          <div className="text-lg font-bold text-emerald-800 tabular-nums mt-1">+{money(data?.totalIncome)}</div>
        </div>
        <div className="bg-rose-50/70 rounded-xl border border-rose-200 p-4">
          <div className="text-xs text-rose-700 font-medium">Filtered Expense</div>
          <div className="text-lg font-bold text-rose-800 tabular-nums mt-1">-{money(data?.totalExpense)}</div>
        </div>
        <div className="bg-white rounded-xl border border-slate-200 p-4">
          <div className="text-xs text-slate-500 font-medium">Net Flow</div>
          <div className={`text-lg font-bold tabular-nums mt-1 ${(data?.netFlow || 0) >= 0 ? "text-indigo-700" : "text-orange-600"}`}>
            {money(data?.netFlow)}
          </div>
        </div>
        <div className="bg-slate-900 text-white rounded-xl p-4">
          <div className="text-xs text-slate-300 font-medium">Closing Balance</div>
          <div className="text-lg font-bold tabular-nums mt-1">{money(data?.closingBalance)}</div>
        </div>
      </div>

      {/* Filters */}
      <div className="bg-white rounded-xl border border-slate-200 p-4 flex flex-wrap items-end gap-3">
        <div className="flex-1 min-w-[200px]">
          <label className="block text-[11px] font-semibold text-slate-500 mb-1">Search</label>
          <div className="relative">
            <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && applyFilters()}
              placeholder="Voucher, student, employee, ref…"
              className="w-full pl-9 pr-3 py-2 border border-slate-200 rounded-lg text-sm"
            />
          </div>
        </div>
        <div>
          <label className="block text-[11px] font-semibold text-slate-500 mb-1">Type</label>
          <select value={type} onChange={(e) => { setType(e.target.value); setPage(1); }} className="border border-slate-200 rounded-lg px-3 py-2 text-sm">
            <option value="ALL">All</option>
            <option value="INCOME">Income (+)</option>
            <option value="EXPENSE">Expense (-)</option>
          </select>
        </div>
        <div>
          <label className="block text-[11px] font-semibold text-slate-500 mb-1">ERP Source</label>
          <select value={source} onChange={(e) => { setSource(e.target.value); setPage(1); }} className="border border-slate-200 rounded-lg px-3 py-2 text-sm">
            {SOURCES.map((s) => <option key={s.key} value={s.key}>{s.label}</option>)}
          </select>
        </div>
        <div>
          <label className="block text-[11px] font-semibold text-slate-500 mb-1">Mode</label>
          <select value={mode} onChange={(e) => { setMode(e.target.value); setPage(1); }} className="border border-slate-200 rounded-lg px-3 py-2 text-sm">
            <option value="ALL">All Modes</option>
            {MODES.map((m) => <option key={m} value={m}>{m}</option>)}
          </select>
        </div>
        <div>
          <label className="block text-[11px] font-semibold text-slate-500 mb-1">From</label>
          <input type="date" value={fromDate} onChange={(e) => setFromDate(e.target.value)} className="border border-slate-200 rounded-lg px-3 py-2 text-sm" />
        </div>
        <div>
          <label className="block text-[11px] font-semibold text-slate-500 mb-1">To</label>
          <input type="date" value={toDate} onChange={(e) => setToDate(e.target.value)} className="border border-slate-200 rounded-lg px-3 py-2 text-sm" />
        </div>
        <button onClick={applyFilters} className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-indigo-600 text-white text-sm font-medium hover:bg-indigo-700">
          <Filter size={14} /> Apply
        </button>
        <button onClick={resetFilters} className="px-3 py-2 rounded-lg border border-slate-200 text-sm text-slate-600 hover:bg-slate-50">
          Reset
        </button>
      </div>

      {/* Table */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="bg-slate-50 text-slate-600 text-xs uppercase">
            <tr>
              <th className="text-left px-4 py-3">Date</th>
              <th className="text-left px-4 py-3">Voucher / Receipt</th>
              <th className="text-left px-4 py-3">Source</th>
              <th className="text-left px-4 py-3">Particulars</th>
              <th className="text-left px-4 py-3">Mode</th>
              <th className="text-right px-4 py-3">Amount</th>
              <th className="text-right px-4 py-3">Balance</th>
              <th className="text-center px-3 py-3">Open</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {loading ? (
              <tr><td colSpan={8} className="text-center py-10 text-slate-400">Loading ERP transactions…</td></tr>
            ) : (data?.entries?.length || 0) === 0 ? (
              <tr><td colSpan={8} className="text-center py-10 text-slate-400">No matching transactions found.</td></tr>
            ) : (
              data.entries.map((e: any) => {
                const meta = SOURCE_META[e.sourceKey] || { label: e.source, badge: "bg-slate-100 text-slate-700 border-slate-200" };
                return (
                  <tr key={e.id} className="hover:bg-slate-50/70">
                    <td className="px-4 py-3 whitespace-nowrap text-slate-600">{fmtDate(e.date)}</td>
                    <td className="px-4 py-3 whitespace-nowrap font-mono text-xs font-semibold text-slate-800">{e.voucherNo}</td>
                    <td className="px-4 py-3 whitespace-nowrap">
                      <span className={`inline-flex px-2 py-0.5 rounded-full text-[11px] font-semibold border ${meta.badge}`}>
                        {meta.label}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-slate-800 max-w-md">
                      <div className="truncate">{e.particulars}</div>
                      {e.referenceNo && <div className="text-[11px] text-slate-400">Ref: {e.referenceNo}</div>}
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap text-xs text-slate-600">{e.mode}</td>
                    <td className={`px-4 py-3 whitespace-nowrap text-right font-semibold tabular-nums ${e.type === "INCOME" ? "text-emerald-600" : "text-rose-600"}`}>
                      {e.type === "INCOME" ? "+" : "-"} {money(e.amount)}
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap text-right font-medium text-slate-700 tabular-nums">{money(e.balance)}</td>
                    <td className="px-3 py-3 text-center">
                      {e.linkTo && (
                        <Link to={e.linkTo} className="inline-flex text-indigo-600 hover:text-indigo-800" title="Open source module">
                          <ExternalLink size={14} />
                        </Link>
                      )}
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      {/* Pagination */}
      <div className="flex items-center justify-between text-sm text-slate-600">
        <span>
          Showing {data?.entries?.length || 0} of {data?.total || 0} transactions (Page {page} of {data?.totalPages || 1})
        </span>
        <div className="flex gap-2">
          <button
            disabled={page <= 1}
            onClick={() => setPage((p) => Math.max(1, p - 1))}
            className="p-2 border border-slate-200 rounded-lg bg-white disabled:opacity-40 hover:bg-slate-50"
          >
            <ChevronLeft size={16} />
          </button>
          <button
            disabled={page >= (data?.totalPages || 1)}
            onClick={() => setPage((p) => p + 1)}
            className="p-2 border border-slate-200 rounded-lg bg-white disabled:opacity-40 hover:bg-slate-50"
          >
            <ChevronRight size={16} />
          </button>
        </div>
      </div>
    </div>
  );
};

export default AllTransactionsPage;
