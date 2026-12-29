import React, { useState, useEffect, useCallback } from "react";
import axios from "axios";
import { API_BASE_URL } from "../../config/api";
import { BookMarked, Plus, X, CheckCircle, XCircle, ChevronDown, ChevronUp } from "lucide-react";

interface ProgramRow { id: string; code: string; name: string; degreeLevel: string; totalSemesters: number; totalCredits: number; }
interface CourseRow { id: string; courseCode: string; title: string; category: string; credits: number; semesterNo: number; }
interface Toast { id: number; type: "success" | "error"; message: string; }
const API_BASE = API_BASE_URL;
const getAuthHeaders = () => ({ headers: { Authorization: `Bearer ${localStorage.getItem("token")}` } });
const DEGREE_LEVELS = ["UG", "PG", "DIPLOMA", "CERT"];
const CATEGORIES = ["CORE", "MAJOR", "MINOR", "OPEN_ELECTIVE", "LAB"];
const CATEGORY_COLORS: Record<string, string> = { CORE: "bg-blue-100 text-blue-700", MAJOR: "bg-indigo-100 text-indigo-700", MINOR: "bg-purple-100 text-purple-700", OPEN_ELECTIVE: "bg-amber-100 text-amber-700", LAB: "bg-emerald-100 text-emerald-700" };

