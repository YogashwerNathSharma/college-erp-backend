import { Router, Response, NextFunction } from "express";
import multer from "multer";
import prisma from "../../utils/prisma";
import { authMiddleware } from "../../middleware/auth.middleware";
import { allowRoles } from "../../middleware/role.middleware";
import { resolveTenant } from "../../middleware/tenant.middleware";
import { resolveAcademicYear } from "../../middleware/academicYear.middleware";
import { createStudent } from "./student.service";
import { syncAdmissionCounter } from "./admission-number.service";
import { validateStudentTenantReferences } from "./tenant-reference-validation";
import ExcelJS from "exceljs";
import PDFDocument from "pdfkit";

//////////////////////////////////////////////////////
// STUDENT EXTRA PAGES (tenant-safe replacement for the old, never-mounted
// student-extended.routes.ts). Mounted at /api/students BEFORE studentRoutes.
//   medical, achievements, disciplinary, timeline, identification,
//   custom-fields, academic-record, bulk-old-entry
// Every :id is checked to belong to the caller's school first (router.param),
// and every update/delete also carries tenantId.
//////////////////////////////////////////////////////
const router = Router();
const form = multer().none(); // Achievements page posts multipart/form-data (text fields only)
const WRITE_ROLES = ["ADMIN", "SUPER_ADMIN", "PRINCIPAL"];

// students / parents must never read another child's discipline or medical records
const blockStudentParent = (req: any, res: Response, next: NextFunction) => {
  const role = String(req.user?.role || "").toUpperCase();
  if (role === "STUDENT" || role === "PARENT") return res.status(403).json({ success: false, message: "Not allowed" });
  next();
};

// Auth runs ONLY for the paths this router owns. A plain router.use(auth) here would also
// intercept every other /api/students/* request (list, stats, portal calls) that passes through.
router.use(
  /^\/(bulk-old-entry\/?$|bulk-export\/?$|[a-f0-9]{24}\/(medical|achievements|disciplinary|timeline|identification|custom-fields|academic-record)(\/|$))/i,
  authMiddleware, resolveTenant, resolveAcademicYear, blockStudentParent
);

router.param("id", async (req: any, res: Response, next: NextFunction, id: string) => {
  try {
    if (!/^[a-f0-9]{24}$/i.test(id)) return res.status(404).json({ success: false, message: "Student not found" });
    const st = await prisma.student.findFirst({ where: { id, tenantId: req.tenantId, isDeleted: false }, select: { id: true } });
    if (!st) return res.status(404).json({ success: false, message: "Student not found" });
    next();
  } catch (e: any) { res.status(500).json({ success: false, message: e.message }); }
});

// Frontend pages use Mongo-style `_id` and read `response.data.<name> || response.data`
const withId = (r: any) => (r ? { ...r, _id: r.id } : r);
const list = (name: string, rows: any[]) => { const x = rows.map(withId); return { success: true, data: x, [name]: x }; };
const one = (r: any) => ({ ...withId(r), success: true, data: withId(r) });
const toDate = (v: any) => { const d = new Date(v); return isNaN(d.getTime()) ? undefined : d; };
const str = (v: any) => (v === undefined || v === null ? undefined : String(v));
const strArr = (v: any) => (Array.isArray(v) ? v.map(String) : typeof v === "string" ? v.split(",").map((s) => s.trim()).filter(Boolean) : undefined);
const whoName = (req: any) => req.user?.name || req.user?.email || "Admin";

const timeline = (tenantId: string, studentId: string, type: string, title: string, description?: string, by?: string) =>
  prisma.studentTimelineEntry.create({ data: { studentId, tenantId, type, title, description: description || null, createdBy: by || "Admin" } }).catch(() => null);

// ---------------- MEDICAL ----------------
// Page shape: { conditions[], allergies[], medications[], emergencyContact{name,relationship,phone,alternatePhone},
// insurance{provider,policyNumber,validTill}, lastCheckup{date,doctor,notes}, bloodGroup, height, weight, vision }.
// Columns that exist on Student are used; the rest is kept in customFields.medical.
const BG_OUT: Record<string, string> = { A_POSITIVE: "A+", A_NEGATIVE: "A-", B_POSITIVE: "B+", B_NEGATIVE: "B-", O_POSITIVE: "O+", O_NEGATIVE: "O-", AB_POSITIVE: "AB+", AB_NEGATIVE: "AB-" };
const BG_IN: Record<string, string> = Object.fromEntries(Object.entries(BG_OUT).map(([k, v]) => [v, k]));

