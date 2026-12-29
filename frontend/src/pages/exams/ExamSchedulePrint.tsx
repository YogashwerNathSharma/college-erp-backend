
import React, { useState, useEffect, useRef } from "react";
import axios from "axios";
import toast from "react-hot-toast";
import { useNavigate, useSearchParams } from "react-router-dom";
import { getFullUrl } from "../../utils/url";
import { escapeHtml as esc } from "../../utils/printHelper";
import { ArrowLeft, Printer, Loader2 } from "lucide-react";

interface ScheduleItem {
  id: string;
  subjectId: string;
  subjectName: string;
  examDate: string;
  startTime: string;
  endTime: string;
  shift?: string;
}

interface ExamDetail {
  id: string;
  name: string;
  type: string;
  className: string;
  classId: string;
  startDate: string;
  endDate: string;
  schedules: ScheduleItem[];
}

interface SchoolInfo {
  schoolName: string;
  addressLine1?: string;
  logoUrl?: string;
}

const ExamSchedulePrint: React.FC = () => {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const examName = searchParams.get("examName") || "";
  const classFilter = searchParams.get("classId") || "";

  const token = localStorage.getItem("token");
  const headers = { Authorization: `Bearer ${token}` };
  const printRef = useRef<HTMLDivElement>(null);

  const [exams, setExams] = useState<ExamDetail[]>([]);
  const [schoolInfo, setSchoolInfo] = useState<SchoolInfo>({ schoolName: "" });
  const [loading, setLoading] = useState(true);
  const [selectedClass, setSelectedClass] = useState(classFilter);
  const [classes, setClasses] = useState<{ id: string; name: string }[]>([]);

  useEffect(() => {
    fetchData();
  }, []);

  const fetchData = async () => {
    setLoading(true);
    try {
      const [examsRes, siteRes, classRes] = await Promise.all([
        axios.get(getFullUrl("/api/exam"), { headers }),
        axios.get(getFullUrl("/api/site/site-content")).catch(() => ({
          data: { schoolName: "School" },
        })),
        axios.get(getFullUrl("/api/class"), { headers }),
      ]);

      const allExams = examsRes.data?.data || examsRes.data || [];
      setSchoolInfo(siteRes.data || { schoolName: "School" });
      setClasses(classRes.data?.data || classRes.data || []);

      // Filter exams by name if provided
      const filteredExams = examName
        ? allExams.filter((e: any) => e.name === examName)
        : allExams;

      // Speed: fetch every exam's schedule in parallel (was one by one).
      const examsWithSchedule: ExamDetail[] = await Promise.all(
        filteredExams.map(async (exam: any) => {
          try {
            const schedRes = await axios.get(getFullUrl(`/api/exam/${exam.id}/schedule`), { headers });
            return { ...exam, schedules: schedRes.data?.data || schedRes.data || [] };
          } catch {
            return { ...exam, schedules: [] };
          }
        })
      );

      setExams(examsWithSchedule);
    } catch (error) {
      toast.error("Failed to load exam schedule");
    } finally {
      setLoading(false);
    }
  };

  const handlePrint = () => {
    const printContents = printRef.current?.innerHTML;
    if (!printContents) return;

    const printWindow = window.open("", "_blank");
    if (!printWindow) return;

    printWindow.document.write(`
      <html>
        <head>
          <title>Exam Schedule - ${esc(examName || "All")}</title>
          <style>
            body { font-family: Arial, sans-serif; padding: 20px; color: #333; }
            .header { text-align: center; margin-bottom: 30px; border-bottom: 2px solid #333; padding-bottom: 15px; }
            .header img { max-height: 60px; margin-bottom: 8px; }
            .header h1 { margin: 0; font-size: 22px; }
            .header h2 { margin: 5px 0 0; font-size: 16px; font-weight: normal; color: #555; }
            .header p { margin: 3px 0 0; font-size: 12px; color: #777; }
            .class-section { margin-bottom: 30px; page-break-inside: avoid; }
            .class-title { font-size: 16px; font-weight: bold; margin-bottom: 10px; background: #f5f5f5; padding: 8px 12px; border-left: 4px solid #4f46e5; }
            table { width: 100%; border-collapse: collapse; margin-bottom: 15px; }
            th, td { border: 1px solid #ddd; padding: 8px 12px; text-align: left; font-size: 13px; }
            th { background: #4f46e5; color: white; font-weight: 600; }
            tr:nth-child(even) { background: #f9f9f9; }
            .footer { margin-top: 40px; text-align: center; font-size: 11px; color: #999; }
            @media print {
              .no-print { display: none; }
              body { padding: 0; }
            }
          </style>
        </head>
        <body>
          ${printContents}
          <div class="footer">
            Generated on ${new Date().toLocaleDateString("en-IN")} | ${esc(schoolInfo.schoolName)}
          </div>
        </body>
      </html>
    `);
    printWindow.document.close();
    printWindow.focus();
    setTimeout(() => printWindow.print(), 500);
  };

  const filteredExams = selectedClass
    ? exams.filter((e) => e.classId === selectedClass)
    : exams;

  const formatDate = (dateStr: string) => {
    if (!dateStr) return "-";
    const d = new Date(dateStr);
    return d.toLocaleDateString("en-IN", {
      day: "2-digit",
      month: "short",
      year: "numeric",
    });
  };

  const formatDay = (dateStr: string) => {
    if (!dateStr) return "";
    const d = new Date(dateStr);
    return d.toLocaleDateString("en-IN", { weekday: "short" });
  };

  // ─── Build combined school-style datesheet ───
  // Rows = exam dates, Columns = classes, Cell = that class's subject on that
  // date. This produces a single timetable (like a traditional school exam
  // datesheet) instead of one separate table per class.
  const normDate = (dateStr: string) =>
    dateStr ? new Date(dateStr).toISOString().split("T")[0] : "";

  // Distinct classes present in the current view (preserve class master order)
  const classesInView = React.useMemo(() => {
    const seen = new Map<string, string>();
    filteredExams.forEach((e) => {
      if (e.schedules && e.schedules.length > 0) {
        seen.set(e.classId, e.className || "N/A");
      }
    });
    // Order by the class master list when available
    const ordered = classes
      .filter((c) => seen.has(c.id))
      .map((c) => ({ id: c.id, name: c.name }));
    // Append any classes not found in the master list
    seen.forEach((name, id) => {
      if (!ordered.find((c) => c.id === id)) ordered.push({ id, name });
    });
    return ordered;
  }, [filteredExams, classes]);

  // Distinct, sorted exam dates across all classes in view
  const datesInView = React.useMemo(() => {
    const set = new Set<string>();
    filteredExams.forEach((e) =>
      e.schedules.forEach((s) => s.examDate && set.add(normDate(s.examDate)))
    );
    return Array.from(set).sort();
  }, [filteredExams]);

  // Lookup: "classId|date" -> schedule item (for subject/time/shift)
  const cellMap = React.useMemo(() => {
    const map = new Map<string, ScheduleItem>();
    filteredExams.forEach((e) =>
      e.schedules.forEach((s) => {
        if (s.examDate) map.set(`${e.classId}|${normDate(s.examDate)}`, s);
      })
    );
    return map;
  }, [filteredExams]);

  // Common time label for a date (first class that has a time on that date)
  const timeForDate = (date: string) => {
    for (const cls of classesInView) {
      const s = cellMap.get(`${cls.id}|${date}`);
      if (s && (s.startTime || s.endTime))
        return `${s.startTime || ""} — ${s.endTime || ""}`;
    }
    return "";
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center">
        <div className="flex items-center gap-3">
          <Loader2 className="w-8 h-8 animate-spin text-primary-600" />
          <span className="text-gray-600">Loading schedule...</span>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-50 p-6">
      <div className="max-w-5xl mx-auto">
        {/* Toolbar */}
        <div className="flex items-center justify-between mb-6">
          <div className="flex items-center gap-3">
            <button
              onClick={() => navigate("/exams")}
              className="p-2 text-gray-500 hover:text-gray-700 hover:bg-gray-100 rounded-lg transition-colors"
            >
              <ArrowLeft className="w-5 h-5" />
            </button>
            <div>
              <h1 className="text-2xl font-bold text-gray-900">
                Exam Schedule {examName ? `— ${examName}` : ""}
              </h1>
              <p className="text-sm text-gray-500">
                Class-wise exam timetable for print & distribution
              </p>
            </div>
          </div>
          <div className="flex items-center gap-3">
            {/* Class Filter */}
            <select
              value={selectedClass}
              onChange={(e) => setSelectedClass(e.target.value)}
              className="rounded-lg border-gray-300 shadow-sm focus:border-primary-500 focus:ring-primary-500 text-sm"
            >
              <option value="">All Classes</option>
              {classes.map((cls) => (
                <option key={cls.id} value={cls.id}>
                  {cls.name}
                </option>
              ))}
            </select>
            {/* Print Button */}
            <button
              onClick={handlePrint}
              className="inline-flex items-center gap-2 px-4 py-2 bg-primary-600 text-white rounded-lg hover:bg-primary-700 transition-colors text-sm font-medium shadow-sm"
            >
              <Printer className="w-4 h-4" />
              Print Schedule
            </button>
          </div>
        </div>

        {/* Printable Content */}
        <div
          ref={printRef}
          style={{
            background: "#ffffff",
            color: "#111827",
            padding: 24,
            borderRadius: 12,
            boxShadow: "0 1px 3px rgba(0,0,0,0.1)",
          }}
        >
          {/* Header with logo */}
          <div className="header" style={{ textAlign: "center", marginBottom: 24, borderBottom: "2px solid #333", paddingBottom: 15 }}>
            {schoolInfo.logoUrl && (
              <img
                src={schoolInfo.logoUrl}
                alt="Logo"
                style={{ maxHeight: 60, marginBottom: 8 }}
              />
            )}
            <h1 style={{ margin: 0, fontSize: 22 }}>{schoolInfo.schoolName}</h1>
            {schoolInfo.addressLine1 && (
              <p style={{ margin: "3px 0 0", fontSize: 12, color: "#777" }}>
                {schoolInfo.addressLine1}
              </p>
            )}
            <h2 style={{ margin: "8px 0 0", fontSize: 16, fontWeight: "normal" }}>
              Examination Schedule {examName ? `— ${examName}` : ""}
            </h2>
          </div>

          {/* Class-wise tables */}
          {filteredExams.length === 0 ? (
            <div className="text-center py-12 text-gray-400">
              <p>No exams found with schedule data.</p>
            </div>
          ) : (
            <div style={{ overflowX: "auto" }}>
              <table style={{ width: "100%", borderCollapse: "collapse" }}>
                <thead>
                  <tr>
                    <th style={{ border: "1px solid #ddd", padding: "8px 12px", background: "#4f46e5", color: "white", fontSize: 13, whiteSpace: "nowrap" }}>
                      Date
                    </th>
                    <th style={{ border: "1px solid #ddd", padding: "8px 12px", background: "#4f46e5", color: "white", fontSize: 13, whiteSpace: "nowrap" }}>
                      Day
                    </th>
                    <th style={{ border: "1px solid #ddd", padding: "8px 12px", background: "#4f46e5", color: "white", fontSize: 13, whiteSpace: "nowrap" }}>
                      Time
                    </th>
                    {classesInView.map((cls) => (
                      <th key={cls.id} style={{ border: "1px solid #ddd", padding: "8px 12px", background: "#4f46e5", color: "white", fontSize: 13, whiteSpace: "nowrap" }}>
                        {cls.name}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {datesInView.length === 0 ? (
                    <tr>
                      <td
                        colSpan={3 + classesInView.length}
                        style={{ border: "1px solid #ddd", padding: "16px", fontSize: 13, textAlign: "center", color: "#999" }}
                      >
                        No schedule dates added yet.
                      </td>
                    </tr>
                  ) : (
                    datesInView.map((date, idx) => (
                      <tr key={date} style={{ background: idx % 2 === 0 ? "white" : "#f9f9f9" }}>
                        <td style={{ border: "1px solid #ddd", padding: "8px 12px", fontSize: 13, fontWeight: 500, whiteSpace: "nowrap" }}>
                          {formatDate(date)}
                        </td>
                        <td style={{ border: "1px solid #ddd", padding: "8px 12px", fontSize: 13, whiteSpace: "nowrap" }}>
                          {formatDay(date)}
                        </td>
                        <td style={{ border: "1px solid #ddd", padding: "8px 12px", fontSize: 13, whiteSpace: "nowrap" }}>
                          {timeForDate(date) || "—"}
                        </td>
                        {classesInView.map((cls) => {
                          const s = cellMap.get(`${cls.id}|${date}`);
                          return (
                            <td key={cls.id} style={{ border: "1px solid #ddd", padding: "8px 12px", fontSize: 13, textAlign: "center", fontWeight: s ? 500 : 400 }}>
                              {s?.subjectName || "—"}
                            </td>
                          );
                        })}
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default ExamSchedulePrint;
