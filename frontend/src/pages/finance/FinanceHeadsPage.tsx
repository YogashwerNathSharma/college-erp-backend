import React, { useEffect, useMemo, useState } from "react";
import axios from "axios";
import toast from "react-hot-toast";
import { FiPlus, FiEdit2, FiTrash2, FiX, FiSearch } from "react-icons/fi";

// ═══════════════════════════════════════════════════════════════════════════
// FINANCE HEADS — chart-of-accounts style master (mirrors FeeHeadPage.tsx)
// ═══════════════════════════════════════════════════════════════════════════

interface FinanceHead {
  id: string;
  name: string;
  code: string | null;
  type: "INCOME" | "EXPENSE";
  category: string | null;
  description: string | null;
  isActive: boolean;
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
      toast.error(error.response?.data?.message || "Failed to load finance heads");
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
    return heads.filter((h) => h.name.toLowerCase().includes(q) || h.code?.toLowerCase().includes(q) || h.category?.toLowerCase().includes(q));
  }, [heads, search]);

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
      toast.error(error.response?.data?.message || "Operation failed");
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
      toast.error(error.response?.data?.message || "Failed to delete");
    }
  };

  return (
    <div className="p-6">
      <div className="flex items-center justify-between mb-4">
        <h1 className="text-2xl font-bold text-gray-800">Finance Heads</h1>
        <button onClick={handleAdd} className="flex items-center gap-2 bg-blue-600 text-white px-4 py-2 rounded-lg text-sm font-medium hover:bg-blue-700">
          <FiPlus /> Add Head
        </button>
      </div>

      <div className="flex gap-3 mb-4">
        <div className="relative flex-1 max-w-sm">
          <FiSearch className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search heads…"
            className="w-full pl-9 pr-3 py-2 border border-gray-200 rounded-lg text-sm"
          />
        </div>
        <select value={typeFilter} onChange={(e) => setTypeFilter(e.target.value as any)} className="border border-gray-200 rounded-lg text-sm px-3 py-2">
          <option value="">All Types</option>
          <option value="INCOME">Income</option>
          <option value="EXPENSE">Expense</option>
        </select>
      </div>

      <div className="bg-white rounded-xl shadow-sm border border-gray-100 overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="bg-gray-50 text-gray-600">
            <tr>
              <th className="text-left px-4 py-3">Name</th>
              <th className="text-left px-4 py-3">Type</th>
              <th className="text-left px-4 py-3">Category</th>
              <th className="text-left px-4 py-3">Code</th>
              <th className="text-right px-4 py-3">Actions</th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr><td colSpan={5} className="text-center py-8 text-gray-400">Loading…</td></tr>
            ) : filtered.length === 0 ? (
              <tr><td colSpan={5} className="text-center py-8 text-gray-400">No finance heads yet</td></tr>
            ) : (
              filtered.map((h) => (
                <tr key={h.id} className="border-t border-gray-100">
                  <td className="px-4 py-3 font-medium text-gray-800">{h.name}</td>
                  <td className="px-4 py-3">
                    <span className={`px-2 py-0.5 rounded text-xs font-medium ${h.type === "INCOME" ? "bg-green-100 text-green-700" : "bg-red-100 text-red-700"}`}>{h.type}</span>
                  </td>
                  <td className="px-4 py-3 text-gray-600">{h.category || "—"}</td>
                  <td className="px-4 py-3 text-gray-600">{h.code || "—"}</td>
                  <td className="px-4 py-3 text-right">
                    <button onClick={() => handleEdit(h)} className="text-blue-600 hover:text-blue-800 mr-3"><FiEdit2 /></button>
                    <button onClick={() => handleDelete(h.id)} className="text-red-500 hover:text-red-700"><FiTrash2 /></button>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {isModalOpen && (
        <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50">
          <div className="bg-white rounded-xl w-full max-w-md p-6">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-lg font-bold">{editingId ? "Edit" : "Add"} Finance Head</h2>
              <button onClick={() => setIsModalOpen(false)}><FiX /></button>
            </div>
            <form onSubmit={handleSubmit} className="space-y-3">
              <input
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                placeholder="Name"
                className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm"
                required
              />
              <select
                value={form.type}
                onChange={(e) => setForm({ ...form, type: e.target.value as any })}
                className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm"
              >
                <option value="INCOME">Income</option>
                <option value="EXPENSE">Expense</option>
              </select>
              <input
                value={form.category}
                onChange={(e) => setForm({ ...form, category: e.target.value })}
                placeholder="Category (e.g. Donation, Utility)"
                className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm"
              />
              <input
                value={form.code}
                onChange={(e) => setForm({ ...form, code: e.target.value })}
                placeholder="Code (optional)"
                className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm"
              />
              <textarea
                value={form.description}
                onChange={(e) => setForm({ ...form, description: e.target.value })}
                placeholder="Description (optional)"
                className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm"
              />
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setIsModalOpen(false)} className="px-4 py-2 text-sm rounded-lg border border-gray-200">Cancel</button>
                <button type="submit" disabled={submitting} className="px-4 py-2 text-sm rounded-lg bg-blue-600 text-white disabled:opacity-50">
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
