// ConsolidatedCardParts.tsx — pieces of the consolidated (Half Yearly / Annual)
// report card that were copy-pasted in ConsolidatedReportCard.tsx (single) and
// ConsolidatedBulkReportCard.tsx (bulk print). Markup and styles are exactly
// the old ones, so the printed card looks the same; now a change is made once.
import React from "react";
import { ToolRow } from "./LogoSizeControl";

// Toolbox rows (category boxes): Terms row (Content box) and Fit/Watermark rows (Print box)
export function ConsolidatedTermsRow({ scope, onScopeChange }: { scope: string; onScopeChange: (scope: string) => void }) {
  return (
    <ToolRow label="Terms">
      <select
        value={scope}
        onChange={(e) => onScopeChange(e.target.value)}
        className="w-full sm:w-auto border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary-500 focus:border-primary-500"
        title="Half Yearly shows FA1, FA2 and SA1 only. Full Year shows every term."
      >
        <option value="half-yearly">Half Yearly (FA1, FA2, SA1)</option>
        <option value="full">Full Year (All Terms)</option>
      </select>
    </ToolRow>
  );
}

export function ConsolidatedPrintLayoutRows({ printScale, setPrintScale, showWatermark, setShowWatermark }: {
  printScale: string; setPrintScale: (v: string) => void;
  showWatermark: boolean; setShowWatermark: (v: boolean) => void;
}) {
  return (
    <>
      <ToolRow label="Fit to Page">
        <select
          value={printScale}
          onChange={(e) => setPrintScale(e.target.value)}
          className="w-full sm:w-auto border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary-500 focus:border-primary-500"
          title="Shrinks the printed report so it stays on one A4 page"
        >
          <option value="1">100% (original size)</option>
          <option value="0.95">95%</option>
          <option value="0.9">90%</option>
          <option value="0.85">85% (fits one A4 page)</option>
          <option value="0.8">80%</option>
        </select>
      </ToolRow>
      <ToolRow label="Watermark">
        <label className="flex items-center gap-2 text-sm text-gray-900 cursor-pointer">
          <input type="checkbox" checked={showWatermark} onChange={(e) => setShowWatermark(e.target.checked)} className="w-4 h-4 accent-primary-600" />
          Watermark dikhao
        </label>
      </ToolRow>
    </>
  );
}

// Toolbar: Terms (Half Yearly / Full), Fit to Page, Watermark
export function ConsolidatedPrintOptions({ scope, onScopeChange, printScale, setPrintScale, showWatermark, setShowWatermark }: {
  scope: string;
  onScopeChange: (scope: string) => void;
  printScale: string;
  setPrintScale: (v: string) => void;
  showWatermark: boolean;
  setShowWatermark: (v: boolean) => void;
}) {
  return (
    <>
      <div className="flex items-center gap-2">
        <label className="text-sm font-medium text-gray-700">Terms:</label>
        <select
          value={scope}
          onChange={(e) => onScopeChange(e.target.value)}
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
    </>
  );
}

// Name / Class / Admission No / Roll No / DOB / House / Father / Mother
export function StudentInfoBlock({ student }: { student: any }) {
  return (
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
  );
}

// Overall Marks | Percentage | Result | Overall Grade | Rank
export function ResultStrip({ grandTotal, resultLabel, isGradeOn }: { grandTotal: any; resultLabel: any; isGradeOn: (key: string) => boolean }) {
  return (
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
  );
}

// Right column: Health (2x2), Attendance, Student Status
export function SideTables({ rightTables, tableStyle, cellStyle, headerCellStyle }: {
  rightTables: { title: string; rows: [string, any][] }[];
  tableStyle: React.CSSProperties;
  cellStyle: React.CSSProperties;
  headerCellStyle: React.CSSProperties;
}) {
  return (
    <>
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
    </>
  );
}

// Class Teacher's Remark (bottom, full width)
export function RemarkTable({ reportData }: { reportData: any }) {
  return (
    <table className="remark-table" style={{ width: "100%", borderCollapse: "collapse", fontSize: "15px", border: "1px solid #333", borderTop: "none", marginTop: "6px" }}>
      <tbody>
        <tr>
          <td style={{ border: "1px solid #333", padding: "6px 8px", fontWeight: "bold", width: "22%", textAlign: "center", backgroundColor: "#fff" }}>Class Teacher's Remark</td>
          <td style={{ border: "1px solid #333", padding: "6px 10px", height: "45px", verticalAlign: "top", fontSize: "13px" }}>{(reportData as any)?.health?.classTeacherRemark || ""}</td>
        </tr>
      </tbody>
    </table>
  );
}
