import { Fragment, useEffect, useMemo, useRef, useState } from "react";
import axios from "axios";
import toast from "react-hot-toast";
import { Loader2, Save, CheckCircle2, ChevronRight } from "lucide-react";
import { getFullUrl } from "../../utils/url";

//////////////////////////////////////////////////////
// Teacher marks register (mobile friendly)
// - Mode toggle at the top: "Single subject" or "All subjects".
// - Single subject: one subject at a time. When every student of that subject is
//   filled (marks or Absent/Leave/Medical), it moves to the next subject.
// - All subjects: every subject shown together, scrolls left/right.
// - Student name stays fixed on the left. Total and % are shown in both modes.
// Backend: GET /api/exam/:examId/marks, GET /api/grade?examId=, POST /api/exam/marks
//////////////////////////////////////////////////////

type MarkStatus = "PRESENT" | "ABSENT" | "LEAVE" | "MEDICAL";
type ViewMode = "single" | "all";
const STATUS_SHORT: Record<MarkStatus, string> = { PRESENT: "", ABSENT: "AB", LEAVE: "L", MEDICAL: "M" };

interface SubjectInfo {
  subjectId: string;
  subjectName: string;
  maxMarks: number;
  passingMarks: number;
}

interface CellValue {
  marks: number | null;
  status: MarkStatus;
  entered?: boolean;
}

interface StudentRow {
  studentId: string;
  name: string;
  admissionNo: string;
  cells: Record<string, CellValue>;
}

interface GradeBand {
  grade: string;
  min: number;
  max: number;
}

export interface TeacherMarksRegisterProps {
  examId: string;
  // Only this section's students are shown (class teacher scope)
  sectionId: string;
}

// Show last name only when it differs from first name (avoids "AAYUSH AAYUSH")
function formatName(firstName?: string | null, lastName?: string | null): string {
  const first = (firstName || "").trim();
  const last = (lastName || "").trim();
  if (!last || last.toLowerCase() === first.toLowerCase()) return first;
  return `${first} ${last}`.trim();
}

