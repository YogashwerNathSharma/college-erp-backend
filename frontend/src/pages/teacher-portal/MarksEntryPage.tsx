import { useState, useEffect, useMemo } from "react";
import axios from "axios";
import toast from "react-hot-toast";
import { getFullUrl } from "../../utils/url";
import TeacherMarksRegister from "./TeacherMarksRegister";
import { FiUsers } from "react-icons/fi";

interface ClassItem { id: string; name: string; section?: string; }
interface Student { id: string; firstName: string; lastName: string; rollNumber?: string; }
interface Exam { id: string; name: string; classId?: string; subjects?: { subjectId: string; subjectName: string; maxMarks: number }[]; }
interface MarkRecord { studentId: string; marks: number; }

function getAuthHeaders() {
  const token = localStorage.getItem("token");
  return { Authorization: `Bearer ${token}` };
}

function normalizeId(item: any): string {
  return item?.id || item?._id || "";
}

function Spinner() {
  return (
    <div className="flex items-center justify-center py-12">
      <div className="w-8 h-8 border-4 border-indigo-200 border-t-indigo-600 rounded-full animate-spin" />
    </div>
  );
}

export default function MarksEntryPage() {
  const [classes, setClasses] = useState<ClassItem[]>([]);
  const [exams, setExams] = useState<Exam[]>([]);
  const [students, setStudents] = useState<Student[]>([]);
  const [selectedClass, setSelectedClass] = useState("");
  const [selectedExam, setSelectedExam] = useState("");
  const [selectedSubject, setSelectedSubject] = useState("");
  const [marks, setMarks] = useState<Record<string, number>>({});
  const [loading, setLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    Promise.all([
      axios.get(getFullUrl("/api/section/my-class"), { headers: getAuthHeaders() }),
      axios.get(getFullUrl("/api/exam"), { headers: getAuthHeaders() }),
    ]).then(([classRes, examRes]) => {
      const examData = examRes.data?.data?.data || examRes.data?.data || [];
      setExams(Array.isArray(examData) ? examData : []);
      // Only the class-teacher section is shown (one section per teacher)
      const s = classRes.data?.data?.section;
      setClasses(s ? [{ id: s.classId, name: s.label || s.name, section: s.name, sectionId: s.id } as any] : []);
      if (s) setSelectedClass(s.classId);
    }).catch(() => toast.error("Failed to load data"));
  }, []);

  useEffect(() => {
    if (!selectedClass) return;
    setLoading(true);
    const sectionId = classes.find((c: any) => c.id === selectedClass)?.sectionId;
    axios.get(getFullUrl("/api/students"), { headers: getAuthHeaders(), params: { sectionId } })
      .then((res) => {
        // Students API returns: { success, data: { students, total, page, totalPages } }
        const data = res.data?.data?.students || res.data?.data?.data || res.data?.data || [];
        const studentList: Student[] = Array.isArray(data) ? data : [];
        setStudents(studentList);
        const initial: Record<string, number> = {};
        studentList.forEach((s) => { initial[normalizeId(s)] = 0; });
        setMarks(initial);
      }).catch(() => toast.error("Failed to load students")).finally(() => setLoading(false));
  }, [selectedClass, classes]);

  const selectedExamObj = useMemo(() => exams.find((e) => normalizeId(e) === selectedExam), [exams, selectedExam]);

  async function handleSubmit() {
    if (!selectedClass || !selectedExam || !selectedSubject) { toast.error("Please select class, exam, and subject"); return; }
    setSubmitting(true);
    try {
      const records: MarkRecord[] = Object.entries(marks).map(([studentId, m]) => ({ studentId, marks: m }));
      await axios.post(getFullUrl("/api/exam/marks"), { examId: selectedExam, classId: selectedClass, subjectId: selectedSubject, marks: records }, { headers: getAuthHeaders() });
      toast.success("Marks submitted successfully!");
    } catch (err: any) { toast.error(err?.response?.data?.message || "Failed to submit marks"); }
    finally { setSubmitting(false); }
  }

  return (
    <div className="space-y-6">
      <h2 className="text-xl font-bold text-gray-800">Enter Marks</h2>
      <div className="bg-white rounded-xl border border-gray-200 p-5">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Select Class</label>
            <select className="w-full px-3 py-2.5 border border-gray-300 rounded-lg text-sm focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500" value={selectedClass} onChange={(e) => setSelectedClass(e.target.value)}>
              <option value="">-- Select Class --</option>
              {classes.map((cls) => (<option key={normalizeId(cls)} value={normalizeId(cls)}>{cls.name} {cls.section ? `(${cls.section})` : ""}</option>))}
            </select>
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Select Exam</label>
            <select className="w-full px-3 py-2.5 border border-gray-300 rounded-lg text-sm focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500" value={selectedExam} onChange={(e) => setSelectedExam(e.target.value)}>
              <option value="">-- Select Exam --</option>
              {exams.filter((exam) => !selectedClass || exam.classId === selectedClass).map((exam) => (<option key={normalizeId(exam)} value={normalizeId(exam)}>{exam.name}</option>))}
            </select>
          </div>
        </div>
      </div>

      {selectedClass && selectedExam && (
        <TeacherMarksRegister examId={selectedExam} sectionId={classes.find((c: any) => c.id === selectedClass)?.sectionId || ""} />
      )}
    </div>
  );
}
