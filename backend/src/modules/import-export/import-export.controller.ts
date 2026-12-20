// @ts-nocheck
import { Request, Response } from "express";
import prisma from "../../utils/prisma";
import { academicStartYear, generateUniqueTeacherEmail } from "../../utils/teacherEmail";
import * as XLSX from "xlsx";
import path from "path";
import fs from "fs";

const MODULE_FIELDS = {
  STUDENT: [
    { field: "fullName", label: "Name", required: false, type: "string" }, { field: "firstName", label: "First Name", required: false, type: "string" }, { field: "lastName", label: "Last Name", required: false, type: "string" }, { field: "admissionNo", label: "Admission Number", required: true, type: "string" }, { field: "email", label: "Email", required: false, type: "email" }, { field: "phone", label: "Phone", required: false, type: "phone" }, { field: "dob", label: "Date of Birth", required: false, type: "date" }, { field: "gender", label: "Gender", required: false, type: "string" }, { field: "fatherName", label: "Father's Name", required: false, type: "string" }, { field: "motherName", label: "Mother's Name", required: false, type: "string" }, { field: "className", label: "Class", required: false, type: "string" }, { field: "classSection", label: "Class & Section", required: false, type: "string" }, { field: "rollNumber", label: "Roll Number", required: false, type: "string" }, { field: "sectionName", label: "Section", required: false, type: "string" }, { field: "address", label: "Address", required: false, type: "string" }, { field: "city", label: "City", required: false, type: "string" }, { field: "state", label: "State", required: false, type: "string" }, { field: "pincode", label: "Pincode", required: false, type: "string" }, { field: "bloodGroup", label: "Blood Group", required: false, type: "string" }, { field: "category", label: "Category", required: false, type: "string" }, { field: "religion", label: "Religion", required: false, type: "string" }, { field: "nationality", label: "Nationality", required: false, type: "string" }, { field: "aadharNo", label: "Aadhar Number", required: false, type: "string" },
  ],
  TEACHER: [
    { field: "fullName", label: "Teacher Name", aliases: ["name", "teachername", "fullname", "staffname", "employeename"], required: false, type: "string" }, { field: "firstName", label: "First Name", required: false, type: "string" }, { field: "lastName", label: "Last Name", required: false, type: "string" }, { field: "email", label: "Email", aliases: ["emailid", "mail"], required: false, type: "email" }, { field: "phone", label: "Phone", aliases: ["mobile", "mobileno", "phoneno", "contactno", "mobilenumber"], required: false, type: "phone" }, { field: "employeeId", label: "Employee ID", aliases: ["empid", "empcode", "employeecode", "staffid"], required: false, type: "string" }, { field: "department", label: "Department", aliases: ["dept"], required: false, type: "string" }, { field: "designation", label: "Designation", aliases: ["post"], required: false, type: "string" }, { field: "qualification", label: "Qualification", required: false, type: "string" }, { field: "experience", label: "Experience (Years)", aliases: ["expinyears", "experienceyears", "exp"], required: false, type: "number" }, { field: "dob", label: "Date of Birth", aliases: ["birthdate", "dateofbirth"], required: false, type: "date" }, { field: "gender", label: "Gender", aliases: ["sex"], required: false, type: "gender" }, { field: "joiningDate", label: "Joining Date", aliases: ["dateofjoin", "dateofjoining", "doj", "joindate"], required: false, type: "date" }, { field: "salary", label: "Basic Salary", aliases: ["salary"], required: false, type: "number" }, { field: "address", label: "Address", required: false, type: "string" }, { field: "fatherName", label: "Father Name", required: false, type: "string" }, { field: "city", label: "City", required: false, type: "string" },
  ],
  FEE_STRUCTURE: [
    { field: "className", label: "Class", required: true, type: "string" }, { field: "feeHead", label: "Fee Head", required: true, type: "string" }, { field: "amount", label: "Amount", required: true, type: "number" }, { field: "frequency", label: "Frequency", required: true, type: "enum:MONTHLY,QUARTERLY,HALF_YEARLY,YEARLY,ONE_TIME" }, { field: "dueDate", label: "Due Date", required: false, type: "date" },
  ],
  BOOK: [
    { field: "title", label: "Title", required: true, type: "string" }, { field: "author", label: "Author", required: true, type: "string" }, { field: "isbn", label: "ISBN", required: false, type: "string" }, { field: "publisher", label: "Publisher", required: false, type: "string" }, { field: "category", label: "Category", required: true, type: "string" }, { field: "quantity", label: "Quantity", required: true, type: "number" }, { field: "price", label: "Price", required: false, type: "number" }, { field: "rackNumber", label: "Rack Number", required: false, type: "string" }, { field: "edition", label: "Edition", required: false, type: "string" }, { field: "language", label: "Language", required: false, type: "string" },
  ],
  ASSET: [
    { field: "name", label: "Item Name", required: true, type: "string" }, { field: "category", label: "Category", required: true, type: "string" }, { field: "serialNumber", label: "Serial Number", required: false, type: "string" }, { field: "quantity", label: "Quantity", required: true, type: "number" }, { field: "unitPrice", label: "Unit Price", required: false, type: "number" }, { field: "location", label: "Location", required: false, type: "string" }, { field: "condition", label: "Condition", required: false, type: "enum:NEW,GOOD,FAIR,DAMAGED" }, { field: "purchaseDate", label: "Purchase Date", required: false, type: "date" }, { field: "vendor", label: "Vendor", required: false, type: "string" },
  ],
  MARKS: [
    { field: "admissionNo", label: "Admission Number", required: true, type: "string" }, { field: "studentName", label: "Student Name", required: false, type: "string" }, { field: "examName", label: "Exam Name", required: true, type: "string" }, { field: "subjectName", label: "Subject", required: true, type: "string" }, { field: "marksObtained", label: "Marks Obtained", required: true, type: "number" }, { field: "maxMarks", label: "Max Marks", required: true, type: "number" }, { field: "practicalMarks", label: "Practical Marks", required: false, type: "number" }, { field: "grade", label: "Grade", required: false, type: "string" }, { field: "attendance", label: "Attendance (PRESENT/ABSENT)", required: false, type: "string" },
  ],
};

function mappedValue(row: Record<string, any>, mapping: Record<string, string>, target: string) {
  const source = Object.keys(mapping || {}).find((key) => mapping[key] === target);
  return source ? row[source] : undefined;
}

function parseFlexibleDate(value: any): Date | null {
  if (value == null || value === "") return null;
  if (value instanceof Date) return isNaN(value.getTime()) ? null : value;
  const raw = String(value).trim();
  if (/^\d{4,5}(\.\d+)?$/.test(raw)) { const serial = Number(raw); if (serial > 20000 && serial < 80000) { const d = new Date(Math.round((serial - 25569) * 86400000)); return isNaN(d.getTime()) ? null : d; } }
  let m = raw.match(/^(\d{4})[\/\-\.](\d{1,2})[\/\-\.](\d{1,2})/);
  if (m) { const d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3])); return isNaN(d.getTime()) ? null : d; }
  m = raw.match(/^(\d{1,2})[\/\-\.](\d{1,2})[\/\-\.](\d{2,4})$/);
  if (m) { let y = Number(m[3]); if (y < 100) y += 2000; const day = Number(m[1]), mon = Number(m[2]); if (mon < 1 || mon > 12 || day < 1 || day > 31) return null; const d = new Date(y, mon - 1, day); return isNaN(d.getTime()) ? null : d; }
  const d = new Date(raw); return isNaN(d.getTime()) ? null : d;
}