router.get("/:id/medical", async (req: any, res: Response) => {
  try {
    const s: any = await prisma.student.findFirst({
      where: { id: req.params.id, tenantId: req.tenantId },
      select: { medicalConditions: true, allergies: true, medications: true, emergencyContact: true, emergencyPhone: true, insuranceId: true, lastMedicalCheckup: true, bloodGroup: true, customFields: true },
    });
    const x: any = (s?.customFields && (s.customFields as any).medical) || {};
    const data = {
      conditions: s?.medicalConditions || [], allergies: s?.allergies || [], medications: s?.medications || [],
      emergencyContact: { name: s?.emergencyContact || "", relationship: x.relationship || "", phone: s?.emergencyPhone || "", alternatePhone: x.alternatePhone || "" },
      insurance: { provider: x.provider || "", policyNumber: s?.insuranceId || "", validTill: x.validTill || "" },
      lastCheckup: { date: s?.lastMedicalCheckup ? new Date(s.lastMedicalCheckup).toISOString().slice(0, 10) : "", doctor: x.doctor || "", notes: x.notes || "" },
      bloodGroup: s?.bloodGroup ? BG_OUT[s.bloodGroup] || "" : "", height: x.height || "", weight: x.weight || "", vision: x.vision || "",
    };
    res.json({ success: true, data, medical: data });
  } catch (e: any) { res.status(500).json({ success: false, message: e.message }); }
});

router.put("/:id/medical", allowRoles(...WRITE_ROLES), async (req: any, res: Response) => {
  try {
    const b = req.body || {};
    const data: any = {};
    const arr = (v: any) => strArr(v) || [];
    if (b.conditions !== undefined || b.medicalConditions !== undefined) data.medicalConditions = arr(b.conditions ?? b.medicalConditions);
    if (b.allergies !== undefined) data.allergies = arr(b.allergies);
    if (b.medications !== undefined) data.medications = arr(b.medications);
    const ec = b.emergencyContact;
    if (ec && typeof ec === "object") { data.emergencyContact = str(ec.name) || null; data.emergencyPhone = str(ec.phone) || null; }
    else { if (ec !== undefined) data.emergencyContact = str(ec) || null; if (b.emergencyPhone !== undefined) data.emergencyPhone = str(b.emergencyPhone) || null; }
    if (b.insurance && typeof b.insurance === "object") data.insuranceId = str(b.insurance.policyNumber) || null;
    else if (b.insuranceId !== undefined) data.insuranceId = str(b.insuranceId) || null;
    const lc = b.lastCheckup && typeof b.lastCheckup === "object" ? b.lastCheckup.date : b.lastMedicalCheckup;
    if (lc !== undefined) data.lastMedicalCheckup = lc ? toDate(lc) ?? null : null;
    if (b.bloodGroup !== undefined) data.bloodGroup = BG_IN[String(b.bloodGroup).toUpperCase()] || null;

    // fields with no Student column go to customFields.medical (other custom fields are kept)
    const cur: any = await prisma.student.findFirst({ where: { id: req.params.id, tenantId: req.tenantId }, select: { customFields: true } });
    const cf: any = { ...((cur?.customFields as any) || {}) };
    cf.medical = { ...(cf.medical || {}), relationship: str(ec?.relationship) ?? cf.medical?.relationship ?? "", alternatePhone: str(ec?.alternatePhone) ?? cf.medical?.alternatePhone ?? "",
      provider: str(b.insurance?.provider) ?? cf.medical?.provider ?? "", validTill: str(b.insurance?.validTill) ?? cf.medical?.validTill ?? "",
      doctor: str(b.lastCheckup?.doctor) ?? cf.medical?.doctor ?? "", notes: str(b.lastCheckup?.notes) ?? cf.medical?.notes ?? "",
      height: str(b.height) ?? cf.medical?.height ?? "", weight: str(b.weight) ?? cf.medical?.weight ?? "", vision: str(b.vision) ?? cf.medical?.vision ?? "" };
    data.customFields = cf;

    const r = await prisma.student.updateMany({ where: { id: req.params.id, tenantId: req.tenantId }, data });
    if (!r.count) return res.status(404).json({ success: false, message: "Student not found" });
    res.json({ success: true, message: "Medical information saved" });
  } catch (e: any) { res.status(400).json({ success: false, message: e.message }); }
});

