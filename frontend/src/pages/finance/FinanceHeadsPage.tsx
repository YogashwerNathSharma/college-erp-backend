import React, { useEffect, useMemo, useState } from "react";
import axios from "axios";
import toast from "react-hot-toast";
import { Plus, Pencil, Trash2, X, Search } from "lucide-react";
import { money, safeApiError } from "./financeFormat";

interface FinanceHead {
  id: string;
  name: string;
  code: string | null;
  type: "INCOME" | "EXPENSE";
  category: string | null;
  description: string | null;
  isActive: boolean;
  totalAmount?: number;
  entryCount?: number;
}

const initialForm = { name: "", type: "INCOME" as "INCOME" | "EXPENSE", code: "", category: "", description: "" };

const FinanceHeadsPage: React.FC = () => {
  const [heads, setHeads] = useState<FinanceHead[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [typeFilter, setTypeFilter] = useState<"" | "INCOME" | "EXPENSE">("");
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState(initialForm);
  const [submitting, setSubmitting] = useState(false);

  const fetchHeads = async () => {
    try {
      setLoading(true);
      const res = await axios.get("/api/finance/heads", { params: { type: typeFilter || undefined } });
      setHeads(res.data.data || []);
    } catch (error: any) {
      toast.error(safeApiError(error, "Failed to load finance heads"));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchHeads();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [typeFilter]);

  const filtered = useMemo(() => {
    if (!search.trim()) return heads;
    const q = search.toLowerCase();
    return heads.filter(
      (h) =>
        h.name.toLowerCase().includes(q) ||
        h.code?.toLowerCase().includes(q) ||
        h.category?.toLowerCase().includes(q)
    );
  }, [heads, search]);

  const stats = useMemo(() => {
    const inc = heads.filter((h) => h.type === "INCOME");
    const exp = heads.filter((h) => h.type === "EXPENSE");
    return {
      incomeCount: inc.length,
      incomeTotal: inc.reduce((s, h) => s + (h.totalAmount || 0), 0),
      expenseCount: exp.length,
      expenseTotal: exp.reduce((s, h) => s + (h.totalAmount || 0), 0),
    };
  }, [heads]);

  const handleAdd = () => {
    setEditingId(null);
    setForm(initialForm);
    setIsModalOpen(true);
  };

  const handleEdit = (h: FinanceHead) => {
    setEditingId(h.id);
    setForm({ name: h.name, type: h.type, code: h.code || "", category: h.category || "", description: h.description || "" });
    setIsModalOpen(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.name.trim()) {
      toast.error("Name is required");
      return;
    }
    try {
      setSubmitting(true);
      if (editingId) {
        await axios.put(`/api/finance/heads/${editingId}`, form);
        toast.success("Finance head updated");
      } else {
        await axios.post("/api/finance/heads", form);
        toast.success("Finance head created");
      }
      setIsModalOpen(false);
      fetchHeads();
    } catch (error: any) {
      toast.error(safeApiError(error, "Operation failed"));
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = async (id: string) => {
    if (!window.confirm("Delete this finance head?")) return;
    try {
      await axios.delete(`/api/finance/heads/${id}`);
      toast.success("Deleted");
      fetchHeads();
    } catch (error: any) {
      toast.error(safeApiError(error, "Failed to delete"));
    }
  };

  return (
    <div className="p-4 md:p-6 space-y-5 max-w-[1400px] mx-auto">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Finance Heads</h1>
          <p className="text-sm text-slate-500">Chart of accounts for manual Income & Expense entries with live academic-year totals.</p>
        </div>
        <button onClick={handleAdd} className="inline-flex items-center gap-2 bg-slate-900 text-white px-4 py-2 rounded-lg text-sm font-semibold hover:bg-slate-800 self-start">
          <Plus size={16} /> Add Head
        </button>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-4">
          <div className="text-xs font-semibold text-emerald-700">Income Heads</div>
          <div className="text-xl font-bold text-emerald-900 mt-1">{stats.incomeCount}</div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="text-xs text-slate-500">Recorded Under Income Heads</div>
          <div className="text-xl font-bold text-emerald-700 tabular-nums mt-1">{money(stats.incomeTotal)}</div>
        </div>
        <div className="bg-rose-50 border border-rose-200 rounded-xl p-4">
          <div className="text-xs font-semibold text-rose-700">Expense Heads</div>
          <div className="text-xl font-bold text-rose-900 mt-1">{stats.expenseCount}</div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="text-xs text-slate-500">Recorded Under Expense Heads</div>
          <div className="text-xl font-bold text-rose-700 tabular-nums mt-1">{money(stats.expenseTotal)}</div>
        </div>
      </div>

      <div className="flex flex-wrap gap-3">
        <div className="relative flex-1 min-w-[220px] max-w-sm">
          <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search heads, code, category…"
            className="w-full pl-9 pr-3 py-2 border border-slate-200 rounded-lg text-sm bg-white"
          />
        </div>
        <select value={typeFilter} onChange={(e) => setTypeFilter(e.target.value as any)} className="border border-slate-200 rounded-lg text-sm px-3 py-2 bg-white">
          <option value="">All Types</option>
          <option value="INCOME">Income</option>
          <option value="EXPENSE">Expense</option>
        </select>
      </div>

      <div className="bg-white rounded-xl shadow-sm border border-slate-200 overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="bg-slate-50 text-slate-600 text-xs uppercase">
            <tr>
              <th className="text-left px-4 py-3">Name</th>
              <th className="text-left px-4 py-3">Type</th>
              <th className="text-left px-4 py-3">Category</th>
              <th className="text-left px-4 py-3">Code</th>
              <th className="text-right px-4 py-3">Entries</th>
              <th className="text-right px-4 py-3">AY Total</th>
              <th className="text-right px-4 py-3">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {loading ? (
              <tr><td colSpan={7} className="text-center py-8 text-slate-400">Loading…</td></tr>
            ) : filtered.length === 0 ? (
              <tr><td colSpan={7} className="text-center py-8 text-slate-400">No finance heads yet</td></tr>
            ) : (
              filtered.map((h) => (
                <tr key={h.id} className="hover:bg-slate-50/70">
                  <td className="px-4 py-3 font-medium text-slate-900">
                    <div>{h.name}</div>
                    {h.description && <div className="text-xs text-slate-400">{h.description}</div>}
                  </td>
                  <td className="px-4 py-3">
                    <span className={`px-2 py-0.5 rounded-full text-xs font-semibold ${h.type === "INCOME" ? "bg-emerald-50 text-emerald-700" : "bg-rose-50 text-rose-700"}`}>{h.type}</span>
                  </td>
                  <td className="px-4 py-3 text-slate-600">{h.category || "—"}</td>
                  <td className="px-4 py-3 font-mono text-xs text-slate-600">{h.code || "—"}</td>
                  <td className="px-4 py-3 text-right tabular-nums text-slate-600">{h.entryCount || 0}</td>
                  <td className={`px-4 py-3 text-right tabular-nums font-bold ${h.type === "INCOME" ? "text-emerald-700" : "text-rose-700"}`}>{money(h.totalAmount)}</td>
                  <td className="px-4 py-3 text-right whitespace-nowrap space-x-2">
                    <button onClick={() => handleEdit(h)} className="text-indigo-600 hover:text-indigo-800" title="Edit"><Pencil size={15} /></button>
                    <button onClick={() => handleDelete(h.id)} className="text-rose-500 hover:text-rose-700" title="Delete"><Trash2 size={15} /></button>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {isModalOpen && (
        <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-2xl w-full max-w-md p-6 shadow-xl">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-lg font-bold text-slate-900">{editingId ? "Edit" : "Add"} Finance Head</h2>
              <button onClick={() => setIsModalOpen(false)} className="text-slate-400 hover:text-slate-700"><X size={18} /></button>
            </div>
            <form onSubmit={handleSubmit} className="space-y-3">
              <input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="Name" className="w-full border border-slate-200 rounded-lg px-3 py-2 text-sm" required />
              <select value={form.type} onChange={(e) => setForm({ ...form, type: e.target.value as any })} className="w-full border border-slate-200 rounded-lg px-3 py-2 text-sm">
                <option value="INCOME">Income</option>
                <option value="EXPENSE">Expense</option>
              </select>
              <input value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })} placeholder="Category (e.g. Donation, Utility)" className="w-full border border-slate-200 rounded-lg px-3 py-2 text-sm" />
              <input value={form.code} onChange={(e) => setForm({ ...form, code: e.target.value })} placeholder="Code (optional)" className="w-full border border-slate-200 rounded-lg px-3 py-2 text-sm" />
              <textarea value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} placeholder="Description (optional)" className="w-full border border-slate-200 rounded-lg px-3 py-2 text-sm" rows={2} />
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setIsModalOpen(false)} className="px-4 py-2 text-sm rounded-lg border border-slate-200">Cancel</button>
                <button type="submit" disabled={submitting} className="px-4 py-2 text-sm rounded-lg bg-slate-900 text-white font-semibold disabled:opacity-50">
                  {submitting ? "Saving…" : "Save"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

export default FinanceHeadsPage;
