import React, { useState, useEffect, useCallback } from "react";
import axios from "axios";
import { API_BASE_URL } from "../../config/api";
import { PackageCheck, Plus, X, CheckCircle, XCircle, Truck, ChevronDown, ChevronUp } from "lucide-react";

interface Kit { id: string; name: string; courseTag: string | null; stockQuantity: number; isActive: boolean; }
interface InventoryRow extends Kit { issuedCount: number; }
interface Issue { id: string; studentId: string; barcodeCode: string; dispatchStatus: string; courierName: string | null; trackingNumber: string | null; }
interface Toast { id: number; type: "success" | "error"; message: string; }
const API_BASE = API_BASE_URL;
const getAuthHeaders = () => ({ headers: { Authorization: `Bearer ${localStorage.getItem("token")}` } });
const DISPATCH_COLORS: Record<string, string> = { PENDING: "bg-gray-100 text-gray-600", DISPATCHED: "bg-amber-100 text-amber-700", DELIVERED: "bg-emerald-100 text-emerald-700" };

const StudyMaterialsPage: React.FC = () => {
  const [inventory, setInventory] = useState<InventoryRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [kitModalOpen, setKitModalOpen] = useState(false);
  const [kitForm, setKitForm] = useState({ name: "", courseTag: "", stockQuantity: "0" });
  const [issueModalOpen, setIssueModalOpen] = useState(false);
  const [issueForm, setIssueForm] = useState({ kitId: "", studentId: "" });
  const [expanded, setExpanded] = useState<string | null>(null);
  const [issues, setIssues] = useState<Record<string, Issue[]>>({});
  const [toasts, setToasts] = useState<Toast[]>([]);
  const toastIdRef = React.useRef(0);
  const showToast = useCallback((type: "success" | "error", message: string) => {
    const id = ++toastIdRef.current;
    setToasts((p) => [...p, { id, type, message }]);
    setTimeout(() => setToasts((p) => p.filter((t) => t.id !== id)), 4000);
  }, []);

  const fetchInventory = useCallback(async () => {
    try { const res = await axios.get(`${API_BASE}/api/materials/inventory`, getAuthHeaders()); if (res.data.success) setInventory(res.data.data || []); }
    catch { showToast("error", "Failed to load inventory."); }
  }, [showToast]);

  useEffect(() => { (async () => { setLoading(true); await fetchInventory(); setLoading(false); })(); }, [fetchInventory]);

  const submitKit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!kitForm.name.trim()) { showToast("error", "Kit name is required."); return; }
    try {
      const res = await axios.post(`${API_BASE}/api/materials/kits`, { ...kitForm, items: [] }, getAuthHeaders());
      if (res.data.success) { showToast("success", "Kit created."); await fetchInventory(); setKitModalOpen(false); }
    } catch (err: any) { showToast("error", err?.response?.data?.message || "Failed to create kit."); }
  };

  const submitIssue = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!issueForm.kitId || !issueForm.studentId.trim()) { showToast("error", "Kit and student are required."); return; }
    try {
      const res = await axios.post(`${API_BASE}/api/materials/issue`, issueForm, getAuthHeaders());
      if (res.data.success) { showToast("success", `Issued — barcode ${res.data.data.barcodeCode}`); await fetchInventory(); setIssueModalOpen(false); setIssueForm({ kitId: "", studentId: "" }); }
    } catch (err: any) { showToast("error", err?.response?.data?.message || "Failed to issue kit."); }
  };

  const toggleExpand = async (kitId: string) => {
    if (expanded === kitId) { setExpanded(null); return; }
    setExpanded(kitId);
    if (!issues[kitId]) {
      try {
        const res = await axios.get(`${API_BASE}/api/materials/kits/${kitId}/issues`, getAuthHeaders());
        if (res.data.success) setIssues({ ...issues, [kitId]: res.data.data || [] });
      } catch { showToast("error", "Failed to load issues."); }
    }
  };

  const updateDispatch = async (issueId: string, kitId: string, dispatchStatus: string, courierName?: string, trackingNumber?: string) => {
    try {
      const res = await axios.post(`${API_BASE}/api/materials/dispatch/${issueId}`, { dispatchStatus, courierName, trackingNumber }, getAuthHeaders());
      if (res.data.success) {
        showToast("success", "Dispatch updated.");
        const refreshed = await axios.get(`${API_BASE}/api/materials/kits/${kitId}/issues`, getAuthHeaders());
        if (refreshed.data.success) setIssues({ ...issues, [kitId]: refreshed.data.data || [] });
      }
    } catch (err: any) { showToast("error", err?.response?.data?.message || "Update failed."); }
  };

  if (loading) return <div className="p-6 text-sm text-gray-500">Loading study materials…</div>;

  return (
    <div className="p-6 max-w-7xl mx-auto space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold text-gray-900 flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-primary-100 flex items-center justify-center"><PackageCheck className="w-5 h-5 text-primary-600" /></div>
          Study Materials & Kits
        </h1>
        <div className="flex gap-2">
          <button onClick={() => setIssueModalOpen(true)} className="px-4 py-2 text-sm font-medium border border-gray-300 rounded-xl hover:bg-gray-50">Issue Kit</button>
          <button onClick={() => setKitModalOpen(true)} className="inline-flex items-center gap-2 px-5 py-2.5 bg-primary-600 text-white text-sm font-medium rounded-xl hover:bg-primary-700"><Plus className="w-4 h-4" /> New Kit</button>
        </div>
      </div>

      <div className="fixed bottom-6 right-6 z-[60] flex flex-col gap-2">
        {toasts.map((t) => (
          <div key={t.id} className={`flex items-center gap-3 px-4 py-3 rounded-xl shadow-lg text-sm font-medium ${t.type === "success" ? "bg-emerald-50 text-emerald-800 border border-emerald-200" : "bg-red-50 text-red-800 border border-red-200"}`}>
            {t.type === "success" ? <CheckCircle className="w-4 h-4 text-emerald-500" /> : <XCircle className="w-4 h-4 text-red-500" />}<span>{t.message}</span>
          </div>
        ))}
      </div>

      <div className="space-y-3">
        {inventory.length === 0 && <div className="bg-white rounded-2xl border border-gray-100 p-12 text-center text-sm text-gray-500">No kits created yet.</div>}
        {inventory.map((kit) => (
          <div key={kit.id} className="bg-white rounded-2xl shadow-sm border border-gray-100 overflow-hidden">
            <div className="flex items-center justify-between px-5 py-4 cursor-pointer" onClick={() => toggleExpand(kit.id)}>
              <div>
                <span className="font-semibold text-gray-800">{kit.name}</span>
                {kit.courseTag && <span className="ml-2 text-xs text-gray-400">{kit.courseTag}</span>}
                <p className="text-xs text-gray-500 mt-1">Stock: {kit.stockQuantity} · Issued: {kit.issuedCount}</p>
              </div>
              {expanded === kit.id ? <ChevronUp className="w-4 h-4 text-gray-400" /> : <ChevronDown className="w-4 h-4 text-gray-400" />}
            </div>
            {expanded === kit.id && (
              <div className="border-t border-gray-100 p-5">
                {!issues[kit.id]?.length ? (
                  <p className="text-xs text-gray-400">No issues yet for this kit.</p>
                ) : (
                  <table className="w-full text-sm">
                    <thead><tr className="text-left text-gray-500 text-xs uppercase"><th className="py-1">Student</th><th className="py-1">Barcode</th><th className="py-1">Status</th><th className="py-1"></th></tr></thead>
                    <tbody>
                      {issues[kit.id].map((iss) => (
                        <tr key={iss.id} className="border-t border-gray-50">
                          <td className="py-2 text-gray-700">{iss.studentId}</td>
                          <td className="py-2 text-gray-500 font-mono text-xs">{iss.barcodeCode}</td>
                          <td className="py-2"><span className={`text-xs font-medium px-2 py-0.5 rounded-full ${DISPATCH_COLORS[iss.dispatchStatus]}`}>{iss.dispatchStatus}</span></td>
                          <td className="py-2 text-right">
                            {iss.dispatchStatus === "PENDING" && (
                              <button onClick={() => { const c = prompt("Courier name?") || ""; const t = prompt("Tracking number?") || ""; updateDispatch(iss.id, kit.id, "DISPATCHED", c, t); }} className="inline-flex items-center gap-1 text-xs text-primary-600 hover:underline"><Truck className="w-3.5 h-3.5" /> Dispatch</button>
                            )}
                            {iss.dispatchStatus === "DISPATCHED" && (
                              <button onClick={() => updateDispatch(iss.id, kit.id, "DELIVERED")} className="text-xs text-emerald-600 hover:underline">Mark Delivered</button>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </div>
            )}
          </div>
        ))}
      </div>

      {kitModalOpen && (
        <div className="fixed inset-0 bg-black/40 z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-xl w-full max-w-md">
            <div className="flex items-center justify-between px-6 py-4 border-b"><h3 className="text-lg font-semibold">New Kit</h3>
              <button onClick={() => setKitModalOpen(false)} className="text-gray-400 hover:text-gray-600"><X className="w-5 h-5" /></button></div>
            <form onSubmit={submitKit} className="p-6 space-y-4">
              <input value={kitForm.name} onChange={(e) => setKitForm({ ...kitForm, name: e.target.value })} placeholder="Kit name (e.g. JEE Foundation Kit)" className="w-full px-3 py-2.5 text-sm border border-gray-300 rounded-xl" autoFocus />
              <input value={kitForm.courseTag} onChange={(e) => setKitForm({ ...kitForm, courseTag: e.target.value })} placeholder="Course / batch tag (optional)" className="w-full px-3 py-2.5 text-sm border border-gray-300 rounded-xl" />
              <input type="number" value={kitForm.stockQuantity} onChange={(e) => setKitForm({ ...kitForm, stockQuantity: e.target.value })} placeholder="Initial stock quantity" className="w-full px-3 py-2.5 text-sm border border-gray-300 rounded-xl" />
              <div className="flex items-center justify-end gap-3 pt-2">
                <button type="button" onClick={() => setKitModalOpen(false)} className="px-4 py-2.5 text-sm font-medium text-gray-600 hover:bg-gray-50 rounded-xl">Cancel</button>
                <button type="submit" className="px-5 py-2.5 bg-primary-600 text-white text-sm font-medium rounded-xl hover:bg-primary-700">Create</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {issueModalOpen && (
        <div className="fixed inset-0 bg-black/40 z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-xl w-full max-w-md">
            <div className="flex items-center justify-between px-6 py-4 border-b"><h3 className="text-lg font-semibold">Issue a Kit</h3>
              <button onClick={() => setIssueModalOpen(false)} className="text-gray-400 hover:text-gray-600"><X className="w-5 h-5" /></button></div>
            <form onSubmit={submitIssue} className="p-6 space-y-4">
              <select value={issueForm.kitId} onChange={(e) => setIssueForm({ ...issueForm, kitId: e.target.value })} className="w-full px-3 py-2.5 text-sm border border-gray-300 rounded-xl">
                <option value="">Select a kit…</option>
                {inventory.map((k) => <option key={k.id} value={k.id}>{k.name} (stock: {k.stockQuantity})</option>)}
              </select>
              <input value={issueForm.studentId} onChange={(e) => setIssueForm({ ...issueForm, studentId: e.target.value })} placeholder="Student ID" className="w-full px-3 py-2.5 text-sm border border-gray-300 rounded-xl" />
              <div className="flex items-center justify-end gap-3 pt-2">
                <button type="button" onClick={() => setIssueModalOpen(false)} className="px-4 py-2.5 text-sm font-medium text-gray-600 hover:bg-gray-50 rounded-xl">Cancel</button>
                <button type="submit" className="px-5 py-2.5 bg-primary-600 text-white text-sm font-medium rounded-xl hover:bg-primary-700">Issue</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

export default StudyMaterialsPage;