// ---------------- ACHIEVEMENTS ----------------
router.get("/:id/achievements", async (req: any, res: Response) => {
  try {
    res.json(list("achievements", await prisma.studentAchievement.findMany({ where: { studentId: req.params.id, tenantId: req.tenantId }, orderBy: { date: "desc" } })));
  } catch (e: any) { res.status(500).json({ success: false, message: e.message }); }
});

router.post("/:id/achievements", allowRoles(...WRITE_ROLES), form, async (req: any, res: Response) => {
  try {
    const b = req.body || {};
    if (!b.title || !b.category || !toDate(b.date)) return res.status(400).json({ success: false, message: "Title, category and a valid date are required" });
    const a = await prisma.studentAchievement.create({
      data: { studentId: req.params.id, tenantId: req.tenantId, title: String(b.title), category: String(b.category), description: str(b.description) || null, date: toDate(b.date)!, awardedBy: str(b.awardedBy) || null, certificate: str(b.certificate) || null },
    });
    await timeline(req.tenantId, req.params.id, "achievement", `Achievement: ${a.title}`, a.description || undefined, whoName(req));
    res.status(201).json(one(a));
  } catch (e: any) { res.status(400).json({ success: false, message: e.message }); }
});

router.put("/:id/achievements/:aid", allowRoles(...WRITE_ROLES), form, async (req: any, res: Response) => {
  try {
    const b = req.body || {};
    const data: any = {};
    for (const k of ["title", "category", "description", "awardedBy", "certificate"]) if (b[k] !== undefined) data[k] = k === "title" || k === "category" ? String(b[k]) : str(b[k]) || null;
    if (b.date !== undefined) { const d = toDate(b.date); if (!d) return res.status(400).json({ success: false, message: "Invalid date" }); data.date = d; }
    const r = await prisma.studentAchievement.updateMany({ where: { id: req.params.aid, studentId: req.params.id, tenantId: req.tenantId }, data });
    if (!r.count) return res.status(404).json({ success: false, message: "Achievement not found" });
    res.json(one(await prisma.studentAchievement.findFirst({ where: { id: req.params.aid, tenantId: req.tenantId } })));
  } catch (e: any) { res.status(400).json({ success: false, message: e.message }); }
});

router.delete("/:id/achievements/:aid", allowRoles(...WRITE_ROLES), async (req: any, res: Response) => {
  try {
    const r = await prisma.studentAchievement.deleteMany({ where: { id: req.params.aid, studentId: req.params.id, tenantId: req.tenantId } });
    if (!r.count) return res.status(404).json({ success: false, message: "Achievement not found" });
    res.json({ success: true, message: "Achievement deleted" });
  } catch (e: any) { res.status(400).json({ success: false, message: e.message }); }
});

// ---------------- DISCIPLINARY ----------------
router.get("/:id/disciplinary", async (req: any, res: Response) => {
  try {
    res.json(list("records", await prisma.studentDisciplinaryRecord.findMany({ where: { studentId: req.params.id, tenantId: req.tenantId }, orderBy: { date: "desc" } })));
  } catch (e: any) { res.status(500).json({ success: false, message: e.message }); }
});

