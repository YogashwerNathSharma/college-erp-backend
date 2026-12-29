import React, { useState, useEffect, useCallback } from "react";
import axios from "axios";
import { API_BASE_URL } from "../../config/api";
import { Award, Plus, Trash2, X, CheckCircle, XCircle, Loader2, ChevronDown, ChevronUp, Banknote, FileText } from "lucide-react";

interface ScholarshipAward { id: string; studentId: string; amountAwarded: number; status: string; }
interface Scholarship { id: string; name: string; type: string; amount: number; criteria: string | null; isActive: boolean; awards: ScholarshipAward[]; }
interface CautionRefund { id: string; studentId: string; amount: number; status: string; }
interface BonafideLetter { id: string; studentId: string; purpose: string; bankName: string | null; status: string; }
interface Toast { id: number; type: "success" | "error"; message: string; }
const API_BASE = API_BASE_URL;
const getAuthHeaders = () => ({ headers: { Authorization: `Bearer ${localStorage.getItem("token")}` } });
const EMPTY = { name: "", provider: "", type: "MERIT", amount: "", criteria: "" };
const STATUS_COLORS: Record<string, string> = { PENDING: "bg-amber-100 text-amber-700", APPROVED: "bg-emerald-100 text-emerald-700", REJECTED: "bg-red-100 text-red-700", DISBURSED: "bg-blue-100 text-blue-700" };

