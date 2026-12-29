import React, { useState, useEffect, useCallback } from "react";
import axios from "axios";
import { API_BASE_URL } from "../../config/api";
import { FileCheck2, Plus, X, CheckCircle, XCircle, ChevronDown, ChevronUp, BarChart3, PlayCircle } from "lucide-react";
import { useNavigate } from "react-router-dom";

interface Exam { id: string; title: string; mode: string; durationMin: number; totalMarks: number; negativeMarks: number; isPublished: boolean; }
interface Question { id: string; subject: string; chapter: string; difficulty: string; questionType: string; stemLatex: string; correctAnswer: string; marks: number; }
interface Analytics { examTitle: string; totalCandidates: number; avgScore: number; ranked: { studentId: string; score: number; rank: number; percentile: number }[]; weakTopics: { topic: string; attempted: number; accuracyPct: number }[]; }
interface Toast { id: number; type: "success" | "error"; message: string; }
const API_BASE = API_BASE_URL;
const getAuthHeaders = () => ({ headers: { Authorization: `Bearer ${localStorage.getItem("token")}` } });

const CbtOmrPage: React.FC = () => {
  const navigate = useNavigate();
  const [exams, setExams] = useState<Exam[]>([]);
  const [questions, setQuestions] = useState<Question[]>([]);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState<"exams" | "questions">("exams");
  const [examModalOpen, setExamModalOpen] = useState(false);
  const [examForm, setExamForm] = useState({ title: "", mode: "CBT_ONLINE", durationMin: "60", totalMarks: "100", negativeMarks: "1" });
  const [questionModalOpen, setQuestionModalOpen] = useState(false);
  const [questionForm, setQuestionForm] = useState({ subject: "", chapter: "", difficulty: "MEDIUM", questionType: "MCQ_SINGLE", stemLatex: "", correctAnswer: "", marks: "4", negMarks: "1" });
  const [expanded, setExpanded] = useState<string | null>(null);
  const [linkQuestionId, setLinkQuestionId] = useState("");
  const [omrFor, setOmrFor] = useState<Exam | null>(null);
  const [omrStudentId, setOmrStudentId] = useState("");
  const [omrRoll, setOmrRoll] = useState("");
  const [omrAnswersRaw, setOmrAnswersRaw] = useState("");
  const [analyticsFor, setAnalyticsFor] = useState<Analytics | null>(null);
  const [toasts, setToasts] = useState<Toast[]>([]);
  const toastIdRef = React.useRef(0);
  const showToast = useCallback((type: "success" | "error", message: string) => {
    const id = ++toastIdRef.current;
    setToasts((p) => [...p, { id, type, message }]);
    setTimeout(() => setToasts((p) => p.filter((t) => t.id !== id)), 4000);
  }, []);

  const fetchExams = useCallback(async () => {
    try { const res = await axios.get(`${API_BASE}/api/cbt/exams`, getAuthHeaders()); if (res.data.success) setExams(res.data.data || []); }
    catch { showToast("error", "Failed to load exams."); }
  }, [showToast]);

  const fetchQuestions = useCallback(async () => {
    try { const res = await axios.get(`${API_BASE}/api/cbt/questions`, getAuthHeaders()); if (res.data.success) setQuestions(res.data.data || []); }
    catch { showToast("error", "Failed to load question bank."); }
  }, [showToast]);

  useEffect(() => { (async () => { setLoading(true); await Promise.all([fetchExams(), fetchQuestions()]); setLoading(false); })(); }, [fetchExams, fetchQuestions]);

  const submitExam = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!examForm.title.trim()) { showToast("error", "Title is required."); return; }
    try {
      const res = await axios.post(`${API_BASE}/api/cbt/exams`, examForm, getAuthHeaders());
      if (res.data.success) { showToast("success", "Exam created."); await fetchExams(); setExamModalOpen(false); }
    } catch (err: any) { showToast("error", err?.response?.data?.message || "Failed to create exam."); }
  };

  const submitQuestion = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!questionForm.subject.trim() || !questionForm.chapter.trim() || !questionForm.stemLatex.trim() || !questionForm.correctAnswer.trim()) {
      showToast("error", "Subject, chapter, question text and correct answer are required."); return;
    }
    try {
      const res = await axios.post(`${API_BASE}/api/cbt/questions`, questionForm, getAuthHeaders());
      if (res.data.success) { showToast("success", "Question added to bank."); await fetchQuestions(); setQuestionModalOpen(false); }
    } catch (err: any) { showToast("error", err?.response?.data?.message || "Failed to add question."); }
  };

  const linkQuestion = async (examId: string) => {
    if (!linkQuestionId) { showToast("error", "Select a question first."); return; }
    try {
      const res = await axios.post(`${API_BASE}/api/cbt/exams/${examId}/questions`, { questionId: linkQuestionId }, getAuthHeaders());
      if (res.data.success) { showToast("success", "Question linked to exam."); setLinkQuestionId(""); }
    } catch (err: any) { showToast("error", err?.response?.data?.message || "Failed to link question."); }
  };

  const submitOmr = async () => {
    if (!omrFor || !omrStudentId.trim() || !omrAnswersRaw.trim()) { showToast("error", "Student ID and answers are required."); return; }
    let scannedAnswers: Record<string, string>;
    try { scannedAnswers = JSON.parse(omrAnswersRaw); } catch { showToast("error", 'Answers must be JSON like {"questionId": "A"}'); return; }
    try {
      const res = await axios.post(`${API_BASE}/api/cbt/omr/scan`, { examId: omrFor.id, studentId: omrStudentId.trim(), rollNumber: omrRoll.trim() || undefined, scannedAnswers }, getAuthHeaders());
      if (res.data.success) { showToast("success", `Scored: ${res.data.data.totalScore}`); setOmrFor(null); setOmrStudentId(""); setOmrRoll(""); setOmrAnswersRaw(""); }
    } catch (err: any) { showToast("error", err?.response?.data?.message || "Failed to record OMR result."); }
  };

  const openAnalytics = async (examId: string) => {
    try {
      const res = await axios.get(`${API_BASE}/api/cbt/exams/${examId}/analytics`, getAuthHeaders());
      if (res.data.success) setAnalyticsFor(res.data.data);
    } catch (err: any) { showToast("error", err?.response?.data?.message || "Failed to load analytics."); }
  };

  if (loading) return <div className="p-6 text-sm text-gray-500">Loading CBT/OMR…</div>;

  return (
    <div className="p-6 max-w-7xl mx-auto space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold text-gray-900 flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-primary-100 flex items-center justify-center"><FileCheck2 className="w-5 h-5 text-primary-600" /></div>
          CBT & OMR Test Engine
        </h1>
        <div className="flex gap-2">
          <button onClick={() => setTab(tab === "exams" ? "questions" : "exams")} className="px-4 py-2 text-sm font-medium border border-gray-300 rounded-xl hover:bg-gray-50">
            {tab === "exams" ? "Question Bank" : "Exams"}
          </button>
          <button onClick={() => (tab === "exams" ? setExamModalOpen(true) : setQuestionModalOpen(true))} className="inline-flex items-center gap-2 px-5 py-2.5 bg-primary-600 text-white text-sm font-medium rounded-xl hover:bg-primary-700">
            <Plus className="w-4 h-4" /> {tab === "exams" ? "New Exam" : "New Question"}
          </button>
        </div>
      </div>

      <div className="fixed bottom-6 right-6 z-[60] flex flex-col gap-2">
        {toasts.map((t) => (
          <div key={t.id} className={`flex items-center gap-3 px-4 py-3 rounded-xl shadow-lg text-sm font-medium ${t.type === "success" ? "bg-emerald-50 text-emerald-800 border border-emerald-200" : "bg-red-50 text-red-800 border border-red-200"}`}>
            {t.type === "success" ? <CheckCircle className="w-4 h-4 text-emerald-500" /> : <XCircle className="w-4 h-4 text-red-500" />}<span>{t.message}</span>
          </div>
        ))}
      </div>

      {tab === "exams" ? (
        <div className="space-y-3">
          {exams.length === 0 && <div className="bg-white rounded-2xl border border-gray-100 p-12 text-center text-sm text-gray-500">No exams created yet.</div>}
          {exams.map((ex) => (
            <div key={ex.id} className="bg-white rounded-2xl shadow-sm border border-gray-100 overflow-hidden">
              <div className="flex items-center justify-between px-5 py-4 cursor-pointer" onClick={() => setExpanded(expanded === ex.id ? null : ex.id)}>
                <div>
                  <span className="font-semibold text-gray-800">{ex.title}</span>
                  <span className="ml-2 text-xs font-medium px-2 py-0.5 rounded-full bg-indigo-100 text-indigo-700">{ex.mode}</span>
                  <p className="text-xs text-gray-500 mt-1">{ex.durationMin} min · {ex.totalMarks} marks · -{ex.negativeMarks} negative</p>
                </div>
                <div className="flex items-center gap-2">
                  {ex.mode === "CBT_ONLINE" && (
                    <button onClick={(e) => { e.stopPropagation(); navigate(`/cbt-omr/take/${ex.id}`); }} className="inline-flex items-center gap-1 text-xs text-emerald-600 hover:underline"><PlayCircle className="w-3.5 h-3.5" /> Take/Preview</button>
                  )}
                  <button onClick={(e) => { e.stopPropagation(); openAnalytics(ex.id); }} className="inline-flex items-center gap-1 text-xs text-primary-600 hover:underline"><BarChart3 className="w-3.5 h-3.5" /> Analytics</button>
                  {expanded === ex.id ? <ChevronUp className="w-4 h-4 text-gray-400" /> : <ChevronDown className="w-4 h-4 text-gray-400" />}
                </div>
              </div>
              {expanded === ex.id && (
                <div className="border-t border-gray-100 p-5 space-y-3">
                  <div className="flex gap-2">
                    <select value={linkQuestionId} onChange={(e) => setLinkQuestionId(e.target.value)} className="flex-1 px-3 py-2 text-sm border border-gray-300 rounded-lg">
                      <option value="">Select a question to link…</option>
                      {questions.map((q) => <option key={q.id} value={q.id}>{q.subject} / {q.chapter} — {q.stemLatex.slice(0, 40)}</option>)}
                    </select>
                    <button onClick={() => linkQuestion(ex.id)} className="px-4 py-2 bg-primary-600 text-white text-sm rounded-lg hover:bg-primary-700">Link</button>
                  </div>
                  {ex.mode === "OMR_OFFLINE" && (
                    <button onClick={() => setOmrFor(ex)} className="text-sm text-primary-600 hover:underline">+ Record a scanned OMR answer sheet</button>
                  )}
                </div>
              )}
            </div>
          ))}
        </div>
      ) : (
        <div className="bg-white rounded-2xl shadow-sm border border-gray-100 overflow-hidden">
          {questions.length === 0 ? (
            <div className="p-12 text-center text-sm text-gray-500">No questions in the bank yet.</div>
          ) : (
            <table className="w-full text-sm">
              <thead><tr className="bg-gray-50 border-b text-left text-gray-500 text-xs uppercase">
                <th className="px-5 py-3">Subject / Chapter</th><th className="px-5 py-3">Question</th><th className="px-5 py-3">Difficulty</th><th className="px-5 py-3">Marks</th>
              </tr></thead>
              <tbody className="divide-y divide-gray-50">
                {questions.map((q) => (
                  <tr key={q.id} className="hover:bg-gray-50/60">
                    <td className="px-5 py-3.5 text-gray-700">{q.subject} / {q.chapter}</td>
                    <td className="px-5 py-3.5 text-gray-800 max-w-md truncate">{q.stemLatex}</td>
                    <td className="px-5 py-3.5 text-gray-500">{q.difficulty}</td>
                    <td className="px-5 py-3.5 text-gray-500">+{q.marks}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      )}

      {examModalOpen && (
        <div className="fixed inset-0 bg-black/40 z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-xl w-full max-w-md">
            <div className="flex items-center justify-between px-6 py-4 border-b"><h3 className="text-lg font-semibold">New Exam</h3>
              <button onClick={() => setExamModalOpen(false)} className="text-gray-400 hover:text-gray-600"><X className="w-5 h-5" /></button></div>
            <form onSubmit={submitExam} className="p-6 space-y-4">
              <input value={examForm.title} onChange={(e) => setExamForm({ ...examForm, title: e.target.value })} placeholder="Exam title" className="w-full px-3 py-2.5 text-sm border border-gray-300 rounded-xl" autoFocus />
              <select value={examForm.mode} onChange={(e) => setExamForm({ ...examForm, mode: e.target.value })} className="w-full px-3 py-2.5 text-sm border border-gray-300 rounded-xl">
                <option value="CBT_ONLINE">CBT Online</option><option value="OMR_OFFLINE">OMR Offline</option>
              </select>
              <div className="grid grid-cols-3 gap-3">
                <input type="number" value={examForm.durationMin} onChange={(e) => setExamForm({ ...examForm, durationMin: e.target.value })} placeholder="Duration (min)" className="px-3 py-2.5 text-sm border border-gray-300 rounded-xl" />
                <input type="number" value={examForm.totalMarks} onChange={(e) => setExamForm({ ...examForm, totalMarks: e.target.value })} placeholder="Total Marks" className="px-3 py-2.5 text-sm border border-gray-300 rounded-xl" />
                <input type="number" value={examForm.negativeMarks} onChange={(e) => setExamForm({ ...examForm, negativeMarks: e.target.value })} placeholder="Negative" className="px-3 py-2.5 text-sm border border-gray-300 rounded-xl" />
              </div>
              <div className="flex items-center justify-end gap-3 pt-2">
                <button type="button" onClick={() => setExamModalOpen(false)} className="px-4 py-2.5 text-sm font-medium text-gray-600 hover:bg-gray-50 rounded-xl">Cancel</button>
                <button type="submit" className="px-5 py-2.5 bg-primary-600 text-white text-sm font-medium rounded-xl hover:bg-primary-700">Create</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {questionModalOpen && (
        <div className="fixed inset-0 bg-black/40 z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-xl w-full max-w-lg max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between px-6 py-4 border-b"><h3 className="text-lg font-semibold">New Question</h3>
              <button onClick={() => setQuestionModalOpen(false)} className="text-gray-400 hover:text-gray-600"><X className="w-5 h-5" /></button></div>
            <form onSubmit={submitQuestion} className="p-6 space-y-4">
              <div className="grid grid-cols-2 gap-3">
                <input value={questionForm.subject} onChange={(e) => setQuestionForm({ ...questionForm, subject: e.target.value })} placeholder="Subject" className="px-3 py-2.5 text-sm border border-gray-300 rounded-xl" autoFocus />
                <input value={questionForm.chapter} onChange={(e) => setQuestionForm({ ...questionForm, chapter: e.target.value })} placeholder="Chapter" className="px-3 py-2.5 text-sm border border-gray-300 rounded-xl" />
              </div>
              <textarea value={questionForm.stemLatex} onChange={(e) => setQuestionForm({ ...questionForm, stemLatex: e.target.value })} rows={2} placeholder="Question text" className="w-full px-3 py-2.5 text-sm border border-gray-300 rounded-xl" />
              <div className="grid grid-cols-2 gap-3">
                <select value={questionForm.difficulty} onChange={(e) => setQuestionForm({ ...questionForm, difficulty: e.target.value })} className="px-3 py-2.5 text-sm border border-gray-300 rounded-xl">
                  <option value="EASY">Easy</option><option value="MEDIUM">Medium</option><option value="HARD">Hard</option>
                </select>
                <select value={questionForm.questionType} onChange={(e) => setQuestionForm({ ...questionForm, questionType: e.target.value })} className="px-3 py-2.5 text-sm border border-gray-300 rounded-xl">
                  <option value="MCQ_SINGLE">MCQ Single</option><option value="MCQ_MULTI">MCQ Multi</option><option value="NUMERICAL">Numerical</option>
                </select>
              </div>
              <input value={questionForm.correctAnswer} onChange={(e) => setQuestionForm({ ...questionForm, correctAnswer: e.target.value })} placeholder="Correct answer" className="w-full px-3 py-2.5 text-sm border border-gray-300 rounded-xl" />
              <div className="grid grid-cols-2 gap-3">
                <input type="number" value={questionForm.marks} onChange={(e) => setQuestionForm({ ...questionForm, marks: e.target.value })} placeholder="Marks" className="px-3 py-2.5 text-sm border border-gray-300 rounded-xl" />
                <input type="number" value={questionForm.negMarks} onChange={(e) => setQuestionForm({ ...questionForm, negMarks: e.target.value })} placeholder="Negative marks" className="px-3 py-2.5 text-sm border border-gray-300 rounded-xl" />
              </div>
              <div className="flex items-center justify-end gap-3 pt-2">
                <button type="button" onClick={() => setQuestionModalOpen(false)} className="px-4 py-2.5 text-sm font-medium text-gray-600 hover:bg-gray-50 rounded-xl">Cancel</button>
                <button type="submit" className="px-5 py-2.5 bg-primary-600 text-white text-sm font-medium rounded-xl hover:bg-primary-700">Add</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {omrFor && (
        <div className="fixed inset-0 bg-black/40 z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-xl w-full max-w-md">
            <div className="flex items-center justify-between px-6 py-4 border-b"><h3 className="text-lg font-semibold">Record OMR — {omrFor.title}</h3>
              <button onClick={() => setOmrFor(null)} className="text-gray-400 hover:text-gray-600"><X className="w-5 h-5" /></button></div>
            <div className="p-6 space-y-4">
              <input value={omrStudentId} onChange={(e) => setOmrStudentId(e.target.value)} placeholder="Student ID" className="w-full px-3 py-2.5 text-sm border border-gray-300 rounded-xl" />
              <input value={omrRoll} onChange={(e) => setOmrRoll(e.target.value)} placeholder="Roll Number (optional)" className="w-full px-3 py-2.5 text-sm border border-gray-300 rounded-xl" />
              <textarea value={omrAnswersRaw} onChange={(e) => setOmrAnswersRaw(e.target.value)} rows={3} placeholder='{"<questionId>": "A", "<questionId2>": "C"}' className="w-full px-3 py-2.5 text-sm border border-gray-300 rounded-xl font-mono" />
              <div className="flex items-center justify-end gap-3">
                <button onClick={() => setOmrFor(null)} className="px-4 py-2.5 text-sm font-medium text-gray-600 hover:bg-gray-50 rounded-xl">Cancel</button>
                <button onClick={submitOmr} className="px-5 py-2.5 bg-primary-600 text-white text-sm font-medium rounded-xl hover:bg-primary-700">Score & Save</button>
              </div>
            </div>
          </div>
        </div>
      )}

      {analyticsFor && (
        <div className="fixed inset-0 bg-black/40 z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-xl w-full max-w-lg max-h-[80vh] overflow-y-auto">
            <div className="flex items-center justify-between px-6 py-4 border-b"><h3 className="text-lg font-semibold">Analytics — {analyticsFor.examTitle}</h3>
              <button onClick={() => setAnalyticsFor(null)} className="text-gray-400 hover:text-gray-600"><X className="w-5 h-5" /></button></div>
            <div className="p-6 space-y-4">
              <p className="text-sm text-gray-600">{analyticsFor.totalCandidates} candidate(s) · Avg score {analyticsFor.avgScore}</p>
              <div>
                <p className="text-xs font-semibold text-gray-500 uppercase mb-1">Ranking</p>
                <table className="w-full text-sm">
                  <thead><tr className="text-left text-gray-500 text-xs"><th>Rank</th><th>Student</th><th>Score</th><th>Percentile</th></tr></thead>
                  <tbody>{analyticsFor.ranked.map((r) => (<tr key={r.studentId} className="border-t border-gray-50"><td className="py-1">{r.rank}</td><td className="py-1">{r.studentId}</td><td className="py-1">{r.score}</td><td className="py-1">{r.percentile}%</td></tr>))}</tbody>
                </table>
              </div>
              <div>
                <p className="text-xs font-semibold text-gray-500 uppercase mb-1">Weak Topics</p>
                {analyticsFor.weakTopics.map((w) => (
                  <div key={w.topic} className="flex items-center justify-between text-sm py-1 border-t border-gray-50">
                    <span>{w.topic}</span><span className={w.accuracyPct < 50 ? "text-red-600 font-medium" : "text-gray-500"}>{w.accuracyPct}% ({w.attempted} attempts)</span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default CbtOmrPage;
