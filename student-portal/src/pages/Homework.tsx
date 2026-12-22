import { useState, useEffect } from "react";
import { portalService } from "../services/portal.service";
import { HiBookOpen, HiCalendar, HiCheckCircle, HiClock } from "react-icons/hi";

//////////////////////////////////////////////////////
// 📚 HOMEWORK PAGE (student side)
// Real Assignment/AssignmentSubmission data (backend/src/modules/assignment,
// via /api/student-portal/homework) — not the old Notice-based placeholder.
//////////////////////////////////////////////////////

interface HomeworkRow {
  id: string;
  status: "PENDING" | "SUBMITTED" | "LATE" | "GRADED";
  submissionText: string | null;
  attachmentUrl: string | null;
  submittedAt: string | null;
  grade: string | null;
  feedback: string | null;
  assignment: {
    id: string;
    title: string;
    description: string | null;
    attachmentUrl: string | null;
    dueDate: string | null;
    subject?: { name: string } | null;
  };
}

const STATUS_STYLES: Record<string, { label: string; className: string; icon: JSX.Element }> = {
  PENDING: { label: "Not submitted", className: "bg-gray-100 text-gray-600", icon: <HiClock className="w-3.5 h-3.5" /> },
  SUBMITTED: { label: "Submitted", className: "bg-blue-100 text-blue-700", icon: <HiCheckCircle className="w-3.5 h-3.5" /> },
  LATE: { label: "Submitted late", className: "bg-amber-100 text-amber-700", icon: <HiClock className="w-3.5 h-3.5" /> },
  GRADED: { label: "Graded", className: "bg-green-100 text-green-700", icon: <HiCheckCircle className="w-3.5 h-3.5" /> },
};

export default function Homework() {
  const [rows, setRows] = useState<HomeworkRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [active, setActive] = useState<HomeworkRow | null>(null);
  const [submissionText, setSubmissionText] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");

  const load = async () => {
    try {
      const data = await portalService.getHomework();
      setRows(data || []);
    } catch (err) {
      console.error("Homework fetch error:", err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { load(); }, []);

  const openSubmit = (row: HomeworkRow) => {
    setActive(row);
    setSubmissionText(row.submissionText || "");
    setError("");
  };

  const submit = async () => {
    if (!active) return;
    if (!submissionText.trim()) { setError("Please write your answer before submitting."); return; }
    setSubmitting(true);
    setError("");
    try {
      await portalService.submitHomework(active.assignment.id, { submissionText });
      setActive(null);
      await load();
    } catch (err: any) {
      setError(err?.response?.data?.message || "Could not submit homework");
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="animate-spin rounded-full h-10 w-10 border-b-2 border-primary-600"></div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold text-gray-900">Homework</h1>

      {rows.length === 0 ? (
        <div className="bg-white rounded-xl shadow-sm border p-12 text-center text-gray-500">
          <HiBookOpen className="mx-auto w-10 h-10 mb-3 text-gray-300" />
          <p>No homework assigned yet.</p>
        </div>
      ) : (
        <div className="space-y-3">
          {rows.map((row) => {
            const style = STATUS_STYLES[row.status];
            return (
              <div key={row.id} className="bg-white rounded-xl shadow-sm p-5 border">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <h3 className="font-semibold text-gray-900 break-words">{row.assignment.title}</h3>
                    {row.assignment.description && (
                      <p className="text-sm text-gray-600 mt-1 whitespace-pre-wrap">{row.assignment.description}</p>
                    )}
                    {row.assignment.subject?.name && (
                      <p className="text-xs text-gray-400 mt-1">{row.assignment.subject.name}</p>
                    )}
                  </div>
                  <div className="shrink-0 flex flex-col items-end gap-1.5">
                    {row.assignment.dueDate && (
                      <span className="whitespace-nowrap text-xs bg-amber-50 text-amber-700 px-2 py-1 rounded flex items-center gap-1">
                        <HiCalendar className="w-3.5 h-3.5" /> Due {new Date(row.assignment.dueDate).toLocaleDateString("en-IN")}
                      </span>
                    )}
                    <span className={`whitespace-nowrap text-xs px-2 py-1 rounded flex items-center gap-1 ${style.className}`}>
                      {style.icon} {style.label}
                    </span>
                  </div>
                </div>

                {row.status === "GRADED" && (
                  <div className="mt-3 pt-3 border-t text-sm">
                    <span className="font-medium text-gray-700">Grade: {row.grade || "—"}</span>
                    {row.feedback && <p className="text-gray-600 mt-1">{row.feedback}</p>}
                  </div>
                )}

                <div className="mt-4">
                  <button
                    onClick={() => openSubmit(row)}
                    className="px-4 py-2 text-sm bg-primary-600 text-white rounded-lg hover:bg-primary-700"
                  >
                    {row.status === "PENDING" ? "Submit" : "View / Update Submission"}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {active && (
        <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-xl shadow-xl w-full max-w-lg p-6 space-y-4">
            <h2 className="text-lg font-semibold text-gray-900">{active.assignment.title}</h2>
            <label className="block">
              <span className="text-xs font-medium text-gray-600">Your answer</span>
              <textarea
                className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm mt-1"
                rows={6}
                value={submissionText}
                onChange={(e) => setSubmissionText(e.target.value)}
                disabled={active.status === "GRADED"}
              />
            </label>
            {error && <p className="text-sm text-red-600">{error}</p>}
            <div className="flex justify-end gap-3">
              <button onClick={() => setActive(null)} className="px-4 py-2 border rounded-lg text-sm">Close</button>
              {active.status !== "GRADED" && (
                <button onClick={submit} disabled={submitting} className="px-4 py-2 bg-primary-600 text-white rounded-lg text-sm disabled:opacity-50">
                  {submitting ? "Submitting…" : "Submit"}
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
