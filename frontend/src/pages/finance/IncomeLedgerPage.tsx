import React, { useEffect, useState } from "react";
import axios from "axios";
import toast from "react-hot-toast";
import { FiPlus, FiX, FiTrash2, FiChevronLeft, FiChevronRight } from "react-icons/fi";

// ═══════════════════════════════════════════════════════════════════════════
// INCOME LEDGER — full income entry list + create form.
// Academic-year scoping is automatic: the global axios interceptor
// (AcademicYearContext) attaches the x-academic-year-id header already used
// by every other module, so this page needs no special handling for it.
// ═══════════════════════════════════════════════════════════════════════════

interface Head { id: string; name: string; category: string | null }
interface IncomeRow {
  id: string;
  voucherNo: string;
  date: string;
  amount: number;
  mode: string;
  headName: string;
  receivedFrom: string | null;
  description: string | null;
}

const initialForm = { headId: "", date: new Date().toISOString().slice(0, 10), amount: "", mode: "CASH", receivedFrom: "", referenceNo: "", description: "" };

const MODES = ["CASH", "ONLINE", "UPI", "CHEQUE", "BANK_TRANSFER", "DD", "CARD", "WALLET"];

const IncomeLedgerPage: React.FC = () => {
  const [rows, setRows] = useState<IncomeRow[]>([]);
  const [heads, setHeads] = useState<Head[]>([]);
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [totalAmount, setTotalAmount] = useState(0);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [form, setForm] = useState(initialForm);
  const [submitting, setSubmitting] = useState(false);

  const fetchHeads = async () => {
    try {
      const res = await axios.get("/api/finance/heads", { params: { type: "INCOME" } });
      setHeads(res.data.data || []);
    } catch {
      /* non-fatal — dropdown stays empty, form still usable after retry */
    }
  };

  const fetchRows = async (p = page) => {
    try {
      setLoading(true);
      const res = await axios.get("/api/finance/income", { params: { page: p, limit: 20 } });
      const d = res.data.data;
      setRows(d.items || []);
      setTotalPages(d.totalPages || 1);
      setTotalAmount(d.totalAmount || 0);
    } catch (error: any) {
      toast.error(error.response?.data?.message || "Failed to load income ledger");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchHeads();
    fetchRows(1);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    fetchRows(page);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [page]);

  const handleAdd = () => {
    setForm(initialForm);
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
      await axios.post("/api/finance/income", { ...form, amount: parseFloat(form.amount) });
      toast.success("Income entry recorded");
      setIsModalOpen(false);
      fetchRows(1);
      setPage(1);
    } catch (error: any) {
      toast.error(error.response?.data?.message || "Failed to record income");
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
    } catch (error: any) {
      toast.error(error.response?.data?.message || "Failed to delete");
    }
  };

  return (
    <div className="p-6">
      <div className="flex items-center justify-between mb-4">
        <div>
          <h1 className="text-2xl font-bold text-gray-800">Income Ledger</h1>
          <p className="text-sm text-gray-500">Total (this page's filter): ₹ {Math.round(totalAmount).toLocaleString("en-IN")}</p>
        </div>
        <button onClick={handleAdd} className="flex items-center gap-2 bg-green-600 text-white px-4 py-2 rounded-lg text-sm font-medium hover:bg-green-700">
          <FiPlus /> Add Income
        </button>
      </div>

      <div className="bg-white rounded-xl shadow-sm border border-gray-100 overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="bg-gray-50 text-gray-600">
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
          <tbody>
            {loading ? (
              <tr><td colSpan={7} className="text-center py-8 text-gray-400">Loading…</td></tr>
            ) : rows.length === 0 ? (
              <tr><td colSpan={7} className="text-center py-8 text-gray-400">No income entries yet</td></tr>
            ) : (
              rows.map((r) => (
                <tr key={r.id} className="border-t border-gray-100">
                  <td className="px-4 py-3 font-medium text-gray-800">{r.voucherNo}</td>
                  <td className="px-4 py-3 text-gray-600">{new Date(r.date).toLocaleDateString("en-IN")}</td>
                  <td className="px-4 py-3 text-gray-600">{r.headName}</td>
                  <td className="px-4 py-3 text-gray-600">{r.receivedFrom || "—"}</td>
                  <td className="px-4 py-3 text-gray-600">{r.mode}</td>
                  <td className="px-4 py-3 text-right font-semibold text-green-700">₹ {Math.round(r.amount).toLocaleString("en-IN")}</td>
                  <td className="px-4 py-3 text-right">
                    <button onClick={() => handleDelete(r.id)} className="text-red-500 hover:text-red-700"><FiTrash2 /></button>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      <div className="flex items-center justify-between mt-4">
        <span className="text-sm text-gray-500">Page {page} of {totalPages}</span>
        <div className="flex gap-2">
          <button disabled={page <= 1} onClick={() => setPage((p) => Math.max(1, p - 1))} className="p-2 border border-gray-200 rounded-lg disabled:opacity-40">
            <FiChevronLeft />
          </button>
          <button disabled={page >= totalPages} onClick={() => setPage((p) => Math.min(totalPages, p + 1))} className="p-2 border border-gray-200 rounded-lg disabled:opacity-40">
            <FiChevronRight />
          </button>
        </div>
      </div>

      {isModalOpen && (
        <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50">
          <div className="bg-white rounded-xl w-full max-w-md p-6">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-lg font-bold">Add Income Entry</h2>
              <button onClick={() => setIsModalOpen(false)}><FiX /></button>
            </div>
            <form onSubmit={handleSubmit} className="space-y-3">
              <select value={form.headId} onChange={(e) => setForm({ ...form, headId: e.target.value })} className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm" required>
                <option value="">Select Income Head</option>
                {heads.map((h) => <option key={h.id} value={h.id}>{h.name}</option>)}
              </select>
              <input type="date" value={form.date} onChange={(e) => setForm({ ...form, date: e.target.value })} className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm" required />
              <input type="number" min="0" step="0.01" value={form.amount} onChange={(e) => setForm({ ...form, amount: e.target.value })} placeholder="Amount" className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm" required />
              <select value={form.mode} onChange={(e) => setForm({ ...form, mode: e.target.value })} className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm">
                {MODES.map((m) => <option key={m} value={m}>{m}</option>)}
              </select>
              <input value={form.receivedFrom} onChange={(e) => setForm({ ...form, receivedFrom: e.target.value })} placeholder="Received From (optional)" className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm" />
              <input value={form.referenceNo} onChange={(e) => setForm({ ...form, referenceNo: e.target.value })} placeholder="Reference No (optional)" className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm" />
              <textarea value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} placeholder="Description (optional)" className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm" />
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setIsModalOpen(false)} className="px-4 py-2 text-sm rounded-lg border border-gray-200">Cancel</button>
                <button type="submit" disabled={submitting} className="px-4 py-2 text-sm rounded-lg bg-green-600 text-white disabled:opacity-50">{submitting ? "Saving…" : "Save"}</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

export default IncomeLedgerPage;
