

import { useState, useEffect, useRef } from "react";
import { useNavigate } from "react-router-dom";
import axios from "axios";
import { getPrintSignatureHTML } from "../../components/PrintSignature";
import { getFullUrl } from "../../utils/url";
import { useUrlFilters } from "../../hooks/useUrlFilters";

interface AcademicYear { id: string; name: string; }
interface ClassItem { id: string; name: string; }
interface Section { id: string; name: string; }
interface TenantInfo {
  name: string;
  logoUrl?: string;
  address?: string;
  phone?: string;
  email?: string;
  type?: string;
}

// Default selected columns (initial selection)
const DEFAULT_SELECTED = [
  "admissionNo", "firstName", "lastName", "fatherName", "gender", "dob", "phone", "status",
];

const PrintStudents = () => {
  const navigate = useNavigate();
  const printRef = useRef<HTMLDivElement>(null);

  // Optional presets from the URL (?cols=admissionNo,email&sort=className) -- this is how every
  // "General Report" tile on the Reports page (Student Directory, Email Directory, Class-wise
  // List, etc.) opens THIS one page with a different starting point, instead of each being a
  // separate hardcoded report. Read once; after that the checkboxes/sort are the user's own.
  const urlPresetCols = useRef<string[] | null>(
    (() => {
      const raw = new URLSearchParams(window.location.search).get("cols");
      return raw ? raw.split(",").filter(Boolean) : null;
    })()
  );
  const [sortKey] = useState<string>(() => new URLSearchParams(window.location.search).get("sort") || "");
  const [presetTitle] = useState<string>(() => new URLSearchParams(window.location.search).get("title") || "");
  // Super Admin "emergency view" of one tenant\'s data -- see ReportsPage.tsx\'s handleNavigate
  // and the backend\'s resolveTenant middleware, which is the only place this is honoured.
  const tenantOverride = useRef<string>(new URLSearchParams(window.location.search).get("tenantId") || "");
  const withTenant = (params: any = {}) => (tenantOverride.current ? { ...params, tenantId: tenantOverride.current } : params);

  // Filters
  // Year / class / section live in the URL (audit 2.5).
  const [urlFilters, setUrlFilter] = useUrlFilters({ yearId: "", classId: "", sectionId: "" });
  const academicYearId = urlFilters.yearId;
  const classId = urlFilters.classId;
  const sectionId = urlFilters.sectionId;
  const setAcademicYearId = (v: string) => setUrlFilter("yearId", v);
  const setClassId = (v: string) => setUrlFilter("classId", v);
  const setSectionId = (v: string) => setUrlFilter("sectionId", v);

  // Data
  const [academicYears, setAcademicYears] = useState<AcademicYear[]>([]);
  const [classes, setClasses] = useState<ClassItem[]>([]);
  const [sections, setSections] = useState<Section[]>([]);
  const [students, setStudents] = useState<any[]>([]);

  // Tenant info from localStorage (saved by Dashboard)
  const [tenant] = useState<TenantInfo | null>(() => {
    try {
      return JSON.parse(localStorage.getItem("tenant") || "null");
    } catch {
      return null;
    }
  });

  // Dynamic columns
  const [availableColumns, setAvailableColumns] = useState<{ key: string; label: string }[]>([]);
  const [selectedColumns, setSelectedColumns] = useState<string[]>(DEFAULT_SELECTED);

  // UI
  const [loading, setLoading] = useState(false);
  const [showPreview, setShowPreview] = useState(false);

  // Fetch dropdowns
  useEffect(() => {
    const fetchData = async () => {
      try {
        const [yearRes, classRes] = await Promise.all([
          axios.get(getFullUrl("/api/academic"), { params: withTenant() }),
          axios.get(getFullUrl("/api/class"), { params: withTenant() }),
        ]);
        const years = yearRes.data?.data || yearRes.data || [];
        const cls = classRes.data?.data || classRes.data || [];
        setAcademicYears(Array.isArray(years) ? years : []);
        setClasses(Array.isArray(cls) ? cls : []);
      } catch (err) {
        console.error("Failed to load data:", err);
      }
    };
    fetchData();
  }, []);

  // Fetch sections
  useEffect(() => {
    if (!classId) { setSections([]); return; }
    axios.get(getFullUrl("/api/section"), { params: withTenant({ classId }) })
      .then((res) => {
        const data = res.data?.data || res.data || [];
        setSections(Array.isArray(data) ? data : []);
      })
      .catch(() => setSections([]));
  }, [classId]);

  // Build dynamic columns from student data
  const buildColumnsFromData = (studentList: any[]) => {
    if (studentList.length === 0) return;

    const excludeKeys = ["id", "tenantId", "isDeleted", "deletedAt", "createdAt", "updatedAt", "enrollments", "photoUrl", "academicYearId"];

    const labelMap: Record<string, string> = {
      firstName: "First Name",
      lastName: "Last Name",
      admissionNo: "Admission No",
      srNo: "SR No",
      rollNumber: "Roll No",
      fatherName: "Father Name",
      motherName: "Mother Name",
      fatherPhone: "Father Phone",
      motherPhone: "Mother Phone",
      fatherOccupation: "Father Occupation",
      motherOccupation: "Mother Occupation",
      guardianName: "Guardian Name",
      guardianPhone: "Guardian Phone",
      guardianRelation: "Guardian Relation",
      gender: "Gender",
      dob: "Date of Birth",
      phone: "Phone",
      email: "Email",
      address: "Address",
      aadharNo: "Aadhar No",
      category: "Category",
      religion: "Religion",
      caste: "Caste",
      bloodGroup: "Blood Group",
      nationality: "Nationality",
      house: "House",
      status: "Status",
      admissionDate: "Admission Date",
      parentPhone: "Parent Phone",
      className: "Class",
      sectionName: "Section",
      academicYearName: "Academic Year",
    };

    const allKeys = new Set<string>();
    studentList.forEach((student) => {
      Object.keys(student).forEach((key) => {
        if (!excludeKeys.includes(key)) allKeys.add(key);
      });
    });

    allKeys.add("rollNumber");
    allKeys.add("className");
    allKeys.add("sectionName");
    allKeys.add("house");

    const columns = Array.from(allKeys).map((key) => ({
      key,
      label: labelMap[key] || key.replace(/([A-Z])/g, " $1").replace(/^./, (s) => s.toUpperCase()),
    }));

    const priority = ["admissionNo", "srNo", "rollNumber", "firstName", "lastName", "fatherName", "motherName", "gender", "dob", "phone", "className", "sectionName", "address", "status"];
    columns.sort((a, b) => {
      const aIdx = priority.indexOf(a.key);
      const bIdx = priority.indexOf(b.key);
      if (aIdx !== -1 && bIdx !== -1) return aIdx - bIdx;
      if (aIdx !== -1) return -1;
      if (bIdx !== -1) return 1;
      return a.label.localeCompare(b.label);
    });

    setAvailableColumns(columns);
    const validKeys = new Set(columns.map((c) => c.key));
    setSelectedColumns((prev) => {
      const filtered = prev.filter((k) => validKeys.has(k));
      if (filtered.length > 0) return filtered;
      // First load: a report tile's own column preset wins over the generic default.
      const preset = urlPresetCols.current?.filter((k) => validKeys.has(k));
      if (preset && preset.length > 0) return preset;
      return DEFAULT_SELECTED.filter((k) => validKeys.has(k));
    });
  };

  // Toggle column
  const toggleColumn = (key: string) => {
    setSelectedColumns((prev) =>
      prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key]
    );
  };

  const selectAllColumns = () => setSelectedColumns(availableColumns.map((c) => c.key));
  const deselectAllColumns = () => setSelectedColumns([]);

  // Fetch students
  const fetchStudents = async () => {
    setLoading(true);
    try {
      const params: any = { limit: 9999 };
      if (academicYearId) params.academicYearId = academicYearId;
      if (classId) params.classId = classId;
      if (sectionId) params.sectionId = sectionId;

      const res = await axios.get(getFullUrl("/api/students"), { params: withTenant(params) });
      const result = res.data?.data;
      let studentList = result?.students || [];
      // A report tile can ask the list be sorted so it reads as "grouped" (e.g. Class-wise ->
      // sort by className, House-wise -> sort by house) without a separate grouped view.
      if (sortKey) {
        studentList = [...studentList].sort((a: any, b: any) => {
          const av = sortKey === "className" ? (a.enrollments?.[0]?.class?.name || "")
            : sortKey === "sectionName" ? (a.enrollments?.[0]?.section?.name || "")
            : sortKey === "rollNumber" ? (parseInt(a.enrollments?.[0]?.rollNumber || "") || 0)
            : (a[sortKey] || "");
          const bv = sortKey === "className" ? (b.enrollments?.[0]?.class?.name || "")
            : sortKey === "sectionName" ? (b.enrollments?.[0]?.section?.name || "")
            : sortKey === "rollNumber" ? (parseInt(b.enrollments?.[0]?.rollNumber || "") || 0)
            : (b[sortKey] || "");
          if (typeof av === "number" && typeof bv === "number") return av - bv;
          return String(av).localeCompare(String(bv), undefined, { numeric: true });
        });
      }
      setStudents(studentList);
      setShowPreview(true);
      buildColumnsFromData(studentList);
    } catch (err) {
      console.error("Failed to fetch students:", err);
      setStudents([]);
    } finally {
      setLoading(false);
    }
  };

  // Get cell value
  const getCellValue = (student: any, key: string) => {
    if (key === "rollNumber") return student.enrollments?.[0]?.rollNumber || "-";
    if (key === "className") return student.enrollments?.[0]?.class?.name || "-";
    if (key === "sectionName") return student.enrollments?.[0]?.section?.name || "-";
    if (key === "academicYearName") return student.enrollments?.[0]?.academicYear?.name || "-";
    if (key === "dob" || key === "admissionDate") {
      return student[key] ? new Date(student[key]).toLocaleDateString("en-IN") : "-";
    }
    return student[key] || "-";
  };

  // Helper functions
  const getClassName = () => classes.find((c) => c.id === classId)?.name || "All Classes";
  const getSectionName = () => sections.find((s) => s.id === sectionId)?.name || "All Sections";
  const getYearName = () => academicYears.find((y) => y.id === academicYearId)?.name || "";

  // PRINT
  const handlePrint = async () => {
    const signatureHTML = await getPrintSignatureHTML();
    const printWindow = window.open("", "_blank");
    if (!printWindow) return;

    const schoolName = tenant?.name || "School Name";
    const schoolLogo = tenant?.logoUrl || "";
    const schoolAddress = tenant?.address || "";
    const schoolPhone = tenant?.phone || "";
    const schoolEmail = tenant?.email || "";
    const className = getClassName();
    const yearName = getYearName() ? " | " + getYearName() : "";
    const totalStudents = students.length;
    const printDate = new Date().toLocaleDateString("en-IN");
    const printTime = new Date().toLocaleTimeString("en-IN");

    // Build table HTML SEPARATELY — NO nested backticks
    let tableHeaderCells = '<th style="width:30px;text-align:center;border:1px solid #333;padding:5px 8px;background:#f0f0f0;font-weight:bold;">#</th>';
    selectedColumns.forEach((key) => {
      const label = availableColumns.find((c) => c.key === key)?.label || key;
      tableHeaderCells += '<th style="border:1px solid #333;padding:5px 8px;background:#f0f0f0;font-weight:bold;text-align:left;">' + label + '</th>';
    });

    let tableRows = "";
    students.forEach((student, idx) => {
      const bgColor = idx % 2 === 0 ? "#fff" : "#f9f9f9";
      let cells = '<td style="width:30px;text-align:center;border:1px solid #333;padding:5px 8px;">' + (idx + 1) + '</td>';
      selectedColumns.forEach((key) => {
        const val = getCellValue(student, key);
        cells += '<td style="border:1px solid #333;padding:5px 8px;text-align:left;">' + val + '</td>';
      });
      tableRows += '<tr style="background:' + bgColor + ';">' + cells + '</tr>';
    });

    // tfoot with display:table-footer-group repeats at the bottom of EVERY printed page
    // (a plain position:fixed div, used elsewhere in the app for single-page documents, does
    // NOT repeat reliably across a multi-page table like this one -- it only landed on
    // whichever page the normal document flow happened to place it, cramped right under the
    // last row). thead repeating per page is a welcome side effect: column names stay visible
    // on page 2, 3, etc. too.
    const footerYear = new Date().getFullYear();
    const footerRow = '<tfoot><tr><td colspan="' + (selectedColumns.length + 1) + '" style="border:none;padding-top:6px;text-align:center;font-size:7pt;color:#999;">' +
      '<img src="/ynlogo.png" alt="" style="width:9pt;height:9pt;object-fit:contain;vertical-align:middle;margin-right:4pt;opacity:0.85;" />' +
      '&copy; ' + footerYear + ' YNSoftware. All rights reserved.' +
      '</td></tr></tfoot>';
    const tableHTML = '<table style="width:100%;border-collapse:collapse;font-size:11px;margin-top:5px;"><thead><tr>' + tableHeaderCells + '</tr></thead>' + footerRow + '<tbody>' + tableRows + '</tbody></table>';

    // Build logo
    const logoHTML = schoolLogo ? '<img src="' + (getFullUrl(schoolLogo) || schoolLogo) + '" alt="Logo" style="width:78px;height:78px;object-fit:contain;border-radius:4px;" />' : "";

    // Build contact line
    let contactLine = "";
    if (schoolPhone || schoolEmail) {
      contactLine = '<p style="font-size:10.5px;color:#777;margin:0;line-height:1.15;">';
      if (schoolPhone) contactLine += "Ph: " + schoolPhone;
      if (schoolPhone && schoolEmail) contactLine += " | ";
      if (schoolEmail) contactLine += "Email: " + schoolEmail;
      contactLine += "</p>";
    }

    const htmlContent = [
  "<!DOCTYPE html><html><head>",
  "<title></title>",
  // Base page style -- without this, the page had no margin/padding or font at all and the
  // header sat flush against the paper edge (the "ganda"/messy look). One place, fixes every
  // print from this page, portrait or landscape.
  '<style>',
  '  @page { margin: 14mm 12mm; }',
  '  * { box-sizing: border-box; }',
  '  body { font-family: Arial, Helvetica, sans-serif; color: #222; margin: 0; padding: 0; }',
  '  thead { display: table-header-group; }', // column names repeat on every printed page
  '  tfoot { display: table-footer-group; }', // the copyright line repeats at the bottom of every page
  '  table { page-break-inside: auto; } tr { page-break-inside: avoid; }',
  '</style>',
  "</head><body>",

  // Header block: logo + school info + print info, THEN the title, THEN one single
  // separating line underneath all of it (title moved above the line, per request).
  // Left and right columns share the same fixed width so the centre block is truly centred
  // (an auto-width right column, as this used to be, pushed the whole row off-balance).
  '<div style="padding-bottom:6px;margin-bottom:8px;border-bottom:2px solid #333;">',

  '<div style="display:flex;align-items:center;justify-content:space-between;gap:12px;">',

  // LEFT LOGO
  '<div style="width:110px;flex:none;">' + logoHTML + '</div>',

  // CENTER SCHOOL INFO
  '<div style="text-align:center;flex:1;min-width:0;">',
  '<h1 style="font-size:23px;margin:0;line-height:1.05;font-weight:bold;text-transform:uppercase;letter-spacing:0.5px;">' + schoolName + '</h1>',
  schoolAddress
    ? '<p style="font-size:12px;color:#555;margin:0;line-height:1.15;">' + schoolAddress + '</p>'
    : '',
  contactLine,
  '</div>',

  // RIGHT PRINT INFO
  '<div style="width:110px;flex:none;text-align:right;font-size:10px;color:#555;line-height:1.7;">',
  '<div><strong>Print By:</strong> Admin</div>',
  '<div><strong>Date:</strong> ' + printDate + '</div>',
  '<div><strong>Time:</strong> ' + printTime + '</div>',
  '</div>',

  '</div>', // end flex row

  // REPORT TITLE -- matches the Exam List print format: a bold title line, then one
  // smaller centred subtitle line with Class / Section / Total underneath it (no side
  // columns or floats -- a float here is exactly what pushed this title off-centre from
  // "R.M.S. ACADEMY" above it, since it shrinks the centred line box on one side only).
  '<div style="text-align:center;padding-top:3px;">',
  '<div style="font-weight:bold;font-size:13.5px;text-transform:uppercase;letter-spacing:0.3px;">' + (presetTitle || 'Student List') + yearName + '</div>',
  '<div style="font-size:10.5px;color:#555;margin-top:2px;">Class: ' + className + ' | Section: ' + (sectionId ? getSectionName() : 'All Sections') + ' | Total Students: ' + totalStudents + '</div>',
  '</div>',

  '</div>', // end header block (line is on this div's bottom border)

  tableHTML,

  // PRINCIPAL SIGNATURE -- centred at the bottom (matches the Exam List print format);
  // getPrintSignatureHTML() already centres its own content, but the old wrapper pushed
  // that whole centred block to the right edge of the page instead of the page's middle.
  '<div style="margin-top:30px;text-align:center;">',
  signatureHTML,
  '</div>',

  // "Generated by" note. The YNSoftware copyright/logo line is NOT repeated here -- it is
  // the table's own <tfoot> above, which is what makes it appear on every printed page
  // instead of once whereever this fell in the document flow.
  '<div style="margin-top:15px;padding-top:10px;border-top:1px solid #ccc;font-size:9px;color:#777;text-align:right;">',
  'Generated by College ERP',
  '</div>',

  '<script>',
  // Guarded so window.print() (and therefore the print dialog) only ever fires ONCE.
  // Before this, when images were already cached/loaded, the normal "all images done" path
  // called doPrint() immediately AND the 3-second fallback timer below fired doPrint() again
  // a moment later -- opening the print dialog twice, needing two closes to get back to the form.
  'var printed = false;',
  'var fallbackTimer = null;',
  'function doPrint(){ if (printed) return; printed = true; if (fallbackTimer) clearTimeout(fallbackTimer); window.focus(); window.print(); setTimeout(function(){ window.close(); }, 300); }',
  'var imgs = Array.prototype.slice.call(document.images);',
  'if (imgs.length === 0) { doPrint(); }',
  'else {',
  '  var left = imgs.length;',
  '  var done = function(){ left--; if (left <= 0) doPrint(); };',
  '  imgs.forEach(function(img){',
  '    if (img.complete) { done(); }',
  '    else { img.addEventListener("load", done); img.addEventListener("error", done); }',
  '  });',
  '  fallbackTimer = setTimeout(doPrint, 3000);',
  '}',
  '</script>',
  '</body></html>',
].join("\n");

printWindow.document.write(htmlContent);
printWindow.document.close();
  };

  // EXPORT CSV
  const handleExcelExport = () => {
    const headers = selectedColumns.map(
      (key) => availableColumns.find((c) => c.key === key)?.label || key
    );

    const rows = students.map((student) =>
      selectedColumns.map((key) => {
        const val = getCellValue(student, key);
        if (typeof val === "string" && (val.includes(",") || val.includes('"'))) {
          return `"${val.replace(/"/g, '""')}"`;
        }
        return val;
      })
    );

    const csvContent = [headers.join(","), ...rows.map((r) => r.join(","))].join("\n");
    const BOM = "\uFEFF";
    const blob = new Blob([BOM + csvContent], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `Student_List_${getClassName()}_${getYearName() || "All"}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="p-6 max-w-7xl mx-auto">
      {/* Header */}
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-2xl font-bold text-gray-800 dark:text-white">🖨️ {presetTitle || "Print Student List"}</h1>
          <p className="text-gray-500 dark:text-gray-400 text-sm mt-1">Select filters and columns, then print or export</p>
        </div>
        <button onClick={() => navigate("/students")} className="px-4 py-2 bg-gray-200 dark:bg-gray-700 dark:text-white rounded-lg hover:bg-gray-300 dark:hover:bg-gray-600">← Back</button>
      </div>

      {/* Filters + Column Selection */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 mb-6">
        {/* Filters */}
        <div className="bg-white dark:bg-gray-800 p-5 rounded-xl shadow">
          <h2 className="text-lg font-semibold text-gray-700 dark:text-gray-200 mb-3">📋 Filters</h2>
          <div className="space-y-3">
            <select value={academicYearId} onChange={(e) => setAcademicYearId(e.target.value)} className="w-full px-3 py-2 border dark:border-gray-600 rounded-lg bg-white dark:bg-gray-700 dark:text-white">
              <option value="">All Academic Years</option>
              {academicYears.map((y) => (<option key={y.id} value={y.id}>{y.name}</option>))}
            </select>
            <select value={classId} onChange={(e) => { setClassId(e.target.value); setSectionId(""); }} className="w-full px-3 py-2 border dark:border-gray-600 rounded-lg bg-white dark:bg-gray-700 dark:text-white">
              <option value="">All Classes</option>
              {classes.map((c) => (<option key={c.id} value={c.id}>{c.name}</option>))}
            </select>
            <select value={sectionId} onChange={(e) => setSectionId(e.target.value)} className="w-full px-3 py-2 border dark:border-gray-600 rounded-lg bg-white dark:bg-gray-700 dark:text-white">
              <option value="">All Sections</option>
              {sections.map((s) => (<option key={s.id} value={s.id}>{s.name}</option>))}
            </select>
          </div>
          <button onClick={fetchStudents} disabled={loading} className="mt-4 w-full px-4 py-2 bg-primary-600 text-white rounded-lg hover:bg-primary-700 disabled:opacity-50">
            {loading ? "Loading..." : "🔍 Load Students"}
          </button>
        </div>

        {/* Column Selection */}
        <div className="bg-white dark:bg-gray-800 p-5 rounded-xl shadow lg:col-span-2">
          <div className="flex items-center justify-between mb-3">
            <h2 className="text-lg font-semibold text-gray-700 dark:text-gray-200">📊 Select Columns to Print</h2>
            <div className="flex gap-2">
              <button onClick={selectAllColumns} className="text-xs px-2 py-1 bg-primary-100 text-primary-700 rounded" disabled={availableColumns.length === 0}>Select All</button>
              <button onClick={deselectAllColumns} className="text-xs px-2 py-1 bg-gray-100 dark:bg-gray-700 text-gray-700 dark:text-gray-300 rounded" disabled={availableColumns.length === 0}>Clear All</button>
            </div>
          </div>
          {availableColumns.length === 0 ? (
            <div className="text-center py-8 text-gray-400 dark:text-gray-500">
              <p>📋 Click "Load Students" to see available columns</p>
            </div>
          ) : (
            <div className="grid grid-cols-2 md:grid-cols-4 gap-2 max-h-[300px] overflow-y-auto">
              {availableColumns.map((col) => (
                <label key={col.key} className={`flex items-center gap-2 p-2 rounded-lg cursor-pointer border text-sm ${selectedColumns.includes(col.key) ? "bg-teal-900/30 border-teal-500 text-teal-100" : "bg-gray-700 border-gray-600 text-gray-300"}`}>
                  <input type="checkbox" checked={selectedColumns.includes(col.key)} onChange={() => toggleColumn(col.key)} className="w-4 h-4" />
                  {col.label}
                </label>
              ))}
            </div>
          )}
          {selectedColumns.length > 0 && (
            <p className="text-xs text-gray-500 dark:text-gray-400 mt-2">{selectedColumns.length} columns selected</p>
          )}
        </div>
      </div>

      {/* Preview + Actions */}
      {showPreview && students.length > 0 && (
        <>
          <div className="flex gap-3 mb-4">
            <button onClick={handlePrint} className="flex items-center gap-2 px-5 py-2.5 bg-primary-600 text-white rounded-lg hover:bg-primary-700 font-medium">🖨️ Print PDF</button>
            <button onClick={handleExcelExport} className="flex items-center gap-2 px-5 py-2.5 bg-green-600 text-white rounded-lg hover:bg-green-700 font-medium">📊 Export Excel (CSV)</button>
            <span className="self-center text-sm text-gray-500 dark:text-gray-400">{students.length} students | {selectedColumns.length} columns</span>
          </div>

          <div className="bg-white dark:bg-gray-800 rounded-xl shadow overflow-auto max-h-[600px]">
            {/* On-screen Header (NOT included in print — ref is on table only). Title now sits
                ABOVE the separating line, together with the rest of the header. */}
            <div className="px-4 pt-2 pb-1.5 border-b-2 border-gray-800">
              {/* Logo and print-info columns share the SAME fixed width (w-28) so the centre
                  block is centred on the actual page, not just on the leftover space between
                  two different-width side columns (that mismatch is exactly why the school
                  name above looked off-centre from the "Student List" title below it). */}
              <div className="flex items-center justify-between gap-3">
                {/* LEFT — Logo */}
                <div className="w-28 flex-shrink-0">
                  {tenant?.logoUrl && <img src={tenant.logoUrl} alt="Logo" className="w-16 h-16 object-contain rounded" />}
                </div>
                {/* CENTER — Name + Address */}
                <div className="text-center flex-1 min-w-0">
                  <h1 className="text-xl font-bold uppercase dark:text-white leading-none">{tenant?.name || "School Name"}</h1>
                  {tenant?.address && <p className="text-xs text-gray-600 dark:text-gray-400 leading-tight mt-0.5">{tenant.address}</p>}
                  {(tenant?.phone || tenant?.email) && (
                    <p className="text-[10.5px] text-gray-500 dark:text-gray-400 leading-tight">
                      {tenant?.phone ? `Ph: ${tenant.phone}` : ""}{tenant?.phone && tenant?.email ? " | " : ""}{tenant?.email ? `Email: ${tenant.email}` : ""}
                    </p>
                  )}
                </div>
                {/* RIGHT — Print info */}
                <div className="w-28 flex-shrink-0 text-right text-[10px] text-gray-600 dark:text-gray-400 leading-relaxed">
                  <p><strong>Print By:</strong> Admin</p>
                  <p><strong>Date:</strong> {new Date().toLocaleDateString("en-IN")}</p>
                  <p><strong>Time:</strong> {new Date().toLocaleTimeString("en-IN")}</p>
                </div>
              </div>
              {/* Title row — moved above the border line */}
              <div className="text-center pt-1">
                <h2 className="text-sm font-semibold text-gray-700 dark:text-gray-200">
                  {presetTitle || "Student List"} — {getClassName()} {sectionId ? `- ${getSectionName()}` : ""} {getYearName() ? `| ${getYearName()}` : ""}
                </h2>
              </div>
            </div>

            <div ref={printRef}>
            <table className="w-full text-xs dark:text-gray-300">
              <thead className="bg-gray-100 dark:bg-gray-700 sticky top-0">
                <tr>
                  <th className="p-2 border dark:border-gray-600 text-left dark:text-gray-200">#</th>
                  {selectedColumns.map((key) => (
                    <th key={key} className="p-2 border dark:border-gray-600 text-left dark:text-gray-200">{availableColumns.find((c) => c.key === key)?.label || key}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {students.map((student, idx) => (
                  <tr key={student.id} className="border-b dark:border-gray-600 hover:bg-gray-50 dark:hover:bg-gray-700">
                    <td className="p-2 border dark:border-gray-600 dark:text-gray-300">{idx + 1}</td>
                    {selectedColumns.map((key) => (
                      <td key={key} className="p-2 border dark:border-gray-600 dark:text-gray-300">{getCellValue(student, key)}</td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
            </div>
            {/* On-screen footer, matching the print footer -- logo + copyright, always shown */}
            <div className="flex items-center justify-center gap-1.5 py-2 border-t text-[10px] text-gray-400">
              <img src="/ynlogo.png" alt="" className="w-3.5 h-3.5 object-contain opacity-80" />
              <span>&copy; {new Date().getFullYear()} YNSoftware. All rights reserved.</span>
            </div>
          </div>
        </>
      )}

      {showPreview && students.length === 0 && (
        <div className="bg-white dark:bg-gray-800 rounded-xl shadow p-12 text-center text-gray-500 dark:text-gray-400">
          <p className="text-4xl mb-3">🗂️</p>
          <p className="text-lg font-medium">No students found</p>
          <p className="text-sm mt-1">Try different filters</p>
        </div>
      )}
    </div>
  );
};

export default PrintStudents;

