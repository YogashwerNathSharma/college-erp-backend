import React, { useEffect, useState } from "react";
import axios from "axios";
import toast from "react-hot-toast";
import { Link } from "react-router-dom";
import {
  Plus,
  X,
  Trash2,
  Pencil,
  ChevronLeft,
  ChevronRight,
  Search,
  Download,
  Printer,
  ArrowRight,
} from "lucide-react";
import { money, fmtDate, escapeHtml, MODES, exportRowsToExcel, safeApiError, printFinanceDocument } from "./financeFormat";

interface Head { id: string; name: string; category: string | null }
interface IncomeRow {
  id: string;
  voucherNo: string;
  headId: string;
  date: string;
  amount: number;
  mode: string;
  headName: string;
  receivedFrom: string | null;
  referenceNo: string | null;
  description: string | null;
}

const emptyForm = () => ({
  headId: "",
  date: new Date().toISOString().slice(0, 10),
  amount: "",
  mode: "CASH",
  receivedFrom: "",
  referenceNo: "",
  description: "",
});

const IncomeLedgerPage: React.FC = () => {
  const [rows, setRows] = useState<IncomeRow[]>([]);
  const [heads, setHeads] = useState<Head[]>([]);
  const [erpSummary, setErpSummary] = useState<{ fees: number; library: number; grand: number } | null>(null);
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [totalAmount, setTotalAmount] = useState(0);

  // Filters
  const [search, setSearch] = useState("");
  const [headFilter, setHeadFilter] = useState("");
  const [modeFilter, setModeFilter] = useState("");
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");

  // Modal
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState(emptyForm());
  const [submitting, setSubmitting] = useState(false);

  const fetchMeta = async () => {
    const [hRes, sRes] = await Promise.allSettled([
      axios.get("/api/finance/heads", { params: { type: "INCOME" } }),
      axios.get("/api/finance/reports/income-statement"),
    ]);
    if (hRes.status === "fulfilled") setHeads(hRes.value.data.data || []);
    if (sRes.status === "fulfilled") {
      const s = sRes.value.data.data;
      setErpSummary({
        fees: s?.feeCollection?.total || 0,
        library: s?.libraryFines?.total || 0,
        grand: s?.grandTotal || 0,
      });
    }
  };

  const fetchRows = async (p = page) => {
    try {
      setLoading(true);
      const res = await axios.get("/api/finance/income", {
        params: {
          page: p,
          limit: 20,
          ...(headFilter ? { headId: headFilter } : {}),
          ...(modeFilter ? { mode: modeFilter } : {}),
          ...(fromDate ? { fromDate } : {}),
          ...(toDate ? { toDate } : {}),
          ...(search.trim() ? { search: search.trim() } : {}),
        },
      });
      const d = res.data.data;
      setRows(d.items || []);
      setTotalPages(d.totalPages || 1);
      setTotalAmount(d.totalAmount || 0);
    } catch (error: any) {
      toast.error(safeApiError(error, "Failed to load income ledger"));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchMeta();
  }, []);

  useEffect(() => {
    fetchRows(page);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [page, headFilter, modeFilter]);

  const applySearch = () => {
    if (page === 1) fetchRows(1);
    else setPage(1);
  };

  const handleAdd = () => {
    setEditingId(null);
    setForm(emptyForm());
    setIsModalOpen(true);
  };

  const handleEdit = (r: IncomeRow) => {
    setEditingId(r.id);
    setForm({
      headId: r.headId,
      date: new Date(r.date).toISOString().slice(0, 10),
      amount: String(r.amount),
      mode: r.mode || "CASH",
      receivedFrom: r.receivedFrom || "",
      referenceNo: r.referenceNo || "",
      description: r.description || "",
    });
    setIsModalOpen(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.headId || !form.amount) {
      toast.error("Head and amount are required");
      return;
    }
    try {
      setSubmitting(true);
      const payload = { ...form, amount: parseFloat(form.amount) };
      if (editingId) {
        await axios.put(`/api/finance/income/${editingId}`, payload);
        toast.success("Income voucher updated");
      } else {
        await axios.post("/api/finance/income", payload);
        toast.success("Income entry recorded");
      }
      setIsModalOpen(false);
      fetchRows(editingId ? page : 1);
      if (!editingId) setPage(1);
      fetchMeta();
    } catch (error: any) {
      toast.error(safeApiError(error, "Failed to save income entry"));
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = async (id: string) => {
    if (!window.confirm("Delete this income entry?")) return;
    try {
      await axios.delete(`/api/finance/income/${id}`);
      toast.success("Deleted");
      fetchRows(page);
      fetchMeta();
    } catch (error: any) {
      toast.error(safeApiError(error, "Failed to delete"));
    }
  };

  const printVoucher = async (r: IncomeRow) => {
    const html = `
      <table style="margin-top:12px;">
        <tr><th style="text-align:left;width:35%;">Voucher No</th><td><b>${escapeHtml(r.voucherNo)}</b></td></tr>
        <tr><th style="text-align:left;">Date</th><td>${escapeHtml(fmtDate(r.date))}</td></tr>
        <tr><th style="text-align:left;">Income Head</th><td>${escapeHtml(r.headName)}</td></tr>
        <tr><th style="text-align:left;">Received From</th><td>${escapeHtml(r.receivedFrom || "—")}</td></tr>
        <tr><th style="text-align:left;">Payment Mode</th><td>${escapeHtml(r.mode)}</td></tr>
        <tr><th style="text-align:left;">Reference No</th><td>${escapeHtml(r.referenceNo || "—")}</td></tr>
        <tr><th style="text-align:left;">Description</th><td>${escapeHtml(r.description || "—")}</td></tr>
        <tr><th style="text-align:left;">Amount Received</th><td><b style="font-size:15px;">${escapeHtml(money(r.amount))}</b></td></tr>
      </table>
      <div class="signature-area">
        <div class="signature-block"><div class="signature-line"></div><div class="signature-label">Received By</div></div>
        <div class="signature-block"><div class="signature-line"></div><div class="signature-label">Authorized Signatory</div></div>
      </div>`;
    await printFinanceDocument(`Income Receipt Voucher`, html, { subtitle: `Voucher No: ${r.voucherNo}` });
  };

  const handleExport = () => {
    exportRowsToExcel(
      rows.map((r) => ({
        VoucherNo: r.voucherNo,
        Date: fmtDate(r.date),
        Head: r.headName,
        ReceivedFrom: r.receivedFrom || "",
        Mode: r.mode,
        ReferenceNo: r.referenceNo || "",
        Description: r.description || "",
        Amount: r.amount,
      })),
      "income-ledger.xlsx",
      "Income"
    );
  };

  return (
    <div className="p-4 md:p-6 space-y-5 max-w-[1500px] mx-auto">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Income Ledger</h1>
          <p className="text-sm text-slate-500">Manual income vouchers (donations, grants, rent, misc). Auto-synced with unified ERP reports.</p>
        </div>
        <div className="flex items-center gap-2">
          <button onClick={handleExport} className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 bg-white text-sm font-medium text-slate-700 hover:bg-slate-50">
            <Download size={15} /> Excel
          </button>
          <button onClick={handleAdd} className="inline-flex items-center gap-2 bg-emerald-600 text-white px-4 py-2 rounded-lg text-sm font-semibold hover:bg-emerald-700">
            <Plus size={16} /> Add Income
          </button>
        </div>
      </div>

      {/* Auto-linked ERP Income Banner */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-4">
          <div className="text-xs font-semibold text-emerald-700">Manual Income (Filtered)</div>
          <div className="text-xl font-bold text-emerald-900 tabular-nums mt-1">{money(totalAmount)}</div>
        </div>
        <Link to="/fees/receipts" className="bg-white border border-slate-200 hover:border-indigo-300 rounded-xl p-4 flex items-center justify-between">
          <div>
            <div className="text-xs text-slate-500">Fees Module (Auto-Synced)</div>
            <div className="text-lg font-bold text-slate-900 tabular-nums mt-1">{money(erpSummary?.fees)}</div>
          </div>
          <ArrowRight size={15} className="text-slate-400" />
        </Link>
        <Link to="/finance/modules?tab=library" className="bg-white border border-slate-200 hover:border-indigo-300 rounded-xl p-4 flex items-center justify-between">
          <div>
            <div className="text-xs text-slate-500">Library Fines (Auto-Synced)</div>
            <div className="text-lg font-bold text-slate-900 tabular-nums mt-1">{money(erpSummary?.library)}</div>
          </div>
          <ArrowRight size={15} className="text-slate-400" />
        </Link>
        <Link to="/finance/ledger?type=INCOME" className="bg-slate-900 text-white rounded-xl p-4 flex items-center justify-between">
          <div>
            <div className="text-xs text-slate-300">Total ERP Realized Income</div>
            <div className="text-lg font-bold tabular-nums mt-1">{money(erpSummary?.grand)}</div>
          </div>
          <ArrowRight size={15} className="text-slate-300" />
        </Link>
      </div>

      {/* Filters */}
      <div className="bg-white rounded-xl border border-slate-200 p-4 flex flex-wrap items-end gap-3">
        <div className="flex-1 min-w-[190px]">
          <label className="block text-[11px] font-semibold text-slate-500 mb-1">Search</label>
          <div className="relative">
            <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && applySearch()}
              placeholder="Voucher, party, ref, description…"
              className="w-full pl-9 pr-3 py-2 border border-slate-200 rounded-lg text-sm"
            />
          </div>
        </div>
        <div>
          <label className="block text-[11px] font-semibold text-slate-500 mb-1">Income Head</label>
          <select value={headFilter} onChange={(e) => { setHeadFilter(e.target.value); setPage(1); }} className="border border-slate-200 rounded-lg px-3 py-2 text-sm">
            <option value="">All Heads</option>
            {heads.map((h) => <option key={h.id} value={h.id}>{h.name}</option>)}
          </select>
        </div>
        <div>
          <label className="block text-[11px] font-semibold text-slate-500 mb-1">Mode</label>
          <select value={modeFilter} onChange={(e) => { setModeFilter(e.target.value); setPage(1); }} className="border border-slate-200 rounded-lg px-3 py-2 text-sm">
            <option value="">All Modes</option>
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
        <button onClick={applySearch} className="px-4 py-2 rounded-lg bg-slate-900 text-white text-sm font-medium">Filter</button>
      </div>

      {/* Table */}
      <div className="bg-white rounded-xl shadow-sm border border-slate-200 overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="bg-slate-50 text-slate-600 text-xs uppercase">
            <tr>
              <th className="text-left px-4 py-3">Voucher No</th>
              <th className="text-left px-4 py-3">Date</th>
              <th className="text-left px-4 py-3">Head</th>
              <th className="text-left px-4 py-3">Received From</th>
              <th className="text-left px-4 py-3">Mode</th>
              <th className="text-right px-4 py-3">Amount</th>
              <th className="text-right px-4 py-3">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {loading ? (
              <tr><td colSpan={7} className="text-center py-8 text-slate-400">Loading…</td></tr>
            ) : rows.length === 0 ? (
              <tr><td colSpan={7} className="text-center py-8 text-slate-400">No income entries yet</td></tr>
            ) : (
              rows.map((r) => (
                <tr key={r.id} className="hover:bg-slate-50/70">
                  <td className="px-4 py-3 font-mono text-xs font-semibold text-slate-800">{r.voucherNo}</td>
                  <td className="px-4 py-3 text-slate-600 whitespace-nowrap">{fmtDate(r.date)}</td>
                  <td className="px-4 py-3 text-slate-800 font-medium">{r.headName}</td>
                  <td className="px-4 py-3 text-slate-600">
                    <div>{r.receivedFrom || "—"}</div>
                    {r.description && <div className="text-xs text-slate-400 truncate max-w-xs">{r.description}</div>}
                  </td>
                  <td className="px-4 py-3 text-xs text-slate-600">{r.mode}</td>
                  <td className="px-4 py-3 text-right font-bold text-emerald-700 tabular-nums">{money(r.amount)}</td>
                  <td className="px-4 py-3 text-right whitespace-nowrap space-x-2">
                    <button onClick={() => printVoucher(r)} className="text-slate-500 hover:text-slate-800" title="Print voucher"><Printer size={15} /></button>
                    <button onClick={() => handleEdit(r)} className="text-indigo-600 hover:text-indigo-800" title="Edit"><Pencil size={15} /></button>
                    <button onClick={() => handleDelete(r.id)} className="text-rose-500 hover:text-rose-700" title="Delete"><Trash2 size={15} /></button>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      <div className="flex items-center justify-between text-sm text-slate-600">
        <span>Page {page} of {totalPages}</span>
        <div className="flex gap-2">
          <button disabled={page <= 1} onClick={() => setPage((p) => Math.max(1, p - 1))} className="p-2 border border-slate-200 rounded-lg bg-white disabled:opacity-40">
            <ChevronLeft size={16} />
          </button>
          <button disabled={page >= totalPages} onClick={() => setPage((p) => Math.min(totalPages, p + 1))} className="p-2 border border-slate-200 rounded-lg bg-white disabled:opacity-40">
            <ChevronRight size={16} />
          </button>
        </div>
      </div>

      {isModalOpen && (
        <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-2xl w-full max-w-md p-6 shadow-xl">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-lg font-bold text-slate-900">{editingId ? "Edit Income Entry" : "Add Income Entry"}</h2>
              <button onClick={() => setIsModalOpen(false)} className="text-slate-400 hover:text-slate-700"><X size={18} /></button>
            </div>
            <form onSubmit={handleSubmit} className="space-y-3">
              <select value={form.headId} onChange={(e) => setForm({ ...form, headId: e.target.value })} className="w-full border border-slate-200 rounded-lg px-3 py-2 text-sm" required>
                <option value="">Select Income Head</option>
                {heads.map((h) => <option key={h.id} value={h.id}>{h.name}</option>)}
              </select>
              <input type="date" value={form.date} onChange={(e) => setForm({ ...form, date: e.target.value })} className="w-full border border-slate-200 rounded-lg px-3 py-2 text-sm" required />
              <input type="number" min="0.01" step="0.01" value={form.amount} onChange={(e) => setForm({ ...form, amount: e.target.value })} placeholder="Amount (₹)" className="w-full border border-slate-200 rounded-lg px-3 py-2 text-sm" required />
              <select value={form.mode} onChange={(e) => setForm({ ...form, mode: e.target.value })} className="w-full border border-slate-200 rounded-lg px-3 py-2 text-sm">
                {MODES.map((m) => <option key={m} value={m}>{m}</option>)}
              </select>
              <input value={form.receivedFrom} onChange={(e) => setForm({ ...form, receivedFrom: e.target.value })} placeholder="Received From (optional)" className="w-full border border-slate-200 rounded-lg px-3 py-2 text-sm" />
              <input value={form.referenceNo} onChange={(e) => setForm({ ...form, referenceNo: e.target.value })} placeholder="Reference No (optional)" className="w-full border border-slate-200 rounded-lg px-3 py-2 text-sm" />
              <textarea value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} placeholder="Description (optional)" className="w-full border border-slate-200 rounded-lg px-3 py-2 text-sm" rows={2} />
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setIsModalOpen(false)} className="px-4 py-2 text-sm rounded-lg border border-slate-200">Cancel</button>
                <button type="submit" disabled={submitting} className="px-4 py-2 text-sm rounded-lg bg-emerald-600 text-white font-semibold disabled:opacity-50">{submitting ? "Saving…" : editingId ? "Update" : "Save"}</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

export default IncomeLedgerPage;
