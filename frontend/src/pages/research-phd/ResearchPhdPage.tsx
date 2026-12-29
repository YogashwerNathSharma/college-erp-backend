import React, { useState, useEffect, useCallback } from "react";
import axios from "axios";
import { API_BASE_URL } from "../../config/api";
import { FlaskConical, Plus, X, CheckCircle, XCircle, Coins } from "lucide-react";

interface Scholar { id: string; studentId: string; supervisorId: string; researchArea: string; stage: string; plagiarismPct: number | null; }
interface Grant { id: string; agency: string; projectTitle: string; piTeacherId: string; sanctionedAmt: number; utilizedAmt: number; status: string; }
interface Toast { id: number; type: "success" | "error"; message: string; }
const API_BASE = API_BASE_URL;
const getAuthHeaders = () => ({ headers: { Authorization: `Bearer ${localStorage.getItem("token")}` } });
const STAGES = ["COURSEWORK", "SYNOPSIS", "RESEARCH", "THESIS", "VIVA", "AWARDED"];
const AGENCIES = ["UGC", "DST", "ICMR", "CSR", "INDUSTRY"];
const STAGE_COLORS: Record<string, string> = { COURSEWORK: "bg-gray-100 text-gray-600", SYNOPSIS: "bg-blue-100 text-blue-700", RESEARCH: "bg-indigo-100 text-indigo-700", THESIS: "bg-purple-100 text-purple-700", VIVA: "bg-amber-100 text-amber-700", AWARDED: "bg-emerald-100 text-emerald-700" };

