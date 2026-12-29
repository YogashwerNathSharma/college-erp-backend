import React, { useState, useEffect, useCallback } from "react";
import axios from "axios";
import { API_BASE_URL } from "../../config/api";
import { Wallet, Plus, X, CheckCircle, XCircle, FileCheck, Gavel, ShoppingCart, Banknote } from "lucide-react";

interface LedgerEntry { id: string; entryType: string; category: string; amount: number; description: string | null; entryDate: string; grantId: string | null; }
interface UC { id: string; grantId: string; periodStart: string; periodEnd: string; totalUtilized: number; status: string; }
interface TenderT { id: string; title: string; estimatedValue: number; status: string; }
interface PO { id: string; vendorName: string; amount: number; status: string; tenderId: string | null; }
interface Stipend { id: string; scholarId: string; stipendType: string; amount: number; month: string; status: string; }
interface Toast { id: number; type: "success" | "error"; message: string; }
const API_BASE = API_BASE_URL;
const getAuthHeaders = () => ({ headers: { Authorization: `Bearer ${localStorage.getItem("token")}` } });

const TABS = [
  { key: "ledger", label: "Fund Ledger", icon: Wallet },
  { key: "uc", label: "Utilization Certificates", icon: FileCheck },
  { key: "tenders", label: "Tenders & POs", icon: Gavel },
  { key: "stipends", label: "JRF/SRF Stipends", icon: Banknote },
] as const;

