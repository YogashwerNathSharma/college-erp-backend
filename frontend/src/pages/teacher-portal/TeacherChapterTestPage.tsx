import { useEffect, useState } from "react";
import axios from "axios";
import { getFullUrl } from "../../utils/url";
import { useUrlFilters, useBeforeUnloadWarning } from "../../hooks/useUrlFilters";

//////////////////////////////////////////////////////
// Teacher — Chapter Test (bulk marks entry, subject-wise)
// Flow: pick a subject (from your class), chapter name, test date and
// max marks, then enter marks for every student in your section in one
// screen — or tick "Absent" for a student instead of a score. Saving
// shows up immediately on each student's own portal (subject-wise).
//
// New, additive page. Uses existing, already-working backend:
//   GET  /api/teacher/chapter-tests/subjects
//   GET  /api/teacher/chapter-tests/roster?subjectId&chapterName&testDate
//   POST /api/teacher/chapter-tests/bulk-save
//////////////////////////////////////////////////////

interface RosterStudent {
  studentId: string;
  name: string;
  rollNumber: string | null;
  marksObtained: number | null;
  isAbsent: boolean;
  remarks: string;
}

interface HistorySubject {
  subjectId: string;
  subjectName: string;
  tests: { chapterName: string; testDate: string; maxMarks: number }[];
}

interface ViewMarksState {
  subjectName: string;
  chapterName: string;
  testDate: string;
  maxMarks: number;
  loading: boolean;
  error: string | null;
  students: RosterStudent[];
}

