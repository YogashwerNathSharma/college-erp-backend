import React, { useState, useEffect, useCallback } from "react";
import axios from "axios";
import { API_BASE_URL } from "../../config/api";
import { Briefcase, Plus, Edit3, Trash2, X, CheckCircle, XCircle, Loader2, ChevronDown, ChevronUp, BarChart3, GraduationCap, FileCheck2 } from "lucide-react";

interface PlacementRecord { id: string; studentId: string; status: string; packageOffered: string | null; }
interface Drive {
  id: string; companyName: string; jobRole: string | null; driveDate: string | null;
  eligibilityCriteria: string | null; packageOffered: string | null; status: string; records: PlacementRecord[];
}
interface Analytics { totalDrives: number; totalApplications: number; totalSelected: number; totalOffersAccepted: number; averageCtc: number; highestCtc: number; }
interface Offer { id: string; studentId: string; designation: string | null; ctc: number | null; status: string; }
interface Internship { id: string; studentId: string; companyName: string; role: string | null; stipend: number | null; status: string; }
interface Toast { id: number; type: "success" | "error"; message: string; }
const API_BASE = API_BASE_URL;
const getAuthHeaders = () => ({ headers: { Authorization: `Bearer ${localStorage.getItem("token")}` } });
const EMPTY = { companyName: "", jobRole: "", driveDate: "", eligibilityCriteria: "", packageOffered: "", status: "UPCOMING" };
const STATUS_COLORS: Record<string, string> = { UPCOMING: "bg-blue-100 text-blue-700", ONGOING: "bg-amber-100 text-amber-700", COMPLETED: "bg-emerald-100 text-emerald-700", CANCELLED: "bg-red-100 text-red-700" };

