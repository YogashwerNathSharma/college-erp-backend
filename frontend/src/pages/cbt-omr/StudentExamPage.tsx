import React, { useState, useEffect, useCallback, useRef } from "react";
import { useParams, useNavigate } from "react-router-dom";
import axios from "axios";
import { API_BASE_URL } from "../../config/api";
import { Clock, CheckCircle, XCircle, AlertTriangle, Loader2 } from "lucide-react";

interface TakeQuestion {
  id: string; sortOrder: number; subject: string; chapter: string;
  questionType: string; stemLatex: string; optionsJson: any; marks: number; negMarks: number;
}
interface ExamMeta { id: string; title: string; durationMin: number; totalMarks: number; negativeMarks: number; }
interface Toast { id: number; type: "success" | "error"; message: string; }
const API_BASE = API_BASE_URL;
const getAuthHeaders = () => ({ headers: { Authorization: `Bearer ${localStorage.getItem("token")}` } });

const StudentExamPage: React.FC = () => {
  const { examId } = useParams<{ examId: string }>();
  const navigate = useNavigate();
  const [exam, setExam] = useState<ExamMeta | null>(null);
  const [questions, setQuestions] = useState<TakeQuestion[]>([]);
  const [attemptId, setAttemptId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [starting, setStarting] = useState(false);
  const [current, setCurrent] = useState(0);
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [secondsLeft, setSecondsLeft] = useState<number | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [result, setResult] = useState<any>(null);
  const [toasts, setToasts] = useState<Toast[]>([]);
  const toastIdRef = useRef(0);
  const timerRef = useRef<any>(null);
  const showToast = useCallback((type: "success" | "error", message: string) => {
    const id = ++toastIdRef.current;
    setToasts((p) => [...p, { id, type, message }]);
    setTimeout(() => setToasts((p) => p.filter((t) => t.id !== id)), 4000);
  }, []);

  const fetchExam = useCallback(async () => {
    try {
      const res = await axios.get(`${API_BASE}/api/cbt/exams/${examId}/take`, getAuthHeaders());
      if (res.data.success) { setExam(res.data.data.exam); setQuestions(res.data.data.questions || []); }
    } catch (err: any) { showToast("error", err?.response?.data?.message || "Failed to load exam."); }
  }, [examId, showToast]);

  useEffect(() => { (async () => { setLoading(true); await fetchExam(); setLoading(false); })(); }, [fetchExam]);

  const startExam = async () => {
    setStarting(true);
    try {
      const res = await axios.post(`${API_BASE}/api/cbt/exams/${examId}/my-start`, {}, getAuthHeaders());
      if (res.data.success) {
        setAttemptId(res.data.data.id);
        const elapsedSec = res.data.data.startedAt ? Math.floor((Date.now() - new Date(res.data.data.startedAt).getTime()) / 1000) : 0;
        const totalSec = (exam?.durationMin || 0) * 60;
        setSecondsLeft(Math.max(0, totalSec - elapsedSec));
      }
    } catch (err: any) { showToast("error", err?.response?.data?.message || "Failed to start exam."); }
    finally { setStarting(false); }
  };

  const submitExam = useCallback(async () => {
    if (!attemptId || submitting) return;
    setSubmitting(true);
    try {
      const payload = Object.entries(answers).map(([questionId, selectedAnswer]) => ({ questionId, selectedAnswer }));
      const res = await axios.post(`${API_BASE}/api/cbt/attempts/${attemptId}/my-submit`, { answers: payload }, getAuthHeaders());
      if (res.data.success) { setResult(res.data.data); showToast("success", "Exam submitted."); }
    } catch (err: any) { showToast("error", err?.response?.data?.message || "Submit failed."); }
    finally { setSubmitting(false); }
  }, [attemptId, answers, submitting, showToast]);

  // Countdown timer — auto-submits when it hits zero.
  useEffect(() => {
    if (secondsLeft === null || result) return;
    if (secondsLeft <= 0) { submitExam(); return; }
    timerRef.current = setTimeout(() => setSecondsLeft((s) => (s !== null ? s - 1 : null)), 1000);
    return () => clearTimeout(timerRef.current);
  }, [secondsLeft, result, submitExam]);

  const formatTime = (s: number) => `${String(Math.floor(s / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`;

  if (loading) return <div className="p-6 text-sm text-gray-500">Loading exam…</div>;
  if (!exam) return <div className="p-6 text-sm text-red-600">Exam not found or not available for in-app attempts.</div>;

  if (result) {
    return (
      <div className="p-6 max-w-xl mx-auto">
        <div className="bg-white rounded-2xl shadow-sm border border-gray-100 p-8 text-center space-y-4">
          <CheckCircle className="w-12 h-12 text-emerald-500 mx-auto" />
          <h1 className="text-xl font-bold text-gray-900">Exam Submitted</h1>
          <p className="text-3xl font-bold text-primary-600">{result.totalScore} <span className="text-base text-gray-400 font-normal">/ {exam.totalMarks}</span></p>
          <div className="flex justify-center gap-6 text-sm text-gray-600">
            <span>✅ Correct: {result.correctCount}</span>
            <span>❌ Wrong: {result.wrongCount}</span>
            <span>⬜ Unattempted: {result.unattemptedCount}</span>
          </div>
          <button onClick={() => navigate(-1)} className="mt-4 px-5 py-2.5 bg-primary-600 text-white text-sm font-medium rounded-xl hover:bg-primary-700">Done</button>
        </div>
      </div>
    );
  }

  if (!attemptId) {
    return (
      <div className="p-6 max-w-xl mx-auto">
        <div className="bg-white rounded-2xl shadow-sm border border-gray-100 p-8 text-center space-y-4">
          <Clock className="w-12 h-12 text-primary-500 mx-auto" />
          <h1 className="text-xl font-bold text-gray-900">{exam.title}</h1>
          <p className="text-sm text-gray-500">{questions.length} questions · {exam.durationMin} minutes · {exam.totalMarks} marks · -{exam.negativeMarks} negative marking</p>
          <div className="flex items-start gap-2 text-left text-xs text-amber-700 bg-amber-50 rounded-xl p-3">
            <AlertTriangle className="w-4 h-4 flex-none mt-0.5" />
            <span>Once started, the timer cannot be paused. The exam auto-submits when time runs out.</span>
          </div>
          <button onClick={startExam} disabled={starting} className="px-6 py-2.5 bg-primary-600 text-white text-sm font-medium rounded-xl hover:bg-primary-700 disabled:opacity-50 inline-flex items-center gap-2">
            {starting && <Loader2 className="w-4 h-4 animate-spin" />} Start Exam
          </button>
        </div>
      </div>
    );
  }

  const q = questions[current];

  return (
    <div className="p-4 sm:p-6 max-w-3xl mx-auto space-y-4">
      <div className="flex items-center justify-between sticky top-0 bg-white/95 backdrop-blur z-10 py-2 border-b border-gray-100">
        <h1 className="text-base font-bold text-gray-900 truncate">{exam.title}</h1>
        <div className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-sm font-bold ${secondsLeft !== null && secondsLeft < 60 ? "bg-red-100 text-red-700" : "bg-primary-100 text-primary-700"}`}>
          <Clock className="w-4 h-4" /> {secondsLeft !== null ? formatTime(secondsLeft) : "--:--"}
        </div>
      </div>

      <div className="fixed bottom-6 right-6 z-[60] flex flex-col gap-2">
        {toasts.map((t) => (
          <div key={t.id} className={`flex items-center gap-3 px-4 py-3 rounded-xl shadow-lg text-sm font-medium ${t.type === "success" ? "bg-emerald-50 text-emerald-800 border border-emerald-200" : "bg-red-50 text-red-800 border border-red-200"}`}>
            {t.type === "success" ? <CheckCircle className="w-4 h-4 text-emerald-500" /> : <XCircle className="w-4 h-4 text-red-500" />}<span>{t.message}</span>
          </div>
        ))}
      </div>

      {/* Question palette */}
      <div className="flex flex-wrap gap-2">
        {questions.map((item, idx) => (
          <button key={item.id} onClick={() => setCurrent(idx)}
            className={`w-9 h-9 rounded-lg text-xs font-bold flex items-center justify-center border
              ${idx === current ? "border-primary-500 ring-2 ring-primary-200" : "border-gray-200"}
              ${answers[item.id] ? "bg-emerald-500 text-white" : "bg-white text-gray-600"}`}>
            {idx + 1}
          </button>
        ))}
      </div>

      {q && (
        <div className="bg-white rounded-2xl shadow-sm border border-gray-100 p-5 space-y-4">
          <div className="flex items-center justify-between text-xs text-gray-400">
            <span>{q.subject} / {q.chapter}</span>
            <span>+{q.marks} / -{q.negMarks}</span>
          </div>
          <p className="text-base text-gray-900 whitespace-pre-wrap">{q.stemLatex}</p>

          {q.questionType === "NUMERICAL" ? (
            <input value={answers[q.id] || ""} onChange={(e) => setAnswers({ ...answers, [q.id]: e.target.value })} placeholder="Enter numerical answer" className="w-full px-3 py-2.5 text-sm border border-gray-300 rounded-xl outline-none focus:ring-2 focus:ring-primary-500" />
          ) : (
            <div className="space-y-2">
              {(Array.isArray(q.optionsJson) ? q.optionsJson : []).map((opt: any, i: number) => {
                const value = typeof opt === "string" ? opt : opt.value || opt.label || String(opt);
                const label = typeof opt === "string" ? opt : opt.label || value;
                const selected = answers[q.id] === value;
                return (
                  <button key={i} onClick={() => setAnswers({ ...answers, [q.id]: value })}
                    className={`w-full text-left px-4 py-2.5 rounded-xl border text-sm transition ${selected ? "border-primary-500 bg-primary-50 text-primary-700 font-medium" : "border-gray-200 hover:border-gray-300"}`}>
                    {label}
                  </button>
                );
              })}
            </div>
          )}

          <div className="flex items-center justify-between pt-2">
            <button onClick={() => setCurrent(Math.max(0, current - 1))} disabled={current === 0} className="px-4 py-2 text-sm font-medium text-gray-600 border border-gray-300 rounded-xl disabled:opacity-40">Previous</button>
            {current < questions.length - 1 ? (
              <button onClick={() => setCurrent(current + 1)} className="px-5 py-2 bg-primary-600 text-white text-sm font-medium rounded-xl hover:bg-primary-700">Next</button>
            ) : (
              <button onClick={submitExam} disabled={submitting} className="px-5 py-2 bg-emerald-600 text-white text-sm font-medium rounded-xl hover:bg-emerald-700 disabled:opacity-50 inline-flex items-center gap-2">
                {submitting && <Loader2 className="w-4 h-4 animate-spin" />} Submit Exam
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
};

export default StudentExamPage;
