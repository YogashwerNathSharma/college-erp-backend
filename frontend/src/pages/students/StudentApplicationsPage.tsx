import { useEffect, useState } from "react";
import axios from "axios";
import { ArrowLeft, Loader2, Plus, X } from "lucide-react";
import { getFullUrl } from "../../utils/url";

//////////////////////////////////////////////////////
// Student/Parent "Applications" page (leave-like).
// New, additive page.
//////////////////////////////////////////////////////

interface Application {
  id: string;
  type: string;
  reason: string;
  fromDate?: string | null;
  toDate?: string | null;
  status: string;
  reviewNote?: string | null;
  createdAt: string;
}

function statusColor(status: string) {
  switch ((status || "").toUpperCase()) {
    case "APPROVED":
      return "bg-green-100 text-green-700";
    case "REJECTED":
      return "bg-red-100 text-red-700";
    default:
      return "bg-amber-100 text-amber-700";
  }
}

export default function StudentApplicationsPage() {
  const [applications, setApplications] = useState<Application[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [showForm, setShowForm] = useState(false);
  const [type, setType] = useState("LEAVE");
  const [reason, setReason] = useState("");
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);

  const load = async () => {
    try {
      setLoading(true);
      const res = await axios.get(getFullUrl("/api/student-portal/applications"));
      setApplications(res.data?.data || []);
    } catch (err: any) {
      setError(err?.response?.data?.message || "Could not load applications");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const submit = async () => {
    if (!reason.trim()) {
      setSubmitError("Please enter a reason");
      return;
    }
    try {
      setSubmitting(true);
      setSubmitError(null);
      await axios.post(getFullUrl("/api/student-portal/applications"), {
        type,
        reason,
        fromDate: fromDate || undefined,
        toDate: toDate || undefined,
      });
      setReason("");
      setFromDate("");
      setToDate("");
      setShowForm(false);
      await load();
    } catch (err: any) {
      setSubmitError(err?.response?.data?.message || "Could not submit application");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-gray-50">
      <div className="bg-gradient-to-br from-indigo-600 to-purple-600 text-white px-5 pt-8 pb-6 rounded-b-3xl flex items-center gap-3">
        <a href="/student-portal/home" className="p-2 rounded-full bg-white/20" aria-label="Back">
          <ArrowLeft className="w-5 h-5" />
        </a>
        <h1 className="text-xl font-bold flex-1">Applications</h1>
        <button
          type="button"
          onClick={() => setShowForm((v) => !v)}
          className="p-2 rounded-full bg-white/20"
          aria-label="New application"
        >
          {showForm ? <X className="w-5 h-5" /> : <Plus className="w-5 h-5" />}
        </button>
      </div>

      <div className="px-4 pt-6 pb-8 space-y-4">
        {showForm && (
          <div className="rounded-2xl bg-white shadow-sm border border-gray-100 p-5 space-y-3">
            <h3 className="text-sm font-semibold text-gray-700">New Application</h3>
            <select
              value={type}
              onChange={(e) => setType(e.target.value)}
              className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm"
            >
              <option value="LEAVE">Leave</option>
              <option value="OTHER">Other</option>
            </select>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="text-xs text-gray-500">From</label>
                <input
                  type="date"
                  value={fromDate}
                  onChange={(e) => setFromDate(e.target.value)}
                  className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="text-xs text-gray-500">To</label>
                <input
                  type="date"
                  value={toDate}
                  onChange={(e) => setToDate(e.target.value)}
                  className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm"
                />
              </div>
            </div>
            <textarea
              placeholder="Reason"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              rows={3}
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
        ) : applications.length === 0 ? (
          <p className="text-center text-sm text-gray-500">No applications yet.</p>
        ) : (
          applications.map((a) => (
            <div key={a.id} className="rounded-2xl bg-white shadow-sm border border-gray-100 p-5">
              <div className="flex items-center justify-between mb-2">
                <p className="text-sm font-bold text-gray-800">{a.type}</p>
                <span className={`text-xs font-semibold px-2 py-1 rounded-full ${statusColor(a.status)}`}>
                  {a.status}
                </span>
              </div>
              {(a.fromDate || a.toDate) && (
                <p className="text-xs text-gray-400 mb-2">
                  {a.fromDate ? new Date(a.fromDate).toLocaleDateString("en-IN") : "?"} -{" "}
                  {a.toDate ? new Date(a.toDate).toLocaleDateString("en-IN") : "?"}
                </p>
              )}
              <p className="text-sm text-gray-600">{a.reason}</p>
              {a.reviewNote && (
                <div className="mt-3 pt-3 border-t border-gray-100">
                  <p className="text-xs text-gray-500 mb-1">Teacher's Note</p>
                  <p className="text-sm text-gray-700">{a.reviewNote}</p>
                </div>
              )}
            </div>
          ))
        )}
      </div>
    </div>
  );
}
