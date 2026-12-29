import React, { useState, useEffect, useCallback } from "react";
import axios from "axios";
import { API_BASE_URL } from "../../config/api";
import { Globe2, Plus, X, CheckCircle, XCircle, Plane } from "lucide-react";

interface IntlStudent { id: string; studentId: string; passportNumber: string; nationality: string; visaType: string | null; visaExpiryDate: string | null; frroStatus: string; frroRegistrationNumber: string | null; }
interface Program { id: string; partnerUniversity: string; country: string; programName: string; startDate: string; endDate: string; seatsAvailable: number; status: string; }
interface Application { id: string; programId: string; studentId: string; status: string; }
interface Toast { id: number; type: "success" | "error"; message: string; }
const API_BASE = API_BASE_URL;
const getAuthHeaders = () => ({ headers: { Authorization: `Bearer ${localStorage.getItem("token")}` } });
const FRRO_COLORS: Record<string, string> = { PENDING: "bg-gray-100 text-gray-600", REGISTERED: "bg-emerald-100 text-emerald-700", EXPIRED: "bg-red-100 text-red-700" };
const APP_COLORS: Record<string, string> = { APPLIED: "bg-gray-100 text-gray-600", SELECTED: "bg-blue-100 text-blue-700", REJECTED: "bg-red-100 text-red-700", COMPLETED: "bg-emerald-100 text-emerald-700" };

