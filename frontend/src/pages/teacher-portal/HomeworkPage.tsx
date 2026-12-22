import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import axios from "axios";
import toast from "react-hot-toast";
import { getFullUrl } from "../../utils/url";
import { useUrlFilters } from "../../hooks/useUrlFilters";
import { FiBookOpen, FiPlus, FiCalendar, FiUsers } from "react-icons/fi";

//////////////////////////////////////////////////////
// 📚 HOMEWORK (Assignment module) — teacher side
// Rewritten to use the real Assignment/AssignmentSubmission tables
// (backend/src/modules/assignment). Previously this page only created a
// Notice with type=HOMEWORK — no submissions or grading were possible.
//////////////////////////////////////////////////////

interface ClassItem { id: string; name: string; section?: string }
interface SectionItem { id: string; name: string; classId: string }
interface SubjectItem { id: string; name: string; classId: string }
interface Assignment {
  id: string;
  title: string;
  description: string | null;
  dueDate: string | null;
  class?: { name: string } | null;
  section?: { name: string } | null;
  subject?: { name: string } | null;
  totalStudents: number;
  submittedCount: number;
}

function getAuthHeaders() {
  const token = localStorage.getItem("token");
  return { Authorization: `Bearer ${token}` };
}
function normalizeId(item: any): string { return item?.id || item?._id || ""; }
function Spinner() { return (<div className="flex items-center justify-center py-12"><div className="w-8 h-8 border-4 border-indigo-200 border-t-indigo-600 rounded-full animate-spin" /></div>); }

