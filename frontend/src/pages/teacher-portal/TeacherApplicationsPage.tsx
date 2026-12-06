import { useEffect, useState } from "react";
import axios from "axios";
import { getFullUrl } from "../../utils/url";

//////////////////////////////////////////////////////
// Teacher — Class Applications (leave-like requests)
// Lets a class teacher see applications from students in their
// section and approve/reject them with an optional note. The
// decision + note is visible to the student immediately on their
// own Applications page (same Prisma record, read live).
//
// New, additive page. Uses existing, already-working backend:
//   GET /api/teacher/applications
//   PUT /api/teacher/applications/:id/approve   { reviewNote? }
//   PUT /api/teacher/applications/:id/reject    { reviewNote? }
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
  student: { id: string; firstName: string; lastName: string; rollNumber: string | null } | null;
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

export default function TeacherApplicationsPage() {
  const [applications, setApplications] = useState<Application[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [filter, setFilter] = useState<"ALL" | "PENDING" | "DECIDED">("ALL");
  const [draftNote, setDraftNote] = useState<Record<string, string>>({});
  const [busyId, setBusyId] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const load = async () => {
    try {
      setLoading(true);
      const res = await axios.get(getFullUrl("/api/teacher/applications"));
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

  const decide = async (id: string, action: "approve" | "reject") => {
    try {
      setBusyId(id);
      setActionError(null);
      await axios.put(getFullUrl(`/api/teacher/applications/${id}/${action}`), {
        reviewNote: draftNote[id] || undefined,
      });
      await load();
    } catch (err: any) {
      setActionError(err?.response?.data?.message || "Could not update application");
    } finally {
      setBusyId(null);
    }
  };

  const visible = applications.filter((a) => {
    if (filter === "ALL") return true;
    if (filter === "PENDING") return a.status === "PENDING";
    return a.status === "APPROVED" || a.status === "REJECTED";
  });

  const pendingCount = applications.filter((a) => a.status === "PENDING").length;

  return (
    <div className="space-y-5">
      <div>
        <h2 className="text-xl font-bold text-gray-800 dark:text-white">Class Applications</h2>
        <p className="text-sm text-gray-500 dark:text-slate-400 mt-1">
          Leave/other applications from students in your class — approve or reject here. Your decision
          shows directly on the student's portal.
        </p>
      </div>

      <div className="flex gap-2">
        {(["ALL", "PENDING", "DECIDED"] as const).map((f) => (
          <button
            key={f}
            type="button"
            onClick={() => setFilter(f)}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition ${
              filter === f
                ? "bg-indigo-600 text-white border-indigo-600"
                : "bg-white dark:bg-slate-800 text-gray-600 dark:text-slate-300 border-gray-200 dark:border-slate-700"
            }`}
          >
            {f === "ALL" ? "All" : f === "PENDING" ? `Pending (${pendingCount})` : "Decided"}
          </button>
        ))}
      </div>

      {actionError && <p className="text-sm text-red-600">{actionError}</p>}

      {loading ? (
        <p className="text-center text-sm text-gray-500 dark:text-slate-400 py-10">Loading...</p>
      ) : error ? (
        <p className="text-center text-sm text-red-600">{error}</p>
      ) : visible.length === 0 ? (
        <div className="bg-white dark:bg-slate-800 rounded-2xl p-10 shadow-sm border border-gray-100 dark:border-slate-700 text-center">
          <p className="text-gray-500 dark:text-slate-400 text-sm">No applications here.</p>
        </div>
      ) : (
        <div className="space-y-4">
          {visible.map((a) => {
            const isPending = a.status === "PENDING";
            return (
              <div
                key={a.id}
                className="bg-white dark:bg-slate-800 rounded-2xl shadow-sm border border-gray-100 dark:border-slate-700 p-5"
              >
                <div className="flex items-start justify-between gap-3 mb-2">
                  <div>
                    <p className="text-sm font-bold text-gray-800 dark:text-white">{a.type}</p>
                    <p className="text-xs text-gray-500 dark:text-slate-400">
                      {a.student ? `${a.student.firstName} ${a.student.lastName}` : "Unknown student"}
                      {a.student?.rollNumber ? ` · Roll ${a.student.rollNumber}` : ""} ·{" "}
                      {new Date(a.createdAt).toLocaleDateString("en-IN")}
                    </p>
                    {(a.fromDate || a.toDate) && (
                      <p className="text-xs text-gray-400 dark:text-slate-500 mt-0.5">
                        {a.fromDate ? new Date(a.fromDate).toLocaleDateString("en-IN") : "?"} -{" "}
                        {a.toDate ? new Date(a.toDate).toLocaleDateString("en-IN") : "?"}
                      </p>
                    )}
                  </div>
                  <span className={`shrink-0 text-xs font-semibold px-2 py-1 rounded-full ${statusColor(a.status)}`}>
                    {a.status}
                  </span>
                </div>

                <p className="text-sm text-gray-700 dark:text-slate-200 mb-3 whitespace-pre-line">{a.reason}</p>

                {a.reviewNote && (
                  <div className="rounded-lg bg-gray-50 dark:bg-slate-900/50 border border-gray-100 dark:border-slate-700 px-3 py-2 mb-3">
                    <p className="text-xs text-gray-500 dark:text-slate-400 mb-1">Your note</p>
                    <p className="text-sm text-gray-700 dark:text-slate-200">{a.reviewNote}</p>
                  </div>
                )}

                {isPending && (
                  <div className="space-y-2">
                    <textarea
                      placeholder="Optional note for the student..."
                      value={draftNote[a.id] ?? ""}
                      onChange={(e) => setDraftNote((prev) => ({ ...prev, [a.id]: e.target.value }))}
                      rows={2}
                      className="w-full border border-gray-200 dark:border-slate-700 bg-white dark:bg-slate-900 rounded-lg px-3 py-2 text-sm text-gray-800 dark:text-slate-100"
                    />
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={() => decide(a.id, "reject")}
                        disabled={busyId === a.id}
                        className="flex-1 bg-red-600 text-white rounded-lg py-2 text-xs font-semibold disabled:opacity-60"
                      >
                        {busyId === a.id ? "..." : "Reject"}
                      </button>
                      <button
                        type="button"
                        onClick={() => decide(a.id, "approve")}
                        disabled={busyId === a.id}
                        className="flex-1 bg-emerald-600 text-white rounded-lg py-2 text-xs font-semibold disabled:opacity-60"
                      >
                        {busyId === a.id ? "..." : "Approve"}
                      </button>
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
