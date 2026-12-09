import { useState, useEffect } from "react";
import axios from "axios";
import toast from "react-hot-toast";
import { getFullUrl } from "../../utils/url";
import { useUrlFilters } from "../../hooks/useUrlFilters";
import TeacherMarksRegister from "./TeacherMarksRegister";

interface ClassItem { id: string; name: string; section?: string; }
interface Exam { id: string; name: string; classId?: string; subjects?: { subjectId: string; subjectName: string; maxMarks: number }[]; }

function getAuthHeaders() {
  const token = localStorage.getItem("token");
  return { Authorization: `Bearer ${token}` };
}

function normalizeId(item: any): string {
  return item?.id || item?._id || "";
}

export default function MarksEntryPage() {
  const [classes, setClasses] = useState<ClassItem[]>([]);
  const [exams, setExams] = useState<Exam[]>([]);
  const [selectedClass, setSelectedClass] = useState("");
  // Exam lives in the URL (audit 5.3); class = teacher's own section (auto).
  const [urlFilters, setUrlFilter] = useUrlFilters({ exam: "" });
  const selectedExam = urlFilters.exam;
  const setSelectedExam = (v: string) => setUrlFilter("exam", v);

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
