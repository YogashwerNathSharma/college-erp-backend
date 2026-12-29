import React, { useState, useEffect, useCallback } from "react";
import axios from "axios";
import { API_BASE_URL } from "../../config/api";
import { ClipboardEdit, Plus, X, CheckCircle, XCircle, Loader2 } from "lucide-react";

interface Registration {
  id: string; studentId: string; subjectId: string; academicYearId: string;
  semester: string | null; creditHours: number; status: string; grade: string | null;
}
interface Toast { id: number; type: "success" | "error"; message: string; }
const API_BASE = API_BASE_URL;
const getAuthHeaders = () => ({ headers: { Authorization: `Bearer ${localStorage.getItem("token")}` } });
const EMPTY = { studentId: "", subjectId: "", academicYearId: "", semester: "", creditHours: "" };
const STATUS_COLORS: Record<string, string> = { REGISTERED: "bg-blue-100 text-blue-700", DROPPED: "bg-red-100 text-red-700", COMPLETED: "bg-emerald-100 text-emerald-700" };

const CourseRegistrationsPage: React.FC = () => {
  const [records, setRecords] = useState<Registration[]>([]);
  const [loading, setLoading] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);
  const [form, setForm] = useState(EMPTY);
  const [submitting, setSubmitting] = useState(false);
  const [toasts, setToasts] = useState<Toast[]>([]);
  const toastIdRef = React.useRef(0);
  const showToast = useCallback((type: "success" | "error", message: string) => {
    const id = ++toastIdRef.current;
    setToasts((p) => [...p, { id, type, message }]);
    setTimeout(() => setToasts((p) => p.filter((t) => t.id !== id)), 4000);
  }, []);

  const fetchRecords = useCallback(async () => {
    try {
      const res = await axios.get(`${API_BASE}/api/course-registrations`, getAuthHeaders());
      if (res.data.success) setRecords(res.data.data || []);
    } catch { showToast("error", "Failed to load course registrations."); }
  }, [showToast]);

  useEffect(() => { (async () => { setLoading(true); await fetchRecords(); setLoading(false); })(); }, [fetchRecords]);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.studentId.trim() || !form.subjectId.trim() || !form.academicYearId.trim()) {
      showToast("error", "Student ID, Subject ID and Academic Year ID are required."); return;
    }
    setSubmitting(true);
    try {
      const res = await axios.post(`${API_BASE}/api/course-registrations`, form, getAuthHeaders());
      if (res.data.success) { showToast("success", "Registered."); await fetchRecords(); setModalOpen(false); setForm(EMPTY); }
    } catch (err: any) { showToast("error", err?.response?.data?.message || "Registration failed."); }
    finally { setSubmitting(false); }
  };

  const updateStatus = async (id: string, status: string) => {
    try {
      const res = await axios.put(`${API_BASE}/api/course-registrations/${id}`, { status }, getAuthHeaders());
      if (res.data.success) { showToast("success", "Updated."); await fetchRecords(); }
    } catch (err: any) { showToast("error", err?.response?.data?.message || "Update failed."); }
  };

  const updateGrade = async (id: string, grade: string) => {
    try {
      await axios.put(`${API_BASE}/api/course-registrations/${id}`, { grade }, getAuthHeaders());
      await fetchRecords();
    } catch { /* ignore — retried on next save */ }
  };

  if (loading) return <div className="p-6 text-sm text-gray-500">Loading course registrations…</div>;

  return (
    <div className="p-6 max-w-7xl mx-auto space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold text-gray-900 flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-primary-100 flex items-center justify-center"><ClipboardEdit className="w-5 h-5 text-primary-600" /></div>
          Course Registration & Credits
        </h1>
        <button onClick={() => setModalOpen(true)} className="inline-flex items-center gap-2 px-5 py-2.5 bg-primary-600 text-white text-sm font-medium rounded-xl hover:bg-primary-700"><Plus className="w-4 h-4" /> Register Course</button>
      </div>

      <div className="fixed bottom-6 right-6 z-[60] flex flex-col gap-2">
        {toasts.map((t) => (
          <div key={t.id} className={`flex items-center gap-3 px-4 py-3 rounded-xl shadow-lg text-sm font-medium ${t.type === "success" ? "bg-emerald-50 text-emerald-800 border border-emerald-200" : "bg-red-50 text-red-800 border border-red-200"}`}>
            {t.type === "success" ? <CheckCircle className="w-4 h-4 text-emerald-500" /> : <XCircle className="w-4 h-4 text-red-500" />}<span>{t.message}</span>
          </div>
        ))}
      </div>

      <div className="bg-white rounded-2xl shadow-sm border border-gray-100 overflow-hidden">
        {records.length === 0 ? (
          <div className="p-12 text-center text-sm text-gray-500">No course registrations yet.</div>
        ) : (
          <table className="w-full text-sm">
            <thead><tr className="bg-gray-50 border-b text-left text-gray-500 text-xs uppercase">
              <th className="px-5 py-3">Student</th><th className="px-5 py-3">Subject</th><th className="px-5 py-3">Semester</th><th className="px-5 py-3">Credits</th><th className="px-5 py-3">Grade</th><th className="px-5 py-3">Status</th>
            </tr></thead>
            <tbody className="divide-y divide-gray-50">
              {records.map((r) => (
                <tr key={r.id} className="hover:bg-gray-50/60">
                  <td className="px-5 py-3.5 text-gray-700">{r.studentId}</td>
                  <td className="px-5 py-3.5 text-gray-700">{r.subjectId}</td>
                  <td className="px-5 py-3.5 text-gray-500">{r.semester || "—"}</td>
                  <td className="px-5 py-3.5 text-gray-500">{r.creditHours}</td>
                  <td className="px-5 py-3.5">
                    <input defaultValue={r.grade || ""} onBlur={(e) => e.target.value !== (r.grade || "") && updateGrade(r.id, e.target.value)} className="w-16 px-2 py-1 text-xs border border-gray-300 rounded-lg" placeholder="—" />
                  </td>
                  <td className="px-5 py-3.5">
                    <select value={r.status} onChange={(e) => updateStatus(r.id, e.target.value)} className={`text-xs font-medium rounded-full px-2 py-1 border-0 ${STATUS_COLORS[r.status] || "bg-gray-100 text-gray-600"}`}>
                      <option value="REGISTERED">Registered</option><option value="DROPPED">Dropped</option><option value="COMPLETED">Completed</option>
                    </select>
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
            <div className="flex items-center justify-between px-6 py-4 border-b"><h3 className="text-lg font-semibold">Register a Course</h3>
              <button onClick={() => setModalOpen(false)} className="text-gray-400 hover:text-gray-600"><X className="w-5 h-5" /></button></div>
            <form onSubmit={submit} className="p-6 space-y-4">
              <div><label className="block text-sm font-medium text-gray-700 mb-1.5">Student ID *</label>
                <input value={form.studentId} onChange={(e) => setForm({ ...form, studentId: e.target.value })} className="w-full px-3 py-2.5 text-sm border border-gray-300 rounded-xl outline-none focus:ring-2 focus:ring-primary-500" autoFocus /></div>
              <div><label className="block text-sm font-medium text-gray-700 mb-1.5">Subject ID *</label>
                <input value={form.subjectId} onChange={(e) => setForm({ ...form, subjectId: e.target.value })} className="w-full px-3 py-2.5 text-sm border border-gray-300 rounded-xl outline-none focus:ring-2 focus:ring-primary-500" /></div>
              <div><label className="block text-sm font-medium text-gray-700 mb-1.5">Academic Year ID *</label>
                <input value={form.academicYearId} onChange={(e) => setForm({ ...form, academicYearId: e.target.value })} className="w-full px-3 py-2.5 text-sm border border-gray-300 rounded-xl outline-none focus:ring-2 focus:ring-primary-500" /></div>
              <div className="grid grid-cols-2 gap-4">
                <div><label className="block text-sm font-medium text-gray-700 mb-1.5">Semester</label>
                  <input value={form.semester} onChange={(e) => setForm({ ...form, semester: e.target.value })} className="w-full px-3 py-2.5 text-sm border border-gray-300 rounded-xl outline-none focus:ring-2 focus:ring-primary-500" /></div>
                <div><label className="block text-sm font-medium text-gray-700 mb-1.5">Credit Hours</label>
                  <input type="number" value={form.creditHours} onChange={(e) => setForm({ ...form, creditHours: e.target.value })} className="w-full px-3 py-2.5 text-sm border border-gray-300 rounded-xl outline-none focus:ring-2 focus:ring-primary-500" /></div>
              </div>
              <div className="flex items-center justify-end gap-3 pt-2">
                <button type="button" onClick={() => setModalOpen(false)} className="px-4 py-2.5 text-sm font-medium text-gray-600 hover:bg-gray-50 rounded-xl">Cancel</button>
                <button type="submit" disabled={submitting} className="px-5 py-2.5 bg-primary-600 text-white text-sm font-medium rounded-xl hover:bg-primary-700 disabled:opacity-50 inline-flex items-center gap-2">
                  {submitting && <Loader2 className="w-4 h-4 animate-spin" />}Register
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

export default CourseRegistrationsPage;