export default function TeacherChapterTestPage() {
  const [subjects, setSubjects] = useState<{ id: string; name: string }[]>([]);
  const [sectionLabel, setSectionLabel] = useState("");
  const [history, setHistory] = useState<HistorySubject[]>([]);
  const [historyOpenFor, setHistoryOpenFor] = useState<string | null>(null);
  // Subject / chapter / date live in the URL (audit 5.3).
  const [urlFilters, setUrlFilter] = useUrlFilters({ subject: "", chapter: "", date: "" });
  const subjectId = urlFilters.subject;
  const chapterName = urlFilters.chapter;
  const testDate = urlFilters.date;
  const setSubjectId = (v: string) => setUrlFilter("subject", v);
  const setChapterName = (v: string) => setUrlFilter("chapter", v);
  const setTestDate = (v: string) => setUrlFilter("date", v);
  const [isDirty, setIsDirty] = useState(false);
  useBeforeUnloadWarning(isDirty);
  const [maxMarks, setMaxMarks] = useState<number>(10);
  const [roster, setRoster] = useState<RosterStudent[]>([]);
  const [loadingSubjects, setLoadingSubjects] = useState(true);
  const [loadingRoster, setLoadingRoster] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [saveMsg, setSaveMsg] = useState<string | null>(null);
  const [viewMarks, setViewMarks] = useState<ViewMarksState | null>(null);

  const loadHistory = () => {
    axios
      .get(getFullUrl("/api/teacher/chapter-tests/history"))
      .then((res) => setHistory(res.data?.data || []))
      .catch(() => {});
  };

  useEffect(() => {
    loadHistory();
    axios
      .get(getFullUrl("/api/teacher/chapter-tests/subjects"))
      .then((res) => {
        const data = res.data?.data;
        setSubjects(data?.subjects || []);
        setSectionLabel(data?.section ? `${data.section.className} - ${data.section.name}` : "");
      })
      .catch((err) => setError(err?.response?.data?.message || "Could not load subjects"))
      .finally(() => setLoadingSubjects(false));
  }, []);

  const loadRoster = async () => {
    if (!subjectId) {
      setError("Please select a subject first");
      return;
    }
    try {
      setLoadingRoster(true);
      setError(null);
      setSaveMsg(null);
      const res = await axios.get(getFullUrl("/api/teacher/chapter-tests/roster"), {
        params: { subjectId, chapterName: chapterName || undefined, testDate: testDate || undefined },
      });
      setRoster(res.data?.data?.students || []);
      setIsDirty(false);
    } catch (err: any) {
      setError(err?.response?.data?.message || "Could not load students");
    } finally {
      setLoadingRoster(false);
    }
  };

  const updateStudent = (studentId: string, patch: Partial<RosterStudent>) => {
    setIsDirty(true);
    setRoster((prev) => prev.map((s) => (s.studentId === studentId ? { ...s, ...patch } : s)));
  };

  // Clicking a past test row shows every student's marks for that exact
  // subject + chapter + date, reusing the same roster endpoint used for entry.
  const openMarksView = async (subjectId: string, subjectName: string, chapterName: string, testDate: string, maxMarks: number) => {
    setViewMarks({ subjectName, chapterName, testDate, maxMarks, loading: true, error: null, students: [] });
    try {
      const res = await axios.get(getFullUrl("/api/teacher/chapter-tests/roster"), {
        params: { subjectId, chapterName, testDate },
      });
      setViewMarks({
        subjectName,
        chapterName,
        testDate,
        maxMarks,
        loading: false,
        error: null,
        students: res.data?.data?.students || [],
      });
    } catch (err: any) {
      setViewMarks((prev) =>
        prev
          ? { ...prev, loading: false, error: err?.response?.data?.message || "Could not load marks" }
          : null
      );
    }
  };

  const saveAll = async () => {
    if (!subjectId || !chapterName.trim() || !testDate) {
      setError("Please fill subject, chapter name and test date before saving");
      return;
    }
    try {
      setSaving(true);
      setError(null);
      setSaveMsg(null);
      const res = await axios.post(getFullUrl("/api/teacher/chapter-tests/bulk-save"), {
        subjectId,
        chapterName: chapterName.trim(),
        testDate,
        maxMarks,
        entries: roster.map((s) => ({
          studentId: s.studentId,
          marksObtained: s.isAbsent ? null : s.marksObtained,
          isAbsent: s.isAbsent,
          remarks: s.remarks,
        })),
      });
      setSaveMsg(`Saved ${res.data?.data?.saved ?? 0} student(s).`);
      setIsDirty(false);
      // Auto-hide the confirmation after a few seconds.
      setTimeout(() => setSaveMsg(null), 4000);
      loadHistory();
    } catch (err: any) {
      setError(err?.response?.data?.message || "Could not save marks");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-5">
      <div>
        <h2 className="text-xl font-bold text-gray-800 dark:text-white">Chapter Test</h2>
        <p className="text-sm text-gray-500 dark:text-slate-400 mt-1">
          Enter chapter-test marks for your whole class at once, subject-wise.
          {sectionLabel && <span className="font-medium"> Class: {sectionLabel}</span>}
        </p>
      </div>

      {/* Subject-wise history: how many chapter tests are done already */}
      {history.length > 0 && (
        <div className="bg-white dark:bg-slate-800 rounded-2xl shadow-sm border border-gray-100 dark:border-slate-700 p-4">
          <h3 className="text-sm font-semibold text-gray-700 dark:text-slate-200 mb-3">
            Chapter Tests Done So Far
          </h3>
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
            {history.map((h) => (
              <button
                key={h.subjectId}
                type="button"
                onClick={() => setHistoryOpenFor((prev) => (prev === h.subjectId ? null : h.subjectId))}
                className={`text-left rounded-lg border px-3 py-2 transition ${
                  historyOpenFor === h.subjectId
                    ? "bg-indigo-600 text-white border-indigo-600"
                    : "bg-gray-50 dark:bg-slate-900 border-gray-200 dark:border-slate-700 text-gray-700 dark:text-slate-200"
                }`}
              >
                <p className="text-xs font-semibold truncate">{h.subjectName}</p>
                <p className="text-[11px] opacity-80">{h.tests.length} test(s)</p>
              </button>
            ))}
          </div>
          {historyOpenFor && (
            <div className="mt-3 pt-3 border-t border-gray-100 dark:border-slate-700 space-y-1.5">
              {history
                .find((h) => h.subjectId === historyOpenFor)
                ?.tests.map((t, i) => (
                  <button
                    key={i}
                    type="button"
                    onClick={() =>
                      openMarksView(historyOpenFor, history.find((h) => h.subjectId === historyOpenFor)!.subjectName, t.chapterName, t.testDate, t.maxMarks)
                    }
                    className="w-full flex items-center justify-between text-xs px-2 py-1.5 rounded-lg hover:bg-gray-50 dark:hover:bg-slate-900 transition text-left"
                  >
                    <span className="text-gray-700 dark:text-slate-200">{t.chapterName}</span>
                    <span className="text-gray-400 dark:text-slate-500">
                      {new Date(t.testDate).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" })} · Max {t.maxMarks}
                    </span>
                  </button>
                ))}
            </div>
          )}
        </div>
      )}

      {/* Setup row */}
      <div className="bg-white dark:bg-slate-800 rounded-2xl shadow-sm border border-gray-100 dark:border-slate-700 p-5 space-y-3">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="text-xs text-gray-500 dark:text-slate-400">Subject</label>
            <select
              value={subjectId}
              onChange={(e) => setSubjectId(e.target.value)}
              disabled={loadingSubjects}
              className="w-full border border-gray-200 dark:border-slate-700 bg-white dark:bg-slate-900 rounded-lg px-3 py-2 text-sm text-gray-800 dark:text-slate-100"
            >
              <option value="">Select subject...</option>
              {subjects.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="text-xs text-gray-500 dark:text-slate-400">Chapter Name</label>
            <input
              type="text"
              value={chapterName}
              onChange={(e) => setChapterName(e.target.value)}
              placeholder="e.g. Chapter 4 - Fractions"
              className="w-full border border-gray-200 dark:border-slate-700 bg-white dark:bg-slate-900 rounded-lg px-3 py-2 text-sm text-gray-800 dark:text-slate-100"
            />
          </div>
          <div>
            <label className="text-xs text-gray-500 dark:text-slate-400">Test Date</label>
            <input
              type="date"
              value={testDate}
              onChange={(e) => setTestDate(e.target.value)}
              className="w-full border border-gray-200 dark:border-slate-700 bg-white dark:bg-slate-900 rounded-lg px-3 py-2 text-sm text-gray-800 dark:text-slate-100"
            />
          </div>
          <div>
            <label className="text-xs text-gray-500 dark:text-slate-400">Max Marks</label>
            <input
              type="number"
              min={1}
              value={maxMarks}
              onChange={(e) => setMaxMarks(Number(e.target.value) || 0)}
              className="w-full border border-gray-200 dark:border-slate-700 bg-white dark:bg-slate-900 rounded-lg px-3 py-2 text-sm text-gray-800 dark:text-slate-100"
            />
          </div>
        </div>
        <button
          type="button"
          onClick={loadRoster}
          disabled={loadingRoster}
          className="bg-indigo-600 text-white rounded-lg px-4 py-2 text-sm font-semibold disabled:opacity-60"
        >
          {loadingRoster ? "Loading..." : "Load Class List"}
        </button>
        {error && <p className="text-sm text-red-600">{error}</p>}
      </div>

      {/* Roster — bulk marks entry */}
      {roster.length > 0 && (
        <div className="bg-white dark:bg-slate-800 rounded-2xl shadow-sm border border-gray-100 dark:border-slate-700 overflow-hidden">
          <div className="p-4 border-b border-gray-100 dark:border-slate-700 flex items-center justify-between">
            <h3 className="text-sm font-semibold text-gray-700 dark:text-slate-200">
              {roster.length} student(s)
            </h3>
            {saveMsg && <p className="text-xs text-emerald-600 font-medium">{saveMsg}</p>}
          </div>
          <div className="divide-y divide-gray-50 dark:divide-slate-700">
            {roster.map((s) => (
              <div key={s.studentId} className="p-3 flex items-center gap-3">
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-medium text-gray-800 dark:text-white truncate">{s.name}</p>
                  <p className="text-xs text-gray-400 dark:text-slate-500">Roll {s.rollNumber || "-"}</p>
                </div>
                <input
                  type="number"
                  min={0}
                  max={maxMarks}
                  value={s.isAbsent ? "" : s.marksObtained ?? ""}
                  disabled={s.isAbsent}
                  onChange={(e) => updateStudent(s.studentId, { marksObtained: e.target.value === "" ? null : Number(e.target.value) })}
                  placeholder="Marks"
                  className="w-20 border border-gray-200 dark:border-slate-700 bg-white dark:bg-slate-900 disabled:bg-gray-100 dark:disabled:bg-slate-800 rounded-lg px-2 py-1.5 text-sm text-center text-gray-800 dark:text-slate-100"
                />
                <label className="flex items-center gap-1.5 text-xs text-gray-600 dark:text-slate-300 shrink-0">
                  <input
                    type="checkbox"
                    checked={s.isAbsent}
                    onChange={(e) => updateStudent(s.studentId, { isAbsent: e.target.checked, marksObtained: e.target.checked ? null : s.marksObtained })}
                  />
                  Absent
                </label>
              </div>
            ))}
          </div>
          <div className="p-4 border-t border-gray-100 dark:border-slate-700">
            {saveMsg && (
              <p className="mb-2 text-sm font-semibold text-emerald-600 text-center">✓ {saveMsg}</p>
            )}
            <button
              type="button"
              onClick={saveAll}
              disabled={saving}
              className="w-full bg-emerald-600 text-white rounded-lg py-2.5 text-sm font-semibold disabled:opacity-60"
            >
              {saving ? "Saving..." : "Save All Marks"}
            </button>
          </div>
        </div>
      )}

      {/* Floating confirmation toast — always visible even while scrolled down the list */}
      {saveMsg && (
        <div className="fixed bottom-20 left-1/2 -translate-x-1/2 z-50 bg-emerald-600 text-white text-sm font-semibold px-4 py-2 rounded-full shadow-lg">
          ✓ {saveMsg}
        </div>
      )}

      {/* Marks view modal — every student's marks for a past test */}
      {viewMarks && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
          onClick={() => setViewMarks(null)}
        >
          <div
            className="w-full max-w-md max-h-[85vh] overflow-y-auto rounded-2xl bg-white dark:bg-slate-900 border border-gray-200 dark:border-slate-700 shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="sticky top-0 bg-white dark:bg-slate-900 p-4 border-b border-gray-100 dark:border-slate-700 flex items-start justify-between gap-3">
              <div>
                <h3 className="text-sm font-bold text-gray-800 dark:text-white">{viewMarks.chapterName}</h3>
                <p className="text-xs text-gray-500 dark:text-slate-400">
                  {viewMarks.subjectName} ·{" "}
                  {new Date(viewMarks.testDate).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" })}{" "}
                  · Max {viewMarks.maxMarks}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setViewMarks(null)}
                className="text-gray-400 hover:text-gray-600 dark:hover:text-slate-200 shrink-0"
              >
                ✕
              </button>
            </div>
            <div className="divide-y divide-gray-50 dark:divide-slate-800">
              {viewMarks.loading ? (
                <p className="p-4 text-sm text-gray-500 dark:text-slate-400 text-center">Loading...</p>
              ) : viewMarks.error ? (
                <p className="p-4 text-sm text-red-600 text-center">{viewMarks.error}</p>
              ) : viewMarks.students.length === 0 ? (
                <p className="p-4 text-sm text-gray-500 dark:text-slate-400 text-center">No students found.</p>
              ) : (
                viewMarks.students.map((s) => (
                  <div key={s.studentId} className="flex items-center justify-between px-4 py-2.5">
                    <div>
                      <p className="text-sm font-medium text-gray-800 dark:text-white">{s.name}</p>
                      <p className="text-xs text-gray-400 dark:text-slate-500">Roll {s.rollNumber || "-"}</p>
                    </div>
                    {s.isAbsent ? (
                      <span className="text-xs font-semibold px-2 py-1 rounded-full bg-red-100 text-red-700">Absent</span>
                    ) : (
                      <span className="text-sm font-bold text-gray-800 dark:text-white">
                        {s.marksObtained ?? "-"} / {viewMarks.maxMarks}
                      </span>
                    )}
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
