import React, { useState, useEffect, useCallback } from "react";
import axios from "axios";
import { API_BASE_URL } from "../../config/api";
import { BookMarked, Plus, X, CheckCircle, XCircle, ArrowLeftRight } from "lucide-react";

interface RepoItem { id: string; title: string; author: string; itemType: string; isbnOrDoi: string | null; visibility: string; campusId: string | null; plagiarismPct: number | null; }
interface Loan { id: string; itemId: string; requestingCampusId: string; status: string; dueDate: string | null; }
interface Toast { id: number; type: "success" | "error"; message: string; }
const API_BASE = API_BASE_URL;
const getAuthHeaders = () => ({ headers: { Authorization: `Bearer ${localStorage.getItem("token")}` } });
const STATUS_COLORS: Record<string, string> = { REQUESTED: "bg-gray-100 text-gray-600", APPROVED: "bg-blue-100 text-blue-700", DISPATCHED: "bg-amber-100 text-amber-700", RETURNED: "bg-emerald-100 text-emerald-700", REJECTED: "bg-red-100 text-red-700" };

const DigitalRepositoryPage: React.FC = () => {
  const [tab, setTab] = useState<"catalog" | "loans">("catalog");
  const [loading, setLoading] = useState(true);
  const [items, setItems] = useState<RepoItem[]>([]);
  const [loans, setLoans] = useState<Loan[]>([]);
  const [itemModalOpen, setItemModalOpen] = useState(false);
  const [itemForm, setItemForm] = useState({ title: "", author: "", itemType: "THESIS", isbnOrDoi: "", campusId: "", abstractText: "", plagiarismPct: "", visibility: "RESTRICTED" });
  const [loanModalOpen, setLoanModalOpen] = useState(false);
  const [loanForm, setLoanForm] = useState({ itemId: "", requestingCampusId: "" });
  const [toasts, setToasts] = useState<Toast[]>([]);
  const toastIdRef = React.useRef(0);
  const showToast = useCallback((type: "success" | "error", message: string) => {
    const id = ++toastIdRef.current;
    setToasts((p) => [...p, { id, type, message }]);
    setTimeout(() => setToasts((p) => p.filter((t) => t.id !== id)), 4000);
  }, []);

  const loadAll = useCallback(async () => {
    try {
      const [i, l] = await Promise.all([
        axios.get(`${API_BASE}/api/digital-repository/items`, getAuthHeaders()),
        axios.get(`${API_BASE}/api/digital-repository/loans`, getAuthHeaders()),
      ]);
      if (i.data.success) setItems(i.data.data || []);
      if (l.data.success) setLoans(l.data.data || []);
    } catch { showToast("error", "Failed to load digital repository."); }
  }, [showToast]);

  useEffect(() => { (async () => { setLoading(true); await loadAll(); setLoading(false); })(); }, [loadAll]);

  const submitItem = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!itemForm.title.trim() || !itemForm.author.trim()) { showToast("error", "Title and author are required."); return; }
    try {
      const payload = { ...itemForm, campusId: itemForm.campusId || undefined, plagiarismPct: itemForm.plagiarismPct || undefined };
      const res = await axios.post(`${API_BASE}/api/digital-repository/items`, payload, getAuthHeaders());
      if (res.data.success) { showToast("success", "Item added to repository."); await loadAll(); setItemModalOpen(false); }
    } catch (err: any) { showToast("error", err?.response?.data?.message || "Failed to add item."); }
  };

  const submitLoan = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!loanForm.itemId.trim() || !loanForm.requestingCampusId.trim()) { showToast("error", "Item ID and requesting campus ID are required."); return; }
    try {
      const res = await axios.post(`${API_BASE}/api/digital-repository/loans`, loanForm, getAuthHeaders());
      if (res.data.success) { showToast("success", "Inter-library loan requested."); await loadAll(); setLoanModalOpen(false); }
    } catch (err: any) { showToast("error", err?.response?.data?.message || "Failed to request loan."); }
  };

  const loanAction = async (id: string, action: "approve" | "reject" | "dispatch" | "return") => {
    try {
      const res = await axios.post(`${API_BASE}/api/digital-repository/loans/${id}/${action}`, {}, getAuthHeaders());
      if (res.data.success) { showToast("success", `Loan ${action}d.`); await loadAll(); }
    } catch (err: any) { showToast("error", err?.response?.data?.message || "Action failed."); }
  };

  if (loading) return <div className="p-6 text-sm text-gray-500">Loading digital repository…</div>;

  return (
    <div className="p-6 max-w-7xl mx-auto space-y-6">
      <h1 className="text-2xl font-bold text-gray-900 flex items-center gap-3">
        <div className="w-10 h-10 rounded-xl bg-primary-100 flex items-center justify-center"><BookMarked className="w-5 h-5 text-primary-600" /></div>
        Digital Repository
      </h1>

      <div className="fixed bottom-6 right-6 z-[60] flex flex-col gap-2">
        {toasts.map((t) => (
          <div key={t.id} className={`flex items-center gap-3 px-4 py-3 rounded-xl shadow-lg text-sm font-medium ${t.type === "success" ? "bg-emerald-50 text-emerald-800 border border-emerald-200" : "bg-red-50 text-red-800 border border-red-200"}`}>
            {t.type === "success" ? <CheckCircle className="w-4 h-4 text-emerald-500" /> : <XCircle className="w-4 h-4 text-red-500" />}<span>{t.message}</span>
          </div>
        ))}
      </div>

      <div className="flex gap-2 border-b border-gray-200">
        <button onClick={() => setTab("catalog")} className={`px-4 py-2.5 text-sm font-medium border-b-2 -mb-px ${tab === "catalog" ? "border-primary-600 text-primary-600" : "border-transparent text-gray-500 hover:text-gray-700"}`}>Union Catalog</button>
        <button onClick={() => setTab("loans")} className={`flex items-center gap-2 px-4 py-2.5 text-sm font-medium border-b-2 -mb-px ${tab === "loans" ? "border-primary-600 text-primary-600" : "border-transparent text-gray-500 hover:text-gray-700"}`}><ArrowLeftRight className="w-4 h-4" /> Inter-Library Loans</button>
      </div>

      {tab === "catalog" && (
        <div className="bg-white rounded-2xl shadow-sm border border-gray-100 p-5">
          <div className="flex justify-end mb-3"><button onClick={() => setItemModalOpen(true)} className="inline-flex items-center gap-2 px-4 py-2 bg-primary-600 text-white text-sm font-medium rounded-xl hover:bg-primary-700"><Plus className="w-4 h-4" /> Add Item</button></div>
          <table className="w-full text-sm">
            <thead><tr className="text-left text-gray-500 text-xs uppercase"><th className="py-1">Title</th><th className="py-1">Author</th><th className="py-1">Type</th><th className="py-1">Visibility</th><th className="py-1">Campus</th></tr></thead>
            <tbody>
              {items.map((it) => (
                <tr key={it.id} className="border-t border-gray-50">
                  <td className="py-2 text-gray-700">{it.title}</td>
                  <td className="py-2 text-gray-500">{it.author}</td>
                  <td className="py-2 text-gray-500">{it.itemType}{it.plagiarismPct !== null && <span className="ml-1 text-xs text-gray-400">({it.plagiarismPct}% similarity)</span>}</td>
                  <td className="py-2"><span className={`text-xs px-2 py-0.5 rounded-full ${it.visibility === "PUBLIC" ? "bg-emerald-100 text-emerald-700" : "bg-gray-100 text-gray-600"}`}>{it.visibility}</span></td>
                  <td className="py-2 text-gray-400 text-xs">{it.campusId ? it.campusId.slice(-6) : "University-wide"}</td>
                </tr>
              ))}
              {items.length === 0 && <tr><td colSpan={5} className="text-center text-gray-400 py-6">No repository items yet.</td></tr>}
            </tbody>
          </table>
        </div>
      )}

      {tab === "loans" && (
        <div className="bg-white rounded-2xl shadow-sm border border-gray-100 p-5">
          <div className="flex justify-end mb-3"><button onClick={() => setLoanModalOpen(true)} className="inline-flex items-center gap-2 px-4 py-2 bg-primary-600 text-white text-sm font-medium rounded-xl hover:bg-primary-700"><Plus className="w-4 h-4" /> Request Loan</button></div>
          <table className="w-full text-sm">
            <thead><tr className="text-left text-gray-500 text-xs uppercase"><th className="py-1">Item</th><th className="py-1">Requesting Campus</th><th className="py-1">Status</th><th className="py-1"></th></tr></thead>
            <tbody>
              {loans.map((l) => (
                <tr key={l.id} className="border-t border-gray-50">
                  <td className="py-2 text-gray-400 text-xs">{l.itemId.slice(-6)}</td>
                  <td className="py-2 text-gray-400 text-xs">{l.requestingCampusId.slice(-6)}</td>
                  <td className="py-2"><span className={`text-xs px-2 py-0.5 rounded-full ${STATUS_COLORS[l.status]}`}>{l.status}</span></td>
                  <td className="py-2 text-right space-x-2">
                    {l.status === "REQUESTED" && <>
                      <button onClick={() => loanAction(l.id, "approve")} className="text-xs text-emerald-600 hover:underline">Approve</button>
                      <button onClick={() => loanAction(l.id, "reject")} className="text-xs text-red-600 hover:underline">Reject</button>
                    </>}
                    {l.status === "APPROVED" && <button onClick={() => loanAction(l.id, "dispatch")} className="text-xs text-primary-600 hover:underline">Dispatch</button>}
                    {l.status === "DISPATCHED" && <button onClick={() => loanAction(l.id, "return")} className="text-xs text-emerald-600 hover:underline">Mark Returned</button>}
                  </td>
                </tr>
              ))}
              {loans.length === 0 && <tr><td colSpan={4} className="text-center text-gray-400 py-6">No inter-library loan requests yet.</td></tr>}
            </tbody>
          </table>
        </div>
      )}

      {itemModalOpen && (
        <div className="fixed inset-0 bg-black/40 z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-xl w-full max-w-sm">
            <div className="flex items-center justify-between px-6 py-4 border-b"><h3 className="text-lg font-semibold">Add Repository Item</h3><button onClick={() => setItemModalOpen(false)} className="text-gray-400 hover:text-gray-600"><X className="w-5 h-5" /></button></div>
            <form onSubmit={submitItem} className="p-6 space-y-4">
              <input value={itemForm.title} onChange={(e) => setItemForm({ ...itemForm, title: e.target.value })} placeholder="Title" className="w-full px-3 py-2.5 text-sm border border-gray-300 rounded-xl" autoFocus />
              <input value={itemForm.author} onChange={(e) => setItemForm({ ...itemForm, author: e.target.value })} placeholder="Author" className="w-full px-3 py-2.5 text-sm border border-gray-300 rounded-xl" />
              <select value={itemForm.itemType} onChange={(e) => setItemForm({ ...itemForm, itemType: e.target.value })} className="w-full px-3 py-2.5 text-sm border border-gray-300 rounded-xl">
                <option value="THESIS">Thesis</option><option value="BOOK">Book</option><option value="JOURNAL">Journal</option><option value="E_RESOURCE">E-Resource</option>
              </select>
              {itemForm.itemType === "THESIS" && <input type="number" value={itemForm.plagiarismPct} onChange={(e) => setItemForm({ ...itemForm, plagiarismPct: e.target.value })} placeholder="Plagiarism similarity % (optional)" className="w-full px-3 py-2.5 text-sm border border-gray-300 rounded-xl" />}
              <input value={itemForm.isbnOrDoi} onChange={(e) => setItemForm({ ...itemForm, isbnOrDoi: e.target.value })} placeholder="ISBN / DOI (optional)" className="w-full px-3 py-2.5 text-sm border border-gray-300 rounded-xl" />
              <input value={itemForm.campusId} onChange={(e) => setItemForm({ ...itemForm, campusId: e.target.value })} placeholder="Campus ID (optional — blank = university-wide)" className="w-full px-3 py-2.5 text-sm border border-gray-300 rounded-xl" />
              <select value={itemForm.visibility} onChange={(e) => setItemForm({ ...itemForm, visibility: e.target.value })} className="w-full px-3 py-2.5 text-sm border border-gray-300 rounded-xl"><option value="RESTRICTED">Restricted</option><option value="PUBLIC">Public</option></select>
              <textarea value={itemForm.abstractText} onChange={(e) => setItemForm({ ...itemForm, abstractText: e.target.value })} rows={2} placeholder="Abstract (optional)" className="w-full px-3 py-2.5 text-sm border border-gray-300 rounded-xl" />
              <div className="flex items-center justify-end gap-3 pt-2"><button type="button" onClick={() => setItemModalOpen(false)} className="px-4 py-2.5 text-sm font-medium text-gray-600 hover:bg-gray-50 rounded-xl">Cancel</button><button type="submit" className="px-5 py-2.5 bg-primary-600 text-white text-sm font-medium rounded-xl hover:bg-primary-700">Add</button></div>
            </form>
          </div>
        </div>
      )}

      {loanModalOpen && (
        <div className="fixed inset-0 bg-black/40 z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-xl w-full max-w-sm">
            <div className="flex items-center justify-between px-6 py-4 border-b"><h3 className="text-lg font-semibold">Request Inter-Library Loan</h3><button onClick={() => setLoanModalOpen(false)} className="text-gray-400 hover:text-gray-600"><X className="w-5 h-5" /></button></div>
            <form onSubmit={submitLoan} className="p-6 space-y-4">
              <input value={loanForm.itemId} onChange={(e) => setLoanForm({ ...loanForm, itemId: e.target.value })} placeholder="Item ID" className="w-full px-3 py-2.5 text-sm border border-gray-300 rounded-xl" autoFocus />
              <input value={loanForm.requestingCampusId} onChange={(e) => setLoanForm({ ...loanForm, requestingCampusId: e.target.value })} placeholder="Requesting campus ID" className="w-full px-3 py-2.5 text-sm border border-gray-300 rounded-xl" />
              <div className="flex items-center justify-end gap-3 pt-2"><button type="button" onClick={() => setLoanModalOpen(false)} className="px-4 py-2.5 text-sm font-medium text-gray-600 hover:bg-gray-50 rounded-xl">Cancel</button><button type="submit" className="px-5 py-2.5 bg-primary-600 text-white text-sm font-medium rounded-xl hover:bg-primary-700">Request</button></div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

export default DigitalRepositoryPage;
