
import prisma from "../../utils/prisma";
import { invalidateAcademicYearCache } from "../../middleware/academicYear.middleware";

// ─── Create Academic Year ────────────────────────────────────────────

export const createAcademicYear = async (data: any, tenantId: string) => {
  if (!tenantId) {
    throw new Error("TenantId missing");
  }

  // Deactivate the previous year and create the new current year atomically.
  const year = await prisma.$transaction(async (tx) => {
    await tx.academicYear.updateMany({
      where: { tenantId },
      data: { isActive: false, isCurrent: false },
    });

    return tx.academicYear.create({
      data: {
        name: data.name,
        startDate: new Date(data.startDate),
        endDate: new Date(data.endDate),
        isActive: true,
        isCurrent: true,
        tenantId,
      },
    });
  });

  // Invalidate the middleware's current-year cache for this tenant
  await invalidateAcademicYearCache(tenantId);

  return year;
};

// ─── Get All Academic Years (only non-deleted) ───────────────────────

export const getAcademicYears = async (tenantId: string) => {
  return prisma.academicYear.findMany({
    where: { tenantId, isDeleted: false },
    orderBy: { createdAt: "desc" },
  });
};

// ─── Get All Including Deleted (for recycle bin / admin view) ────────

export const getDeletedAcademicYears = async (tenantId: string) => {
  return prisma.academicYear.findMany({
    where: { tenantId, isDeleted: true },
    orderBy: { deletedAt: "desc" },
  });
};

// ─── Set Active Year (only one can be active at a time) ──────────────

export const setActiveYear = async (id: string, tenantId: string) => {
  // The year must belong to THIS tenant (and not be deleted) before anything changes
  const target = await prisma.academicYear.findFirst({
    where: { id, tenantId, isDeleted: false },
    select: { id: true },
  });
  if (!target) {
    throw new Error("Academic year not found");
  }

  // Switch current year atomically so a failed activation cannot leave
  // the tenant with zero current years or two competing current years.
  const year = await prisma.$transaction(async (tx) => {
    const activeTarget = await tx.academicYear.findFirst({
      where: { id, tenantId, isDeleted: false },
      select: { id: true },
    });
    if (!activeTarget) throw new Error("Academic year not found");

    await tx.academicYear.updateMany({
      where: { tenantId },
      data: { isActive: false, isCurrent: false },
    });

    await tx.academicYear.updateMany({
      where: { id, tenantId, isDeleted: false },
      data: { isActive: true, isCurrent: true },
    });

    return tx.academicYear.findFirst({ where: { id, tenantId, isDeleted: false } });
  });

  // Invalidate the middleware's current-year cache for this tenant
  await invalidateAcademicYearCache(tenantId);

  return year;
};

// ─── Toggle Active/Inactive Status ──────────────────────────────────

export const toggleAcademicYearStatus = async (id: string, tenantId: string) => {
  const year = await prisma.academicYear.findFirst({
    where: { id, tenantId, isDeleted: false },
  });

  if (!year) {
    throw new Error("Academic year not found");
  }

  const result = await prisma.$transaction(async (tx) => {
    // Re-read inside the transaction to avoid acting on stale status.
    const current = await tx.academicYear.findFirst({
      where: { id, tenantId, isDeleted: false },
    });
    if (!current) throw new Error("Academic year not found");

    // If currently active -> deactivate. If inactive -> make it the only active year.
    if (current.isActive || current.isCurrent) {
      throw new Error("The current academic year cannot be deactivated. Activate another academic year first.");
    }

    await tx.academicYear.updateMany({
      where: { tenantId },
      data: { isActive: false, isCurrent: false },
    });

    return tx.academicYear.update({
      where: { id },
      data: { isActive: true, isCurrent: true },
    });
  });

  // Invalidate the middleware's current-year cache for this tenant
  await invalidateAcademicYearCache(tenantId);

  return result;
};

// ─── Soft Delete ─────────────────────────────────────────────────────

export const softDeleteAcademicYear = async (id: string, tenantId: string) => {
  const year = await prisma.academicYear.findFirst({
    where: { id, tenantId, isDeleted: false },
  });

  if (!year) {
    throw new Error("Academic year not found");
  }

  if (year.isActive || year.isCurrent) {
    throw new Error("Cannot delete the current academic year. Please set another year as active first.");
  }

  const result = await prisma.academicYear.update({
    where: { id },
    data: {
      isDeleted: true,
      deletedAt: new Date(),
      isActive: false,
      isCurrent: false,
    },
  });

  // Invalidate cache in case the deleted year was cached
  await invalidateAcademicYearCache(tenantId);

  return result;
};

// ─── Restore from Soft Delete ────────────────────────────────────────

export const restoreAcademicYear = async (id: string, tenantId: string) => {
  const year = await prisma.academicYear.findFirst({
    where: { id, tenantId, isDeleted: true },
  });

  if (!year) {
    throw new Error("Deleted academic year not found");
  }

  const restored = await prisma.academicYear.update({
    where: { id },
    data: {
      isDeleted: false,
      deletedAt: null,
      isActive: false,
      isCurrent: false,
    },
  });

  await invalidateAcademicYearCache(tenantId);
  return restored;
};

// ─── Update Academic Year ────────────────────────────────────────────

export const updateAcademicYear = async (id: string, tenantId: string, data: any) => {
  const year = await prisma.academicYear.findFirst({
    where: { id, tenantId, isDeleted: false },
  });

  if (!year) {
    throw new Error("Academic year not found");
  }

  return prisma.academicYear.update({
    where: { id },
    data: {
      name: data.name || year.name,
      startDate: data.startDate ? new Date(data.startDate) : year.startDate,
      endDate: data.endDate ? new Date(data.endDate) : year.endDate,
    },
  });
};
