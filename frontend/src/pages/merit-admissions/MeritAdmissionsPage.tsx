import React, { useState, useEffect, useCallback } from "react";
import axios from "axios";
import { API_BASE_URL } from "../../config/api";
import { GraduationCap, Plus, X, CheckCircle, XCircle, ListOrdered, Grid3X3, UserCheck } from "lucide-react";

interface Application { id: string; applicantName: string; phone: string; programCode: string; category: string; entranceScore: number; meritRank: number | null; status: string; }
interface SeatEntry { id: string; programCode: string; category: string; totalSeats: number; filledSeats: number; }
interface Toast { id: number; type: "success" | "error"; message: string; }
const API_BASE = API_BASE_URL;
const getAuthHeaders = () => ({ headers: { Authorization: `Bearer ${localStorage.getItem("token")}` } });
const CATEGORIES = ["GENERAL", "OBC", "SC", "ST", "EWS", "OTHER"];
const STATUS_COLORS: Record<string, string> = { APPLIED: "bg-gray-100 text-gray-600", MERIT_LISTED: "bg-indigo-100 text-indigo-700", ALLOTTED: "bg-emerald-100 text-emerald-700", REJECTED: "bg-red-100 text-red-700", WITHDRAWN: "bg-amber-100 text-amber-700" };