const FundAccountingPage: React.FC = () => {
  const [tab, setTab] = useState<(typeof TABS)[number]["key"]>("ledger");
  const [loading, setLoading] = useState(true);
  const [ledger, setLedger] = useState<LedgerEntry[]>([]);
  const [ucs, setUcs] = useState<UC[]>([]);
  const [tenders, setTenders] = useState<TenderT[]>([]);
  const [pos, setPos] = useState<PO[]>([]);
  const [stipends, setStipends] = useState<Stipend[]>([]);

  const [ledgerModalOpen, setLedgerModalOpen] = useState(false);
  const [ledgerForm, setLedgerForm] = useState({ entryType: "EXPENSE", category: "", amount: "", description: "", entryDate: new Date().toISOString().slice(0, 10), grantId: "" });
  const [ucModalOpen, setUcModalOpen] = useState(false);
  const [ucForm, setUcForm] = useState({ grantId: "", periodStart: "", periodEnd: "" });
  const [tenderModalOpen, setTenderModalOpen] = useState(false);
  const [tenderForm, setTenderForm] = useState({ title: "", estimatedValue: "" });
  const [poModalOpen, setPoModalOpen] = useState(false);
  const [poForm, setPoForm] = useState({ vendorName: "", amount: "", tenderId: "" });
  const [stipendModalOpen, setStipendModalOpen] = useState(false);
  const [stipendForm, setStipendForm] = useState({ scholarId: "", stipendType: "JRF", amount: "", month: new Date().toISOString().slice(0, 7) });

  const [toasts, setToasts] = useState<Toast[]>([]);
  const toastIdRef = React.useRef(0);
  const showToast = useCallback((type: "success" | "error", message: string) => {
    const id = ++toastIdRef.current;
    setToasts((p) => [...p, { id, type, message }]);
    setTimeout(() => setToasts((p) => p.filter((t) => t.id !== id)), 4000);
  }, []);

  const loadAll = useCallback(async () => {
    try {
      const [l, u, t, p, s] = await Promise.all([
        axios.get(`${API_BASE}/api/fund-accounting/ledger`, getAuthHeaders()),
        axios.get(`${API_BASE}/api/fund-accounting/uc`, getAuthHeaders()),
        axios.get(`${API_BASE}/api/fund-accounting/tenders`, getAuthHeaders()),
        axios.get(`${API_BASE}/api/fund-accounting/purchase-orders`, getAuthHeaders()),
        axios.get(`${API_BASE}/api/fund-accounting/stipends`, getAuthHeaders()),
      ]);
      if (l.data.success) setLedger(l.data.data || []);
      if (u.data.success) setUcs(u.data.data || []);
      if (t.data.success) setTenders(t.data.data || []);
      if (p.data.success) setPos(p.data.data || []);
      if (s.data.success) setStipends(s.data.data || []);
    } catch { showToast("error", "Failed to load fund accounting data."); }
  }, [showToast]);

  useEffect(() => { (async () => { setLoading(true); await loadAll(); setLoading(false); })(); }, [loadAll]);

  const submitLedger = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!ledgerForm.category.trim() || !ledgerForm.amount) { showToast("error", "Category and amount are required."); return; }
    try {
      const payload = { ...ledgerForm, grantId: ledgerForm.grantId || undefined };
      const res = await axios.post(`${API_BASE}/api/fund-accounting/ledger`, payload, getAuthHeaders());
      if (res.data.success) { showToast("success", "Ledger entry recorded."); await loadAll(); setLedgerModalOpen(false); }
    } catch (err: any) { showToast("error", err?.response?.data?.message || "Failed to record entry."); }
  };

  const submitUc = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!ucForm.grantId.trim() || !ucForm.periodStart || !ucForm.periodEnd) { showToast("error", "Grant ID and period are required."); return; }
    try {
      const res = await axios.post(`${API_BASE}/api/fund-accounting/uc`, ucForm, getAuthHeaders());
      if (res.data.success) { showToast("success", "UC generated from ledger."); await loadAll(); setUcModalOpen(false); }
    } catch (err: any) { showToast("error", err?.response?.data?.message || "Failed to generate UC."); }
  };

  const submitTender = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!tenderForm.title.trim() || !tenderForm.estimatedValue) { showToast("error", "Title and estimated value are required."); return; }
    try {
      const res = await axios.post(`${API_BASE}/api/fund-accounting/tenders`, tenderForm, getAuthHeaders());
      if (res.data.success) { showToast("success", "Tender created (DRAFT)."); await loadAll(); setTenderModalOpen(false); }
    } catch (err: any) { showToast("error", err?.response?.data?.message || "Failed to create tender."); }
  };

  const tenderAction = async (id: string, action: "publish" | "award") => {
    try {
      const res = await axios.post(`${API_BASE}/api/fund-accounting/tenders/${id}/${action}`, {}, getAuthHeaders());
      if (res.data.success) { showToast("success", `Tender ${action === "publish" ? "published" : "awarded"}.`); await loadAll(); }
    } catch (err: any) { showToast("error", err?.response?.data?.message || "Action failed."); }
  };

  const submitPo = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!poForm.vendorName.trim() || !poForm.amount) { showToast("error", "Vendor name and amount are required."); return; }
    try {
      const payload = { ...poForm, tenderId: poForm.tenderId || undefined };
      const res = await axios.post(`${API_BASE}/api/fund-accounting/purchase-orders`, payload, getAuthHeaders());
      if (res.data.success) { showToast("success", "Purchase order raised."); await loadAll(); setPoModalOpen(false); }
    } catch (err: any) { showToast("error", err?.response?.data?.message || "Failed to raise PO."); }
  };

  const poAction = async (id: string, action: "grn" | "close") => {
    try {
      const res = await axios.post(`${API_BASE}/api/fund-accounting/purchase-orders/${id}/${action}`, {}, getAuthHeaders());
      if (res.data.success) { showToast("success", action === "grn" ? "GRN recorded." : "PO closed."); await loadAll(); }
    } catch (err: any) { showToast("error", err?.response?.data?.message || "Action failed."); }
  };

  const submitStipend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!stipendForm.scholarId.trim() || !stipendForm.amount) { showToast("error", "Scholar ID and amount are required."); return; }
    try {
      const res = await axios.post(`${API_BASE}/api/fund-accounting/stipends`, stipendForm, getAuthHeaders());
      if (res.data.success) { showToast("success", "Stipend record saved."); await loadAll(); setStipendModalOpen(false); }
    } catch (err: any) { showToast("error", err?.response?.data?.message || "Failed to save stipend."); }
  };

  const payStipend = async (id: string) => {
    try {
      const res = await axios.post(`${API_BASE}/api/fund-accounting/stipends/${id}/pay`, {}, getAuthHeaders());
      if (res.data.success) { showToast("success", "Stipend marked paid."); await loadAll(); }
    } catch (err: any) { showToast("error", err?.response?.data?.message || "Action failed."); }
  };

  if (loading) return <div className="p-6 text-sm text-gray-500">Loading fund accounting…</div>;

  return (
    <div className="p-6 max-w-7xl mx-auto space-y-6">
      <h1 className="text-2xl font-bold text-gray-900 flex items-center gap-3">
        <div className="w-10 h-10 rounded-xl bg-primary-100 flex items-center justify-center"><Wallet className="w-5 h-5 text-primary-600" /></div>
        Fund Accounting & Tenders
      </h1>

      <div className="fixed bottom-6 right-6 z-[60] flex flex-col gap-2">
        {toasts.map((t) => (
          <div key={t.id} className={`flex items-center gap-3 px-4 py-3 rounded-xl shadow-lg text-sm font-medium ${t.type === "success" ? "bg-emerald-50 text-emerald-800 border border-emerald-200" : "bg-red-50 text-red-800 border border-red-200"}`}>
            {t.type === "success" ? <CheckCircle className="w-4 h-4 text-emerald-500" /> : <XCircle className="w-4 h-4 text-red-500" />}<span>{t.message}</span>
          </div>
        ))}
      </div>

      <div className="flex gap-2 border-b border-gray-200">
        {TABS.map((t) => (
          <button key={t.key} onClick={() => setTab(t.key)} className={`flex items-center gap-2 px-4 py-2.5 text-sm font-medium border-b-2 -mb-px ${tab === t.key ? "border-primary-600 text-primary-600" : "border-transparent text-gray-500 hover:text-gray-700"}`}>
            <t.icon className="w-4 h-4" /> {t.label}
          </button>
        ))}
      </div>

      {tab === "ledger" && (
        <div className="bg-white rounded-2xl shadow-sm border border-gray-100 p-5">
          <div className="flex justify-end mb-3"><button onClick={() => setLedgerModalOpen(true)} className="inline-flex items-center gap-2 px-4 py-2 bg-primary-600 text-white text-sm font-medium rounded-xl hover:bg-primary-700"><Plus className="w-4 h-4" /> New Entry</button></div>
          <table className="w-full text-sm">
            <thead><tr className="text-left text-gray-500 text-xs uppercase"><th className="py-1">Date</th><th className="py-1">Type</th><th className="py-1">Category</th><th className="py-1">Amount</th><th className="py-1">Grant</th></tr></thead>
            <tbody>
              {ledger.map((e) => (
                <tr key={e.id} className="border-t border-gray-50">
                  <td className="py-2 text-gray-500">{e.entryDate.slice(0, 10)}</td>
                  <td className="py-2"><span className={e.entryType === "INCOME" ? "text-emerald-600" : "text-red-600"}>{e.entryType}</span></td>
                  <td className="py-2 text-gray-700">{e.category}</td>
                  <td className="py-2 text-gray-700">₹{e.amount.toLocaleString()}</td>
                  <td className="py-2 text-gray-400 text-xs">{e.grantId ? e.grantId.slice(-6) : "—"}</td>
                </tr>
              ))}
              {ledger.length === 0 && <tr><td colSpan={5} className="text-center text-gray-400 py-6">No ledger entries yet.</td></tr>}
            </tbody>
          </table>
        </div>
      )}

      {tab === "uc" && (
        <div className="bg-white rounded-2xl shadow-sm border border-gray-100 p-5">
          <div className="flex justify-end mb-3"><button onClick={() => setUcModalOpen(true)} className="inline-flex items-center gap-2 px-4 py-2 bg-primary-600 text-white text-sm font-medium rounded-xl hover:bg-primary-700"><Plus className="w-4 h-4" /> Generate UC</button></div>
          <table className="w-full text-sm">
            <thead><tr className="text-left text-gray-500 text-xs uppercase"><th className="py-1">Grant</th><th className="py-1">Period</th><th className="py-1">Utilized</th><th className="py-1">Status</th><th className="py-1"></th></tr></thead>
            <tbody>
              {ucs.map((u) => (
                <tr key={u.id} className="border-t border-gray-50">
                  <td className="py-2 text-gray-400 text-xs">{u.grantId.slice(-6)}</td>
                  <td className="py-2 text-gray-500">{u.periodStart.slice(0, 10)} → {u.periodEnd.slice(0, 10)}</td>
                  <td className="py-2 text-gray-700">₹{u.totalUtilized.toLocaleString()}</td>
                  <td className="py-2 text-gray-500">{u.status}</td>
                  <td className="py-2 text-right">
                    {u.status === "DRAFT" && <button onClick={async () => { await axios.post(`${API_BASE}/api/fund-accounting/uc/${u.id}/submit`, {}, getAuthHeaders()); showToast("success", "Submitted."); loadAll(); }} className="text-xs text-primary-600 hover:underline">Submit</button>}
                    {u.status === "SUBMITTED" && <button onClick={async () => { await axios.post(`${API_BASE}/api/fund-accounting/uc/${u.id}/approve`, {}, getAuthHeaders()); showToast("success", "Approved."); loadAll(); }} className="text-xs text-emerald-600 hover:underline">Approve</button>}
                  </td>
                </tr>
              ))}
              {ucs.length === 0 && <tr><td colSpan={5} className="text-center text-gray-400 py-6">No Utilization Certificates yet.</td></tr>}
            </tbody>
          </table>
        </div>
      )}

      {tab === "tenders" && (
        <div className="space-y-5">
          <div className="bg-white rounded-2xl shadow-sm border border-gray-100 p-5">
            <div className="flex justify-between items-center mb-3"><h3 className="font-semibold text-gray-800">Tenders</h3><button onClick={() => setTenderModalOpen(true)} className="inline-flex items-center gap-2 px-4 py-2 bg-primary-600 text-white text-sm font-medium rounded-xl hover:bg-primary-700"><Plus className="w-4 h-4" /> New Tender</button></div>
            <table className="w-full text-sm">
              <thead><tr className="text-left text-gray-500 text-xs uppercase"><th className="py-1">Title</th><th className="py-1">Est. Value</th><th className="py-1">Status</th><th className="py-1"></th></tr></thead>
              <tbody>
                {tenders.map((t) => (
                  <tr key={t.id} className="border-t border-gray-50">
                    <td className="py-2 text-gray-700">{t.title}</td>
                    <td className="py-2 text-gray-500">₹{t.estimatedValue.toLocaleString()}</td>
                    <td className="py-2 text-gray-500">{t.status}</td>
                    <td className="py-2 text-right">
                      {t.status === "DRAFT" && <button onClick={() => tenderAction(t.id, "publish")} className="text-xs text-primary-600 hover:underline">Publish</button>}
                      {t.status === "PUBLISHED" && <button onClick={() => tenderAction(t.id, "award")} className="text-xs text-emerald-600 hover:underline">Award</button>}
                    </td>
                  </tr>
                ))}
                {tenders.length === 0 && <tr><td colSpan={4} className="text-center text-gray-400 py-6">No tenders yet.</td></tr>}
              </tbody>
            </table>
          </div>
          <div className="bg-white rounded-2xl shadow-sm border border-gray-100 p-5">
            <div className="flex justify-between items-center mb-3"><h3 className="font-semibold text-gray-800 flex items-center gap-2"><ShoppingCart className="w-4 h-4" /> Purchase Orders</h3><button onClick={() => setPoModalOpen(true)} className="inline-flex items-center gap-2 px-4 py-2 bg-primary-600 text-white text-sm font-medium rounded-xl hover:bg-primary-700"><Plus className="w-4 h-4" /> Raise PO</button></div>
            <table className="w-full text-sm">
              <thead><tr className="text-left text-gray-500 text-xs uppercase"><th className="py-1">Vendor</th><th className="py-1">Amount</th><th className="py-1">Status</th><th className="py-1"></th></tr></thead>
              <tbody>
                {pos.map((p) => (
                  <tr key={p.id} className="border-t border-gray-50">
                    <td className="py-2 text-gray-700">{p.vendorName}</td>
                    <td className="py-2 text-gray-500">₹{p.amount.toLocaleString()}</td>
                    <td className="py-2 text-gray-500">{p.status}</td>
                    <td className="py-2 text-right">
                      {p.status === "ISSUED" && <button onClick={() => poAction(p.id, "grn")} className="text-xs text-primary-600 hover:underline">Record GRN</button>}
                      {p.status === "GRN_RECEIVED" && <button onClick={() => poAction(p.id, "close")} className="text-xs text-emerald-600 hover:underline">Close</button>}
                    </td>
                  </tr>
                ))}
                {pos.length === 0 && <tr><td colSpan={4} className="text-center text-gray-400 py-6">No purchase orders yet.</td></tr>}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {tab === "stipends" && (
        <div className="bg-white rounded-2xl shadow-sm border border-gray-100 p-5">
          <div className="flex justify-end mb-3"><button onClick={() => setStipendModalOpen(true)} className="inline-flex items-center gap-2 px-4 py-2 bg-primary-600 text-white text-sm font-medium rounded-xl hover:bg-primary-700"><Plus className="w-4 h-4" /> New / Update Stipend</button></div>
          <table className="w-full text-sm">
            <thead><tr className="text-left text-gray-500 text-xs uppercase"><th className="py-1">Scholar</th><th className="py-1">Type</th><th className="py-1">Month</th><th className="py-1">Amount</th><th className="py-1">Status</th><th className="py-1"></th></tr></thead>
            <tbody>
              {stipends.map((s) => (
                <tr key={s.id} className="border-t border-gray-50">
                  <td className="py-2 text-gray-400 text-xs">{s.scholarId.slice(-6)}</td>
                  <td className="py-2 text-gray-700">{s.stipendType}</td>
                  <td className="py-2 text-gray-500">{s.month}</td>
                  <td className="py-2 text-gray-700">₹{s.amount.toLocaleString()}</td>
                  <td className="py-2 text-gray-500">{s.status}</td>
                  <td className="py-2 text-right">{s.status === "PENDING" && <button onClick={() => payStipend(s.id)} className="text-xs text-emerald-600 hover:underline">Mark Paid</button>}</td>
                </tr>
              ))}
              {stipends.length === 0 && <tr><td colSpan={6} className="text-center text-gray-400 py-6">No stipend records yet.</td></tr>}
            </tbody>
          </table>
        </div>
      )}

      {ledgerModalOpen && (
        <div className="fixed inset-0 bg-black/40 z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-xl w-full max-w-sm">
            <div className="flex items-center justify-between px-6 py-4 border-b"><h3 className="text-lg font-semibold">New Ledger Entry</h3><button onClick={() => setLedgerModalOpen(false)} className="text-gray-400 hover:text-gray-600"><X className="w-5 h-5" /></button></div>
            <form onSubmit={submitLedger} className="p-6 space-y-4">
              <select value={ledgerForm.entryType} onChange={(e) => setLedgerForm({ ...ledgerForm, entryType: e.target.value })} className="w-full px-3 py-2.5 text-sm border border-gray-300 rounded-xl"><option value="INCOME">Income</option><option value="EXPENSE">Expense</option></select>
              <input value={ledgerForm.category} onChange={(e) => setLedgerForm({ ...ledgerForm, category: e.target.value })} placeholder="Category (e.g. Equipment)" className="w-full px-3 py-2.5 text-sm border border-gray-300 rounded-xl" autoFocus />
              <input type="number" value={ledgerForm.amount} onChange={(e) => setLedgerForm({ ...ledgerForm, amount: e.target.value })} placeholder="Amount" className="w-full px-3 py-2.5 text-sm border border-gray-300 rounded-xl" />
              <input type="date" value={ledgerForm.entryDate} onChange={(e) => setLedgerForm({ ...ledgerForm, entryDate: e.target.value })} className="w-full px-3 py-2.5 text-sm border border-gray-300 rounded-xl" />
              <input value={ledgerForm.grantId} onChange={(e) => setLedgerForm({ ...ledgerForm, grantId: e.target.value })} placeholder="Grant ID (optional)" className="w-full px-3 py-2.5 text-sm border border-gray-300 rounded-xl" />
              <textarea value={ledgerForm.description} onChange={(e) => setLedgerForm({ ...ledgerForm, description: e.target.value })} rows={2} placeholder="Description (optional)" className="w-full px-3 py-2.5 text-sm border border-gray-300 rounded-xl" />
              <div className="flex items-center justify-end gap-3 pt-2"><button type="button" onClick={() => setLedgerModalOpen(false)} className="px-4 py-2.5 text-sm font-medium text-gray-600 hover:bg-gray-50 rounded-xl">Cancel</button><button type="submit" className="px-5 py-2.5 bg-primary-600 text-white text-sm font-medium rounded-xl hover:bg-primary-700">Save</button></div>
            </form>
          </div>
        </div>
      )}

      {ucModalOpen && (
        <div className="fixed inset-0 bg-black/40 z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-xl w-full max-w-sm">
            <div className="flex items-center justify-between px-6 py-4 border-b"><h3 className="text-lg font-semibold">Generate UC</h3><button onClick={() => setUcModalOpen(false)} className="text-gray-400 hover:text-gray-600"><X className="w-5 h-5" /></button></div>
            <form onSubmit={submitUc} className="p-6 space-y-4">
              <input value={ucForm.grantId} onChange={(e) => setUcForm({ ...ucForm, grantId: e.target.value })} placeholder="Grant ID" className="w-full px-3 py-2.5 text-sm border border-gray-300 rounded-xl" autoFocus />
              <input type="date" value={ucForm.periodStart} onChange={(e) => setUcForm({ ...ucForm, periodStart: e.target.value })} className="w-full px-3 py-2.5 text-sm border border-gray-300 rounded-xl" />
              <input type="date" value={ucForm.periodEnd} onChange={(e) => setUcForm({ ...ucForm, periodEnd: e.target.value })} className="w-full px-3 py-2.5 text-sm border border-gray-300 rounded-xl" />
              <p className="text-xs text-gray-400">Total utilized is computed automatically from EXPENSE ledger entries in this period — not manually entered.</p>
              <div className="flex items-center justify-end gap-3 pt-2"><button type="button" onClick={() => setUcModalOpen(false)} className="px-4 py-2.5 text-sm font-medium text-gray-600 hover:bg-gray-50 rounded-xl">Cancel</button><button type="submit" className="px-5 py-2.5 bg-primary-600 text-white text-sm font-medium rounded-xl hover:bg-primary-700">Generate</button></div>
            </form>
          </div>
        </div>
      )}

      {tenderModalOpen && (
        <div className="fixed inset-0 bg-black/40 z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-xl w-full max-w-sm">
            <div className="flex items-center justify-between px-6 py-4 border-b"><h3 className="text-lg font-semibold">New Tender</h3><button onClick={() => setTenderModalOpen(false)} className="text-gray-400 hover:text-gray-600"><X className="w-5 h-5" /></button></div>
            <form onSubmit={submitTender} className="p-6 space-y-4">
              <input value={tenderForm.title} onChange={(e) => setTenderForm({ ...tenderForm, title: e.target.value })} placeholder="Tender title" className="w-full px-3 py-2.5 text-sm border border-gray-300 rounded-xl" autoFocus />
              <input type="number" value={tenderForm.estimatedValue} onChange={(e) => setTenderForm({ ...tenderForm, estimatedValue: e.target.value })} placeholder="Estimated value" className="w-full px-3 py-2.5 text-sm border border-gray-300 rounded-xl" />
              <div className="flex items-center justify-end gap-3 pt-2"><button type="button" onClick={() => setTenderModalOpen(false)} className="px-4 py-2.5 text-sm font-medium text-gray-600 hover:bg-gray-50 rounded-xl">Cancel</button><button type="submit" className="px-5 py-2.5 bg-primary-600 text-white text-sm font-medium rounded-xl hover:bg-primary-700">Create</button></div>
            </form>
          </div>
        </div>
      )}

      {poModalOpen && (
        <div className="fixed inset-0 bg-black/40 z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-xl w-full max-w-sm">
            <div className="flex items-center justify-between px-6 py-4 border-b"><h3 className="text-lg font-semibold">Raise Purchase Order</h3><button onClick={() => setPoModalOpen(false)} className="text-gray-400 hover:text-gray-600"><X className="w-5 h-5" /></button></div>
            <form onSubmit={submitPo} className="p-6 space-y-4">
              <input value={poForm.vendorName} onChange={(e) => setPoForm({ ...poForm, vendorName: e.target.value })} placeholder="Vendor name" className="w-full px-3 py-2.5 text-sm border border-gray-300 rounded-xl" autoFocus />
              <input type="number" value={poForm.amount} onChange={(e) => setPoForm({ ...poForm, amount: e.target.value })} placeholder="Amount" className="w-full px-3 py-2.5 text-sm border border-gray-300 rounded-xl" />
              <input value={poForm.tenderId} onChange={(e) => setPoForm({ ...poForm, tenderId: e.target.value })} placeholder="Tender ID (optional — must be AWARDED)" className="w-full px-3 py-2.5 text-sm border border-gray-300 rounded-xl" />
              <div className="flex items-center justify-end gap-3 pt-2"><button type="button" onClick={() => setPoModalOpen(false)} className="px-4 py-2.5 text-sm font-medium text-gray-600 hover:bg-gray-50 rounded-xl">Cancel</button><button type="submit" className="px-5 py-2.5 bg-primary-600 text-white text-sm font-medium rounded-xl hover:bg-primary-700">Raise PO</button></div>
            </form>
          </div>
        </div>
      )}

      {stipendModalOpen && (
        <div className="fixed inset-0 bg-black/40 z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-xl w-full max-w-sm">
            <div className="flex items-center justify-between px-6 py-4 border-b"><h3 className="text-lg font-semibold">New / Update Stipend</h3><button onClick={() => setStipendModalOpen(false)} className="text-gray-400 hover:text-gray-600"><X className="w-5 h-5" /></button></div>
            <form onSubmit={submitStipend} className="p-6 space-y-4">
              <input value={stipendForm.scholarId} onChange={(e) => setStipendForm({ ...stipendForm, scholarId: e.target.value })} placeholder="Scholar ID" className="w-full px-3 py-2.5 text-sm border border-gray-300 rounded-xl" autoFocus />
              <select value={stipendForm.stipendType} onChange={(e) => setStipendForm({ ...stipendForm, stipendType: e.target.value })} className="w-full px-3 py-2.5 text-sm border border-gray-300 rounded-xl"><option value="JRF">JRF</option><option value="SRF">SRF</option></select>
              <input type="number" value={stipendForm.amount} onChange={(e) => setStipendForm({ ...stipendForm, amount: e.target.value })} placeholder="Amount" className="w-full px-3 py-2.5 text-sm border border-gray-300 rounded-xl" />
              <input type="month" value={stipendForm.month} onChange={(e) => setStipendForm({ ...stipendForm, month: e.target.value })} className="w-full px-3 py-2.5 text-sm border border-gray-300 rounded-xl" />
              <div className="flex items-center justify-end gap-3 pt-2"><button type="button" onClick={() => setStipendModalOpen(false)} className="px-4 py-2.5 text-sm font-medium text-gray-600 hover:bg-gray-50 rounded-xl">Cancel</button><button type="submit" className="px-5 py-2.5 bg-primary-600 text-white text-sm font-medium rounded-xl hover:bg-primary-700">Save</button></div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

export default FundAccountingPage;
