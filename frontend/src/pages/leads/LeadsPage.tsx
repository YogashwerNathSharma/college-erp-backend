import React, { useState, useEffect, useCallback } from "react";
import axios from "axios";
import { API_BASE_URL } from "../../config/api";
import { Target, Plus, X, CheckCircle, XCircle, Loader2, MessageSquarePlus, UserCheck } from "lucide-react";

interface Lead {
  id: string; fullName: string; phone: string; email: string | null; source: string;
  targetCourse: string | null; stage: string; nextFollowUp: string | null; notes: string | null;
}
interface Toast { id: number; type: "success" | "error"; message: string; }
const API_BASE = API_BASE_URL;
const getAuthHeaders = () => ({ headers: { Authorization: `Bearer ${localStorage.getItem("token")}` } });
const STAGES = ["NEW", "CONTACTED", "DEMO", "HOT", "CONVERTED", "LOST"];
const SOURCES = ["WALK_IN", "WEBSITE", "META_AD", "GOOGLE_AD", "REFERRAL", "IVR"];
const STAGE_COLORS: Record<string, string> = {
  NEW: "bg-blue-100 text-blue-700", CONTACTED: "bg-indigo-100 text-indigo-700", DEMO: "bg-amber-100 text-amber-700",
  HOT: "bg-orange-100 text-orange-700", CONVERTED: "bg-emerald-100 text-emerald-700", LOST: "bg-red-100 text-red-700",
};
const EMPTY = { fullName: "", phone: "", email: "", source: "WALK_IN", targetCourse: "" };

