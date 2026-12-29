import React, { useState, useEffect, useCallback } from "react";
import axios from "axios";
import { API_BASE_URL } from "../../config/api";
import { MonitorPlay, Plus, X, CheckCircle, XCircle, ChevronDown, ChevronUp, MessageCircle } from "lucide-react";

interface Lecture { id: string; title: string; type: string; mediaUrl: string | null; scheduledAt: string | null; drmEnabled: boolean; }
interface Course { id: string; title: string; accessMode: string; isPublished: boolean; lectures: Lecture[]; }
interface Doubt { id: string; question: string; answer: string | null; status: string; studentId: string; }
interface Toast { id: number; type: "success" | "error"; message: string; }
const API_BASE = API_BASE_URL;
const getAuthHeaders = () => ({ headers: { Authorization: `Bearer ${localStorage.getItem("token")}` } });
const LECTURE_TYPES = ["LIVE", "VOD", "DPP", "PDF_NOTE"];

const LmsPage: React.FC = () => {
  const [courses, setCourses] = useState<Course[]>([]);
  const [loading, setLoading] = useState(true);
  const [courseModalOpen, setCourseModalOpen] = useState(false);
  const [courseForm, setCourseForm] = useState({ title: "", accessMode: "HYBRID" });
  const [expanded, setExpanded] = useState<string | null>(null);
  const [lectureForm, setLectureForm] = useState({ title: "", type: "VOD", mediaUrl: "" });
  const [doubtsFor, setDoubtsFor] = useState<Lecture | null>(null);
  const [doubts, setDoubts] = useState<Doubt[]>([]);
  const [answerDrafts, setAnswerDrafts] = useState<Record<string, string>>({});
  const [toasts, setToasts] = useState<Toast[]>([]);
  const toastIdRef = React.useRef(0);
  const showToast = useCallback((type: "success" | "error", message: string) => {
    const id = ++toastIdRef.current;
    setToasts((p) => [...p, { id, type, message }]);
    setTimeout(() => setToasts((p) => p.filter((t) => t.id !== id)), 4000);
  }, []);

  const fetchCourses = useCallback(async () => {
    try {
      const res = await axios.get(`${API_BASE}/api/lms/courses`, getAuthHeaders());
      if (res.data.success) setCourses(res.data.data || []);
    } catch { showToast("error", "Failed to load courses."); }
  }, [showToast]);

  useEffect(() => { (async () => { setLoading(true); await fetchCourses(); setLoading(false); })(); }, [fetchCourses]);

  const submitCourse = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!courseForm.title.trim()) { showToast("error", "Title is required."); return; }
    try {
      const res = await axios.post(`${API_BASE}/api/lms/courses`, courseForm, getAuthHeaders());
      if (res.data.success) { showToast("success", "Course created."); await fetchCourses(); setCourseModalOpen(false); setCourseForm({ title: "", accessMode: "HYBRID" }); }
    } catch (err: any) { showToast("error", err?.response?.data?.message || "Failed to create course."); }
  };

  const addLecture = async (courseId: string) => {
    if (!lectureForm.title.trim()) { showToast("error", "Lecture title is required."); return; }
    try {
      const res = await axios.post(`${API_BASE}/api/lms/courses/${courseId}/lectures`, lectureForm, getAuthHeaders());
      if (res.data.success) { showToast("success", "Lecture added."); setLectureForm({ title: "", type: "VOD", mediaUrl: "" }); await fetchCourses(); }
    } catch (err: any) { showToast("error", err?.response?.data?.message || "Failed to add lecture."); }
  };

  const openDoubts = async (lecture: Lecture) => {
    setDoubtsFor(lecture);
    try {
      const res = await axios.get(`${API_BASE}/api/lms/doubts`, { ...getAuthHeaders(), params: { lectureId: lecture.id } });
      if (res.data.success) setDoubts(res.data.data || []);
    } catch { showToast("error", "Failed to load doubts."); }
  };

  const submitAnswer = async (doubtId: string) => {
    const answer = answerDrafts[doubtId];
    if (!answer?.trim()) { showToast("error", "Enter an answer."); return; }
    try {
      const res = await axios.put(`${API_BASE}/api/lms/doubts/${doubtId}/answer`, { answer }, getAuthHeaders());
      if (res.data.success) { showToast("success", "Doubt answered."); if (doubtsFor) await openDoubts(doubtsFor); }
    } catch (err: any) { showToast("error", err?.response?.data?.message || "Failed to answer."); }
  };

  if (loading) return <div className="p-6 text-sm text-gray-500">Loading LMS…</div>;

  return (
    <div className="p-6 max-w-7xl mx-auto space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold text-gray-900 flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-primary-100 flex items-center justify-center"><MonitorPlay className="w-5 h-5 text-primary-600" /></div>
          LMS — Live, VOD & Hybrid
        </h1>
        <button onClick={() => setCourseModalOpen(true)} className="inline-flex items-center gap-2 px-5 py-2.5 bg-primary-600 text-white text-sm font-medium rounded-xl hover:bg-primary-700"><Plus className="w-4 h-4" /> New Course</button>
      </div>

      <div className="fixed bottom-6 right-6 z-[60] flex flex-col gap-2">
        {toasts.map((t) => (
          <div key={t.id} className={`flex items-center gap-3 px-4 py-3 rounded-xl shadow-lg text-sm font-medium ${t.type === "success" ? "bg-emerald-50 text-emerald-800 border border-emerald-200" : "bg-red-50 text-red-800 border border-red-200"}`}>
            {t.type === "success" ? <CheckCircle className="w-4 h-4 text-emerald-500" /> : <XCircle className="w-4 h-4 text-red-500" />}<span>{t.message}</span>
          </div>
        ))}
      </div>

      <div className="space-y-3">
        {courses.length === 0 && <div className="bg-white rounded-2xl border border-gray-100 p-12 text-center text-sm text-gray-500">No courses created yet.</div>}
        {courses.map((c) => (
          <div key={c.id} className="bg-white rounded-2xl shadow-sm border border-gray-100 overflow-hidden">
            <div className="flex items-center justify-between px-5 py-4 cursor-pointer" onClick={() => setExpanded(expanded === c.id ? null : c.id)}>
              <div>
                <span className="font-semibold text-gray-800">{c.title}</span>
                <span className="ml-2 text-xs font-medium px-2 py-0.5 rounded-full bg-indigo-100 text-indigo-700">{c.accessMode}</span>
                <p className="text-xs text-gray-500 mt-1">{c.lectures?.length || 0} lecture(s)</p>
              </div>
              {expanded === c.id ? <ChevronUp className="w-4 h-4 text-gray-400" /> : <ChevronDown className="w-4 h-4 text-gray-400" />}
            </div>
            {expanded === c.id && (
              <div className="border-t border-gray-100 p-5 space-y-3">
                <div className="flex gap-2 flex-wrap">
                  <input value={lectureForm.title} onChange={(e) => setLectureForm({ ...lectureForm, title: e.target.value })} placeholder="Lecture title" className="flex-1 min-w-[160px] px-3 py-2 text-sm border border-gray-300 rounded-lg" />
                  <select value={lectureForm.type} onChange={(e) => setLectureForm({ ...lectureForm, type: e.target.value })} className="px-3 py-2 text-sm border border-gray-300 rounded-lg">
                    {LECTURE_TYPES.map((t) => <option key={t} value={t}>{t}</option>)}
                  </select>
                  <input value={lectureForm.mediaUrl} onChange={(e) => setLectureForm({ ...lectureForm, mediaUrl: e.target.value })} placeholder="Media URL" className="flex-1 min-w-[160px] px-3 py-2 text-sm border border-gray-300 rounded-lg" />
                  <button onClick={() => addLecture(c.id)} className="px-4 py-2 bg-primary-600 text-white text-sm rounded-lg hover:bg-primary-700">Add Lecture</button>
                </div>
                {c.lectures?.length ? (
                  <table className="w-full text-sm">
                    <thead><tr className="text-left text-gray-500 text-xs uppercase"><th className="py-1">Title</th><th className="py-1">Type</th><th className="py-1">DRM</th><th className="py-1"></th></tr></thead>
                    <tbody>
                      {c.lectures.map((l) => (
                        <tr key={l.id} className="border-t border-gray-50">
                          <td className="py-2 text-gray-700">{l.title}</td>
                          <td className="py-2 text-gray-500">{l.type}</td>
                          <td className="py-2 text-gray-500">{l.drmEnabled ? "On" : "Off"}</td>
                          <td className="py-2 text-right">
                            <button onClick={() => openDoubts(l)} className="inline-flex items-center gap-1 text-xs text-primary-600 hover:underline"><MessageCircle className="w-3.5 h-3.5" /> Doubts</button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                ) : <p className="text-xs text-gray-400">No lectures yet.</p>}
              </div>
            )}
          </div>
        ))}
      </div>

      {courseModalOpen && (
        <div className="fixed inset-0 bg-black/40 z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-xl w-full max-w-md">
            <div className="flex items-center justify-between px-6 py-4 border-b"><h3 className="text-lg font-semibold">New Course</h3>
              <button onClick={() => setCourseModalOpen(false)} className="text-gray-400 hover:text-gray-600"><X className="w-5 h-5" /></button></div>
            <form onSubmit={submitCourse} className="p-6 space-y-4">
              <div><label className="block text-sm font-medium text-gray-700 mb-1.5">Title *</label>
                <input value={courseForm.title} onChange={(e) => setCourseForm({ ...courseForm, title: e.target.value })} className="w-full px-3 py-2.5 text-sm border border-gray-300 rounded-xl outline-none focus:ring-2 focus:ring-primary-500" autoFocus /></div>
              <div><label className="block text-sm font-medium text-gray-700 mb-1.5">Access Mode</label>
                <select value={courseForm.accessMode} onChange={(e) => setCourseForm({ ...courseForm, accessMode: e.target.value })} className="w-full px-3 py-2.5 text-sm border border-gray-300 rounded-xl outline-none focus:ring-2 focus:ring-primary-500">
                  <option value="LIVE">Live</option><option value="RECORDED">Recorded</option><option value="HYBRID">Hybrid</option>
                </select></div>
              <div className="flex items-center justify-end gap-3 pt-2">
                <button type="button" onClick={() => setCourseModalOpen(false)} className="px-4 py-2.5 text-sm font-medium text-gray-600 hover:bg-gray-50 rounded-xl">Cancel</button>
                <button type="submit" className="px-5 py-2.5 bg-primary-600 text-white text-sm font-medium rounded-xl hover:bg-primary-700">Create</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {doubtsFor && (
        <div className="fixed inset-0 bg-black/40 z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-xl w-full max-w-lg max-h-[80vh] overflow-y-auto">
            <div className="flex items-center justify-between px-6 py-4 border-b"><h3 className="text-lg font-semibold">Doubts — {doubtsFor.title}</h3>
              <button onClick={() => setDoubtsFor(null)} className="text-gray-400 hover:text-gray-600"><X className="w-5 h-5" /></button></div>
            <div className="p-6 space-y-4">
              {doubts.length === 0 && <p className="text-sm text-gray-500">No doubts raised for this lecture yet.</p>}
              {doubts.map((d) => (
                <div key={d.id} className="border border-gray-100 rounded-xl p-3">
                  <p className="text-sm font-medium text-gray-800">{d.question}</p>
                  <p className="text-xs text-gray-400 mt-0.5">Student: {d.studentId} · {d.status}</p>
                  {d.answer ? (
                    <p className="text-sm text-emerald-700 bg-emerald-50 rounded-lg p-2 mt-2">{d.answer}</p>
                  ) : (
                    <div className="flex gap-2 mt-2">
                      <input value={answerDrafts[d.id] || ""} onChange={(e) => setAnswerDrafts({ ...answerDrafts, [d.id]: e.target.value })} placeholder="Type an answer…" className="flex-1 px-3 py-1.5 text-sm border border-gray-300 rounded-lg" />
                      <button onClick={() => submitAnswer(d.id)} className="px-3 py-1.5 bg-primary-600 text-white text-xs rounded-lg hover:bg-primary-700">Answer</button>
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default LmsPage;