const CbcsCurriculumPage: React.FC = () => {
  const [programs, setPrograms] = useState<ProgramRow[]>([]);
  const [courses, setCourses] = useState<Record<string, CourseRow[]>>({});
  const [loading, setLoading] = useState(true);
  const [expanded, setExpanded] = useState<string | null>(null);
  const [programModalOpen, setProgramModalOpen] = useState(false);
  const [programForm, setProgramForm] = useState({ code: "", name: "", degreeLevel: "UG", totalSemesters: "8", totalCredits: "160", departmentId: "" });
  const [courseModalFor, setCourseModalFor] = useState<string | null>(null);
  const [courseForm, setCourseForm] = useState({ courseCode: "", title: "", category: "CORE", credits: "4", semesterNo: "1" });
  const [toasts, setToasts] = useState<Toast[]>([]);
  const toastIdRef = React.useRef(0);
  const showToast = useCallback((type: "success" | "error", message: string) => {
    const id = ++toastIdRef.current;
    setToasts((p) => [...p, { id, type, message }]);
    setTimeout(() => setToasts((p) => p.filter((t) => t.id !== id)), 4000);
  }, []);

  const fetchPrograms = useCallback(async () => {
    try { const res = await axios.get(`${API_BASE}/api/curriculum/programs`, getAuthHeaders()); if (res.data.success) setPrograms(res.data.data || []); }
    catch { showToast("error", "Failed to load programs."); }
  }, [showToast]);

  useEffect(() => { (async () => { setLoading(true); await fetchPrograms(); setLoading(false); })(); }, [fetchPrograms]);

  const submitProgram = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!programForm.code.trim() || !programForm.name.trim()) { showToast("error", "Code and name are required."); return; }
    try {
      const res = await axios.post(`${API_BASE}/api/curriculum/programs`, programForm, getAuthHeaders());
      if (res.data.success) { showToast("success", "Program created."); await fetchPrograms(); setProgramModalOpen(false); }
    } catch (err: any) { showToast("error", err?.response?.data?.message || "Failed to create program."); }
  };

  const toggleExpand = async (programId: string) => {
    if (expanded === programId) { setExpanded(null); return; }
    setExpanded(programId);
    if (!courses[programId]) {
      try {
        const res = await axios.get(`${API_BASE}/api/curriculum/programs/${programId}/courses`, getAuthHeaders());
        if (res.data.success) setCourses({ ...courses, [programId]: res.data.data || [] });
      } catch { showToast("error", "Failed to load courses."); }
    }
  };

  const submitCourse = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!courseModalFor) return;
    if (!courseForm.courseCode.trim() || !courseForm.title.trim()) { showToast("error", "Course code and title are required."); return; }
    try {
      const res = await axios.post(`${API_BASE}/api/curriculum/programs/${courseModalFor}/courses`, courseForm, getAuthHeaders());
      if (res.data.success) {
        showToast("success", "Course added.");
        const refreshed = await axios.get(`${API_BASE}/api/curriculum/programs/${courseModalFor}/courses`, getAuthHeaders());
        if (refreshed.data.success) setCourses({ ...courses, [courseModalFor]: refreshed.data.data || [] });
        setCourseModalFor(null);
      }
    } catch (err: any) { showToast("error", err?.response?.data?.message || "Failed to add course."); }
  };

  if (loading) return <div className="p-6 text-sm text-gray-500">Loading curriculum…</div>;

  return (
    <div className="p-6 max-w-7xl mx-auto space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold text-gray-900 flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-primary-100 flex items-center justify-center"><BookMarked className="w-5 h-5 text-primary-600" /></div>
          CBCS & NEP Curriculum
        </h1>
        <button onClick={() => setProgramModalOpen(true)} className="inline-flex items-center gap-2 px-5 py-2.5 bg-primary-600 text-white text-sm font-medium rounded-xl hover:bg-primary-700"><Plus className="w-4 h-4" /> New Program</button>
      </div>

      <div className="fixed bottom-6 right-6 z-[60] flex flex-col gap-2">
        {toasts.map((t) => (
          <div key={t.id} className={`flex items-center gap-3 px-4 py-3 rounded-xl shadow-lg text-sm font-medium ${t.type === "success" ? "bg-emerald-50 text-emerald-800 border border-emerald-200" : "bg-red-50 text-red-800 border border-red-200"}`}>
            {t.type === "success" ? <CheckCircle className="w-4 h-4 text-emerald-500" /> : <XCircle className="w-4 h-4 text-red-500" />}<span>{t.message}</span>
          </div>
        ))}
      </div>

      <div className="space-y-3">
        {programs.length === 0 && <div className="bg-white rounded-2xl border border-gray-100 p-12 text-center text-sm text-gray-500">No programs created yet.</div>}
        {programs.map((p) => (
          <div key={p.id} className="bg-white rounded-2xl shadow-sm border border-gray-100 overflow-hidden">
            <div className="flex items-center justify-between px-5 py-4 cursor-pointer" onClick={() => toggleExpand(p.id)}>
              <div>
                <span className="font-semibold text-gray-800">{p.name}</span>
                <span className="ml-2 text-xs font-medium px-2 py-0.5 rounded-full bg-indigo-100 text-indigo-700">{p.code}</span>
                <p className="text-xs text-gray-500 mt-1">{p.degreeLevel} · {p.totalSemesters} semesters · {p.totalCredits} total credits</p>
              </div>
              {expanded === p.id ? <ChevronUp className="w-4 h-4 text-gray-400" /> : <ChevronDown className="w-4 h-4 text-gray-400" />}
            </div>
            {expanded === p.id && (
              <div className="border-t border-gray-100 p-5 space-y-3">
                <button onClick={() => setCourseModalFor(p.id)} className="text-sm text-primary-600 hover:underline">+ Add Course</button>
                {!courses[p.id]?.length ? (
                  <p className="text-xs text-gray-400">No courses added yet.</p>
                ) : (
                  <table className="w-full text-sm">
                    <thead><tr className="text-left text-gray-500 text-xs uppercase"><th className="py-1">Sem</th><th className="py-1">Code</th><th className="py-1">Title</th><th className="py-1">Category</th><th className="py-1">Credits</th></tr></thead>
                    <tbody>
                      {courses[p.id].map((c) => (
                        <tr key={c.id} className="border-t border-gray-50">
                          <td className="py-2">{c.semesterNo}</td>
                          <td className="py-2 text-gray-700">{c.courseCode}</td>
                          <td className="py-2 text-gray-700">{c.title}</td>
                          <td className="py-2"><span className={`text-xs font-medium px-2 py-0.5 rounded-full ${CATEGORY_COLORS[c.category]}`}>{c.category}</span></td>
                          <td className="py-2 text-gray-500">{c.credits}</td>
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

      {programModalOpen && (
        <div className="fixed inset-0 bg-black/40 z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-xl w-full max-w-md">
            <div className="flex items-center justify-between px-6 py-4 border-b"><h3 className="text-lg font-semibold">New Program</h3>
              <button onClick={() => setProgramModalOpen(false)} className="text-gray-400 hover:text-gray-600"><X className="w-5 h-5" /></button></div>
            <form onSubmit={submitProgram} className="p-6 space-y-4">
              <div className="grid grid-cols-2 gap-3">
                <input value={programForm.code} onChange={(e) => setProgramForm({ ...programForm, code: e.target.value })} placeholder="Code (e.g. BTECH-CSE)" className="px-3 py-2.5 text-sm border border-gray-300 rounded-xl" autoFocus />
                <select value={programForm.degreeLevel} onChange={(e) => setProgramForm({ ...programForm, degreeLevel: e.target.value })} className="px-3 py-2.5 text-sm border border-gray-300 rounded-xl">
                  {DEGREE_LEVELS.map((d) => <option key={d} value={d}>{d}</option>)}
                </select>
              </div>
              <input value={programForm.name} onChange={(e) => setProgramForm({ ...programForm, name: e.target.value })} placeholder="Program name" className="w-full px-3 py-2.5 text-sm border border-gray-300 rounded-xl" />
              <input value={programForm.departmentId} onChange={(e) => setProgramForm({ ...programForm, departmentId: e.target.value })} placeholder="Department ID (optional)" className="w-full px-3 py-2.5 text-sm border border-gray-300 rounded-xl" />
              <div className="grid grid-cols-2 gap-3">
                <input type="number" value={programForm.totalSemesters} onChange={(e) => setProgramForm({ ...programForm, totalSemesters: e.target.value })} placeholder="Total Semesters" className="px-3 py-2.5 text-sm border border-gray-300 rounded-xl" />
                <input type="number" value={programForm.totalCredits} onChange={(e) => setProgramForm({ ...programForm, totalCredits: e.target.value })} placeholder="Total Credits" className="px-3 py-2.5 text-sm border border-gray-300 rounded-xl" />
              </div>
              <div className="flex items-center justify-end gap-3 pt-2">
                <button type="button" onClick={() => setProgramModalOpen(false)} className="px-4 py-2.5 text-sm font-medium text-gray-600 hover:bg-gray-50 rounded-xl">Cancel</button>
                <button type="submit" className="px-5 py-2.5 bg-primary-600 text-white text-sm font-medium rounded-xl hover:bg-primary-700">Create</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {courseModalFor && (
        <div className="fixed inset-0 bg-black/40 z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-xl w-full max-w-md">
            <div className="flex items-center justify-between px-6 py-4 border-b"><h3 className="text-lg font-semibold">Add Course</h3>
              <button onClick={() => setCourseModalFor(null)} className="text-gray-400 hover:text-gray-600"><X className="w-5 h-5" /></button></div>
            <form onSubmit={submitCourse} className="p-6 space-y-4">
              <div className="grid grid-cols-2 gap-3">
                <input value={courseForm.courseCode} onChange={(e) => setCourseForm({ ...courseForm, courseCode: e.target.value })} placeholder="Course code (e.g. CS301)" className="px-3 py-2.5 text-sm border border-gray-300 rounded-xl" autoFocus />
                <input type="number" value={courseForm.semesterNo} onChange={(e) => setCourseForm({ ...courseForm, semesterNo: e.target.value })} placeholder="Semester" className="px-3 py-2.5 text-sm border border-gray-300 rounded-xl" />
              </div>
              <input value={courseForm.title} onChange={(e) => setCourseForm({ ...courseForm, title: e.target.value })} placeholder="Course title" className="w-full px-3 py-2.5 text-sm border border-gray-300 rounded-xl" />
              <div className="grid grid-cols-2 gap-3">
                <select value={courseForm.category} onChange={(e) => setCourseForm({ ...courseForm, category: e.target.value })} className="px-3 py-2.5 text-sm border border-gray-300 rounded-xl">
                  {CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
                </select>
                <input type="number" value={courseForm.credits} onChange={(e) => setCourseForm({ ...courseForm, credits: e.target.value })} placeholder="Credits" className="px-3 py-2.5 text-sm border border-gray-300 rounded-xl" />
              </div>
              <div className="flex items-center justify-end gap-3 pt-2">
                <button type="button" onClick={() => setCourseModalFor(null)} className="px-4 py-2.5 text-sm font-medium text-gray-600 hover:bg-gray-50 rounded-xl">Cancel</button>
                <button type="submit" className="px-5 py-2.5 bg-primary-600 text-white text-sm font-medium rounded-xl hover:bg-primary-700">Add</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

export default CbcsCurriculumPage;
