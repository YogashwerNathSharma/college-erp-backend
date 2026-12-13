import { Router, Response } from "express";
import prisma from "../../utils/prisma";
import { authMiddleware } from "../../middleware/auth.middleware";
import { allowRoles } from "../../middleware/role.middleware";
import { resolveTenant } from "../../middleware/tenant.middleware";
import { resolveAcademicYear } from "../../middleware/academicYear.middleware";

// Read-only Admission Dashboard + List + Detail pages.
// There is no separate "application" table: a new admission creates the Student directly,
// so these pages read the Student records (status: pending -> verified -> active).
//   GET /api/admission/dashboard     GET /api/admissions     GET /api/admissions/:id
const router = Router();
// guards are per GET route (not router.use) so the existing POST /api/admission is never touched
const guard = [authMiddleware, resolveTenant, resolveAcademicYear, allowRoles("ADMIN", "SUPER_ADMIN", "PRINCIPAL")];

const STATUS: Record<string, string> = { pending: "PENDING", verified: "APPROVED", active: "ENROLLED", rejected: "REJECTED" };
const toStatus = (s: any) => STATUS[String(s || "").toLowerCase()] || "";
const toDb = (s: string) => Object.keys(STATUS).find((k) => STATUS[k] === String(s).toUpperCase());
const MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const fullName = (s: any) => `${s.firstName || ""} ${s.lastName || ""}`.trim();
const fmt = (d: any) => (d ? new Date(d).toLocaleDateString("en-GB") : "");

const classOf = async (tenantId: string, ids: string[]) => {
  if (!ids.length) return new Map<string, { cls: string; sec: string }>();
  const en = await prisma.enrollment.findMany({
    where: { tenantId, studentId: { in: ids }, isDeleted: false },
    orderBy: { createdAt: "desc" },
    select: { studentId: true, class: { select: { name: true } }, section: { select: { name: true } } },
  } as any);
  const m = new Map<string, { cls: string; sec: string }>();
  for (const e of en as any[]) if (!m.has(e.studentId)) m.set(e.studentId, { cls: e.class?.name || "", sec: e.section?.name || "" });
  return m;
};

router.get("/dashboard", ...guard, async (req: any, res: Response) => {
  try {
    const tenantId = req.tenantId;
    const rows = await prisma.student.findMany({
      where: { tenantId, isDeleted: false },
      select: { id: true, firstName: true, lastName: true, fatherName: true, fatherPhone: true, phone: true, admissionDate: true, status: true },
      orderBy: { admissionDate: "desc" },
    });
    const list = rows.filter((s: any) => toStatus(s.status));
    const count = (st: string) => list.filter((s: any) => toStatus(s.status) === st).length;
    const total = list.length, pending = count("PENDING"), approved = count("APPROVED"), enrolled = count("ENROLLED"), rejected = count("REJECTED");
    const now = new Date();
    const thisMonth = list.filter((s: any) => { const d = new Date(s.admissionDate); return d.getMonth() === now.getMonth() && d.getFullYear() === now.getFullYear(); }).length;

    const recent = list.slice(0, 10);
    const cm = await classOf(tenantId, list.map((s: any) => s.id));
    const byClass: Record<string, number> = {};
    for (const s of list as any[]) { const c = cm.get(s.id)?.cls || "No class"; byClass[c] = (byClass[c] || 0) + 1; }
    const byMonth: Record<string, number> = {};
    for (const s of list as any[]) { const d = new Date(s.admissionDate); if (d.getFullYear() === now.getFullYear()) byMonth[d.getMonth()] = (byMonth[d.getMonth()] || 0) + 1; }

    res.json({
      success: true,
      stats: { totalApplications: total, approved: approved + enrolled, pending, rejected, thisMonth, conversionRate: total ? Math.round(((approved + enrolled) / total) * 1000) / 10 : 0 },
      funnelData: [
        { stage: "Applied", count: total }, { stage: "Reviewed", count: total - pending },
        { stage: "Approved", count: approved + enrolled }, { stage: "Enrolled", count: enrolled },
      ],
      classWiseApplications: Object.entries(byClass).sort((a, b) => a[0].localeCompare(b[0], undefined, { numeric: true })).map(([c, n]) => ({ class: c, count: n })),
      monthlyAdmissions: MON.map((m, i) => ({ month: m, admissions: byMonth[i] || 0 })),
      sourceDistribution: [],
      recentApplications: recent.map((s: any) => ({
        id: s.id, studentName: fullName(s), className: cm.get(s.id)?.cls || "", appliedOn: s.admissionDate,
        status: toStatus(s.status), parentName: s.fatherName || "", phone: s.fatherPhone || s.phone || "", source: "Walk-in",
      })),
    });
  } catch (e: any) { res.status(500).json({ success: false, message: e.message }); }
});

router.get("/", ...guard, async (req: any, res: Response) => {
  try {
    const tenantId = req.tenantId;
    const want = String(req.query.status || "").trim();
    const db = want ? toDb(want) : undefined;
    if (want && !db) return res.json({ success: true, data: [] });
    const rows = await prisma.student.findMany({
      where: { tenantId, isDeleted: false, status: db ? db : { in: Object.keys(STATUS) } },
      select: { id: true, admissionNo: true, firstName: true, lastName: true, fatherName: true, phone: true, fatherPhone: true, admissionDate: true, status: true },
      orderBy: { admissionDate: "desc" },
      take: 500,
    });
    const cm = await classOf(tenantId, rows.map((s: any) => s.id));
    res.json({ success: true, data: rows.map((s: any) => ({
      id: s.id, applicationNo: s.admissionNo, studentName: fullName(s), fatherName: s.fatherName || "",
      class: [cm.get(s.id)?.cls, cm.get(s.id)?.sec].filter(Boolean).join(" "), appliedDate: fmt(s.admissionDate),
      status: toStatus(s.status), phone: s.fatherPhone || s.phone || "",
    })) });
  } catch (e: any) { res.status(500).json({ success: false, message: e.message }); }
});

router.get("/:id", ...guard, async (req: any, res: Response) => {
  try {
    const id = String(req.params.id);
    if (!/^[a-f0-9]{24}$/i.test(id)) return res.status(404).json({ success: false, message: "Not found" });
    const s: any = await prisma.student.findFirst({ where: { id, tenantId: req.tenantId, isDeleted: false } });
    if (!s) return res.status(404).json({ success: false, message: "Not found" });
    const cm = await classOf(req.tenantId, [id]);
    res.json({ success: true, data: {
      id: s.id, applicationNo: s.admissionNo, firstName: s.firstName, lastName: s.lastName || "", gender: s.gender || "",
      dateOfBirth: fmt(s.dob), class: cm.get(id)?.cls || "", section: cm.get(id)?.sec || "",
      fatherName: s.fatherName || "", fatherPhone: s.fatherPhone || "", motherName: s.motherName || "",
      address: s.address || "", city: "", state: "", pincode: "", previousSchool: s.previousSchool || "",
      appliedDate: fmt(s.admissionDate), status: toStatus(s.status) || "PENDING", documents: [],
    } });
  } catch (e: any) { res.status(500).json({ success: false, message: e.message }); }
});

export default router;