router.post("/:id/disciplinary", allowRoles(...WRITE_ROLES), async (req: any, res: Response) => {
  try {
    const b = req.body || {};
    if (!b.type || !b.reason || !toDate(b.date)) return res.status(400).json({ success: false, message: "Type, reason and a valid date are required" });
    const r = await prisma.studentDisciplinaryRecord.create({
      data: { studentId: req.params.id, tenantId: req.tenantId, type: String(b.type), reason: String(b.reason), description: str(b.description) || null, date: toDate(b.date)!, actionTaken: str(b.actionTaken) || null, issuedBy: str(b.issuedBy) || whoName(req), ...(b.status ? { status: String(b.status) } : {}) },
    });
    await timeline(req.tenantId, req.params.id, "disciplinary", `${r.type}: ${r.reason}`, r.actionTaken || undefined, r.issuedBy || whoName(req));
    res.status(201).json(one(r));
  } catch (e: any) { res.status(400).json({ success: false, message: e.message }); }
});

router.put("/:id/disciplinary/:did", allowRoles(...WRITE_ROLES), async (req: any, res: Response) => {
  try {
    const b = req.body || {};
    const data: any = {};
    for (const k of ["type", "reason", "status"]) if (b[k] !== undefined) data[k] = String(b[k]);
    for (const k of ["description", "actionTaken", "issuedBy"]) if (b[k] !== undefined) data[k] = str(b[k]) || null;
    if (b.date !== undefined) { const d = toDate(b.date); if (!d) return res.status(400).json({ success: false, message: "Invalid date" }); data.date = d; }
    if (b.resolvedAt !== undefined) data.resolvedAt = b.resolvedAt ? toDate(b.resolvedAt) ?? null : null;
    const r = await prisma.studentDisciplinaryRecord.updateMany({ where: { id: req.params.did, studentId: req.params.id, tenantId: req.tenantId }, data });
    if (!r.count) return res.status(404).json({ success: false, message: "Record not found" });
    res.json(one(await prisma.studentDisciplinaryRecord.findFirst({ where: { id: req.params.did, tenantId: req.tenantId } })));
  } catch (e: any) { res.status(400).json({ success: false, message: e.message }); }
});

router.delete("/:id/disciplinary/:did", allowRoles(...WRITE_ROLES), async (req: any, res: Response) => {
  try {
    const r = await prisma.studentDisciplinaryRecord.deleteMany({ where: { id: req.params.did, studentId: req.params.id, tenantId: req.tenantId } });
    if (!r.count) return res.status(404).json({ success: false, message: "Record not found" });
    res.json({ success: true, message: "Record deleted" });
  } catch (e: any) { res.status(400).json({ success: false, message: e.message }); }
});

// ---------------- TIMELINE ----------------
// the page reads `date`; the table stores createdAt
const tl = (e: any) => ({ ...withId(e), date: e.metadata?.date || e.createdAt });
router.get("/:id/timeline", async (req: any, res: Response) => {
  try {
    const rows = await prisma.studentTimelineEntry.findMany({ where: { studentId: req.params.id, tenantId: req.tenantId }, orderBy: { createdAt: "desc" }, take: 200 });
    const x = rows.map(tl);
    res.json({ success: true, data: x, timeline: x });
  } catch (e: any) { res.status(500).json({ success: false, message: e.message }); }
});

router.post("/:id/timeline", allowRoles(...WRITE_ROLES), async (req: any, res: Response) => {
  try {
    const b = req.body || {};
    if (!String(b.title || "").trim()) return res.status(400).json({ success: false, message: "Title is required" });
    const e = await prisma.studentTimelineEntry.create({
      data: { studentId: req.params.id, tenantId: req.tenantId, type: String(b.type || "document"), title: String(b.title).trim(), description: str(b.description) || null, metadata: b.date ? { date: String(b.date) } : undefined, createdBy: whoName(req) },
    });
    res.status(201).json({ ...tl(e), success: true, data: tl(e) });
  } catch (e: any) { res.status(400).json({ success: false, message: e.message }); }
});