const MeritAdmissionsPage: React.FC = () => {
  const [tab, setTab] = useState<"applications" | "seats">("applications");
  const [applications, setApplications] = useState<Application[]>([]);
  const [seats, setSeats] = useState<SeatEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [appModalOpen, setAppModalOpen] = useState(false);
  const [appForm, setAppForm] = useState({ applicantName: "", phone: "", programCode: "", category: "GENERAL", entranceScore: "" });
  const [seatModalOpen, setSeatModalOpen] = useState(false);
  const [seatForm, setSeatForm] = useState({ programCode: "", academicYearId: "", category: "GENERAL", totalSeats: "" });
  const [meritForm, setMeritForm] = useState({ programCode: "", category: "GENERAL" });
  const [toasts, setToasts] = useState<Toast[]>([]);
  const toastIdRef = React.useRef(0);
  const showToast = useCallback((type: "success" | "error", message: string) => {
    const id = ++toastIdRef.current;
    setToasts((p) => [...p, { id, type, message }]);
    setTimeout(() => setToasts((p) => p.filter((t) => t.id !== id)), 4000);
  }, []);

  const fetchApplications = useCallback(async () => {
    try { const res = await axios.get(`${API_BASE}/api/merit/applications`, getAuthHeaders()); if (res.data.success) setApplications(res.data.data || []); }
    catch { showToast("error", "Failed to load applications."); }
  }, [showToast]);

  const fetchSeats = useCallback(async () => {
    try { const res = await axios.get(`${API_BASE}/api/merit/seat-matrix`, getAuthHeaders()); if (res.data.success) setSeats(res.data.data || []); }
    catch { showToast("error", "Failed to load seat matrix."); }
  }, [showToast]);

  useEffect(() => { (async () => { setLoading(true); await Promise.all([fetchApplications(), fetchSeats()]); setLoading(false); })(); }, [fetchApplications, fetchSeats]);

  const submitApp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!appForm.applicantName.trim() || !appForm.phone.trim() || !appForm.programCode.trim() || !appForm.entranceScore) { showToast("error", "All fields are required."); return; }
    try {
      const res = await axios.post(`${API_BASE}/api/merit/applications`, appForm, getAuthHeaders());
      if (res.data.success) { showToast("success", "Application added."); await fetchApplications(); setAppModalOpen(false); }
    } catch (err: any) { showToast("error", err?.response?.data?.message || "Failed to add application."); }
  };

  const submitSeats = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!seatForm.programCode.trim() || !seatForm.academicYearId.trim() || !seatForm.totalSeats) { showToast("error", "Program, academic year and total seats are required."); return; }
    try {
      const res = await axios.post(`${API_BASE}/api/merit/seat-matrix`, seatForm, getAuthHeaders());
      if (res.data.success) { showToast("success", "Seat matrix saved."); await fetchSeats(); setSeatModalOpen(false); }
    } catch (err: any) { showToast("error", err?.response?.data?.message || "Failed to save seat matrix."); }
  };

  const generateMeritList = async () => {
    if (!meritForm.programCode.trim()) { showToast("error", "Enter a program code first."); return; }
    try {
      const res = await axios.post(`${API_BASE}/api/merit/merit-list/generate`, meritForm, getAuthHeaders());
      if (res.data.success) { showToast("success", `Ranked ${res.data.data.ranked} application(s).`); await fetchApplications(); }
    } catch (err: any) { showToast("error", err?.response?.data?.message || "Failed to generate merit list."); }
  };

  const allot = async (applicationId: string) => {
    const academicYearId = prompt("Academic Year ID for this allotment?") || "";
    if (!academicYearId.trim()) return;
    try {
      const res = await axios.post(`${API_BASE}/api/merit/counseling/allot`, { applicationId, academicYearId: academicYearId.trim() }, getAuthHeaders());
      if (res.data.success) { showToast("success", "Seat allotted."); await Promise.all([fetchApplications(), fetchSeats()]); }
    } catch (err: any) { showToast("error", err?.response?.data?.message || "Allotment failed."); }
  };

  if (loading) return <div className="p-6 text-sm text-gray-500">Loading merit admissions…</div>;

  return (
    <div className="p-6 max-w-7xl mx-auto space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold text-gray-900 flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-primary-100 flex items-center justify-center"><GraduationCap className="w-5 h-5 text-primary-600" /></div>
          Merit Admissions
        </h1>
        <div className="flex gap-2">
          <button onClick={() => setTab(tab === "applications" ? "seats" : "applications")} className="px-4 py-2 text-sm font-medium border border-gray-300 rounded-xl hover:bg-gray-50 inline-flex items-center gap-1.5">
            <Grid3X3 className="w-4 h-4" /> {tab === "applications" ? "Seat Matrix" : "Applications"}
          </button>
          <button onClick={() => (tab === "applications" ? setAppModalOpen(true) : setSeatModalOpen(true))} className="inline-flex items-center gap-2 px-5 py-2.5 bg-primary-600 text-white text-sm font-medium rounded-xl hover:bg-primary-700">
            <Plus className="w-4 h-4" /> {tab === "applications" ? "New Application" : "Set Seats"}
          </button>
        </div>
      </div>

      <div className="fixed bottom-6 right-6 z-[60] flex flex-col gap-2">
        {toasts.map((t) => (
          <div key={t.id} className={`flex items-center gap-3 px-4 py-3 rounded-xl shadow-lg text-sm font-medium ${t.type === "success" ? "bg-emerald-50 text-emerald-800 border border-emerald-200" : "bg-red-50 text-red-800 border border-red-200"}`}>
            {t.type === "success" ? <CheckCircle className="w-4 h-4 text-emerald-500" /> : <XCircle className="w-4 h-4 text-red-500" />}<span>{t.message}</span>
          </div>
        ))}
      </div>

      {tab === "applications" ? (
        <>
          <div className="bg-white rounded-2xl border border-gray-100 p-4 flex flex-wrap items-end gap-3">
            <div>
              <label className="block text-xs font-medium text-gray-500 mb-1">Program Code</label>
              <input value={meritForm.programCode} onChange={(e) => setMeritForm({ ...meritForm, programCode: e.target.value })} placeholder="e.g. BTECH-CSE" className="px-3 py-2 text-sm border border-gray-300 rounded-lg" />
            </div>
            <div>
              <label className="block text-xs font-medium text-gray-500 mb-1">Category</label>
              <select value={meritForm.category} onChange={(e) => setMeritForm({ ...meritForm, category: e.target.value })} className="px-3 py-2 text-sm border border-gray-300 rounded-lg">
                {CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
              </select>
            </div>
            <button onClick={generateMeritList} className="inline-flex items-center gap-1.5 px-4 py-2 bg-indigo-600 text-white text-sm rounded-lg hover:bg-indigo-700"><ListOrdered className="w-4 h-4" /> Generate Merit List</button>
          </div>

          <div className="bg-white rounded-2xl shadow-sm border border-gray-100 overflow-hidden">
            {applications.length === 0 ? (
              <div className="p-12 text-center text-sm text-gray-500">No applications yet.</div>
            ) : (
              <table className="w-full text-sm">
                <thead><tr className="bg-gray-50 border-b text-left text-gray-500 text-xs uppercase">
                  <th className="px-5 py-3">Applicant</th><th className="px-5 py-3">Program</th><th className="px-5 py-3">Category</th>
                  <th className="px-5 py-3">Score</th><th className="px-5 py-3">Rank</th><th className="px-5 py-3">Status</th><th className="px-5 py-3 text-right">Actions</th>
                </tr></thead>
                <tbody className="divide-y divide-gray-50">
                  {applications.map((a) => (
                    <tr key={a.id} className="hover:bg-gray-50/60">
                      <td className="px-5 py-3.5 font-medium text-gray-800">{a.applicantName}</td>
                      <td className="px-5 py-3.5 text-gray-500">{a.programCode}</td>
                      <td className="px-5 py-3.5 text-gray-500">{a.category}</td>
                      <td className="px-5 py-3.5 text-gray-500">{a.entranceScore}</td>
                      <td className="px-5 py-3.5 text-gray-500">{a.meritRank ?? "—"}</td>
                      <td className="px-5 py-3.5"><span className={`text-xs font-medium px-2 py-0.5 rounded-full ${STATUS_COLORS[a.status]}`}>{a.status}</span></td>
                      <td className="px-5 py-3.5 text-right">
                        {a.status === "MERIT_LISTED" && <button onClick={() => allot(a.id)} className="inline-flex items-center gap-1 text-xs text-primary-600 hover:underline"><UserCheck className="w-3.5 h-3.5" /> Allot</button>}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </>
      ) : (
        <div className="bg-white rounded-2xl shadow-sm border border-gray-100 overflow-hidden">
          {seats.length === 0 ? (
            <div className="p-12 text-center text-sm text-gray-500">No seat matrix defined yet.</div>
          ) : (
            <table className="w-full text-sm">
              <thead><tr className="bg-gray-50 border-b text-left text-gray-500 text-xs uppercase">
                <th className="px-5 py-3">Program</th><th className="px-5 py-3">Category</th><th className="px-5 py-3">Filled / Total</th>
              </tr></thead>
              <tbody className="divide-y divide-gray-50">
                {seats.map((s) => (
                  <tr key={s.id} className="hover:bg-gray-50/60">
                    <td className="px-5 py-3.5 text-gray-700">{s.programCode}</td>
                    <td className="px-5 py-3.5 text-gray-500">{s.category}</td>
                    <td className="px-5 py-3.5 text-gray-700">{s.filledSeats} / {s.totalSeats}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      )}

      {appModalOpen && (
        <div className="fixed inset-0 bg-black/40 z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-xl w-full max-w-md">
            <div className="flex items-center justify-between px-6 py-4 border-b"><h3 className="text-lg font-semibold">New Application</h3>
              <button onClick={() => setAppModalOpen(false)} className="text-gray-400 hover:text-gray-600"><X className="w-5 h-5" /></button></div>
            <form onSubmit={submitApp} className="p-6 space-y-4">
              <input value={appForm.applicantName} onChange={(e) => setAppForm({ ...appForm, applicantName: e.target.value })} placeholder="Applicant name" className="w-full px-3 py-2.5 text-sm border border-gray-300 rounded-xl" autoFocus />
              <input value={appForm.phone} onChange={(e) => setAppForm({ ...appForm, phone: e.target.value })} placeholder="Phone" className="w-full px-3 py-2.5 text-sm border border-gray-300 rounded-xl" />
              <input value={appForm.programCode} onChange={(e) => setAppForm({ ...appForm, programCode: e.target.value })} placeholder="Program code (e.g. BTECH-CSE)" className="w-full px-3 py-2.5 text-sm border border-gray-300 rounded-xl" />
              <div className="grid grid-cols-2 gap-3">
                <select value={appForm.category} onChange={(e) => setAppForm({ ...appForm, category: e.target.value })} className="px-3 py-2.5 text-sm border border-gray-300 rounded-xl">
                  {CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
                </select>
                <input type="number" value={appForm.entranceScore} onChange={(e) => setAppForm({ ...appForm, entranceScore: e.target.value })} placeholder="Entrance score" className="px-3 py-2.5 text-sm border border-gray-300 rounded-xl" />
              </div>
              <div className="flex items-center justify-end gap-3 pt-2">
                <button type="button" onClick={() => setAppModalOpen(false)} className="px-4 py-2.5 text-sm font-medium text-gray-600 hover:bg-gray-50 rounded-xl">Cancel</button>
                <button type="submit" className="px-5 py-2.5 bg-primary-600 text-white text-sm font-medium rounded-xl hover:bg-primary-700">Create</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {seatModalOpen && (
        <div className="fixed inset-0 bg-black/40 z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-xl w-full max-w-md">
            <div className="flex items-center justify-between px-6 py-4 border-b"><h3 className="text-lg font-semibold">Set Seat Matrix</h3>
              <button onClick={() => setSeatModalOpen(false)} className="text-gray-400 hover:text-gray-600"><X className="w-5 h-5" /></button></div>
            <form onSubmit={submitSeats} className="p-6 space-y-4">
              <input value={seatForm.programCode} onChange={(e) => setSeatForm({ ...seatForm, programCode: e.target.value })} placeholder="Program code" className="w-full px-3 py-2.5 text-sm border border-gray-300 rounded-xl" autoFocus />
              <input value={seatForm.academicYearId} onChange={(e) => setSeatForm({ ...seatForm, academicYearId: e.target.value })} placeholder="Academic Year ID" className="w-full px-3 py-2.5 text-sm border border-gray-300 rounded-xl" />
              <div className="grid grid-cols-2 gap-3">
                <select value={seatForm.category} onChange={(e) => setSeatForm({ ...seatForm, category: e.target.value })} className="px-3 py-2.5 text-sm border border-gray-300 rounded-xl">
                  {CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
                </select>
                <input type="number" value={seatForm.totalSeats} onChange={(e) => setSeatForm({ ...seatForm, totalSeats: e.target.value })} placeholder="Total seats" className="px-3 py-2.5 text-sm border border-gray-300 rounded-xl" />
              </div>
              <div className="flex items-center justify-end gap-3 pt-2">
                <button type="button" onClick={() => setSeatModalOpen(false)} className="px-4 py-2.5 text-sm font-medium text-gray-600 hover:bg-gray-50 rounded-xl">Cancel</button>
                <button type="submit" className="px-5 py-2.5 bg-primary-600 text-white text-sm font-medium rounded-xl hover:bg-primary-700">Save</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

export default MeritAdmissionsPage;
