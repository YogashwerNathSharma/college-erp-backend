// student-house.routes.ts
// Assign students to a House (Masters > House Master). The house name is
// shown on the report card ("House" field).
//
//   GET  /api/students/house-assign/options              → houses + sections (current year)
//   GET  /api/students/house-assign?sectionId=...         → students of that section + their houseId
//   PUT  /api/students/house-assign  { assignments: [{ studentId, houseId|null }] }

import express from "express";
import prisma from "../../utils/prisma";
import { authMiddleware } from "../../middleware/auth.middleware";
import { resolveTenant } from "../../middleware/tenant.middleware";
import { resolveAcademicYear } from "../../middleware/academicYear.middleware";
import { allowRoles } from "../../middleware/role.middleware";

const router = express.Router();
router.use(authMiddleware, resolveTenant, resolveAcademicYear);

const tenantOf = (req: any) => req.user?.tenantId;
const yearOf = (req: any) => req.academicYearId || req.query.academicYearId;

router.get("/house-assign/options", allowRoles("ADMIN", "SUPER_ADMIN", "PRINCIPAL"), async (req: any, res: any) => {
  try {
    const tenantId = tenantOf(req);
    const academicYearId = yearOf(req);
    // isActive may be missing on old rows → filter in JS (missing = active).
    const houseRows = await prisma.house.findMany({ where: { tenantId }, select: { id: true, name: true, isActive: true } as any, orderBy: { name: "asc" } });
    const houses = houseRows.filter((h: any) => h.isActive !== false).map((h: any) => ({ id: h.id, name: h.name }));
    // class is a required relation: a section whose class was deleted makes Prisma throw -> read classes separately
    const secSelect = { id: true, name: true, classId: true };
    const base: any = { tenantId, isDeleted: false };
    let sections: any[] = academicYearId
      ? await prisma.section.findMany({ where: { ...base, academicYearId }, select: secSelect })
      : [];
    // No section for the selected year (or no year sent) -> show all sections of the school.
    if (!sections.length) sections = await prisma.section.findMany({ where: base, select: secSelect });
    const classIds = [...new Set(sections.map((s: any) => s.classId))];
    const classRows = classIds.length ? await prisma.class.findMany({ where: { id: { in: classIds as string[] }, tenantId }, select: { id: true, name: true } }) : [];
    const clsName = new Map<string, string>(classRows.map((c: any) => [c.id, c.name]));
    const sectionList = sections
      .filter((s: any) => clsName.has(s.classId))
      .map((s: any) => ({ id: s.id, label: `${clsName.get(s.classId) || ""} ${s.name}`.trim() }))
      .sort((a: any, b: any) => a.label.localeCompare(b.label, undefined, { numeric: true }));
    res.json({ success: true, data: { houses, sections: sectionList } });
  } catch (e: any) {
    res.status(500).json({ success: false, message: e.message });
  }
});

router.get("/house-assign", allowRoles("ADMIN", "SUPER_ADMIN", "PRINCIPAL"), async (req: any, res: any) => {
  try {
    const tenantId = tenantOf(req);
    const sectionId = String(req.query.sectionId || "");
    if (!sectionId) return res.status(400).json({ success: false, message: "sectionId is required" });
    const enrollments = await prisma.enrollment.findMany({
      where: { tenantId, sectionId, isDeleted: false, status: "active" },
      select: { studentId: true, rollNumber: true },
    });
    const ids = enrollments.map((e: any) => e.studentId);
    const students = ids.length
      ? await prisma.student.findMany({
          where: { tenantId, id: { in: ids }, isDeleted: false },
          select: { id: true, firstName: true, lastName: true, admissionNo: true, rollNumber: true, houseId: true } as any,
          orderBy: { firstName: "asc" },
        })
      : [];
    res.json({
      success: true,
      data: students.map((s: any) => ({
        id: s.id,
        name: `${s.firstName || ""} ${s.lastName || ""}`.trim(),
        admissionNo: s.admissionNo || "",
        rollNumber: s.rollNumber || "",
        houseId: s.houseId || "",
      })),
    });
  } catch (e: any) {
    res.status(500).json({ success: false, message: e.message });
  }
});

router.put("/house-assign", allowRoles("ADMIN", "SUPER_ADMIN", "PRINCIPAL"), async (req: any, res: any) => {
  try {
    const tenantId = tenantOf(req);
    const list: { studentId: string; houseId?: string | null }[] = Array.isArray(req.body?.assignments) ? req.body.assignments : [];
    if (!list.length) return res.status(400).json({ success: false, message: "No assignments" });

    // Only this tenant's houses are allowed.
    const houseIds = [...new Set(list.map((a) => a.houseId).filter(Boolean))] as string[];
    const validHouses = houseIds.length
      ? await prisma.house.findMany({ where: { tenantId, id: { in: houseIds } }, select: { id: true } })
      : [];
    const valid = new Set(validHouses.map((h: any) => h.id));

    let updated = 0;
    for (const a of list) {
      if (!a?.studentId) continue;
      const houseId = a.houseId && valid.has(a.houseId) ? a.houseId : null;
      const r = await prisma.student.updateMany({
        where: { id: a.studentId, tenantId, isDeleted: false },
        data: { houseId } as any,
      });
      updated += r.count;
    }
    res.json({ success: true, data: { updated } });
  } catch (e: any) {
    res.status(500).json({ success: false, message: e.message });
  }
});

export default router;
