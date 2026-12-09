
import { getFullUrl } from "../../utils/url";
import React, { useEffect, useState } from "react";
import { useParams, useSearchParams } from "react-router-dom";
import axios from "axios";
import { API_BASE_URL as CENTRAL_API_URL } from "../../config/api";
import PrintSignature from "../../components/PrintSignature";

// ============================================================
// Bulk version of ConsolidatedReportCard — SAME report format (Half
// Yearly / Full Year, With / Without Grade) that the single-student
// "Annual Report Card" / "Half Yearly" buttons open, just looping over
// many students with the SAME shared toolbar (Template, Terms, Fit to
// Page, Watermark, School Color) controlling every printed copy at once.
//
// The single-student page (ConsolidatedReportCard.tsx) is NOT modified or
// reused here — this file has its own independent copy of the same print
// markup, so nothing about the existing single-student flow can regress.
// ============================================================

interface TenantInfo { name: string; address: string; logoUrl: string; phone: string; affiliationNo?: string; }
interface StudentInfo {
  name: string; admissionNo: string; className: string; section?: string;
  fatherName: string; motherName?: string; rollNo?: string; dob?: string; photoUrl?: string; house?: string;
}
interface ExamInfo { id: string; name: string; type: string; totalMaxMarks: number; obtainedMarks?: number; percentage?: number; grade?: string | null; }
interface ExamMarkEntry { examId: string; marks: number; maxMarks: number; grade: string | null; isAbsent: boolean; attendanceStatus?: string; }
interface SubjectReport { subjectName: string; examMarks: ExamMarkEntry[]; totalMarks: number; totalMaxMarks: number; percentage: number; finalGrade: string | null; }
interface GrandTotal { totalMarks: number; totalMaxMarks: number; percentage: number; grade: string | null; rank: number; }
interface ReportData {
  tenant: TenantInfo; student: StudentInfo; academicYear: string;
  exams: ExamInfo[]; subjects: SubjectReport[]; grandTotal: GrandTotal;
  reportTitle?: string; lifeSkills?: any[]; health?: any;
}

