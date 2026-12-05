import { createContext, useContext, useState, useEffect, useCallback, ReactNode } from "react";
import axios from "axios";
import { getFullUrl } from "../utils/url";

//////////////////////////////////////////////////////
// Teacher's "my-class" section, shared across the whole Teacher Portal.
//
// Every teacher page (Dashboard, My Students, Student Fees, Mark Attendance,
// Enter Marks, Enter Skill...) used to call GET /api/section/my-class on its
// own mount \u2014 one extra network round trip per page navigation, which is
// the main cause of the portal feeling slow to open. This context fetches it
// ONCE when the teacher layout mounts and shares the result with every page.
//////////////////////////////////////////////////////

export interface TeacherSection {
  id: string;
  name: string;
  classId: string;
  academicYearId: string;
  label: string;
}

interface TeacherSectionContextType {
  section: TeacherSection | null;
  isClassTeacher: boolean;
  loading: boolean;
  refetch: () => Promise<void>;
}

const TeacherSectionContext = createContext<TeacherSectionContextType | null>(null);

export function TeacherSectionProvider({ children }: { children: ReactNode }) {
  const [section, setSection] = useState<TeacherSection | null>(null);
  const [isClassTeacher, setIsClassTeacher] = useState(false);
  const [loading, setLoading] = useState(true);

  const fetchSection = useCallback(async () => {
    setLoading(true);
    try {
      const token = localStorage.getItem("token");
      const res = await axios.get(getFullUrl("/api/section/my-class"), {
        headers: { Authorization: `Bearer ${token}` },
      });
      const d = res.data?.data;
      setSection(d?.section || null);
      setIsClassTeacher(!!d?.isClassTeacher);
    } catch {
      setSection(null);
      setIsClassTeacher(false);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchSection();
  }, [fetchSection]);

  return (
    <TeacherSectionContext.Provider value={{ section, isClassTeacher, loading, refetch: fetchSection }}>
      {children}
    </TeacherSectionContext.Provider>
  );
}

export function useTeacherSection() {
  const context = useContext(TeacherSectionContext);
  if (!context) {
    throw new Error("useTeacherSection must be used within TeacherSectionProvider");
  }
  return context;
}
