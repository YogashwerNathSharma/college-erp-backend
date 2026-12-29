import React, { useState, useEffect, useCallback } from "react";
import axios from "axios";
import { API_BASE_URL } from "../../config/api";
import { Users, Plus, Edit3, Trash2, X, CheckCircle, XCircle, Loader2, Search } from "lucide-react";

interface Alumni {
  id: string;
  name: string;
  graduationYear: number;
  program: string | null;
  degree: string | null;
  email: string | null;
  phone: string | null;
  currentEmployer: string | null;
  currentDesignation: string | null;
  linkedinUrl: string | null;
}
interface Toast { id: number; type: "success" | "error"; message: string; }
type ModalMode = "add" | "edit";
const API_BASE = API_BASE_URL;
const getAuthHeaders = () => ({ headers: { Authorization: `Bearer ${localStorage.getItem("token")}` } });

const EMPTY_FORM = { name: "", graduationYear: "", program: "", degree: "", email: "", phone: "", currentEmployer: "", currentDesignation: "", linkedinUrl: "" };

const AlumniPage: React.FC = () => {
  const [records, setRecords] = useState<Alumni[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState("");
  const [modalOpen, setModalOpen] = useState(false);
  const [modalMode, setModalMode] = useState<ModalMode>("add");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [submitting, setSubmitting] = useState(false);
  const [actionLoading, setActionLoading] = useState<string | null>(null);
  const [toasts, setToasts] = useState<Toast[]>([]);
  const toastIdRef = React.useRef(0);

  const showToast = useCallback((type: "success" | "error", message: string) => {
    const id = ++toastIdRef.current;
    setToasts((prev) => [...prev, { id, type, message }]);
    setTimeout(() => setToasts((prev) => prev.filter((t) => t.id !== id)), 4000);
  }, []);

  const fetchRecords = useCallback(async () => {
    try {
      const res = await axios.get(`${API_BASE}/api/alumni`, getAuthHeaders());
      if (res.data.success) setRecords(Array.isArray(res.data.data) ? res.data.data : []);
    } catch (err) {
      showToast("error", "Failed to load alumni records.");
    }
  }, [showToast]);

  useEffect(() => { (async () => { setLoading(true); await fetchRecords(); setLoading(false); })(); }, [fetchRecords]);

  const filtered = records.filter((r) => !searchQuery || `${r.name} ${r.currentEmployer || ""}`.toLowerCase().includes(searchQuery.toLowerCase()));

  const openAdd = () => { setModalMode("add"); setEditingId(null); setForm(EMPTY_FORM); setModalOpen(true); };
  const openEdit = (r: Alumni) => {
    setModalMode("edit"); setEditingId(r.id);
    setForm({
      name: r.name, graduationYear: String(r.graduationYear), program: r.program || "", degree: r.degree || "",
      email: r.email || "", phone: r.phone || "", currentEmployer: r.currentEmployer || "",
      currentDesignation: r.currentDesignation || "", linkedinUrl: r.linkedinUrl || "",
    });
    setModalOpen(true);
  };
  const closeModal = () => { setModalOpen(false); setEditingId(null); setForm(EMPTY_FORM); };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.name.trim() || !form.graduationYear) { showToast("error", "Name and graduation year are required."); return; }
    setSubmitting(true);
    try {
      if (modalMode === "add") {
        const res = await axios.post(`${API_BASE}/api/alumni`, form, getAuthHeaders());
        if (res.data.success) { showToast("success", `"${form.name}" added.`); await fetchRecords(); closeModal(); }
        else showToast("error", res.data.message || "Failed to add.");
      } else {
        const res = await axios.put(`${API_BASE}/api/alumni/${editingId}`, form, getAuthHeaders());
        if (res.data.success) { showToast("success", "Updated."); await fetchRecords(); closeModal(); }
        else showToast("error", res.data.message || "Failed to update.");
      }
    } catch (err: any) {
      showToast("error", err?.response?.data?.message || "Operation failed.");
    } finally { setSubmitting(false); }
  };

  const handleDelete = async (r: Alumni) => {
    if (!confirm(`Delete "${r.name}"?`)) return;
    try {
      setActionLoading(r.id);
      const res = await axios.delete(`${API_BASE}/api/alumni/${r.id}`, getAuthHeaders());
      if (res.data.success) { showToast("success", "Deleted."); await fetchRecords(); }
    } catch (err: any) {
      showToast("error", err?.response?.data?.message || "Delete failed.");
    } finally { setActionLoading(null); }
  };

  if (loading) return <div className="p-6 text-sm text-gray-500">Loading alumni…</div>;

  return (
    <div className="p-6 max-w-7xl mx-auto space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-gray-900 flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-primary-100 flex items-center justify-center"><Users className="w-5 h-5 text-primary-600" /></div>
            Alumni
          </h1>
          <p className="text-sm text-gray-500 mt-1 ml-[52px]">Alumni directory, employment and graduation history</p>
        </div>
        <button onClick={openAdd} className="inline-flex items-center gap-2 px-5 py-2.5 bg-primary-600 text-white text-sm font-medium rounded-xl hover:bg-primary-700 shadow-sm">
          <Plus className="w-4 h-4" /> Add Alumni
        </button>
      </div>

      <div className="fixed bottom-6 right-6 z-[60] flex flex-col gap-2">
        {toasts.map((t) => (
          <div key={t.id} className={`flex items-center gap-3 px-4 py-3 rounded-xl shadow-lg text-sm font-medium ${t.type === "success" ? "bg-emerald-50 text-emerald-800 border border-emerald-200" : "bg-red-50 text-red-800 border border-red-200"}`}>
            {t.type === "success" ? <CheckCircle className="w-4 h-4 text-emerald-500" /> : <XCircle className="w-4 h-4 text-red-500" />}
            <span>{t.message}</span>
          </div>
        ))}
      </div>

      <div className="relative max-w-sm">
        <Search className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
        <input value={searchQuery} onChange={(e) => setSearchQuery(e.target.value)} placeholder="Search by name or employer..." className="w-full pl-9 pr-3 py-2.5 text-sm border border-gray-300 rounded-xl focus:ring-2 focus:ring-primary-500 outline-none" />
      </div>

      <div className="bg-white rounded-2xl shadow-sm border border-gray-100 overflow-hidden">
        {filtered.length === 0 ? (
          <div className="p-12 text-center text-sm text-gray-500">{records.length === 0 ? "No alumni records yet." : "No matches."}</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead><tr className="bg-gray-50 border-b text-left text-gray-500 text-xs uppercase">
                <th className="px-5 py-3">Name</th><th className="px-5 py-3">Batch</th><th className="px-5 py-3">Program</th>
                <th className="px-5 py-3">Employer</th><th className="px-5 py-3">Contact</th><th className="px-5 py-3 text-right">Actions</th>
              </tr></thead>
              <tbody className="divide-y divide-gray-50">
                {filtered.map((r) => (
                  <tr key={r.id} className="hover:bg-gray-50/60">
                    <td className="px-5 py-3.5 font-medium text-gray-800">{r.name}</td>
                    <td className="px-5 py-3.5 text-gray-500">{r.graduationYear}</td>
                    <td className="px-5 py-3.5 text-gray-500">{r.program || "—"}</td>
                    <td className="px-5 py-3.5 text-gray-500">{r.currentEmployer || "—"}{r.currentDesignation ? ` (${r.currentDesignation})` : ""}</td>
                    <td className="px-5 py-3.5 text-gray-500">{r.email || r.phone || "—"}</td>
                    <td className="px-5 py-3.5">
                      <div className="flex items-center justify-end gap-1">
                        <button onClick={() => openEdit(r)} className="p-2 text-gray-400 hover:text-primary-600 hover:bg-primary-50 rounded-lg"><Edit3 className="w-4 h-4" /></button>
                        <button onClick={() => handleDelete(r)} disabled={actionLoading === r.id} className="p-2 text-gray-400 hover:text-red-600 hover:bg-red-50 rounded-lg disabled:opacity-50">
                          {actionLoading === r.id ? <Loader2 className="w-4 h-4 animate-spin" /> : <Trash2 className="w-4 h-4" />}
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {modalOpen && (
        <div className="fixed inset-0 bg-black/40 z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-xl w-full max-w-lg max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between px-6 py-4 border-b"><h3 className="text-lg font-semibold">{modalMode === "add" ? "Add Alumni" : "Edit Alumni"}</h3>
              <button onClick={closeModal} className="text-gray-400 hover:text-gray-600"><X className="w-5 h-5" /></button>
            </div>
            <form onSubmit={handleSubmit} className="p-6 space-y-4">
              <div className="grid grid-cols-2 gap-4">
                <div className="col-span-2">
                  <label className="block text-sm font-medium text-gray-700 mb-1.5">Name *</label>
                  <input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} className="w-full px-3 py-2.5 text-sm border border-gray-300 rounded-xl outline-none focus:ring-2 focus:ring-primary-500" autoFocus />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1.5">Graduation Year *</label>
                  <input type="number" value={form.graduationYear} onChange={(e) => setForm({ ...form, graduationYear: e.target.value })} className="w-full px-3 py-2.5 text-sm border border-gray-300 rounded-xl outline-none focus:ring-2 focus:ring-primary-500" />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1.5">Program</label>
                  <input value={form.program} onChange={(e) => setForm({ ...form, program: e.target.value })} className="w-full px-3 py-2.5 text-sm border border-gray-300 rounded-xl outline-none focus:ring-2 focus:ring-primary-500" />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1.5">Degree</label>
                  <input value={form.degree} onChange={(e) => setForm({ ...form, degree: e.target.value })} className="w-full px-3 py-2.5 text-sm border border-gray-300 rounded-xl outline-none focus:ring-2 focus:ring-primary-500" />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1.5">Email</label>
                  <input value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} className="w-full px-3 py-2.5 text-sm border border-gray-300 rounded-xl outline-none focus:ring-2 focus:ring-primary-500" />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1.5">Phone</label>
                  <input value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} className="w-full px-3 py-2.5 text-sm border border-gray-300 rounded-xl outline-none focus:ring-2 focus:ring-primary-500" />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1.5">Current Employer</label>
                  <input value={form.currentEmployer} onChange={(e) => setForm({ ...form, currentEmployer: e.target.value })} className="w-full px-3 py-2.5 text-sm border border-gray-300 rounded-xl outline-none focus:ring-2 focus:ring-primary-500" />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1.5">Designation</label>
                  <input value={form.currentDesignation} onChange={(e) => setForm({ ...form, currentDesignation: e.target.value })} className="w-full px-3 py-2.5 text-sm border border-gray-300 rounded-xl outline-none focus:ring-2 focus:ring-primary-500" />
                </div>
                <div className="col-span-2">
                  <label className="block text-sm font-medium text-gray-700 mb-1.5">LinkedIn URL</label>
                  <input value={form.linkedinUrl} onChange={(e) => setForm({ ...form, linkedinUrl: e.target.value })} className="w-full px-3 py-2.5 text-sm border border-gray-300 rounded-xl outline-none focus:ring-2 focus:ring-primary-500" />
                </div>
              </div>
              <div className="flex items-center justify-end gap-3 pt-2">
                <button type="button" onClick={closeModal} className="px-4 py-2.5 text-sm font-medium text-gray-600 hover:bg-gray-50 rounded-xl">Cancel</button>
                <button type="submit" disabled={submitting} className="px-5 py-2.5 bg-primary-600 text-white text-sm font-medium rounded-xl hover:bg-primary-700 disabled:opacity-50 inline-flex items-center gap-2">
                  {submitting && <Loader2 className="w-4 h-4 animate-spin" />}{modalMode === "add" ? "Create" : "Save"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

export default AlumniPage;