const ResearchPhdPage: React.FC = () => {
  const [tab, setTab] = useState<"scholars" | "grants">("scholars");
  const [scholars, setScholars] = useState<Scholar[]>([]);
  const [grants, setGrants] = useState<Grant[]>([]);
  const [loading, setLoading] = useState(true);
  const [scholarModalOpen, setScholarModalOpen] = useState(false);
  const [scholarForm, setScholarForm] = useState({ studentId: "", supervisorId: "", researchArea: "", admittedAt: new Date().toISOString().slice(0, 10) });
  const [grantModalOpen, setGrantModalOpen] = useState(false);
  const [grantForm, setGrantForm] = useState({ agency: "UGC", projectTitle: "", piTeacherId: "", sanctionedAmt: "" });
  const [toasts, setToasts] = useState<Toast[]>([]);
  const toastIdRef = React.useRef(0);
  const showToast = useCallback((type: "success" | "error", message: string) => {
    const id = ++toastIdRef.current;
    setToasts((p) => [...p, { id, type, message }]);
    setTimeout(() => setToasts((p) => p.filter((t) => t.id !== id)), 4000);
  }, []);

  const fetchAll = useCallback(async () => {
    try {
      const [s, g] = await Promise.all([
        axios.get(`${API_BASE}/api/research/scholars`, getAuthHeaders()),
        axios.get(`${API_BASE}/api/research/grants`, getAuthHeaders()),
      ]);
      if (s.data.success) setScholars(s.data.data || []);
      if (g.data.success) setGrants(g.data.data || []);
    } catch { showToast("error", "Failed to load research data."); }
  }, [showToast]);

  useEffect(() => { (async () => { setLoading(true); await fetchAll(); setLoading(false); })(); }, [fetchAll]);

  const submitScholar = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!scholarForm.studentId.trim() || !scholarForm.supervisorId.trim() || !scholarForm.researchArea.trim()) { showToast("error", "All fields are required."); return; }
    try {
      const res = await axios.post(`${API_BASE}/api/research/scholars`, scholarForm, getAuthHeaders());
      if (res.data.success) { showToast("success", "Scholar admitted."); await fetchAll(); setScholarModalOpen(false); }
    } catch (err: any) { showToast("error", err?.response?.data?.message || "Failed to admit scholar."); }
  };

  const updateStage = async (id: string, stage: string) => {
    try {
      const res = await axios.put(`${API_BASE}/api/research/scholars/${id}/stage`, { stage }, getAuthHeaders());
      if (res.data.success) { showToast("success", "Stage updated."); await fetchAll(); }
    } catch (err: any) { showToast("error", err?.response?.data?.message || "Update failed."); }
  };

  const recordPlagiarism = async (id: string) => {
    const pct = prompt("Plagiarism % (from your external check tool)?");
    if (!pct) return;
    try {
      const res = await axios.post(`${API_BASE}/api/research/scholars/${id}/thesis/plagiarism`, { plagiarismPct: Number(pct) }, getAuthHeaders());
      if (res.data.success) { showToast("success", "Plagiarism % recorded."); await fetchAll(); }
    } catch (err: any) { showToast("error", err?.response?.data?.message || "Failed to record."); }
  };

  const submitGrant = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!grantForm.projectTitle.trim() || !grantForm.piTeacherId.trim() || !grantForm.sanctionedAmt) { showToast("error", "All fields are required."); return; }
    try {
      const res = await axios.post(`${API_BASE}/api/research/grants`, grantForm, getAuthHeaders());
      if (res.data.success) { showToast("success", "Grant created."); await fetchAll(); setGrantModalOpen(false); }
    } catch (err: any) { showToast("error", err?.response?.data?.message || "Failed to create grant."); }
  };

  const recordUtilization = async (id: string) => {
    const amount = prompt("Amount utilized now (₹)?");
    if (!amount) return;
    try {
      const res = await axios.post(`${API_BASE}/api/research/grants/${id}/utilize`, { amount: Number(amount) }, getAuthHeaders());
      if (res.data.success) { showToast("success", "Utilization recorded."); await fetchAll(); }
    } catch (err: any) { showToast("error", err?.response?.data?.message || "Failed to record."); }
  };

  if (loading) return <div className="p-6 text-sm text-gray-500">Loading research & PhD…</div>;

  return (
    <div className="p-6 max-w-7xl mx-auto space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold text-gray-900 flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-primary-100 flex items-center justify-center"><FlaskConical className="w-5 h-5 text-primary-600" /></div>
          Research & PhD
        </h1>
        <div className="flex gap-2">
          <button onClick={() => setTab(tab === "scholars" ? "grants" : "scholars")} className="px-4 py-2 text-sm font-medium border border-gray-300 rounded-xl hover:bg-gray-50">
            {tab === "scholars" ? "Grants" : "PhD Scholars"}
          </button>
          <button onClick={() => (tab === "scholars" ? setScholarModalOpen(true) : setGrantModalOpen(true))} className="inline-flex items-center gap-2 px-5 py-2.5 bg-primary-600 text-white text-sm font-medium rounded-xl hover:bg-primary-700">
            <Plus className="w-4 h-4" /> {tab === "scholars" ? "Admit Scholar" : "New Grant"}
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

      {tab === "scholars" ? (
        <div className="bg-white rounded-2xl shadow-sm border border-gray-100 overflow-hidden">
          {scholars.length === 0 ? (
            <div className="p-12 text-center text-sm text-gray-500">No PhD scholars admitted yet.</div>
          ) : (
            <table className="w-full text-sm">
              <thead><tr className="bg-gray-50 border-b text-left text-gray-500 text-xs uppercase">
                <th className="px-5 py-3">Student</th><th className="px-5 py-3">Supervisor</th><th className="px-5 py-3">Research Area</th>
                <th className="px-5 py-3">Stage</th><th className="px-5 py-3">Plagiarism %</th><th className="px-5 py-3 text-right">Actions</th>
              </tr></thead>
              <tbody className="divide-y divide-gray-50">
                {scholars.map((s) => (
                  <tr key={s.id} className="hover:bg-gray-50/60">
                    <td className="px-5 py-3.5 text-gray-700">{s.studentId}</td>
                    <td className="px-5 py-3.5 text-gray-500">{s.supervisorId}</td>
                    <td className="px-5 py-3.5 text-gray-800">{s.researchArea}</td>
                    <td className="px-5 py-3.5">
                      <select value={s.stage} onChange={(e) => updateStage(s.id, e.target.value)} className={`text-xs font-medium rounded-full px-2 py-1 border-0 ${STAGE_COLORS[s.stage]}`}>
                        {STAGES.map((st) => <option key={st} value={st}>{st}</option>)}
                      </select>
                    </td>
                    <td className="px-5 py-3.5 text-gray-500">{s.plagiarismPct ?? "—"}</td>
                    <td className="px-5 py-3.5 text-right">
                      {(s.stage === "THESIS" || s.stage === "VIVA") && <button onClick={() => recordPlagiarism(s.id)} className="text-xs text-primary-600 hover:underline">Record Plagiarism</button>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      ) : (
        <div className="bg-white rounded-2xl shadow-sm border border-gray-100 overflow-hidden">
          {grants.length === 0 ? (
            <div className="p-12 text-center text-sm text-gray-500">No research grants recorded yet.</div>
          ) : (
            <table className="w-full text-sm">
              <thead><tr className="bg-gray-50 border-b text-left text-gray-500 text-xs uppercase">
                <th className="px-5 py-3">Agency</th><th className="px-5 py-3">Project</th><th className="px-5 py-3">PI</th>
                <th className="px-5 py-3">Sanctioned</th><th className="px-5 py-3">Utilized</th><th className="px-5 py-3">Status</th><th className="px-5 py-3 text-right">Actions</th>
              </tr></thead>
              <tbody className="divide-y divide-gray-50">
                {grants.map((g) => (
                  <tr key={g.id} className="hover:bg-gray-50/60">
                    <td className="px-5 py-3.5"><span className="text-xs font-medium px-2 py-0.5 rounded-full bg-indigo-100 text-indigo-700">{g.agency}</span></td>
                    <td className="px-5 py-3.5 text-gray-800">{g.projectTitle}</td>
                    <td className="px-5 py-3.5 text-gray-500">{g.piTeacherId}</td>
                    <td className="px-5 py-3.5 text-gray-700">₹{g.sanctionedAmt}</td>
                    <td className="px-5 py-3.5 text-gray-500">₹{g.utilizedAmt}</td>
                    <td className="px-5 py-3.5 text-gray-500">{g.status}</td>
                    <td className="px-5 py-3.5 text-right"><button onClick={() => recordUtilization(g.id)} className="inline-flex items-center gap-1 text-xs text-primary-600 hover:underline"><Coins className="w-3.5 h-3.5" /> Record Spend</button></td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      )}

      {scholarModalOpen && (
        <div className="fixed inset-0 bg-black/40 z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-xl w-full max-w-md">
            <div className="flex items-center justify-between px-6 py-4 border-b"><h3 className="text-lg font-semibold">Admit PhD Scholar</h3>
              <button onClick={() => setScholarModalOpen(false)} className="text-gray-400 hover:text-gray-600"><X className="w-5 h-5" /></button></div>
            <form onSubmit={submitScholar} className="p-6 space-y-4">
              <input value={scholarForm.studentId} onChange={(e) => setScholarForm({ ...scholarForm, studentId: e.target.value })} placeholder="Student ID" className="w-full px-3 py-2.5 text-sm border border-gray-300 rounded-xl" autoFocus />
              <input value={scholarForm.supervisorId} onChange={(e) => setScholarForm({ ...scholarForm, supervisorId: e.target.value })} placeholder="Supervisor (Teacher) ID" className="w-full px-3 py-2.5 text-sm border border-gray-300 rounded-xl" />
              <input value={scholarForm.researchArea} onChange={(e) => setScholarForm({ ...scholarForm, researchArea: e.target.value })} placeholder="Research area" className="w-full px-3 py-2.5 text-sm border border-gray-300 rounded-xl" />
              <input type="date" value={scholarForm.admittedAt} onChange={(e) => setScholarForm({ ...scholarForm, admittedAt: e.target.value })} className="w-full px-3 py-2.5 text-sm border border-gray-300 rounded-xl" />
              <div className="flex items-center justify-end gap-3 pt-2">
                <button type="button" onClick={() => setScholarModalOpen(false)} className="px-4 py-2.5 text-sm font-medium text-gray-600 hover:bg-gray-50 rounded-xl">Cancel</button>
                <button type="submit" className="px-5 py-2.5 bg-primary-600 text-white text-sm font-medium rounded-xl hover:bg-primary-700">Admit</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {grantModalOpen && (
        <div className="fixed inset-0 bg-black/40 z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-xl w-full max-w-md">
            <div className="flex items-center justify-between px-6 py-4 border-b"><h3 className="text-lg font-semibold">New Research Grant</h3>
              <button onClick={() => setGrantModalOpen(false)} className="text-gray-400 hover:text-gray-600"><X className="w-5 h-5" /></button></div>
            <form onSubmit={submitGrant} className="p-6 space-y-4">
              <select value={grantForm.agency} onChange={(e) => setGrantForm({ ...grantForm, agency: e.target.value })} className="w-full px-3 py-2.5 text-sm border border-gray-300 rounded-xl">
                {AGENCIES.map((a) => <option key={a} value={a}>{a}</option>)}
              </select>
              <input value={grantForm.projectTitle} onChange={(e) => setGrantForm({ ...grantForm, projectTitle: e.target.value })} placeholder="Project title" className="w-full px-3 py-2.5 text-sm border border-gray-300 rounded-xl" />
              <input value={grantForm.piTeacherId} onChange={(e) => setGrantForm({ ...grantForm, piTeacherId: e.target.value })} placeholder="Principal Investigator (Teacher) ID" className="w-full px-3 py-2.5 text-sm border border-gray-300 rounded-xl" />
              <input type="number" value={grantForm.sanctionedAmt} onChange={(e) => setGrantForm({ ...grantForm, sanctionedAmt: e.target.value })} placeholder="Sanctioned amount (₹)" className="w-full px-3 py-2.5 text-sm border border-gray-300 rounded-xl" />
              <div className="flex items-center justify-end gap-3 pt-2">
                <button type="button" onClick={() => setGrantModalOpen(false)} className="px-4 py-2.5 text-sm font-medium text-gray-600 hover:bg-gray-50 rounded-xl">Cancel</button>
                <button type="submit" className="px-5 py-2.5 bg-primary-600 text-white text-sm font-medium rounded-xl hover:bg-primary-700">Create</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

export default ResearchPhdPage;
