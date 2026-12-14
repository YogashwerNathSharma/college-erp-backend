import { useState, useEffect } from "react";
import axios from "axios";
import toast from "react-hot-toast";
import { getFullUrl } from "../../utils/url";
import { useUrlFilters, useBeforeUnloadWarning, confirmDiscard } from "../../hooks/useUrlFilters";
import { FiUsers } from "react-icons/fi";

interface ClassItem { id: string; name: string; section?: string; }
interface Student { id: string; firstName: string; lastName: string; rollNumber?: string; }
interface AttendanceRecord { studentId: string; status: "present" | "absent" | "late"; }
interface AcademicYear { id: string; name: string; isCurrent?: boolean; isActive?: boolean; status?: string; }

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

export default function MarkAttendancePage() {
  const [classes, setClasses] = useState<ClassItem[]>([]);
  const [academicYears, setAcademicYears] = useState<AcademicYear[]>([]);
  const [activeAcademicYearId, setActiveAcademicYearId] = useState("");
  const [selectedClass, setSelectedClass] = useState("");
  // Local (IST) calendar date, not UTC, so it matches the dashboard
  // Date lives in the URL (audit 4.2); class is the teacher's own section and
  // is auto-selected. Unsaved marks → warning before date change / refresh.
  const [urlFilters, setUrlFilter] = useUrlFilters({
    date: (() => {
      const t = new Date();
      return `${t.getFullYear()}-${String(t.getMonth() + 1).padStart(2, "0")}-${String(t.getDate()).padStart(2, "0")}`;
    })(),
  });
  const selectedDate = urlFilters.date;
  const [isDirty, setIsDirty] = useState(false);
  useBeforeUnloadWarning(isDirty);
  const setSelectedDate = (v: string) => {
    if (v === selectedDate || !confirmDiscard(isDirty)) return;
    setUrlFilter("date", v);
  };
  const [students, setStudents] = useState<Student[]>([]);
  const [records, setRecords] = useState<AttendanceRecord[]>([]);
  const [loading, setLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [isMarked, setIsMarked] = useState(false);
  const [classLoading, setClassLoading] = useState(true);

  useEffect(() => {
    Promise.all([
      axios.get(getFullUrl("/api/section/my-class"), { headers: getAuthHeaders() }),
      axios.get(getFullUrl("/api/academic"), { headers: getAuthHeaders() }),
    ]).then(([classRes, yearRes]) => {
      // Only the class-teacher section is shown (one section per teacher)
      const s = classRes.data?.data?.section;
      setClasses(s ? [{ id: s.classId, name: s.label || s.name, section: s.name, sectionId: s.id, academicYearId: s.academicYearId } as any] : []);
      if (s) setSelectedClass(s.classId);
      const yearData = yearRes.data?.data?.data || yearRes.data?.data || [];
      const years: AcademicYear[] = Array.isArray(yearData) ? yearData : [];
      setAcademicYears(years);
      const current = years.find((y) => y.isCurrent === true || y.isActive === true || y.status === "ACTIVE");
      if (current) setActiveAcademicYearId(current.id);
      else if (years.length > 0) setActiveAcademicYearId(years[0].id);
    }).catch(() => toast.error("Failed to load data")).finally(() => setClassLoading(false));
  }, []);

  useEffect(() => {
    if (!selectedClass) return;
    setLoading(true);
    const sectionId = classes.find((c: any) => c.id === selectedClass)?.sectionId;
    axios.get(getFullUrl("/api/students"), { headers: getAuthHeaders(), params: { sectionId } })
      .then((res) => {
        // Students API returns: { success, data: { students, total, page, totalPages } }
        const rawData = res.data?.data?.students || res.data?.data?.data || res.data?.data || [];
        const studentList: Student[] = Array.isArray(rawData) ? rawData : [];
        setStudents(studentList);
        const defaults = studentList.map((s) => ({ studentId: normalizeId(s), status: "present" as const }));
        setRecords(defaults);
        setIsDirty(false);
        setIsMarked(false);
        if (!sectionId) return;
        // If attendance for this date is already saved, show it so the teacher can edit it
        const ayId = (classes.find((c: any) => c.id === selectedClass) as any)?.academicYearId || activeAcademicYearId || undefined;
        return axios.get(getFullUrl("/api/attendance/class"), { headers: getAuthHeaders(), params: { classId: selectedClass, sectionId, date: selectedDate, academicYearId: ayId } })
          .then((r) => {
            const d = (r.data?.isMarked !== undefined ? r.data : r.data?.data) || {};
            const saved: any[] = Array.isArray(d.students) ? d.students : [];
            const byId = new Map(saved.filter((x) => x.status).map((x) => [String(x.studentId), String(x.status).toUpperCase()]));
            if (!d.isMarked && byId.size === 0) return;
            setRecords(defaults.map((def) => {
              const st = byId.get(String(def.studentId));
              return st ? { ...def, status: st === "ABSENT" ? ("absent" as const) : ("present" as const) } : def;
            }));
            setIsMarked(true);
          }).catch((e) => console.error("load saved attendance failed", e));
      }).catch(() => toast.error("Failed to load students")).finally(() => setLoading(false));
  }, [selectedClass, classes, selectedDate]);

  function updateStatus(studentId: string, status: "present" | "absent" | "late") {
    setIsDirty(true);
    setRecords((prev) => prev.map((r) => (r.studentId === studentId ? { ...r, status } : r)));
  }

  async function handleSubmit() {
    if (!selectedClass || records.length === 0) { toast.error("Please select a class and mark attendance"); return; }
    if (!activeAcademicYearId) { toast.error("No active academic year found. Please contact administration."); return; }
    const sectionId = classes.find((c: any) => c.id === selectedClass)?.sectionId;
    if (!sectionId) { toast.error("Your class section is not set. Contact admin."); return; }
    setSubmitting(true);
    try {
      // Backend contract: { classId, sectionId, academicYearId, date, students: [{ studentId, status: PRESENT|ABSENT }] }
      // "late" is not a backend status, so it is saved as PRESENT.
      const payload = {
        classId: selectedClass,
        sectionId,
        academicYearId: (classes.find((c: any) => c.id === selectedClass) as any)?.academicYearId || activeAcademicYearId,
        date: selectedDate,
        students: records.map((r) => ({
          studentId: r.studentId,
          status: r.status === "absent" ? "ABSENT" : "PRESENT",
        })),
      };
      if (isMarked) await axios.put(getFullUrl("/api/attendance/update"), payload, { headers: getAuthHeaders() });
      else await axios.post(getFullUrl("/api/attendance/mark"), payload, { headers: getAuthHeaders() });
      toast.success(isMarked ? "Attendance updated successfully!" : "Attendance marked successfully!");
      setIsMarked(true);
      setIsDirty(false);
    } catch (err: any) { toast.error(err?.response?.data?.message || "Failed to submit attendance"); }
    finally { setSubmitting(false); }
  }

  const statusColors: Record<string, string> = {
    present: "bg-green-100 text-green-700 border-green-300",
    absent: "bg-red-100 text-red-700 border-red-300",
    late: "bg-amber-100 text-amber-700 border-amber-300",
  };

  return (
    <div className="space-y-6">
      <h2 className="text-xl font-bold text-gray-800">Mark Attendance</h2>
      <div className="bg-white rounded-xl border border-gray-200 p-5">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Select Class</label>
            {classLoading ? <div className="h-10 bg-gray-100 rounded-lg animate-pulse" /> : (
              <select className="w-full px-3 py-2.5 border border-gray-300 rounded-lg text-sm focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500" value={selectedClass} onChange={(e) => setSelectedClass(e.target.value)}>
                <option value="">-- Select Class --</option>
                {classes.map((cls) => (<option key={normalizeId(cls)} value={normalizeId(cls)}>{cls.name} {cls.section ? `(${cls.section})` : ""}</option>))}
              </select>
            )}
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Date</label>
            <input type="date" className="w-full px-3 py-2.5 border border-gray-300 rounded-lg text-sm focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500" value={selectedDate} onChange={(e) => setSelectedDate(e.target.value)} />
          </div>
        </div>
      </div>

      {loading ? <Spinner /> : students.length > 0 ? (
        <div className="bg-white rounded-xl border border-gray-200 overflow-hidden">
          <div className="px-4 sm:px-5 py-4 border-b border-gray-100 flex flex-wrap items-center justify-between gap-2">
            <p className="text-sm font-medium text-gray-700">{students.length} student{students.length !== 1 ? "s" : ""}</p>
            <div className="flex gap-2">
              <button onClick={() => { setIsDirty(true); setRecords(records.map((r) => ({ ...r, status: "present" }))); }} className="text-xs px-3 py-1.5 bg-green-50 text-green-700 rounded-lg hover:bg-green-100">All Present</button>
              <button onClick={() => { setIsDirty(true); setRecords(records.map((r) => ({ ...r, status: "absent" }))); }} className="text-xs px-3 py-1.5 bg-red-50 text-red-700 rounded-lg hover:bg-red-100">All Absent</button>
            </div>
          </div>
          <div className="divide-y divide-gray-100 sm:max-h-[400px] sm:overflow-y-auto">
            {students.map((student) => {
              const sid = normalizeId(student);
              const record = records.find((r) => r.studentId === sid);
              return (
                <div key={sid} className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between px-4 sm:px-5 py-3 hover:bg-gray-50">
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-8 h-8 shrink-0 bg-indigo-100 rounded-full flex items-center justify-center text-xs font-bold text-indigo-600">{student.firstName?.[0] || "S"}</div>
                    <div className="min-w-0"><p className="text-sm font-medium text-gray-800 truncate">{student.lastName && student.lastName.trim().toLowerCase() !== student.firstName?.trim().toLowerCase() ? `${student.firstName} ${student.lastName}` : student.firstName}</p>{student.rollNumber && <p className="text-xs text-gray-500">Roll: {student.rollNumber}</p>}</div>
                  </div>
                  <div className="flex gap-1.5 w-full sm:w-auto shrink-0">
                    {(["present", "absent", "late"] as const).map((status) => (
                      <button key={status} onClick={() => updateStatus(sid, status)} className={`flex-1 sm:flex-none text-xs px-3 py-2 sm:py-1.5 rounded-lg border font-medium capitalize transition-all ${record?.status === status ? statusColors[status] : "bg-gray-50 text-gray-500 border-gray-200 hover:bg-gray-100"}`}>{status}</button>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
          <div className="px-5 py-4 border-t border-gray-100 bg-gray-50">
            <button onClick={handleSubmit} disabled={submitting} className="w-full sm:w-auto px-6 py-2.5 bg-indigo-600 text-white rounded-lg text-sm font-medium hover:bg-indigo-700 disabled:opacity-50 disabled:cursor-not-allowed transition-colors">{submitting ? "Submitting..." : isMarked ? "Update Attendance" : "Submit Attendance"}</button>
          </div>
        </div>
      ) : selectedClass ? (
        <div className="text-center py-12 text-gray-500 bg-white rounded-xl border border-gray-200"><FiUsers className="mx-auto text-4xl mb-3 text-gray-300" /><p>No students found in this class.</p></div>
      ) : null}
    </div>
  );
}
