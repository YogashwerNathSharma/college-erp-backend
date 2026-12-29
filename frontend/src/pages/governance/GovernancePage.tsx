import React, { useState, useEffect, useCallback } from "react";
import axios from "axios";
import { API_BASE_URL } from "../../config/api";
import { Landmark, Plus, X, CheckCircle, XCircle } from "lucide-react";

interface Campus { id: string; name: string; code: string | null; location: string | null; }
interface Faculty { id: string; name: string; code: string | null; campusId: string | null; }
interface Resolution { id: string; bodyType: string; meetingNo: string; meetingDate: string; title: string; status: string; }
interface Toast { id: number; type: "success" | "error"; message: string; }
const API_BASE = API_BASE_URL;
const getAuthHeaders = () => ({ headers: { Authorization: `Bearer ${localStorage.getItem("token")}` } });
const BODY_TYPES = ["BOS", "ACADEMIC_COUNCIL", "SENATE", "SYNDICATE"];
const BODY_COLORS: Record<string, string> = { BOS: "bg-blue-100 text-blue-700", ACADEMIC_COUNCIL: "bg-indigo-100 text-indigo-700", SENATE: "bg-purple-100 text-purple-700", SYNDICATE: "bg-amber-100 text-amber-700" };

const GovernancePage: React.FC = () => {
  const [tab, setTab] = useState<"structure" | "resolutions">("structure");
  const [campuses, setCampuses] = useState<Campus[]>([]);
  const [faculties, setFaculties] = useState<Faculty[]>([]);
  const [resolutions, setResolutions] = useState<Resolution[]>([]);
  const [loading, setLoading] = useState(true);
  const [campusModalOpen, setCampusModalOpen] = useState(false);
  const [campusForm, setCampusForm] = useState({ name: "", code: "", location: "" });
  const [facultyModalOpen, setFacultyModalOpen] = useState(false);
  const [facultyForm, setFacultyForm] = useState({ name: "", code: "", campusId: "" });
  const [resolutionModalOpen, setResolutionModalOpen] = useState(false);
  const [resolutionForm, setResolutionForm] = useState({ bodyType: "BOS", meetingNo: "", meetingDate: "", title: "", summary: "" });
  const [toasts, setToasts] = useState<Toast[]>([]);
  const toastIdRef = React.useRef(0);
  const showToast = useCallback((type: "success" | "error", message: string) => {
    const id = ++toastIdRef.current;
    setToasts((p) => [...p, { id, type, message }]);
    setTimeout(() => setToasts((p) => p.filter((t) => t.id !== id)), 4000);
  }, []);

  const fetchAll = useCallback(async () => {
    try {
      const [c, f, r] = await Promise.all([
        axios.get(`${API_BASE}/api/governance/campuses`, getAuthHeaders()),
        axios.get(`${API_BASE}/api/governance/faculties`, getAuthHeaders()),
        axios.get(`${API_BASE}/api/governance/resolutions`, getAuthHeaders()),
      ]);
      if (c.data.success) setCampuses(c.data.data || []);
      if (f.data.success) setFaculties(f.data.data || []);
      if (r.data.success) setResolutions(r.data.data || []);
    } catch { showToast("error", "Failed to load governance data."); }
  }, [showToast]);

  useEffect(() => { (async () => { setLoading(true); await fetchAll(); setLoading(false); })(); }, [fetchAll]);

  const submitCampus = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!campusForm.name.trim()) { showToast("error", "Name is required."); return; }
    try {
      const res = await axios.post(`${API_BASE}/api/governance/campuses`, campusForm, getAuthHeaders());
      if (res.data.success) { showToast("success", "Campus added."); await fetchAll(); setCampusModalOpen(false); }
    } catch (err: any) { showToast("error", err?.response?.data?.message || "Failed to add campus."); }
  };

  const submitFaculty = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!facultyForm.name.trim()) { showToast("error", "Name is required."); return; }
    try {
      const res = await axios.post(`${API_BASE}/api/governance/faculties`, facultyForm, getAuthHeaders());
      if (res.data.success) { showToast("success", "Faculty added."); await fetchAll(); setFacultyModalOpen(false); }
    } catch (err: any) { showToast("error", err?.response?.data?.message || "Failed to add faculty."); }
  };

  const submitResolution = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!resolutionForm.meetingNo.trim() || !resolutionForm.meetingDate || !resolutionForm.title.trim()) { showToast("error", "Meeting number, date and title are required."); return; }
    try {
      const res = await axios.post(`${API_BASE}/api/governance/resolutions`, resolutionForm, getAuthHeaders());
      if (res.data.success) { showToast("success", "Resolution recorded."); await fetchAll(); setResolutionModalOpen(false); }
    } catch (err: any) { showToast("error", err?.response?.data?.message || "Failed to record resolution."); }
  };

  if (loading) return <div className="p-6 text-sm text-gray-500">Loading governance…</div>;

  return (
    <div className="p-6 max-w-7xl mx-auto space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold text-gray-900 flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-primary-100 flex items-center justify-center"><Landmark className="w-5 h-5 text-primary-600" /></div>
          Governance
        </h1>
        <div className="flex gap-2">
          <button onClick={() => setTab(tab === "structure" ? "resolutions" : "structure")} className="px-4 py-2 text-sm font-medium border border-gray-300 rounded-xl hover:bg-gray-50">
            {tab === "structure" ? "Resolutions" : "Campus Structure"}
          </button>
          {tab === "structure" ? (
            <>
              <button onClick={() => setCampusModalOpen(true)} className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-medium border border-gray-300 rounded-xl hover:bg-gray-50"><Plus className="w-4 h-4" /> Campus</button>
              <button onClick={() => setFacultyModalOpen(true)} className="inline-flex items-center gap-2 px-5 py-2.5 bg-primary-600 text-white text-sm font-medium rounded-xl hover:bg-primary-700"><Plus className="w-4 h-4" /> Faculty</button>
            </>
          ) : (
            <button onClick={() => setResolutionModalOpen(true)} className="inline-flex items-center gap-2 px-5 py-2.5 bg-primary-600 text-white text-sm font-medium rounded-xl hover:bg-primary-700"><Plus className="w-4 h-4" /> New Resolution</button>
          )}
        </div>
      </div>

      <div className="fixed bottom-6 right-6 z-[60] flex flex-col gap-2">
        {toasts.map((t) => (
          <div key={t.id} className={`flex items-center gap-3 px-4 py-3 rounded-xl shadow-lg text-sm font-medium ${t.type === "success" ? "bg-emerald-50 text-emerald-800 border border-emerald-200" : "bg-red-50 text-red-800 border border-red-200"}`}>
            {t.type === "success" ? <CheckCircle className="w-4 h-4 text-emerald-500" /> : <XCircle className="w-4 h-4 text-red-500" />}<span>{t.message}</span>
          </div>
        ))}
      </div>

      {tab === "structure" ? (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <div className="bg-white rounded-2xl shadow-sm border border-gray-100 overflow-hidden">
            <div className="px-5 py-4 border-b border-gray-100"><h3 className="text-sm font-semibold text-gray-700">Campuses</h3></div>
            {campuses.length === 0 ? <p className="p-5 text-xs text-gray-400">No campuses yet.</p> : (
              <ul className="divide-y divide-gray-50">{campuses.map((c) => <li key={c.id} className="px-5 py-3 text-sm"><span className="font-medium text-gray-800">{c.name}</span> {c.code && <span className="text-xs text-gray-400 ml-1">({c.code})</span>} {c.location && <span className="text-xs text-gray-400 block">{c.location}</span>}</li>)}</ul>
            )}
          </div>
          <div className="bg-white rounded-2xl shadow-sm border border-gray-100 overflow-hidden">
            <div className="px-5 py-4 border-b border-gray-100"><h3 className="text-sm font-semibold text-gray-700">Faculties / Schools</h3></div>
            {faculties.length === 0 ? <p className="p-5 text-xs text-gray-400">No faculties yet.</p> : (
              <ul className="divide-y divide-gray-50">{faculties.map((f) => <li key={f.id} className="px-5 py-3 text-sm text-gray-700">{f.name} {f.code && <span className="text-xs text-gray-400 ml-1">({f.code})</span>}</li>)}</ul>
            )}
          </div>
        </div>
      ) : (
        <div className="bg-white rounded-2xl shadow-sm border border-gray-100 overflow-hidden">
          {resolutions.length === 0 ? (
            <div className="p-12 text-center text-sm text-gray-500">No resolutions recorded yet.</div>
          ) : (
            <table className="w-full text-sm">
              <thead><tr className="bg-gray-50 border-b text-left text-gray-500 text-xs uppercase">
                <th className="px-5 py-3">Body</th><th className="px-5 py-3">Meeting #</th><th className="px-5 py-3">Date</th><th className="px-5 py-3">Title</th><th className="px-5 py-3">Status</th>
              </tr></thead>
              <tbody className="divide-y divide-gray-50">
                {resolutions.map((r) => (
                  <tr key={r.id} className="hover:bg-gray-50/60">
                    <td className="px-5 py-3.5"><span className={`text-xs font-medium px-2 py-0.5 rounded-full ${BODY_COLORS[r.bodyType]}`}>{r.bodyType}</span></td>
                    <td className="px-5 py-3.5 text-gray-500">{r.meetingNo}</td>
                    <td className="px-5 py-3.5 text-gray-500">{r.meetingDate?.slice(0, 10)}</td>
                    <td className="px-5 py-3.5 text-gray-800">{r.title}</td>
                    <td className="px-5 py-3.5 text-gray-500">{r.status}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      )}

      {campusModalOpen && (
        <div className="fixed inset-0 bg-black/40 z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-xl w-full max-w-sm">
            <div className="flex items-center justify-between px-6 py-4 border-b"><h3 className="text-lg font-semibold">New Campus</h3>
              <button onClick={() => setCampusModalOpen(false)} className="text-gray-400 hover:text-gray-600"><X className="w-5 h-5" /></button></div>
            <form onSubmit={submitCampus} className="p-6 space-y-4">
              <input value={campusForm.name} onChange={(e) => setCampusForm({ ...campusForm, name: e.target.value })} placeholder="Campus name" className="w-full px-3 py-2.5 text-sm border border-gray-300 rounded-xl" autoFocus />
              <input value={campusForm.code} onChange={(e) => setCampusForm({ ...campusForm, code: e.target.value })} placeholder="Code (optional)" className="w-full px-3 py-2.5 text-sm border border-gray-300 rounded-xl" />
              <input value={campusForm.location} onChange={(e) => setCampusForm({ ...campusForm, location: e.target.value })} placeholder="Location (optional)" className="w-full px-3 py-2.5 text-sm border border-gray-300 rounded-xl" />
              <div className="flex items-center justify-end gap-3 pt-2">
                <button type="button" onClick={() => setCampusModalOpen(false)} className="px-4 py-2.5 text-sm font-medium text-gray-600 hover:bg-gray-50 rounded-xl">Cancel</button>
                <button type="submit" className="px-5 py-2.5 bg-primary-600 text-white text-sm font-medium rounded-xl hover:bg-primary-700">Create</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {facultyModalOpen && (
        <div className="fixed inset-0 bg-black/40 z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-xl w-full max-w-sm">
            <div className="flex items-center justify-between px-6 py-4 border-b"><h3 className="text-lg font-semibold">New Faculty</h3>
              <button onClick={() => setFacultyModalOpen(false)} className="text-gray-400 hover:text-gray-600"><X className="w-5 h-5" /></button></div>
            <form onSubmit={submitFaculty} className="p-6 space-y-4">
              <input value={facultyForm.name} onChange={(e) => setFacultyForm({ ...facultyForm, name: e.target.value })} placeholder="Faculty name (e.g. Faculty of Engineering)" className="w-full px-3 py-2.5 text-sm border border-gray-300 rounded-xl" autoFocus />
              <input value={facultyForm.code} onChange={(e) => setFacultyForm({ ...facultyForm, code: e.target.value })} placeholder="Code (optional)" className="w-full px-3 py-2.5 text-sm border border-gray-300 rounded-xl" />
              <select value={facultyForm.campusId} onChange={(e) => setFacultyForm({ ...facultyForm, campusId: e.target.value })} className="w-full px-3 py-2.5 text-sm border border-gray-300 rounded-xl">
                <option value="">No specific campus</option>
                {campuses.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select>
              <div className="flex items-center justify-end gap-3 pt-2">
                <button type="button" onClick={() => setFacultyModalOpen(false)} className="px-4 py-2.5 text-sm font-medium text-gray-600 hover:bg-gray-50 rounded-xl">Cancel</button>
                <button type="submit" className="px-5 py-2.5 bg-primary-600 text-white text-sm font-medium rounded-xl hover:bg-primary-700">Create</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {resolutionModalOpen && (
        <div className="fixed inset-0 bg-black/40 z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-xl w-full max-w-md">
            <div className="flex items-center justify-between px-6 py-4 border-b"><h3 className="text-lg font-semibold">New Resolution</h3>
              <button onClick={() => setResolutionModalOpen(false)} className="text-gray-400 hover:text-gray-600"><X className="w-5 h-5" /></button></div>
            <form onSubmit={submitResolution} className="p-6 space-y-4">
              <select value={resolutionForm.bodyType} onChange={(e) => setResolutionForm({ ...resolutionForm, bodyType: e.target.value })} className="w-full px-3 py-2.5 text-sm border border-gray-300 rounded-xl">
                {BODY_TYPES.map((b) => <option key={b} value={b}>{b}</option>)}
              </select>
              <div className="grid grid-cols-2 gap-3">
                <input value={resolutionForm.meetingNo} onChange={(e) => setResolutionForm({ ...resolutionForm, meetingNo: e.target.value })} placeholder="Meeting #" className="px-3 py-2.5 text-sm border border-gray-300 rounded-xl" />
                <input type="date" value={resolutionForm.meetingDate} onChange={(e) => setResolutionForm({ ...resolutionForm, meetingDate: e.target.value })} className="px-3 py-2.5 text-sm border border-gray-300 rounded-xl" />
              </div>
              <input value={resolutionForm.title} onChange={(e) => setResolutionForm({ ...resolutionForm, title: e.target.value })} placeholder="Resolution title" className="w-full px-3 py-2.5 text-sm border border-gray-300 rounded-xl" />
              <textarea value={resolutionForm.summary} onChange={(e) => setResolutionForm({ ...resolutionForm, summary: e.target.value })} rows={2} placeholder="Summary (optional)" className="w-full px-3 py-2.5 text-sm border border-gray-300 rounded-xl" />
              <div className="flex items-center justify-end gap-3 pt-2">
                <button type="button" onClick={() => setResolutionModalOpen(false)} className="px-4 py-2.5 text-sm font-medium text-gray-600 hover:bg-gray-50 rounded-xl">Cancel</button>
                <button type="submit" className="px-5 py-2.5 bg-primary-600 text-white text-sm font-medium rounded-xl hover:bg-primary-700">Record</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

export default GovernancePage;
