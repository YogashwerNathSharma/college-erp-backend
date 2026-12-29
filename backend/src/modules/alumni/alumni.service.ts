import prisma from "../../utils/prisma";

// ═══════════════════════════════════════════════════════════════════════
// ALUMNI SERVICE — Multi-Tenant Multi-SaaS Phase T4 (College/University)
// Every query is scoped by tenantId (tenant isolation).
// ═══════════════════════════════════════════════════════════════════════

export const createAlumniService = async (data: any, tenantId: string) => {
  if (!data.name || !data.graduationYear) {
    throw new Error("name and graduationYear are required");
  }
  return prisma.alumni.create({
    data: {
      tenantId,
      name: data.name,
      graduationYear: Number(data.graduationYear),
      program: data.program || null,
      degree: data.degree || null,
      email: data.email || null,
      phone: data.phone || null,
      currentEmployer: data.currentEmployer || null,
      currentDesignation: data.currentDesignation || null,
      linkedinUrl: data.linkedinUrl || null,
      notes: data.notes || null,
    },
  });
};

export const getAlumniService = async (tenantId: string, filters: { graduationYear?: string; search?: string } = {}) => {
  const where: any = { tenantId, isDeleted: false };
  if (filters.graduationYear) where.graduationYear = Number(filters.graduationYear);
  if (filters.search) {
    where.OR = [
      { name: { contains: filters.search, mode: "insensitive" } },
      { currentEmployer: { contains: filters.search, mode: "insensitive" } },
    ];
  }
  return prisma.alumni.findMany({ where, orderBy: { graduationYear: "desc" } });
};

export const updateAlumniService = async (id: string, data: any, tenantId: string) => {
  const existing = await prisma.alumni.findFirst({ where: { id, tenantId, isDeleted: false } });
  if (!existing) throw new Error("Alumni record not found");
  return prisma.alumni.update({
    where: { id },
    data: {
      ...(data.name !== undefined && { name: data.name }),
      ...(data.graduationYear !== undefined && { graduationYear: Number(data.graduationYear) }),
      ...(data.program !== undefined && { program: data.program || null }),
      ...(data.degree !== undefined && { degree: data.degree || null }),
      ...(data.email !== undefined && { email: data.email || null }),
      ...(data.phone !== undefined && { phone: data.phone || null }),
      ...(data.currentEmployer !== undefined && { currentEmployer: data.currentEmployer || null }),
      ...(data.currentDesignation !== undefined && { currentDesignation: data.currentDesignation || null }),
      ...(data.linkedinUrl !== undefined && { linkedinUrl: data.linkedinUrl || null }),
      ...(data.notes !== undefined && { notes: data.notes || null }),
      ...(data.isActive !== undefined && { isActive: !!data.isActive }),
    },
  });
};

export const deleteAlumniService = async (id: string, tenantId: string) => {
  const existing = await prisma.alumni.findFirst({ where: { id, tenantId, isDeleted: false } });
  if (!existing) throw new Error("Alumni record not found");
  return prisma.alumni.update({ where: { id }, data: { isDeleted: true, deletedAt: new Date() } });
};