export default function HomeworkPage() {
  const navigate = useNavigate();
  const [classes, setClasses] = useState<ClassItem[]>([]);
  const [sections, setSections] = useState<SectionItem[]>([]);
  const [subjects, setSubjects] = useState<SubjectItem[]>([]);
  const [urlFilters, setUrlFilter] = useUrlFilters({ classId: "" });
  const selectedClass = urlFilters.classId;
  const setSelectedClass = (v: string) => setUrlFilter("classId", v);
  const [assignments, setAssignments] = useState<Assignment[]>([]);
  const [loading, setLoading] = useState(false);
  const [showCreate, setShowCreate] = useState(false);
  const [form, setForm] = useState({ title: "", description: "", dueDate: "", classId: "", sectionId: "", subjectId: "", academicYearId: "" });
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    axios.get(getFullUrl("/api/class"), { headers: getAuthHeaders() })
      .then((res) => setClasses(res.data?.data?.data || res.data?.data || []))
      .catch(() => toast.error("Failed to load classes"));
    axios.get(getFullUrl("/api/section"), { headers: getAuthHeaders() })
      .then((res) => setSections(res.data?.data?.data || res.data?.data || []))
      .catch(() => {});
    axios.get(getFullUrl("/api/academic"), { headers: getAuthHeaders() })
      .then((res) => {
        const years = res.data?.data || [];
        const active = years.find((y: any) => y.isCurrent || y.isActive);
        if (active) setForm((p) => ({ ...p, academicYearId: active.id }));
      }).catch(() => {});
  }, []);

  useEffect(() => {
    if (!form.classId) { setSubjects([]); return; }
    axios.get(getFullUrl("/api/subject"), { headers: getAuthHeaders(), params: { classId: form.classId } })
      .then((res) => setSubjects(res.data?.data?.data || res.data?.data || []))
      .catch(() => setSubjects([]));
  }, [form.classId]);

  const loadAssignments = () => {
    if (!selectedClass) { setAssignments([]); return; }
    setLoading(true);
    axios.get(getFullUrl("/api/assignment"), { headers: getAuthHeaders(), params: { classId: selectedClass } })
      .then((res) => setAssignments(res.data?.data || []))
      .catch(() => setAssignments([]))
      .finally(() => setLoading(false));
  };

  useEffect(loadAssignments, [selectedClass]);

  async function handleCreate() {
    if (!form.title || !form.classId || !form.academicYearId) { toast.error("Title and class are required"); return; }
    setSubmitting(true);
    try {
      await axios.post(getFullUrl("/api/assignment"), form, { headers: getAuthHeaders() });
      toast.success("Homework created!");
      setShowCreate(false);
      setForm((p) => ({ ...p, title: "", description: "", dueDate: "", sectionId: "", subjectId: "" }));
      loadAssignments();
    } catch (err: any) { toast.error(err?.response?.data?.message || "Failed to create homework"); }
    finally { setSubmitting(false); }
  }

  const sectionsForClass = sections.filter((s) => s.classId === form.classId);

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between gap-3">
        <h2 className="text-xl font-bold text-gray-800">Homework</h2>
        <button onClick={() => setShowCreate(true)} className="flex items-center gap-2 px-4 py-2 text-sm bg-indigo-600 text-white rounded-lg hover:bg-indigo-700 font-medium"><FiPlus size={16} /> Create</button>
      </div>

      <div className="bg-white rounded-xl border border-gray-200 p-5">
        <label className="block text-sm font-medium text-gray-700 mb-1">Filter by Class</label>
        <select className="w-full sm:w-64 px-3 py-2.5 border border-gray-300 rounded-lg text-sm focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500" value={selectedClass} onChange={(e) => setSelectedClass(e.target.value)}>
          <option value="">-- Select Class --</option>
          {classes.map((cls) => (<option key={normalizeId(cls)} value={normalizeId(cls)}>{cls.name} {cls.section ? `(${cls.section})` : ""}</option>))}
        </select>
      </div>

      {loading ? <Spinner /> : assignments.length > 0 ? (
        <div className="space-y-3">
          {assignments.map((hw) => (
            <button
              key={hw.id}
              onClick={() => navigate(`/teacher/homework/${hw.id}`)}
              className="w-full text-left bg-white rounded-xl border border-gray-200 p-5 hover:border-indigo-300 hover:shadow-sm transition"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <h3 className="font-semibold text-gray-800 break-words">{hw.title}</h3>
                  <p className="text-sm text-gray-500 mt-1 break-words whitespace-pre-line">{hw.description || "No description"}</p>
                  {hw.subject?.name && <p className="text-xs text-gray-400 mt-1">{hw.subject.name}{hw.section?.name ? ` · ${hw.section.name}` : ""}</p>}
                </div>
                <div className="shrink-0 flex flex-col items-end gap-1.5">
                  {hw.dueDate && <span className="whitespace-nowrap text-xs bg-amber-100 text-amber-700 px-2 py-1 rounded flex items-center gap-1"><FiCalendar size={12} />{new Date(hw.dueDate).toLocaleDateString("en-IN")}</span>}
                  <span className="whitespace-nowrap text-xs bg-indigo-50 text-indigo-700 px-2 py-1 rounded flex items-center gap-1"><FiUsers size={12} />{hw.submittedCount}/{hw.totalStudents} submitted</span>
                </div>
              </div>
            </button>
          ))}
        </div>
      ) : selectedClass ? (
        <div className="text-center py-12 text-gray-500 bg-white rounded-xl border border-gray-200"><FiBookOpen className="mx-auto text-4xl mb-3 text-gray-300" /><p>No homework found for this class.</p></div>
      ) : (
        <div className="text-center py-12 text-gray-500 bg-white rounded-xl border border-gray-200"><FiBookOpen className="mx-auto text-4xl mb-3 text-gray-300" /><p>Select a class to view homework.</p></div>
      )}

      {showCreate && (
        <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl w-full max-w-md max-h-[90vh] overflow-y-auto overscroll-contain p-5 sm:p-6 shadow-xl">
            <h3 className="text-lg font-bold text-gray-800 mb-4">Create Homework</h3>
            <div className="space-y-4">
              <div><label className="block text-sm font-medium text-gray-700 mb-1">Class *</label>
                <select className="w-full px-3 py-2.5 border border-gray-300 rounded-lg text-sm focus:ring-2 focus:ring-indigo-500" value={form.classId} onChange={(e) => setForm((p) => ({ ...p, classId: e.target.value, sectionId: "", subjectId: "" }))}>
                  <option value="">-- Select --</option>
                  {classes.map((cls) => (<option key={normalizeId(cls)} value={normalizeId(cls)}>{cls.name}</option>))}
                </select>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div><label className="block text-sm font-medium text-gray-700 mb-1">Section</label>
                  <select className="w-full px-3 py-2.5 border border-gray-300 rounded-lg text-sm" value={form.sectionId} onChange={(e) => setForm((p) => ({ ...p, sectionId: e.target.value }))} disabled={!form.classId}>
                    <option value="">All sections</option>
                    {sectionsForClass.map((s) => (<option key={s.id} value={s.id}>{s.name}</option>))}
                  </select>
                </div>
                <div><label className="block text-sm font-medium text-gray-700 mb-1">Subject</label>
                  <select className="w-full px-3 py-2.5 border border-gray-300 rounded-lg text-sm" value={form.subjectId} onChange={(e) => setForm((p) => ({ ...p, subjectId: e.target.value }))} disabled={!form.classId}>
                    <option value="">— Optional —</option>
                    {subjects.map((s) => (<option key={s.id} value={s.id}>{s.name}</option>))}
                  </select>
                </div>
              </div>
              <div><label className="block text-sm font-medium text-gray-700 mb-1">Title *</label><input type="text" className="w-full px-3 py-2.5 border border-gray-300 rounded-lg text-sm focus:ring-2 focus:ring-indigo-500" value={form.title} onChange={(e) => setForm((p) => ({ ...p, title: e.target.value }))} /></div>
              <div><label className="block text-sm font-medium text-gray-700 mb-1">Description</label><textarea className="w-full px-3 py-2.5 border border-gray-300 rounded-lg text-sm focus:ring-2 focus:ring-indigo-500" rows={3} value={form.description} onChange={(e) => setForm((p) => ({ ...p, description: e.target.value }))} /></div>
              <div><label className="block text-sm font-medium text-gray-700 mb-1">Due Date</label><input type="date" className="w-full px-3 py-2.5 border border-gray-300 rounded-lg text-sm focus:ring-2 focus:ring-indigo-500" value={form.dueDate} onChange={(e) => setForm((p) => ({ ...p, dueDate: e.target.value }))} /></div>
            </div>
            <div className="flex justify-end gap-3 mt-6">
              <button onClick={() => setShowCreate(false)} className="px-4 py-2 text-sm text-gray-600 bg-gray-100 rounded-lg hover:bg-gray-200">Cancel</button>
              <button onClick={handleCreate} disabled={submitting} className="px-4 py-2 text-sm text-white bg-indigo-600 rounded-lg hover:bg-indigo-700 disabled:opacity-50">{submitting ? "Creating..." : "Create"}</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
