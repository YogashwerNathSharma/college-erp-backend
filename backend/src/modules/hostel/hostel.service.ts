// @ts-nocheck
import prisma from "../../config/prisma";
import { claimAllocationGuard, releaseAllocationGuard } from "../shared/allocationGuard.service";

// ============================================
// HOSTEL CRUD
// ============================================

export const createHostel = async (data: any, tenantId: string) => {
  return prisma.hostel.create({
    data: { ...data, tenantId },
  });
};

export const getAllHostels = async (tenantId: string, filters?: { type?: string; search?: string }) => {
  const where: any = { tenantId, isDeleted: false };
  if (filters?.type) where.type = filters.type;
  if (filters?.search) {
    where.OR = [
      { name: { contains: filters.search, mode: "insensitive" } },
      { wardenName: { contains: filters.search, mode: "insensitive" } },
    ];
  }

  return prisma.hostel.findMany({
    where,
    include: { rooms: { where: { isDeleted: false } }, _count: { select: { rooms: true } } },
    orderBy: { name: "asc" },
  });
};

export const getHostelById = async (id: string, tenantId: string) => {
  return prisma.hostel.findFirst({
    where: { id, tenantId, isDeleted: false },
    include: {
      rooms: { where: { isDeleted: false }, orderBy: { roomNumber: "asc" } },
      messMenus: true,
    },
  });
};

export const updateHostel = async (id: string, data: any, tenantId: string) => {
  return prisma.hostel.update({
    where: { id, tenantId },
    data,
  });
};

export const deleteHostel = async (id: string, tenantId: string) => {
  return prisma.hostel.update({
    where: { id, tenantId },
    data: { isDeleted: true },
  });
};

// ============================================
// ROOM CRUD
// ============================================

export const createRoom = async (data: any, tenantId: string) => {
  const hostel = await prisma.hostel.findFirst({ where: { id: data.hostelId, tenantId, isDeleted: false } });
  if (!hostel) throw new Error("Hostel not found");

  return prisma.hostelRoom.create({
    data: { ...data, tenantId },
  });
};

export const getRoomsByHostel = async (hostelId: string, tenantId: string, academicYearId?: string) => {
  return prisma.hostelRoom.findMany({
    where: { hostelId, tenantId, isDeleted: false },
    include: {
      allocations: {
        where: {
          isActive: true,
          ...(academicYearId ? { academicYearId } : {}),
        },
      },
    },
    orderBy: { roomNumber: "asc" },
  });
};

export const updateRoom = async (id: string, data: any, tenantId: string) => {
  return prisma.hostelRoom.update({
    where: { id, tenantId },
    data,
  });
};

export const deleteRoom = async (id: string, tenantId: string) => {
  return prisma.hostelRoom.update({
    where: { id, tenantId },
    data: { isDeleted: true },
  });
};

// ============================================
// ALLOCATION
// ============================================

export const allocateRoom = async (data: any, tenantId: string, academicYearId: string) => {
  if (!academicYearId) throw new Error("Academic year is required");
  if (!data.studentId || !data.roomId) throw new Error("Student and room are required");

  return prisma.$transaction(async (tx: any) => {
    const enrollment = await tx.enrollment.findFirst({
      where: { studentId: data.studentId, tenantId, academicYearId, isDeleted: false },
      select: { id: true },
    });
    if (!enrollment) throw new Error("Student is not enrolled in the selected academic year");

    const room = await tx.hostelRoom.findFirst({
      where: { id: data.roomId, tenantId, isDeleted: false, isActive: true },
      include: { allocations: { where: { isActive: true, status: "ACTIVE", academicYearId, tenantId } } },
    });
    if (!room) throw new Error("Room not found or inactive");
    if (data.hostelId && data.hostelId !== room.hostelId) {
      throw new Error("Selected room does not belong to the selected hostel");
    }
    if (room.allocations.length >= room.capacity) throw new Error("Room is at full capacity");

    const existingAllocation = await tx.hostelAllocation.findFirst({
      where: { studentId: data.studentId, tenantId, academicYearId, isActive: true },
    });
    if (existingAllocation) throw new Error("Student already has an active room allocation in this academic year");
    await claimAllocationGuard(tx, tenantId, data.studentId, academicYearId, "HOSTEL");

    const checkInDate = data.checkInDate || data.startDate;
    const allocation = await tx.hostelAllocation.create({
      data: {
        studentId: data.studentId,
        hostelId: room.hostelId,
        roomId: room.id,
        tenantId,
        academicYearId,
        checkInDate: checkInDate ? new Date(checkInDate) : new Date(),
        checkOutDate: data.checkOutDate ? new Date(data.checkOutDate) : null,
        status: "ACTIVE",
        isActive: true,
      },
      include: { room: true },
    });

    const monthlyFee = (allocation.room as any)?.monthlyFee || (allocation.room as any)?.rentPerBed || data.monthlyFee || 0;
    if (monthlyFee > 0) {
      const { addHostelFeeToStudent } = await import("../fees/feeIntegration.service");
      const feeSync = await addHostelFeeToStudent(
        data.studentId,
        tenantId,
        monthlyFee,
        (allocation.room as any)?.roomNumber || "",
        academicYearId,
        tx
      );
      if (!feeSync.success) throw new Error(feeSync.message || "Hostel fee synchronization failed; allocation was rolled back");
      return { ...allocation, feeSync };
    }
    return { ...allocation, feeSync: { success: true, message: "No hostel fee configured" } };
  });
};