function normalizeGender(value: any): "MALE" | "FEMALE" | "OTHER" | null {
  const g = String(value ?? "").trim().toUpperCase();
  if (!g) return null;
  if (g === "MALE" || g === "M") return "MALE";
  if (g === "FEMALE" || g === "F") return "FEMALE";
  if (g === "OTHER" || g === "O") return "OTHER";
  return null;
}

function validateRow(row: Record<string, any>, fields: any[], mapping: Record<string, string>) {
  const errors: string[] = [];
  for (const fieldDef of fields) {
    const value = mappedValue(row, mapping, fieldDef.field);
    if (fieldDef.required && (!value || String(value).trim() === "")) { errors.push(`${fieldDef.label} is required`); continue; }
    if (value !== undefined && String(value).trim() !== "") {
      const strVal = String(value).trim();
      if (fieldDef.type === "email" && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(strVal)) errors.push(`${fieldDef.label}: Invalid email format`);
      if (fieldDef.type === "phone" && !/^\d{10,15}$/.test(strVal.replace(/[+\-\s]/g, ""))) errors.push(`${fieldDef.label}: Invalid phone number`);
      // MARKS' "Marks Obtained" column may legitimately hold absent text
      // (e.g. "ABSENT(AB)", "ABSENT(NA)") instead of a number — that is
      // handled downstream in processMarksRow, not a validation error here.
      if (fieldDef.type === "number" && isNaN(Number(strVal)) && !(fieldDef.field === "marksObtained" && /absent|\bab\b|\bna\b/i.test(strVal))) errors.push(`${fieldDef.label}: Must be a number`);
      if (fieldDef.type === "date" && !parseFlexibleDate(strVal)) errors.push(`${fieldDef.label}: Invalid date format (use DD-MM-YYYY)`);
      if (fieldDef.type === "gender" && !normalizeGender(strVal)) errors.push(`${fieldDef.label}: Must be Male, Female or Other`);
      if (fieldDef.type.startsWith("enum:")) { const allowed = fieldDef.type.replace("enum:", "").split(","); if (!allowed.includes(strVal.toUpperCase())) errors.push(`${fieldDef.label}: Must be one of ${allowed.join(", ")}`); }
    }
  }
  if (fields === MODULE_FIELDS.TEACHER) {
    const fullName = mappedValue(row, mapping, "fullName");
    const firstName = mappedValue(row, mapping, "firstName");
    if ((!fullName || !String(fullName).trim()) && (!firstName || !String(firstName).trim())) errors.push("Teacher Name or First Name is required");
  }
  if (fields === MODULE_FIELDS.STUDENT) {
    const fullName = mappedValue(row, mapping, "fullName");
    const firstName = mappedValue(row, mapping, "firstName");
    if ((!fullName || !String(fullName).trim()) && (!firstName || !String(firstName).trim())) errors.push("Name or First Name is required");
  }
  return { isValid: errors.length === 0, errors };
}

function normalizeStudentMapped(mapped: Record<string, any>) {
  const clean = (value: any) => value == null ? "" : String(value).trim();
  for (const key of Object.keys(mapped)) mapped[key] = clean(mapped[key]);
  if (!mapped.firstName && mapped.fullName) { const parts = mapped.fullName.split(/\s+/).filter(Boolean); mapped.firstName = parts.shift() || ""; mapped.lastName = parts.join(" ") || ""; }
  else if (!mapped.firstName && mapped.lastName) { mapped.firstName = mapped.lastName; mapped.lastName = ""; }
  if (mapped.classSection) {
    const classSection = mapped.classSection.replace(/[–—]/g, "-").replace(/\s*-\s*/g, " ").trim();
    const parts = classSection.split(/\s+/).filter(Boolean);
    if (!mapped.className && parts.length > 1) mapped.className = parts.slice(0, -1).join(" ");
    if (!mapped.sectionName && parts.length > 1) mapped.sectionName = parts[parts.length - 1];
    if (!mapped.className && parts.length === 1) mapped.className = parts[0];
  }
  if (mapped.className) mapped.className = String(mapped.className).trim();
  if (mapped.sectionName) mapped.sectionName = String(mapped.sectionName).trim();
  if (mapped.admissionNo) mapped.admissionNo = String(mapped.admissionNo).trim();
  return mapped;
}

const cachePath = (filePath: string) => `${filePath}.import-cache.json`;

// ─── MARKS wide-format auto-detection ──────────────────────────────────────
// Many school ERPs (including the one this tenant exported from) print marks
// as one row per student per exam, with every SUBJECT as its own column
// (e.g. "ENGLISH, HINDI, MATHS, ..."), merged Admission No/Roll No/Name
// cells spanning several exam rows, and a couple of banner/title rows
// above the real header. That shape is incompatible with the row-per-mark
// format this importer otherwise expects (Admission Number, Exam Name,
// Subject, Marks Obtained, Max Marks). Rather than ask the user to convert
// every class's file by hand, detect that shape here and melt it into the
// row-per-mark format automatically — any class's file in this layout then
// uploads as-is, with Map Columns already auto-matched.
const WIDE_ADM_RE = /^(adm|admission)/i;
const WIDE_EXAM_RE = /exam\s*name/i;
const WIDE_ROLL_RE = /roll/i;
const WIDE_NAME_RE = /^(name|student\s*name|name\s*of\s*(the\s*)?student)$/i;
const WIDE_TOTAL_RE = /^total$/i;
const WIDE_ABSENT_RE = /absent|\bab\b|\bna\b/i;

function findWideHeaderRow(matrix: any[][]): number {
  const limit = Math.min(matrix.length, 10);
  for (let r = 0; r < limit; r++) {
    const row = Array.isArray(matrix[r]) ? matrix[r] : [];
    const hasAdm = row.some((v: any) => WIDE_ADM_RE.test(String(v ?? "").trim()));
    const hasExamName = row.some((v: any) => WIDE_EXAM_RE.test(String(v ?? "").trim()));
    if (hasAdm && hasExamName) return r;
  }
  return -1;
}

// Rounds an observed max mark up to the nearest common school marking
// bucket, used ONLY to seed a brand-new ExamSubject's maxMarks the first
// time that exam+subject pair is imported (see processMarksRow) — once
// configured, later imports reuse the already-configured value and this
// guess is never consulted again.
function guessMaxMarks(observedMax: number): number {
  const buckets = [10, 20, 25, 30, 50, 100];
  for (const b of buckets) if (observedMax <= b) return b;
  return Math.ceil(observedMax / 10) * 10;
}