// ---------------- IDENTIFICATION ----------------
router.put("/:id/identification", allowRoles(...WRITE_ROLES), async (req: any, res: Response) => {
  try {
    const b = req.body || {};
    const data: any = {};
    const rfid = b.rfidCardNo ?? b.rfidCardNumber;
    if (rfid !== undefined) data.rfidCardNo = str(rfid) || null;
    for (const k of ["qrCode", "biometricId"]) if (b[k] !== undefined) data[k] = str(b[k]) || null;
    // previousSchool may arrive as text or as { name, class }
    const ps = b.previousSchool;
    if (typeof ps === "string") data.previousSchool = ps || null;
    else if (ps && typeof ps === "object") { data.previousSchool = str(ps.name || ps.schoolName) || null; if (ps.class !== undefined || ps.lastClass !== undefined) data.previousClass = str(ps.class ?? ps.lastClass) || null; }
    if (typeof b.previousClass === "string") data.previousClass = b.previousClass || null;
    const r = await prisma.student.updateMany({ where: { id: req.params.id, tenantId: req.tenantId }, data });
    if (!r.count) return res.status(404).json({ success: false, message: "Student not found" });
    res.json({ success: true, message: "Identification saved" });
  } catch (e: any) { res.status(400).json({ success: false, message: e.message }); }
});

// ---------------- CUSTOM FIELDS ----------------
router.get("/:id/custom-fields", async (req: any, res: Response) => {
  try {
    const s = await prisma.student.findFirst({ where: { id: req.params.id, tenantId: req.tenantId }, select: { customFields: true } });
    res.json({ success: true, data: s?.customFields || {} });
  } catch (e: any) { res.status(500).json({ success: false, message: e.message }); }
});
router.put("/:id/custom-fields", allowRoles(...WRITE_ROLES), async (req: any, res: Response) => {
  try {
    const r = await prisma.student.updateMany({ where: { id: req.params.id, tenantId: req.tenantId }, data: { customFields: req.body || {} } });
    if (!r.count) return res.status(404).json({ success: false, message: "Student not found" });
    res.json({ success: true, data: req.body || {} });
  } catch (e: any) { res.status(400).json({ success: false, message: e.message }); }
});

// ---------------- ACADEMIC RECORD ----------------
// shape = what AcademicRecord.tsx reads: { exams[], attendance{monthly[],overall}, fees{records[],summary} }
router.get("/:id/academic-record", async (req: any, res: Response) => {
  try {
    const studentId = req.params.id, tenantId = req.tenantId;
    const MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

    // exams
    let exams: any[] = [];
    try {
      const marks: any[] = await prisma.marksEntry.findMany({ where: { studentId, tenantId, isDeleted: false }, include: { examSubject: true }, orderBy: { createdAt: "desc" }, take: 300 });
      const exIds = [...new Set(marks.map((m) => m.examId))], sbIds = [...new Set(marks.map((m) => m.subjectId))];
      const [ex, sb] = await Promise.all([
        exIds.length ? prisma.exam.findMany({ where: { id: { in: exIds }, tenantId }, select: { id: true, name: true } }) : [],
        sbIds.length ? prisma.subject.findMany({ where: { id: { in: sbIds }, tenantId }, select: { id: true, name: true } }) : [],
      ]);
      const exN = new Map<string, string>((ex as any[]).map((e) => [e.id, e.name])), sbN = new Map<string, string>((sb as any[]).map((s) => [s.id, s.name]));
      exams = marks.map((m) => {
        const max = Number(m.examSubject?.maxMarks) || 0;
        const pct = max ? (m.marksObtained / max) * 100 : null;
        return { _id: m.id, examName: exN.get(m.examId) || "Exam", subject: sbN.get(m.subjectId) || "Subject", maxMarks: max, marksObtained: m.isAbsent ? 0 : m.marksObtained, grade: m.isAbsent ? "AB" : pct === null ? "-" : pct >= 90 ? "A+" : pct >= 80 ? "A" : pct >= 70 ? "B+" : pct >= 60 ? "B" : pct >= 50 ? "C" : pct >= 40 ? "D" : "F", date: m.createdAt };
      });
    } catch { exams = []; }

    // attendance
    const att = await prisma.attendance.findMany({ where: { studentId, tenantId, isDeleted: false }, select: { status: true, date: true } });
    const isP = (s: any) => ["PRESENT", "LATE", "HALF_DAY"].includes(String(s).toUpperCase());
    const byM: Record<string, { present: number; absent: number }> = {};
    for (const a of att) { const d = new Date(a.date); const k = `${MON[d.getMonth()]} ${d.getFullYear()}`; (byM[k] ||= { present: 0, absent: 0 }); if (isP(a.status)) byM[k].present++; else byM[k].absent++; }
    const monthly = Object.entries(byM).map(([month, v]) => ({ month, present: v.present, absent: v.absent, total: v.present + v.absent, percentage: v.present + v.absent ? Math.round((v.present / (v.present + v.absent)) * 100) : 0 }));
    const present = att.filter((a) => isP(a.status)).length;
    const overall = { present, absent: att.length - present, total: att.length, percentage: att.length ? Math.round((present / att.length) * 100) : 0 };

    // fees
    const fees = await prisma.studentFee.findMany({ where: { tenantId, isDeleted: false, enrollment: { studentId } }, select: { id: true, totalAmount: true, netAmount: true, paidAmount: true, balanceAmount: true, dueDate: true, status: true, installmentNo: true }, orderBy: { dueDate: "asc" } });
    const records = fees.map((f: any) => ({ _id: f.id, feeType: `Installment ${f.installmentNo ?? ""}`.trim(), amount: f.netAmount ?? f.totalAmount, paid: f.paidAmount, pending: f.balanceAmount, dueDate: f.dueDate, status: String(f.status).toLowerCase() === "partial" ? "partial" : String(f.status).toLowerCase() }));
    const sum = (k: string) => fees.reduce((a: number, f: any) => a + (f[k] || 0), 0);

    res.json({ success: true, exams, attendance: { monthly, overall }, fees: { records, summary: { total: sum("netAmount"), paid: sum("paidAmount"), pending: sum("balanceAmount") } } });
  } catch (e: any) { res.status(500).json({ success: false, message: e.message }); }
});

