import React, { useState, useEffect, useCallback } from "react";
import axios from "axios";
import { API_BASE_URL } from "../../config/api";
import { FileSpreadsheet, Plus, X, CheckCircle, XCircle, Calculator, ListChecks } from "lucide-react";

interface Session { id: string; examName: string; semesterNo: number; status: string; startDate: string; endDate: string; }
interface Toast { id: number; type: "success" | "error"; message: string; }
const API_BASE = API_BASE_URL;
const getAuthHeaders = () => ({ headers: { Authorization: `Bearer ${localStorage.getItem("token")}` } });

const SemesterExamsPage: React.FC = () => {
  const [sessions, setSessions] = useState<Session[]>([]);
  const [loading, setLoading] = useState(true);
  const [sessionModalOpen, setSessionModalOpen] = useState(false);
  const [sessionForm, setSessionForm] = useState({ academicYearId: "", semesterNo: "1", examName: "", startDate: "", endDate: "" });
  const [marksModalFor, setMarksModalFor] = useState<Session | null>(null);
  const [marksForm, setMarksForm] = useState({ studentId: "", courseId: "", ciaMarks: "", midSemMarks: "", practicalMarks: "", vivaMarks: "", externalMarks: "", maxMarks: "100" });
  const [sgpaForm, setSgpaForm] = useState({ studentId: "", academicYearId: "", semesterNo: "1" });
  const [sgpaResult, setSgpaResult] = useState<any>(null);
  const [backlogStudentId, setBacklogStudentId] = useState("");
  const [backlogs, setBacklogs] = useState<any[]>([]);
  const [toasts, setToasts] = useState<Toast[]>([]);
  const toastIdRef = React.useRef(0);
  const showToast = useCallback((type: "success" | "error", message: string) => {
    const id = ++toastIdRef.current;
    setToasts((p) => [...p, { id, type, message }]);
    setTimeout(() => setToasts((p) => p.filter((t) => t.id !== id)), 4000);
  }, []);

  const fetchSessions = useCallback(async () => {
    try { const res = await axios.get(`${API_BASE}/api/semester-exams/sessions`, getAuthHeaders()); if (res.data.success) setSessions(res.data.data || []); }
    catch { showToast("error", "Failed to load exam sessions."); }
  }, [showToast]);

  useEffect(() => { (async () => { setLoading(true); await fetchSessions(); setLoading(false); })(); }, [fetchSessions]);

  const submitSession = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!sessionForm.academicYearId.trim() || !sessionForm.examName.trim() || !sessionForm.startDate || !sessionForm.endDate) { showToast("error", "All fields are required."); return; }
    try {
      const res = await axios.post(`${API_BASE}/api/semester-exams/sessions`, sessionForm, getAuthHeaders());
      if (res.data.success) { showToast("success", "Exam session created."); await fetchSessions(); setSessionModalOpen(false); }
    } catch (err: any) { showToast("error", err?.response?.data?.message || "Failed to create session."); }
  };

  const submitMarks = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!marksModalFor || !marksForm.studentId.trim() || !marksForm.courseId.trim()) { showToast("error", "Student ID and Course ID are required."); return; }
    try {
      const res = await axios.post(`${API_BASE}/api/semester-exams/sessions/${marksModalFor.id}/marks-bulk`, { rows: [marksForm] }, getAuthHeaders());
      if (res.data.success) { showToast("success", "Marks recorded."); setMarksModalFor(null); }
    } catch (err: any) { showToast("error", err?.response?.data?.message || "Failed to record marks."); }
  };

  const computeSgpa = async () => {
    if (!sgpaForm.studentId.trim() || !sgpaForm.academicYearId.trim()) { showToast("error", "Student ID and Academic Year ID are required."); return; }
    try {
      const res = await axios.post(`${API_BASE}/api/semester-exams/compute-sgpa`, sgpaForm, getAuthHeaders());
      if (res.data.success) setSgpaResult(res.data.data);
    } catch (err: any) { showToast("error", err?.response?.data?.message || "Failed to compute SGPA."); }
  };

  const fetchBacklogs = async () => {
    if (!backlogStudentId.trim()) { showToast("error", "Enter a student ID."); return; }
    try {
      const res = await axios.get(`${API_BASE}/api/semester-exams/backlogs/${backlogStudentId.trim()}`, getAuthHeaders());
      if (res.data.success) setBacklogs(res.data.data || []);
    } catch (err: any) { showToast("error", err?.response?.data?.message || "Failed to load backlogs."); }
  };

  if (loading) return <div className="p-6 text-sm text-gray-500">Loading semester exams…</div>;

  return (
    <div className="p-6 max-w-7xl mx-auto space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold text-gray-900 flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-primary-100 flex items-center justify-center"><FileSpreadsheet className="w-5 h-5 text-primary-600" /></div>
          Semester Exams
        </h1>
        <button onClick={() => setSessionModalOpen(true)} className="inline-flex items-center gap-2 px-5 py-2.5 bg-primary-600 text-white text-sm font-medium rounded-xl hover:bg-primary-700"><Plus className="w-4 h-4" /> New Exam Session</button>
      </div>

      <div className="fixed bottom-6 right-6 z-[60] flex flex-col gap-2">
        {toasts.map((t) => (
          <div key={t.id} className={`flex items-center gap-3 px-4 py-3 rounded-xl shadow-lg text-sm font-medium ${t.type === "success" ? "bg-emerald-50 text-emerald-800 border border-emerald-200" : "bg-red-50 text-red-800 border border-red-200"}`}>
            {t.type === "success" ? <CheckCircle className="w-4 h-4 text-emerald-500" /> : <XCircle className="w-4 h-4 text-red-500" />}<span>{t.message}</span>
          </div>
        ))}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="bg-white rounded-2xl shadow-sm border border-gray-100 p-5 space-y-3">
          <h3 className="text-sm font-semibold text-gray-700 flex items-center gap-1.5"><Calculator className="w-4 h-4" /> Compute SGPA</h3>
          <input value={sgpaForm.studentId} onChange={(e) => setSgpaForm({ ...sgpaForm, studentId: e.target.value })} placeholder="Student ID" className="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg" />
          <div className="grid grid-cols-2 gap-2">
            <input value={sgpaForm.academicYearId} onChange={(e) => setSgpaForm({ ...sgpaForm, academicYearId: e.target.value })} placeholder="Academic Year ID" className="px-3 py-2 text-sm border border-gray-300 rounded-lg" />
            <input type="number" value={sgpaForm.semesterNo} onChange={(e) => setSgpaForm({ ...sgpaForm, semesterNo: e.target.value })} placeholder="Semester" className="px-3 py-2 text-sm border border-gray-300 rounded-lg" />
          </div>
          <button onClick={computeSgpa} className="px-4 py-2 bg-primary-600 text-white text-sm rounded-lg hover:bg-primary-700">Compute</button>
          {sgpaResult && <p className="text-sm text-gray-700">SGPA: <span className="font-bold text-primary-600">{sgpaResult.sgpa ?? "—"}</span> ({sgpaResult.totalCredits} credits)</p>}
        </div>

        <div className="bg-white rounded-2xl shadow-sm border border-gray-100 p-5 space-y-3">
          <h3 className="text-sm font-semibold text-gray-700 flex items-center gap-1.5"><ListChecks className="w-4 h-4" /> Backlogs / ATKT</h3>
          <div className="flex gap-2">
            <input value={backlogStudentId} onChange={(e) => setBacklogStudentId(e.target.value)} placeholder="Student ID" className="flex-1 px-3 py-2 text-sm border border-gray-300 rounded-lg" />
            <button onClick={fetchBacklogs} className="px-4 py-2 bg-primary-600 text-white text-sm rounded-lg hover:bg-primary-700">Check</button>
          </div>
          {backlogs.length > 0 ? (
            <ul className="text-sm space-y-1">
              {backlogs.map((b: any) => <li key={b.id} className="text-red-600">{b.course?.courseCode} — {b.course?.title}</li>)}
            </ul>
          ) : <p className="text-xs text-gray-400">No backlogs found (or not checked yet).</p>}
        </div>
      </div>

      <div className="bg-white rounded-2xl shadow-sm border border-gray-100 overflow-hidden">
        {sessions.length === 0 ? (
          <div className="p-12 text-center text-sm text-gray-500">No exam sessions created yet.</div>
        ) : (
          <table className="w-full text-sm">
            <thead><tr className="bg-gray-50 border-b text-left text-gray-500 text-xs uppercase">
              <th className="px-5 py-3">Exam</th><th className="px-5 py-3">Semester</th><th className="px-5 py-3">Dates</th><th className="px-5 py-3">Status</th><th className="px-5 py-3 text-right">Actions</th>
            </tr></thead>
            <tbody className="divide-y divide-gray-50">
              {sessions.map((s) => (
                <tr key={s.id} className="hover:bg-gray-50/60">
                  <td className="px-5 py-3.5 font-medium text-gray-800">{s.examName}</td>
                  <td className="px-5 py-3.5 text-gray-500">{s.semesterNo}</td>
                  <td className="px-5 py-3.5 text-gray-500">{s.startDate?.slice(0, 10)} → {s.endDate?.slice(0, 10)}</td>
                  <td className="px-5 py-3.5 text-gray-500">{s.status}</td>
                  <td className="px-5 py-3.5 text-right"><button onClick={() => setMarksModalFor(s)} className="text-xs text-primary-600 hover:underline">Enter Marks</button></td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      {sessionModalOpen && (
        <div className="fixed inset-0 bg-black/40 z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-xl w-full max-w-md">
            <div className="flex items-center justify-between px-6 py-4 border-b"><h3 className="text-lg font-semibold">New Exam Session</h3>
              <button onClick={() => setSessionModalOpen(false)} className="text-gray-400 hover:text-gray-600"><X className="w-5 h-5" /></button></div>
            <form onSubmit={submitSession} className="p-6 space-y-4">
              <input value={sessionForm.examName} onChange={(e) => setSessionForm({ ...sessionForm, examName: e.target.value })} placeholder="Exam name (e.g. End Sem Nov 2026)" className="w-full px-3 py-2.5 text-sm border border-gray-300 rounded-xl" autoFocus />
              <div className="grid grid-cols-2 gap-3">
                <input value={sessionForm.academicYearId} onChange={(e) => setSessionForm({ ...sessionForm, academicYearId: e.target.value })} placeholder="Academic Year ID" className="px-3 py-2.5 text-sm border border-gray-300 rounded-xl" />
                <input type="number" value={sessionForm.semesterNo} onChange={(e) => setSessionForm({ ...sessionForm, semesterNo: e.target.value })} placeholder="Semester" className="px-3 py-2.5 text-sm border border-gray-300 rounded-xl" />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <input type="date" value={sessionForm.startDate} onChange={(e) => setSessionForm({ ...sessionForm, startDate: e.target.value })} className="px-3 py-2.5 text-sm border border-gray-300 rounded-xl" />
                <input type="date" value={sessionForm.endDate} onChange={(e) => setSessionForm({ ...sessionForm, endDate: e.target.value })} className="px-3 py-2.5 text-sm border border-gray-300 rounded-xl" />
              </div>
              <div className="flex items-center justify-end gap-3 pt-2">
                <button type="button" onClick={() => setSessionModalOpen(false)} className="px-4 py-2.5 text-sm font-medium text-gray-600 hover:bg-gray-50 rounded-xl">Cancel</button>
                <button type="submit" className="px-5 py-2.5 bg-primary-600 text-white text-sm font-medium rounded-xl hover:bg-primary-700">Create</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {marksModalFor && (
        <div className="fixed inset-0 bg-black/40 z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-xl w-full max-w-md">
            <div className="flex items-center justify-between px-6 py-4 border-b"><h3 className="text-lg font-semibold">Enter Marks — {marksModalFor.examName}</h3>
              <button onClick={() => setMarksModalFor(null)} className="text-gray-400 hover:text-gray-600"><X className="w-5 h-5" /></button></div>
            <form onSubmit={submitMarks} className="p-6 space-y-3">
              <input value={marksForm.studentId} onChange={(e) => setMarksForm({ ...marksForm, studentId: e.target.value })} placeholder="Student ID" className="w-full px-3 py-2.5 text-sm border border-gray-300 rounded-xl" autoFocus />
              <input value={marksForm.courseId} onChange={(e) => setMarksForm({ ...marksForm, courseId: e.target.value })} placeholder="Course ID" className="w-full px-3 py-2.5 text-sm border border-gray-300 rounded-xl" />
              <div className="grid grid-cols-3 gap-2">
                <input type="number" value={marksForm.ciaMarks} onChange={(e) => setMarksForm({ ...marksForm, ciaMarks: e.target.value })} placeholder="CIA" className="px-3 py-2 text-sm border border-gray-300 rounded-xl" />
                <input type="number" value={marksForm.midSemMarks} onChange={(e) => setMarksForm({ ...marksForm, midSemMarks: e.target.value })} placeholder="Mid-Sem" className="px-3 py-2 text-sm border border-gray-300 rounded-xl" />
                <input type="number" value={marksForm.practicalMarks} onChange={(e) => setMarksForm({ ...marksForm, practicalMarks: e.target.value })} placeholder="Practical" className="px-3 py-2 text-sm border border-gray-300 rounded-xl" />
                <input type="number" value={marksForm.vivaMarks} onChange={(e) => setMarksForm({ ...marksForm, vivaMarks: e.target.value })} placeholder="Viva" className="px-3 py-2 text-sm border border-gray-300 rounded-xl" />
                <input type="number" value={marksForm.externalMarks} onChange={(e) => setMarksForm({ ...marksForm, externalMarks: e.target.value })} placeholder="External" className="px-3 py-2 text-sm border border-gray-300 rounded-xl" />
                <input type="number" value={marksForm.maxMarks} onChange={(e) => setMarksForm({ ...marksForm, maxMarks: e.target.value })} placeholder="Max Marks" className="px-3 py-2 text-sm border border-gray-300 rounded-xl" />
              </div>
              <div className="flex items-center justify-end gap-3 pt-2">
                <button type="button" onClick={() => setMarksModalFor(null)} className="px-4 py-2.5 text-sm font-medium text-gray-600 hover:bg-gray-50 rounded-xl">Cancel</button>
                <button type="submit" className="px-5 py-2.5 bg-primary-600 text-white text-sm font-medium rounded-xl hover:bg-primary-700">Save</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

export default SemesterExamsPage;