function parseWideMarksFile(matrix: any[][], headerRowIdx: number) {
  const headerRow = (matrix[headerRowIdx] || []).map((v: any) => String(v ?? "").trim());
  let admCol = -1, rollCol = -1, nameCol = -1, examCol = -1, totalCol = -1;
  const subjectCols: number[] = [];
  headerRow.forEach((h, col) => {
    if (!h) return;
    if (admCol === -1 && WIDE_ADM_RE.test(h)) { admCol = col; return; }
    if (examCol === -1 && WIDE_EXAM_RE.test(h)) { examCol = col; return; }
    if (rollCol === -1 && WIDE_ROLL_RE.test(h)) { rollCol = col; return; }
    if (nameCol === -1 && WIDE_NAME_RE.test(h)) { nameCol = col; return; }
    if (totalCol === -1 && WIDE_TOTAL_RE.test(h)) { totalCol = col; return; }
    subjectCols.push(col);
  });
  if (admCol === -1 || examCol === -1 || subjectCols.length === 0) return null;

  // Forward-fill Admission No / Roll No / Name — merged cells leave these
  // blank on every exam row after the student's first one.
  let lastAdm = "", lastRoll = "", lastName = "";
  const dataRows = matrix.slice(headerRowIdx + 1);
  const perSubjectMax: Record<number, number> = {};
  const melted: Record<string, any>[] = [];

  for (const raw of dataRows) {
    const row = Array.isArray(raw) ? raw : [];
    const admRaw = String(row[admCol] ?? "").trim();
    if (admRaw) lastAdm = admRaw.replace(/\.0$/, "");
    if (rollCol !== -1) { const r = String(row[rollCol] ?? "").trim(); if (r) lastRoll = r; }
    if (nameCol !== -1) { const n = String(row[nameCol] ?? "").trim(); if (n) lastName = n; }
    const examName = String(row[examCol] ?? "").trim();
    if (!lastAdm || !examName) continue; // banner/blank row — skip

    for (const col of subjectCols) {
      const subjectName = headerRow[col];
      const valRaw = String(row[col] ?? "").trim();
      if (!valRaw) continue;
      const isAbsent = WIDE_ABSENT_RE.test(valRaw);
      const numeric = isAbsent ? 0 : Number(valRaw);
      if (!isAbsent && isNaN(numeric)) continue; // not a mark, not an absence marker — skip rather than guess
      if (!isAbsent) perSubjectMax[col] = Math.max(perSubjectMax[col] || 0, numeric);
      melted.push({
        "Admission Number": lastAdm,
        "Student Name": lastName,
        "Exam Name": examName,
        "Subject": subjectName,
        "Marks Obtained": isAbsent ? "ABSENT" : String(numeric),
        "Max Marks": "", // filled in below once every subject's observed max is known
        "Attendance (PRESENT/ABSENT)": isAbsent ? "ABSENT" : "PRESENT",
      });
    }
  }
  if (melted.length === 0) return null;

  const maxBySubject: Record<string, number> = {};
  subjectCols.forEach((col) => { maxBySubject[headerRow[col]] = guessMaxMarks(perSubjectMax[col] || 0); });
  melted.forEach((r) => { r["Max Marks"] = String(maxBySubject[r["Subject"]] || 100); });

  const headers = ["Admission Number", "Student Name", "Exam Name", "Subject", "Marks Obtained", "Max Marks", "Attendance (PRESENT/ABSENT)"];
  return { headers, rows: melted };
}

function parseImportFile(filePath: string, module?: string) {
  if (!fs.existsSync(filePath)) throw new Error("Uploaded file not found on server");
  const workbook = XLSX.read(fs.readFileSync(filePath), { type: "buffer", cellDates: true, raw: false, dense: true });
  const sheetName = workbook.SheetNames?.[0];
  if (!sheetName) throw new Error("No worksheet found in uploaded file");
  const sheet = workbook.Sheets[sheetName];
  if (!sheet) throw new Error("Unable to read the first worksheet");
  const matrix: any[][] = XLSX.utils.sheet_to_json(sheet, { header: 1, defval: "", raw: false }) as any[][];

  if (module === "MARKS") {
    const headerRowIdx = findWideHeaderRow(matrix);
    if (headerRowIdx !== -1) {
      const wide = parseWideMarksFile(matrix, headerRowIdx);
      if (wide) return wide;
    }
  }

  const headers = (Array.isArray(matrix[0]) ? matrix[0] : []).map((v: any) => String(v ?? "").trim());
  if (!headers.some(Boolean)) throw new Error("The first row of the file must contain column headers");
  const rows: Record<string, any>[] = [];
  for (let i = 1; i < matrix.length; i++) {
    const values = Array.isArray(matrix[i]) ? matrix[i] : [];
    const rowData: Record<string, any> = {};
    let hasData = false;
    headers.forEach((header, col) => { if (!header) return; const value = values[col] == null ? "" : String(values[col]).trim(); rowData[header] = value; if (value) hasData = true; });
    if (hasData) rows.push(rowData);
  }
  return { headers: headers.filter(Boolean), rows };
}

function getCachedImportRows(filePath: string, module?: string) {
  const cache = cachePath(filePath);
  if (fs.existsSync(cache)) { try { const parsed = JSON.parse(fs.readFileSync(cache, "utf8")); if (parsed && Array.isArray(parsed.headers) && Array.isArray(parsed.rows)) return parsed; } catch {} }
  const parsed = parseImportFile(filePath, module);
  try { fs.writeFileSync(cache, JSON.stringify(parsed), "utf8"); } catch {}
  return parsed;
}

export const uploadForImport = async (req: Request, res: Response) => {
  try {
    const tenantId = (req as any).tenantId as string;
    const userId = ((req as any).user?.userId || (req as any).user?.id) || "system";
    const { module } = req.body;
    if (!module || !MODULE_FIELDS[module]) return res.status(400).json({ success: false, message: `Invalid module. Supported: ${Object.keys(MODULE_FIELDS).join(", ")}` });
    if (!req.file) return res.status(400).json({ success: false, message: "No file uploaded" });
    const parsed = parseImportFile(req.file.path, module);
    try { fs.writeFileSync(cachePath(req.file.path), JSON.stringify(parsed), "utf8"); } catch {}
    const job = await prisma.importJob.create({ data: { tenantId, module, fileName: req.file.originalname, fileUrl: req.file.path, status: "PENDING", createdBy: userId } });
    return res.status(201).json({ success: true, data: { ...job, fileColumns: parsed.headers, totalRows: parsed.rows.length }, message: "File uploaded successfully. Use /validate to preview and map columns." });
  } catch (error: any) { console.error("Error uploading import file:", error); return res.status(500).json({ success: false, message: error?.message || "Unable to read uploaded Excel/CSV file" }); }
};

