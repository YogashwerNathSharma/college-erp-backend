import { useEffect, useState } from "react";
import axios from "axios";
import toast from "react-hot-toast";
import { useNavigate, useParams } from "react-router-dom";
import { ArrowLeft, Loader2 } from "lucide-react";
import { getFullUrl } from "../../utils/url";
import ClassTeacherSkills from "../teacher-portal/ClassTeacherSkills";

//////////////////////////////////////////////////////
// Admin: Life Skills & Health entry for one exam.
// Renders the SAME <ClassTeacherSkills> component the Teacher Portal's
// "Enter Skill" page uses, so both screens look and behave identically —
// same boxes, same Skills table, same Health Status + dropdowns, same
// Class Teacher's Remark dropdown. Only the data fed in differs (exam's
// class/section students here vs. the teacher's own section there).
//////////////////////////////////////////////////////

interface StudentOption {
  id: string;
  name: string;
  admissionNo: string;
}

export default function LifeSkillsEntry() {
  const navigate = useNavigate();
  const { id } = useParams<{ id: string }>();
  const token = localStorage.getItem("token");
  const headers = { Authorization: `Bearer ${token}` };

  const [exam, setExam] = useState<any>(null);
  const [students, setStudents] = useState<StudentOption[]>([]);
  const [loading, setLoading] = useState(true);

  // Load exam + its students only. Skills/Health/dropdown masters are all
  // fetched inside <ClassTeacherSkills> itself from classId/academicYearId.
  useEffect(() => {
    if (!id) return;
    const load = async () => {
      setLoading(true);
      try {
        const examRes = await axios.get(getFullUrl(`/api/exam/${id}`), { headers });
        const ex = examRes.data?.data || examRes.data;
        setExam(ex);

        const marksRes = await axios.get(getFullUrl(`/api/exam/${id}/marks`), { headers }).catch(() => null);
        if (!marksRes) toast.error("Students load nahi hue. Backend check karein.");
        const marksData = marksRes?.data?.data || marksRes?.data || {};
        const stuList = Array.isArray(marksData.students) ? marksData.students : [];
        setStudents(
          stuList.map((s: any) => ({
            id: s.studentId,
            name: s.studentName || "",
            admissionNo: s.admissionNo || "",
          }))
        );
      } catch {
        toast.error("Failed to load life skills data");
      } finally {
        setLoading(false);
      }
    };
    load();
  }, [id]);

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <Loader2 className="w-8 h-8 animate-spin text-primary-600" />
      </div>
    );
  }

  return (
    <div className="p-6 max-w-4xl mx-auto">
      <div className="flex items-center mb-6">
        <button
          onClick={() => navigate("/exams")}
          className="mr-4 p-2 text-gray-500 hover:text-gray-700 hover:bg-gray-100 rounded-lg"
        >
          <ArrowLeft className="w-5 h-5" />
        </button>
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Life Skills & Health</h1>
          {exam && (
            <p className="mt-1 text-sm text-gray-500">
              {exam.name} • {exam.session || ""}
            </p>
          )}
        </div>
      </div>

      {students.length === 0 ? (
        <div className="bg-white border border-gray-200 rounded-xl p-6 text-sm text-gray-500">
          Is exam ke liye students nahi mile.
        </div>
      ) : (
        <ClassTeacherSkills
          classId={exam?.classId || ""}
          academicYearId={exam?.academicYearId || ""}
          students={students}
        />
      )}
    </div>
  );
}
