import { useEffect, useMemo, useState } from "react";
import axios from "axios";
import { Loader2 } from "lucide-react";
import { getFullUrl } from "../../utils/url";
import { useUrlFilters } from "../../hooks/useUrlFilters";
import StudentNavBar from "../../components/common/StudentNavBar";
import ClassTeacherSkills from "./ClassTeacherSkills";

//////////////////////////////////////////////////////
// Teacher: Enter Skill page
// Opens the same skill form as the admin (student dropdown + Skill | TERM-1st | TERM-2nd table).
// Only the class teacher's section students are listed.
// Backend: GET /api/section/my-class, GET /api/students?sectionId=
//////////////////////////////////////////////////////

interface SectionInfo {
  id: string;
  name: string;
  classId: string;
  academicYearId: string;
  label: string;
}

interface StudentOption {
  id: string;
  name: string;
  admissionNo: string;
}

// Avoid "AAYUSH AAYUSH": show the last name only when it is different from the first name
function formatName(firstName?: string | null, lastName?: string | null): string {
  const first = (firstName || "").trim();
  const last = (lastName || "").trim();
  if (!last || last.toLowerCase() === first.toLowerCase()) return first;
  return `${first} ${last}`.trim();
}

export default function TeacherSkillsPage() {
  const token = localStorage.getItem("token");
  const headers = useMemo(() => ({ Authorization: `Bearer ${token}` }), [token]);

  const [section, setSection] = useState<SectionInfo | null>(null);
  const [students, setStudents] = useState<StudentOption[]>([]);
  const [loading, setLoading] = useState(true);
  // Open student lives in the URL + ◀ Prev / Next ▶ (audit 5.2).
  const [urlFilters, setUrlFilter] = useUrlFilters({ studentId: "" });
  const [dirty, setDirty] = useState(false);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await axios.get(getFullUrl("/api/section/my-class"), { headers });
        const s: SectionInfo | null = res.data?.data?.section || null;
        if (cancelled) return;
        setSection(s);
        if (s?.id) {
          const r = await axios.get(getFullUrl("/api/students"), { headers, params: { sectionId: s.id } });
          const list: any[] = r.data?.data?.students || [];
          // Dedupe by student id (the same student can come back more than once)
          const seen = new Set<string>();
          const unique = list.filter((st: any) => (seen.has(st.id) ? false : (seen.add(st.id), true)));
          if (!cancelled) {
            setStudents(
              unique.map((st: any) => ({
                id: st.id,
                name: formatName(st.firstName, st.lastName),
                admissionNo: st.admissionNo || "",
              }))
            );
          }
        }
      } catch {
        if (!cancelled) setSection(null);
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [headers]);

  return (
    <div className="space-y-5">
      <div className="flex items-center gap-3">
        <div>
          <h1 className="text-xl font-bold text-gray-900">Enter Skill</h1>
          {section && <p className="text-sm text-gray-500">{section.label}</p>}
        </div>
      </div>

      {loading ? (
        <div className="flex justify-center py-16">
          <Loader2 className="w-7 h-7 animate-spin text-gray-400" />
        </div>
      ) : !section ? (
        <p className="text-sm text-gray-500">Aap kisi section ke class teacher nahi hain.</p>
      ) : students.length === 0 ? (
        <p className="text-sm text-gray-500">Is section me students nahi mile.</p>
      ) : (
        <>
          <StudentNavBar
            className="mb-4"
            students={students.map((s) => ({ id: s.id, name: s.name, hint: s.admissionNo || undefined }))}
            currentId={urlFilters.studentId}
            onChange={(sid) => setUrlFilter("studentId", sid)}
            isDirty={dirty}
          />
          <ClassTeacherSkills
            classId={section.classId}
            academicYearId={section.academicYearId}
            students={students}
            studentId={urlFilters.studentId}
            onDirtyChange={setDirty}
          />
        </>
      )}
    </div>
  );
}