const PlacementsPage: React.FC = () => {
  const [drives, setDrives] = useState<Drive[]>([]);
  const [loading, setLoading] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);
  const [mode, setMode] = useState<"add" | "edit">("add");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState(EMPTY);
  const [submitting, setSubmitting] = useState(false);
  const [expanded, setExpanded] = useState<string | null>(null);
  const [recordStudentId, setRecordStudentId] = useState("");
  const [analytics, setAnalytics] = useState<Analytics | null>(null);
  const [offers, setOffers] = useState<Offer[]>([]);
  const [internships, setInternships] = useState<Internship[]>([]);
  const [internshipForm, setInternshipForm] = useState({ studentId: "", companyName: "", role: "", startDate: "", stipend: "" });
  const [toasts, setToasts] = useState<Toast[]>([]);
  const toastIdRef = React.useRef(0);
  const showToast = useCallback((type: "success" | "error", message: string) => {
    const id = ++toastIdRef.current;
    setToasts((p) => [...p, { id, type, message }]);
    setTimeout(() => setToasts((p) => p.filter((t) => t.id !== id)), 4000);
  }, []);

  const fetchDrives = useCallback(async () => {
    try {
      const res = await axios.get(`${API_BASE}/api/placements/drives`, getAuthHeaders());
      if (res.data.success) setDrives(res.data.data || []);
    } catch { showToast("error", "Failed to load placement drives."); }
  }, [showToast]);

  const fetchExtras = useCallback(async () => {
    try {
      const [a, o, i] = await Promise.all([
        axios.get(`${API_BASE}/api/placements/analytics`, getAuthHeaders()),
        axios.get(`${API_BASE}/api/placements/offers`, getAuthHeaders()),
        axios.get(`${API_BASE}/api/placements/internships`, getAuthHeaders()),
      ]);
      if (a.data.success) setAnalytics(a.data.data);
      if (o.data.success) setOffers(o.data.data || []);
      if (i.data.success) setInternships(i.data.data || []);
    } catch { /* non-critical — drives list still works without these */ }
  }, []);

  const submitInternship = async () => {
    if (!internshipForm.studentId.trim() || !internshipForm.companyName.trim() || !internshipForm.startDate) { showToast("error", "Student ID, company and start date are required."); return; }
    try {
      const res = await axios.post(`${API_BASE}/api/placements/internships`, internshipForm, getAuthHeaders());
      if (res.data.success) { showToast("success", "Internship logged."); setInternshipForm({ studentId: "", companyName: "", role: "", startDate: "", stipend: "" }); await fetchExtras(); }
    } catch (err: any) { showToast("error", err?.response?.data?.message || "Failed to log internship."); }
  };

  useEffect(() => { (async () => { setLoading(true); await Promise.all([fetchDrives(), fetchExtras()]); setLoading(false); })(); }, [fetchDrives, fetchExtras]);

  const openAdd = () => { setMode("add"); setEditingId(null); setForm(EMPTY); setModalOpen(true); };
  const openEdit = (d: Drive) => {
    setMode("edit"); setEditingId(d.id);
    setForm({ companyName: d.companyName, jobRole: d.jobRole || "", driveDate: d.driveDate ? d.driveDate.slice(0, 10) : "", eligibilityCriteria: d.eligibilityCriteria || "", packageOffered: d.packageOffered || "", status: d.status });
    setModalOpen(true);
  };
  const close = () => { setModalOpen(false); setEditingId(null); setForm(EMPTY); };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.companyName.trim()) { showToast("error", "Company name is required."); return; }
    setSubmitting(true);
    try {
      if (mode === "add") {
        const res = await axios.post(`${API_BASE}/api/placements/drives`, form, getAuthHeaders());
        if (res.data.success) { showToast("success", "Drive added."); await fetchDrives(); close(); }
      } else {
        const res = await axios.put(`${API_BASE}/api/placements/drives/${editingId}`, form, getAuthHeaders());
        if (res.data.success) { showToast("success", "Updated."); await fetchDrives(); close(); }
      }
    } catch (err: any) { showToast("error", err?.response?.data?.message || "Operation failed."); }
    finally { setSubmitting(false); }
  };

  const remove = async (d: Drive) => {
    if (!confirm(`Delete the "${d.companyName}" drive?`)) return;
    try {
      const res = await axios.delete(`${API_BASE}/api/placements/drives/${d.id}`, getAuthHeaders());
      if (res.data.success) { showToast("success", "Deleted."); await fetchDrives(); }
    } catch (err: any) { showToast("error", err?.response?.data?.message || "Delete failed."); }
  };

  const addRecord = async (driveId: string) => {
    if (!recordStudentId.trim()) { showToast("error", "Enter a student ID."); return; }
    try {
      const res = await axios.post(`${API_BASE}/api/placements/drives/${driveId}/records`, { studentId: recordStudentId.trim() }, getAuthHeaders());
      if (res.data.success) { showToast("success", "Student added to drive."); setRecordStudentId(""); await fetchDrives(); }
    } catch (err: any) { showToast("error", err?.response?.data?.message || "Failed to add record."); }
  };

  const updateRecordStatus = async (recordId: string, status: string) => {
    try {
      const res = await axios.put(`${API_BASE}/api/placements/records/${recordId}`, { status }, getAuthHeaders());
      if (res.data.success) { showToast("success", "Record updated."); await fetchDrives(); }
    } catch (err: any) { showToast("error", err?.response?.data?.message || "Update failed."); }
  };

  if (loading) return <div className="p-6 text-sm text-gray-500">Loading placement drives…</div>;

  return (
    <div className="p-6 max-w-7xl mx-auto space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold text-gray-900 flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-primary-100 flex items-center justify-center"><Briefcase className="w-5 h-5 text-primary-600" /></div>
          Placements / Career Services
        </h1>
        <button onClick={openAdd} className="inline-flex items-center gap-2 px-5 py-2.5 bg-primary-600 text-white text-sm font-medium rounded-xl hover:bg-primary-700"><Plus className="w-4 h-4" /> Add Drive</button>
      </div>

      {/* Blueprint v1.0 §2.3 — placement analytics summary cards */}
      {analytics && (
        <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
          {[
            { label: "Drives", value: analytics.totalDrives },
            { label: "Applications", value: analytics.totalApplications },
            { label: "Selected", value: analytics.totalSelected },
            { label: "Offers Accepted", value: analytics.totalOffersAccepted },
            { label: "Avg CTC", value: analytics.averageCtc ? `₹${Math.round(analytics.averageCtc).toLocaleString()}` : "—" },
          ].map((c) => (
            <div key={c.label} className="bg-white rounded-xl border border-gray-100 p-4 text-center">
              <div className="text-xl font-bold text-primary-600 flex items-center justify-center gap-1"><BarChart3 className="w-4 h-4" />{c.value}</div>
              <div className="text-xs text-gray-500 mt-1">{c.label}</div>
            </div>
          ))}
        </div>
      )}

      <div className="fixed bottom-6 right-6 z-[60] flex flex-col gap-2">
        {toasts.map((t) => (
          <div key={t.id} className={`flex items-center gap-3 px-4 py-3 rounded-xl shadow-lg text-sm font-medium ${t.type === "success" ? "bg-emerald-50 text-emerald-800 border border-emerald-200" : "bg-red-50 text-red-800 border border-red-200"}`}>
            {t.type === "success" ? <CheckCircle className="w-4 h-4 text-emerald-500" /> : <XCircle className="w-4 h-4 text-red-500" />}<span>{t.message}</span>
          </div>
        ))}
      </div>

      <div className="space-y-3">
        {drives.length === 0 && <div className="bg-white rounded-2xl border border-gray-100 p-12 text-center text-sm text-gray-500">No placement drives yet.</div>}
        {drives.map((d) => (
          <div key={d.id} className="bg-white rounded-2xl shadow-sm border border-gray-100 overflow-hidden">
            <div className="flex items-center justify-between px-5 py-4 cursor-pointer" onClick={() => setExpanded(expanded === d.id ? null : d.id)}>
              <div>
                <div className="flex items-center gap-2">
                  <span className="font-semibold text-gray-800">{d.companyName}</span>
                  <span className={`text-xs font-medium px-2 py-0.5 rounded-full ${STATUS_COLORS[d.status] || "bg-gray-100 text-gray-600"}`}>{d.status}</span>
                </div>
                <p className="text-xs text-gray-500 mt-1">{d.jobRole || "—"} {d.packageOffered ? `· ${d.packageOffered}` : ""} {d.driveDate ? `· ${d.driveDate.slice(0, 10)}` : ""} · {d.records?.length || 0} student(s)</p>
              </div>
              <div className="flex items-center gap-1">
                <button onClick={(e) => { e.stopPropagation(); openEdit(d); }} className="p-2 text-gray-400 hover:text-primary-600 hover:bg-primary-50 rounded-lg"><Edit3 className="w-4 h-4" /></button>
                <button onClick={(e) => { e.stopPropagation(); remove(d); }} className="p-2 text-gray-400 hover:text-red-600 hover:bg-red-50 rounded-lg"><Trash2 className="w-4 h-4" /></button>
                {expanded === d.id ? <ChevronUp className="w-4 h-4 text-gray-400" /> : <ChevronDown className="w-4 h-4 text-gray-400" />}
              </div>
            </div>
            {expanded === d.id && (
              <div className="border-t border-gray-100 p-5 space-y-3">
                <div className="flex gap-2">
                  <input value={recordStudentId} onChange={(e) => setRecordStudentId(e.target.value)} placeholder="Student ID" className="flex-1 px-3 py-2 text-sm border border-gray-300 rounded-lg outline-none focus:ring-2 focus:ring-primary-500" />
                  <button onClick={() => addRecord(d.id)} className="px-4 py-2 bg-primary-600 text-white text-sm rounded-lg hover:bg-primary-700">Add Student</button>
                </div>
                {d.records?.length ? (
                  <table className="w-full text-sm">
                    <thead><tr className="text-left text-gray-500 text-xs uppercase"><th className="py-1">Student ID</th><th className="py-1">Package</th><th className="py-1">Status</th></tr></thead>
                    <tbody>
                      {d.records.map((r) => (
                        <tr key={r.id} className="border-t border-gray-50">
                          <td className="py-2 text-gray-700">{r.studentId}</td>
                          <td className="py-2 text-gray-500">{r.packageOffered || "—"}</td>
                          <td className="py-2">
                            <select value={r.status} onChange={(e) => updateRecordStatus(r.id, e.target.value)} className="text-xs border border-gray-300 rounded-lg px-2 py-1">
                              <option value="APPLIED">Applied</option><option value="SHORTLISTED">Shortlisted</option><option value="SELECTED">Selected</option><option value="REJECTED">Rejected</option>
                            </select>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                ) : <p className="text-xs text-gray-400">No students added to this drive yet.</p>}
              </div>
            )}
          </div>
        ))}
      </div>

      {/* Blueprint v1.0 §2.3 — Offer Vault + Internship Logs */}
      <div className="grid md:grid-cols-2 gap-5">
        <div className="bg-white rounded-2xl shadow-sm border border-gray-100 p-5">
          <h3 className="font-semibold text-gray-800 flex items-center gap-2 mb-3"><FileCheck2 className="w-4 h-4" /> Offer Vault</h3>
          <table className="w-full text-sm">
            <thead><tr className="text-left text-gray-500 text-xs uppercase"><th className="py-1">Student</th><th className="py-1">Designation</th><th className="py-1">CTC</th><th className="py-1">Status</th></tr></thead>
            <tbody>
              {offers.map((o) => (
                <tr key={o.id} className="border-t border-gray-50">
                  <td className="py-2 text-gray-400 text-xs">{o.studentId.slice(-6)}</td>
                  <td className="py-2 text-gray-700">{o.designation || "—"}</td>
                  <td className="py-2 text-gray-500">{o.ctc ? `₹${o.ctc.toLocaleString()}` : "—"}</td>
                  <td className="py-2 text-gray-500">{o.status}</td>
                </tr>
              ))}
              {offers.length === 0 && <tr><td colSpan={4} className="text-center text-gray-400 py-6">No offers yet.</td></tr>}
            </tbody>
          </table>
        </div>
        <div className="bg-white rounded-2xl shadow-sm border border-gray-100 p-5">
          <h3 className="font-semibold text-gray-800 flex items-center gap-2 mb-3"><GraduationCap className="w-4 h-4" /> Internship Logs</h3>
          <div className="flex flex-wrap gap-2 mb-3">
            <input value={internshipForm.studentId} onChange={(e) => setInternshipForm({ ...internshipForm, studentId: e.target.value })} placeholder="Student ID" className="flex-1 min-w-[110px] px-2 py-1.5 text-xs border border-gray-300 rounded-lg" />
            <input value={internshipForm.companyName} onChange={(e) => setInternshipForm({ ...internshipForm, companyName: e.target.value })} placeholder="Company" className="flex-1 min-w-[110px] px-2 py-1.5 text-xs border border-gray-300 rounded-lg" />
            <input type="date" value={internshipForm.startDate} onChange={(e) => setInternshipForm({ ...internshipForm, startDate: e.target.value })} className="px-2 py-1.5 text-xs border border-gray-300 rounded-lg" />
            <button onClick={submitInternship} className="px-3 py-1.5 bg-primary-600 text-white text-xs rounded-lg hover:bg-primary-700">Log</button>
          </div>
          <table className="w-full text-sm">
            <thead><tr className="text-left text-gray-500 text-xs uppercase"><th className="py-1">Student</th><th className="py-1">Company</th><th className="py-1">Status</th></tr></thead>
            <tbody>
              {internships.map((i) => (
                <tr key={i.id} className="border-t border-gray-50">
                  <td className="py-2 text-gray-400 text-xs">{i.studentId.slice(-6)}</td>
                  <td className="py-2 text-gray-700">{i.companyName}{i.role ? ` · ${i.role}` : ""}</td>
                  <td className="py-2 text-gray-500">{i.status}</td>
                </tr>
              ))}
              {internships.length === 0 && <tr><td colSpan={3} className="text-center text-gray-400 py-6">No internships logged yet.</td></tr>}
            </tbody>
          </table>
        </div>
      </div>

      {modalOpen && (
        <div className="fixed inset-0 bg-black/40 z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-xl w-full max-w-lg max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between px-6 py-4 border-b"><h3 className="text-lg font-semibold">{mode === "add" ? "Add Placement Drive" : "Edit Drive"}</h3>
              <button onClick={close} className="text-gray-400 hover:text-gray-600"><X className="w-5 h-5" /></button></div>
            <form onSubmit={submit} className="p-6 space-y-4">
              <div><label className="block text-sm font-medium text-gray-700 mb-1.5">Company Name *</label>
                <input value={form.companyName} onChange={(e) => setForm({ ...form, companyName: e.target.value })} className="w-full px-3 py-2.5 text-sm border border-gray-300 rounded-xl outline-none focus:ring-2 focus:ring-primary-500" autoFocus /></div>
              <div className="grid grid-cols-2 gap-4">
                <div><label className="block text-sm font-medium text-gray-700 mb-1.5">Job Role</label>
                  <input value={form.jobRole} onChange={(e) => setForm({ ...form, jobRole: e.target.value })} className="w-full px-3 py-2.5 text-sm border border-gray-300 rounded-xl outline-none focus:ring-2 focus:ring-primary-500" /></div>
                <div><label className="block text-sm font-medium text-gray-700 mb-1.5">Drive Date</label>
                  <input type="date" value={form.driveDate} onChange={(e) => setForm({ ...form, driveDate: e.target.value })} className="w-full px-3 py-2.5 text-sm border border-gray-300 rounded-xl outline-none focus:ring-2 focus:ring-primary-500" /></div>
                <div><label className="block text-sm font-medium text-gray-700 mb-1.5">Package Offered</label>
                  <input value={form.packageOffered} onChange={(e) => setForm({ ...form, packageOffered: e.target.value })} className="w-full px-3 py-2.5 text-sm border border-gray-300 rounded-xl outline-none focus:ring-2 focus:ring-primary-500" /></div>
                <div><label className="block text-sm font-medium text-gray-700 mb-1.5">Status</label>
                  <select value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value })} className="w-full px-3 py-2.5 text-sm border border-gray-300 rounded-xl outline-none focus:ring-2 focus:ring-primary-500">
                    <option value="UPCOMING">Upcoming</option><option value="ONGOING">Ongoing</option><option value="COMPLETED">Completed</option><option value="CANCELLED">Cancelled</option>
                  </select></div>
              </div>
              <div><label className="block text-sm font-medium text-gray-700 mb-1.5">Eligibility Criteria</label>
                <textarea value={form.eligibilityCriteria} onChange={(e) => setForm({ ...form, eligibilityCriteria: e.target.value })} rows={2} className="w-full px-3 py-2.5 text-sm border border-gray-300 rounded-xl outline-none focus:ring-2 focus:ring-primary-500" /></div>
              <div className="flex items-center justify-end gap-3 pt-2">
                <button type="button" onClick={close} className="px-4 py-2.5 text-sm font-medium text-gray-600 hover:bg-gray-50 rounded-xl">Cancel</button>
                <button type="submit" disabled={submitting} className="px-5 py-2.5 bg-primary-600 text-white text-sm font-medium rounded-xl hover:bg-primary-700 disabled:opacity-50 inline-flex items-center gap-2">
                  {submitting && <Loader2 className="w-4 h-4 animate-spin" />}{mode === "add" ? "Create" : "Save"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

export default PlacementsPage;
