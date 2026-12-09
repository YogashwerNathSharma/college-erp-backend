
const LIFE_SKILL_ITEMS = [
  "Class Teacher Observation",
  "Participate in out door activities",
  "Participate in class activities",
  "Attendance during PTM",
  "Neatness",
  "Helpful",
  "Self Contest",
  "Discipline",
  "Dance",
  "Music",
  "Creativity",
  "Activity/Project",
];

const HEALTH_ITEMS = ["Height", "Weight", "Blood Group", "Dental Hygiene"];
const PROMOTION_ITEMS = ["Passed and Promoted to Class", "School Reopen"];


import { getFullUrl } from "../../utils/url";
import React, { useEffect, useState, useRef } from "react";
import html2canvas from "html2canvas";
import { jsPDF } from "jspdf";
import { useParams, useSearchParams } from "react-router-dom";
import axios from "axios";
import { API_BASE_URL as CENTRAL_API_URL } from "../../config/api";
import ScaleToFit from "../../components/ScaleToFit";
import PrintSignature from "../../components/PrintSignature";

// ============================================================
// Types
// ============================================================
interface TenantInfo {
  name: string;
  address: string;
  logoUrl: string;
  phone: string;
  affiliationNo?: string;
}

interface StudentInfo {
  name: string;
  admissionNo: string;
  className: string;
  section?: string;
  fatherName: string;
  motherName?: string;
  rollNo?: string;
  dob?: string;
  photoUrl?: string;
  house?: string;
}

interface ExamInfo {
  id: string;
  name: string;
  type: string;
  totalMaxMarks: number;
  obtainedMarks?: number;
  percentage?: number;
  grade?: string | null;
}

interface ExamMarkEntry {
  examId: string;
  marks: number;
  maxMarks: number;
  grade: string | null;
  isAbsent: boolean;
  attendanceStatus?: string;
}

interface SubjectReport {
  subjectName: string;
  examMarks: ExamMarkEntry[];
  totalMarks: number;
  totalMaxMarks: number;
  percentage: number;
  finalGrade: string | null;
}

interface GrandTotal {
  totalMarks: number;
  totalMaxMarks: number;
  percentage: number;
  grade: string | null;
  rank: number;
}

interface ReportData {
  tenant: TenantInfo;
  student: StudentInfo;
  academicYear: string;
  exams: ExamInfo[];
  subjects: SubjectReport[];
  grandTotal: GrandTotal;
}

// ============================================================
// API Config
// ============================================================
const API_BASE_URL = `${CENTRAL_API_URL}/api`;

const apiClient = axios.create({
  baseURL: API_BASE_URL,
  headers: {
    "Content-Type": "application/json",
  },
});

// Read the token on every request (not once at module load), so a page
// opened right after login still sends a valid Authorization header.
apiClient.interceptors.request.use((config) => {
  const token = localStorage.getItem("token");
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});


