import prisma from "../../utils/prisma";

// ═══════════════════════════════════════════════════════════════════════
// DEPARTMENT (GROUP) SERVICE — Multi-Tenant Multi-SaaS Phase T3
// Additive, OPTIONAL grouping for College/University tenants. Every query
// here is scoped by tenantId (tenant isolation) — DepartmentGroup itself is
// not academic-year-scoped (a department persists across years, same as a
// Tenant or a Teacher record), but the Classes it groups ARE, via their own
// existing tenantId + academicYearId scoping untouched by this module.
//
// NOTE: the Prisma model is `DepartmentGroup` (@@map("department_groups")),
// NOT `Department` — that name is already used by an unrelated pre-existing
// HR/Designation-grouping model. Always call `prisma.departmentGroup.*`
// here; calling `prisma.department.*` silently targets the wrong
// collection/model and will throw "Unknown argument" errors for fields
// like isDeleted/hodName/classes that only exist on DepartmentGroup.
// ═══════════════════════════════════════════════════════════════════════

export const createDepartmentService = async (data: any, tenantId: string) => {
  return prisma.departmentGroup.create({
    data: {
      name: data.name,
      code: data.code || null,
      hodName: data.hodName || null,
      tenantId,
    },
  });
};

export const getDepartmentsService = async (tenantId: string) => {
  return prisma.departmentGroup.findMany({
    where: { tenantId, isDeleted: false },
    include: {
      classes: { select: { id: true, name: true, academicYearId: true } },
    },
    orderBy: { name: "asc" },
  });
};

export const updateDepartmentService = async (id: string, data: any, tenantId: string) => {
  const dept = await prisma.departmentGroup.findFirst({ where: { id, tenantId, isDeleted: false } });
  if (!dept) throw new Error("Department not found");

  return prisma.departmentGroup.update({
    where: { id },
    data: {
      ...(data.name !== undefined && { name: data.name }),
      ...(data.code !== undefined && { code: data.code || null }),
      ...(data.hodName !== undefined && { hodName: data.hodName || null }),
    },
  });
};

export const softDeleteDepartmentService = async (id: string, tenantId: string) => {
  const dept = await prisma.departmentGroup.findFirst({ where: { id, tenantId, isDeleted: false } });
  if (!dept) throw new Error("Department not found");

  // Unlink any classes first (departmentId is optional/nullable on Class) —
  // deleting a department must never orphan-delete or corrupt its classes.
  await prisma.class.updateMany({
    where: { departmentId: id, tenantId },
    data: { departmentId: null },
  });

  return prisma.departmentGroup.update({
    where: { id },
    data: { isDeleted: true, deletedAt: new Date() },
  });
};

// Assign/unassign a Class to a Department. Scoped by BOTH tenantId and the
// department/class actually belonging to this tenant — defense-in-depth
// against cross-tenant assignment via a guessed id.
export const assignClassToDepartmentService = async (
  classId: string,
  departmentId: string | null,
  tenantId: string
) => {
  const cls = await prisma.class.findFirst({ where: { id: classId, tenantId } });
  if (!cls) throw new Error("Class not found");

  if (departmentId) {
    const dept = await prisma.departmentGroup.findFirst({ where: { id: departmentId, tenantId, isDeleted: false } });
    if (!dept) throw new Error("Department not found");
  }

  return prisma.class.updateMany({
    where: { id: classId, tenantId },
    data: { departmentId: departmentId || null },
  });
};
