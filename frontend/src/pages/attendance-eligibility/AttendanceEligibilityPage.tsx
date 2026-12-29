import React, { useState, useCallback } from "react";
import axios from "axios";
import { API_BASE_URL } from "../../config/api";
import { UserX, Settings2, CheckCircle, XCircle, Search } from "lucide-react";

interface DebarredRecord { id: string; studentId: string; attendancePct: number; condonationStatus: string; }
interface Toast { id: number; type: "success" | "error"; message: string; }
const API_BASE = API_BASE_URL;
const getAuthHeaders = () => ({ headers: { Authorization: `Bearer ${localStorage.getItem("token")}` } });

const AttendanceEligibilityPage: React.FC = () => {
  const [ruleModalOpen, setRuleModalOpen] = useState(false);
  const [ruleForm, setRuleForm] = useState({ minAttendancePct: "75", academicYearId: "" });
  const [classForm, setClassForm] = useState({ classId: "", academicYearId: "", semesterNo: "1" });
  const [debarred, setDebarred] = useState<DebarredRecord[]>([]);
  const [toasts, setToasts] = useState<Toast[]>([]);
  const toastIdRef = React.useRef(0);
  const showToast = useCallback((type: "success" | "error", message: string) => {
    const id = ++toastIdRef.current;
    setToasts((p) => [...p, { id, type, message }]);
    setTimeout(() => setToasts((p) => p.filter((t) => t.id !== id)), 4000);
  }, []);

  const submitRule = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await axios.post(`${API_BASE}/api/attendance-eligibility/rule`, ruleForm, getAuthHeaders());
      if (res.data.success) { showToast("success", `Threshold set to ${ruleForm.minAttendancePct}%.`); setRuleModalOpen(false); }
    } catch (err: any) { showToast("error", err?.response?.data?.message || "Failed to set rule."); }
  };

  const evaluateClass = async () => {
    if (!classForm.classId.trim() || !classForm.academicYearId.trim()) { showToast("error", "Class ID and Academic Year ID are required."); return; }
    try {
      const res = await axios.post(`${API_BASE}/api/attendance-eligibility/evaluate-class`, classForm, getAuthHeaders());
      if (res.data.success) { showToast("success", `Evaluated ${res.data.data.evaluated} student(s) — ${res.data.data.debarred} below threshold.`); await fetchDebarred(); }
    } catch (err: any) { showToast("error", err?.response?.data?.message || "Evaluation failed."); }
  };

  const fetchDebarred = useCallback(async () => {
    if (!classForm.classId.trim() || !classForm.academicYearId.trim()) return;
    try {
      const res = await axios.get(`${API_BASE}/api/attendance-eligibility/debarred`, { ...getAuthHeaders(), params: classForm });
      if (res.data.success) setDebarred(res.data.data || []);
    } catch { showToast("error", "Failed to load debarred list."); }
  }, [classForm, showToast]);

  const resolveCondonation = async (recordId: string, approve: boolean) => {
    try {
      const res = await axios.put(`${API_BASE}/api/attendance-eligibility/records/${recordId}/condonation-resolve`, { approve }, getAuthHeaders());
      if (res.data.success) { showToast("success", approve ? "Condonation approved." : "Condonation rejected."); await fetchDebarred(); }
    } catch (err: any) { showToast("error", err?.response?.data?.message || "Failed to resolve."); }
  };

  return (
    <div className="p-6 max-w-7xl mx-auto space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold text-gray-900 flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-primary-100 flex items-center justify-center"><UserX className="w-5 h-5 text-primary-600" /></div>
          Attendance Eligibility Gate
        </h1>
        <button onClick={() => setRuleModalOpen(true)} className="inline-flex items-center gap-2 px-5 py-2.5 bg-primary-600 text-white text-sm font-medium rounded-xl hover:bg-primary-700"><Settings2 className="w-4 h-4" /> Set Threshold</button>
      </div>
      <p className="text-xs text-gray-400 -mt-4">College/University only — this gate never applies to School. Reads existing attendance records; never modifies them.</p>

      <div className="fixed bottom-6 right-6 z-[60] flex flex-col gap-2">
        {toasts.map((t) => (
          <div key={t.id} className={`flex items-center gap-3 px-4 py-3 rounded-xl shadow-lg text-sm font-medium ${t.type === "success" ? "bg-emerald-50 text-emerald-800 border border-emerald-200" : "bg-red-50 text-red-800 border border-red-200"}`}>
            {t.type === "success" ? <CheckCircle className="w-4 h-4 text-emerald-500" /> : <XCircle className="w-4 h-4 text-red-500" />}<span>{t.message}</span>
          </div>
        ))}
      </div>

      <div className="bg-white rounded-2xl shadow-sm border border-gray-100 p-5 space-y-3">
        <h3 className="text-sm font-semibold text-gray-700 flex items-center gap-1.5"><Search className="w-4 h-4" /> Evaluate a Class</h3>
        <div className="grid grid-cols-3 gap-2">
          <input value={classForm.classId} onChange={(e) => setClassForm({ ...classForm, classId: e.target.value })} placeholder="Class ID" className="px-3 py-2 text-sm border border-gray-300 rounded-lg" />
          <input value={classForm.academicYearId} onChange={(e) => setClassForm({ ...classForm, academicYearId: e.target.value })} placeholder="Academic Year ID" className="px-3 py-2 text-sm border border-gray-300 rounded-lg" />
          <input type="number" value={classForm.semesterNo} onChange={(e) => setClassForm({ ...classForm, semesterNo: e.target.value })} placeholder="Semester" className="px-3 py-2 text-sm border border-gray-300 rounded-lg" />
        </div>
        <div className="flex gap-2">
          <button onClick={evaluateClass} className="px-4 py-2 bg-primary-600 text-white text-sm rounded-lg hover:bg-primary-700">Run Evaluation</button>
          <button onClick={fetchDebarred} className="px-4 py-2 border border-gray-300 text-sm rounded-lg hover:bg-gray-50">Refresh List</button>
        </div>
      </div>

      <div className="bg-white rounded-2xl shadow-sm border border-gray-100 overflow-hidden">
        {debarred.length === 0 ? (
          <div className="p-12 text-center text-sm text-gray-500">No debarred students for this class/semester (or not evaluated yet).</div>
        ) : (
          <table className="w-full text-sm">
            <thead><tr className="bg-gray-50 border-b text-left text-gray-500 text-xs uppercase">
              <th className="px-5 py-3">Student</th><th className="px-5 py-3">Attendance %</th><th className="px-5 py-3">Condonation</th><th className="px-5 py-3 text-right">Actions</th>
            </tr></thead>
            <tbody className="divide-y divide-gray-50">
              {debarred.map((r) => (
                <tr key={r.id} className="hover:bg-gray-50/60">
                  <td className="px-5 py-3.5 text-gray-700">{r.studentId}</td>
                  <td className="px-5 py-3.5 text-red-600 font-medium">{r.attendancePct}%</td>
                  <td className="px-5 py-3.5 text-gray-500">{r.condonationStatus}</td>
                  <td className="px-5 py-3.5 text-right">
                    {r.condonationStatus === "REQUESTED" && (
                      <div className="flex gap-2 justify-end">
                        <button onClick={() => resolveCondonation(r.id, true)} className="text-xs text-emerald-600 hover:underline">Approve</button>
                        <button onClick={() => resolveCondonation(r.id, false)} className="text-xs text-red-600 hover:underline">Reject</button>
                      </div>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      {ruleModalOpen && (
        <div className="fixed inset-0 bg-black/40 z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-xl w-full max-w-sm">
            <div className="flex items-center justify-between px-6 py-4 border-b"><h3 className="text-lg font-semibold">Set Attendance Threshold</h3>
              <button onClick={() => setRuleModalOpen(false)} className="text-gray-400 hover:text-gray-600">✕</button></div>
            <form onSubmit={submitRule} className="p-6 space-y-4">
              <div><label className="block text-sm font-medium text-gray-700 mb-1.5">Minimum Attendance %</label>
                <input type="number" value={ruleForm.minAttendancePct} onChange={(e) => setRuleForm({ ...ruleForm, minAttendancePct: e.target.value })} className="w-full px-3 py-2.5 text-sm border border-gray-300 rounded-xl" autoFocus /></div>
              <div><label className="block text-sm font-medium text-gray-700 mb-1.5">Academic Year ID (optional — blank applies to all years)</label>
                <input value={ruleForm.academicYearId} onChange={(e) => setRuleForm({ ...ruleForm, academicYearId: e.target.value })} className="w-full px-3 py-2.5 text-sm border border-gray-300 rounded-xl" /></div>
              <div className="flex items-center justify-end gap-3 pt-2">
                <button type="button" onClick={() => setRuleModalOpen(false)} className="px-4 py-2.5 text-sm font-medium text-gray-600 hover:bg-gray-50 rounded-xl">Cancel</button>
                <button type="submit" className="px-5 py-2.5 bg-primary-600 text-white text-sm font-medium rounded-xl hover:bg-primary-700">Save</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

export default AttendanceEligibilityPage;
