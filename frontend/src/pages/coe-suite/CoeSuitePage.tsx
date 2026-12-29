import React, { useState, useEffect, useCallback } from "react";
import axios from "axios";
import { API_BASE_URL } from "../../config/api";
import { Lock, Plus, X, CheckCircle, XCircle, ShieldAlert, Award } from "lucide-react";

interface Center { id: string; name: string; code: string | null; location: string | null; }
interface QpMeta { id: string; title: string; status: string; courseId: string; }
interface Toast { id: number; type: "success" | "error"; message: string; }
const API_BASE = API_BASE_URL;
const getAuthHeaders = () => ({ headers: { Authorization: `Bearer ${localStorage.getItem("token")}` } });

const CoeSuitePage: React.FC = () => {
  const [centers, setCenters] = useState<Center[]>([]);
  const [questionPapers, setQuestionPapers] = useState<QpMeta[]>([]);
  const [loading, setLoading] = useState(true);
  const [centerModalOpen, setCenterModalOpen] = useState(false);
  const [centerForm, setCenterForm] = useState({ name: "", code: "", location: "" });
  const [qpModalOpen, setQpModalOpen] = useState(false);
  const [qpForm, setQpForm] = useState({ examSessionId: "", courseId: "", title: "", content: "" });
  const [sealModalOpen, setSealModalOpen] = useState(false);
  const [sealForm, setSealForm] = useState({ examSessionId: "", courseId: "", centerId: "", studentIds: "" });
  const [degreeModalOpen, setDegreeModalOpen] = useState(false);
  const [degreeForm, setDegreeForm] = useState({ studentId: "", programCode: "", convocationDate: "" });
  const [issuedDegree, setIssuedDegree] = useState<any>(null);
  const [toasts, setToasts] = useState<Toast[]>([]);
  const toastIdRef = React.useRef(0);
  const showToast = useCallback((type: "success" | "error", message: string) => {
    const id = ++toastIdRef.current;
    setToasts((p) => [...p, { id, type, message }]);
    setTimeout(() => setToasts((p) => p.filter((t) => t.id !== id)), 4000);
  }, []);

  const fetchAll = useCallback(async () => {
    try {
      const [c, q] = await Promise.all([
        axios.get(`${API_BASE}/api/coe/centers`, getAuthHeaders()),
        axios.get(`${API_BASE}/api/coe/question-papers`, getAuthHeaders()),
      ]);
      if (c.data.success) setCenters(c.data.data || []);
      if (q.data.success) setQuestionPapers(q.data.data || []);
    } catch { showToast("error", "Failed to load CoE data."); }
  }, [showToast]);

  useEffect(() => { (async () => { setLoading(true); await fetchAll(); setLoading(false); })(); }, [fetchAll]);

  const submitCenter = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!centerForm.name.trim()) { showToast("error", "Name is required."); return; }
    try {
      const res = await axios.post(`${API_BASE}/api/coe/centers`, centerForm, getAuthHeaders());
      if (res.data.success) { showToast("success", "Exam center added."); await fetchAll(); setCenterModalOpen(false); }
    } catch (err: any) { showToast("error", err?.response?.data?.message || "Failed to add center."); }
  };

  const submitQp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!qpForm.examSessionId.trim() || !qpForm.courseId.trim() || !qpForm.title.trim() || !qpForm.content.trim()) { showToast("error", "All fields are required."); return; }
    try {
      const res = await axios.post(`${API_BASE}/api/coe/question-papers`, qpForm, getAuthHeaders());
      if (res.data.success) { showToast("success", "Question paper encrypted and saved."); await fetchAll(); setQpModalOpen(false); }
    } catch (err: any) { showToast("error", err?.response?.data?.message || "Failed to save question paper."); }
  };

  const submitSeal = async (e: React.FormEvent) => {
    e.preventDefault();
    const studentIds = sealForm.studentIds.split(",").map((s) => s.trim()).filter(Boolean);
    if (!sealForm.examSessionId.trim() || !sealForm.courseId.trim() || studentIds.length === 0) { showToast("error", "Exam session, course and at least one student ID are required."); return; }
    try {
      const res = await axios.post(`${API_BASE}/api/coe/bundles/seal`, { ...sealForm, studentIds }, getAuthHeaders());
      if (res.data.success) { showToast("success", `Bundle sealed — code ${res.data.data.bundleCode}`); setSealModalOpen(false); }
    } catch (err: any) { showToast("error", err?.response?.data?.message || "Failed to seal bundle."); }
  };

  const submitDegree = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!degreeForm.studentId.trim() || !degreeForm.programCode.trim()) { showToast("error", "Student ID and program code are required."); return; }
    try {
      const res = await axios.post(`${API_BASE}/api/coe/degree/issue`, degreeForm, getAuthHeaders());
      if (res.data.success) { setIssuedDegree(res.data.data); showToast("success", "Degree issued."); setDegreeModalOpen(false); }
    } catch (err: any) { showToast("error", err?.response?.data?.message || "Failed to issue degree."); }
  };

  if (loading) return <div className="p-6 text-sm text-gray-500">Loading CoE suite…</div>;

  return (
    <div className="p-6 max-w-7xl mx-auto space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold text-gray-900 flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-primary-100 flex items-center justify-center"><Lock className="w-5 h-5 text-primary-600" /></div>
          CoE Confidential Suite
        </h1>
      </div>
      <div className="flex items-start gap-2 text-xs text-amber-700 bg-amber-50 rounded-xl p-3">
        <ShieldAlert className="w-4 h-4 flex-none mt-0.5" />
        <span>Question papers are encrypted at rest. Evaluators only ever see a masked bundle code — never a student's identity.</span>
      </div>

      <div className="fixed bottom-6 right-6 z-[60] flex flex-col gap-2">
        {toasts.map((t) => (
          <div key={t.id} className={`flex items-center gap-3 px-4 py-3 rounded-xl shadow-lg text-sm font-medium ${t.type === "success" ? "bg-emerald-50 text-emerald-800 border border-emerald-200" : "bg-red-50 text-red-800 border border-red-200"}`}>
            {t.type === "success" ? <CheckCircle className="w-4 h-4 text-emerald-500" /> : <XCircle className="w-4 h-4 text-red-500" />}<span>{t.message}</span>
          </div>
        ))}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="bg-white rounded-2xl shadow-sm border border-gray-100 overflow-hidden">
          <div className="flex items-center justify-between px-5 py-4 border-b border-gray-100">
            <h3 className="text-sm font-semibold text-gray-700">Exam Centers</h3>
            <button onClick={() => setCenterModalOpen(true)} className="text-xs text-primary-600 hover:underline inline-flex items-center gap-1"><Plus className="w-3.5 h-3.5" /> Add</button>
          </div>
          {centers.length === 0 ? <p className="p-5 text-xs text-gray-400">No centers yet.</p> : (
            <ul className="divide-y divide-gray-50">{centers.map((c) => <li key={c.id} className="px-5 py-3 text-sm text-gray-700">{c.name} {c.location && <span className="text-xs text-gray-400">— {c.location}</span>}</li>)}</ul>
          )}
        </div>

        <div className="bg-white rounded-2xl shadow-sm border border-gray-100 overflow-hidden">
          <div className="flex items-center justify-between px-5 py-4 border-b border-gray-100">
            <h3 className="text-sm font-semibold text-gray-700">Question Papers (encrypted)</h3>
            <button onClick={() => setQpModalOpen(true)} className="text-xs text-primary-600 hover:underline inline-flex items-center gap-1"><Plus className="w-3.5 h-3.5" /> Add</button>
          </div>
          {questionPapers.length === 0 ? <p className="p-5 text-xs text-gray-400">No question papers yet.</p> : (
            <ul className="divide-y divide-gray-50">{questionPapers.map((q) => <li key={q.id} className="px-5 py-3 text-sm text-gray-700">{q.title} <span className="text-xs text-gray-400 ml-1">({q.status})</span></li>)}</ul>
          )}
        </div>
      </div>

      <div className="bg-white rounded-2xl shadow-sm border border-gray-100 p-5 flex flex-wrap gap-3">
        <button onClick={() => setSealModalOpen(true)} className="inline-flex items-center gap-2 px-5 py-2.5 bg-primary-600 text-white text-sm font-medium rounded-xl hover:bg-primary-700"><Lock className="w-4 h-4" /> Seal a Bundle</button>
        <button onClick={() => setDegreeModalOpen(true)} className="inline-flex items-center gap-2 px-5 py-2.5 bg-emerald-600 text-white text-sm font-medium rounded-xl hover:bg-emerald-700"><Award className="w-4 h-4" /> Issue Degree</button>
      </div>

      {issuedDegree && (
        <div className="bg-white rounded-2xl border border-emerald-200 bg-emerald-50/40 p-5">
          <p className="text-sm text-gray-700">Degree issued — verification code: <span className="font-mono font-bold text-emerald-700">{issuedDegree.degreeCode}</span></p>
          <p className="text-xs text-gray-500 mt-1">Share this code (e.g. as a QR code) — anyone can verify it at /api/coe/degree/verify/:degreeCode without seeing the student's identity.</p>
        </div>
      )}

      {centerModalOpen && (
        <div className="fixed inset-0 bg-black/40 z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-xl w-full max-w-sm">
            <div className="flex items-center justify-between px-6 py-4 border-b"><h3 className="text-lg font-semibold">New Exam Center</h3>
              <button onClick={() => setCenterModalOpen(false)} className="text-gray-400 hover:text-gray-600"><X className="w-5 h-5" /></button></div>
            <form onSubmit={submitCenter} className="p-6 space-y-4">
              <input value={centerForm.name} onChange={(e) => setCenterForm({ ...centerForm, name: e.target.value })} placeholder="Center name" className="w-full px-3 py-2.5 text-sm border border-gray-300 rounded-xl" autoFocus />
              <input value={centerForm.code} onChange={(e) => setCenterForm({ ...centerForm, code: e.target.value })} placeholder="Code (optional)" className="w-full px-3 py-2.5 text-sm border border-gray-300 rounded-xl" />
              <input value={centerForm.location} onChange={(e) => setCenterForm({ ...centerForm, location: e.target.value })} placeholder="Location (optional)" className="w-full px-3 py-2.5 text-sm border border-gray-300 rounded-xl" />
              <div className="flex items-center justify-end gap-3 pt-2">
                <button type="button" onClick={() => setCenterModalOpen(false)} className="px-4 py-2.5 text-sm font-medium text-gray-600 hover:bg-gray-50 rounded-xl">Cancel</button>
                <button type="submit" className="px-5 py-2.5 bg-primary-600 text-white text-sm font-medium rounded-xl hover:bg-primary-700">Create</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {qpModalOpen && (
        <div className="fixed inset-0 bg-black/40 z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-xl w-full max-w-lg">
            <div className="flex items-center justify-between px-6 py-4 border-b"><h3 className="text-lg font-semibold">New Question Paper</h3>
              <button onClick={() => setQpModalOpen(false)} className="text-gray-400 hover:text-gray-600"><X className="w-5 h-5" /></button></div>
            <form onSubmit={submitQp} className="p-6 space-y-4">
              <div className="grid grid-cols-2 gap-3">
                <input value={qpForm.examSessionId} onChange={(e) => setQpForm({ ...qpForm, examSessionId: e.target.value })} placeholder="Exam Session ID" className="px-3 py-2.5 text-sm border border-gray-300 rounded-xl" autoFocus />
                <input value={qpForm.courseId} onChange={(e) => setQpForm({ ...qpForm, courseId: e.target.value })} placeholder="Course ID" className="px-3 py-2.5 text-sm border border-gray-300 rounded-xl" />
              </div>
              <input value={qpForm.title} onChange={(e) => setQpForm({ ...qpForm, title: e.target.value })} placeholder="Title" className="w-full px-3 py-2.5 text-sm border border-gray-300 rounded-xl" />
              <textarea value={qpForm.content} onChange={(e) => setQpForm({ ...qpForm, content: e.target.value })} rows={5} placeholder="Question paper content (will be encrypted at rest)" className="w-full px-3 py-2.5 text-sm border border-gray-300 rounded-xl" />
              <div className="flex items-center justify-end gap-3 pt-2">
                <button type="button" onClick={() => setQpModalOpen(false)} className="px-4 py-2.5 text-sm font-medium text-gray-600 hover:bg-gray-50 rounded-xl">Cancel</button>
                <button type="submit" className="px-5 py-2.5 bg-primary-600 text-white text-sm font-medium rounded-xl hover:bg-primary-700">Save (encrypted)</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {sealModalOpen && (
        <div className="fixed inset-0 bg-black/40 z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-xl w-full max-w-lg">
            <div className="flex items-center justify-between px-6 py-4 border-b"><h3 className="text-lg font-semibold">Seal a Bundle</h3>
              <button onClick={() => setSealModalOpen(false)} className="text-gray-400 hover:text-gray-600"><X className="w-5 h-5" /></button></div>
            <form onSubmit={submitSeal} className="p-6 space-y-4">
              <div className="grid grid-cols-2 gap-3">
                <input value={sealForm.examSessionId} onChange={(e) => setSealForm({ ...sealForm, examSessionId: e.target.value })} placeholder="Exam Session ID" className="px-3 py-2.5 text-sm border border-gray-300 rounded-xl" autoFocus />
                <input value={sealForm.courseId} onChange={(e) => setSealForm({ ...sealForm, courseId: e.target.value })} placeholder="Course ID" className="px-3 py-2.5 text-sm border border-gray-300 rounded-xl" />
              </div>
              <select value={sealForm.centerId} onChange={(e) => setSealForm({ ...sealForm, centerId: e.target.value })} className="w-full px-3 py-2.5 text-sm border border-gray-300 rounded-xl">
                <option value="">No specific center</option>
                {centers.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select>
              <textarea value={sealForm.studentIds} onChange={(e) => setSealForm({ ...sealForm, studentIds: e.target.value })} rows={3} placeholder="Student IDs, comma-separated" className="w-full px-3 py-2.5 text-sm border border-gray-300 rounded-xl" />
              <div className="flex items-center justify-end gap-3 pt-2">
                <button type="button" onClick={() => setSealModalOpen(false)} className="px-4 py-2.5 text-sm font-medium text-gray-600 hover:bg-gray-50 rounded-xl">Cancel</button>
                <button type="submit" className="px-5 py-2.5 bg-primary-600 text-white text-sm font-medium rounded-xl hover:bg-primary-700">Seal</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {degreeModalOpen && (
        <div className="fixed inset-0 bg-black/40 z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-xl w-full max-w-sm">
            <div className="flex items-center justify-between px-6 py-4 border-b"><h3 className="text-lg font-semibold">Issue Degree</h3>
              <button onClick={() => setDegreeModalOpen(false)} className="text-gray-400 hover:text-gray-600"><X className="w-5 h-5" /></button></div>
            <form onSubmit={submitDegree} className="p-6 space-y-4">
              <input value={degreeForm.studentId} onChange={(e) => setDegreeForm({ ...degreeForm, studentId: e.target.value })} placeholder="Student ID" className="w-full px-3 py-2.5 text-sm border border-gray-300 rounded-xl" autoFocus />
              <input value={degreeForm.programCode} onChange={(e) => setDegreeForm({ ...degreeForm, programCode: e.target.value })} placeholder="Program code" className="w-full px-3 py-2.5 text-sm border border-gray-300 rounded-xl" />
              <input type="date" value={degreeForm.convocationDate} onChange={(e) => setDegreeForm({ ...degreeForm, convocationDate: e.target.value })} className="w-full px-3 py-2.5 text-sm border border-gray-300 rounded-xl" />
              <div className="flex items-center justify-end gap-3 pt-2">
                <button type="button" onClick={() => setDegreeModalOpen(false)} className="px-4 py-2.5 text-sm font-medium text-gray-600 hover:bg-gray-50 rounded-xl">Cancel</button>
                <button type="submit" className="px-5 py-2.5 bg-emerald-600 text-white text-sm font-medium rounded-xl hover:bg-emerald-700">Issue</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

export default CoeSuitePage;