// ---------------- BULK OLD STUDENT ENTRY ----------------
router.post("/bulk-old-entry", allowRoles(...WRITE_ROLES), async (req: any, res: Response) => {
  try {
    const tenantId = req.tenantId;
    const { students, academicYearId } = req.body || {};
    if (!academicYearId || !Array.isArray(students) || !students.length) return res.status(400).json({ success: false, message: "Academic year and at least one student are required" });
    if (students.length > 500) return res.status(400).json({ success: false, message: "Max 500 students at a time" });

    const ok: any[] = [], failed: any[] = [];
    const seen = new Set<string>();
    for (let i = 0; i < students.length; i++) {
      const s = students[i] || {};
      try {
        const adm = String(s.admissionNo || "").trim();
        const phone = String(s.fatherPhone || s.parentPhone || "").replace(/\s/g, "");
        if (!s.firstName || !s.dob || !adm || !s.classId || !s.sectionId) throw new Error("First name, DOB, admission no, class and section are required");
        if (phone.length < 10) throw new Error("Phone must be at least 10 digits");
        if (isNaN(new Date(s.dob).getTime())) throw new Error("Invalid date of birth");
        if (seen.has(adm.toLowerCase())) throw new Error(`Admission no ${adm} is repeated in this list`);
        seen.add(adm.toLowerCase());
        if (await prisma.student.findFirst({ where: { tenantId, admissionNo: adm, isDeleted: false }, select: { id: true } })) throw new Error(`Admission no ${adm} already exists`);
        await validateStudentTenantReferences(tenantId, { academicYearId, classId: s.classId, sectionId: s.sectionId } as any);

        const r: any = await createStudent({
          firstName: String(s.firstName).trim(), lastName: String(s.lastName || "").trim(), gender: s.gender || "Male", dob: s.dob,
          address: s.address || "N/A", admissionNo: adm, fatherName: s.fatherName || "N/A", motherName: s.motherName || "N/A",
          fatherPhone: phone, motherPhone: s.motherPhone || null, classId: s.classId, sectionId: s.sectionId, academicYearId, rollNumber: s.rollNumber || null,
        }, tenantId, req.user?.userId);
        // old students are already studying - make them active (new admissions start as "pending")
        await prisma.student.updateMany({ where: { id: r.student.id, tenantId }, data: { status: "active" } });
        ok.push({ index: i, id: r.student.id, admissionNo: adm });
      } catch (e: any) { failed.push({ index: i, error: e.message || "Failed" }); }
    }
    if (ok.length) await syncAdmissionCounter(tenantId, academicYearId).catch(() => null);
    res.status(failed.length && !ok.length ? 400 : 201).json({ success: ok.length > 0, data: { success: ok, failed }, message: `${ok.length} created, ${failed.length} failed` });
  } catch (e: any) { res.status(400).json({ success: false, message: e.message }); }
});