const InternationalOfficePage: React.FC = () => {
  const [tab, setTab] = useState<"students" | "programs" | "applications">("students");
  const [loading, setLoading] = useState(true);
  const [students, setStudents] = useState<IntlStudent[]>([]);
  const [programs, setPrograms] = useState<Program[]>([]);
  const [applications, setApplications] = useState<Application[]>([]);

  const [studentModalOpen, setStudentModalOpen] = useState(false);
  const [studentForm, setStudentForm] = useState({ studentId: "", passportNumber: "", nationality: "", visaType: "", visaExpiryDate: "" });
  const [programModalOpen, setProgramModalOpen] = useState(false);
  const [programForm, setProgramForm] = useState({ partnerUniversity: "", country: "", programName: "", startDate: "", endDate: "", seatsAvailable: "" });
  const [appModalOpen, setAppModalOpen] = useState(false);
  const [appForm, setAppForm] = useState({ programId: "", studentId: "" });

  const [toasts, setToasts] = useState<Toast[]>([]);
  const toastIdRef = React.useRef(0);
  const showToast = useCallback((type: "success" | "error", message: string) => {
    const id = ++toastIdRef.current;
    setToasts((p) => [...p, { id, type, message }]);
    setTimeout(() => setToasts((p) => p.filter((t) => t.id !== id)), 4000);
  }, []);

  const loadAll = useCallback(async () => {
    try {
      const [s, p, a] = await Promise.all([
        axios.get(`${API_BASE}/api/international-office/students`, getAuthHeaders()),
        axios.get(`${API_BASE}/api/international-office/programs`, getAuthHeaders()),
        axios.get(`${API_BASE}/api/international-office/applications`, getAuthHeaders()),
      ]);
      if (s.data.success) setStudents(s.data.data || []);
      if (p.data.success) setPrograms(p.data.data || []);
      if (a.data.success) setApplications(a.data.data || []);
    } catch { showToast("error", "Failed to load international office data."); }
  }, [showToast]);

  useEffect(() => { (async () => { setLoading(true); await loadAll(); setLoading(false); })(); }, [loadAll]);

  const submitStudent = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!studentForm.studentId.trim() || !studentForm.passportNumber.trim() || !studentForm.nationality.trim()) { showToast("error", "Student ID, passport number, and nationality are required."); return; }
    try {
      const res = await axios.post(`${API_BASE}/api/international-office/students`, studentForm, getAuthHeaders());
      if (res.data.success) { showToast("success", "International student registered."); await loadAll(); setStudentModalOpen(false); }
    } catch (err: any) { showToast("error", err?.response?.data?.message || "Failed to register student."); }
  };

  const updateFrro = async (id: string, frroStatus: string) => {
    try {
      const res = await axios.put(`${API_BASE}/api/international-office/students/${id}/frro`, { frroStatus }, getAuthHeaders());
      if (res.data.success) { showToast("success", "FRRO status updated."); await loadAll(); }
    } catch (err: any) { showToast("error", err?.response?.data?.message || "Update failed."); }
  };

  const submitProgram = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!programForm.partnerUniversity.trim() || !programForm.country.trim() || !programForm.programName.trim() || !programForm.startDate || !programForm.endDate) { showToast("error", "All fields except seats are required."); return; }
    try {
      const res = await axios.post(`${API_BASE}/api/international-office/programs`, programForm, getAuthHeaders());
      if (res.data.success) { showToast("success", "Exchange program created."); await loadAll(); setProgramModalOpen(false); }
    } catch (err: any) { showToast("error", err?.response?.data?.message || "Failed to create program."); }
  };

  const closeProgram = async (id: string) => {
    try {
      const res = await axios.post(`${API_BASE}/api/international-office/programs/${id}/close`, {}, getAuthHeaders());
      if (res.data.success) { showToast("success", "Program closed."); await loadAll(); }
    } catch (err: any) { showToast("error", err?.response?.data?.message || "Action failed."); }
  };

  const submitApplication = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!appForm.programId.trim() || !appForm.studentId.trim()) { showToast("error", "Program ID and student ID are required."); return; }
    try {
      const res = await axios.post(`${API_BASE}/api/international-office/applications`, appForm, getAuthHeaders());
      if (res.data.success) { showToast("success", "Application submitted."); await loadAll(); setAppModalOpen(false); }
    } catch (err: any) { showToast("error", err?.response?.data?.message || "Failed to apply."); }
  };

  const appAction = async (id: string, action: "select" | "reject" | "complete") => {
    try {
      const res = await axios.post(`${API_BASE}/api/international-office/applications/${id}/${action}`, {}, getAuthHeaders());
      if (res.data.success) { showToast("success", "Application updated."); await loadAll(); }
    } catch (err: any) { showToast("error", err?.response?.data?.message || "Action failed."); }
  };

  if (loading) return <div className="p-6 text-sm text-gray-500">Loading international office…</div>;

  return (
    <div className="p-6 max-w-7xl mx-auto space-y-6">
      <h1 className="text-2xl font-bold text-gray-900 flex items-center gap-3">
        <div className="w-10 h-10 rounded-xl bg-primary-100 flex items-center justify-center"><Globe2 className="w-5 h-5 text-primary-600" /></div>
        International Office
      </h1>

      <div className="fixed bottom-6 right-6 z-[60] flex flex-col gap-2">
        {toasts.map((t) => (
          <div key={t.id} className={`flex items-center gap-3 px-4 py-3 rounded-xl shadow-lg text-sm font-medium ${t.type === "success" ? "bg-emerald-50 text-emerald-800 border border-emerald-200" : "bg-red-50 text-red-800 border border-red-200"}`}>
            {t.type === "success" ? <CheckCircle className="w-4 h-4 text-emerald-500" /> : <XCircle className="w-4 h-4 text-red-500" />}<span>{t.message}</span>
          </div>
        ))}
      </div>

      <div className="flex gap-2 border-b border-gray-200">
        <button onClick={() => setTab("students")} className={`px-4 py-2.5 text-sm font-medium border-b-2 -mb-px ${tab === "students" ? "border-primary-600 text-primary-600" : "border-transparent text-gray-500 hover:text-gray-700"}`}>Visa / FRRO</button>
        <button onClick={() => setTab("programs")} className={`flex items-center gap-2 px-4 py-2.5 text-sm font-medium border-b-2 -mb-px ${tab === "programs" ? "border-primary-600 text-primary-600" : "border-transparent text-gray-500 hover:text-gray-700"}`}><Plane className="w-4 h-4" /> Exchange Programs</button>
        <button onClick={() => setTab("applications")} className={`px-4 py-2.5 text-sm font-medium border-b-2 -mb-px ${tab === "applications" ? "border-primary-600 text-primary-600" : "border-transparent text-gray-500 hover:text-gray-700"}`}>Applications</button>
      </div>

      {tab === "students" && (
        <div className="bg-white rounded-2xl shadow-sm border border-gray-100 p-5">
          <div className="flex justify-end mb-3"><button onClick={() => setStudentModalOpen(true)} className="inline-flex items-center gap-2 px-4 py-2 bg-primary-600 text-white text-sm font-medium rounded-xl hover:bg-primary-700"><Plus className="w-4 h-4" /> Register Student</button></div>
          <table className="w-full text-sm">
            <thead><tr className="text-left text-gray-500 text-xs uppercase"><th className="py-1">Student</th><th className="py-1">Passport</th><th className="py-1">Nationality</th><th className="py-1">Visa Expiry</th><th className="py-1">FRRO</th><th className="py-1"></th></tr></thead>
            <tbody>
              {students.map((s) => (
                <tr key={s.id} className="border-t border-gray-50">
                  <td className="py-2 text-gray-400 text-xs">{s.studentId.slice(-6)}</td>
                  <td className="py-2 text-gray-700">{s.passportNumber}</td>
                  <td className="py-2 text-gray-500">{s.nationality}</td>
                  <td className="py-2 text-gray-500">{s.visaExpiryDate ? s.visaExpiryDate.slice(0, 10) : "—"}</td>
                  <td className="py-2"><span className={`text-xs px-2 py-0.5 rounded-full ${FRRO_COLORS[s.frroStatus]}`}>{s.frroStatus}</span></td>
                  <td className="py-2 text-right space-x-2">
                    {s.frroStatus !== "REGISTERED" && <button onClick={() => updateFrro(s.id, "REGISTERED")} className="text-xs text-emerald-600 hover:underline">Mark Registered</button>}
                    {s.frroStatus !== "EXPIRED" && <button onClick={() => updateFrro(s.id, "EXPIRED")} className="text-xs text-red-600 hover:underline">Mark Expired</button>}
                  </td>
                </tr>
              ))}
              {students.length === 0 && <tr><td colSpan={6} className="text-center text-gray-400 py-6">No international students registered yet.</td></tr>}
            </tbody>
          </table>
        </div>
      )}

      {tab === "programs" && (
        <div className="bg-white rounded-2xl shadow-sm border border-gray-100 p-5">
          <div className="flex justify-end mb-3"><button onClick={() => setProgramModalOpen(true)} className="inline-flex items-center gap-2 px-4 py-2 bg-primary-600 text-white text-sm font-medium rounded-xl hover:bg-primary-700"><Plus className="w-4 h-4" /> New Program</button></div>
          <table className="w-full text-sm">
            <thead><tr className="text-left text-gray-500 text-xs uppercase"><th className="py-1">Program</th><th className="py-1">Partner</th><th className="py-1">Country</th><th className="py-1">Dates</th><th className="py-1">Seats</th><th className="py-1">Status</th><th className="py-1"></th></tr></thead>
            <tbody>
              {programs.map((p) => (
                <tr key={p.id} className="border-t border-gray-50">
                  <td className="py-2 text-gray-700">{p.programName}</td>
                  <td className="py-2 text-gray-500">{p.partnerUniversity}</td>
                  <td className="py-2 text-gray-500">{p.country}</td>
                  <td className="py-2 text-gray-500 text-xs">{p.startDate.slice(0, 10)} → {p.endDate.slice(0, 10)}</td>
                  <td className="py-2 text-gray-500">{p.seatsAvailable}</td>
                  <td className="py-2 text-gray-500">{p.status}</td>
                  <td className="py-2 text-right">{p.status === "ACTIVE" && <button onClick={() => closeProgram(p.id)} className="text-xs text-red-600 hover:underline">Close</button>}</td>
                </tr>
              ))}
              {programs.length === 0 && <tr><td colSpan={7} className="text-center text-gray-400 py-6">No exchange programs yet.</td></tr>}
            </tbody>
          </table>
        </div>
      )}

      {tab === "applications" && (
        <div className="bg-white rounded-2xl shadow-sm border border-gray-100 p-5">
          <div className="flex justify-end mb-3"><button onClick={() => setAppModalOpen(true)} className="inline-flex items-center gap-2 px-4 py-2 bg-primary-600 text-white text-sm font-medium rounded-xl hover:bg-primary-700"><Plus className="w-4 h-4" /> New Application</button></div>
          <table className="w-full text-sm">
            <thead><tr className="text-left text-gray-500 text-xs uppercase"><th className="py-1">Student</th><th className="py-1">Program</th><th className="py-1">Status</th><th className="py-1"></th></tr></thead>
            <tbody>
              {applications.map((a) => (
                <tr key={a.id} className="border-t border-gray-50">
                  <td className="py-2 text-gray-400 text-xs">{a.studentId.slice(-6)}</td>
                  <td className="py-2 text-gray-400 text-xs">{a.programId.slice(-6)}</td>
                  <td className="py-2"><span className={`text-xs px-2 py-0.5 rounded-full ${APP_COLORS[a.status]}`}>{a.status}</span></td>
                  <td className="py-2 text-right space-x-2">
                    {a.status === "APPLIED" && <>
                      <button onClick={() => appAction(a.id, "select")} className="text-xs text-emerald-600 hover:underline">Select</button>
                      <button onClick={() => appAction(a.id, "reject")} className="text-xs text-red-600 hover:underline">Reject</button>
                    </>}
                    {a.status === "SELECTED" && <button onClick={() => appAction(a.id, "complete")} className="text-xs text-primary-600 hover:underline">Mark Completed</button>}
                  </td>
                </tr>
              ))}
              {applications.length === 0 && <tr><td colSpan={4} className="text-center text-gray-400 py-6">No applications yet.</td></tr>}
            </tbody>
          </table>
        </div>
      )}

      {studentModalOpen && (
        <div className="fixed inset-0 bg-black/40 z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-xl w-full max-w-sm">
            <div className="flex items-center justify-between px-6 py-4 border-b"><h3 className="text-lg font-semibold">Register International Student</h3><button onClick={() => setStudentModalOpen(false)} className="text-gray-400 hover:text-gray-600"><X className="w-5 h-5" /></button></div>
            <form onSubmit={submitStudent} className="p-6 space-y-4">
              <input value={studentForm.studentId} onChange={(e) => setStudentForm({ ...studentForm, studentId: e.target.value })} placeholder="Student ID" className="w-full px-3 py-2.5 text-sm border border-gray-300 rounded-xl" autoFocus />
              <input value={studentForm.passportNumber} onChange={(e) => setStudentForm({ ...studentForm, passportNumber: e.target.value })} placeholder="Passport number" className="w-full px-3 py-2.5 text-sm border border-gray-300 rounded-xl" />
              <input value={studentForm.nationality} onChange={(e) => setStudentForm({ ...studentForm, nationality: e.target.value })} placeholder="Nationality" className="w-full px-3 py-2.5 text-sm border border-gray-300 rounded-xl" />
              <input value={studentForm.visaType} onChange={(e) => setStudentForm({ ...studentForm, visaType: e.target.value })} placeholder="Visa type (optional)" className="w-full px-3 py-2.5 text-sm border border-gray-300 rounded-xl" />
              <input type="date" value={studentForm.visaExpiryDate} onChange={(e) => setStudentForm({ ...studentForm, visaExpiryDate: e.target.value })} className="w-full px-3 py-2.5 text-sm border border-gray-300 rounded-xl" />
              <div className="flex items-center justify-end gap-3 pt-2"><button type="button" onClick={() => setStudentModalOpen(false)} className="px-4 py-2.5 text-sm font-medium text-gray-600 hover:bg-gray-50 rounded-xl">Cancel</button><button type="submit" className="px-5 py-2.5 bg-primary-600 text-white text-sm font-medium rounded-xl hover:bg-primary-700">Register</button></div>
            </form>
          </div>
        </div>
      )}

      {programModalOpen && (
        <div className="fixed inset-0 bg-black/40 z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-xl w-full max-w-sm">
            <div className="flex items-center justify-between px-6 py-4 border-b"><h3 className="text-lg font-semibold">New Exchange Program</h3><button onClick={() => setProgramModalOpen(false)} className="text-gray-400 hover:text-gray-600"><X className="w-5 h-5" /></button></div>
            <form onSubmit={submitProgram} className="p-6 space-y-4">
              <input value={programForm.programName} onChange={(e) => setProgramForm({ ...programForm, programName: e.target.value })} placeholder="Program name" className="w-full px-3 py-2.5 text-sm border border-gray-300 rounded-xl" autoFocus />
              <input value={programForm.partnerUniversity} onChange={(e) => setProgramForm({ ...programForm, partnerUniversity: e.target.value })} placeholder="Partner university" className="w-full px-3 py-2.5 text-sm border border-gray-300 rounded-xl" />
              <input value={programForm.country} onChange={(e) => setProgramForm({ ...programForm, country: e.target.value })} placeholder="Country" className="w-full px-3 py-2.5 text-sm border border-gray-300 rounded-xl" />
              <div className="flex gap-2">
                <input type="date" value={programForm.startDate} onChange={(e) => setProgramForm({ ...programForm, startDate: e.target.value })} className="flex-1 px-3 py-2.5 text-sm border border-gray-300 rounded-xl" />
                <input type="date" value={programForm.endDate} onChange={(e) => setProgramForm({ ...programForm, endDate: e.target.value })} className="flex-1 px-3 py-2.5 text-sm border border-gray-300 rounded-xl" />
              </div>
              <input type="number" value={programForm.seatsAvailable} onChange={(e) => setProgramForm({ ...programForm, seatsAvailable: e.target.value })} placeholder="Seats available" className="w-full px-3 py-2.5 text-sm border border-gray-300 rounded-xl" />
              <div className="flex items-center justify-end gap-3 pt-2"><button type="button" onClick={() => setProgramModalOpen(false)} className="px-4 py-2.5 text-sm font-medium text-gray-600 hover:bg-gray-50 rounded-xl">Cancel</button><button type="submit" className="px-5 py-2.5 bg-primary-600 text-white text-sm font-medium rounded-xl hover:bg-primary-700">Create</button></div>
            </form>
          </div>
        </div>
      )}

      {appModalOpen && (
        <div className="fixed inset-0 bg-black/40 z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-xl w-full max-w-sm">
            <div className="flex items-center justify-between px-6 py-4 border-b"><h3 className="text-lg font-semibold">New Application</h3><button onClick={() => setAppModalOpen(false)} className="text-gray-400 hover:text-gray-600"><X className="w-5 h-5" /></button></div>
            <form onSubmit={submitApplication} className="p-6 space-y-4">
              <input value={appForm.programId} onChange={(e) => setAppForm({ ...appForm, programId: e.target.value })} placeholder="Program ID" className="w-full px-3 py-2.5 text-sm border border-gray-300 rounded-xl" autoFocus />
              <input value={appForm.studentId} onChange={(e) => setAppForm({ ...appForm, studentId: e.target.value })} placeholder="Student ID" className="w-full px-3 py-2.5 text-sm border border-gray-300 rounded-xl" />
              <div className="flex items-center justify-end gap-3 pt-2"><button type="button" onClick={() => setAppModalOpen(false)} className="px-4 py-2.5 text-sm font-medium text-gray-600 hover:bg-gray-50 rounded-xl">Cancel</button><button type="submit" className="px-5 py-2.5 bg-primary-600 text-white text-sm font-medium rounded-xl hover:bg-primary-700">Apply</button></div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

export default InternationalOfficePage;