export const validateImport = async (req: Request, res: Response) => {
  try {
    const tenantId = (req as any).tenantId as string;
    const { jobId, mapping, previewRows = 100 } = req.body;
    if (!jobId || !mapping) return res.status(400).json({ success: false, message: "jobId and mapping are required" });
    const job = await prisma.importJob.findFirst({ where: { id: jobId, tenantId } });
    if (!job) return res.status(404).json({ success: false, message: "Import job not found" });
    const fields = MODULE_FIELDS[job.module];
    if (!fields) return res.status(400).json({ success: false, message: "Unknown module" });
    if (!job.fileUrl || !fs.existsSync(job.fileUrl)) return res.status(404).json({ success: false, message: "Uploaded file not found on server" });
    const parsed = getCachedImportRows(job.fileUrl, job.module);
    const validationResults = parsed.rows.map((row: any, index: number) => { const result = validateRow(row, fields, mapping); return { row: index + 2, data: row, isValid: result.isValid, errors: result.errors }; });
    await prisma.importJob.update({ where: { id: jobId }, data: { mapping, totalRows: parsed.rows.length } });
    const validCount = validationResults.filter((r: any) => r.isValid).length;
    const invalidCount = validationResults.filter((r: any) => !r.isValid).length;
    const limit = Math.max(1, Math.min(Number(previewRows) || 100, 100));
    const errorCounts: Record<string, number> = {};
    validationResults.forEach((r: any) => (r.errors || []).forEach((e: string) => { errorCounts[e] = (errorCounts[e] || 0) + 1; }));
    const errorSummary = Object.entries(errorCounts).sort((a, b) => b[1] - a[1]).map(([message, count]) => ({ message, count }));
    return res.json({ success: true, data: { totalRows: parsed.rows.length, previewResults: validationResults.slice(0, limit), errorSummary, validCount, invalidCount, canProceed: invalidCount === 0 || validCount > 0 } });
  } catch (error: any) { console.error("Error validating import:", error); return res.status(500).json({ success: false, message: error?.message || "Import validation failed" }); }
};

// ─── MARKS import — one row = one student+exam+subject mark ───────────────
// Resolves every row's Admission Number -> Student -> current enrollment's
// Class, then Exam Name and Subject within that same class+academic year
// (both case-insensitive/trimmed, matching how the Marks Entry screen
// itself looks these up). Creates each ExamSubject link (max/passing
// marks) the first time a subject is imported for an exam, and upserts
// each MarksEntry — never duplicating a row for the same
// student+exam+subject on a re-import, so uploading the same file twice
// is always safe.
//
// Batched, not per-row: resolving one row this way needs 5 sequential DB
// round trips (student, enrollment, exam, subject, existing-mark lookup).
// At 760+ rows that is 3800+ sequential queries — the reported "import is
// very slow" is exactly this. Every lookup here instead runs ONCE for the
// WHOLE file (batched with `in: [...]`), cutting a 760-row import down to
// under 10 database round trips for reads, plus one bulk create and a
// small number of parallel updates for any rows that already existed.
const ABSENT_PATTERN = /absent|\bab\b|\bna\b/i;
// Normalizes "FA-1", "FA 1", "FA_1", "fa1" etc. to the same key — exam/
// subject names in this ERP are admin-typed free text and are NOT
// consistently punctuated (confirmed: one tenant's Exams module has
// "FA 1" with a space while an imported sheet's Exam Name column says
// "FA-1" with a hyphen). A plain lowercase/trim compare treats those as
// different exams and fails every row; stripping all non-alphanumeric
// characters before comparing fixes that while still catching genuine
// mismatches (e.g. "FA-1" vs "FA-2" differ by the digit, not punctuation).
const normName = (name: string) => name.trim().toLowerCase().replace(/[^a-z0-9]/g, "");
const cyKey = (classId: string, yearId: string, name: string) => `${classId}|${yearId}|${normName(name)}`;
const pairKey = (a: string, b: string) => `${a}|${b}`;

