import React, { useState, useEffect, useCallback } from "react";
import axios from "axios";
import { API_BASE_URL } from "../../config/api";
import { Building2, Plus, X, CheckCircle, XCircle, ClipboardCheck, RefreshCw, ChevronDown, ChevronUp } from "lucide-react";

interface College { id: string; name: string; aisheCode: string | null; approvedIntake: number; status: string; affiliationValid: string | null; }
interface ExamBatch { id: string; examSessionLabel: string; studentCount: number; status: string; }
interface Toast { id: number; type: "success" | "error"; message: string; }
const API_BASE = API_BASE_URL;
const getAuthHeaders = () => ({ headers: { Authorization: `Bearer ${localStorage.getItem("token")}` } });
const STATUS_COLORS: Record<string, string> = { PENDING: "bg-gray-100 text-gray-600", ACTIVE: "bg-emerald-100 text-emerald-700", SUSPENDED: "bg-red-100 text-red-700", EXPIRED: "bg-amber-100 text-amber-700" };

const AffiliationPage: React.FC = () => {
  const [colleges, setColleges] = useState<College[]>([]);
  const [loading, setLoading] = useState(true);
  const [expanded, setExpanded] = useState<string | null>(null);
  const [batches, setBatches] = useState<Record<string, ExamBatch[]>>({});
  const [collegeModalOpen, setCollegeModalOpen] = useState(false);
  const [collegeForm, setCollegeForm] = useState({ name: "", aisheCode: "", approvedIntake: "" });
  const [inspectFor, setInspectFor] = useState<College | null>(null);
  const [inspectForm, setInspectForm] = useState({ inspectionDate: new Date().toISOString().slice(0, 10), inspectorName: "", findings: "", recommendation: "CONDITIONAL" });
  const [renewFor, setRenewFor] = useState<College | null>(null);
  const [renewForm, setRenewForm] = useState({ affiliationValid: "", approvedIntake: "" });
  const [batchForm, setBatchForm] = useState<Record<string, { examSessionLabel: string; studentCount: string }>>({});
  const [toasts, setToasts] = useState<Toast[]>([]);
  const toastIdRef = React.useRef(0);
  const showToast = useCallback((type: "success" | "error", message: string) => {
    const id = ++toastIdRef.current;
    setToasts((p) => [...p, { id, type, message }]);
    setTimeout(() => setToasts((p) => p.filter((t) => t.id !== id)), 4000);
  }, []);

  const fetchColleges = useCallback(async () => {
    try { const res = await axios.get(`${API_BASE}/api/affiliation/colleges`, getAuthHeaders()); if (res.data.success) setColleges(res.data.data || []); }
    catch { showToast("error", "Failed to load colleges."); }
  }, [showToast]);

  useEffect(() => { (async () => { setLoading(true); await fetchColleges(); setLoading(false); })(); }, [fetchColleges]);

  const submitCollege = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!collegeForm.name.trim()) { showToast("error", "Name is required."); return; }
    try {
      const res = await axios.post(`${API_BASE}/api/affiliation/colleges`, collegeForm, getAuthHeaders());
      if (res.data.success) { showToast("success", "College onboarded (PENDING)."); await fetchColleges(); setCollegeModalOpen(false); }
    } catch (err: any) { showToast("error", err?.response?.data?.message || "Failed to onboard college."); }
  };

  const submitInspection = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!inspectFor || !inspectForm.inspectorName.trim()) { showToast("error", "Inspector name is required."); return; }
    try {
      const res = await axios.post(`${API_BASE}/api/affiliation/colleges/${inspectFor.id}/inspect`, inspectForm, getAuthHeaders());
      if (res.data.success) { showToast("success", "Inspection recorded."); await fetchColleges(); setInspectFor(null); }
    } catch (err: any) { showToast("error", err?.response?.data?.message || "Failed to record inspection."); }
  };

  const submitRenewal = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!renewFor || !renewForm.affiliationValid) { showToast("error", "New expiry date is required."); return; }
    try {
      const res = await axios.put(`${API_BASE}/api/affiliation/colleges/${renewFor.id}/renew`, renewForm, getAuthHeaders());
      if (res.data.success) { showToast("success", "Affiliation renewed."); await fetchColleges(); setRenewFor(null); }
    } catch (err: any) { showToast("error", err?.response?.data?.message || "Renewal failed."); }
  };

  const toggleExpand = async (collegeId: string) => {
    if (expanded === collegeId) { setExpanded(null); return; }
    setExpanded(collegeId);
    try {
      const res = await axios.get(`${API_BASE}/api/affiliation/exam-forms`, { ...getAuthHeaders(), params: { collegeId } });
      if (res.data.success) setBatches({ ...batches, [collegeId]: res.data.data || [] });
    } catch { showToast("error", "Failed to load exam form batches."); }
  };

  const submitBatch = async (collegeId: string) => {
    const form = batchForm[collegeId];
    if (!form?.examSessionLabel?.trim() || !form?.studentCount) { showToast("error", "Session label and student count are required."); return; }
    try {
      const res = await axios.post(`${API_BASE}/api/affiliation/colleges/${collegeId}/exam-forms`, form, getAuthHeaders());
      if (res.data.success) {
        showToast("success", "Exam form batch submitted.");
        const refreshed = await axios.get(`${API_BASE}/api/affiliation/exam-forms`, { ...getAuthHeaders(), params: { collegeId } });
        if (refreshed.data.success) setBatches({ ...batches, [collegeId]: refreshed.data.data || [] });
        setBatchForm({ ...batchForm, [collegeId]: { examSessionLabel: "", studentCount: "" } });
      }
    } catch (err: any) { showToast("error", err?.response?.data?.message || "Failed to submit batch."); }
  };

  const approveBatch = async (batchId: string, collegeId: string) => {
    try {
      const res = await axios.post(`${API_BASE}/api/affiliation/exam-forms/${batchId}/approve`, {}, getAuthHeaders());
      if (res.data.success) {
        showToast("success", "Batch approved.");
        const refreshed = await axios.get(`${API_BASE}/api/affiliation/exam-forms`, { ...getAuthHeaders(), params: { collegeId } });
        if (refreshed.data.success) setBatches({ ...batches, [collegeId]: refreshed.data.data || [] });
      }
    } catch (err: any) { showToast("error", err?.response?.data?.message || "Approval failed."); }
  };

  if (loading) return <div className="p-6 text-sm text-gray-500">Loading affiliated colleges…</div>;

  return (
    <div className="p-6 max-w-7xl mx-auto space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold text-gray-900 flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-primary-100 flex items-center justify-center"><Building2 className="w-5 h-5 text-primary-600" /></div>
          Affiliated Colleges
        </h1>
        <button onClick={() => setCollegeModalOpen(true)} className="inline-flex items-center gap-2 px-5 py-2.5 bg-primary-600 text-white text-sm font-medium rounded-xl hover:bg-primary-700"><Plus className="w-4 h-4" /> Onboard College</button>
      </div>

      <div className="fixed bottom-6 right-6 z-[60] flex flex-col gap-2">
        {toasts.map((t) => (
          <div key={t.id} className={`flex items-center gap-3 px-4 py-3 rounded-xl shadow-lg text-sm font-medium ${t.type === "success" ? "bg-emerald-50 text-emerald-800 border border-emerald-200" : "bg-red-50 text-red-800 border border-red-200"}`}>
            {t.type === "success" ? <CheckCircle className="w-4 h-4 text-emerald-500" /> : <XCircle className="w-4 h-4 text-red-500" />}<span>{t.message}</span>
          </div>
        ))}
      </div>

      <div className="space-y-3">
        {colleges.length === 0 && <div className="bg-white rounded-2xl border border-gray-100 p-12 text-center text-sm text-gray-500">No affiliated colleges yet.</div>}
        {colleges.map((c) => (
          <div key={c.id} className="bg-white rounded-2xl shadow-sm border border-gray-100 overflow-hidden">
            <div className="flex items-center justify-between px-5 py-4 cursor-pointer" onClick={() => toggleExpand(c.id)}>
              <div>
                <span className="font-semibold text-gray-800">{c.name}</span>
                <span className={`ml-2 text-xs font-medium px-2 py-0.5 rounded-full ${STATUS_COLORS[c.status]}`}>{c.status}</span>
                <p className="text-xs text-gray-500 mt-1">{c.aisheCode || "No AISHE code"} · Intake: {c.approvedIntake} {c.affiliationValid && `· Valid till ${c.affiliationValid.slice(0, 10)}`}</p>
              </div>
              <div className="flex items-center gap-2">
                <button onClick={(e) => { e.stopPropagation(); setInspectFor(c); }} className="inline-flex items-center gap-1 text-xs text-primary-600 hover:underline"><ClipboardCheck className="w-3.5 h-3.5" /> Inspect</button>
                <button onClick={(e) => { e.stopPropagation(); setRenewFor(c); }} className="inline-flex items-center gap-1 text-xs text-emerald-600 hover:underline"><RefreshCw className="w-3.5 h-3.5" /> Renew</button>
                {expanded === c.id ? <ChevronUp className="w-4 h-4 text-gray-400" /> : <ChevronDown className="w-4 h-4 text-gray-400" />}
              </div>
            </div>
            {expanded === c.id && (
              <div className="border-t border-gray-100 p-5 space-y-3">
                <div className="flex gap-2">
                  <input value={batchForm[c.id]?.examSessionLabel || ""} onChange={(e) => setBatchForm({ ...batchForm, [c.id]: { ...batchForm[c.id], examSessionLabel: e.target.value, studentCount: batchForm[c.id]?.studentCount || "" } })} placeholder="Exam session (e.g. Nov 2026 End-Sem)" className="flex-1 px-3 py-2 text-sm border border-gray-300 rounded-lg" />
                  <input type="number" value={batchForm[c.id]?.studentCount || ""} onChange={(e) => setBatchForm({ ...batchForm, [c.id]: { ...batchForm[c.id], studentCount: e.target.value, examSessionLabel: batchForm[c.id]?.examSessionLabel || "" } })} placeholder="Students" className="w-28 px-3 py-2 text-sm border border-gray-300 rounded-lg" />
                  <button onClick={() => submitBatch(c.id)} className="px-4 py-2 bg-primary-600 text-white text-sm rounded-lg hover:bg-primary-700">Submit Batch</button>
                </div>
                {batches[c.id]?.length ? (
                  <table className="w-full text-sm">
                    <thead><tr className="text-left text-gray-500 text-xs uppercase"><th className="py-1">Session</th><th className="py-1">Students</th><th className="py-1">Status</th><th className="py-1"></th></tr></thead>
                    <tbody>
                      {batches[c.id].map((b) => (
                        <tr key={b.id} className="border-t border-gray-50">
                          <td className="py-2 text-gray-700">{b.examSessionLabel}</td>
                          <td className="py-2 text-gray-500">{b.studentCount}</td>
                          <td className="py-2 text-gray-500">{b.status}</td>
                          <td className="py-2 text-right">{b.status === "SUBMITTED" && <button onClick={() => approveBatch(b.id, c.id)} className="text-xs text-emerald-600 hover:underline">Approve</button>}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                ) : <p className="text-xs text-gray-400">No exam form batches yet.</p>}
              </div>
            )}
          </div>
        ))}
      </div>

      {collegeModalOpen && (
        <div className="fixed inset-0 bg-black/40 z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-xl w-full max-w-sm">
            <div className="flex items-center justify-between px-6 py-4 border-b"><h3 className="text-lg font-semibold">Onboard College</h3>
              <button onClick={() => setCollegeModalOpen(false)} className="text-gray-400 hover:text-gray-600"><X className="w-5 h-5" /></button></div>
            <form onSubmit={submitCollege} className="p-6 space-y-4">
              <input value={collegeForm.name} onChange={(e) => setCollegeForm({ ...collegeForm, name: e.target.value })} placeholder="College name" className="w-full px-3 py-2.5 text-sm border border-gray-300 rounded-xl" autoFocus />
              <input value={collegeForm.aisheCode} onChange={(e) => setCollegeForm({ ...collegeForm, aisheCode: e.target.value })} placeholder="AISHE code (optional)" className="w-full px-3 py-2.5 text-sm border border-gray-300 rounded-xl" />
              <input type="number" value={collegeForm.approvedIntake} onChange={(e) => setCollegeForm({ ...collegeForm, approvedIntake: e.target.value })} placeholder="Approved intake" className="w-full px-3 py-2.5 text-sm border border-gray-300 rounded-xl" />
              <div className="flex items-center justify-end gap-3 pt-2">
                <button type="button" onClick={() => setCollegeModalOpen(false)} className="px-4 py-2.5 text-sm font-medium text-gray-600 hover:bg-gray-50 rounded-xl">Cancel</button>
                <button type="submit" className="px-5 py-2.5 bg-primary-600 text-white text-sm font-medium rounded-xl hover:bg-primary-700">Onboard</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {inspectFor && (
        <div className="fixed inset-0 bg-black/40 z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-xl w-full max-w-md">
            <div className="flex items-center justify-between px-6 py-4 border-b"><h3 className="text-lg font-semibold">Inspect — {inspectFor.name}</h3>
              <button onClick={() => setInspectFor(null)} className="text-gray-400 hover:text-gray-600"><X className="w-5 h-5" /></button></div>
            <form onSubmit={submitInspection} className="p-6 space-y-4">
              <input type="date" value={inspectForm.inspectionDate} onChange={(e) => setInspectForm({ ...inspectForm, inspectionDate: e.target.value })} className="w-full px-3 py-2.5 text-sm border border-gray-300 rounded-xl" />
              <input value={inspectForm.inspectorName} onChange={(e) => setInspectForm({ ...inspectForm, inspectorName: e.target.value })} placeholder="Inspector name" className="w-full px-3 py-2.5 text-sm border border-gray-300 rounded-xl" autoFocus />
              <textarea value={inspectForm.findings} onChange={(e) => setInspectForm({ ...inspectForm, findings: e.target.value })} rows={2} placeholder="Findings (optional)" className="w-full px-3 py-2.5 text-sm border border-gray-300 rounded-xl" />
              <select value={inspectForm.recommendation} onChange={(e) => setInspectForm({ ...inspectForm, recommendation: e.target.value })} className="w-full px-3 py-2.5 text-sm border border-gray-300 rounded-xl">
                <option value="APPROVE">Approve</option><option value="CONDITIONAL">Conditional</option><option value="REJECT">Reject</option>
              </select>
              <div className="flex items-center justify-end gap-3 pt-2">
                <button type="button" onClick={() => setInspectFor(null)} className="px-4 py-2.5 text-sm font-medium text-gray-600 hover:bg-gray-50 rounded-xl">Cancel</button>
                <button type="submit" className="px-5 py-2.5 bg-primary-600 text-white text-sm font-medium rounded-xl hover:bg-primary-700">Record</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {renewFor && (
        <div className="fixed inset-0 bg-black/40 z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-xl w-full max-w-sm">
            <div className="flex items-center justify-between px-6 py-4 border-b"><h3 className="text-lg font-semibold">Renew — {renewFor.name}</h3>
              <button onClick={() => setRenewFor(null)} className="text-gray-400 hover:text-gray-600"><X className="w-5 h-5" /></button></div>
            <form onSubmit={submitRenewal} className="p-6 space-y-4">
              <input type="date" value={renewForm.affiliationValid} onChange={(e) => setRenewForm({ ...renewForm, affiliationValid: e.target.value })} className="w-full px-3 py-2.5 text-sm border border-gray-300 rounded-xl" autoFocus />
              <input type="number" value={renewForm.approvedIntake} onChange={(e) => setRenewForm({ ...renewForm, approvedIntake: e.target.value })} placeholder="New approved intake (optional)" className="w-full px-3 py-2.5 text-sm border border-gray-300 rounded-xl" />
              <div className="flex items-center justify-end gap-3 pt-2">
                <button type="button" onClick={() => setRenewFor(null)} className="px-4 py-2.5 text-sm font-medium text-gray-600 hover:bg-gray-50 rounded-xl">Cancel</button>
                <button type="submit" className="px-5 py-2.5 bg-emerald-600 text-white text-sm font-medium rounded-xl hover:bg-emerald-700">Renew</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

export default AffiliationPage;
