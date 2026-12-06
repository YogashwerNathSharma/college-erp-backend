import { useEffect, useState } from "react";
import axios from "axios";
import { getFullUrl } from "../../utils/url";

//////////////////////////////////////////////////////
// Teacher — Class Complaints
// Lets a class teacher see complaints raised by parents/students for
// their section, and reply/resolve them. The reply + status change is
// visible to the student immediately on the student-side Complaints
// page (it reads the same Complaint record's `response`/`status`).
//
// New, additive page. Uses existing, already-working backend:
//   GET  /api/teacher/complaints
//   PUT  /api/teacher/complaints/:id   { status, response }
//////////////////////////////////////////////////////

interface Complaint {
  id: string;
  title: string;
  description: string;
  raisedBy: "PARENT" | "TEACHER";
  status: string;
  response?: string | null;
  createdAt: string;
  student: { id: string; firstName: string; lastName: string; rollNumber: string | null } | null;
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

export default function TeacherComplaintsPage() {
  const [complaints, setComplaints] = useState<Complaint[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [filter, setFilter] = useState<"ALL" | "OPEN" | "RESOLVED">("ALL");
  const [draftResponse, setDraftResponse] = useState<Record<string, string>>({});
  const [busyId, setBusyId] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const load = async () => {
    try {
      setLoading(true);
      const res = await axios.get(getFullUrl("/api/teacher/complaints"));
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

  const respond = async (id: string, status: string) => {
    try {
      setBusyId(id);
      setActionError(null);
      await axios.put(getFullUrl(`/api/teacher/complaints/${id}`), {
        status,
        response: draftResponse[id] ?? undefined,
      });
      await load();
    } catch (err: any) {
      setActionError(err?.response?.data?.message || "Could not update complaint");
    } finally {
      setBusyId(null);
    }
  };

  const visible = complaints.filter((c) => {
    if (filter === "ALL") return true;
    if (filter === "OPEN") return c.status !== "RESOLVED" && c.status !== "CLOSED";
    return c.status === "RESOLVED" || c.status === "CLOSED";
  });

  const openCount = complaints.filter((c) => c.status !== "RESOLVED" && c.status !== "CLOSED").length;

  return (
    <div className="space-y-5">
      <div>
        <h2 className="text-xl font-bold text-gray-800 dark:text-white">Class Complaints</h2>
        <p className="text-sm text-gray-500 dark:text-slate-400 mt-1">
          Complaints from parents/students in your class — reply and resolve here. Your response shows
          directly on the student's portal.
        </p>
      </div>

      <div className="flex gap-2">
        {(["ALL", "OPEN", "RESOLVED"] as const).map((f) => (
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
            {f === "ALL" ? "All" : f === "OPEN" ? `Open (${openCount})` : "Resolved"}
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
          <p className="text-gray-500 dark:text-slate-400 text-sm">No complaints here.</p>
        </div>
      ) : (
        <div className="space-y-4">
          {visible.map((c) => {
            const isResolved = c.status === "RESOLVED" || c.status === "CLOSED";
            return (
              <div
                key={c.id}
                className="bg-white dark:bg-slate-800 rounded-2xl shadow-sm border border-gray-100 dark:border-slate-700 p-5"
              >
                <div className="flex items-start justify-between gap-3 mb-2">
                  <div>
                    <p className="text-sm font-bold text-gray-800 dark:text-white">{c.title}</p>
                    <p className="text-xs text-gray-500 dark:text-slate-400">
                      {c.student ? `${c.student.firstName} ${c.student.lastName}` : "Unknown student"}
                      {c.student?.rollNumber ? ` · Roll ${c.student.rollNumber}` : ""} ·{" "}
                      {new Date(c.createdAt).toLocaleDateString("en-IN")}
                    </p>
                  </div>
                  <span className={`shrink-0 text-xs font-semibold px-2 py-1 rounded-full ${statusColor(c.status)}`}>
                    {c.status}
                  </span>
                </div>

                <p className="text-sm text-gray-700 dark:text-slate-200 mb-3">{c.description}</p>

                {c.response && (
                  <div className="rounded-lg bg-gray-50 dark:bg-slate-900/50 border border-gray-100 dark:border-slate-700 px-3 py-2 mb-3">
                    <p className="text-xs text-gray-500 dark:text-slate-400 mb-1">Your response</p>
                    <p className="text-sm text-gray-700 dark:text-slate-200">{c.response}</p>
                  </div>
                )}

                {!isResolved && (
                  <div className="space-y-2">
                    <textarea
                      placeholder="Write a response for the parent/student..."
                      value={draftResponse[c.id] ?? c.response ?? ""}
                      onChange={(e) => setDraftResponse((prev) => ({ ...prev, [c.id]: e.target.value }))}
                      rows={2}
                      className="w-full border border-gray-200 dark:border-slate-700 bg-white dark:bg-slate-900 rounded-lg px-3 py-2 text-sm text-gray-800 dark:text-slate-100"
                    />
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={() => respond(c.id, "IN_PROGRESS")}
                        disabled={busyId === c.id}
                        className="flex-1 bg-amber-500 text-white rounded-lg py-2 text-xs font-semibold disabled:opacity-60"
                      >
                        {busyId === c.id ? "..." : "Save & Mark In Progress"}
                      </button>
                      <button
                        type="button"
                        onClick={() => respond(c.id, "RESOLVED")}
                        disabled={busyId === c.id}
                        className="flex-1 bg-emerald-600 text-white rounded-lg py-2 text-xs font-semibold disabled:opacity-60"
                      >
                        {busyId === c.id ? "..." : "Resolve"}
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