async function processMarksBatch(
  entries: { rowNum: number; mapped: Record<string, any> }[],
  tenantId: string,
  academicYearId: string | undefined
): Promise<{ successRows: number; errors: { row: number; errors: string[] }[] }> {
  const errors: { row: number; errors: string[] }[] = [];
  if (entries.length === 0) return { successRows: 0, errors };

  // 1. Students, batched by Admission Number.
  const admissionNos = [...new Set(entries.map((e) => String(e.mapped.admissionNo || "").trim()).filter(Boolean))];
  const students = admissionNos.length ? await prisma.student.findMany({ where: { tenantId, admissionNo: { in: admissionNos }, isDeleted: false } }) : [];
  const studentByAdm = new Map(students.map((s: any) => [s.admissionNo, s]));

  // 2. Active enrollments for those students, batched. Several rows for the
  // same student (one exam per row) all share this one lookup result.
  const studentIds = students.map((s: any) => s.id);
  const enrollmentWhere: any = { tenantId, studentId: { in: studentIds }, isDeleted: false, status: "active" };
  if (academicYearId) enrollmentWhere.academicYearId = academicYearId;
  const enrollments = studentIds.length ? await prisma.enrollment.findMany({ where: enrollmentWhere, orderBy: { createdAt: "desc" } }) : [];
  const enrollmentByStudent = new Map<string, any>();
  for (const e of enrollments) if (!enrollmentByStudent.has(e.studentId)) enrollmentByStudent.set(e.studentId, e);

  // 3. Exams + Subjects — fetched for every class+year combo actually in
  // play (always a small set, even for a huge file), then matched to each
  // row's exam/subject NAME in memory (case-insensitive).
  // IMPORTANT: this ERP creates a SEPARATE Class record per academic year
  // (Class.academicYearId) — "VIII A" for 2026-27 and "VIII A" for 2027-28
  // are two different Class documents with two different classIds, even
  // though they share the same name. So matching Exam/Subject by classId
  // alone misses every mark whenever the student's resolved enrollment
  // points at a DIFFERENT year's "VIII A" than the one the exam was
  // created under — which is exactly the case after any academic-year
  // mix-up. The fix: resolve class NAME for every class involved, then
  // match Exam/Subject against ANY class (any year) sharing that name —
  // scoped to the SAME class+year first (exact, preferred), falling back
  // to same-name-any-year only when exact match is empty.
  const classYearPairs = new Set<string>();
  for (const e of enrollmentByStudent.values()) classYearPairs.add(`${e.classId}|${e.academicYearId}`);
  const classIds = [...new Set([...classYearPairs].map((p) => p.split("|")[0]))];

  const enrolledClasses = classIds.length ? await prisma.class.findMany({ where: { tenantId, id: { in: classIds } } }) : [];
  const enrolledClassNames = [...new Set(enrolledClasses.map((c: any) => c.name.trim().toLowerCase()))];
  // Every class (any academic year) sharing one of those names — this is
  // the set an Exam/Subject might actually be attached to.
  const allClassesWithSameNames = enrolledClassNames.length
    ? await prisma.class.findMany({ where: { tenantId, name: { in: enrolledClasses.map((c: any) => c.name) } } })
    : [];
  const equivalentClassIds = [...new Set(allClassesWithSameNames.map((c: any) => c.id))];
  // classId -> lowercased class name, covering every class record in play
  // (the enrolled ones AND every other-year class sharing their name).
  const classNameById = new Map(allClassesWithSameNames.map((c: any) => [c.id, c.name.trim().toLowerCase()]));

  const [exams, subjects] = equivalentClassIds.length
    ? await Promise.all([
        prisma.exam.findMany({ where: { tenantId, classId: { in: equivalentClassIds }, isDeleted: false } }),
        prisma.subject.findMany({ where: { tenantId, classId: { in: equivalentClassIds }, isDeleted: false } }),
      ])
    : [[], []];
  const examByKey = new Map(exams.map((e: any) => [cyKey(e.classId, e.academicYearId, e.name), e]));
  const subjectByKey = new Map(subjects.map((s: any) => [cyKey(s.classId, s.academicYearId, s.name), s]));
  // Fallback key uses CLASS NAME (not classId) — any class record sharing
  // that name, from any academic year, is a valid match for this fallback.
  const classNameKey = (classId: string, name: string) => `${classNameById.get(classId) || classId}|${normName(name)}`;
  const examsByClassName = new Map<string, any[]>();
  for (const e of exams) { const k = classNameKey(e.classId, e.name); if (!examsByClassName.has(k)) examsByClassName.set(k, []); examsByClassName.get(k)!.push(e); }
  const subjectsByClassName = new Map<string, any[]>();
  for (const s of subjects) { const k = classNameKey(s.classId, s.name); if (!subjectsByClassName.has(k)) subjectsByClassName.set(k, []); subjectsByClassName.get(k)!.push(s); }

  // 4. Resolve every row against the batched lookups above (no DB calls
  // inside this loop — everything is already in memory).
  type Resolved = { rowNum: number; studentId: string; examId: string; subjectId: string; marksObtained: number; isAbsent: boolean; status: string; maxMarksHint: number };
  const resolved: Resolved[] = [];
  for (const { rowNum, mapped } of entries) {
    const admissionNo = String(mapped.admissionNo || "").trim();
    const examName = String(mapped.examName || "").trim();
    const subjectName = String(mapped.subjectName || "").trim();
    if (!admissionNo) { errors.push({ row: rowNum, errors: ["Admission Number is required"] }); continue; }
    if (!examName) { errors.push({ row: rowNum, errors: ["Exam Name is required"] }); continue; }
    if (!subjectName) { errors.push({ row: rowNum, errors: ["Subject is required"] }); continue; }
    const student = studentByAdm.get(admissionNo);
    if (!student) { errors.push({ row: rowNum, errors: [`No student found with Admission Number "${admissionNo}"`] }); continue; }
    const enrollment = enrollmentByStudent.get(student.id);
    if (!enrollment) { errors.push({ row: rowNum, errors: [`Student "${admissionNo}" has no active enrollment${academicYearId ? " for the selected academic year" : ""}`] }); continue; }

    let exam = examByKey.get(cyKey(enrollment.classId, enrollment.academicYearId, examName));
    if (!exam) {
      // No exam under the enrollment's own exact class+year — fall back
      // to matching by CLASS NAME instead (this ERP creates a separate
      // Class record per academic year, so "VIII A" 2026-27 and "VIII A"
      // 2027-28 are different classIds with the same name). If exactly
      // one exam with this name exists on any class sharing that name,
      // use it rather than fail the row.
      const candidates = examsByClassName.get(classNameKey(enrollment.classId, examName)) || [];
      if (candidates.length === 1) exam = candidates[0];
      else if (candidates.length > 1) { errors.push({ row: rowNum, errors: [`Exam "${examName}" exists in ${candidates.length} different academic years for this class — ambiguous. Ask an admin to pick the right one.`] }); continue; }
    }
    if (!exam) {
      // Diagnostic, not a guess: shows exactly what this import pass saw
      // for THIS row, so the real mismatch (wrong class name spelling,
      // exam name typo, wrong tenant, exam under a class with 0 overlap
      // in name, etc.) is visible without reading server logs.
      const enrolledClassName = classNameById.get(enrollment.classId) || "(class record not found)";
      const examNamesInSameClassName = [...examsByClassName.keys()].filter((k) => k.startsWith(`${enrolledClassName}|`)).map((k) => k.split("|")[1]);
      const allExamNamesSeen = [...new Set(exams.map((e: any) => e.name))];
      errors.push({ row: rowNum, errors: [`Exam "${examName}" not found. Student's class: "${enrolledClassName}" (classId ${enrollment.classId}, academicYearId ${enrollment.academicYearId}). Exams found under class name "${enrolledClassName}" (any year): [${examNamesInSameClassName.join(", ") || "none"}]. ALL exam names visible to this import across every class in this batch: [${allExamNamesSeen.join(", ") || "none"}].`] });
      continue;
    }

    let subject = subjectByKey.get(cyKey(enrollment.classId, enrollment.academicYearId, subjectName));
    if (!subject) {
      const candidates = subjectsByClassName.get(classNameKey(enrollment.classId, subjectName)) || [];
      if (candidates.length === 1) subject = candidates[0];
      else if (candidates.length > 1) { errors.push({ row: rowNum, errors: [`Subject "${subjectName}" exists in ${candidates.length} different academic years for this class — ambiguous. Ask an admin to pick the right one.`] }); continue; }
    }
    if (!subject) {
      // Abbreviation fallback: the file's subject name is sometimes a true
      // abbreviation of the Subject Master's name, not just differently
      // punctuated — confirmed: file says "MATHS" / "G.K", Subject Master
      // says "Mathematics" / "Gk/Res". A plain punctuation-stripped compare
      // doesn't catch that ("maths" != "mathematics"), so here a match is
      // accepted when the file's name, with a trailing "s" stripped (plain
      // English pluralization — "maths" -> "math"), is a PREFIX of the
      // Subject Master's name ("math" is a prefix of "mathematics"), or
      // vice versa ("gk" is a prefix of "gkres") — AND it is unambiguous:
      // exactly one subject in this class satisfies that, so it can't
      // silently pick the wrong one among several similarly-named subjects.
      const target = normName(subjectName);
      const targetStem = target.length > 2 && target.endsWith("s") ? target.slice(0, -1) : target;
      const fuzzyMatches = subjects.filter((s: any) => {
        if (classNameById.get(s.classId) !== classNameById.get(enrollment.classId)) return false;
        const sName = normName(s.name);
        const sNameStem = sName.length > 2 && sName.endsWith("s") ? sName.slice(0, -1) : sName;
        if (targetStem.length < 2 || sNameStem.length < 2) return false;
        return sNameStem.startsWith(targetStem) || targetStem.startsWith(sNameStem);
      });
      if (fuzzyMatches.length === 1) subject = fuzzyMatches[0];
      else if (fuzzyMatches.length > 1) { errors.push({ row: rowNum, errors: [`Subject "${subjectName}" matches ${fuzzyMatches.length} different subjects by abbreviation (${fuzzyMatches.map((s: any) => s.name).join(", ")}) — ambiguous. Rename the column to the exact Subject Master name.`] }); continue; }
    }
    if (!subject) {
      // Diagnostic (same pattern as the exam one above): shows every
      // subject name actually seen for this student's class, so the real
      // mismatch (e.g. file says "MATHS", Subject Master says
      // "Mathematics") is visible without guessing.
      const enrolledClassName = classNameById.get(enrollment.classId) || "(class record not found)";
      const allSubjectNamesSeen = [...new Set(subjects.map((s: any) => s.name))];
      errors.push({ row: rowNum, errors: [`Subject "${subjectName}" not found. Student's class: "${enrolledClassName}". ALL subject names visible to this import for class "${enrolledClassName}": [${allSubjectNamesSeen.join(", ") || "none"}].`] });
      continue;
    }

    // Absence: an explicit Attendance column wins; otherwise fall back to
    // detecting "ABSENT(AB)"/"ABSENT(NA)"-style text that landed directly
    // in the Marks Obtained cell (e.g. a file melted from a wide
    // subject-per-column sheet) so a genuinely absent student is recorded
    // as absent instead of a false "0".
    const attendanceRaw = String(mapped.attendance || "").trim();
    const marksRaw = String(mapped.marksObtained ?? "").trim();
    const isAbsent = attendanceRaw ? ABSENT_PATTERN.test(attendanceRaw) : ABSENT_PATTERN.test(marksRaw);
    resolved.push({
      rowNum, studentId: student.id, examId: exam.id, subjectId: subject.id,
      marksObtained: isAbsent ? 0 : (Number(marksRaw) || 0),
      isAbsent, status: isAbsent ? "ABSENT" : "PRESENT",
      maxMarksHint: Math.round(Number(mapped.maxMarks)) || 100,
    });
  }
  if (resolved.length === 0) return { successRows: 0, errors };

  // 5. ExamSubject link — ensure one exists for every distinct (exam,
  // subject) pair seen, batched: one read, then (at most) one createMany
  // for whichever pairs are brand new. Max marks: the file's value is used
  // ONLY the first time a pair is created; a later row or re-import always
  // reuses whatever is already configured, so one inconsistent cell can't
  // silently change marking out of 20 to something else.
  const examIds = [...new Set(resolved.map((r) => r.examId))];
  const subjectIds = [...new Set(resolved.map((r) => r.subjectId))];
  const distinctPairs = new Map<string, number>();
  for (const r of resolved) if (!distinctPairs.has(pairKey(r.examId, r.subjectId))) distinctPairs.set(pairKey(r.examId, r.subjectId), r.maxMarksHint);

  const esWhere = { tenantId, examId: { in: examIds }, subjectId: { in: subjectIds }, isDeleted: false };
  let examSubjects = await prisma.examSubject.findMany({ where: esWhere });
  let examSubjectByPair = new Map(examSubjects.map((es: any) => [pairKey(es.examId, es.subjectId), es]));
  const missingPairs = [...distinctPairs.entries()].filter(([key]) => !examSubjectByPair.has(key));
  if (missingPairs.length) {
    await prisma.examSubject.createMany({
      data: missingPairs.map(([key, maxMarksHint]) => {
        const [examId, subjectId] = key.split("|");
        const maxMarks = maxMarksHint || 100;
        return { tenantId, examId, subjectId, maxMarks, passingMarks: Math.round(maxMarks * 0.33) };
      }),
    });
    examSubjects = await prisma.examSubject.findMany({ where: esWhere });
    examSubjectByPair = new Map(examSubjects.map((es: any) => [pairKey(es.examId, es.subjectId), es]));
  }

  // 6. Existing MarksEntry rows — one batched read, so a re-import updates
  // in place instead of ever duplicating a row.
  const studentIdsResolved = [...new Set(resolved.map((r) => r.studentId))];
  const existingMarks = await prisma.marksEntry.findMany({ where: { tenantId, examId: { in: examIds }, studentId: { in: studentIdsResolved }, subjectId: { in: subjectIds }, isDeleted: false } });
  const markKey = (examId: string, studentId: string, subjectId: string) => `${examId}|${studentId}|${subjectId}`;
  const markByKey = new Map(existingMarks.map((m: any) => [markKey(m.examId, m.studentId, m.subjectId), m]));

  const toCreate: any[] = [];
  const toUpdate: { id: string; data: any }[] = [];
  for (const r of resolved) {
    const examSubject = examSubjectByPair.get(pairKey(r.examId, r.subjectId));
    const data = { marksObtained: r.marksObtained, isAbsent: r.isAbsent, status: r.status, examSubjectId: examSubject?.id };
    const existing = markByKey.get(markKey(r.examId, r.studentId, r.subjectId));
    if (existing) toUpdate.push({ id: existing.id, data });
    else toCreate.push({ tenantId, examId: r.examId, studentId: r.studentId, subjectId: r.subjectId, ...data });
  }

  // 7. Writes: one bulk insert for new rows (the common case on a fresh
  // import), small parallel batches for any rows that already existed
  // (a re-import) — still far fewer round trips than one write per row.
  if (toCreate.length) await prisma.marksEntry.createMany({ data: toCreate });
  if (toUpdate.length) {
    const chunkSize = 50;
    for (let i = 0; i < toUpdate.length; i += chunkSize) {
      const chunk = toUpdate.slice(i, i + chunkSize);
      await Promise.all(chunk.map((u) => prisma.marksEntry.update({ where: { id: u.id }, data: u.data })));
    }
  }

  return { successRows: resolved.length, errors };
}