export default function TeacherMarksRegister({ examId, sectionId }: TeacherMarksRegisterProps) {
  const token = localStorage.getItem("token");
  const headers = useMemo(() => ({ Authorization: `Bearer ${token}` }), [token]);

  const [subjects, setSubjects] = useState<SubjectInfo[]>([]);
  const [rows, setRows] = useState<StudentRow[]>([]);
  const [bands, setBands] = useState<GradeBand[]>([]);
  const [mode, setMode] = useState<ViewMode>("single");
  const [activeIdx, setActiveIdx] = useState(0);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);

  // Only auto-advance after the teacher edits the active subject
  const lastEditSubjectRef = useRef<string | null>(null);
  const initialisedRef = useRef(false);

  useEffect(() => {
    if (!examId) return;
    initialisedRef.current = false;
    setLoading(true);
    axios
      .get(getFullUrl(`/api/exam/${examId}/marks`), { headers })
      .then((res) => {
        const data = res.data?.data || {};
        const subs: SubjectInfo[] = (data.subjects || []).map((s: any) => ({
          subjectId: s.subjectId,
          subjectName: s.subjectName,
          maxMarks: Number(s.maxMarks) || 0,
          passingMarks: Number(s.passingMarks) || 0,
        }));
        setSubjects(subs);
        setActiveIdx(0);

        const allStudents: any[] = data.students || [];
        const hasSectionInfo = allStudents.some((st: any) => st.sectionId);
        const list: any[] =
          hasSectionInfo && sectionId
            ? allStudents.filter((st: any) => st.sectionId === sectionId)
            : allStudents;

        const seen = new Set<string>();
        const unique = list.filter((st: any) => (seen.has(st.studentId) ? false : (seen.add(st.studentId), true)));

        setRows(
          unique.map((st: any) => {
            const cells: Record<string, CellValue> = {};
            subs.forEach((sub) => {
              const ex = st.marks?.[sub.subjectId];
              const status: MarkStatus =
                (ex?.status as MarkStatus) || (ex?.isAbsent ? "ABSENT" : "PRESENT");
              // entered = true only when the teacher has typed/changed this cell in this session
              cells[sub.subjectId] = { marks: ex?.marksObtained ?? null, status, entered: false };
            });
            const parts = (st.studentName || "").trim().split(/\s+/);
            return {
              studentId: st.studentId,
              name: formatName(parts[0] || "", parts.slice(1).join(" ")),
              admissionNo: st.admissionNo || "",
              cells,
            };
          })
        );
      })
      .catch(() => toast.error("Failed to load marks"))
      .finally(() => setLoading(false));
  }, [examId, sectionId]);

  // Grade scale for this exam (same source as admin marks entry)
  useEffect(() => {
    if (!examId) return;
    axios
      .get(getFullUrl(`/api/grade?examId=${examId}`), { headers })
      .then((res) => {
        const list = res.data?.data || res.data || [];
        setBands(
          (Array.isArray(list) ? list : []).map((g: any) => ({
            grade: g.grade,
            min: Number(g.minPercent ?? g.minPercentage ?? 0),
            max: Number(g.maxPercent ?? g.maxPercentage ?? 100),
          }))
        );
      })
      .catch(() => setBands([]));
  }, [examId]);

  // A subject is complete when every student has marks, or a non-present status
  const isSubjectComplete = (sub: SubjectInfo) =>
    rows.length > 0 &&
    rows.every((r) => {
      const c = r.cells[sub.subjectId];
      // Complete only when the teacher has entered this student's cell in this session
      return !!c && !!c.entered;
    });

  // Open the first unfinished subject once per load
  useEffect(() => {
    if (initialisedRef.current || rows.length === 0 || subjects.length === 0) return;
    initialisedRef.current = true;
    const firstIncomplete = subjects.findIndex((s) => !isSubjectComplete(s));
    setActiveIdx(firstIncomplete === -1 ? 0 : firstIncomplete);
  }, [rows, subjects]);

  // Single mode: after the teacher completes the active subject, move to the next one
  useEffect(() => {
    if (mode !== "single") return;
    const edited = lastEditSubjectRef.current;
    if (!edited || subjects.length === 0) return;
    const current = subjects[activeIdx];
    if (!current || current.subjectId !== edited) return;
    if (isSubjectComplete(current) && activeIdx < subjects.length - 1) {
      lastEditSubjectRef.current = null;
      setActiveIdx(activeIdx + 1);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rows]);

  const gradeFor = (marks: number | null, maxMarks: number): string => {
    if (marks === null || !bands.length || !maxMarks) return "";
    // Grade bands are defined as percentage ranges, so marks must be
    // converted to a percentage of maxMarks before matching a band.
    const percent = (marks / maxMarks) * 100;
    const band = bands.find((b) => percent >= b.min && percent <= b.max);
    if (band) return band.grade;
    // Same rule as admin Marks Entry / report card: if the percentage falls in a
    // gap between bands, use the numerically closest band.
    let closest = bands[0];
    let best = Infinity;
    for (const b of bands) {
      const d = percent < b.min ? b.min - percent : percent > b.max ? percent - b.max : 0;
      if (d < best) { best = d; closest = b; }
    }
    return closest?.grade || "";
  };

  const setMark = (studentId: string, subjectId: string, value: number | null) => {
    lastEditSubjectRef.current = subjectId;
    setRows((prev) =>
      prev.map((r) =>
        r.studentId !== studentId
          ? r
          : { ...r, cells: { ...r.cells, [subjectId]: { ...r.cells[subjectId], marks: value, entered: true } } }
      )
    );
  };

  const setStatus = (studentId: string, subjectId: string, status: MarkStatus) => {
    lastEditSubjectRef.current = subjectId;
    setRows((prev) =>
      prev.map((r) => {
        if (r.studentId !== studentId) return r;
        const cur = r.cells[subjectId];
        const didNotAppear = status !== "PRESENT";
        return {
          ...r,
          cells: {
            ...r.cells,
            [subjectId]: { status, marks: didNotAppear ? null : cur?.marks ?? null, entered: true },
          },
        };
      })
    );
  };

  const summaryOf = (row: StudentRow) => {
    let total = 0;
    let maxTotal = 0;
    subjects.forEach((sub) => {
      maxTotal += sub.maxMarks;
      const c = row.cells[sub.subjectId];
      if (c && c.status === "PRESENT" && c.marks !== null) total += c.marks;
    });
    const percentage = maxTotal > 0 ? (total / maxTotal) * 100 : 0;
    return { total, maxTotal, percentage };
  };

  const handleSave = async () => {
    if (rows.length === 0 || subjects.length === 0) {
      toast.error("There is no data to save");
      return;
    }
    setSaving(true);
    try {
      // Backend contract: { examId, marks: [{ studentId, subjectId, marksObtained, isAbsent, status }] }
      const marks = rows.flatMap((r) =>
        subjects.map((sub) => {
          const c = r.cells[sub.subjectId] || { marks: null, status: "PRESENT" as MarkStatus };
          const didNotAppear = c.status !== "PRESENT";
          return {
            studentId: r.studentId,
            subjectId: sub.subjectId,
            marksObtained: didNotAppear ? 0 : c.marks ?? 0,
            isAbsent: didNotAppear,
            status: c.status,
          };
        })
      );
      await axios.post(getFullUrl("/api/exam/marks"), { examId, marks }, { headers });
      toast.success("Marks saved successfully!");
    } catch (err: any) {
      toast.error(err?.response?.data?.message || "Failed to save marks");
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <div className="flex justify-center py-10">
        <Loader2 className="w-7 h-7 animate-spin text-gray-400" />
      </div>
    );
  }

  if (rows.length === 0) {
    return (
      <div className="text-center py-10 text-gray-500 bg-white rounded-xl border border-gray-200">
        No students found in this section.
      </div>
    );
  }

  // Subjects shown as columns: one in single mode, all in all-subjects mode
  const shownSubjects = mode === "single" ? (subjects[activeIdx] ? [subjects[activeIdx]] : []) : subjects;
  const active = subjects[activeIdx];
  const activeComplete = active ? isSubjectComplete(active) : false;

  return (
    <div className="bg-white rounded-xl border border-gray-200 overflow-hidden">
      {/* Mode toggle: single subject or all subjects */}
      <div className="px-3 py-3 border-b border-gray-100 bg-gray-50 space-y-2">
        <p className="text-xs font-semibold text-gray-600">How would you like to enter marks?</p>
        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() => setMode("single")}
            className={`rounded-lg border px-3 py-2 text-sm font-medium ${
              mode === "single" ? "bg-indigo-600 text-white border-indigo-600" : "bg-white text-gray-700 border-gray-300"
            }`}
          >
            Single subject
          </button>
          <button
            type="button"
            onClick={() => setMode("all")}
            className={`rounded-lg border px-3 py-2 text-sm font-medium ${
              mode === "all" ? "bg-indigo-600 text-white border-indigo-600" : "bg-white text-gray-700 border-gray-300"
            }`}
          >
            All subjects
          </button>
        </div>

        {/* Subject tabs, only in single mode */}
        {mode === "single" && (
          <div className="flex gap-2 overflow-x-auto pt-1">
            {subjects.map((sub, i) => {
              const done = isSubjectComplete(sub);
              const on = i === activeIdx;
              return (
                <button
                  key={sub.subjectId}
                  type="button"
                  onClick={() => setActiveIdx(i)}
                  className={`shrink-0 inline-flex items-center gap-1 rounded-full px-3 py-1.5 text-xs font-medium border ${
                    on ? "bg-indigo-100 text-indigo-800 border-indigo-400" : "bg-white text-gray-700 border-gray-300"
                  }`}
                >
                  {done && <CheckCircle2 className="w-3.5 h-3.5" />}
                  {sub.subjectName}
                </button>
              );
            })}
          </div>
        )}
      </div>

      {shownSubjects.length > 0 && (
        <div className="overflow-x-auto">
          <table className="w-full text-sm border-collapse min-w-max">
            <thead className="bg-gray-50">
              <tr>
                <th rowSpan={2} className="sticky left-0 z-20 bg-gray-50 px-3 py-2 text-left min-w-[140px] border-r border-gray-200">
                  Student
                </th>
                {shownSubjects.map((sub) => (
                  <th key={sub.subjectId} colSpan={3} className="px-3 py-2 text-center border-l border-gray-200 whitespace-nowrap">
                    {sub.subjectName}
                    <div className="text-xs font-normal text-gray-500">Max {sub.maxMarks} | Pass {sub.passingMarks}</div>
                  </th>
                ))}
                <th rowSpan={2} className="px-3 py-2 text-center border-l border-gray-200">Total</th>
                <th rowSpan={2} className="px-3 py-2 text-center">%</th>
              </tr>
              <tr>
                {shownSubjects.map((sub) => (
                  <Fragment key={sub.subjectId}>
                    <th className="px-2 py-1 text-xs text-gray-600 border-l border-gray-200">Marks</th>
                    <th className="px-2 py-1 text-xs text-gray-600">Status</th>
                    <th className="px-2 py-1 text-xs text-gray-600">Grade</th>
                  </Fragment>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-200 border-b border-gray-200">
              {rows.map((row) => {
                const sum = summaryOf(row);
                return (
                  <tr key={row.studentId} className="hover:bg-gray-50">
                    <td className="sticky left-0 z-10 bg-white px-3 py-2 min-w-[140px] border-r border-gray-200 border-b border-gray-200">
                      <div className="font-semibold text-gray-900">{row.name}</div>
                      <div className="text-xs text-gray-500">{row.admissionNo}</div>
                    </td>
                    {shownSubjects.map((sub) => {
                      const c = row.cells[sub.subjectId] || { marks: null, status: "PRESENT" as MarkStatus };
                      const appeared = c.status === "PRESENT";
                      const grade = appeared ? gradeFor(c.marks, sub.maxMarks) : STATUS_SHORT[c.status];
                      return (
                        <Fragment key={sub.subjectId}>
                          <td className="px-2 py-1 border-l border-gray-200">
                            <input
                              type="number"
                              min={0}
                              max={sub.maxMarks}
                              inputMode="numeric"
                              value={c.marks === null || c.marks === 0 ? "" : c.marks}
                              disabled={!appeared}
                              onChange={(e) => {
                                const val = e.target.value === "" ? null : Number(e.target.value);
                                if (val !== null && val > sub.maxMarks) return;
                                setMark(row.studentId, sub.subjectId, val);
                              }}
                              className="w-16 rounded-lg border border-gray-300 px-2 py-1 text-center text-gray-900 bg-white disabled:bg-gray-100"
                            />
                          </td>
                          <td className="px-2 py-1">
                            <select
                              value={c.status}
                              onChange={(e) => setStatus(row.studentId, sub.subjectId, e.target.value as MarkStatus)}
                              className="rounded-lg border border-gray-300 px-1 py-1 text-xs text-gray-900 bg-white"
                            >
                              <option value="PRESENT">Present</option>
                              <option value="ABSENT">Absent</option>
                              <option value="LEAVE">Leave</option>
                              <option value="MEDICAL">Medical</option>
                            </select>
                          </td>
                          <td className="px-2 py-1 text-center text-sm font-semibold text-indigo-700 whitespace-nowrap">
                            {grade || (appeared ? "-" : "")}
                          </td>
                        </Fragment>
                      );
                    })}
                    <td className="px-3 py-2 text-center font-semibold border-l border-gray-200 whitespace-nowrap">
                      {sum.total}
                      <span className="text-xs text-gray-400">/{sum.maxTotal}</span>
                    </td>
                    <td className="px-3 py-2 text-center whitespace-nowrap">{sum.percentage.toFixed(1)}%</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      <div className="px-4 py-3 border-t border-gray-100 bg-gray-50 flex flex-wrap items-center justify-between gap-2">
        <div>
          {mode === "single" && active && (
            <p className="text-xs text-gray-600">
              {activeComplete ? "All marks for this subject are entered." : "Enter marks for all students in this subject."}
            </p>
          )}
        </div>
        <div className="flex gap-2">
          {mode === "single" && active && activeIdx < subjects.length - 1 && (
            <button
              type="button"
              onClick={() => setActiveIdx(activeIdx + 1)}
              className="inline-flex items-center gap-1 rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm font-medium text-gray-700"
            >
              Next subject <ChevronRight className="w-4 h-4" />
            </button>
          )}
          <button
            type="button"
            onClick={handleSave}
            disabled={saving}
            className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-5 py-2.5 text-sm font-medium text-white disabled:opacity-50"
          >
            {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
            Save all marks
          </button>
        </div>
      </div>
    </div>
  );
}
