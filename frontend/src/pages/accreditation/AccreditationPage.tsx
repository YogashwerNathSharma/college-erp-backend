import React, { useState, useEffect, useCallback } from "react";
import axios from "axios";
import { API_BASE_URL } from "../../config/api";
import { ShieldCheck, Plus, X, CheckCircle, XCircle, Calculator, FileDown, Users2 } from "lucide-react";

interface Evidence { id: string; category: string; criteriaCode: string | null; title: string; fileUrl: string | null; }
interface Committee { id: string; name: string; membersJson: any[]; isActive: boolean; }
interface Toast { id: number; type: "success" | "error"; message: string; }
const API_BASE = API_BASE_URL;
const getAuthHeaders = () => ({ headers: { Authorization: `Bearer ${localStorage.getItem("token")}` } });
const CATEGORIES = ["NAAC", "NBA", "NIRF", "IQAC"];

const AccreditationPage: React.FC = () => {
  const [evidence, setEvidence] = useState<Evidence[]>([]);
  const [committees, setCommittees] = useState<Committee[]>([]);
  const [loading, setLoading] = useState(true);
  const [evidenceModalOpen, setEvidenceModalOpen] = useState(false);
  const [evidenceForm, setEvidenceForm] = useState({ category: "NAAC", criteriaCode: "", title: "", fileUrl: "" });
  const [committeeModalOpen, setCommitteeModalOpen] = useState(false);
  const [committeeForm, setCommitteeForm] = useState({ name: "" });
  const [attainmentCourseId, setAttainmentCourseId] = useState("");
  const [attainmentResult, setAttainmentResult] = useState<any>(null);
  const [exportResult, setExportResult] = useState<any>(null);
  const [toasts, setToasts] = useState<Toast[]>([]);
  const toastIdRef = React.useRef(0);
  const showToast = useCallback((type: "success" | "error", message: string) => {
    const id = ++toastIdRef.current;
    setToasts((p) => [...p, { id, type, message }]);
    setTimeout(() => setToasts((p) => p.filter((t) => t.id !== id)), 4000);
  }, []);

  const fetchEvidence = useCallback(async () => {
    try { const res = await axios.get(`${API_BASE}/api/accreditation/evidence`, getAuthHeaders()); if (res.data.success) setEvidence(res.data.data || []); }
    catch { showToast("error", "Failed to load evidence."); }
  }, [showToast]);

  const fetchCommittees = useCallback(async () => {
    try { const res = await axios.get(`${API_BASE}/api/accreditation/committees`, getAuthHeaders()); if (res.data.success) setCommittees(res.data.data || []); }
    catch { showToast("error", "Failed to load committees."); }
  }, [showToast]);

  useEffect(() => { (async () => { setLoading(true); await Promise.all([fetchEvidence(), fetchCommittees()]); setLoading(false); })(); }, [fetchEvidence, fetchCommittees]);

  const submitEvidence = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!evidenceForm.title.trim()) { showToast("error", "Title is required."); return; }
    try {
      const res = await axios.post(`${API_BASE}/api/accreditation/evidence`, evidenceForm, getAuthHeaders());
      if (res.data.success) { showToast("success", "Evidence added."); await fetchEvidence(); setEvidenceModalOpen(false); }
    } catch (err: any) { showToast("error", err?.response?.data?.message || "Failed to add evidence."); }
  };

  const submitCommittee = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!committeeForm.name.trim()) { showToast("error", "Name is required."); return; }
    try {
      const res = await axios.post(`${API_BASE}/api/accreditation/committees`, committeeForm, getAuthHeaders());
      if (res.data.success) { showToast("success", "Committee added."); await fetchCommittees(); setCommitteeModalOpen(false); }
    } catch (err: any) { showToast("error", err?.response?.data?.message || "Failed to add committee."); }
  };

  const computeAttainment = async () => {
    if (!attainmentCourseId.trim()) { showToast("error", "Enter a course ID."); return; }
    try {
      const res = await axios.post(`${API_BASE}/api/accreditation/attainment/${attainmentCourseId.trim()}/compute`, {}, getAuthHeaders());
      if (res.data.success) setAttainmentResult(res.data.data);
    } catch (err: any) { showToast("error", err?.response?.data?.message || "Failed to compute attainment."); }
  };

  const runNaacExport = async () => {
    try {
      const res = await axios.get(`${API_BASE}/api/accreditation/naac-export`, getAuthHeaders());
      if (res.data.success) { setExportResult(res.data.data); showToast("success", "NAAC export generated."); }
    } catch (err: any) { showToast("error", err?.response?.data?.message || "Export failed."); }
  };

  if (loading) return <div className="p-6 text-sm text-gray-500">Loading accreditation…</div>;

  return (
    <div className="p-6 max-w-7xl mx-auto space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold text-gray-900 flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-primary-100 flex items-center justify-center"><ShieldCheck className="w-5 h-5 text-primary-600" /></div>
          Accreditation — NAAC / NBA / NIRF
        </h1>
        <button onClick={runNaacExport} className="inline-flex items-center gap-2 px-5 py-2.5 bg-primary-600 text-white text-sm font-medium rounded-xl hover:bg-primary-700"><FileDown className="w-4 h-4" /> NAAC Export</button>
      </div>

      <div className="fixed bottom-6 right-6 z-[60] flex flex-col gap-2">
        {toasts.map((t) => (
          <div key={t.id} className={`flex items-center gap-3 px-4 py-3 rounded-xl shadow-lg text-sm font-medium ${t.type === "success" ? "bg-emerald-50 text-emerald-800 border border-emerald-200" : "bg-red-50 text-red-800 border border-red-200"}`}>
            {t.type === "success" ? <CheckCircle className="w-4 h-4 text-emerald-500" /> : <XCircle className="w-4 h-4 text-red-500" />}<span>{t.message}</span>
          </div>
        ))}
      </div>

      <div className="bg-white rounded-2xl shadow-sm border border-gray-100 p-5 space-y-3">
        <h3 className="text-sm font-semibold text-gray-700 flex items-center gap-1.5"><Calculator className="w-4 h-4" /> Compute CO-PO Attainment</h3>
        <div className="flex gap-2">
          <input value={attainmentCourseId} onChange={(e) => setAttainmentCourseId(e.target.value)} placeholder="Course ID" className="flex-1 px-3 py-2 text-sm border border-gray-300 rounded-lg" />
          <button onClick={computeAttainment} className="px-4 py-2 bg-primary-600 text-white text-sm rounded-lg hover:bg-primary-700">Compute</button>
        </div>
        {attainmentResult && (
          <p className="text-sm text-gray-700">{attainmentResult.courseCode}: <span className="font-bold text-primary-600">{attainmentResult.attainmentPct}%</span> ({attainmentResult.passed}/{attainmentResult.totalStudents} passed) — applied to {attainmentResult.mappings.length} CO-PO mapping(s)</p>
        )}
      </div>

      {exportResult && (
        <div className="bg-white rounded-2xl shadow-sm border border-gray-100 p-5">
          <h3 className="text-sm font-semibold text-gray-700 mb-2">NAAC Export Summary</h3>
          <p className="text-xs text-gray-500 mb-3">{exportResult.programs.length} program(s) · {exportResult.evidenceCount} NAAC evidence file(s)</p>
          {exportResult.programs.map((p: any) => (
            <div key={p.programCode} className="mb-2">
              <p className="text-sm font-medium text-gray-800">{p.programName} ({p.programCode})</p>
              {p.courses.map((c: any) => (
                <p key={c.courseCode} className="text-xs text-gray-500 ml-3">{c.courseCode} — {c.avgAttainment != null ? `${c.avgAttainment}% attainment` : "no CO-PO data yet"}</p>
              ))}
            </div>
          ))}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="bg-white rounded-2xl shadow-sm border border-gray-100 overflow-hidden">
          <div className="flex items-center justify-between px-5 py-4 border-b border-gray-100">
            <h3 className="text-sm font-semibold text-gray-700">Evidence Vault</h3>
            <button onClick={() => setEvidenceModalOpen(true)} className="text-xs text-primary-600 hover:underline inline-flex items-center gap-1"><Plus className="w-3.5 h-3.5" /> Add</button>
          </div>
          {evidence.length === 0 ? (
            <p className="p-5 text-xs text-gray-400">No evidence uploaded yet.</p>
          ) : (
            <ul className="divide-y divide-gray-50">
              {evidence.map((e) => (
                <li key={e.id} className="px-5 py-3 text-sm">
                  <span className="text-xs font-medium px-2 py-0.5 rounded-full bg-indigo-100 text-indigo-700 mr-2">{e.category}</span>
                  {e.criteriaCode && <span className="text-xs text-gray-400 mr-2">{e.criteriaCode}</span>}
                  {e.title}
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="bg-white rounded-2xl shadow-sm border border-gray-100 overflow-hidden">
          <div className="flex items-center justify-between px-5 py-4 border-b border-gray-100">
            <h3 className="text-sm font-semibold text-gray-700 flex items-center gap-1.5"><Users2 className="w-4 h-4" /> Statutory Committees</h3>
            <button onClick={() => setCommitteeModalOpen(true)} className="text-xs text-primary-600 hover:underline inline-flex items-center gap-1"><Plus className="w-3.5 h-3.5" /> Add</button>
          </div>
          {committees.length === 0 ? (
            <p className="p-5 text-xs text-gray-400">No committees registered yet.</p>
          ) : (
            <ul className="divide-y divide-gray-50">
              {committees.map((c) => <li key={c.id} className="px-5 py-3 text-sm text-gray-700">{c.name} <span className="text-xs text-gray-400">({c.membersJson?.length || 0} members)</span></li>)}
            </ul>
          )}
        </div>
      </div>

      {evidenceModalOpen && (
        <div className="fixed inset-0 bg-black/40 z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-xl w-full max-w-md">
            <div className="flex items-center justify-between px-6 py-4 border-b"><h3 className="text-lg font-semibold">Add Evidence</h3>
              <button onClick={() => setEvidenceModalOpen(false)} className="text-gray-400 hover:text-gray-600"><X className="w-5 h-5" /></button></div>
            <form onSubmit={submitEvidence} className="p-6 space-y-4">
              <select value={evidenceForm.category} onChange={(e) => setEvidenceForm({ ...evidenceForm, category: e.target.value })} className="w-full px-3 py-2.5 text-sm border border-gray-300 rounded-xl">
                {CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
              </select>
              <input value={evidenceForm.criteriaCode} onChange={(e) => setEvidenceForm({ ...evidenceForm, criteriaCode: e.target.value })} placeholder="Criteria code (e.g. 1.1.1) — optional" className="w-full px-3 py-2.5 text-sm border border-gray-300 rounded-xl" />
              <input value={evidenceForm.title} onChange={(e) => setEvidenceForm({ ...evidenceForm, title: e.target.value })} placeholder="Title" className="w-full px-3 py-2.5 text-sm border border-gray-300 rounded-xl" />
              <input value={evidenceForm.fileUrl} onChange={(e) => setEvidenceForm({ ...evidenceForm, fileUrl: e.target.value })} placeholder="File URL (optional)" className="w-full px-3 py-2.5 text-sm border border-gray-300 rounded-xl" />
              <div className="flex items-center justify-end gap-3 pt-2">
                <button type="button" onClick={() => setEvidenceModalOpen(false)} className="px-4 py-2.5 text-sm font-medium text-gray-600 hover:bg-gray-50 rounded-xl">Cancel</button>
                <button type="submit" className="px-5 py-2.5 bg-primary-600 text-white text-sm font-medium rounded-xl hover:bg-primary-700">Add</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {committeeModalOpen && (
        <div className="fixed inset-0 bg-black/40 z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-xl w-full max-w-sm">
            <div className="flex items-center justify-between px-6 py-4 border-b"><h3 className="text-lg font-semibold">New Committee</h3>
              <button onClick={() => setCommitteeModalOpen(false)} className="text-gray-400 hover:text-gray-600"><X className="w-5 h-5" /></button></div>
            <form onSubmit={submitCommittee} className="p-6 space-y-4">
              <input value={committeeForm.name} onChange={(e) => setCommitteeForm({ name: e.target.value })} placeholder="Committee name (e.g. ICC)" className="w-full px-3 py-2.5 text-sm border border-gray-300 rounded-xl" autoFocus />
              <div className="flex items-center justify-end gap-3 pt-2">
                <button type="button" onClick={() => setCommitteeModalOpen(false)} className="px-4 py-2.5 text-sm font-medium text-gray-600 hover:bg-gray-50 rounded-xl">Cancel</button>
                <button type="submit" className="px-5 py-2.5 bg-primary-600 text-white text-sm font-medium rounded-xl hover:bg-primary-700">Create</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

export default AccreditationPage;