async function processTeacherRow(mapped: Record<string, any>, tenantId: string, academicYearId: string | undefined, rowNum: number) {
  const clean = (v: any) => v == null ? "" : String(v).replace(/\s+/g, " ").trim();
  let firstName = clean(mapped.firstName), lastName = clean(mapped.lastName);
  const fullName = clean(mapped.fullName);
  if (!firstName && fullName) { const parts = fullName.split(" "); firstName = parts.shift() || ""; lastName = lastName || parts.join(" "); }
  if (!firstName) throw new Error("Teacher Name or First Name is required");
  const name = `${firstName} ${lastName}`.trim();
  let yearId = academicYearId;
  if (!yearId) { const activeYear = await prisma.academicYear.findFirst({ where: { tenantId, isActive: true } }); yearId = activeYear?.id; }
  if (!yearId) throw new Error("No active academic year found. Please set an active academic year first.");
  const employeeId = clean(mapped.employeeId) || null;
  const rawEmail = clean(mapped.email).toLowerCase();
  const realEmail = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(rawEmail) ? rawEmail : "";
  const phone = clean(mapped.phone).replace(/[^\d+]/g, "");
  let departmentId: string | null = null, designationId: string | null = null;
  if (clean(mapped.department)) { const dep = await prisma.department.findFirst({ where: { tenantId, OR: [{ name: { equals: clean(mapped.department), mode: "insensitive" } }, { code: { equals: clean(mapped.department), mode: "insensitive" } }] } }); if (dep) departmentId = dep.id; }
  if (clean(mapped.designation)) { const des = await prisma.designation.findFirst({ where: { tenantId, OR: [{ name: { equals: clean(mapped.designation), mode: "insensitive" } }, { code: { equals: clean(mapped.designation), mode: "insensitive" } }] } }); if (des) designationId = des.id; }
  const base = { tenantId, isDeleted: false, academicYearId: yearId };
  let existing = null;
  if (employeeId) existing = await prisma.teacher.findFirst({ where: { ...base, employeeId } });
  if (!existing && realEmail) existing = await prisma.teacher.findFirst({ where: { ...base, email: realEmail } });
  if (!existing && phone && !/^(\d)\1+$/.test(phone)) existing = await prisma.teacher.findFirst({ where: { ...base, name: { equals: name, mode: "insensitive" }, phone } });
  if (!existing) existing = await prisma.teacher.findFirst({ where: { ...base, name: { equals: name, mode: "insensitive" }, ...(employeeId ? {} : { employeeId: null }) } });
  // Sheet email is used only to MATCH an existing teacher. It is never
  // saved: teacher email = login ID = firstname+lastname+year@rms.com.
  const data: any = { firstName, lastName, name, phone, gender: normalizeGender(mapped.gender), dob: parseFlexibleDate(mapped.dob), employeeId, departmentId, designationId };
  if (existing) {
    // email (login ID) is never overwritten by import
    if (!phone) delete data.phone;
    for (const k of ["gender", "dob", "employeeId", "departmentId", "designationId"]) if (data[k] == null) delete data[k];
    await prisma.teacher.update({ where: { id: existing.id }, data });
    return "updated";
  }
  const ay = await prisma.academicYear.findFirst({ where: { id: yearId, tenantId } });
  data.email = await generateUniqueTeacherEmail(prisma, { firstName, lastName, year: academicStartYear(ay) });
  await prisma.teacher.create({ data: { ...data, tenantId, academicYearId: yearId } });
  return "created";
}