// ============================================================
// Component
// ============================================================
const ConsolidatedReportCard: React.FC = () => {
  const { studentId } = useParams<{ studentId: string }>();
  const [searchParams, setSearchParams] = useSearchParams();
  const academicYearId = searchParams.get("academicYearId") || "";
  const classId = searchParams.get("classId") || "";
  // "half-yearly" = FA terms + first SA/half-yearly term only (e.g. FA1,
  // FA2, SA1). "full" (default) = every term for the year (Annual).
  const scope = searchParams.get("scope") === "half-yearly" ? "half-yearly" : "full";

  // Template toggle — "consolidated-grade" (default) shows grades,
  // "consolidated-no-grade" hides all grade columns/rows.
  const template = searchParams.get("template") || "consolidated-grade";
  const showGrade = !template.includes("no-grade");

  const [reportData, setReportData] = useState<ReportData | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [showWatermark, setShowWatermark] = useState<boolean>(true);
  const [schoolNameColor, setSchoolNameColor] = useState<string>("#167d3f");
  // Print scale — shrinks the whole report (via CSS zoom) ONLY when printing,
  // so a long report (many subjects/skills) can still be forced onto one A4 page.
  const [printScale, setPrintScale] = useState<string>("1");
  const printRef = useRef<HTMLDivElement>(null);
  const [downloadingPdf, setDownloadingPdf] = useState(false);
  const [isMobile] = useState(() =>
    /Android|iPhone|iPad|iPod/i.test(navigator.userAgent) || window.innerWidth < 768
  );

  useEffect(() => {
    const fetchReport = async () => {
      try {
        setLoading(true);
        setError(null);
        const response = await apiClient.get(
          `/exam/consolidated-report/${studentId}`,
          { params: { academicYearId, classId, scope } }
        );

        if (response.data.success) {
          setReportData(response.data.data);
        } else {
          setError(response.data.message || "Failed to fetch report");
        }
      } catch (err: any) {
        setError(
          err.response?.data?.message || err.message || "Failed to fetch consolidated report"
        );
      } finally {
        setLoading(false);
      }
    };
    if (studentId && academicYearId && classId) {
      fetchReport();
    }
  }, [studentId, academicYearId, classId, scope]);

  const handlePrint = () => {
    if (isMobile) {
      // Mobile: direct print (no popup — popups are blocked on mobile)
      window.print();
    } else {
      window.print();
    }
  };

  const handleDownloadPdf = async () => {
    const el = printRef.current;
    if (!el) return;

    setDownloadingPdf(true);
    try {
      const canvas = await html2canvas(el, {
        scale: 2,
        useCORS: true,
        allowTaint: true,
        backgroundColor: "#ffffff",
      });
      const imgData = canvas.toDataURL("image/png");
      const pdf = new jsPDF("p", "mm", "a4");
      const pdfWidth = pdf.internal.pageSize.getWidth();
      const pdfHeight = (canvas.height * pdfWidth) / canvas.width;
      pdf.addImage(imgData, "PNG", 0, 0, pdfWidth, pdfHeight);
      pdf.save(`Consolidated-Report-${reportData?.student?.name || "student"}.pdf`);
    } catch (error) {
      console.error("PDF generation failed:", error);
    } finally {
      setDownloadingPdf(false);
    }
  };

  // ============================================================
  // Render States
  // ============================================================
  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-screen">
        <div className="flex flex-col items-center gap-3">
          <div className="w-10 h-10 border-4 border-primary-500 border-t-transparent rounded-full animate-spin"></div>
          <p className="text-gray-600 text-sm">Loading report card...</p>
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="flex items-center justify-center min-h-screen">
        <div className="bg-red-50 border border-red-200 rounded-lg p-6 max-w-md">
          <h3 className="text-red-800 font-semibold text-lg mb-2">Error</h3>
          <p className="text-red-600">{error}</p>
        </div>
      </div>
    );
  }

  if (!reportData) {
    return (
      <div className="flex items-center justify-center min-h-screen">
        <p className="text-gray-500">No report data available.</p>
      </div>
    );
  }

  const { tenant, student, academicYear, exams, subjects, grandTotal } = reportData;
  const logoUrl = getFullUrl(tenant.logoUrl);
  const studentPhotoUrl = getFullUrl(student.photoUrl);

  // ============================================================
  // Main Render — R.M.S. Academy style
  // ============================================================
  const pct = Number(grandTotal.percentage) || 0;
  // Result + division come from the backend (same subject rule as Results):
  // FAIL if any subject failed; division only when PASS.
  const toRoman = (d?: string | null) => (d === "First" ? "I" : d === "Second" ? "II" : d === "Third" ? "III" : "—");
  const resultStatus: string = (grandTotal as any).status ?? (pct >= 33 ? "PASS" : "FAIL");
  const resultLabel = resultStatus === "PASS" ? "Pass" : resultStatus === "FAIL" ? "Fail" : "—";
  const divisionLabel = (grandTotal as any).status !== undefined ? toRoman((grandTotal as any).division) : (pct >= 60 ? "I" : pct >= 45 ? "II" : pct >= 33 ? "III" : "—");
  const examDivisionLabel = (exam: any) => (exam?.status !== undefined ? toRoman(exam.division) : divisionLabel);

  // Grade granularity — which exam's Grade column (and the Grand Total's
  // Final grade) is shown. Only meaningful when template = "With Grade";
  // if the template is "Without Grade" this stays off for every key.
  // Selection is kept in the URL as "gradeFor=<examId>,<examId>,final" so
  // it survives reloads; when the param is absent, everything defaults to
  // ON (every listed exam + Final), matching the old all-or-nothing behavior.
  const allGradeKeys = [...exams.map((e) => e.id), "final"];
  const gradeForRaw = searchParams.get("gradeFor");
  const selectedGradeKeys = gradeForRaw !== null ? gradeForRaw.split(",").filter(Boolean) : allGradeKeys;
  const isGradeOn = (key: string) => showGrade && selectedGradeKeys.includes(key);
  const toggleGradeKey = (key: string) => {
    const current = gradeForRaw !== null ? gradeForRaw.split(",").filter(Boolean) : allGradeKeys;
    const updated = current.includes(key) ? current.filter((k) => k !== key) : [...current, key];
    const next = new URLSearchParams(searchParams);
    next.set("gradeFor", updated.join(","));
    setSearchParams(next);
  };

  return (
    <>
      {/* Print/Download buttons */}
      <div className="print:hidden fixed top-4 right-4 z-[100] flex items-center gap-2">
        {isMobile && (
          <button
            onClick={handleDownloadPdf}
            disabled={downloadingPdf}
            className="bg-green-600 hover:bg-green-700 text-white px-3 md:px-4 py-2 md:py-2.5 rounded-lg shadow-lg flex items-center gap-2 transition-colors disabled:opacity-50"
          >
            <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5" viewBox="0 0 20 20" fill="currentColor">
              <path fillRule="evenodd" d="M3 17a1 1 0 011-1h12a1 1 0 110 2H4a1 1 0 01-1-1zm3.293-7.707a1 1 0 011.414 0L9 10.586V3a1 1 0 112 0v7.586l1.293-1.293a1 1 0 111.414 1.414l-3 3a1 1 0 01-1.414 0l-3-3a1 1 0 010-1.414z" clipRule="evenodd" />
            </svg>
            {downloadingPdf ? "..." : "PDF"}
          </button>
        )}
        <button
          onClick={handlePrint}
          className="bg-primary-600 hover:bg-primary-700 text-white px-5 py-2.5 rounded-lg shadow-lg flex items-center gap-2 transition-colors"
        >
          <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5" viewBox="0 0 20 20" fill="currentColor">
            <path fillRule="evenodd" d="M5 4v3H4a2 2 0 00-2 2v3a2 2 0 002 2h1v2a2 2 0 002 2h6a2 2 0 002-2v-2h1a2 2 0 002-2V9a2 2 0 00-2-2h-1V4a2 2 0 00-2-2H7a2 2 0 00-2 2zm8 0H7v3h6V4zm0 8H7v4h6v-4z" clipRule="evenodd" />
          </svg>
          {isMobile ? "Print" : "Print Report"}
        </button>
      </div>

      {/* Print options toolbar — hidden on print.
          Grouped in a consistent, logical order (left → right):
            1. Template     — WHAT to print (content)
            2. Fit to Page  — HOW it prints (layout/scale)
            3. Watermark    — visual toggle
            4. School Color — visual customization
          A thin divider separates each group so related controls are easy
          to scan instead of running together in one row. */}
      <div className="print:hidden max-w-[850px] mx-auto px-6 pt-4">
        <div className="mb-2 flex items-center gap-3 flex-wrap">
          <div className="flex items-center gap-2">
            <label className="text-sm font-medium text-gray-700">Template:</label>
            <select
              value={template}
              onChange={(e) => {
                const next = new URLSearchParams(searchParams);
                next.set("template", e.target.value);
                setSearchParams(next);
              }}
              className="border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary-500 focus:border-primary-500"
            >
              <option value="consolidated-grade">Consolidated (With Grade)</option>
              <option value="consolidated-no-grade">Consolidated (Without Grade)</option>
            </select>
          </div>

          {/* Shown only when "With Grade" is selected — lets the user pick
              exactly which exam's Grade column (and the Grand Total's
              Final grade) should actually print, instead of all-or-nothing. */}
          {showGrade && (
            <>
              <div className="h-6 w-px bg-gray-200" />
              <div className="flex items-center gap-2 flex-wrap">
                <label className="text-sm font-medium text-gray-700">Show grade for:</label>
                {exams.map((exam) => (
                  <label key={exam.id} className="flex items-center gap-1 text-sm text-gray-700 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={isGradeOn(exam.id)}
                      onChange={() => toggleGradeKey(exam.id)}
                      className="w-4 h-4 accent-primary-600"
                    />
                    {exam.name}
                  </label>
                ))}
                <label className="flex items-center gap-1 text-sm text-gray-700 cursor-pointer font-semibold">
                  <input
                    type="checkbox"
                    checked={isGradeOn("final")}
                    onChange={() => toggleGradeKey("final")}
                    className="w-4 h-4 accent-primary-600"
                  />
                  Final
                </label>
              </div>
            </>
          )}

          <div className="h-6 w-px bg-gray-200" />

          <div className="flex items-center gap-2">
            <label className="text-sm font-medium text-gray-700">Terms:</label>
            <select
              value={scope}
              onChange={(e) => {
                const next = new URLSearchParams(searchParams);
                next.set("scope", e.target.value);
                setSearchParams(next);
              }}
              className="border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary-500 focus:border-primary-500"
              title="Half Yearly shows FA1, FA2 and SA1 only. Full Year shows every term."
            >
              <option value="half-yearly">Half Yearly (FA1, FA2, SA1)</option>
              <option value="full">Full Year (All Terms)</option>
            </select>
          </div>

          <div className="h-6 w-px bg-gray-200" />

          <label className="flex items-center gap-2 text-sm font-medium text-gray-700 cursor-pointer">
            Fit to Page:
            <select
              value={printScale}
              onChange={(e) => setPrintScale(e.target.value)}
              className="border border-gray-300 rounded-lg px-2 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-primary-500 focus:border-primary-500"
              title="Shrinks the printed report so it stays on one A4 page"
            >
              <option value="1">100% (original size)</option>
              <option value="0.95">95%</option>
              <option value="0.9">90%</option>
              <option value="0.85">85% (fits one A4 page)</option>
              <option value="0.8">80%</option>
            </select>
          </label>

          <div className="h-6 w-px bg-gray-200" />

          <label className="flex items-center gap-2 text-sm font-medium text-gray-700 cursor-pointer">
            <input
              type="checkbox"
              checked={showWatermark}
              onChange={(e) => setShowWatermark(e.target.checked)}
              className="w-4 h-4 accent-primary-600"
            />
            Watermark
          </label>

          <label className="flex items-center gap-2 text-sm font-medium text-gray-700 cursor-pointer">
            School Name Color:
            <input
              type="color"
              value={schoolNameColor}
              onChange={(e) => setSchoolNameColor(e.target.value)}
              className="w-8 h-8 p-0 border border-gray-300 rounded cursor-pointer"
              title="Pick school name color"
            />
          </label>
        </div>
      </div>

      {/* Report Card Container */}
      <div className="report-print-wrap" style={{ padding: "72px 0 30px" }}>
       <ScaleToFit contentWidth={850}>
        <div
          ref={printRef}
          id="print-area"
          style={{
            ["--print-zoom" as any]: printScale,
            fontFamily: "'Times New Roman', Times, serif",
            width: "850px",
            backgroundColor: "#fff",
            border: "2px solid #111",
            padding: "22px 26px",
            position: "relative",
            overflow: "hidden",
            color: "#111",
          }}
        >
        {/* Watermark — real <img> that ALWAYS prints (independent of the browser's
            "Background graphics" option). Centered with transform and constrained
            by max-width/height so the whole logo always shows — never cut, never repeated. */}
        {logoUrl && showWatermark && (
          <img
            className="report-watermark"
            src={logoUrl}
            alt=""
            style={{
              position: "absolute",
              top: "26%",
              left: "50%",
              transform: "translateX(-50%)",
              width: "auto",
              height: "auto",
              maxWidth: "70%",
              maxHeight: "60%",
              opacity: 0.08,
              objectFit: "contain",
              pointerEvents: "none",
              zIndex: 5,
            }}
          />
        )}

        {/* Content */}
        <div style={{ position: "relative", zIndex: 1 }}>

          {/* ====== HEADER ====== */}
          <div style={{ display: "flex", alignItems: "flex-start" }}>
            {/* Logo Left */}
            <div style={{ width: "95px", flexShrink: 0, paddingTop: "4px" }}>
              {logoUrl && (
                <img
                  src={logoUrl}
                  alt="School Logo"
                  loading="lazy"
                  style={{ width: "80px", height: "80px", objectFit: "contain" }}
                />
              )}
            </div>

            {/* School Name Center */}
            <div style={{ flex: 1, textAlign: "center" }}>
              <h1 className="school-name-title" style={{ fontSize: "54px", fontWeight: "bold", textTransform: "uppercase", letterSpacing: "6px", margin: 0, ["--school-color" as any]: schoolNameColor, color: schoolNameColor, lineHeight: 1.05 }}>
                {tenant.name}
              </h1>
              {tenant.address && (
                <p style={{ fontSize: "13px", margin: "0", lineHeight: "1.2", color: "#222", fontWeight: 600, textTransform: "uppercase", letterSpacing: "0.5px" }}>
                  {tenant.address}
                </p>
              )}
              <p style={{ fontSize: "17px", margin: "2px 0 0 0", lineHeight: "1.2", color: "#167d3f", fontWeight: "bold" }}>
                {(reportData as any).reportTitle || (scope === "half-yearly" ? "Progress Report (Half Yearly)" : "Progress Report (Annual)")}
                {academicYear ? ` : ${academicYear}` : ""}
              </p>
              {(tenant as any).affiliationNo && (
                <p style={{ fontSize: "15px", margin: "1px 0 0 0", lineHeight: "1.2", color: "#222", fontWeight: 700 }}>
                  Affiliation No.: {(tenant as any).affiliationNo}
                </p>
              )}
            </div>

            {/* Student Photo Right */}
            <div style={{ width: "95px", flexShrink: 0, textAlign: "right" }}>
              {studentPhotoUrl ? (
                <img
                  src={studentPhotoUrl}
                  alt="Student"
                  loading="lazy"
                  style={{ width: "82px", height: "98px", minWidth: "82px", maxWidth: "82px", objectFit: "cover", objectPosition: "center 20%", backgroundColor: "#fff", border: "1px solid #444", boxSizing: "border-box", display: "inline-block", flexShrink: 0 }}
                />
              ) : (
                <div style={{ width: "82px", height: "98px", border: "1px solid #444", display: "inline-flex", alignItems: "center", justifyContent: "center", fontSize: "9px", color: "#999", backgroundColor: "#f9f9f9" }}>
                  Photo
                </div>
              )}
            </div>
          </div>

          {/* ====== STUDENT INFO ====== */}
          <div className="student-info-block" style={{ display: "flex", flexWrap: "wrap", fontSize: "16px", fontWeight: 600, lineHeight: "1.7", marginTop: "8px", marginBottom: "6px", border: "1px solid #333", padding: "7px 14px" }}>
            {[
              ["Name of the Student", student.name, "Class", `${student.className}${student.section ? ` ${student.section}` : ""}`],
              ["Admission Number", student.admissionNo, "Roll No.", student.rollNo || ""],
              ["Date of Birth", student.dob || "", "House", (student as any).house || "NA"],
              ["Father's Name", student.fatherName, "Mother's Name", student.motherName || ""],
            ].map(([lLabel, lVal, rLabel, rVal], i) => (
              <React.Fragment key={i}>
                {/* Left column widened (50% -> 62%) so a long student name
                    (up to ~24 characters) always fits on one line without
                    wrapping. The right column (Class/House/Roll No./Mother's
                    Name) shifts right accordingly to make room. */}
                <div style={{ width: "62%", display: "flex", paddingRight: "12px" }}>
                  <span style={{ width: "170px", fontWeight: "bold" }}>{lLabel}</span>
                  <span style={{ width: "10px" }}>:</span>
                  <span style={{ flex: 1, fontWeight: "bold", color: "#1d3b8b", paddingLeft: "6px", whiteSpace: "nowrap" }}>{lVal}</span>
                </div>
                <div style={{ width: "38%", display: "flex", paddingLeft: "12px" }}>
                  <span style={{ width: "135px", fontWeight: "bold" }}>{rLabel}</span>
                  <span style={{ width: "10px" }}>:</span>
                  <span style={{ flex: 1, fontWeight: "bold", color: "#1d3b8b", paddingLeft: "6px" }}>{rVal}</span>
                </div>
              </React.Fragment>
            ))}
          </div>

          {/* ====== ACADEMIC ACHIEVEMENTS ====== */}
          <p className="academic-heading" style={{ fontSize: "15px", fontWeight: "bold", margin: "8px 0 6px 0", color: "#1d3b8b", textTransform: "uppercase", letterSpacing: "0.5px" }}>
            Academic Achievements
          </p>

          {/* ====== MARKS TABLE ====== */}
          <div style={{ overflowX: "auto" }}>
            <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "14px", fontWeight: 600, border: "1px solid #333", fontFamily: "'Times New Roman', Times, serif" }}>
              <thead>
                {/* Row 1: Subject | each exam name | Grand Total */}
                <tr>
                  <th rowSpan={2} style={{ border: "1px solid #333", padding: "7px 8px", textAlign: "left", fontWeight: "bold", fontSize: "12px", verticalAlign: "middle", width: "110px" }}>
                    SUBJECT
                  </th>
                  {exams.map((exam) => (
                    <th key={exam.id} colSpan={isGradeOn(exam.id) ? 2 : 1} style={{ border: "1px solid #333", padding: "6px 4px", textAlign: "center", fontWeight: "bold", fontSize: "12px" }}>
                      {exam.name}
                    </th>
                  ))}
                  <th colSpan={isGradeOn("final") ? 3 : 2} style={{ border: "1px solid #333", padding: "6px 4px", textAlign: "center", fontWeight: "bold", fontSize: "12px" }}>
                    Grand Total
                  </th>
                </tr>
                {/* Row 2: "Marks Obtained" (+ its max marks, e.g. "(20)") under
                    each exam + Grand Total headers. The old separate Row 3
                    (just "(20)" / "Total" / "Total" / "Total") is gone —
                    folding its text in here frees a whole header row, whose
                    vertical space goes to larger marks font below. */}
                <tr>
                  {exams.map((exam) => {
                    const first = subjects[0]?.examMarks.find((em) => em.examId === exam.id);
                    const examMax = first?.maxMarks ?? exam.totalMaxMarks ?? 0;
                    return (
                    <React.Fragment key={`mo-${exam.id}`}>
                      <th style={{ border: "1px solid #333", padding: "5px", textAlign: "center", fontSize: "12px", fontWeight: "bold" }}>
                        Marks Obtained<br />({examMax})
                      </th>
                      {isGradeOn(exam.id) && (
                        <th style={{ border: "1px solid #333", padding: "5px", textAlign: "center", fontSize: "12px", fontWeight: "bold" }}>
                          Grade
                        </th>
                      )}
                    </React.Fragment>
                    );
                  })}
                  <th style={{ border: "1px solid #333", padding: "5px", textAlign: "center", fontSize: "13px", fontWeight: "bold", width: "80px" }}>Maximum Marks</th>
                  <th style={{ border: "1px solid #333", padding: "5px", textAlign: "center", fontSize: "13px", fontWeight: "bold", width: "80px" }}>Marks Obtained</th>
                  {isGradeOn("final") && (
                    <th style={{ border: "1px solid #333", padding: "5px", textAlign: "center", fontSize: "13px", fontWeight: "bold", width: "60px" }}>Grade</th>
                  )}
                </tr>
              </thead>

              <tbody>
                {subjects.map((subject, idx) => (
                  <tr key={idx}>
                    <td style={{ border: "1px solid #333", padding: "7px 8px", fontWeight: "700", fontSize: "15px", textTransform: "uppercase" }}>
                      {subject.subjectName}
                    </td>
                    {exams.map((exam) => {
                      const em = subject.examMarks.find((x) => x.examId === exam.id);
                      return (
                        <React.Fragment key={exam.id}>
                          <td style={{ border: "1px solid #333", padding: "7px 4px", textAlign: "center" }}>
                            {em?.isAbsent ? (
                              <span style={{ color: "#b91c1c", fontWeight: "600" }}>{(em?.attendanceStatus === "MEDICAL" ? "ML" : em?.attendanceStatus === "LEAVE" ? "L" : "AB")}</span>
                            ) : (
                              <span style={{ fontWeight: "700", fontSize: "16px" }}>{em?.marks ?? "-"}</span>
                            )}
                          </td>
                          {isGradeOn(exam.id) && (
                            <td style={{ border: "1px solid #333", padding: "6px 4px", textAlign: "center", fontWeight: "600" }}>
                              {em?.isAbsent ? (em?.attendanceStatus === "MEDICAL" ? "ML" : em?.attendanceStatus === "LEAVE" ? "L" : "AB") : (em?.grade || "—")}
                            </td>
                          )}
                        </React.Fragment>
                      );
                    })}
                    <td style={{ border: "1px solid #333", padding: "7px 4px", textAlign: "center", fontSize: "15px" }}>
                      {subject.totalMaxMarks}
                    </td>
                    <td style={{ border: "1px solid #333", padding: "7px 4px", textAlign: "center", fontWeight: "bold", fontSize: "16px" }}>
                      {subject.totalMarks}
                    </td>
                    {isGradeOn("final") && (
                      <td style={{ border: "1px solid #333", padding: "7px 4px", textAlign: "center", fontWeight: "600", fontSize: "15px" }}>
                        {subject.finalGrade || "—"}
                      </td>
                    )}
                  </tr>
                ))}

                {/* TOTAL */}
                <tr style={{ fontWeight: "bold" }}>
                  <td style={{ border: "1px solid #333", padding: "6px 8px", fontWeight: "bold", textAlign: "center", textTransform: "uppercase" }}>
                    Total
                  </td>
                  {exams.map((exam) => {
                    let examTotal = 0;
                    subjects.forEach((subject) => {
                      const mark = subject.examMarks.find((em) => em.examId === exam.id);
                      if (mark && !mark.isAbsent && mark.marks !== null) examTotal += mark.marks;
                    });
                    return (
                      <React.Fragment key={`total-${exam.id}`}>
                        <td style={{ border: "1px solid #333", padding: "6px 4px", textAlign: "center" }}>{examTotal}</td>
                        {isGradeOn(exam.id) && (
                          <td style={{ border: "1px solid #333", padding: "6px 4px", textAlign: "center", fontWeight: "bold" }}>{exam.grade || "—"}</td>
                        )}
                      </React.Fragment>
                    );
                  })}
                  <td style={{ border: "1px solid #333", padding: "6px 4px", textAlign: "center" }}>{grandTotal.totalMaxMarks}</td>
                  <td style={{ border: "1px solid #333", padding: "6px 4px", textAlign: "center" }}>{grandTotal.totalMarks}</td>
                  {isGradeOn("final") && (
                    <td style={{ border: "1px solid #333", padding: "6px 4px", textAlign: "center", fontWeight: "bold" }}>{grandTotal.grade || "—"}</td>
                  )}
                </tr>

                {/* PERCENTAGE */}
                <tr style={{ fontWeight: "bold" }}>
                  <td style={{ border: "1px solid #333", padding: "6px 8px", fontWeight: "bold", textAlign: "center", textTransform: "uppercase" }}>
                    Percentage
                  </td>
                  {exams.map((exam) => {
                    let examTotal = 0;
                    let examMax = 0;
                    subjects.forEach((subject) => {
                      const mark = subject.examMarks.find((em) => em.examId === exam.id);
                      if (mark) {
                        examMax += mark.maxMarks;
                        if (!mark.isAbsent && mark.marks !== null) examTotal += mark.marks;
                      }
                    });
                    const p = examMax > 0 ? ((examTotal / examMax) * 100).toFixed(2) : "0";
                    return (
                      <td key={`pct-${exam.id}`} colSpan={isGradeOn(exam.id) ? 2 : 1} style={{ border: "1px solid #333", padding: "6px 4px", textAlign: "center" }}>{p}%</td>
                    );
                  })}
                  <td colSpan={isGradeOn("final") ? 3 : 2} style={{ border: "1px solid #333", padding: "6px 4px", textAlign: "center", fontWeight: "bold" }}>
                    {grandTotal.percentage}%
                  </td>
                </tr>

                {/* DIVISION */}
                <tr style={{ fontWeight: "bold" }}>
                  <td style={{ border: "1px solid #333", padding: "6px 8px", fontWeight: "bold", textAlign: "center", textTransform: "uppercase" }}>
                    Division
                  </td>
                  {exams.map((exam) => (
                    <td key={`div-${exam.id}`} colSpan={isGradeOn(exam.id) ? 2 : 1} style={{ border: "1px solid #333", padding: "6px 4px", textAlign: "center" }}>{examDivisionLabel(exam)}</td>
                  ))}
                  <td colSpan={isGradeOn("final") ? 3 : 2} style={{ border: "1px solid #333", padding: "6px 4px", textAlign: "center" }}>{divisionLabel}</td>
                </tr>
              </tbody>
            </table>
          </div>

          {/* ====== RESULT STRIP ====== */}
          <table className="result-strip-table" style={{ width: "100%", borderCollapse: "collapse", fontSize: "12px", border: "1px solid #333", borderTop: "none" }}>
            <tbody>
              <tr style={{ backgroundColor: "#fff", fontWeight: "bold" }}>
                <td style={{ border: "1px solid #333", padding: "6px 8px", textAlign: "center" }}>Overall Marks</td>
                <td style={{ border: "1px solid #333", padding: "6px 8px", textAlign: "center" }}>Percentage</td>
                <td style={{ border: "1px solid #333", padding: "6px 8px", textAlign: "center" }}>Result</td>
                <td style={{ border: "1px solid #333", padding: "6px 8px", textAlign: "center" }}>Overall Grade</td>
                <td style={{ border: "1px solid #333", padding: "6px 8px", textAlign: "center" }}>Rank</td>
              </tr>
              <tr style={{ fontWeight: "bold", color: "#000", fontSize: "14px" }}>
                <td style={{ border: "1px solid #333", padding: "7px", textAlign: "center" }}>{grandTotal.totalMarks} / {grandTotal.totalMaxMarks}</td>
                <td style={{ border: "1px solid #333", padding: "7px", textAlign: "center" }}>{grandTotal.percentage}%</td>
                <td style={{ border: "1px solid #333", padding: "7px", textAlign: "center" }}>{resultLabel}</td>
                <td style={{ border: "1px solid #333", padding: "7px", textAlign: "center" }}>{isGradeOn("final") ? (grandTotal.grade || "—") : "—"}</td>
                <td style={{ border: "1px solid #333", padding: "7px", textAlign: "center" }}>{grandTotal.rank || ""}</td>
              </tr>
            </tbody>
          </table>

          {/* ====== LIFE SKILLS (left) + HEALTH (right), SIDE BY SIDE ====== */}
          {(() => {
            const skillRows: any[] = (reportData as any)?.lifeSkills || [];
            const health = (reportData as any)?.health || {};
            // Admin-set term names (Masters > Exam Term Master), not
            // hard-coded — falls back to the old labels if the backend is
            // older or no terms are configured yet for this academic year.
            const termNames = (reportData as any)?.termNames || { term1: "Term-1", term2: "Term-2" };
            const healthRows: [string, any][] = [
              ["Height", health.height],
              ["Weight", health.weight],
              ["Blood Group", health.bloodGroup],
              ["Dental Hygiene", health.dentalHygiene],
            ];
            const attendanceRows: [string, any][] = [
              ["Total Working Days", health.totalWorkingDays],
              ["Total Presents", health.totalPresents],
            ];
            const statusRows: [string, any][] = [
              ["Passed and Promoted to Class", health.passedPromotedToClass],
              ["School Reopen", health.schoolReopen],
            ];
            const cellStyle: React.CSSProperties = { border: "1px solid #333", padding: "4px 10px", lineHeight: "1.3", fontSize: "13px" };
            const headerCellStyle: React.CSSProperties = { ...cellStyle, fontSize: "15px", fontWeight: "bold" };
            const tableStyle: React.CSSProperties = { borderCollapse: "collapse", fontSize: "12px", fontFamily: "Calibri, 'Segoe UI', Arial, sans-serif", border: "1px solid #333", width: "100%" };
            // Class Teacher Evaluation rows only — bigger + bold text/grade,
            // same padding as cellStyle so the table's own box size doesn't
            // grow (only the text inside looks larger and bolder).
            const skillCellStyle: React.CSSProperties = { ...cellStyle, fontSize: "15px", fontWeight: 700 };

            // Right column = Health + Attendance + Student Status, stacked.
            // Each table's share of the column's height is proportional to
            // its own row count (fewer rows → shorter table), and the WHOLE
            // right column stretches (via the parent flex alignItems:
            // "stretch") to exactly match the left Teacher Evaluation
            // table's height, filling any blank space automatically no
            // matter how many rows each of the three tables has.
            const rightTables: { title: string; rows: [string, any][] }[] = [
              { title: "Health", rows: healthRows },
              { title: "Attendance", rows: attendanceRows },
              { title: "Student Status", rows: statusRows },
            ];
            return (
              <div className="skills-health-row" style={{ display: "flex", alignItems: "stretch", gap: "10px", marginTop: "6px" }}>
                <table style={{ ...tableStyle, flex: "3 1 0%", alignSelf: "stretch" }}>
                  <tbody>
                    <tr>
                      <td style={{ ...headerCellStyle, textAlign: "center", width: scope === "half-yearly" ? "72%" : "60%" }}>Class Teacher Evaluation</td>
                      <td style={{ ...headerCellStyle, textAlign: "center", width: scope === "half-yearly" ? "28%" : "20%", padding: "4px 2px", whiteSpace: "nowrap" }}>{termNames.term1}</td>
                      {scope !== "half-yearly" && (
                        <td style={{ ...headerCellStyle, textAlign: "center", width: "20%", padding: "4px 2px", whiteSpace: "nowrap" }}>{termNames.term2}</td>
                      )}
                    </tr>
                    {skillRows.map((skill: any, i: number) => (
                      <tr key={i}>
                        <td style={skillCellStyle}>{skill?.skillName || ""}</td>
                        <td style={{ ...skillCellStyle, textAlign: "center" }}>{skill?.term1Value || ""}</td>
                        {scope !== "half-yearly" && (
                          <td style={{ ...skillCellStyle, textAlign: "center" }}>{skill?.term2Value || ""}</td>
                        )}
                      </tr>
                    ))}
                  </tbody>
                </table>

                {/* Right column: Health / Attendance / Student Status,
                    stacked. The column stretches to the left table's height
                    (flex "stretch" on the parent); each table's flex-grow is
                    set to its own row count so all three share that height
                    proportionally to how many rows they each have. */}
                <div style={{ flex: "2 1 0%", display: "flex", flexDirection: "column", gap: "6px" }}>
                  {rightTables.map(({ title, rows }, ti) => {
                    // In the Health table only: pair every two rows onto
                    // ONE row (Height+Weight, then Blood Group+Dental
                    // Hygiene) so it renders as a 2x2 grid, like the other
                    // tables' single column but doubled up. The header
                    // must span all 4 columns here (not 2) so the paired
                    // cells never end up outside the table's own box.
                    const isHealth = title === "Health";
                    const displayRows: any[] = isHealth
                      ? rows.reduce((acc: any[], row, idx) => {
                          if (idx % 2 === 0) acc.push([...row]);
                          else acc[acc.length - 1].push(...row);
                          return acc;
                        }, [])
                      : rows;
                    const rowCount = displayRows.length + 1; // +1 header
                    return (
                      <table key={title} style={{ ...tableStyle, flex: `${rowCount} 1 0%`, height: "100%" }}>
                        <tbody style={{ height: "100%" }}>
                          <tr style={{ height: `${100 / rowCount}%` }}>
                            <td colSpan={isHealth ? 4 : 2} style={{ ...headerCellStyle, textAlign: "center" }}>{title}</td>
                          </tr>
                          {displayRows.map((row, i) => {
                            if (row.length === 4) {
                              const [label1, value1, label2, value2] = row;
                              return (
                                <tr key={i} style={{ height: `${100 / rowCount}%` }}>
                                  <td style={{ ...cellStyle, width: "32%", padding: "4px 4px", whiteSpace: "nowrap", fontWeight: 700, verticalAlign: "middle" }}>{label1}</td>
                                  <td style={{ ...cellStyle, width: "18%", verticalAlign: "middle", textAlign: "center" }}>{value1 || ""}</td>
                                  <td style={{ ...cellStyle, width: "32%", padding: "4px 4px", whiteSpace: "nowrap", fontWeight: 700, verticalAlign: "middle" }}>{label2}</td>
                                  <td style={{ ...cellStyle, width: "18%", verticalAlign: "middle", textAlign: "center" }}>{value2 || ""}</td>
                                </tr>
                              );
                            }
                            const [label, value] = row;
                            return (
                              <tr key={i} style={{ height: `${100 / rowCount}%` }}>
                                <td style={{ ...cellStyle, width: "55%", fontWeight: 600, verticalAlign: "middle" }}>{label}</td>
                                <td style={{ ...cellStyle, width: "45%", verticalAlign: "middle", textAlign: "center" }}>{value || ""}</td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    );
                  })}
                </div>
              </div>
            );
          })()}

          {/* ====== CLASS TEACHER'S REMARK — bottom-most, full-width ====== */}
          <table className="remark-table" style={{ width: "100%", borderCollapse: "collapse", fontSize: "15px", border: "1px solid #333", borderTop: "none", marginTop: "6px" }}>
            <tbody>
              <tr>
                <td style={{ border: "1px solid #333", padding: "6px 8px", fontWeight: "bold", width: "22%", textAlign: "center", backgroundColor: "#fff" }}>
                  Class Teacher's Remark
                </td>
                <td style={{ border: "1px solid #333", padding: "6px 10px", height: "45px", verticalAlign: "top", fontSize: "13px" }}>
                  {(reportData as any)?.health?.classTeacherRemark || ""}
                </td>
              </tr>
            </tbody>
          </table>

          {/* Both signature blocks share the SAME reserved height above
              their line (52px = the Principal's 48px signature image +
              4px margin from PrintSignature), even though Class Teacher
              has no image to show there. That is what keeps both lines —
              and both "Class Teacher" / "Principal" labels — level with
              each other instead of the line floating at a different
              height on each side (which is what "upar neeche" was). */}
          <div className="print-signatures" style={{ marginTop: "40px", display: "flex", justifyContent: "space-between", alignItems: "flex-start", padding: "0 10px" }}>
            <div style={{ textAlign: "center" }}>
              <div style={{ height: "52px" }} />
              <div style={{ borderTop: "1.5px solid #222", paddingTop: "6px", width: "140px", margin: "0 auto" }}>
                <p style={{ fontSize: "12px", fontWeight: "bold", margin: 0 }}>Class Teacher</p>
              </div>
            </div>
            <div style={{ textAlign: "center" }}>
              <PrintSignature inline printOnly={false} />
            </div>
          </div>

        </div>
        </div>
       </ScaleToFit>
      </div>

      {/* Print Styles */}
      <style>{`
        /* School name color must win over the global "#print-area h1 { color:#000 !important }" rule */
        #print-area h1.school-name-title { color: var(--school-color) !important; }
        /* Cream header cells to match the original R.M.S. report card */
        #print-area thead th { background-color: #d9d9d9 !important; color: #000 !important; }
        /* Force all body rows white — kill any global zebra/alternate-row striping */
        #print-area tbody tr,
        #print-area tbody tr td { background-color: #ffffff !important; }
        @media print {
          body * { visibility: hidden !important; }
          #print-area, #print-area * { visibility: visible !important; }
          .scale-to-fit-box { width: auto !important; height: auto !important; }
          .scale-to-fit-content { width: 100% !important; transform: none !important; }
          #print-area {
            position: absolute !important;
            left: 0 !important; top: 0 !important;
            width: 100% !important;
            margin: 0 !important;
            padding: 20px 26px !important;
            border: 2px solid #111 !important;
            box-shadow: none !important;
            min-width: unset !important;
            zoom: var(--print-zoom, 1) !important;
          }
          body { margin: 0 !important; padding: 0 !important; }
          aside, nav, .sidebar, [class*="sidebar"], [class*="TopNavbar"] { display: none !important; }
          main, [class*="ml-64"], [class*="main-content"] { margin-left: 0 !important; padding: 0 !important; width: 100% !important; }
        @page { size: A4 portrait; margin: 4mm; }
          tr { page-break-inside: avoid; }
          table { font-size: 10px; }
          #print-area { padding: 10px 16px !important; border-width: 1px !important; }
          #print-area table td, #print-area table th { padding: 5px 7px !important; }
          .report-print-wrap { padding: 0 !important; }
          #print-area table { font-size: 13px !important; line-height: 1.3 !important; }
          #print-area h1.school-name-title { font-size: 54px !important; letter-spacing: 6px !important; line-height: 1.05 !important; }
          #print-area table, #print-area table td, #print-area table th { border: 1.5px solid #000 !important; }
          #print-area div[style*="1px solid #333"], #print-area div[style*="1px solid #444"] { border-color: #000 !important; }
          #print-area img[alt="School Logo"] { width: 64px !important; height: 64px !important; }
          #print-area img[alt="Student"], #print-area div[style*="98px"] { width: 82px !important; height: 98px !important; min-width: 82px !important; max-width: 82px !important; }
          #print-area img[alt="Student"] { object-fit: cover !important; object-position: center 20% !important; background: #fff !important; }
          #print-area p { font-size: inherit; }
          #print-area .academic-heading + div { margin-top: 4px !important; }
          #print-area p { margin-top: 3px !important; margin-bottom: 3px !important; }
          #print-area .print-signatures { margin-top: 24px !important; }
          /* The Student Info block and the Class Teacher Evaluation / Health
             section below the marks table are plain <div>/<span> layouts,
             not <table> cells, so the "table { font-size: 9px }" rule above
             never reaches them — they kept their larger on-screen sizes
             (13-15px) and that extra height is what pushed the signature
             block onto a second page. Shrink them for print specifically. */
          #print-area .student-info-block { font-size: 15px !important; line-height: 1.5 !important; padding: 6px 12px !important; margin-top: 5px !important; margin-bottom: 5px !important; }
          #print-area .skills-health-row { font-size: 12px !important; margin-top: 8px !important; }
          #print-area .skills-health-row td { padding: 4px 8px !important; font-size: 12px !important; }
          #print-area .skills-health-row tr:first-child td { font-size: 13.5px !important; }
          #print-area .remark-table td, #print-area .result-strip-table td { padding: 5px 8px !important; font-size: 13px !important; }
          #print-area .result-strip-table tr:last-child td { font-size: 15px !important; }
          #print-area .academic-heading { margin: 6px 0 4px 0 !important; font-size: 14px !important; }
          #print-area span[contenteditable] { min-height: 0 !important; display: block; }
          /* Watermark stays centered inside the report card (same as on screen),
             always visible whether or not "Background graphics" is enabled. */
          .report-watermark {
            position: absolute !important;
            top: 26% !important;
            left: 50% !important;
            transform: translateX(-50%) !important;
            width: auto !important;
            height: auto !important;
            max-width: 60% !important;
            max-height: 50% !important;
            opacity: 0.08 !important;
            -webkit-print-color-adjust: exact;
            print-color-adjust: exact;
          }
        }
      `}</style>
    </>
  );
};

export default ConsolidatedReportCard;
