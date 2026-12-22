import { useState, useEffect } from "react";
import { useParams, useNavigate } from "react-router-dom";
import axios from "axios";

import { getFullUrl } from "../../utils/url";

//////////////////////////////////////////////////////
// 📄 ADMISSION ENQUIRY — DETAIL PAGE
// Follow-up timeline + Mark Lost + Convert to Admission.
// Same conventions as pages/admission/AdmissionDetail.tsx.
//////////////////////////////////////////////////////

interface FollowUp { id: string; note: string; nextAction: string | null; createdAt: string }
interface EnquiryDetail {
  id: string;
  childName: string;
  childDob: string | null;
  parentName: string;
  parentPhone: string;
  parentEmail: string | null;
  source: string;
  status: "NEW" | "CONTACTED" | "FOLLOW_UP" | "VISIT_SCHEDULED" | "ADMITTED" | "LOST";
  nextFollowUpAt: string | null;
  notes: string | null;
  lostReason: string | null;
  convertedStudentId: string | null;
  interestedClass?: { name: string } | null;
  followUps: FollowUp[];
}

const STATUS_COLORS: Record<string, string> = {
  NEW: "bg-blue-100 text-blue-700",
  CONTACTED: "bg-amber-100 text-amber-700",
  FOLLOW_UP: "bg-amber-100 text-amber-700",
  VISIT_SCHEDULED: "bg-purple-100 text-purple-700",
  ADMITTED: "bg-green-100 text-green-700",
  LOST: "bg-red-100 text-red-700",
};

export default function EnquiryDetail() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const [enquiry, setEnquiry] = useState<EnquiryDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [showConvert, setShowConvert] = useState(false);
  const [followNote, setFollowNote] = useState("");
  const [followNextAt, setFollowNextAt] = useState("");
  const [saving, setSaving] = useState(false);

  const load = async () => {
    try {
      const res = await axios.get(getFullUrl(`/api/enquiry/${id}`));
      setEnquiry(res.data?.data || null);
    } catch (error) {
      console.error("Error fetching enquiry:", error);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { load(); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [id]);

  const addFollowUp = async () => {
    if (!followNote.trim()) return;
    setSaving(true);
    try {
      await axios.post(getFullUrl(`/api/enquiry/${id}/follow-up`), {
        note: followNote,
        nextFollowUpAt: followNextAt || undefined,
      });
      setFollowNote("");
      setFollowNextAt("");
      load();
    } catch (error: any) {
      alert(error?.response?.data?.message || "Could not add follow-up");
    } finally {
      setSaving(false);
    }
  };

  const markLost = async () => {
    const reason = window.prompt("Why was this enquiry lost?");
    if (reason === null) return;
    try {
      await axios.post(getFullUrl(`/api/enquiry/${id}/lost`), { lostReason: reason });
      load();
    } catch (error: any) {
      alert(error?.response?.data?.message || "Could not update enquiry");
    }
  };

  if (loading) {
    return (
      <div className="flex justify-center py-12">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-indigo-600"></div>
      </div>
    );
  }

  if (!enquiry) {
    return <div className="text-center py-12 text-gray-500">Enquiry not found</div>;
  }

  const isDecided = enquiry.status === "ADMITTED" || enquiry.status === "LOST";

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <button onClick={() => navigate("/enquiry")} className="text-indigo-600 hover:text-indigo-800 text-sm mb-2">← Back to Enquiries</button>
          <h1 className="text-2xl font-bold text-gray-800">{enquiry.childName}</h1>
        </div>
        <span className={`px-3 py-1.5 rounded-full text-sm font-medium ${STATUS_COLORS[enquiry.status]}`}>
          {enquiry.status.replace("_", " ")}
        </span>
      </div>

      {enquiry.status === "ADMITTED" && enquiry.convertedStudentId && (
        <div className="bg-green-50 border border-green-200 rounded-xl p-4 flex items-center justify-between">
          <p className="text-sm text-green-800">This enquiry was converted to a student admission.</p>
          <button onClick={() => navigate(`/students/${enquiry.convertedStudentId}`)} className="text-sm text-green-700 underline">View Student</button>
        </div>
      )}
      {enquiry.status === "LOST" && (
        <div className="bg-red-50 border border-red-200 rounded-xl p-4">
          <p className="text-sm text-red-800">Lost — {enquiry.lostReason}</p>
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <div className="bg-white rounded-xl shadow-sm border p-6">
          <h3 className="font-semibold text-gray-900 mb-4">Enquiry Details</h3>
          <div className="space-y-3">
            <InfoRow label="Child" value={enquiry.childName} />
            <InfoRow label="DOB" value={enquiry.childDob ? new Date(enquiry.childDob).toLocaleDateString() : "—"} />
            <InfoRow label="Parent" value={`${enquiry.parentName} (${enquiry.parentPhone})`} />
            <InfoRow label="Email" value={enquiry.parentEmail || "—"} />
            <InfoRow label="Interested Class" value={enquiry.interestedClass?.name || "—"} />
            <InfoRow label="Source" value={enquiry.source.replace("_", " ")} />
            <InfoRow label="Notes" value={enquiry.notes || "—"} />
          </div>

          {!isDecided && (
            <div className="flex gap-3 mt-6 pt-4 border-t">
              <button onClick={() => setShowConvert(true)} className="px-4 py-2 bg-green-600 text-white rounded-lg text-sm hover:bg-green-700">
                Convert to Admission
              </button>
              <button onClick={markLost} className="px-4 py-2 border border-red-300 text-red-700 rounded-lg text-sm hover:bg-red-50">
                Mark Lost
              </button>
            </div>
          )}
        </div>

        <div className="bg-white rounded-xl shadow-sm border p-6">
          <h3 className="font-semibold text-gray-900 mb-4">Follow-up Timeline</h3>

          {!isDecided && (
            <div className="space-y-2 mb-4 pb-4 border-b">
              <textarea
                value={followNote}
                onChange={(e) => setFollowNote(e.target.value)}
                placeholder="What happened on this follow-up?"
                rows={2}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm"
              />
              <div className="flex gap-2">
                <input
                  type="date"
                  value={followNextAt}
                  onChange={(e) => setFollowNextAt(e.target.value)}
                  className="px-3 py-2 border border-gray-300 rounded-lg text-sm"
                  title="Next follow-up date"
                />
                <button onClick={addFollowUp} disabled={saving} className="px-4 py-2 bg-indigo-600 text-white rounded-lg text-sm disabled:opacity-50">
                  {saving ? "Saving…" : "Add Follow-up"}
                </button>
              </div>
            </div>
          )}

          <div className="space-y-3 max-h-80 overflow-y-auto">
            {enquiry.followUps.length === 0 ? (
              <p className="text-sm text-gray-500">No follow-ups yet.</p>
            ) : (
              enquiry.followUps.map((f) => (
                <div key={f.id} className="text-sm border-l-2 border-indigo-200 pl-3">
                  <p className="text-gray-800">{f.note}</p>
                  <p className="text-xs text-gray-400 mt-0.5">{new Date(f.createdAt).toLocaleString()}</p>
                </div>
              ))
            )}
          </div>
        </div>
      </div>

      {showConvert && (
        <ConvertModal
          enquiry={enquiry}
          onClose={() => setShowConvert(false)}
          onConverted={() => { setShowConvert(false); load(); }}
        />
      )}
    </div>
  );
}

function InfoRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex justify-between text-sm">
      <span className="text-gray-500">{label}</span>
      <span className="text-gray-800 font-medium text-right">{value}</span>
    </div>
  );
}

