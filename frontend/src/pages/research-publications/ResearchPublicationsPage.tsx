import React, { useState, useEffect, useCallback } from "react";
import axios from "axios";
import { API_BASE_URL } from "../../config/api";
import { BookOpen, Plus, Edit3, Trash2, X, CheckCircle, XCircle, Loader2 } from "lucide-react";

interface Publication {
  id: string; title: string; authors: string; journalName: string | null;
  publicationDate: string | null; doiOrUrl: string | null; abstractText: string | null;
}
interface Toast { id: number; type: "success" | "error"; message: string; }
const API_BASE = API_BASE_URL;
const getAuthHeaders = () => ({ headers: { Authorization: `Bearer ${localStorage.getItem("token")}` } });
const EMPTY = { title: "", authors: "", journalName: "", publicationDate: "", doiOrUrl: "", abstractText: "" };

const ResearchPublicationsPage: React.FC = () => {
  const [records, setRecords] = useState<Publication[]>([]);
  const [loading, setLoading] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);
  const [mode, setMode] = useState<"add" | "edit">("add");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState(EMPTY);
  const [submitting, setSubmitting] = useState(false);
  const [actionLoading, setActionLoading] = useState<string | null>(null);
  const [toasts, setToasts] = useState<Toast[]>([]);
  const toastIdRef = React.useRef(0);
  const showToast = useCallback((type: "success" | "error", message: string) => {
    const id = ++toastIdRef.current;
    setToasts((p) => [...p, { id, type, message }]);
    setTimeout(() => setToasts((p) => p.filter((t) => t.id !== id)), 4000);
  }, []);

  const fetchRecords = useCallback(async () => {
    try {
      const res = await axios.get(`${API_BASE}/api/research-publications`, getAuthHeaders());
      if (res.data.success) setRecords(res.data.data || []);
    } catch { showToast("error", "Failed to load publications."); }
  }, [showToast]);

  useEffect(() => { (async () => { setLoading(true); await fetchRecords(); setLoading(false); })(); }, [fetchRecords]);

  const openAdd = () => { setMode("add"); setEditingId(null); setForm(EMPTY); setModalOpen(true); };
  const openEdit = (r: Publication) => {
    setMode("edit"); setEditingId(r.id);
    setForm({ title: r.title, authors: r.authors, journalName: r.journalName || "", publicationDate: r.publicationDate ? r.publicationDate.slice(0, 10) : "", doiOrUrl: r.doiOrUrl || "", abstractText: r.abstractText || "" });
    setModalOpen(true);
  };
  const close = () => { setModalOpen(false); setEditingId(null); setForm(EMPTY); };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.title.trim() || !form.authors.trim()) { showToast("error", "Title and authors are required."); return; }
    setSubmitting(true);
    try {
      if (mode === "add") {
        const res = await axios.post(`${API_BASE}/api/research-publications`, form, getAuthHeaders());
        if (res.data.success) { showToast("success", "Publication added."); await fetchRecords(); close(); }
      } else {
        const res = await axios.put(`${API_BASE}/api/research-publications/${editingId}`, form, getAuthHeaders());
        if (res.data.success) { showToast("success", "Updated."); await fetchRecords(); close(); }
      }
    } catch (err: any) { showToast("error", err?.response?.data?.message || "Operation failed."); }
    finally { setSubmitting(false); }
  };

  const remove = async (r: Publication) => {
    if (!confirm(`Delete "${r.title}"?`)) return;
    try {
      setActionLoading(r.id);
      const res = await axios.delete(`${API_BASE}/api/research-publications/${r.id}`, getAuthHeaders());
      if (res.data.success) { showToast("success", "Deleted."); await fetchRecords(); }
    } catch (err: any) { showToast("error", err?.response?.data?.message || "Delete failed."); }
    finally { setActionLoading(null); }
  };

  if (loading) return <div className="p-6 text-sm text-gray-500">Loading publications…</div>;

  return (
    <div className="p-6 max-w-7xl mx-auto space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold text-gray-900 flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-primary-100 flex items-center justify-center"><BookOpen className="w-5 h-5 text-primary-600" /></div>
          Research & Publications
        </h1>
        <button onClick={openAdd} className="inline-flex items-center gap-2 px-5 py-2.5 bg-primary-600 text-white text-sm font-medium rounded-xl hover:bg-primary-700"><Plus className="w-4 h-4" /> Add Publication</button>
      </div>

      <div className="fixed bottom-6 right-6 z-[60] flex flex-col gap-2">
        {toasts.map((t) => (
          <div key={t.id} className={`flex items-center gap-3 px-4 py-3 rounded-xl shadow-lg text-sm font-medium ${t.type === "success" ? "bg-emerald-50 text-emerald-800 border border-emerald-200" : "bg-red-50 text-red-800 border border-red-200"}`}>
            {t.type === "success" ? <CheckCircle className="w-4 h-4 text-emerald-500" /> : <XCircle className="w-4 h-4 text-red-500" />}<span>{t.message}</span>
          </div>
        ))}
      </div>

      <div className="bg-white rounded-2xl shadow-sm border border-gray-100 overflow-hidden">
        {records.length === 0 ? (
          <div className="p-12 text-center text-sm text-gray-500">No publications recorded yet.</div>
        ) : (
          <table className="w-full text-sm">
            <thead><tr className="bg-gray-50 border-b text-left text-gray-500 text-xs uppercase">
              <th className="px-5 py-3">Title</th><th className="px-5 py-3">Authors</th><th className="px-5 py-3">Journal</th><th className="px-5 py-3">Date</th><th className="px-5 py-3 text-right">Actions</th>
            </tr></thead>
            <tbody className="divide-y divide-gray-50">
              {records.map((r) => (
                <tr key={r.id} className="hover:bg-gray-50/60">
                  <td className="px-5 py-3.5 font-medium text-gray-800">{r.title}</td>
                  <td className="px-5 py-3.5 text-gray-500">{r.authors}</td>
                  <td className="px-5 py-3.5 text-gray-500">{r.journalName || "—"}</td>
                  <td className="px-5 py-3.5 text-gray-500">{r.publicationDate ? r.publicationDate.slice(0, 10) : "—"}</td>
                  <td className="px-5 py-3.5">
                    <div className="flex items-center justify-end gap-1">
                      <button onClick={() => openEdit(r)} className="p-2 text-gray-400 hover:text-primary-600 hover:bg-primary-50 rounded-lg"><Edit3 className="w-4 h-4" /></button>
                      <button onClick={() => remove(r)} disabled={actionLoading === r.id} className="p-2 text-gray-400 hover:text-red-600 hover:bg-red-50 rounded-lg disabled:opacity-50">
                        {actionLoading === r.id ? <Loader2 className="w-4 h-4 animate-spin" /> : <Trash2 className="w-4 h-4" />}
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      {modalOpen && (
        <div className="fixed inset-0 bg-black/40 z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-xl w-full max-w-lg max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between px-6 py-4 border-b"><h3 className="text-lg font-semibold">{mode === "add" ? "Add Publication" : "Edit Publication"}</h3>
              <button onClick={close} className="text-gray-400 hover:text-gray-600"><X className="w-5 h-5" /></button></div>
            <form onSubmit={submit} className="p-6 space-y-4">
              <div><label className="block text-sm font-medium text-gray-700 mb-1.5">Title *</label>
                <input value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} className="w-full px-3 py-2.5 text-sm border border-gray-300 rounded-xl outline-none focus:ring-2 focus:ring-primary-500" autoFocus /></div>
              <div><label className="block text-sm font-medium text-gray-700 mb-1.5">Authors *</label>
                <input value={form.authors} onChange={(e) => setForm({ ...form, authors: e.target.value })} placeholder="Comma-separated names" className="w-full px-3 py-2.5 text-sm border border-gray-300 rounded-xl outline-none focus:ring-2 focus:ring-primary-500" /></div>
              <div className="grid grid-cols-2 gap-4">
                <div><label className="block text-sm font-medium text-gray-700 mb-1.5">Journal</label>
                  <input value={form.journalName} onChange={(e) => setForm({ ...form, journalName: e.target.value })} className="w-full px-3 py-2.5 text-sm border border-gray-300 rounded-xl outline-none focus:ring-2 focus:ring-primary-500" /></div>
                <div><label className="block text-sm font-medium text-gray-700 mb-1.5">Publication Date</label>
                  <input type="date" value={form.publicationDate} onChange={(e) => setForm({ ...form, publicationDate: e.target.value })} className="w-full px-3 py-2.5 text-sm border border-gray-300 rounded-xl outline-none focus:ring-2 focus:ring-primary-500" /></div>
              </div>
              <div><label className="block text-sm font-medium text-gray-700 mb-1.5">DOI / URL</label>
                <input value={form.doiOrUrl} onChange={(e) => setForm({ ...form, doiOrUrl: e.target.value })} className="w-full px-3 py-2.5 text-sm border border-gray-300 rounded-xl outline-none focus:ring-2 focus:ring-primary-500" /></div>
              <div><label className="block text-sm font-medium text-gray-700 mb-1.5">Abstract</label>
                <textarea value={form.abstractText} onChange={(e) => setForm({ ...form, abstractText: e.target.value })} rows={3} className="w-full px-3 py-2.5 text-sm border border-gray-300 rounded-xl outline-none focus:ring-2 focus:ring-primary-500" /></div>
              <div className="flex items-center justify-end gap-3 pt-2">
                <button type="button" onClick={close} className="px-4 py-2.5 text-sm font-medium text-gray-600 hover:bg-gray-50 rounded-xl">Cancel</button>
                <button type="submit" disabled={submitting} className="px-5 py-2.5 bg-primary-600 text-white text-sm font-medium rounded-xl hover:bg-primary-700 disabled:opacity-50 inline-flex items-center gap-2">
                  {submitting && <Loader2 className="w-4 h-4 animate-spin" />}{mode === "add" ? "Create" : "Save"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

export default ResearchPublicationsPage;