const ScholarshipsPage: React.FC = () => {
  const [items, setItems] = useState<Scholarship[]>([]);
  const [loading, setLoading] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);
  const [form, setForm] = useState(EMPTY);
  const [submitting, setSubmitting] = useState(false);
  const [expanded, setExpanded] = useState<string | null>(null);
  const [awardStudentId, setAwardStudentId] = useState("");
  const [awardAmount, setAwardAmount] = useState("");
  const [cautionRefunds, setCautionRefunds] = useState<CautionRefund[]>([]);
  const [bonafideLetters, setBonafideLetters] = useState<BonafideLetter[]>([]);
  const [refundForm, setRefundForm] = useState({ studentId: "", amount: "" });
  const [letterForm, setLetterForm] = useState({ studentId: "", bankName: "", loanAmount: "" });
  const [toasts, setToasts] = useState<Toast[]>([]);
  const toastIdRef = React.useRef(0);
  const showToast = useCallback((type: "success" | "error", message: string) => {
    const id = ++toastIdRef.current;
    setToasts((p) => [...p, { id, type, message }]);
    setTimeout(() => setToasts((p) => p.filter((t) => t.id !== id)), 4000);
  }, []);

  const fetchItems = useCallback(async () => {
    try {
      const res = await axios.get(`${API_BASE}/api/scholarships`, getAuthHeaders());
      if (res.data.success) setItems(res.data.data || []);
    } catch { showToast("error", "Failed to load scholarships."); }
  }, [showToast]);

  const fetchExtras = useCallback(async () => {
    try {
      const [r, l] = await Promise.all([
        axios.get(`${API_BASE}/api/scholarships/caution-refunds`, getAuthHeaders()),
        axios.get(`${API_BASE}/api/scholarships/bonafide-letters`, getAuthHeaders()),
      ]);
      if (r.data.success) setCautionRefunds(r.data.data || []);
      if (l.data.success) setBonafideLetters(l.data.data || []);
    } catch { /* non-critical */ }
  }, []);

  const submitRefund = async () => {
    if (!refundForm.studentId.trim() || !refundForm.amount) { showToast("error", "Student ID and amount are required."); return; }
    try {
      const res = await axios.post(`${API_BASE}/api/scholarships/caution-refunds`, refundForm, getAuthHeaders());
      if (res.data.success) { showToast("success", "Refund requested."); setRefundForm({ studentId: "", amount: "" }); await fetchExtras(); }
    } catch (err: any) { showToast("error", err?.response?.data?.message || "Failed to request refund."); }
  };

  const submitLetter = async () => {
    if (!letterForm.studentId.trim()) { showToast("error", "Student ID is required."); return; }
    try {
      const res = await axios.post(`${API_BASE}/api/scholarships/bonafide-letters`, letterForm, getAuthHeaders());
      if (res.data.success) { showToast("success", "Bonafide letter requested."); setLetterForm({ studentId: "", bankName: "", loanAmount: "" }); await fetchExtras(); }
    } catch (err: any) { showToast("error", err?.response?.data?.message || "Failed to request letter."); }
  };

  const markRefundPaid = async (id: string) => {
    try {
      const res = await axios.put(`${API_BASE}/api/scholarships/caution-refunds/${id}`, { status: "PAID" }, getAuthHeaders());
      if (res.data.success) { showToast("success", "Marked paid."); await fetchExtras(); }
    } catch (err: any) { showToast("error", err?.response?.data?.message || "Update failed."); }
  };

  const markLetterIssued = async (id: string) => {
    try {
      const res = await axios.put(`${API_BASE}/api/scholarships/bonafide-letters/${id}/issue`, {}, getAuthHeaders());
      if (res.data.success) { showToast("success", "Letter issued."); await fetchExtras(); }
    } catch (err: any) { showToast("error", err?.response?.data?.message || "Update failed."); }
  };

  useEffect(() => { (async () => { setLoading(true); await Promise.all([fetchItems(), fetchExtras()]); setLoading(false); })(); }, [fetchItems, fetchExtras]);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.name.trim() || !form.provider.trim() || !form.amount) { showToast("error", "Name, provider and amount are required."); return; }
    setSubmitting(true);
    try {
      const res = await axios.post(`${API_BASE}/api/scholarships`, form, getAuthHeaders());
      if (res.data.success) { showToast("success", "Scholarship created."); await fetchItems(); setModalOpen(false); setForm(EMPTY); }
    } catch (err: any) { showToast("error", err?.response?.data?.message || "Failed to create."); }
    finally { setSubmitting(false); }
  };

  const remove = async (s: Scholarship) => {
    if (!confirm(`Delete "${s.name}"?`)) return;
    try {
      const res = await axios.delete(`${API_BASE}/api/scholarships/${s.id}`, getAuthHeaders());
      if (res.data.success) { showToast("success", "Deleted."); await fetchItems(); }
    } catch (err: any) { showToast("error", err?.response?.data?.message || "Delete failed."); }
  };

  const addAward = async (scholarshipId: string) => {
    if (!awardStudentId.trim() || !awardAmount) { showToast("error", "Student ID and amount are required."); return; }
    try {
      const res = await axios.post(`${API_BASE}/api/scholarships/${scholarshipId}/awards`, { studentId: awardStudentId.trim(), amountAwarded: awardAmount }, getAuthHeaders());
      if (res.data.success) { showToast("success", "Award added."); setAwardStudentId(""); setAwardAmount(""); await fetchItems(); }
    } catch (err: any) { showToast("error", err?.response?.data?.message || "Failed to add award."); }
  };

  const updateAwardStatus = async (awardId: string, status: string) => {
    try {
      const res = await axios.put(`${API_BASE}/api/scholarships/awards/${awardId}`, { status }, getAuthHeaders());
      if (res.data.success) { showToast("success", "Updated."); await fetchItems(); }
    } catch (err: any) { showToast("error", err?.response?.data?.message || "Update failed."); }
  };

  if (loading) return <div className="p-6 text-sm text-gray-500">Loading scholarships…</div>;

  return (
    <div className="p-6 max-w-7xl mx-auto space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold text-gray-900 flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-primary-100 flex items-center justify-center"><Award className="w-5 h-5 text-primary-600" /></div>
          Scholarships
        </h1>
        <button onClick={() => setModalOpen(true)} className="inline-flex items-center gap-2 px-5 py-2.5 bg-primary-600 text-white text-sm font-medium rounded-xl hover:bg-primary-700"><Plus className="w-4 h-4" /> Add Scholarship</button>
      </div>

      <div className="fixed bottom-6 right-6 z-[60] flex flex-col gap-2">
        {toasts.map((t) => (
          <div key={t.id} className={`flex items-center gap-3 px-4 py-3 rounded-xl shadow-lg text-sm font-medium ${t.type === "success" ? "bg-emerald-50 text-emerald-800 border border-emerald-200" : "bg-red-50 text-red-800 border border-red-200"}`}>
            {t.type === "success" ? <CheckCircle className="w-4 h-4 text-emerald-500" /> : <XCircle className="w-4 h-4 text-red-500" />}<span>{t.message}</span>
          </div>
        ))}
      </div>

      <div className="space-y-3">
        {items.length === 0 && <div className="bg-white rounded-2xl border border-gray-100 p-12 text-center text-sm text-gray-500">No scholarships created yet.</div>}
        {items.map((s) => (
          <div key={s.id} className="bg-white rounded-2xl shadow-sm border border-gray-100 overflow-hidden">
            <div className="flex items-center justify-between px-5 py-4 cursor-pointer" onClick={() => setExpanded(expanded === s.id ? null : s.id)}>
              <div>
                <div className="flex items-center gap-2">
                  <span className="font-semibold text-gray-800">{s.name}</span>
                  <span className="text-xs font-medium px-2 py-0.5 rounded-full bg-indigo-100 text-indigo-700">{s.type}</span>
                </div>
                <p className="text-xs text-gray-500 mt-1">₹{s.amount} · {s.criteria || "No criteria set"} · {s.awards?.length || 0} award(s)</p>
              </div>
              <div className="flex items-center gap-1">
                <button onClick={(e) => { e.stopPropagation(); remove(s); }} className="p-2 text-gray-400 hover:text-red-600 hover:bg-red-50 rounded-lg"><Trash2 className="w-4 h-4" /></button>
                {expanded === s.id ? <ChevronUp className="w-4 h-4 text-gray-400" /> : <ChevronDown className="w-4 h-4 text-gray-400" />}
              </div>
            </div>
            {expanded === s.id && (
              <div className="border-t border-gray-100 p-5 space-y-3">
                <div className="flex gap-2">
                  <input value={awardStudentId} onChange={(e) => setAwardStudentId(e.target.value)} placeholder="Student ID" className="flex-1 px-3 py-2 text-sm border border-gray-300 rounded-lg outline-none focus:ring-2 focus:ring-primary-500" />
                  <input value={awardAmount} onChange={(e) => setAwardAmount(e.target.value)} placeholder="Amount" type="number" className="w-32 px-3 py-2 text-sm border border-gray-300 rounded-lg outline-none focus:ring-2 focus:ring-primary-500" />
                  <button onClick={() => addAward(s.id)} className="px-4 py-2 bg-primary-600 text-white text-sm rounded-lg hover:bg-primary-700">Award</button>
                </div>
                {s.awards?.length ? (
                  <table className="w-full text-sm">
                    <thead><tr className="text-left text-gray-500 text-xs uppercase"><th className="py-1">Student ID</th><th className="py-1">Amount</th><th className="py-1">Status</th></tr></thead>
                    <tbody>
                      {s.awards.map((a) => (
                        <tr key={a.id} className="border-t border-gray-50">
                          <td className="py-2 text-gray-700">{a.studentId}</td>
                          <td className="py-2 text-gray-500">₹{a.amountAwarded}</td>
                          <td className="py-2">
                            <select value={a.status} onChange={(e) => updateAwardStatus(a.id, e.target.value)} className={`text-xs font-medium rounded-full px-2 py-1 border-0 ${STATUS_COLORS[a.status] || "bg-gray-100 text-gray-600"}`}>
                              <option value="PENDING">Pending</option><option value="APPROVED">Approved</option><option value="REJECTED">Rejected</option><option value="DISBURSED">Disbursed</option>
                            </select>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                ) : <p className="text-xs text-gray-400">No students awarded yet.</p>}
              </div>
            )}
          </div>
        ))}
      </div>

      {/* Blueprint v1.0 §2.3 — Caution Deposit Refunds + Bonafide Letters */}
      <div className="grid md:grid-cols-2 gap-5">
        <div className="bg-white rounded-2xl shadow-sm border border-gray-100 p-5">
          <h3 className="font-semibold text-gray-800 flex items-center gap-2 mb-3"><Banknote className="w-4 h-4" /> Caution Deposit Refunds</h3>
          <div className="flex gap-2 mb-3">
            <input value={refundForm.studentId} onChange={(e) => setRefundForm({ ...refundForm, studentId: e.target.value })} placeholder="Student ID" className="flex-1 px-2 py-1.5 text-xs border border-gray-300 rounded-lg" />
            <input type="number" value={refundForm.amount} onChange={(e) => setRefundForm({ ...refundForm, amount: e.target.value })} placeholder="Amount" className="w-24 px-2 py-1.5 text-xs border border-gray-300 rounded-lg" />
            <button onClick={submitRefund} className="px-3 py-1.5 bg-primary-600 text-white text-xs rounded-lg hover:bg-primary-700">Request</button>
          </div>
          <table className="w-full text-sm">
            <thead><tr className="text-left text-gray-500 text-xs uppercase"><th className="py-1">Student</th><th className="py-1">Amount</th><th className="py-1">Status</th><th className="py-1"></th></tr></thead>
            <tbody>
              {cautionRefunds.map((r) => (
                <tr key={r.id} className="border-t border-gray-50">
                  <td className="py-2 text-gray-400 text-xs">{r.studentId.slice(-6)}</td>
                  <td className="py-2 text-gray-700">₹{r.amount.toLocaleString()}</td>
                  <td className="py-2 text-gray-500">{r.status}</td>
                  <td className="py-2 text-right">{r.status === "APPROVED" && <button onClick={() => markRefundPaid(r.id)} className="text-xs text-emerald-600 hover:underline">Mark Paid</button>}</td>
                </tr>
              ))}
              {cautionRefunds.length === 0 && <tr><td colSpan={4} className="text-center text-gray-400 py-6">No refund requests yet.</td></tr>}
            </tbody>
          </table>
        </div>
        <div className="bg-white rounded-2xl shadow-sm border border-gray-100 p-5">
          <h3 className="font-semibold text-gray-800 flex items-center gap-2 mb-3"><FileText className="w-4 h-4" /> Education Loan Bonafide Letters</h3>
          <div className="flex gap-2 mb-3">
            <input value={letterForm.studentId} onChange={(e) => setLetterForm({ ...letterForm, studentId: e.target.value })} placeholder="Student ID" className="flex-1 min-w-[90px] px-2 py-1.5 text-xs border border-gray-300 rounded-lg" />
            <input value={letterForm.bankName} onChange={(e) => setLetterForm({ ...letterForm, bankName: e.target.value })} placeholder="Bank name" className="flex-1 min-w-[90px] px-2 py-1.5 text-xs border border-gray-300 rounded-lg" />
            <button onClick={submitLetter} className="px-3 py-1.5 bg-primary-600 text-white text-xs rounded-lg hover:bg-primary-700">Request</button>
          </div>
          <table className="w-full text-sm">
            <thead><tr className="text-left text-gray-500 text-xs uppercase"><th className="py-1">Student</th><th className="py-1">Bank</th><th className="py-1">Status</th><th className="py-1"></th></tr></thead>
            <tbody>
              {bonafideLetters.map((l) => (
                <tr key={l.id} className="border-t border-gray-50">
                  <td className="py-2 text-gray-400 text-xs">{l.studentId.slice(-6)}</td>
                  <td className="py-2 text-gray-700">{l.bankName || "—"}</td>
                  <td className="py-2 text-gray-500">{l.status}</td>
                  <td className="py-2 text-right">{l.status === "REQUESTED" && <button onClick={() => markLetterIssued(l.id)} className="text-xs text-emerald-600 hover:underline">Issue</button>}</td>
                </tr>
              ))}
              {bonafideLetters.length === 0 && <tr><td colSpan={4} className="text-center text-gray-400 py-6">No letter requests yet.</td></tr>}
            </tbody>
          </table>
        </div>
      </div>

      {modalOpen && (
        <div className="fixed inset-0 bg-black/40 z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-xl w-full max-w-md">
            <div className="flex items-center justify-between px-6 py-4 border-b"><h3 className="text-lg font-semibold">Add Scholarship</h3>
              <button onClick={() => setModalOpen(false)} className="text-gray-400 hover:text-gray-600"><X className="w-5 h-5" /></button></div>
            <form onSubmit={submit} className="p-6 space-y-4">
              <div><label className="block text-sm font-medium text-gray-700 mb-1.5">Name *</label>
                <input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} className="w-full px-3 py-2.5 text-sm border border-gray-300 rounded-xl outline-none focus:ring-2 focus:ring-primary-500" autoFocus /></div>
              <div><label className="block text-sm font-medium text-gray-700 mb-1.5">Provider *</label>
                <input value={form.provider} onChange={(e) => setForm({ ...form, provider: e.target.value })} placeholder="e.g. Government of India, Alumni Fund" className="w-full px-3 py-2.5 text-sm border border-gray-300 rounded-xl outline-none focus:ring-2 focus:ring-primary-500" /></div>
              <div className="grid grid-cols-2 gap-4">
                <div><label className="block text-sm font-medium text-gray-700 mb-1.5">Type</label>
                  <select value={form.type} onChange={(e) => setForm({ ...form, type: e.target.value })} className="w-full px-3 py-2.5 text-sm border border-gray-300 rounded-xl outline-none focus:ring-2 focus:ring-primary-500">
                    <option value="MERIT">Merit</option><option value="NEED">Need-based</option><option value="SPORTS">Sports</option><option value="OTHER">Other</option>
                  </select></div>
                <div><label className="block text-sm font-medium text-gray-700 mb-1.5">Amount (₹) *</label>
                  <input type="number" value={form.amount} onChange={(e) => setForm({ ...form, amount: e.target.value })} className="w-full px-3 py-2.5 text-sm border border-gray-300 rounded-xl outline-none focus:ring-2 focus:ring-primary-500" /></div>
              </div>
              <div><label className="block text-sm font-medium text-gray-700 mb-1.5">Eligibility Criteria</label>
                <textarea value={form.criteria} onChange={(e) => setForm({ ...form, criteria: e.target.value })} rows={2} className="w-full px-3 py-2.5 text-sm border border-gray-300 rounded-xl outline-none focus:ring-2 focus:ring-primary-500" /></div>
              <div className="flex items-center justify-end gap-3 pt-2">
                <button type="button" onClick={() => setModalOpen(false)} className="px-4 py-2.5 text-sm font-medium text-gray-600 hover:bg-gray-50 rounded-xl">Cancel</button>
                <button type="submit" disabled={submitting} className="px-5 py-2.5 bg-primary-600 text-white text-sm font-medium rounded-xl hover:bg-primary-700 disabled:opacity-50 inline-flex items-center gap-2">
                  {submitting && <Loader2 className="w-4 h-4 animate-spin" />}Create
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

export default ScholarshipsPage;
