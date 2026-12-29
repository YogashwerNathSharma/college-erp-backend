import { useEffect, useState } from "react";
import axios from "axios";
import { ArrowLeft, Loader2, Plus, X } from "lucide-react";
import { getFullUrl } from "../../utils/url";
import { useInstitutionTerminology } from "../../hooks/useInstitutionTerminology";

//////////////////////////////////////////////////////
// Student/Parent "Complaints" page.
// - Lists complaints (both directions: raised by parent, and
//   notes sent by the class teacher).
// - "Raise Complaint" form posts to the student-portal endpoint.
// New, additive page.
//////////////////////////////////////////////////////

interface Complaint {
  id: string;
  raisedBy: "PARENT" | "TEACHER";
  title: string;
  description: string;
  status: string;
  response?: string | null;
  createdAt: string;
}

function statusColor(status: string) {
  switch ((status || "").toUpperCase()) {
    case "RESOLVED":
    case "CLOSED":
      return "bg-green-100 text-green-700";
    case "IN_PROGRESS":
      return "bg-amber-100 text-amber-700";
    default:
      return "bg-gray-100 text-gray-600";
  }
}

export default function StudentComplaintsPage() {
  const term = useInstitutionTerminology();
  const [complaints, setComplaints] = useState<Complaint[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [showForm, setShowForm] = useState(false);
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);

  const load = async () => {
    try {
      setLoading(true);
      const res = await axios.get(getFullUrl("/api/student-portal/complaints"));
      setComplaints(res.data?.data || []);
    } catch (err: any) {
      setError(err?.response?.data?.message || "Could not load complaints");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const submit = async () => {
    if (!title.trim() || !description.trim()) {
      setSubmitError("Please fill both title and description");
      return;
    }
    try {
      setSubmitting(true);
      setSubmitError(null);
      await axios.post(getFullUrl("/api/student-portal/complaints"), { title, description });
      setTitle("");
      setDescription("");
      setShowForm(false);
      await load();
    } catch (err: any) {
      setSubmitError(err?.response?.data?.message || "Could not submit complaint");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-gray-50">
      <div className="bg-gradient-to-br from-indigo-600 to-purple-600 text-white px-5 pt-8 pb-6 rounded-b-3xl flex items-center gap-3">
        <a href="/student-portal" className="p-2 rounded-full bg-white/20" aria-label="Back">
          <ArrowLeft className="w-5 h-5" />
        </a>
        <h1 className="text-xl font-bold flex-1">Complaints</h1>
        <button
          type="button"
          onClick={() => setShowForm((v) => !v)}
          className="p-2 rounded-full bg-white/20"
          aria-label="Raise complaint"
        >
          {showForm ? <X className="w-5 h-5" /> : <Plus className="w-5 h-5" />}
        </button>
      </div>

      <div className="px-4 pt-6 pb-8 space-y-4">
        {showForm && (
          <div className="rounded-2xl bg-white shadow-sm border border-gray-100 p-5 space-y-3">
            <h3 className="text-sm font-semibold text-gray-700">Raise a Complaint</h3>
            <input
              type="text"
              placeholder="Title"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm"
            />
            <textarea
              placeholder="Describe the issue"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              rows={4}
              className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm"
            />
            {submitError && <p className="text-xs text-red-600">{submitError}</p>}
            <button
              type="button"
              onClick={submit}
              disabled={submitting}
              className="w-full bg-indigo-600 text-white rounded-lg py-2 text-sm font-semibold disabled:opacity-60"
            >
              {submitting ? "Submitting..." : "Submit"}
            </button>
          </div>
        )}

        {loading ? (
          <div className="flex justify-center py-16">
            <Loader2 className="w-7 h-7 animate-spin text-gray-400" />
          </div>
        ) : error ? (
          <p className="text-center text-sm text-red-600">{error}</p>
        ) : complaints.length === 0 ? (
          <p className="text-center text-sm text-gray-500">No complaints yet.</p>
        ) : (
          complaints.map((c) => (
            <div key={c.id} className="rounded-2xl bg-white shadow-sm border border-gray-100 p-5">
              <div className="flex items-center justify-between mb-2">
                <p className="text-sm font-bold text-gray-800">{c.title}</p>
                <span className={`text-xs font-semibold px-2 py-1 rounded-full ${statusColor(c.status)}`}>
                  {c.status}
                </span>
              </div>
              <p className="text-xs text-gray-400 mb-2">
                {c.raisedBy === "TEACHER" ? `From ${term.classTeacher}` : "Raised by you"} ·{" "}
                {new Date(c.createdAt).toLocaleDateString("en-IN")}
              </p>
              <p className="text-sm text-gray-600">{c.description}</p>
              {c.response && (
                <div className="mt-3 pt-3 border-t border-gray-100">
                  <p className="text-xs text-gray-500 mb-1">Response</p>
                  <p className="text-sm text-gray-700">{c.response}</p>
                </div>
              )}
            </div>
          ))
        )}
      </div>
    </div>
  );
}