// ---------------- BULK EXPORT ----------------
// POST /api/students/bulk-export   body { fields[], filters{class,section,status,academicYear}, format: csv|excel|pdf|json, preview?, limit? }
// preview -> { data: [ {fieldKey: "text"} ] }; otherwise a file download. Read-only.
const EXPORT_FIELDS: Record<string, string> = {
  admissionNo: "Admission Number", firstName: "First Name", lastName: "Last Name", dateOfBirth: "Date of Birth", gender: "Gender",
  email: "Email", phone: "Phone", bloodGroup: "Blood Group", religion: "Religion", category: "Category", nationality: "Nationality",
  class: "Class", section: "Section", rollNo: "Roll Number", academicYear: "Academic Year", admissionDate: "Admission Date", status: "Status",
  fatherName: "Father's Name", motherName: "Mother's Name", guardianPhone: "Guardian Phone", guardianEmail: "Guardian Email",
  address: "Address", city: "City", state: "State", pincode: "Pincode", previousSchool: "Previous School", rfidCard: "RFID Card", biometricId: "Biometric ID",
};
const BG: Record<string, string> = { A_POSITIVE: "A+", A_NEGATIVE: "A-", B_POSITIVE: "B+", B_NEGATIVE: "B-", O_POSITIVE: "O+", O_NEGATIVE: "O-", AB_POSITIVE: "AB+", AB_NEGATIVE: "AB-" };
const fmtD = (d: any) => { if (!d) return ""; const x = new Date(d); return isNaN(x.getTime()) ? "" : x.toLocaleDateString("en-GB"); };
const safeCell = (v: any) => { const t = v === null || v === undefined ? "" : String(v); return /^[=+\-@\t\r]/.test(t) ? "'" + t : t; }; // stops spreadsheet formula injection