function ConvertModal({ enquiry, onClose, onConverted }: { enquiry: EnquiryDetail; onClose: () => void; onConverted: () => void }) {
  const [classes, setClasses] = useState<any[]>([]);
  const [sections, setSections] = useState<any[]>([]);
  const [classId, setClassId] = useState("");
  const [sectionId, setSectionId] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    axios.get(getFullUrl("/api/class")).then((res) => setClasses(res.data?.data || res.data || [])).catch(() => {});
    axios.get(getFullUrl("/api/section")).then((res) => setSections(res.data?.data || res.data || [])).catch(() => {});
  }, []);

  const sectionsForClass = sections.filter((s) => s.classId === classId);

  const submit = async () => {
    if (!classId || !sectionId) {
      alert("Please select Class and Section");
      return;
    }
    setSaving(true);
    try {
      await axios.post(getFullUrl(`/api/enquiry/${enquiry.id}/convert`), { classId, sectionId });
      onConverted();
    } catch (error: any) {
      alert(error?.response?.data?.message || "Could not convert enquiry");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50 p-4">
      <div className="bg-white rounded-xl shadow-xl w-full max-w-md p-6 space-y-4">
        <h2 className="text-lg font-semibold text-gray-800">Convert to Admission</h2>
        <p className="text-sm text-gray-500">
          This creates a real Student record for <strong>{enquiry.childName}</strong> using the Admission
          module. Review the class &amp; section below.
        </p>

        <label className="block">
          <span className="text-xs font-medium text-gray-600">Class *</span>
          <select className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm mt-1" value={classId} onChange={(e) => { setClassId(e.target.value); setSectionId(""); }}>
            <option value="">— Select —</option>
            {classes.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
        </label>
        <label className="block">
          <span className="text-xs font-medium text-gray-600">Section *</span>
          <select className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm mt-1" value={sectionId} onChange={(e) => setSectionId(e.target.value)} disabled={!classId}>
            <option value="">— Select —</option>
            {sectionsForClass.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
          </select>
        </label>

        <div className="flex justify-end gap-3 pt-2">
          <button onClick={onClose} className="px-4 py-2 border rounded-lg text-sm">Cancel</button>
          <button onClick={submit} disabled={saving} className="px-4 py-2 bg-green-600 text-white rounded-lg text-sm disabled:opacity-50">
            {saving ? "Converting…" : "Convert"}
          </button>
        </div>
      </div>
    </div>
  );
}
