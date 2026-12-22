import { useState, useEffect } from "react";
import { useParams, useNavigate } from "react-router-dom";
import axios from "axios";
import toast from "react-hot-toast";
import { getFullUrl } from "../../utils/url";
import { FiArrowLeft, FiCalendar, FiCheck } from "react-icons/fi";

//////////////////////////////////////////////////////
// 📄 HOMEWORK DETAIL — per-student submission + grading
//////////////////////////////////////////////////////

function getAuthHeaders() {
  const token = localStorage.getItem("token");
  return { Authorization: `Bearer ${token}` };
}

interface Submission {
  id: string;
  status: "PENDING" | "SUBMITTED" | "LATE" | "GRADED";
  submissionText: string | null;
  attachmentUrl: string | null;
  submittedAt: string | null;
  grade: string | null;
  feedback: string | null;
  student: { firstName: string; lastName: string; admissionNo: string; rollNumber: string | null };
}

interface AssignmentDetail {
  id: string;
  title: string;
  description: string | null;
  dueDate: string | null;
  class?: { name: string } | null;
  section?: { name: string } | null;
  subject?: { name: string } | null;
  submissions: Submission[];
}

const STATUS_COLORS: Record<string, string> = {
  PENDING: "bg-gray-100 text-gray-600",
  SUBMITTED: "bg-blue-100 text-blue-700",
  LATE: "bg-amber-100 text-amber-700",
  GRADED: "bg-green-100 text-green-700",
};

export default function HomeworkDetailPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const [assignment, setAssignment] = useState<AssignmentDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [gradingId, setGradingId] = useState<string | null>(null);
  const [gradeForm, setGradeForm] = useState({ grade: "", feedback: "" });
  const [saving, setSaving] = useState(false);

  const load = () => {
    axios.get(getFullUrl(`/api/assignment/${id}`), { headers: getAuthHeaders() })
      .then((res) => setAssignment(res.data?.data || null))
      .catch(() => toast.error("Could not load homework"))
      .finally(() => setLoading(false));
  };

  useEffect(load, [id]);

  const openGrade = (s: Submission) => {
    setGradingId(s.id);
    setGradeForm({ grade: s.grade || "", feedback: s.feedback || "" });
  };

  const saveGrade = async () => {
    if (!gradingId) return;
    setSaving(true);
    try {
      await axios.post(getFullUrl(`/api/assignment/submission/${gradingId}/grade`), gradeForm, { headers: getAuthHeaders() });
      toast.success("Graded!");
      setGradingId(null);
      load();
    } catch (err: any) { toast.error(err?.response?.data?.message || "Could not save grade"); }
    finally { setSaving(false); }
  };

  if (loading) return <div className="flex justify-center py-12"><div className="w-8 h-8 border-4 border-indigo-200 border-t-indigo-600 rounded-full animate-spin" /></div>;
  if (!assignment) return <div className="text-center py-12 text-gray-500">Homework not found</div>;

  return (
    <div className="space-y-6">
      <button onClick={() => navigate("/teacher/homework")} className="flex items-center gap-1.5 text-indigo-600 hover:text-indigo-800 text-sm"><FiArrowLeft size={14} /> Back to Homework</button>

      <div className="bg-white rounded-xl border border-gray-200 p-5">
        <h1 className="text-xl font-bold text-gray-800">{assignment.title}</h1>
        {assignment.description && <p className="text-sm text-gray-600 mt-2 whitespace-pre-line">{assignment.description}</p>}
        <div className="flex gap-3 mt-3 text-xs text-gray-500">
          {assignment.class?.name && <span>{assignment.class.name}{assignment.section?.name ? ` · ${assignment.section.name}` : ""}</span>}
          {assignment.subject?.name && <span>· {assignment.subject.name}</span>}
          {assignment.dueDate && <span className="flex items-center gap-1"><FiCalendar size={12} /> Due {new Date(assignment.dueDate).toLocaleDateString("en-IN")}</span>}
        </div>
      </div>

      <div className="bg-white rounded-xl border border-gray-200 overflow-hidden">
        <table className="w-full">
          <thead className="bg-gray-50">
            <tr>
              <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Student</th>
              <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Submission</th>
              <th className="px-4 py-3 text-center text-xs font-medium text-gray-500 uppercase">Status</th>
              <th className="px-4 py-3 text-center text-xs font-medium text-gray-500 uppercase">Grade</th>
              <th className="px-4 py-3 text-center text-xs font-medium text-gray-500 uppercase">Action</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-200">
            {assignment.submissions.map((s) => (
              <tr key={s.id} className="hover:bg-gray-50">
                <td className="px-4 py-3 text-sm">
                  <p className="font-medium">{s.student.firstName} {s.student.lastName}</p>
                  <p className="text-xs text-gray-500">{s.student.admissionNo}{s.student.rollNumber ? ` · Roll ${s.student.rollNumber}` : ""}</p>
                </td>
                <td className="px-4 py-3 text-sm text-gray-600 max-w-xs truncate">
                  {s.submissionText || (s.attachmentUrl ? "📎 Attachment" : "—")}
                </td>
                <td className="px-4 py-3 text-center">
                  <span className={`px-2 py-1 rounded-full text-xs font-medium ${STATUS_COLORS[s.status]}`}>{s.status}</span>
                </td>
                <td className="px-4 py-3 text-center text-sm font-medium">{s.grade || "—"}</td>
                <td className="px-4 py-3 text-center">
                  <button
                    onClick={() => openGrade(s)}
                    disabled={s.status === "PENDING"}
                    className="text-indigo-600 hover:text-indigo-800 text-sm disabled:text-gray-300 disabled:cursor-not-allowed"
                  >
                    {s.status === "GRADED" ? "Edit Grade" : "Grade"}
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {gradingId && (
        <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl w-full max-w-sm p-6 shadow-xl space-y-4">
            <h3 className="text-lg font-bold text-gray-800">Grade Submission</h3>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Grade / Marks</label>
              <input className="w-full px-3 py-2.5 border border-gray-300 rounded-lg text-sm" value={gradeForm.grade} onChange={(e) => setGradeForm((p) => ({ ...p, grade: e.target.value }))} />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Feedback</label>
              <textarea className="w-full px-3 py-2.5 border border-gray-300 rounded-lg text-sm" rows={3} value={gradeForm.feedback} onChange={(e) => setGradeForm((p) => ({ ...p, feedback: e.target.value }))} />
            </div>
            <div className="flex justify-end gap-3">
              <button onClick={() => setGradingId(null)} className="px-4 py-2 text-sm text-gray-600 bg-gray-100 rounded-lg hover:bg-gray-200">Cancel</button>
              <button onClick={saveGrade} disabled={saving} className="flex items-center gap-1.5 px-4 py-2 text-sm text-white bg-indigo-600 rounded-lg hover:bg-indigo-700 disabled:opacity-50">
                <FiCheck size={14} /> {saving ? "Saving..." : "Save Grade"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