export const deallocateRoom = async (allocationId: string, tenantId: string, academicYearId: string, reason?: string) => {
  if (!academicYearId) throw new Error("Academic year is required");

  return prisma.$transaction(async (tx: any) => {
    const allocation = await tx.hostelAllocation.findFirst({
      where: { id: allocationId, tenantId, academicYearId, isActive: true, status: "ACTIVE" },
    });
    if (!allocation) throw new Error("Allocation not found in selected academic year");

    const checkedOutAt = new Date();
    const result = await tx.hostelAllocation.update({
      where: { id: allocationId, tenantId },
      data: { isActive: false, status: "CHECKED_OUT", endDate: checkedOutAt, checkOutDate: checkedOutAt, reason },
    });

    if (allocation.studentId) {
      const { removeHostelFeeFromStudent } = await import("../fees/feeIntegration.service");
      const feeSync = await removeHostelFeeFromStudent(allocation.studentId, tenantId, academicYearId, tx);
      if (!feeSync.success) throw new Error(feeSync.message || "Hostel fee removal failed; deallocation was rolled back");
      await releaseAllocationGuard(tx, tenantId, allocation.studentId, academicYearId, "HOSTEL");
      return { ...result, feeSync };
    }
    await releaseAllocationGuard(tx, tenantId, allocation.studentId, academicYearId, "HOSTEL");
    return { ...result, feeSync: { success: true, message: "No linked student fee to update" } };
  });
};

export const getAllocations = async (tenantId: string, academicYearId: string, filters?: { hostelId?: string; isActive?: boolean }) => {
  if (!academicYearId) throw new Error("Academic year is required");

  const where: any = { tenantId, academicYearId };
  if (filters?.hostelId) where.hostelId = filters.hostelId;
  if (filters?.isActive !== undefined) where.isActive = filters.isActive;

  return prisma.hostelAllocation.findMany({
    where,
    include: {
      student: { select: { id: true, firstName: true, lastName: true, admissionNo: true } },
      room: { select: { id: true, roomNumber: true } },
      hostel: { select: { id: true, name: true } },
    },
    orderBy: { createdAt: "desc" },
  });
};

// ============================================
// MESS MANAGEMENT
// ============================================

export const createMess = async (data: any, tenantId: string) => {
  return prisma.hostelMess.create({
    data: { ...data, tenantId },
  });
};

export const getMessByHostel = async (hostelId: string, tenantId: string) => {
  return prisma.hostelMess.findMany({
    where: { hostelId, tenantId, isDeleted: false },
  });
};

export const updateMess = async (id: string, data: any, tenantId: string) => {
  return prisma.hostelMess.update({
    where: { id, tenantId },
    data,
  });
};

export const setMessMenu = async (data: any, tenantId: string) => {
  const existing = await prisma.messMenu.findFirst({
    where: { messId: data.messId, dayOfWeek: data.dayOfWeek, tenantId },
  });

  if (existing) {
    return prisma.messMenu.update({
      where: { id: existing.id },
      data,
    });
  }

  return prisma.messMenu.create({
    data: { ...data, tenantId },
  });
};

export const getMessMenu = async (messId: string, tenantId: string) => {
  return prisma.messMenu.findMany({
    where: { messId, tenantId },
    orderBy: { dayOfWeek: "asc" },
  });
};