router.post("/bulk-export", allowRoles(...WRITE_ROLES), async (req: any, res: Response) => {
  try {
    const tenantId = req.tenantId;
    const b = req.body || {};
    const fields: string[] = (Array.isArray(b.fields) ? b.fields : []).map(String).filter((f: string) => f in EXPORT_FIELDS);
    if (!fields.length) return res.status(400).json({ success: false, message: "Select at least one valid field" });
    const f = b.filters || {};
    const preview = !!b.preview;
    const format = String(b.format || "csv").toLowerCase();
    const limit = preview ? Math.min(Math.max(parseInt(b.limit) || 5, 1), 20) : 20000;

    const eq = (v: any) => ({ equals: String(v).trim(), mode: "insensitive" as const });
    const enr: any = { isDeleted: false };
    if (String(f.class || "").trim()) enr.class = { name: eq(f.class), tenantId };
    if (String(f.section || "").trim()) enr.section = { name: eq(f.section), tenantId };
    if (String(f.academicYear || "").trim()) enr.academicYear = { name: eq(f.academicYear), tenantId };
    const where: any = { tenantId, isDeleted: false };
    if (String(f.status || "").trim()) where.status = String(f.status).trim().toLowerCase();
    if (Object.keys(enr).length > 1) where.enrollments = { some: enr };

    const [students, rel, cat, nat] = await Promise.all([
      prisma.student.findMany({
        where, take: limit, orderBy: [{ firstName: "asc" }],
        include: { enrollments: { where: { isDeleted: false }, orderBy: { createdAt: "desc" }, take: 1, include: { class: { select: { name: true } }, section: { select: { name: true } }, academicYear: { select: { name: true } } } } },
      } as any),
      (prisma as any).religion.findMany({ where: { tenantId }, select: { id: true, name: true } }).catch(() => []),
      (prisma as any).category.findMany({ where: { tenantId }, select: { id: true, name: true } }).catch(() => []),
      (prisma as any).nationality.findMany({ where: { tenantId }, select: { id: true, name: true } }).catch(() => []),
    ]);
    const nm = (a: any[]) => new Map<string, string>(a.map((x) => [x.id, x.name]));
    const rM = nm(rel), cM = nm(cat), nM = nm(nat);

    const rows = (students as any[]).map((s) => {
      const e = s.enrollments?.[0];
      const all: Record<string, string> = {
        admissionNo: s.admissionNo, firstName: s.firstName, lastName: s.lastName || "", dateOfBirth: fmtD(s.dob),
        gender: s.gender === "MALE" ? "Male" : s.gender === "FEMALE" ? "Female" : s.gender ? "Other" : "",
        email: s.email || "", phone: s.phone || "", bloodGroup: s.bloodGroup ? BG[s.bloodGroup] || s.bloodGroup : "",
        religion: rM.get(s.religionId) || "", category: cM.get(s.categoryId) || "", nationality: nM.get(s.nationalityId) || "",
        class: e?.class?.name || "", section: e?.section?.name || "", rollNo: e?.rollNumber || "", academicYear: e?.academicYear?.name || "",
        admissionDate: fmtD(s.admissionDate), status: s.status || "",
        fatherName: s.fatherName || "", motherName: s.motherName || "", guardianPhone: s.guardianPhone || "", guardianEmail: "",
        address: s.address || "", city: "", state: "", pincode: "", previousSchool: s.previousSchool || "", rfidCard: s.rfidCardNo || "", biometricId: s.biometricId || "",
      };
      const out: Record<string, string> = {};
      for (const k of fields) out[k] = safeCell(all[k]);
      return out;
    });

    if (preview || format === "json") return res.json({ success: true, data: rows, preview: rows, total: rows.length });

    const stamp = new Date().toISOString().split("T")[0];
    const heads = fields.map((k) => EXPORT_FIELDS[k]);
    if (format === "excel" || format === "xlsx") {
      const wb = new ExcelJS.Workbook();
      const ws = wb.addWorksheet("Students");
      ws.addRow(heads).font = { bold: true };
      for (const r of rows) ws.addRow(fields.map((k) => r[k]));
      ws.columns.forEach((c: any) => { c.width = 18; });
      res.setHeader("Content-Type", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
      res.setHeader("Content-Disposition", `attachment; filename="students_${stamp}.xlsx"`);
      await wb.xlsx.write(res);
      return res.end();
    }
    if (format === "pdf") {
      const doc = new PDFDocument({ size: "A4", layout: "landscape", margin: 24 });
      res.setHeader("Content-Type", "application/pdf");
      res.setHeader("Content-Disposition", `attachment; filename="students_${stamp}.pdf"`);
      doc.pipe(res);
      const colW = (doc.page.width - 48) / fields.length;
      const draw = (cells: string[], bold: boolean) => {
        if (doc.y > doc.page.height - 50) { doc.addPage(); }
        const y = doc.y;
        doc.font(bold ? "Helvetica-Bold" : "Helvetica").fontSize(fields.length > 9 ? 6 : 8);
        cells.forEach((c, i) => doc.text(String(c).slice(0, Math.max(8, Math.floor(colW / 3.2))), 24 + i * colW, y, { width: colW - 3, height: 11, ellipsis: true, lineBreak: false }));
        doc.y = y + 13;
      };
      doc.font("Helvetica-Bold").fontSize(12).text("Student List", 24, 20); doc.y = 42;
      draw(heads, true);
      for (const r of rows) draw(fields.map((k) => r[k]), false);
      doc.end();
      return;
    }
    // csv (default) - BOM so Excel shows Hindi names correctly
    const q = (v: string) => `"${String(v).replace(/"/g, '""')}"`;
    const csv = "\uFEFF" + [heads.map(q).join(","), ...rows.map((r) => fields.map((k) => q(r[k])).join(","))].join("\r\n");
    res.setHeader("Content-Type", "text/csv; charset=utf-8");
    res.setHeader("Content-Disposition", `attachment; filename="students_${stamp}.csv"`);
    return res.send(csv);
  } catch (e: any) { if (!res.headersSent) res.status(400).json({ success: false, message: e.message }); else res.end(); }
});

export default router;
