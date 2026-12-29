import prisma from "../../utils/prisma";

// ═══════════════════════════════════════════════════════════════════════
// RESEARCH PUBLICATIONS SERVICE — Multi-Tenant Multi-SaaS Phase T4
// (College/University). Every query is scoped by tenantId.
// ═══════════════════════════════════════════════════════════════════════

export const createResearchPublicationService = async (data: any, tenantId: string) => {
  if (!data.title || !data.authors) throw new Error("title and authors are required");
  // teacherId is a plain scalar reference (no formal Prisma relation) —
  // verify it belongs to this tenant before storing it, so a tenant can
  // never attribute a publication to another tenant's teacher.
  if (data.teacherId) {
    const teacher = await prisma.teacher.findFirst({ where: { id: data.teacherId, tenantId, isDeleted: false } });
    if (!teacher) throw new Error("Teacher not found for this tenant");
  }
  return prisma.researchPublication.create({
    data: {
      tenantId,
      title: data.title,
      authors: data.authors,
      teacherId: data.teacherId || null,
      journalName: data.journalName || null,
      publicationDate: data.publicationDate ? new Date(data.publicationDate) : null,
      doiOrUrl: data.doiOrUrl || null,
      abstractText: data.abstractText || null,
    },
  });
};

export const getResearchPublicationsService = async (tenantId: string, filters: { teacherId?: string; search?: string } = {}) => {
  const where: any = { tenantId, isDeleted: false };
  if (filters.teacherId) where.teacherId = filters.teacherId;
  if (filters.search) {
    where.OR = [
      { title: { contains: filters.search, mode: "insensitive" } },
      { journalName: { contains: filters.search, mode: "insensitive" } },
    ];
  }
  return prisma.researchPublication.findMany({ where, orderBy: { publicationDate: "desc" } });
};

export const updateResearchPublicationService = async (id: string, data: any, tenantId: string) => {
  const existing = await prisma.researchPublication.findFirst({ where: { id, tenantId, isDeleted: false } });
  if (!existing) throw new Error("Publication not found");
  if (data.teacherId) {
    const teacher = await prisma.teacher.findFirst({ where: { id: data.teacherId, tenantId, isDeleted: false } });
    if (!teacher) throw new Error("Teacher not found for this tenant");
  }
  return prisma.researchPublication.update({
    where: { id },
    data: {
      ...(data.title !== undefined && { title: data.title }),
      ...(data.authors !== undefined && { authors: data.authors }),
      ...(data.teacherId !== undefined && { teacherId: data.teacherId || null }),
      ...(data.journalName !== undefined && { journalName: data.journalName || null }),
      ...(data.publicationDate !== undefined && { publicationDate: data.publicationDate ? new Date(data.publicationDate) : null }),
      ...(data.doiOrUrl !== undefined && { doiOrUrl: data.doiOrUrl || null }),
      ...(data.abstractText !== undefined && { abstractText: data.abstractText || null }),
    },
  });
};

export const deleteResearchPublicationService = async (id: string, tenantId: string) => {
  const existing = await prisma.researchPublication.findFirst({ where: { id, tenantId, isDeleted: false } });
  if (!existing) throw new Error("Publication not found");
  return prisma.researchPublication.update({ where: { id }, data: { isDeleted: true, deletedAt: new Date() } });
};
