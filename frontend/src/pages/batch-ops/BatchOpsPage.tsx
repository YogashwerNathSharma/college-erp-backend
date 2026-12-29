import React, { useState, useEffect, useCallback } from "react";
import axios from "axios";
import { API_BASE_URL } from "../../config/api";
import { Layers3, X, CheckCircle, XCircle, Settings2, ArrowRightLeft, GitMerge, UserPlus2 } from "lucide-react";

interface AcademicYear { id: string; name: string; isActive: boolean; }
interface BatchRow {
  id: string; name: string; batchType: string | null; maxCapacity: number | null;
  occupancy: number; seatsLeft: number | null; isFull: boolean;
}
interface Toast { id: number; type: "success" | "error"; message: string; }
const API_BASE = API_BASE_URL;
const getAuthHeaders = () => ({ headers: { Authorization: `Bearer ${localStorage.getItem("token")}` } });

const BatchOpsPage: React.FC = () => {
  const [years, setYears] = useState<AcademicYear[]>([]);
  const [academicYearId, setAcademicYearId] = useState("");
  const [batches, setBatches] = useState<BatchRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [capacityModal, setCapacityModal] = useState<BatchRow | null>(null);
  const [capacityValue, setCapacityValue] = useState("");
  const [batchTypeValue, setBatchTypeValue] = useState("");
  const [shiftOpen, setShiftOpen] = useState(false);
  const [shiftForm, setShiftForm] = useState({ studentId: "", toClassId: "", toSectionId: "" });
  const [mergeOpen, setMergeOpen] = useState(false);
  const [mergeForm, setMergeForm] = useState({ fromClassId: "", toClassId: "", toSectionId: "" });
  const [multiOpen, setMultiOpen] = useState(false);
  const [multiForm, setMultiForm] = useState({ studentId: "", classId: "" });
  const [toasts, setToasts] = useState<Toast[]>([]);
  const toastIdRef = React.useRef(0);
  const showToast = useCallback((type: "success" | "error", message: string) => {
    const id = ++toastIdRef.current;
    setToasts((p) => [...p, { id, type, message }]);
    setTimeout(() => setToasts((p) => p.filter((t) => t.id !== id)), 4000);
  }, []);

  const fetchYears = useCallback(async () => {
    try {
      const res = await axios.get(`${API_BASE}/api/academic`, getAuthHeaders());
      const list: AcademicYear[] = Array.isArray(res.data?.data) ? res.data.data : [];
      setYears(list);
      const active = list.find((y) => y.isActive);
      if (active) setAcademicYearId(active.id);
      return list;
    } catch { return []; }
  }, []);

  const fetchBatches = useCallback(async (yearId: string) => {
    if (!yearId) return;
    try {
      const res = await axios.get(`${API_BASE}/api/batches`, { ...getAuthHeaders(), params: { academicYearId: yearId } });
      if (res.data.success) setBatches(res.data.data || []);
    } catch (err: any) { showToast("error", err?.response?.data?.message || "Failed to load batches."); }
  }, [showToast]);

  useEffect(() => { (async () => { setLoading(true); await fetchYears(); setLoading(false); })(); }, [fetchYears]);
  useEffect(() => { if (academicYearId) fetchBatches(academicYearId); }, [academicYearId, fetchBatches]);

  const openCapacity = (b: BatchRow) => { setCapacityModal(b); setCapacityValue(b.maxCapacity != null ? String(b.maxCapacity) : ""); setBatchTypeValue(b.batchType || ""); };

  const saveCapacity = async () => {
    if (!capacityModal) return;
    try {
      const res = await axios.put(`${API_BASE}/api/batches/${capacityModal.id}/capacity`,
        { maxCapacity: capacityValue === "" ? null : Number(capacityValue), batchType: batchTypeValue || null, academicYearId },
        getAuthHeaders());
      if (res.data.success) { showToast("success", "Batch updated."); setCapacityModal(null); await fetchBatches(academicYearId); }
    } catch (err: any) { showToast("error", err?.response?.data?.message || "Update failed."); }
  };

  const submitShift = async () => {
    if (!shiftForm.studentId || !shiftForm.toClassId || !shiftForm.toSectionId) { showToast("error", "All fields are required."); return; }
    try {
      const res = await axios.post(`${API_BASE}/api/batches/shift`, { ...shiftForm, academicYearId }, getAuthHeaders());
      if (res.data.success) { showToast("success", "Student shifted to new batch."); setShiftOpen(false); setShiftForm({ studentId: "", toClassId: "", toSectionId: "" }); await fetchBatches(academicYearId); }
    } catch (err: any) { showToast("error", err?.response?.data?.message || "Shift failed."); }
  };

  const submitMerge = async () => {
    if (!mergeForm.fromClassId || !mergeForm.toClassId || !mergeForm.toSectionId) { showToast("error", "All fields are required."); return; }
    if (!confirm("Move every student out of the source batch into the destination batch? This cannot be undone easily.")) return;
    try {
      const res = await axios.post(`${API_BASE}/api/batches/merge`, { ...mergeForm, academicYearId }, getAuthHeaders());
      if (res.data.success) { showToast("success", `${res.data.data.movedCount} student(s) moved.`); setMergeOpen(false); setMergeForm({ fromClassId: "", toClassId: "", toSectionId: "" }); await fetchBatches(academicYearId); }
    } catch (err: any) { showToast("error", err?.response?.data?.message || "Merge failed."); }
  };

  const submitMultiBatch = async () => {
    if (!multiForm.studentId || !multiForm.classId) { showToast("error", "Student ID and batch are required."); return; }
    try {
      const res = await axios.post(`${API_BASE}/api/batches/additional-enroll`, { ...multiForm, academicYearId }, getAuthHeaders());
      if (res.data.success) { showToast("success", "Added to additional batch."); setMultiOpen(false); setMultiForm({ studentId: "", classId: "" }); await fetchBatches(academicYearId); }
    } catch (err: any) { showToast("error", err?.response?.data?.message || "Failed to add."); }
  };

  if (loading) return <div className="p-6 text-sm text-gray-500">Loading batches…</div>;

  return (
    <div className="p-6 max-w-7xl mx-auto space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <h1 className="text-2xl font-bold text-gray-900 flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-primary-100 flex items-center justify-center"><Layers3 className="w-5 h-5 text-primary-600" /></div>
          Batch & Course Ops
        </h1>
        <div className="flex items-center gap-2">
          <select value={academicYearId} onChange={(e) => setAcademicYearId(e.target.value)} className="px-3 py-2 text-sm border border-gray-300 rounded-xl">
            {years.map((y) => <option key={y.id} value={y.id}>{y.name}</option>)}
          </select>
          <button onClick={() => setShiftOpen(true)} className="inline-flex items-center gap-1.5 px-3.5 py-2 text-sm font-medium border border-gray-300 rounded-xl hover:bg-gray-50"><ArrowRightLeft className="w-4 h-4" /> Shift</button>
          <button onClick={() => setMergeOpen(true)} className="inline-flex items-center gap-1.5 px-3.5 py-2 text-sm font-medium border border-gray-300 rounded-xl hover:bg-gray-50"><GitMerge className="w-4 h-4" /> Merge</button>
          <button onClick={() => setMultiOpen(true)} className="inline-flex items-center gap-1.5 px-3.5 py-2 text-sm font-medium bg-primary-600 text-white rounded-xl hover:bg-primary-700"><UserPlus2 className="w-4 h-4" /> Multi-Batch</button>
        </div>
      </div>

      <div className="fixed bottom-6 right-6 z-[60] flex flex-col gap-2">
        {toasts.map((t) => (
          <div key={t.id} className={`flex items-center gap-3 px-4 py-3 rounded-xl shadow-lg text-sm font-medium ${t.type === "success" ? "bg-emerald-50 text-emerald-800 border border-emerald-200" : "bg-red-50 text-red-800 border border-red-200"}`}>
            {t.type === "success" ? <CheckCircle className="w-4 h-4 text-emerald-500" /> : <XCircle className="w-4 h-4 text-red-500" />}<span>{t.message}</span>
          </div>
        ))}
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
        {batches.length === 0 && <div className="col-span-full bg-white rounded-2xl border border-gray-100 p-12 text-center text-sm text-gray-500">No batches for this academic year.</div>}
        {batches.map((b) => (
          <div key={b.id} className={`rounded-2xl border p-4 ${b.isFull ? "border-red-200 bg-red-50/40" : "border-gray-200 bg-white"}`}>
            <div className="flex items-center justify-between">
              <div>
                <p className="font-semibold text-gray-800">{b.name}</p>
                {b.batchType && <span className="text-xs font-medium px-2 py-0.5 rounded-full bg-indigo-100 text-indigo-700 mt-1 inline-block">{b.batchType}</span>}
              </div>
              <button onClick={() => openCapacity(b)} className="p-2 text-gray-400 hover:text-primary-600 hover:bg-primary-50 rounded-lg"><Settings2 className="w-4 h-4" /></button>
            </div>
            <p className="text-sm text-gray-500 mt-2">
              {b.occupancy} student(s) {b.maxCapacity != null ? `/ ${b.maxCapacity} capacity` : "(unlimited capacity)"}
            </p>
            {b.isFull && <p className="text-xs text-red-600 font-medium mt-1">Batch full</p>}
          </div>
        ))}
      </div>

      {capacityModal && (
        <div className="fixed inset-0 bg-black/40 z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-xl w-full max-w-sm">
            <div className="flex items-center justify-between px-6 py-4 border-b"><h3 className="text-lg font-semibold">{capacityModal.name}</h3>
              <button onClick={() => setCapacityModal(null)} className="text-gray-400 hover:text-gray-600"><X className="w-5 h-5" /></button></div>
            <div className="p-6 space-y-4">
              <div><label className="block text-sm font-medium text-gray-700 mb-1.5">Max Capacity</label>
                <input type="number" value={capacityValue} onChange={(e) => setCapacityValue(e.target.value)} placeholder="Leave blank for unlimited" className="w-full px-3 py-2.5 text-sm border border-gray-300 rounded-xl outline-none focus:ring-2 focus:ring-primary-500" /></div>
              <div><label className="block text-sm font-medium text-gray-700 mb-1.5">Batch Type</label>
                <input value={batchTypeValue} onChange={(e) => setBatchTypeValue(e.target.value)} placeholder="e.g. FOUNDATION, CRASH, REGULAR" className="w-full px-3 py-2.5 text-sm border border-gray-300 rounded-xl outline-none focus:ring-2 focus:ring-primary-500" /></div>
              <div className="flex items-center justify-end gap-3">
                <button onClick={() => setCapacityModal(null)} className="px-4 py-2.5 text-sm font-medium text-gray-600 hover:bg-gray-50 rounded-xl">Cancel</button>
                <button onClick={saveCapacity} className="px-5 py-2.5 bg-primary-600 text-white text-sm font-medium rounded-xl hover:bg-primary-700">Save</button>
              </div>
            </div>
          </div>
        </div>
      )}

      {shiftOpen && (
        <div className="fixed inset-0 bg-black/40 z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-xl w-full max-w-md">
            <div className="flex items-center justify-between px-6 py-4 border-b"><h3 className="text-lg font-semibold">Shift Student's Batch</h3>
              <button onClick={() => setShiftOpen(false)} className="text-gray-400 hover:text-gray-600"><X className="w-5 h-5" /></button></div>
            <div className="p-6 space-y-4">
              <p className="text-xs text-gray-500">Moves the student's PRIMARY batch. Use the batch/section IDs from Classes/Sections pages.</p>
              <input value={shiftForm.studentId} onChange={(e) => setShiftForm({ ...shiftForm, studentId: e.target.value })} placeholder="Student ID" className="w-full px-3 py-2.5 text-sm border border-gray-300 rounded-xl outline-none focus:ring-2 focus:ring-primary-500" />
              <input value={shiftForm.toClassId} onChange={(e) => setShiftForm({ ...shiftForm, toClassId: e.target.value })} placeholder="Destination Batch (Class) ID" className="w-full px-3 py-2.5 text-sm border border-gray-300 rounded-xl outline-none focus:ring-2 focus:ring-primary-500" />
              <input value={shiftForm.toSectionId} onChange={(e) => setShiftForm({ ...shiftForm, toSectionId: e.target.value })} placeholder="Destination Section ID" className="w-full px-3 py-2.5 text-sm border border-gray-300 rounded-xl outline-none focus:ring-2 focus:ring-primary-500" />
              <div className="flex items-center justify-end gap-3">
                <button onClick={() => setShiftOpen(false)} className="px-4 py-2.5 text-sm font-medium text-gray-600 hover:bg-gray-50 rounded-xl">Cancel</button>
                <button onClick={submitShift} className="px-5 py-2.5 bg-primary-600 text-white text-sm font-medium rounded-xl hover:bg-primary-700">Shift</button>
              </div>
            </div>
          </div>
        </div>
      )}

      {mergeOpen && (
        <div className="fixed inset-0 bg-black/40 z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-xl w-full max-w-md">
            <div className="flex items-center justify-between px-6 py-4 border-b"><h3 className="text-lg font-semibold">Merge Batches</h3>
              <button onClick={() => setMergeOpen(false)} className="text-gray-400 hover:text-gray-600"><X className="w-5 h-5" /></button></div>
            <div className="p-6 space-y-4">
              <p className="text-xs text-gray-500">Moves EVERY student from the source batch into the destination batch.</p>
              <input value={mergeForm.fromClassId} onChange={(e) => setMergeForm({ ...mergeForm, fromClassId: e.target.value })} placeholder="Source Batch (Class) ID" className="w-full px-3 py-2.5 text-sm border border-gray-300 rounded-xl outline-none focus:ring-2 focus:ring-primary-500" />
              <input value={mergeForm.toClassId} onChange={(e) => setMergeForm({ ...mergeForm, toClassId: e.target.value })} placeholder="Destination Batch (Class) ID" className="w-full px-3 py-2.5 text-sm border border-gray-300 rounded-xl outline-none focus:ring-2 focus:ring-primary-500" />
              <input value={mergeForm.toSectionId} onChange={(e) => setMergeForm({ ...mergeForm, toSectionId: e.target.value })} placeholder="Destination Section ID" className="w-full px-3 py-2.5 text-sm border border-gray-300 rounded-xl outline-none focus:ring-2 focus:ring-primary-500" />
              <div className="flex items-center justify-end gap-3">
                <button onClick={() => setMergeOpen(false)} className="px-4 py-2.5 text-sm font-medium text-gray-600 hover:bg-gray-50 rounded-xl">Cancel</button>
                <button onClick={submitMerge} className="px-5 py-2.5 bg-red-600 text-white text-sm font-medium rounded-xl hover:bg-red-700">Merge</button>
              </div>
            </div>
          </div>
        </div>
      )}

      {multiOpen && (
        <div className="fixed inset-0 bg-black/40 z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-xl w-full max-w-md">
            <div className="flex items-center justify-between px-6 py-4 border-b"><h3 className="text-lg font-semibold">Add to an Additional Batch</h3>
              <button onClick={() => setMultiOpen(false)} className="text-gray-400 hover:text-gray-600"><X className="w-5 h-5" /></button></div>
            <div className="p-6 space-y-4">
              <p className="text-xs text-gray-500">Keeps the student's primary batch unchanged — adds a second, simultaneous batch (e.g. an extra subject batch).</p>
              <input value={multiForm.studentId} onChange={(e) => setMultiForm({ ...multiForm, studentId: e.target.value })} placeholder="Student ID" className="w-full px-3 py-2.5 text-sm border border-gray-300 rounded-xl outline-none focus:ring-2 focus:ring-primary-500" />
              <input value={multiForm.classId} onChange={(e) => setMultiForm({ ...multiForm, classId: e.target.value })} placeholder="Additional Batch (Class) ID" className="w-full px-3 py-2.5 text-sm border border-gray-300 rounded-xl outline-none focus:ring-2 focus:ring-primary-500" />
              <div className="flex items-center justify-end gap-3">
                <button onClick={() => setMultiOpen(false)} className="px-4 py-2.5 text-sm font-medium text-gray-600 hover:bg-gray-50 rounded-xl">Cancel</button>
                <button onClick={submitMultiBatch} className="px-5 py-2.5 bg-primary-600 text-white text-sm font-medium rounded-xl hover:bg-primary-700">Add</button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default BatchOpsPage;