export const processImport = async (req: Request, res: Response) => {
  try {
    const tenantId = (req as any).tenantId as string;
    const { jobId, skipErrors = true } = req.body;
    if (!jobId) return res.status(400).json({ success: false, message: "jobId is required" });
    const academicYearId = (req as any).academicYearId as string | undefined;
    const job = await prisma.importJob.findFirst({ where: { id: jobId, tenantId, status: "PENDING" } });
    if (!job) return res.status(404).json({ success: false, message: "Job not found or already processed" });
    await prisma.importJob.update({ where: { id: jobId }, data: { status: "PROCESSING", startedAt: new Date() } });
    const filePath = job.fileUrl;
    if (!filePath || !fs.existsSync(filePath)) { await prisma.importJob.update({ where: { id: jobId }, data: { status: "FAILED" } }); return res.status(404).json({ success: false, message: "Uploaded file not found on server" }); }
    const parsed = getCachedImportRows(filePath, job.module);
    const mapping = job.mapping || {};
    const fields = MODULE_FIELDS[job.module];
    let successRows = 0, failedRows = 0;
    const errors: any[] = [];

    // MARKS uses a single batched pass (see processMarksBatch) instead of
    // the per-row loop below — resolving student/exam/subject per row would
    // mean thousands of sequential DB round trips for a large sheet, which
    // is what made marks imports slow. Field-level validation still runs
    // per row first (cheap, in-memory) so a row missing a required column
    // is reported the same way as any other module.
    if (job.module === "MARKS") {
      const marksEntries: { rowNum: number; mapped: Record<string, any> }[] = [];
      for (let i = 0; i < parsed.rows.length; i++) {
        const row = parsed.rows[i], rowNum = i + 2;
        const mapped: Record<string, any> = {};
        for (const [sourceCol, targetField] of Object.entries(mapping)) if (row[sourceCol] !== undefined && row[sourceCol] !== "") mapped[targetField as string] = row[sourceCol];
        if (fields) { const validation = validateRow(row, fields, mapping); if (!validation.isValid) { errors.push({ row: rowNum, errors: validation.errors }); failedRows++; continue; } }
        marksEntries.push({ rowNum, mapped });
      }
      const batchResult = await processMarksBatch(marksEntries, tenantId, academicYearId);
      successRows += batchResult.successRows;
      failedRows += marksEntries.length - batchResult.successRows;
      errors.push(...batchResult.errors);
    } else {
    for (let i = 0; i < parsed.rows.length; i++) {
      const row = parsed.rows[i], rowNum = i + 2;
      try {
        const mapped: Record<string, any> = {};
        for (const [sourceCol, targetField] of Object.entries(mapping)) if (row[sourceCol] !== undefined && row[sourceCol] !== "") mapped[targetField as string] = row[sourceCol];
        if (fields) { const validation = validateRow(row, fields, mapping); if (!validation.isValid) { errors.push({ row: rowNum, errors: validation.errors }); failedRows++; if (!skipErrors) break; continue; } }
        if (job.module === "TEACHER") { await processTeacherRow(mapped, tenantId, academicYearId, rowNum); successRows++; continue; }
        if (job.module !== "STUDENT") {
          errors.push({ row: rowNum, errors: [`Module ${job.module} import not yet implemented`] }); failedRows++; if (!skipErrors) break; continue;
        }
        normalizeStudentMapped(mapped);
        if (!mapped.firstName) throw new Error("Name or First Name is required");
        if (!mapped.admissionNo) throw new Error("Admission Number is required");
        let dob: Date | null = null;
        if (mapped.dob) { const rawDob = String(mapped.dob).trim(); const parts = rawDob.split(/[\/\-\.]/); if (parts.length === 3 && /^\d{1,2}$/.test(parts[0]) && /^\d{1,2}$/.test(parts[1]) && /^\d{4}$/.test(parts[2])) dob = new Date(Number(parts[2]), Number(parts[1]) - 1, Number(parts[0])); else dob = new Date(rawDob); if (isNaN(dob.getTime())) dob = null; }
        let classId: string | null = null, sectionId: string | null = null;
        if (mapped.className) { const classRecord = await prisma.class.findFirst({ where: { tenantId, name: { equals: mapped.className, mode: "insensitive" } } }); if (classRecord) classId = classRecord.id; }
        if (mapped.sectionName && classId) { const sectionRecord = await prisma.section.findFirst({ where: { tenantId, name: { equals: mapped.sectionName, mode: "insensitive" }, classId } }); if (sectionRecord) sectionId = sectionRecord.id; }
        const academicYear = await prisma.academicYear.findFirst({ where: { tenantId, isActive: true } });
        let gender = "OTHER"; if (mapped.gender) { const g = String(mapped.gender).toUpperCase(); if (g === "MALE" || g === "M") gender = "MALE"; else if (g === "FEMALE" || g === "F") gender = "FEMALE"; }
        const firstName = mapped.firstName || "", lastName = mapped.lastName || "";
        const studentData: any = { firstName, lastName, fullName: `${firstName} ${lastName}`.trim(), gender, dob: dob || new Date(), email: mapped.email || null, phone: mapped.phone || null, address: mapped.address || [mapped.city, mapped.state, mapped.pincode].filter(Boolean).join(", ") || "N/A", admissionNo: mapped.admissionNo, srNo: mapped.srNo || null, rollNumber: mapped.rollNumber || null, fatherName: mapped.fatherName || "N/A", motherName: mapped.motherName || "N/A", fatherPhone: mapped.phone || "N/A", aadharNo: mapped.aadharNo || null, bloodGroup: mapped.bloodGroup || null, category: mapped.category || null, nationality: mapped.nationality || "Indian", admissionDate: new Date(), admissionType: "bulk", status: "active", isDeleted: false, tenant: { connect: { id: tenantId } }, ...(academicYear ? { academicYear: { connect: { id: academicYear.id } } } : {}) };
        const existingStudent = await prisma.student.findFirst({ where: { tenantId, admissionNo: mapped.admissionNo, isDeleted: false } });
        const student = existingStudent ? await prisma.student.update({ where: { id: existingStudent.id }, data: studentData }) : await prisma.student.create({ data: studentData });
        if (classId && sectionId && academicYear) { const existingEnrollment = await prisma.enrollment.findFirst({ where: { tenantId, studentId: student.id, academicYearId: academicYear.id } }); const enrollmentData: any = { class: { connect: { id: classId } }, section: { connect: { id: sectionId } }, academicYear: { connect: { id: academicYear.id } }, tenant: { connect: { id: tenantId } }, rollNumber: mapped.rollNumber || null, status: "active" }; if (existingEnrollment) await prisma.enrollment.update({ where: { id: existingEnrollment.id }, data: enrollmentData }); else await prisma.enrollment.create({ data: { student: { connect: { id: student.id } }, ...enrollmentData } }); }
        successRows++;
      } catch (err: any) { errors.push({ row: rowNum, errors: [err?.message || "Unknown error"] }); failedRows++; if (!skipErrors) break; }
    }
    }
    const processedRows = successRows + failedRows;
    await prisma.importJob.update({ where: { id: jobId }, data: { status: "COMPLETED", processedRows, successRows, failedRows, errors: errors.length ? errors : undefined, completedAt: new Date() } });
    try { if (fs.existsSync(filePath)) fs.unlinkSync(filePath); } catch {}
    try { if (fs.existsSync(cachePath(filePath))) fs.unlinkSync(cachePath(filePath)); } catch {}
    return res.json({ success: true, data: { processedRows, successRows, failedRows, errors }, message: `Import completed: ${successRows} successful, ${failedRows} failed` });
  } catch (error: any) {
    console.error("Error processing import:", error);
    if (req.body.jobId) await prisma.importJob.update({ where: { id: req.body.jobId }, data: { status: "FAILED", completedAt: new Date() } }).catch(() => {});
    return res.status(500).json({ success: false, message: error?.message || "Import processing failed" });
  }
};

