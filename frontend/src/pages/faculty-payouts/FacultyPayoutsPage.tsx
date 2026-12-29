import React, { useState, useEffect, useCallback } from "react";
import axios from "axios";
import { API_BASE_URL } from "../../config/api";
import { Wallet2, Plus, X, CheckCircle, XCircle, Calculator } from "lucide-react";

interface Rule { id: string; teacherId: string; model: string; rateAmount: number; effectiveFrom: string; isActive: boolean; }
interface Statement { id: string; teacherId: string; month: string; model: string; rateAmount: number; unitsWorked: number; computedAmount: number; status: string; }
interface Toast { id: number; type: "success" | "error"; message: string; }
const API_BASE = API_BASE_URL;
const getAuthHeaders = () => ({ headers: { Authorization: `Bearer ${localStorage.getItem("token")}` } });
const STATUS_COLORS: Record<string, string> = { DRAFT: "bg-gray-100 text-gray-600", APPROVED: "bg-amber-100 text-amber-700", PAID: "bg-emerald-100 text-emerald-700" };
const thisMonth = () => new Date().toISOString().slice(0, 7);

const FacultyPayoutsPage: React.FC = () => {
  const [tab, setTab] = useState<"rules" | "statements">("statements");
  const [rules, setRules] = useState<Rule[]>([]);
  const [statements, setStatements] = useState<Statement[]>([]);
  const [loading, setLoading] = useState(true);
  const [ruleModalOpen, setRuleModalOpen] = useState(false);
  const [ruleForm, setRuleForm] = useState({ teacherId: "", model: "PER_LECTURE", rateAmount: "", effectiveFrom: new Date().toISOString().slice(0, 10) });
  const [calcModalOpen, setCalcModalOpen] = useState(false);
  const [calcForm, setCalcForm] = useState({ teacherId: "", month: thisMonth(), unitsWorked: "" });
  const [toasts, setToasts] = useState<Toast[]>([]);
  const toastIdRef = React.useRef(0);
  const showToast = useCallback((type: "success" | "error", message: string) => {
    const id = ++toastIdRef.current;
    setToasts((p) => [...p, { id, type, message }]);
    setTimeout(() => setToasts((p) => p.filter((t) => t.id !== id)), 4000);
  }, []);

  const fetchRules = useCallback(async () => {
    try { const res = await axios.get(`${API_BASE}/api/faculty-payouts/rules`, getAuthHeaders()); if (res.data.success) setRules(res.data.data || []); }
    catch { showToast("error", "Failed to load rules."); }
  }, [showToast]);

  const fetchStatements = useCallback(async () => {
    try { const res = await axios.get(`${API_BASE}/api/faculty-payouts/statements`, getAuthHeaders()); if (res.data.success) setStatements(res.data.data || []); }
    catch { showToast("error", "Failed to load statements."); }
  }, [showToast]);

  useEffect(() => { (async () => { setLoading(true); await Promise.all([fetchRules(), fetchStatements()]); setLoading(false); })(); }, [fetchRules, fetchStatements]);

  const submitRule = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!ruleForm.teacherId.trim() || !ruleForm.rateAmount) { showToast("error", "Teacher ID and rate are required."); return; }
    try {
      const res = await axios.post(`${API_BASE}/api/faculty-payouts/rules`, ruleForm, getAuthHeaders());
      if (res.data.success) { showToast("success", "Payout rule saved."); await fetchRules(); setRuleModalOpen(false); }
    } catch (err: any) { showToast("error", err?.response?.data?.message || "Failed to save rule."); }
  };

  const submitCalc = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!calcForm.teacherId.trim() || !calcForm.month) { showToast("error", "Teacher ID and month are required."); return; }
    try {
      const res = await axios.post(`${API_BASE}/api/faculty-payouts/calculate-monthly`, calcForm, getAuthHeaders());
      if (res.data.success) { showToast("success", `Computed: ₹${res.data.data.computedAmount}`); await fetchStatements(); setCalcModalOpen(false); setTab("statements"); }
    } catch (err: any) { showToast("error", err?.response?.data?.message || "Calculation failed."); }
  };

  const approve = async (id: string) => {
    try { const res = await axios.post(`${API_BASE}/api/faculty-payouts/statements/${id}/approve`, {}, getAuthHeaders()); if (res.data.success) { showToast("success", "Approved."); await fetchStatements(); } }
    catch (err: any) { showToast("error", err?.response?.data?.message || "Approve failed."); }
  };

  const markPaid = async (id: string) => {
    try { const res = await axios.post(`${API_BASE}/api/faculty-payouts/statements/${id}/mark-paid`, {}, getAuthHeaders()); if (res.data.success) { showToast("success", "Marked paid."); await fetchStatements(); } }
    catch (err: any) { showToast("error", err?.response?.data?.message || "Failed to mark paid."); }
  };

  if (loading) return <div className="p-6 text-sm text-gray-500">Loading faculty payouts…</div>;

  return (
    <div className="p-6 max-w-7xl mx-auto space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold text-gray-900 flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-primary-100 flex items-center justify-center"><Wallet2 className="w-5 h-5 text-primary-600" /></div>
          Faculty Payouts
        </h1>
        <div className="flex gap-2">
          <button onClick={() => setTab(tab === "statements" ? "rules" : "statements")} className="px-4 py-2 text-sm font-medium border border-gray-300 rounded-xl hover:bg-gray-50">
            {tab === "statements" ? "Payout Rules" : "Statements"}
          </button>
          <button onClick={() => (tab === "rules" ? setRuleModalOpen(true) : setCalcModalOpen(true))} className="inline-flex items-center gap-2 px-5 py-2.5 bg-primary-600 text-white text-sm font-medium rounded-xl hover:bg-primary-700">
            {tab === "rules" ? <><Plus className="w-4 h-4" /> New Rule</> : <><Calculator className="w-4 h-4" /> Calculate Month</>}
          </button>
        </div>
      </div>

      <div className="fixed bottom-6 right-6 z-[60] flex flex-col gap-2">
        {toasts.map((t) => (
          <div key={t.id} className={`flex items-center gap-3 px-4 py-3 rounded-xl shadow-lg text-sm font-medium ${t.type === "success" ? "bg-emerald-50 text-emerald-800 border border-emerald-200" : "bg-red-50 text-red-800 border border-red-200"}`}>
            {t.type === "success" ? <CheckCircle className="w-4 h-4 text-emerald-500" /> : <XCircle className="w-4 h-4 text-red-500" />}<span>{t.message}</span>
          </div>
        ))}
      </div>

      <div className="bg-white rounded-2xl shadow-sm border border-gray-100 overflow-hidden">
        {tab === "statements" ? (
          statements.length === 0 ? (
            <div className="p-12 text-center text-sm text-gray-500">No payout statements yet.</div>
          ) : (
            <table className="w-full text-sm">
              <thead><tr className="bg-gray-50 border-b text-left text-gray-500 text-xs uppercase">
                <th className="px-5 py-3">Teacher</th><th className="px-5 py-3">Month</th><th className="px-5 py-3">Model</th>
                <th className="px-5 py-3">Units</th><th className="px-5 py-3">Amount</th><th className="px-5 py-3">Status</th><th className="px-5 py-3 text-right">Actions</th>
              </tr></thead>
              <tbody className="divide-y divide-gray-50">
                {statements.map((s) => (
                  <tr key={s.id} className="hover:bg-gray-50/60">
                    <td className="px-5 py-3.5 text-gray-700">{s.teacherId}</td>
                    <td className="px-5 py-3.5 text-gray-500">{s.month}</td>
                    <td className="px-5 py-3.5 text-gray-500">{s.model}</td>
                    <td className="px-5 py-3.5 text-gray-500">{s.unitsWorked}</td>
                    <td className="px-5 py-3.5 font-medium text-gray-800">₹{s.computedAmount}</td>
                    <td className="px-5 py-3.5"><span className={`text-xs font-medium px-2 py-0.5 rounded-full ${STATUS_COLORS[s.status]}`}>{s.status}</span></td>
                    <td className="px-5 py-3.5 text-right">
                      {s.status === "DRAFT" && <button onClick={() => approve(s.id)} className="text-xs text-primary-600 hover:underline">Approve</button>}
                      {s.status === "APPROVED" && <button onClick={() => markPaid(s.id)} className="text-xs text-emerald-600 hover:underline">Mark Paid</button>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )
        ) : rules.length === 0 ? (
          <div className="p-12 text-center text-sm text-gray-500">No payout rules yet.</div>
        ) : (
          <table className="w-full text-sm">
            <thead><tr className="bg-gray-50 border-b text-left text-gray-500 text-xs uppercase">
              <th className="px-5 py-3">Teacher</th><th className="px-5 py-3">Model</th><th className="px-5 py-3">Rate</th><th className="px-5 py-3">Effective From</th><th className="px-5 py-3">Active</th>
            </tr></thead>
            <tbody className="divide-y divide-gray-50">
              {rules.map((r) => (
                <tr key={r.id} className="hover:bg-gray-50/60">
                  <td className="px-5 py-3.5 text-gray-700">{r.teacherId}</td>
                  <td className="px-5 py-3.5 text-gray-500">{r.model}</td>
                  <td className="px-5 py-3.5 text-gray-500">₹{r.rateAmount}</td>
                  <td className="px-5 py-3.5 text-gray-500">{r.effectiveFrom?.slice(0, 10)}</td>
                  <td className="px-5 py-3.5 text-gray-500">{r.isActive ? "Yes" : "No"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      {ruleModalOpen && (
        <div className="fixed inset-0 bg-black/40 z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-xl w-full max-w-md">
            <div className="flex items-center justify-between px-6 py-4 border-b"><h3 className="text-lg font-semibold">New Payout Rule</h3>
              <button onClick={() => setRuleModalOpen(false)} className="text-gray-400 hover:text-gray-600"><X className="w-5 h-5" /></button></div>
            <form onSubmit={submitRule} className="p-6 space-y-4">
              <input value={ruleForm.teacherId} onChange={(e) => setRuleForm({ ...ruleForm, teacherId: e.target.value })} placeholder="Teacher ID" className="w-full px-3 py-2.5 text-sm border border-gray-300 rounded-xl" autoFocus />
              <select value={ruleForm.model} onChange={(e) => setRuleForm({ ...ruleForm, model: e.target.value })} className="w-full px-3 py-2.5 text-sm border border-gray-300 rounded-xl">
                <option value="SALARIED">Salaried (flat monthly)</option><option value="PER_LECTURE">Per Lecture</option><option value="HOURLY">Hourly</option>
              </select>
              <input type="number" value={ruleForm.rateAmount} onChange={(e) => setRuleForm({ ...ruleForm, rateAmount: e.target.value })} placeholder="Rate amount (₹)" className="w-full px-3 py-2.5 text-sm border border-gray-300 rounded-xl" />
              <input type="date" value={ruleForm.effectiveFrom} onChange={(e) => setRuleForm({ ...ruleForm, effectiveFrom: e.target.value })} className="w-full px-3 py-2.5 text-sm border border-gray-300 rounded-xl" />
              <div className="flex items-center justify-end gap-3 pt-2">
                <button type="button" onClick={() => setRuleModalOpen(false)} className="px-4 py-2.5 text-sm font-medium text-gray-600 hover:bg-gray-50 rounded-xl">Cancel</button>
                <button type="submit" className="px-5 py-2.5 bg-primary-600 text-white text-sm font-medium rounded-xl hover:bg-primary-700">Save</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {calcModalOpen && (
        <div className="fixed inset-0 bg-black/40 z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-xl w-full max-w-md">
            <div className="flex items-center justify-between px-6 py-4 border-b"><h3 className="text-lg font-semibold">Calculate Monthly Payout</h3>
              <button onClick={() => setCalcModalOpen(false)} className="text-gray-400 hover:text-gray-600"><X className="w-5 h-5" /></button></div>
            <form onSubmit={submitCalc} className="p-6 space-y-4">
              <input value={calcForm.teacherId} onChange={(e) => setCalcForm({ ...calcForm, teacherId: e.target.value })} placeholder="Teacher ID" className="w-full px-3 py-2.5 text-sm border border-gray-300 rounded-xl" autoFocus />
              <input type="month" value={calcForm.month} onChange={(e) => setCalcForm({ ...calcForm, month: e.target.value })} className="w-full px-3 py-2.5 text-sm border border-gray-300 rounded-xl" />
              <input type="number" value={calcForm.unitsWorked} onChange={(e) => setCalcForm({ ...calcForm, unitsWorked: e.target.value })} placeholder="Lectures/Hours worked (ignored for Salaried)" className="w-full px-3 py-2.5 text-sm border border-gray-300 rounded-xl" />
              <div className="flex items-center justify-end gap-3 pt-2">
                <button type="button" onClick={() => setCalcModalOpen(false)} className="px-4 py-2.5 text-sm font-medium text-gray-600 hover:bg-gray-50 rounded-xl">Cancel</button>
                <button type="submit" className="px-5 py-2.5 bg-primary-600 text-white text-sm font-medium rounded-xl hover:bg-primary-700">Calculate</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

export default FacultyPayoutsPage;