const API_BASE_URL = `${CENTRAL_API_URL}/api`;
const apiClient = axios.create({ baseURL: API_BASE_URL, headers: { "Content-Type": "application/json" } });
apiClient.interceptors.request.use((config) => {
  const token = localStorage.getItem("token");
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

const ConsolidatedBulkReportCard: React.FC = () => {
  const { examId } = useParams<{ examId: string }>();
  const [searchParams, setSearchParams] = useSearchParams();
  const studentIds = (searchParams.get("students") || "").split(",").map((s) => s.trim()).filter(Boolean);
  const academicYearId = searchParams.get("academicYearId") || "";
  const classId = searchParams.get("classId") || "";
  const scope = searchParams.get("scope") === "half-yearly" ? "half-yearly" : "full";
  const template = searchParams.get("template") || "consolidated-grade";
  const showGrade = !template.includes("no-grade");

  const [reportList, setReportList] = useState<ReportData[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [showWatermark, setShowWatermark] = useState(true);
  const [schoolNameColor, setSchoolNameColor] = useState("#167d3f");
  // Default to the same 85% the user verified gives a perfect single-page
  // print on the single-student Consolidated report (same "Fit to Page"
  // control, same CSS zoom mechanism) — so Bulk Print starts already
  // matching that proven-good result for every student, not 100%.
  const [printScale, setPrintScale] = useState("0.85");
  const [isMobile] = useState(() => /Android|iPhone|iPad|iPod/i.test(navigator.userAgent) || window.innerWidth < 768);
  // Screen-only fit: the report is a fixed 850px A4 box, so on a phone it
  // overflowed and got cut off on the right. Shrink it to the screen width
  // (never enlarge). Print is NOT affected — print uses --print-zoom.
  const calcScreenScale = () => Math.min(1, Math.max(0.3, (window.innerWidth - 16) / 850));
  const [screenScale, setScreenScale] = useState(calcScreenScale);
  useEffect(() => {
    const onResize = () => setScreenScale(calcScreenScale());
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, []);

  // Grade granularity — which exam's Grade column (and the Grand Total's
  // Final grade) is shown, same control as the single-student page. The
  // exam list is identical for every student in the batch, so it's read
  // from the first loaded report once data arrives.
  const examsForToolbar = reportList[0]?.exams || [];
  const allGradeKeys = [...examsForToolbar.map((e) => e.id), "final"];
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

  // Only "scope" (which exams are included) requires re-fetching from the
  // server; "template" (with/without grade) is a pure client-side render
  // toggle, same as the single-student page.
  useEffect(() => {
    const fetchAll = async () => {
      try {
        setLoading(true);
        setError(null);
        // POST: student list in the body (a long list in the URL can fail)
        const response = await apiClient.post(`/exam/consolidated-report-bulk`, {
          academicYearId, classId, scope, students: studentIds,
        });
        if (response.data.success) {
          setReportList(response.data.data || []);
        } else {
          setError(response.data.message || "Failed to fetch report cards");
        }
      } catch (err: any) {
        setError(err.response?.data?.message || err.message || "Failed to fetch bulk consolidated reports");
      } finally {
        setLoading(false);
      }
    };
    if (studentIds.length > 0 && academicYearId && classId) {
      fetchAll();
    }
  }, [studentIds.join(","), academicYearId, classId, scope]);

  // Print only after every photo / logo has loaded (max 15 s), so the
  // print preview never shows empty photo boxes on a big batch.
  const [preparingPrint, setPreparingPrint] = useState(false);
  const handlePrint = async () => {
    setPreparingPrint(true);
    try {
      const imgs = Array.from(document.querySelectorAll<HTMLImageElement>(".report-print-wrap img"));
      const pending = imgs.filter((im) => !im.complete);
      await Promise.race([
        Promise.all(pending.map((im) => new Promise((r) => { im.addEventListener("load", r, { once: true }); im.addEventListener("error", r, { once: true }); }))),
        new Promise((r) => setTimeout(r, 15000)),
      ]);
    } finally {
      setPreparingPrint(false);
      window.print();
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-screen">
        <div className="flex flex-col items-center gap-3">
          <div className="w-10 h-10 border-4 border-primary-500 border-t-transparent rounded-full animate-spin"></div>
          <p className="text-gray-600 text-sm">Loading {studentIds.length} report cards...</p>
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

  if (reportList.length === 0) {
    return (
      <div className="flex items-center justify-center min-h-screen">
        <p className="text-gray-500">No report data available.</p>
      </div>
    );
  }

  return (
    <>
      {/* Action bar */}
      <div className="print:hidden bg-white shadow-sm border-b sticky top-0 z-50 px-6 py-3 flex items-center justify-between">
        <h1 className="text-lg font-semibold text-gray-900">Bulk Print — {reportList.length} Report Cards</h1>
        <button onClick={handlePrint} disabled={preparingPrint} className="inline-flex items-center px-4 py-2 bg-primary-600 text-white text-sm font-medium rounded-lg hover:bg-primary-700 shadow-sm">
          {isMobile ? "Print" : "Print All"}
        </button>
      </div>

      {/* Shared toolbar — same options as the single-student Consolidated
          page, applied to every printed copy at once. */}
      <div className="print:hidden max-w-[850px] mx-auto px-6 pt-4">
        <div className="mb-2 flex items-center gap-3 flex-wrap">
          <div className="flex items-center gap-2">
            <label className="text-sm font-medium text-gray-700">Template:</label>
            <select
              value={template}
              onChange={(e) => { const next = new URLSearchParams(searchParams); next.set("template", e.target.value); setSearchParams(next); }}
              className="border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary-500 focus:border-primary-500"
            >
              <option value="consolidated-grade">Consolidated (With Grade)</option>
              <option value="consolidated-no-grade">Consolidated (Without Grade)</option>
            </select>
          </div>

          {/* Shown only when "With Grade" is selected — lets the user pick
              exactly which exam's Grade column (and the Grand Total's
              Final grade) prints, same control as the single-student page. */}
          {showGrade && (
            <>
              <div className="h-6 w-px bg-gray-200" />
              <div className="flex items-center gap-2 flex-wrap">
                <label className="text-sm font-medium text-gray-700">Show grade for:</label>
                {examsForToolbar.map((exam) => (
                  <label key={exam.id} className="flex items-center gap-1 text-sm text-gray-700 cursor-pointer">
                    <input type="checkbox" checked={isGradeOn(exam.id)} onChange={() => toggleGradeKey(exam.id)} className="w-4 h-4 accent-primary-600" />
                    {exam.name}
                  </label>
                ))}
                <label className="flex items-center gap-1 text-sm text-gray-700 cursor-pointer font-semibold">
                  <input type="checkbox" checked={isGradeOn("final")} onChange={() => toggleGradeKey("final")} className="w-4 h-4 accent-primary-600" />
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
              onChange={(e) => { const next = new URLSearchParams(searchParams); next.set("scope", e.target.value); setSearchParams(next); }}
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
            <input type="checkbox" checked={showWatermark} onChange={(e) => setShowWatermark(e.target.checked)} className="w-4 h-4 accent-primary-600" />
            Watermark
          </label>

          <label className="flex items-center gap-2 text-sm font-medium text-gray-700 cursor-pointer">
            School Name Color:
            <input type="color" value={schoolNameColor} onChange={(e) => setSchoolNameColor(e.target.value)} className="w-8 h-8 p-0 border border-gray-300 rounded cursor-pointer" title="Pick school name color" />
          </label>
        </div>
      </div>

      {/* One printed report per student, each on its own page */}
      <div className="report-print-wrap" style={{ padding: "20px 0 30px" }}>
        {reportList.map((reportData, idx) => {
          const { tenant, student, academicYear, exams, subjects, grandTotal } = reportData;
          const logoUrl = getFullUrl(tenant.logoUrl);
          const studentPhotoUrl = getFullUrl(student.photoUrl);
          const pct = Number(grandTotal.percentage) || 0;
          // Result + division come from the backend (same subject rule as Results):
          // FAIL if any subject failed; division only when PASS.
          const toRoman = (d?: string | null) => (d === "First" ? "I" : d === "Second" ? "II" : d === "Third" ? "III" : "—");
          const resultStatus: string = (grandTotal as any).status ?? (pct >= 33 ? "PASS" : "FAIL");
          const resultLabel = resultStatus === "PASS" ? "Pass" : resultStatus === "FAIL" ? "Fail" : "—";
          const divisionLabel = (grandTotal as any).status !== undefined ? toRoman((grandTotal as any).division) : (pct >= 60 ? "I" : pct >= 45 ? "II" : pct >= 33 ? "III" : "—");
          const examDivisionLabel = (exam: any) => (exam?.status !== undefined ? toRoman(exam.division) : divisionLabel);
          const reportTitle = reportData.reportTitle || (scope === "half-yearly" ? "Progress Report (Half Yearly)" : "Progress Report (Annual)");
          const skillRows: any[] = (reportData as any)?.lifeSkills || [];
          const health = (reportData as any)?.health || {};
          // Admin-set term names (Masters > Exam Term Master), not
          // hard-coded — same as the single-student page. Falls back to
          // the old labels if an older report payload has no termNames.
          const termNames = (reportData as any)?.termNames || { term1: "Term-1", term2: "Term-2" };
          const healthRows: [string, any][] = [
            ["Height", health.height], ["Weight", health.weight],
            ["Blood Group", health.bloodGroup], ["Dental Hygiene", health.dentalHygiene],
          ];
          const attendanceRows: [string, any][] = [
            ["Total Working Days", health.totalWorkingDays], ["Total Presents", health.totalPresents],
          ];
          const statusRows: [string, any][] = [
            ["Passed and Promoted to Class", health.passedPromotedToClass], ["School Reopen", health.schoolReopen],
          ];
          const cellStyle: React.CSSProperties = { border: "1px solid #333", padding: "4px 10px", lineHeight: "1.3", fontSize: "13px" };
          const headerCellStyle: React.CSSProperties = { ...cellStyle, fontSize: "15px", fontWeight: "bold" };
          const tableStyle: React.CSSProperties = { borderCollapse: "collapse", fontSize: "12px", fontFamily: "Calibri, 'Segoe UI', Arial, sans-serif", border: "1px solid #333", width: "100%" };
          // Class Teacher Evaluation rows only — bigger + bold text/grade,
          // same padding as cellStyle so the table's own box size doesn't
          // grow. Matches the single-student page exactly.
          const skillCellStyle: React.CSSProperties = { ...cellStyle, fontSize: "15px", fontWeight: 700 };
          const rightTables: { title: string; rows: [string, any][] }[] = [
            { title: "Health", rows: healthRows },
            { title: "Attendance", rows: attendanceRows },
            { title: "Student Status", rows: statusRows },
          ];

          return (
            <div
              key={student.admissionNo + idx}
              className="bulk-consolidated-page"
              style={{ ["--screen-zoom" as any]: screenScale, width: "850px", margin: "0 auto", marginBottom: "30px", pageBreakAfter: "always", breakAfter: "page" }}
            >
              <div
                id={`print-area-${idx}`}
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
                {logoUrl && showWatermark && (
                  <img
                    className="report-watermark"
                    src={logoUrl}
                    alt=""
                    style={{ position: "absolute", top: "26%", left: "50%", transform: "translateX(-50%)", width: "auto", height: "auto", maxWidth: "70%", maxHeight: "60%", opacity: 0.08, objectFit: "contain", pointerEvents: "none", zIndex: 5 }}
                  />
                )}

                <div style={{ position: "relative", zIndex: 1 }}>
                  {/* HEADER */}
                  <div style={{ display: "flex", alignItems: "flex-start" }}>
                    <div style={{ width: "95px", flexShrink: 0, paddingTop: "4px" }}>
                      {/* No "loading=lazy" here (unlike the single-student
                          page, where it's harmless with only one image on
                          screen): with 81 copies, most logo/photo images
                          start off-screen, so the browser defers fetching
                          them until the user clicks Print — at which point
                          Chrome has to fetch ALL of them at once before it
                          can build the print preview. That burst of
                          deferred network requests was a big part of the
                          "stuck on Loading preview..." delay. Loading them
                          eagerly, as soon as the page mounts, spreads that
                          same network cost across the page's normal load
                          time instead of dumping it all at print time. */}
                      {logoUrl && <img src={logoUrl} alt="School Logo" loading="eager" decoding="async" style={{ width: "80px", height: "80px", objectFit: "contain" }} />}
                    </div>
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
                        {reportTitle}{academicYear ? ` : ${academicYear}` : ""}
                      </p>
                      {(tenant as any).affiliationNo && (
                        <p style={{ fontSize: "15px", margin: "1px 0 0 0", lineHeight: "1.2", color: "#222", fontWeight: 700 }}>
                          Affiliation No.: {(tenant as any).affiliationNo}
                        </p>
                      )}
                    </div>
                    <div style={{ width: "95px", flexShrink: 0, textAlign: "right" }}>
                      {studentPhotoUrl ? (
                        <img src={studentPhotoUrl} alt="Student" loading="eager" decoding="async" style={{ width: "82px", height: "98px", minWidth: "82px", maxWidth: "82px", objectFit: "cover", objectPosition: "center 20%", backgroundColor: "#fff", border: "1px solid #444", boxSizing: "border-box", display: "inline-block", flexShrink: 0 }} />
                      ) : (
                        <div style={{ width: "82px", height: "98px", border: "1px solid #444", display: "inline-flex", alignItems: "center", justifyContent: "center", fontSize: "9px", color: "#999", backgroundColor: "#f9f9f9" }}>Photo</div>
                      )}
                    </div>
                  </div>

                  {/* STUDENT INFO */}
                  <div className="student-info-block" style={{ display: "flex", flexWrap: "wrap", fontSize: "16px", fontWeight: 600, lineHeight: "1.7", marginTop: "8px", marginBottom: "6px", border: "1px solid #333", padding: "7px 14px" }}>
                    {[
                      ["Name of the Student", student.name, "Class", `${student.className}${student.section ? ` ${student.section}` : ""}`],
                      ["Admission Number", student.admissionNo, "Roll No.", student.rollNo || ""],
                      ["Date of Birth", student.dob || "", "House", (student as any).house || "NA"],
                      ["Father's Name", student.fatherName, "Mother's Name", student.motherName || ""],
                    ].map(([lLabel, lVal, rLabel, rVal], i) => (
                      <React.Fragment key={i}>
                        {/* Left column widened (50% -> 62%) so a long student
                            name (up to ~24 characters) always fits on one line
                            without wrapping. Right column shifts right to
                            make room — matches the single-student page. */}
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

                  <p className="academic-heading" style={{ fontSize: "15px", fontWeight: "bold", margin: "8px 0 6px 0", color: "#1d3b8b", textTransform: "uppercase", letterSpacing: "0.5px" }}>
                    Academic Achievements
                  </p>

                  {/* MARKS TABLE */}
                  <div style={{ overflowX: "auto" }}>
                    <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "14px", fontWeight: 600, border: "1px solid #333", fontFamily: "'Times New Roman', Times, serif" }}>
                      <thead>
                        <tr>
                          <th rowSpan={2} style={{ border: "1px solid #333", padding: "7px 8px", textAlign: "left", fontWeight: "bold", fontSize: "12px", verticalAlign: "middle", width: "110px" }}>SUBJECT</th>
                          {exams.map((exam) => (
                            <th key={exam.id} colSpan={isGradeOn(exam.id) ? 2 : 1} style={{ border: "1px solid #333", padding: "6px 4px", textAlign: "center", fontWeight: "bold", fontSize: "12px" }}>{exam.name}</th>
                          ))}
                          <th colSpan={isGradeOn("final") ? 3 : 2} style={{ border: "1px solid #333", padding: "6px 4px", textAlign: "center", fontWeight: "bold", fontSize: "12px" }}>Grand Total</th>
                        </tr>
                        <tr>
                          {exams.map((exam) => {
                            const first = subjects[0]?.examMarks.find((em) => em.examId === exam.id);
                            const examMax = first?.maxMarks ?? exam.totalMaxMarks ?? 0;
                            return (
                            <React.Fragment key={`mo-${exam.id}`}>
                              <th style={{ border: "1px solid #333", padding: "5px", textAlign: "center", fontSize: "12px", fontWeight: "bold" }}>Marks Obtained<br />({examMax})</th>
                              {isGradeOn(exam.id) && <th style={{ border: "1px solid #333", padding: "5px", textAlign: "center", fontSize: "12px", fontWeight: "bold" }}>Grade</th>}
                            </React.Fragment>
                            );
                          })}
                          <th style={{ border: "1px solid #333", padding: "5px", textAlign: "center", fontSize: "13px", fontWeight: "bold", width: "80px" }}>Maximum Marks</th>
                          <th style={{ border: "1px solid #333", padding: "5px", textAlign: "center", fontSize: "13px", fontWeight: "bold", width: "80px" }}>Marks Obtained</th>
                          {isGradeOn("final") && <th style={{ border: "1px solid #333", padding: "5px", textAlign: "center", fontSize: "13px", fontWeight: "bold", width: "60px" }}>Grade</th>}
                        </tr>
                      </thead>
                      <tbody>
                        {subjects.map((subject, sIdx) => (
                          <tr key={sIdx}>
                            <td style={{ border: "1px solid #333", padding: "7px 8px", fontWeight: "700", fontSize: "15px", textTransform: "uppercase" }}>{subject.subjectName}</td>
                            {exams.map((exam) => {
                              const em = subject.examMarks.find((x) => x.examId === exam.id);
                              return (
                                <React.Fragment key={exam.id}>
                                  <td style={{ border: "1px solid #333", padding: "7px 4px", textAlign: "center" }}>
                                    {em?.isAbsent ? <span style={{ color: "#b91c1c", fontWeight: "600" }}>{(em?.attendanceStatus === "MEDICAL" ? "ML" : em?.attendanceStatus === "LEAVE" ? "L" : "AB")}</span> : <span style={{ fontWeight: "700", fontSize: "16px" }}>{em?.marks ?? "-"}</span>}
                                  </td>
                                  {isGradeOn(exam.id) && (
                                    <td style={{ border: "1px solid #333", padding: "6px 4px", textAlign: "center", fontWeight: "600" }}>{em?.isAbsent ? (em?.attendanceStatus === "MEDICAL" ? "ML" : em?.attendanceStatus === "LEAVE" ? "L" : "AB") : (em?.grade || "—")}</td>
                                  )}
                                </React.Fragment>
                              );
                            })}
                            <td style={{ border: "1px solid #333", padding: "7px 4px", textAlign: "center", fontSize: "15px" }}>{subject.totalMaxMarks}</td>
                            <td style={{ border: "1px solid #333", padding: "7px 4px", textAlign: "center", fontWeight: "bold", fontSize: "16px" }}>{subject.totalMarks}</td>
                            {isGradeOn("final") && <td style={{ border: "1px solid #333", padding: "7px 4px", textAlign: "center", fontWeight: "600", fontSize: "15px" }}>{subject.finalGrade || "—"}</td>}
                          </tr>
                        ))}

                        <tr style={{ fontWeight: "bold" }}>
                          <td style={{ border: "1px solid #333", padding: "6px 8px", fontWeight: "bold", textAlign: "center", textTransform: "uppercase" }}>Total</td>
                          {exams.map((exam) => {
                            let examTotal = 0;
                            subjects.forEach((subject) => {
                              const mark = subject.examMarks.find((em) => em.examId === exam.id);
                              if (mark && !mark.isAbsent && mark.marks !== null) examTotal += mark.marks;
                            });
                            return (
                              <React.Fragment key={`total-${exam.id}`}>
                                <td style={{ border: "1px solid #333", padding: "6px 4px", textAlign: "center" }}>{examTotal}</td>
                                {isGradeOn(exam.id) && <td style={{ border: "1px solid #333", padding: "6px 4px", textAlign: "center", fontWeight: "bold" }}>{exam.grade || "—"}</td>}
                              </React.Fragment>
                            );
                          })}
                          <td style={{ border: "1px solid #333", padding: "6px 4px", textAlign: "center" }}>{grandTotal.totalMaxMarks}</td>
                          <td style={{ border: "1px solid #333", padding: "6px 4px", textAlign: "center" }}>{grandTotal.totalMarks}</td>
                          {isGradeOn("final") && <td style={{ border: "1px solid #333", padding: "6px 4px", textAlign: "center", fontWeight: "bold" }}>{grandTotal.grade || "—"}</td>}
                        </tr>

                        <tr style={{ fontWeight: "bold" }}>
                          <td style={{ border: "1px solid #333", padding: "6px 8px", fontWeight: "bold", textAlign: "center", textTransform: "uppercase" }}>Percentage</td>
                          {exams.map((exam) => {
                            let examTotal = 0;
                            let examMax = 0;
                            subjects.forEach((subject) => {
                              const mark = subject.examMarks.find((em) => em.examId === exam.id);
                              if (mark) { examMax += mark.maxMarks; if (!mark.isAbsent && mark.marks !== null) examTotal += mark.marks; }
                            });
                            const p = examMax > 0 ? ((examTotal / examMax) * 100).toFixed(2) : "0";
                            return <td key={`pct-${exam.id}`} colSpan={isGradeOn(exam.id) ? 2 : 1} style={{ border: "1px solid #333", padding: "6px 4px", textAlign: "center" }}>{p}%</td>;
                          })}
                          <td colSpan={isGradeOn("final") ? 3 : 2} style={{ border: "1px solid #333", padding: "6px 4px", textAlign: "center", fontWeight: "bold" }}>{grandTotal.percentage}%</td>
                        </tr>

                        <tr style={{ fontWeight: "bold" }}>
                          <td style={{ border: "1px solid #333", padding: "6px 8px", fontWeight: "bold", textAlign: "center", textTransform: "uppercase" }}>Division</td>
                          {exams.map((exam) => (
                            <td key={`div-${exam.id}`} colSpan={isGradeOn(exam.id) ? 2 : 1} style={{ border: "1px solid #333", padding: "6px 4px", textAlign: "center" }}>{examDivisionLabel(exam)}</td>
                          ))}
                          <td colSpan={isGradeOn("final") ? 3 : 2} style={{ border: "1px solid #333", padding: "6px 4px", textAlign: "center" }}>{divisionLabel}</td>
                        </tr>
                      </tbody>
                    </table>
                  </div>

                  {/* RESULT STRIP */}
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

                  {/* LIFE SKILLS + HEALTH */}
                  <div className="skills-health-row" style={{ display: "flex", alignItems: "stretch", gap: "10px", marginTop: "6px" }}>
                    <table style={{ ...tableStyle, flex: "3 1 0%", alignSelf: "stretch" }}>
                      <tbody>
                        <tr>
                          <td style={{ ...headerCellStyle, textAlign: "center", width: scope === "half-yearly" ? "72%" : "60%" }}>Class Teacher Evaluation</td>
                          <td style={{ ...headerCellStyle, textAlign: "center", width: scope === "half-yearly" ? "28%" : "20%", padding: "4px 2px", whiteSpace: "nowrap" }}>{termNames.term1}</td>
                          {scope !== "half-yearly" && <td style={{ ...headerCellStyle, textAlign: "center", width: "20%", padding: "4px 2px", whiteSpace: "nowrap" }}>{termNames.term2}</td>}
                        </tr>
                        {skillRows.map((skill: any, i: number) => (
                          <tr key={i}>
                            <td style={skillCellStyle}>{skill?.skillName || ""}</td>
                            <td style={{ ...skillCellStyle, textAlign: "center" }}>{skill?.term1Value || ""}</td>
                            {scope !== "half-yearly" && <td style={{ ...skillCellStyle, textAlign: "center" }}>{skill?.term2Value || ""}</td>}
                          </tr>
                        ))}
                      </tbody>
                    </table>

                    <div style={{ flex: "2 1 0%", display: "flex", flexDirection: "column", gap: "6px" }}>
                      {rightTables.map(({ title, rows }) => {
                        // In the Health table only: pair every two rows onto
                        // ONE row (Height+Weight, then Blood Group+Dental
                        // Hygiene) so it renders as a 2x2 grid. Header spans
                        // all 4 columns here so paired cells never spill
                        // outside the table's own box. Matches the
                        // single-student page exactly.
                        const isHealth = title === "Health";
                        const displayRows: any[] = isHealth
                          ? rows.reduce((acc: any[], row, idx) => {
                              if (idx % 2 === 0) acc.push([...row]);
                              else acc[acc.length - 1].push(...row);
                              return acc;
                            }, [])
                          : rows;
                        const rowCount = displayRows.length + 1;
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

                  {/* CLASS TEACHER'S REMARK */}
                  <table className="remark-table" style={{ width: "100%", borderCollapse: "collapse", fontSize: "15px", border: "1px solid #333", borderTop: "none", marginTop: "6px" }}>
                    <tbody>
                      <tr>
                        <td style={{ border: "1px solid #333", padding: "6px 8px", fontWeight: "bold", width: "22%", textAlign: "center", backgroundColor: "#fff" }}>Class Teacher's Remark</td>
                        <td style={{ border: "1px solid #333", padding: "6px 10px", height: "45px", verticalAlign: "top", fontSize: "13px" }}>{(reportData as any)?.health?.classTeacherRemark || ""}</td>
                      </tr>
                    </tbody>
                  </table>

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
            </div>
          );
        })}
      </div>

      {/* Print styles — same rules as the single-student page, applied
          per-student page block via .bulk-consolidated-page */}
      <style>{`
        /* The app's global dark-mode stylesheet has a site-wide rule
           "html.dark thead th { background-color: #1e293b; color: #94a3b8 }"
           (and similar for tbody rows) meant for normal data tables. Its
           specificity (element+class+element+element) is actually HIGHER
           than a single ".bulk-consolidated-page thead th" class selector,
           so it was winning and turning every header navy/near-black
           regardless of !important on both sides. The single-student
           Consolidated page never hits this because it scopes with an ID
           (#print-area), and IDs always outrank classes. This page has a
           unique id per report instead, so the fix here is to repeat the
           class selector (".bulk-consolidated-page.bulk-consolidated-page")
           — a standard way to raise a class selector's specificity above
           an element+class+element+element selector without touching the
           shared global stylesheet or any other page. */
        .bulk-consolidated-page.bulk-consolidated-page h1.school-name-title { color: var(--school-color) !important; }
        .bulk-consolidated-page.bulk-consolidated-page thead th { background-color: #d9d9d9 !important; color: #000 !important; }
        .bulk-consolidated-page.bulk-consolidated-page tbody tr,
        .bulk-consolidated-page.bulk-consolidated-page tbody tr td { background-color: #ffffff !important; color: #111 !important; }
        /* Same specificity fix for the global dark-mode zebra-striping /
           hover rules, so a data row never shows the dark-theme tint here. */
        .bulk-consolidated-page.bulk-consolidated-page tbody tr:nth-child(even) { background-color: #ffffff !important; }
        .bulk-consolidated-page.bulk-consolidated-page tbody tr:hover { background-color: #ffffff !important; }
        /* Phone / narrow window: shrink each 850px report to fit the screen. */
        @media screen {
          .bulk-consolidated-page { zoom: var(--screen-zoom, 1); }
          .report-print-wrap { overflow-x: hidden; }
        }
        @media print {
          body * { visibility: hidden !important; }
          .report-print-wrap, .report-print-wrap * { visibility: visible !important; }
          .bulk-consolidated-page {
            page-break-after: always !important;
            break-after: page !important;
            page-break-inside: avoid !important;
            break-inside: avoid !important;
          }
          .bulk-consolidated-page:last-child { page-break-after: auto !important; break-after: auto !important; }
          /* Same trick the single-student page uses on #print-area: when a
             fixed-width (850px) box is shrunk with CSS "zoom", the browser
             keeps it pinned to the top-LEFT of its normal-flow position —
             it does NOT re-center inside its "margin: 0 auto" parent. That
             is exactly why bulk pages were drifting left with blank space
             on the right while the single-student page (which instead
             forces #print-area to position:absolute + width:100% so the
             zoom has no parent box to misalign against) stayed centered.
             Applying that same position:absolute + width:100% here makes
             every bulk page center itself identically to the single page. */
          .bulk-consolidated-page { position: relative !important; }
          .bulk-consolidated-page > div {
            position: absolute !important;
            left: 0 !important;
            top: 0 !important;
            width: 100% !important;
            margin: 0 !important;
            zoom: var(--print-zoom, 1) !important;
            border: 2px solid #111 !important;
            box-shadow: none !important;
          }
          body { margin: 0 !important; padding: 0 !important; }
          aside, nav, .sidebar, [class*="sidebar"], [class*="TopNavbar"] { display: none !important; }
          @page { size: A4 portrait; margin: 4mm; }
          tr { page-break-inside: avoid; }

          /* Same print-size shrink rules as the single-student Consolidated
             page (#print-area there), scoped here to .bulk-consolidated-page.
             Without these, each student's report runs slightly taller than
             one A4 page at normal on-screen font sizes, so EVERY student
             silently became 2 printed pages instead of 1 (81 students → 162
             sheets) — that's what was making the browser's print preview so
             slow to build, not a performance bug in the app itself. */
          .bulk-consolidated-page table { font-size: 10px; }
          .bulk-consolidated-page > div { padding: 10px 16px !important; border-width: 1px !important; }
          .bulk-consolidated-page table td, .bulk-consolidated-page table th { padding: 5px 7px !important; }
          .bulk-consolidated-page table { font-size: 13px !important; line-height: 1.3 !important; }
          .bulk-consolidated-page h1.school-name-title { font-size: 54px !important; letter-spacing: 6px !important; line-height: 1.05 !important; }
          .bulk-consolidated-page table, .bulk-consolidated-page table td, .bulk-consolidated-page table th { border: 1.5px solid #000 !important; }
          .bulk-consolidated-page div[style*="1px solid #333"], .bulk-consolidated-page div[style*="1px solid #444"] { border-color: #000 !important; }
          .bulk-consolidated-page img[alt="School Logo"] { width: 64px !important; height: 64px !important; }
          .bulk-consolidated-page img[alt="Student"], .bulk-consolidated-page div[style*="98px"] { width: 82px !important; height: 98px !important; min-width: 82px !important; max-width: 82px !important; }
          .bulk-consolidated-page img[alt="Student"] { object-fit: cover !important; object-position: center 20% !important; background: #fff !important; }
          .bulk-consolidated-page p { font-size: inherit; margin-top: 3px !important; margin-bottom: 3px !important; }
          .bulk-consolidated-page .academic-heading + div { margin-top: 4px !important; }
          .bulk-consolidated-page .print-signatures { margin-top: 24px !important; }
          .bulk-consolidated-page .student-info-block { font-size: 15px !important; line-height: 1.5 !important; padding: 6px 12px !important; margin-top: 5px !important; margin-bottom: 5px !important; }
          .bulk-consolidated-page .skills-health-row { font-size: 12px !important; margin-top: 8px !important; }
          .bulk-consolidated-page .skills-health-row td { padding: 4px 8px !important; font-size: 12px !important; }
          .bulk-consolidated-page .skills-health-row tr:first-child td { font-size: 13.5px !important; }
          .bulk-consolidated-page .remark-table td, .bulk-consolidated-page .result-strip-table td { padding: 5px 8px !important; font-size: 13px !important; }
          .bulk-consolidated-page .result-strip-table tr:last-child td { font-size: 15px !important; }
          .bulk-consolidated-page .academic-heading { margin: 6px 0 4px 0 !important; font-size: 14px !important; }

          .report-watermark {
            position: absolute !important; top: 26% !important; left: 50% !important;
            transform: translateX(-50%) !important; width: auto !important; height: auto !important;
            max-width: 60% !important; max-height: 50% !important; opacity: 0.08 !important;
            -webkit-print-color-adjust: exact; print-color-adjust: exact;
          }
        }
      `}</style>
    </>
  );
};

export default ConsolidatedBulkReportCard;