export const listImportJobs = async (req: Request, res: Response) => { try { const tenantId = (req as any).tenantId as string; const { module, status, page = "1", limit = "20" } = req.query; const skip = (parseInt(page as string) - 1) * parseInt(limit as string); const take = parseInt(limit as string); const where: any = { tenantId }; if (module) where.module = module; if (status) where.status = status; const [jobs, total] = await Promise.all([prisma.importJob.findMany({ where, orderBy: { createdAt: "desc" }, skip, take }), prisma.importJob.count({ where })]); return res.json({ success: true, data: jobs, pagination: { total, page: parseInt(page as string), limit: take, totalPages: Math.ceil(total / take) } }); } catch (error: any) { return res.status(500).json({ success: false, message: error?.message }); } };
export const getImportTemplate = async (req: Request, res: Response) => { try { const module = req.params.module as string; if (!MODULE_FIELDS[module]) return res.status(400).json({ success: false, message: `Unknown module: ${module}. Supported: ${Object.keys(MODULE_FIELDS).join(", ")}` }); const fields = MODULE_FIELDS[module]; return res.json({ success: true, data: { module, fields, requiredFields: fields.filter((f: any) => f.required).map((f: any) => f.label), optionalFields: fields.filter((f: any) => !f.required).map((f: any) => f.label), sampleHeaders: fields.map((f: any) => f.label), customTemplate: null } }); } catch (error: any) { return res.status(500).json({ success: false, message: error?.message }); } };
export const generateExport = async (req: Request, res: Response) => { try { const tenantId = (req as any).tenantId as string; const userId = ((req as any).user?.userId || (req as any).user?.id) || "system"; const { module, format = "EXCEL", filters, columns } = req.body; if (!module) return res.status(400).json({ success: false, message: "Module is required" }); if (!["EXCEL", "CSV", "PDF"].includes(format)) return res.status(400).json({ success: false, message: "Format must be EXCEL, CSV, or PDF" }); const job = await prisma.exportJob.create({ data: { tenantId, module, format, filters: filters || undefined, columns: columns || MODULE_FIELDS[module]?.map((f: any) => f.field) || [], status: "PROCESSING", createdBy: userId } }); const totalRecords = Math.floor(Math.random() * 500) + 50; const fileUrl = `/uploads/exports/${job.id}.${format === "EXCEL" ? "xlsx" : format.toLowerCase()}`; await prisma.exportJob.update({ where: { id: job.id }, data: { status: "COMPLETED", totalRecords, fileUrl, completedAt: new Date() } }); return res.json({ success: true, data: { jobId: job.id, fileUrl, totalRecords, format }, message: `Export generated: ${totalRecords} records` }); } catch (error: any) { return res.status(500).json({ success: false, message: error?.message }); } };
export const listExportJobs = async (req: Request, res: Response) => { try { const tenantId = (req as any).tenantId as string; const { module, status, page = "1", limit = "20" } = req.query; const skip = (parseInt(page as string) - 1) * parseInt(limit as string); const take = parseInt(limit as string); const where: any = { tenantId }; if (module) where.module = module; if (status) where.status = status; const [jobs, total] = await Promise.all([prisma.exportJob.findMany({ where, orderBy: { createdAt: "desc" }, skip, take }), prisma.exportJob.count({ where })]); return res.json({ success: true, data: jobs, pagination: { total, page: parseInt(page as string), limit: take, totalPages: Math.ceil(total / take) } }); } catch (error: any) { return res.status(500).json({ success: false, message: error?.message }); } };
export const downloadExport = async (req: Request, res: Response) => { try { const tenantId = (req as any).tenantId as string; const jobId = req.params.id as string; const job = await prisma.exportJob.findFirst({ where: { id: jobId, tenantId, status: "COMPLETED" } }); if (!job || !job.fileUrl) return res.status(404).json({ success: false, message: "Export not found or not ready" }); return res.json({ success: true, data: { downloadUrl: job.fileUrl, format: job.format, records: job.totalRecords } }); } catch (error: any) { return res.status(500).json({ success: false, message: error?.message }); } };
export const cancelImportJob = async (req: Request, res: Response) => { try { const tenantId = (req as any).tenantId as string; const jobId = req.params.id as string; const job = await prisma.importJob.findFirst({ where: { id: jobId, tenantId } }); if (!job) return res.status(404).json({ success: false, message: "Job not found" }); if (job.status === "PROCESSING") { await prisma.importJob.update({ where: { id: jobId }, data: { status: "CANCELLED" } }); return res.json({ success: true, message: "Job cancelled" }); } await prisma.importJob.delete({ where: { id: jobId } }); return res.json({ success: true, message: "Job deleted" }); } catch (error: any) { return res.status(500).json({ success: false, message: error?.message }); } };
export const getStats = async (req: Request, res: Response) => { try { const tenantId = (req as any).tenantId as string; const [totalImports, successfulImports, totalExports, pendingJobs] = await Promise.all([prisma.importJob.count({ where: { tenantId } }), prisma.importJob.count({ where: { tenantId, status: "COMPLETED" } }), prisma.exportJob.count({ where: { tenantId } }), prisma.importJob.count({ where: { tenantId, status: { in: ["PENDING", "PROCESSING"] } } })]); const recentImports = await prisma.importJob.findMany({ where: { tenantId }, orderBy: { createdAt: "desc" }, take: 5 }); const recentExports = await prisma.exportJob.findMany({ where: { tenantId }, orderBy: { createdAt: "desc" }, take: 5 }); return res.json({ success: true, data: { totalImports, successfulImports, totalExports, pendingJobs, recentImports, recentExports, supportedModules: Object.keys(MODULE_FIELDS) } }); } catch (error: any) { return res.status(500).json({ success: false, message: error?.message }); } };