const LeadsPage: React.FC = () => {
  const [leads, setLeads] = useState<Lead[]>([]);
  const [pipeline, setPipeline] = useState<Record<string, number>>({});
  const [loading, setLoading] = useState(true);
  const [stageFilter, setStageFilter] = useState("all");
  const [modalOpen, setModalOpen] = useState(false);
  const [form, setForm] = useState(EMPTY);
  const [submitting, setSubmitting] = useState(false);
  const [followUpFor, setFollowUpFor] = useState<Lead | null>(null);
  const [followUpNote, setFollowUpNote] = useState("");
  const [convertFor, setConvertFor] = useState<Lead | null>(null);
  const [convertStudentId, setConvertStudentId] = useState("");
  const [toasts, setToasts] = useState<Toast[]>([]);
  const toastIdRef = React.useRef(0);
  const showToast = useCallback((type: "success" | "error", message: string) => {
    const id = ++toastIdRef.current;
    setToasts((p) => [...p, { id, type, message }]);
    setTimeout(() => setToasts((p) => p.filter((t) => t.id !== id)), 4000);
  }, []);

  const fetchLeads = useCallback(async (stage: string) => {
    try {
      const params = stage === "all" ? {} : { stage };
      const res = await axios.get(`${API_BASE}/api/leads`, { ...getAuthHeaders(), params });
      if (res.data.success) setLeads(res.data.data || []);
    } catch { showToast("error", "Failed to load leads."); }
  }, [showToast]);

  const fetchPipeline = useCallback(async () => {
    try {
      const res = await axios.get(`${API_BASE}/api/leads/pipeline`, getAuthHeaders());
      if (res.data.success) setPipeline(res.data.data || {});
    } catch { /* non-fatal */ }
  }, []);

  useEffect(() => { (async () => { setLoading(true); await Promise.all([fetchLeads("all"), fetchPipeline()]); setLoading(false); })(); }, [fetchLeads, fetchPipeline]);
  useEffect(() => { fetchLeads(stageFilter); }, [stageFilter, fetchLeads]);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.fullName.trim() || !form.phone.trim()) { showToast("error", "Name and phone are required."); return; }
    setSubmitting(true);
    try {
      const res = await axios.post(`${API_BASE}/api/leads`, form, getAuthHeaders());
      if (res.data.success) { showToast("success", "Lead added."); await Promise.all([fetchLeads(stageFilter), fetchPipeline()]); setModalOpen(false); setForm(EMPTY); }
    } catch (err: any) { showToast("error", err?.response?.data?.message || "Failed to add lead."); }
    finally { setSubmitting(false); }
  };

  const updateStage = async (lead: Lead, stage: string) => {
    if (stage === "CONVERTED") { setConvertFor(lead); return; }
    try {
      const res = await axios.put(`${API_BASE}/api/leads/${lead.id}/stage`, { stage }, getAuthHeaders());
      if (res.data.success) { showToast("success", "Stage updated."); await Promise.all([fetchLeads(stageFilter), fetchPipeline()]); }
    } catch (err: any) { showToast("error", err?.response?.data?.message || "Update failed."); }
  };

  const submitFollowUp = async () => {
    if (!followUpFor || !followUpNote.trim()) { showToast("error", "Enter a follow-up note."); return; }
    try {
      const res = await axios.post(`${API_BASE}/api/leads/${followUpFor.id}/follow-up`, { note: followUpNote.trim() }, getAuthHeaders());
      if (res.data.success) { showToast("success", "Follow-up logged."); setFollowUpFor(null); setFollowUpNote(""); await fetchLeads(stageFilter); }
    } catch (err: any) { showToast("error", err?.response?.data?.message || "Failed to log follow-up."); }
  };

  const submitConvert = async () => {
    if (!convertFor || !convertStudentId.trim()) { showToast("error", "Enter the student ID this lead converted to."); return; }
    try {
      const res = await axios.post(`${API_BASE}/api/leads/${convertFor.id}/convert`, { studentId: convertStudentId.trim() }, getAuthHeaders());
      if (res.data.success) { showToast("success", "Lead converted."); setConvertFor(null); setConvertStudentId(""); await Promise.all([fetchLeads(stageFilter), fetchPipeline()]); }
    } catch (err: any) { showToast("error", err?.response?.data?.message || "Conversion failed."); }
  };

  if (loading) return <div className="p-6 text-sm text-gray-500">Loading leads…</div>;

  return (
    <div className="p-6 max-w-7xl mx-auto space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold text-gray-900 flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-primary-100 flex items-center justify-center"><Target className="w-5 h-5 text-primary-600" /></div>
          Lead & Admission CRM
        </h1>
        <button onClick={() => setModalOpen(true)} className="inline-flex items-center gap-2 px-5 py-2.5 bg-primary-600 text-white text-sm font-medium rounded-xl hover:bg-primary-700"><Plus className="w-4 h-4" /> Add Lead</button>
      </div>

      <div className="fixed bottom-6 right-6 z-[60] flex flex-col gap-2">
        {toasts.map((t) => (
          <div key={t.id} className={`flex items-center gap-3 px-4 py-3 rounded-xl shadow-lg text-sm font-medium ${t.type === "success" ? "bg-emerald-50 text-emerald-800 border border-emerald-200" : "bg-red-50 text-red-800 border border-red-200"}`}>
            {t.type === "success" ? <CheckCircle className="w-4 h-4 text-emerald-500" /> : <XCircle className="w-4 h-4 text-red-500" />}<span>{t.message}</span>
          </div>
        ))}
      </div>

      {/* Pipeline / funnel */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
        {STAGES.map((s) => (
          <button key={s} onClick={() => setStageFilter(stageFilter === s ? "all" : s)}
            className={`rounded-xl border p-3 text-left transition ${stageFilter === s ? "border-primary-400 ring-2 ring-primary-200" : "border-gray-200 hover:border-gray-300"}`}>
            <p className={`text-xs font-semibold px-2 py-0.5 rounded-full inline-block ${STAGE_COLORS[s]}`}>{s}</p>
            <p className="text-2xl font-bold text-gray-800 mt-1.5">{pipeline[s] ?? 0}</p>
          </button>
        ))}
      </div>

      <div className="bg-white rounded-2xl shadow-sm border border-gray-100 overflow-hidden">
        {leads.length === 0 ? (
          <div className="p-12 text-center text-sm text-gray-500">No leads{stageFilter !== "all" ? ` in stage "${stageFilter}"` : ""} yet.</div>
        ) : (
          <table className="w-full text-sm">
            <thead><tr className="bg-gray-50 border-b text-left text-gray-500 text-xs uppercase">
              <th className="px-5 py-3">Name</th><th className="px-5 py-3">Phone</th><th className="px-5 py-3">Source</th>
              <th className="px-5 py-3">Course Interest</th><th className="px-5 py-3">Stage</th><th className="px-5 py-3 text-right">Actions</th>
            </tr></thead>
            <tbody className="divide-y divide-gray-50">
              {leads.map((l) => (
                <tr key={l.id} className="hover:bg-gray-50/60">
                  <td className="px-5 py-3.5 font-medium text-gray-800">{l.fullName}</td>
                  <td className="px-5 py-3.5 text-gray-500">{l.phone}</td>
                  <td className="px-5 py-3.5 text-gray-500">{l.source}</td>
                  <td className="px-5 py-3.5 text-gray-500">{l.targetCourse || "—"}</td>
                  <td className="px-5 py-3.5">
                    <select value={l.stage} onChange={(e) => updateStage(l, e.target.value)} className={`text-xs font-medium rounded-full px-2 py-1 border-0 ${STAGE_COLORS[l.stage] || "bg-gray-100 text-gray-600"}`}>
                      {STAGES.map((s) => <option key={s} value={s}>{s}</option>)}
                    </select>
                  </td>
                  <td className="px-5 py-3.5">
                    <div className="flex items-center justify-end gap-1">
                      <button onClick={() => setFollowUpFor(l)} title="Log follow-up" className="p-2 text-gray-400 hover:text-primary-600 hover:bg-primary-50 rounded-lg"><MessageSquarePlus className="w-4 h-4" /></button>
                      <button onClick={() => setConvertFor(l)} title="Convert to student" className="p-2 text-gray-400 hover:text-emerald-600 hover:bg-emerald-50 rounded-lg"><UserCheck className="w-4 h-4" /></button>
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
          <div className="bg-white rounded-2xl shadow-xl w-full max-w-md">
            <div className="flex items-center justify-between px-6 py-4 border-b"><h3 className="text-lg font-semibold">Add Lead</h3>
              <button onClick={() => setModalOpen(false)} className="text-gray-400 hover:text-gray-600"><X className="w-5 h-5" /></button></div>
            <form onSubmit={submit} className="p-6 space-y-4">
              <div><label className="block text-sm font-medium text-gray-700 mb-1.5">Full Name *</label>
                <input value={form.fullName} onChange={(e) => setForm({ ...form, fullName: e.target.value })} className="w-full px-3 py-2.5 text-sm border border-gray-300 rounded-xl outline-none focus:ring-2 focus:ring-primary-500" autoFocus /></div>
              <div><label className="block text-sm font-medium text-gray-700 mb-1.5">Phone *</label>
                <input value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} className="w-full px-3 py-2.5 text-sm border border-gray-300 rounded-xl outline-none focus:ring-2 focus:ring-primary-500" /></div>
              <div><label className="block text-sm font-medium text-gray-700 mb-1.5">Email</label>
                <input value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} className="w-full px-3 py-2.5 text-sm border border-gray-300 rounded-xl outline-none focus:ring-2 focus:ring-primary-500" /></div>
              <div className="grid grid-cols-2 gap-4">
                <div><label className="block text-sm font-medium text-gray-700 mb-1.5">Source</label>
                  <select value={form.source} onChange={(e) => setForm({ ...form, source: e.target.value })} className="w-full px-3 py-2.5 text-sm border border-gray-300 rounded-xl outline-none focus:ring-2 focus:ring-primary-500">
                    {SOURCES.map((s) => <option key={s} value={s}>{s}</option>)}
                  </select></div>
                <div><label className="block text-sm font-medium text-gray-700 mb-1.5">Course Interest</label>
                  <input value={form.targetCourse} onChange={(e) => setForm({ ...form, targetCourse: e.target.value })} className="w-full px-3 py-2.5 text-sm border border-gray-300 rounded-xl outline-none focus:ring-2 focus:ring-primary-500" /></div>
              </div>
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

      {followUpFor && (
        <div className="fixed inset-0 bg-black/40 z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-xl w-full max-w-md">
            <div className="flex items-center justify-between px-6 py-4 border-b"><h3 className="text-lg font-semibold">Log Follow-up — {followUpFor.fullName}</h3>
              <button onClick={() => { setFollowUpFor(null); setFollowUpNote(""); }} className="text-gray-400 hover:text-gray-600"><X className="w-5 h-5" /></button></div>
            <div className="p-6 space-y-4">
              <textarea value={followUpNote} onChange={(e) => setFollowUpNote(e.target.value)} rows={3} placeholder="Called, discussed fee plan, will visit Saturday…" className="w-full px-3 py-2.5 text-sm border border-gray-300 rounded-xl outline-none focus:ring-2 focus:ring-primary-500" autoFocus />
              <div className="flex items-center justify-end gap-3">
                <button onClick={() => { setFollowUpFor(null); setFollowUpNote(""); }} className="px-4 py-2.5 text-sm font-medium text-gray-600 hover:bg-gray-50 rounded-xl">Cancel</button>
                <button onClick={submitFollowUp} className="px-5 py-2.5 bg-primary-600 text-white text-sm font-medium rounded-xl hover:bg-primary-700">Save</button>
              </div>
            </div>
          </div>
        </div>
      )}

      {convertFor && (
        <div className="fixed inset-0 bg-black/40 z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-xl w-full max-w-md">
            <div className="flex items-center justify-between px-6 py-4 border-b"><h3 className="text-lg font-semibold">Convert — {convertFor.fullName}</h3>
              <button onClick={() => { setConvertFor(null); setConvertStudentId(""); }} className="text-gray-400 hover:text-gray-600"><X className="w-5 h-5" /></button></div>
            <div className="p-6 space-y-4">
              <p className="text-xs text-gray-500">Admit the student first through New Admission, then paste their Student ID here to link this lead as converted.</p>
              <input value={convertStudentId} onChange={(e) => setConvertStudentId(e.target.value)} placeholder="Student ID" className="w-full px-3 py-2.5 text-sm border border-gray-300 rounded-xl outline-none focus:ring-2 focus:ring-primary-500" autoFocus />
              <div className="flex items-center justify-end gap-3">
                <button onClick={() => { setConvertFor(null); setConvertStudentId(""); }} className="px-4 py-2.5 text-sm font-medium text-gray-600 hover:bg-gray-50 rounded-xl">Cancel</button>
                <button onClick={submitConvert} className="px-5 py-2.5 bg-emerald-600 text-white text-sm font-medium rounded-xl hover:bg-emerald-700">Mark Converted</button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default LeadsPage;
