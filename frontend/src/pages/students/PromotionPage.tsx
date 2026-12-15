

import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import axios from "axios";
import { getFullUrl } from "../../utils/url";

interface AcademicYear {
  id: string;
  name: string;
}
interface ClassItem {
  id: string;
  name: string;
}
interface Section {
  id: string;
  name: string;
}
interface EligibleStudent {
  id: string;
  studentId: string;
  student: {
    id: string;
    firstName: string;
    lastName: string;
    admissionNo: string;
    srNo: string;
    fatherName: string;
    gender: string;
  };
  class: { id: string; name: string };
  section: { id: string; name: string };
}

const PromotionPage = () => {
  const navigate = useNavigate();

  // Source filters
  const [fromYearId, setFromYearId] = useState("");
  const [fromClassId, setFromClassId] = useState("");
  const [fromSectionId, setFromSectionId] = useState("");

  // Target filters
  const [toYearId, setToYearId] = useState("");
  const [toClassId, setToClassId] = useState("");
  const [toSectionId, setToSectionId] = useState("");

  // Data
  const [academicYears, setAcademicYears] = useState<AcademicYear[]>([]);
  const [classes, setClasses] = useState<ClassItem[]>([]);
  const [fromSections, setFromSections] = useState<Section[]>([]);
  const [toSections, setToSections] = useState<Section[]>([]);
  const [eligibleStudents, setEligibleStudents] = useState<EligibleStudent[]>([]);
  const [selectedStudents, setSelectedStudents] = useState<string[]>([]);

  // UI state
  const [loading, setLoading] = useState(false);
  const [promoting, setPromoting] = useState(false);
  const [promotionType, setPromotionType] = useState("promotion");
  const [toast, setToast] = useState<{ message: string; type: "success" | "error" } | null>(null);
  const [promotionErrors, setPromotionErrors] = useState<string[]>([]);
  const [promotionSummary, setPromotionSummary] = useState<{ requested: number; attempted: number; skipped: number } | null>(null);
  
  // Promoted students history
  const [promotedHistory, setPromotedHistory] = useState<any[]>([]);
  const [historyLoading, setHistoryLoading] = useState(false);

  // Fetch academic years and classes
  useEffect(() => {
    const fetchData = async () => {
      try {
        const [yearRes, classRes] = await Promise.all([
          axios.get(getFullUrl("/api/academic")),
          axios.get(getFullUrl("/api/class?allYears=true")),
        ]);
        setAcademicYears(yearRes.data.data || []);
        setClasses(classRes.data.data || []);
      } catch (err) {
        console.error("Failed to load data:", err);
      }
    };
    fetchData();
    fetchPromotedHistory();
  }, []);

  // Fetch FROM sections when fromClassId changes
  useEffect(() => {
    if (!fromClassId) {
      setFromSections([]);
      return;
    }
    axios
      .get(`/api/section?classId=${fromClassId}&allYears=true`)
      .then((res) => setFromSections((res.data.data || []).filter((x: any) => x.isActive !== false)))
      .catch(() => setFromSections([]));
  }, [fromClassId]);

  // Fetch TO sections when toClassId changes
  useEffect(() => {
    if (!toClassId) {
      setToSections([]);
      return;
    }
    axios
      .get(`/api/section?classId=${toClassId}&allYears=true`)
      .then((res) => setToSections((res.data.data || []).filter((x: any) => x.isActive !== false)))
      .catch(() => setToSections([]));
  }, [toClassId]);

  // Promotion always goes from last year to a LATER year: find the year that follows `yearId`
  const startOf = (id: string) => new Date((academicYears.find((y) => y.id === id) as any)?.startDate || 0).getTime();
  const laterYears = (yearId: string) =>
    yearId ? academicYears.filter((y) => startOf(y.id) > startOf(yearId)).sort((a, b) => startOf(a.id) - startOf(b.id)) : academicYears;
  const handleFromYearChange = (yearId: string) => {
    setFromYearId(yearId);
    setFromClassId("");
    setFromSectionId("");
    setEligibleStudents([]);
    setSelectedStudents([]);
    // Connect to the next year automatically (the user can still pick another later year)
    const next = laterYears(yearId)[0];
    setToYearId(next ? next.id : "");
    setToClassId("");
    setToSectionId("");
  };

  // Fetch eligible students
  const fetchEligible = async () => {
    if (!fromClassId || !fromSectionId || !fromYearId) {
      showToast("Select all FROM fields (Year, Class, Section)", "error");
      return;
    }
    setLoading(true);
    try {
      const res = await axios.get(getFullUrl(`/api/students/promotion/eligible?classId=${fromClassId}&sectionId=${fromSectionId}&academicYearId=${fromYearId}`)
      );
      setEligibleStudents(res.data.data || []);
      setSelectedStudents([]);
      if ((res.data.data || []).length === 0) {
        showToast("No eligible students found in this class/section/year", "error");
      }
    } catch (err: any) {
      showToast(err.response?.data?.message || "Failed to fetch students", "error");
    } finally {
      setLoading(false);
    }
  };

  // Select all / deselect all
  const toggleSelectAll = () => {
    if (selectedStudents.length === eligibleStudents.length) {
      setSelectedStudents([]);
    } else {
      setSelectedStudents(eligibleStudents.map((e) => e.student.id));
    }
  };

  // Toggle individual student
  const toggleStudent = (studentId: string) => {
    setSelectedStudents((prev) =>
      prev.includes(studentId)
        ? prev.filter((id) => id !== studentId)
        : [...prev, studentId]
    );
  };

  // PROMOTE SELECTED STUDENTS
  const handlePromote = async () => {
    if (!toClassId || !toSectionId || !toYearId) {
      showToast("Select all TO fields (Year, Class, Section)", "error");
      return;
    }
    if (selectedStudents.length === 0) {
      showToast("Select at least one student", "error");
      return;
    }

    setPromotionErrors([]);
    setPromotionSummary(null);
    setPromoting(true);
    try {
      const res = await axios.post(getFullUrl("/api/students/promote/bulk"), {
        fromClassId,
        fromSectionId,
        fromYearId,
        toClassId,
        toSectionId,
        toYearId,
        studentIds: selectedStudents,
        promotionType,
      });

      const data = res.data.data;
      setPromotionErrors(Array.isArray(data.errors) ? data.errors : []);
      setPromotionSummary({
        requested: Number(data.requested ?? (data.promoted || 0) + (data.failed || 0)),
        attempted: Number(data.attempted ?? (data.promoted || 0) + (data.failed || 0)),
        skipped: Number(data.skipped || 0),
      });
      showToast(
        `Promoted: ${data.promoted}, Failed: ${data.failed}`,
        data.failed > 0 ? "error" : "success"
      );

      fetchEligible();
      fetchPromotedHistory();
    } catch (err: any) {
      showToast(err.response?.data?.message || "Promotion failed", "error");
    } finally {
      setPromoting(false);
    }
  };

  // PROMOTE ALL (entire class)
  const handlePromoteAll = async () => {
    if (!toClassId || !toSectionId || !toYearId) {
      showToast("Select all TO fields (Year, Class, Section)", "error");
      return;
    }
    if (eligibleStudents.length === 0) {
      showToast("No students to promote", "error");
      return;
    }

    if (!confirm(`Promote ALL ${eligibleStudents.length} students? This cannot be easily undone for bulk operations.`)) {
      return;
    }

    setPromotionErrors([]);
    setPromotionSummary(null);
    setPromoting(true);
    try {
      const res = await axios.post(getFullUrl("/api/students/promote/bulk"), {
        fromClassId,
        fromSectionId,
        fromYearId,
        toClassId,
        toSectionId,
        toYearId,
        // Omitted studentIds explicitly means Promote All.
        promotionType,
      });

      const data = res.data.data;
      setPromotionErrors(Array.isArray(data.errors) ? data.errors : []);
      setPromotionSummary({
        requested: Number(data.requested ?? (data.promoted || 0) + (data.failed || 0)),
        attempted: Number(data.attempted ?? (data.promoted || 0) + (data.failed || 0)),
        skipped: Number(data.skipped || 0),
      });
      showToast(
        `Promoted: ${data.promoted}, Failed: ${data.failed}`,
        data.failed > 0 ? "error" : "success"
      );
      setEligibleStudents([]);
      setSelectedStudents([]);
      fetchPromotedHistory();
    } catch (err: any) {
      showToast(err.response?.data?.message || "Bulk promotion failed", "error");
    } finally {
      setPromoting(false);
    }
  };

  const showToast = (message: string, type: "success" | "error") => {
    setToast({ message, type });
    setTimeout(() => setToast(null), 4000);
  };

  // Take a student back: reverses the promotion (old enrollment becomes active again)
  const [undoingId, setUndoingId] = useState("");
  const handleUndo = async (promotionId: string, name: string) => {
    if (!promotionId) return;
    if (!window.confirm(`Take "${name}" back to the previous class?\nThe promotion will be reversed.`)) return;
    setUndoingId(promotionId);
    try {
      await axios.post(getFullUrl(`/api/students/promote/undo/${promotionId}`), {});
      showToast(`${name} moved back to the previous class`, "success");
      await fetchPromotedHistory();
      setEligibleStudents([]);
      setSelectedStudents([]);
    } catch (err: any) {
      showToast(err.response?.data?.message || "Could not undo this promotion", "error");
    } finally {
      setUndoingId("");
    }
  };

  // Fetch promoted students history
  const fetchPromotedHistory = async () => {
    setHistoryLoading(true);
    try {
      const res = await axios.get(getFullUrl("/api/students/reports/promotion"), {
        headers: { Authorization: `Bearer ${localStorage.getItem("token")}` },
      });
      setPromotedHistory(res.data.data?.report || []);
    } catch (err) {
      console.error("Failed to fetch promotion history:", err);
    } finally {
      setHistoryLoading(false);
    }
  };

  // Group promoted history by toClass
  const groupedByClass = promotedHistory.reduce((acc: Record<string, any[]>, item: any) => {
    const key = item.toClass || "Unknown";
    if (!acc[key]) acc[key] = [];
    acc[key].push(item);
    return acc;
  }, {});

  return (
    <div className="p-6 max-w-7xl mx-auto">
      {/* Toast */}
      {toast && (
        <div
          className={`fixed top-4 right-4 z-50 px-4 py-3 rounded-lg shadow-lg text-white ${
            toast.type === "success" ? "bg-green-600" : "bg-red-600"
          }`}
        >
          {toast.message}
        </div>
      )}

      {promotionSummary && (
        <div className="mb-4 rounded-lg border border-blue-200 bg-blue-50 p-4 text-sm text-blue-900 dark:border-blue-800 dark:bg-blue-950 dark:text-blue-100">
          <div className="font-semibold">Bulk promotion result</div>
          <div className="mt-1">
            Requested: {promotionSummary.requested} · Attempted: {promotionSummary.attempted} · Skipped: {promotionSummary.skipped}
          </div>
          {promotionErrors.length > 0 && (
            <div className="mt-3">
              <div className="mb-1 font-semibold">Failed / skipped student details</div>
              <ul className="max-h-56 list-disc space-y-1 overflow-y-auto pl-5">
                {promotionErrors.map((error, index) => (
                  <li key={`${index}-${error}`}>{error}</li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}

      {/* Header */}
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-2xl font-bold text-gray-800 dark:text-gray-100">🎓 Student Promotion</h1>
          <p className="text-gray-500 dark:text-gray-400 text-sm mt-1">
            Promote students from one class/year to another
          </p>
        </div>
        <button
          onClick={() => navigate("/students")}
          className="px-4 py-2 bg-gray-200 dark:bg-[var(--surface-overlay)] dark:text-gray-200 rounded-lg hover:bg-gray-300 dark:hover:bg-gray-600"
        >
          ← Back to Students
        </button>
      </div>

      {/* FROM and TO Selection */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 mb-6">
        {/* FROM */}
        <div className="bg-white dark:bg-[var(--surface-raised)] p-5 rounded-xl shadow border border-orange-200 dark:border-orange-800">
          <h2 className="text-lg font-semibold text-orange-700 dark:text-orange-400 mb-4">📤 FROM (Current)</h2>
          <div className="space-y-3">
            <select
              value={fromYearId}
              onChange={(e) => handleFromYearChange(e.target.value)}
              className="w-full px-3 py-2 border dark:border-[var(--border)] dark:bg-[var(--surface-overlay)] dark:text-gray-100 rounded-lg focus:ring-2 focus:ring-orange-300"
            >
              <option value="">Select Academic Year</option>
              {academicYears.map((y) => (
                <option key={y.id} value={y.id}>{y.name}</option>
              ))}
            </select>
            <select
              value={fromClassId}
              onChange={(e) => { setFromClassId(e.target.value); setFromSectionId(""); }}
              className="w-full px-3 py-2 border dark:border-[var(--border)] dark:bg-[var(--surface-overlay)] dark:text-gray-100 rounded-lg focus:ring-2 focus:ring-orange-300"
            >
              <option value="">Select Class</option>
              {classes.filter((c: any) => !fromYearId || c.academicYearId === fromYearId).map((c) => (
                <option key={c.id} value={c.id}>{c.name}</option>
              ))}
            </select>
            <select
              value={fromSectionId}
              onChange={(e) => setFromSectionId(e.target.value)}
              className="w-full px-3 py-2 border dark:border-[var(--border)] dark:bg-[var(--surface-overlay)] dark:text-gray-100 rounded-lg focus:ring-2 focus:ring-orange-300"
            >
              <option value="">Select Section</option>
              {fromSections.map((s) => (
                <option key={s.id} value={s.id}>{s.name}</option>
              ))}
            </select>
          </div>
          <button
            onClick={fetchEligible}
            disabled={loading}
            className="mt-4 w-full px-4 py-2 bg-orange-600 text-white rounded-lg hover:bg-orange-700 dark:bg-orange-500 dark:hover:bg-orange-600 disabled:opacity-50"
          >
            {loading ? "Loading..." : "🔍 Find Eligible Students"}
          </button>
        </div>

        {/* TO */}
        <div className="bg-white dark:bg-[var(--surface-raised)] p-5 rounded-xl shadow border border-green-200 dark:border-green-800">
          <h2 className="text-lg font-semibold text-green-700 dark:text-green-400 mb-4">📥 TO (Promote To)</h2>
          <div className="space-y-3">
            <select
              value={toYearId}
              onChange={(e) => { setToYearId(e.target.value); setToClassId(""); setToSectionId(""); }}
              className="w-full px-3 py-2 border dark:border-[var(--border)] dark:bg-[var(--surface-overlay)] dark:text-gray-100 rounded-lg focus:ring-2 focus:ring-green-300"
            >
              <option value="">
                {fromYearId && laterYears(fromYearId).length === 0
                  ? "No later year - create the next Academic Year first"
                  : "Select Academic Year"}
              </option>
              {laterYears(fromYearId).map((y) => (
                <option key={y.id} value={y.id}>{y.name}</option>
              ))}
            </select>
            <select
              value={toClassId}
              onChange={(e) => { setToClassId(e.target.value); setToSectionId(""); }}
              className="w-full px-3 py-2 border dark:border-[var(--border)] dark:bg-[var(--surface-overlay)] dark:text-gray-100 rounded-lg focus:ring-2 focus:ring-green-300"
            >
              <option value="">Select Class</option>
              {classes.filter((c: any) => !toYearId || c.academicYearId === toYearId).map((c) => (
                <option key={c.id} value={c.id}>{c.name}</option>
              ))}
            </select>
            <select
              value={toSectionId}
              onChange={(e) => setToSectionId(e.target.value)}
              className="w-full px-3 py-2 border dark:border-[var(--border)] dark:bg-[var(--surface-overlay)] dark:text-gray-100 rounded-lg focus:ring-2 focus:ring-green-300"
            >
              <option value="">Select Section</option>
              {toSections.map((s) => (
                <option key={s.id} value={s.id}>{s.name}</option>
              ))}
            </select>
          </div>

          {/* Promotion Type */}
          <div className="mt-4">
            <label className="text-sm font-medium text-gray-600 dark:text-gray-400 mb-1 block">Promotion Type:</label>
            <select
              value={promotionType}
              onChange={(e) => setPromotionType(e.target.value)}
              className="w-full px-3 py-2 border dark:border-[var(--border)] dark:bg-[var(--surface-overlay)] dark:text-gray-100 rounded-lg"
            >
              <option value="promotion">Normal Promotion (Next Class)</option>
              <option value="jump">Jump/Skip Class</option>
              <option value="detention">Detention (Same Class, Repeat)</option>
            </select>
          </div>
        </div>
      </div>

      {/* Eligible Students Table */}
      {eligibleStudents.length > 0 && (
        <div className="bg-white dark:bg-[var(--surface-raised)] rounded-xl shadow dark:shadow-none dark:border dark:border-[var(--border)] overflow-hidden">
          <div className="p-4 border-b dark:border-[var(--border)] flex items-center justify-between bg-gray-50 dark:bg-[var(--surface-overlay)]">
            <div className="flex items-center gap-4">
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={selectedStudents.length === eligibleStudents.length}
                  onChange={toggleSelectAll}
                  className="w-4 h-4"
                />
                <span className="text-sm font-medium dark:text-gray-200">
                  Select All ({eligibleStudents.length} students)
                </span>
              </label>
              {selectedStudents.length > 0 && (
                <span className="text-sm text-primary-600 font-medium">
                  {selectedStudents.length} selected
                </span>
              )}
            </div>
            <div className="flex gap-3">
              <button
                onClick={handlePromote}
                disabled={promoting || selectedStudents.length === 0}
                className="px-4 py-2 bg-primary-600 text-white rounded-lg hover:bg-primary-700 disabled:opacity-50 text-sm"
              >
                {promoting ? "Promoting..." : `Promote Selected (${selectedStudents.length})`}
              </button>
              <button
                onClick={handlePromoteAll}
                disabled={promoting}
                className="px-4 py-2 bg-green-600 text-white rounded-lg hover:bg-green-700 disabled:opacity-50 text-sm"
              >
                {promoting ? "Promoting..." : `Promote ALL (${eligibleStudents.length})`}
              </button>
            </div>
          </div>

          <table className="w-full text-sm">
            <thead className="bg-gray-100 dark:bg-[var(--surface-overlay)]">
              <tr>
                <th className="p-3 text-left w-10 dark:text-gray-300"></th>
                <th className="p-3 text-left dark:text-gray-300">#</th>
                <th className="p-3 text-left dark:text-gray-300">Admission No</th>
                <th className="p-3 text-left dark:text-gray-300">Student Name</th>
                <th className="p-3 text-left dark:text-gray-300">Father Name</th>
                <th className="p-3 text-left dark:text-gray-300">Gender</th>
                <th className="p-3 text-left dark:text-gray-300">SR No</th>
              </tr>
            </thead>
            <tbody className="dark:text-gray-300">
              {eligibleStudents.map((e, idx) => (
                <tr
                  key={e.id}
                  className={`border-b dark:border-[var(--border)] hover:bg-gray-50 dark:hover:bg-[var(--surface-overlay)] ${
                    selectedStudents.includes(e.student.id) ? "bg-indigo-50 dark:bg-indigo-950/40" : ""
                  }`}
                >
                  <td className="p-3">
                    <input
                      type="checkbox"
                      checked={selectedStudents.includes(e.student.id)}
                      onChange={() => toggleStudent(e.student.id)}
                      className="w-4 h-4"
                    />
                  </td>
                  <td className="p-3">{idx + 1}</td>
                  <td className="p-3 font-mono text-xs">{e.student.admissionNo}</td>
                  <td className="p-3 font-medium">
                    {e.student.firstName} {e.student.lastName}
                  </td>
                  <td className="p-3">{e.student.fatherName}</td>
                  <td className="p-3">{e.student.gender}</td>
                  <td className="p-3">{e.student.srNo || "-"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Empty state */}
      {eligibleStudents.length === 0 && !loading && (
        <div className="bg-white dark:bg-[var(--surface-raised)] rounded-xl shadow dark:shadow-none dark:border dark:border-[var(--border)] p-12 text-center text-gray-500 dark:text-gray-400">
          <p className="text-4xl mb-3">📋</p>
          <p className="text-lg font-medium dark:text-gray-300">Select FROM Year, Class & Section</p>
          <p className="text-sm mt-1">Then click "Find Eligible Students" to see who can be promoted</p>
        </div>
      )}

      {/* ═══════════════════════════════════════════════════════════════
          PROMOTED STUDENTS HISTORY (Grouped by Class)
      ═══════════════════════════════════════════════════════════════ */}
      <div className="mt-8">
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-xl font-bold text-gray-800 dark:text-gray-100">📋 Promoted Students</h2>
          <button
            onClick={fetchPromotedHistory}
            className="px-3 py-1.5 text-sm bg-gray-200 dark:bg-gray-700 dark:text-gray-200 rounded-lg hover:bg-gray-300 dark:hover:bg-gray-600"
          >
            🔄 Refresh
          </button>
        </div>

        {historyLoading ? (
          <div className="text-center py-8 text-gray-500">Loading promotion history...</div>
        ) : promotedHistory.length === 0 ? (
          <div className="text-center py-8 bg-white dark:bg-[var(--surface-raised)] rounded-xl shadow dark:shadow-none dark:border dark:border-[var(--border)]">
            <p className="text-gray-500 dark:text-gray-400">No promotions recorded yet</p>
          </div>
        ) : (
          <div className="space-y-4">
            {Object.entries(groupedByClass).map(([className, students]) => (
              <div key={className} className="bg-white dark:bg-[var(--surface-raised)] rounded-xl shadow dark:shadow-none dark:border dark:border-[var(--border)] overflow-hidden">
                <div className="px-4 py-3 bg-green-50 dark:bg-green-900/20 border-b dark:border-[var(--border)] flex items-center justify-between">
                  <h3 className="font-semibold text-green-800 dark:text-green-400">
                    📚 Promoted to: {className}
                  </h3>
                  <span className="text-xs bg-green-100 dark:bg-green-800/30 text-green-700 dark:text-green-300 px-2 py-1 rounded-full font-medium">
                    {(students as any[]).length} students
                  </span>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead className="bg-gray-50 dark:bg-[var(--surface-overlay)]">
                      <tr>
                        <th className="p-3 text-left text-xs font-medium text-gray-500 dark:text-gray-400">#</th>
                        <th className="p-3 text-left text-xs font-medium text-gray-500 dark:text-gray-400">Student Name</th>
                        <th className="p-3 text-left text-xs font-medium text-gray-500 dark:text-gray-400">Admission No</th>
                        <th className="p-3 text-left text-xs font-medium text-gray-500 dark:text-gray-400">From Class</th>
                        <th className="p-3 text-left text-xs font-medium text-gray-500 dark:text-gray-400">To Section</th>
                        <th className="p-3 text-left text-xs font-medium text-gray-500 dark:text-gray-400">Type</th>
                        <th className="p-3 text-left text-xs font-medium text-gray-500 dark:text-gray-400">Date</th>
                        <th className="p-3 text-left text-xs font-medium text-gray-500 dark:text-gray-400">Status</th>
                        <th className="p-3 text-left text-xs font-medium text-gray-500 dark:text-gray-400">Action</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y dark:divide-[var(--border)]">
                      {(students as any[]).map((s, idx) => (
                        <tr key={idx} className="hover:bg-gray-50 dark:hover:bg-gray-800/30">
                          <td className="p-3 text-gray-500 dark:text-gray-400">{idx + 1}</td>
                          <td className="p-3 font-medium text-gray-900 dark:text-gray-100">{s.studentName}</td>
                          <td className="p-3 text-gray-600 dark:text-gray-300">{s.admissionNo}</td>
                          <td className="p-3 text-gray-600 dark:text-gray-300">{s.fromClass} - {s.fromSection}</td>
                          <td className="p-3 text-gray-600 dark:text-gray-300">{s.toSection}</td>
                          <td className="p-3">
                            <span className={`px-2 py-0.5 rounded-full text-xs font-medium ${
                              s.promotionType === "detention" 
                                ? "bg-red-100 text-red-700 dark:bg-red-900/30 dark:text-red-400" 
                                : "bg-green-100 text-green-700 dark:bg-green-900/30 dark:text-green-400"
                            }`}>
                              {s.promotionType === "detention" ? "Detained" : s.promotionType === "jump" ? "Jump" : "Promoted"}
                            </span>
                          </td>
                          <td className="p-3 text-gray-500 dark:text-gray-400 text-xs">
                            {new Date(s.date).toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" })}
                          </td>
                          <td className="p-3">
                            <span className={`px-2 py-0.5 rounded-full text-xs font-medium ${s.status === "UNDONE" ? "bg-gray-100 text-gray-700 dark:bg-gray-700 dark:text-gray-200" : "bg-green-100 text-green-700 dark:bg-green-900/30 dark:text-green-400"}`}>
                              {s.status === "UNDONE" ? "Undone" : "Active"}
                            </span>
                            {s.undoneAt && (
                              <div className="mt-1 text-xs text-gray-500">
                                {new Date(s.undoneAt).toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" })}
                              </div>
                            )}
                          </td>
                          <td className="p-3">
                            {s.status === "UNDONE" ? (
                              <span className="text-xs text-gray-500">Already undone</span>
                            ) : (
                              <button
                                type="button"
                                disabled={!s.promotionId || undoingId === s.promotionId}
                                onClick={() => handleUndo(s.promotionId, s.studentName)}
                                className="px-3 py-1 text-xs font-semibold rounded-lg border border-red-300 text-red-700 hover:bg-red-50 disabled:opacity-50 disabled:cursor-not-allowed"
                              >
                                {undoingId === s.promotionId ? "Moving back..." : "↩ Take back"}
                              </button>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};

export default PromotionPage;


