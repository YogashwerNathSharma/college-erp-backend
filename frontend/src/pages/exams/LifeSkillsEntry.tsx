import { useEffect, useState } from "react";
import axios from "axios";
import toast from "react-hot-toast";
import { useParams } from "react-router-dom";
import { ArrowLeft, ArrowRight, Loader2 } from "lucide-react";
import { getFullUrl } from "../../utils/url";
import { useUrlFilters, useDropInvalidFilter, useSmartBack, confirmDiscard } from "../../hooks/useUrlFilters";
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
  sectionId: string | null;
  sectionName: string;
}
interface SectionOption {
  id: string;
  name: string;
}

export default function LifeSkillsEntry() {
  const { id } = useParams<{ id: string }>();
  // Results page's "Skills" button links here with ?studentId=... for the
  // ONE student just clicked. Previously this was read nowhere, so the
  // page always fell back to its own dropdown (defaulted to "-- Select
  // Student --") instead of opening straight to that student.
  // studentId + section both live in the URL (audit 1.3) — Back / refresh
  // keep the same student and section.
  const [urlFilters, , setUrlFilters] = useUrlFilters({ studentId: "", section: "" });
  const preselectedStudentId = urlFilters.studentId || undefined;
  const goBack = useSmartBack(id ? `/exams/${id}/results` : "/exams");
  const token = localStorage.getItem("token");
  const headers = { Authorization: `Bearer ${token}` };

  const [exam, setExam] = useState<any>(null);
  const [students, setStudents] = useState<StudentOption[]>([]);
  const [sections, setSections] = useState<SectionOption[]>([]);
  // Only shown when the exam's class has more than one section — lets the
  // admin view/move through just one section at a time.
  const sectionFilter = urlFilters.section;
  const setSectionFilter = (v: string) => setUrlFilters({ section: v });
  const [loading, setLoading] = useState(true);
  const [skillsDirty, setSkillsDirty] = useState(false);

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
        const mapped = stuList.map((s: any) => ({
            id: s.studentId,
            name: s.studentName || "",
            admissionNo: s.admissionNo || "",
          sectionId: s.sectionId || null,
          sectionName: s.sectionName || "",
        }));
        setStudents(mapped);
        setSections(Array.isArray(marksData.sections) ? marksData.sections : []);

        // Opened for one specific student (Results' "Skills" button) — default
        // the section filter to THAT student's own section, so the Previous/
        // Next bar still scopes to their section instead of showing "not found".
        const preStudent = preselectedStudentId ? mapped.find((s: any) => s.id === preselectedStudentId) : null;
        // Only when no section is already chosen in the URL.
        if (preStudent?.sectionId && !sectionFilter) setSectionFilter(preStudent.sectionId);
      } catch {
        toast.error("Failed to load life skills data");
      } finally {
        setLoading(false);
      }
    };
    load();
  }, [id]);

  // Section from URL not in this exam's class → silently show all.
  useDropInvalidFilter(sectionFilter, sections.map((s) => s.id), () => setSectionFilter(""), { ready: !loading });

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <Loader2 className="w-8 h-8 animate-spin text-primary-600" />
      </div>
    );
  }

  const filteredStudents = sectionFilter ? students.filter((s) => s.sectionId === sectionFilter) : students;

  // Position of the currently open student within this exam's class list —
  // drives the Previous/Next Student links below so the admin can move
  // through the selected section (or whole class) without going back to
  // Results each time.
  const currentIndex = preselectedStudentId ? filteredStudents.findIndex((s) => s.id === preselectedStudentId) : -1;
  const prevStudent = currentIndex > 0 ? filteredStudents[currentIndex - 1] : null;
  const nextStudent = currentIndex !== -1 && currentIndex < filteredStudents.length - 1 ? filteredStudents[currentIndex + 1] : null;
  // replace (not push) — moving student-to-student must not fill the Back
  // button; one Back returns to Results.
  const goToStudent = (studentId: string) => {
    if (!confirmDiscard(skillsDirty)) return;
    setUrlFilters({ studentId });
  };

  return (
    <div className="p-6 max-w-4xl mx-auto">
      <div className="flex items-center mb-6">
        <button
          onClick={goBack}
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

      {/* Section filter — only shown when this exam's class has more than
          one section. Limits the Previous/Next bar and the student
          dropdown below to just that section. */}
      {sections.length > 1 && (
        <div className="flex items-center gap-2 mb-4">
          <label className="text-sm text-gray-600">Section:</label>
          <select
            value={sectionFilter}
            onChange={(e) => setSectionFilter(e.target.value)}
            className="border border-gray-300 rounded-lg px-3 py-2 text-sm bg-white text-gray-900"
          >
            <option value="">Sab Sections</option>
            {sections.map((sec) => (
              <option key={sec.id} value={sec.id}>Section {sec.name}</option>
            ))}
          </select>
        </div>
      )}

      {/* Previous/Next Student — only shown when opened for one specific
          student (from Results' "Skills" button), so filling one student
          doesn't require going back to Results and clicking Skills again
          for the next one. */}
      {currentIndex !== -1 && (
        <div className="no-print print:hidden flex items-center justify-between mb-4 px-4 py-2.5 bg-indigo-50 border border-indigo-100 rounded-xl">
          <button
            type="button"
            onClick={() => prevStudent && goToStudent(prevStudent.id)}
            disabled={!prevStudent}
            className="inline-flex items-center gap-1.5 text-sm font-medium text-indigo-700 disabled:text-gray-400 disabled:cursor-not-allowed"
          >
            <ArrowLeft className="w-4 h-4" /> {prevStudent ? prevStudent.name : "Previous Student"}
          </button>
          <span className="text-xs text-gray-500">{currentIndex + 1} / {filteredStudents.length}</span>
          <button
            type="button"
            onClick={() => nextStudent && goToStudent(nextStudent.id)}
            disabled={!nextStudent}
            className="inline-flex items-center gap-1.5 text-sm font-medium text-indigo-700 disabled:text-gray-400 disabled:cursor-not-allowed"
          >
            {nextStudent ? nextStudent.name : "Next Student"} <ArrowRight className="w-4 h-4" />
          </button>
        </div>
      )}

      {filteredStudents.length === 0 ? (
        <div className="bg-white border border-gray-200 rounded-xl p-6 text-sm text-gray-500">
          {sectionFilter ? "Is section mein students nahi mile." : "Is exam ke liye students nahi mile."}
        </div>
      ) : (
        <ClassTeacherSkills
          classId={exam?.classId || ""}
          academicYearId={exam?.academicYearId || ""}
          students={filteredStudents}
          studentId={preselectedStudentId}
          onDirtyChange={setSkillsDirty}
        />
      )}
    </div>
  );
}
