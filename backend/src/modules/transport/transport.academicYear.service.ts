import prisma from "../../utils/prisma";
import { claimAllocationGuard, releaseAllocationGuard } from "../shared/allocationGuard.service";

const enrollmentStudentIds = async (tenantId: string, academicYearId: string) => {
  const enrollments = await prisma.enrollment.findMany({
    where: { tenantId, academicYearId, isDeleted: false },
    select: { studentId: true },
  });
  return enrollments.map((e: any) => e.studentId);
};

const ensureContext = (academicYearId: string) => {
  if (!academicYearId) throw new Error("Academic year is required");
};

const syncFee = async (tenantId: string, academicYearId: string, a: any, active = true, db: any = prisma) => {
  try {
    const { syncTransportFee } = require("../fees/feeIntegration.service");
    return await syncTransportFee({
      studentId: a.studentId,
      tenantId,
      academicYearId: a.academicYearId || academicYearId,
      monthlyFee: a.monthlyFee || 0,
      routeName: a.route?.name || "",
      startDate: a.startDate,
      endDate: a.endDate,
      active: active && a.status === "ACTIVE",
    }, db);
  } catch (err: any) {
    console.error("Transport fee sync failed (non-blocking):", err);
    return { success: false, message: "Fee sync failed: " + (err?.message || "error") };
  }
};

// Purane records (academicYearId ke bina) bhi dikhen
const yearWhere = (academicYearId: string) => ({
  OR: [{ academicYearId }, { academicYearId: null }, { academicYearId: { isSet: false } }],
});

export const createAssignment = async (tenantId: string, academicYearId: string, data: any) => {
  ensureContext(academicYearId);
  if (!data.studentId) throw new Error("Select a student");
  if (!data.routeId) throw new Error("Select a route");
  if (!data.vehicleId) throw new Error("Select a vehicle");

  return prisma.$transaction(async (tx: any) => {
    const enrollment = await tx.enrollment.findFirst({
      where: { studentId: data.studentId, tenantId, academicYearId, isDeleted: false },
      select: { id: true },
    });
    if (!enrollment) throw new Error("Student is not enrolled in the selected academic year");

    const existing = await tx.transportAssignment.findFirst({
      where: { tenantId, studentId: data.studentId, isDeleted: false, status: "ACTIVE", academicYearId },
    });
    if (existing) throw new Error("This student already has transport — edit that record");
    await claimAllocationGuard(tx, tenantId, data.studentId, academicYearId, "TRANSPORT");

    const route = await tx.route.findFirst({ where: { id: data.routeId, tenantId, isDeleted: false } });
    if (!route) throw new Error("Route not found");
    const vehicle = await tx.vehicle.findFirst({ where: { id: data.vehicleId, tenantId, isDeleted: false } });
    if (!vehicle) throw new Error("Vehicle not found");
    if (data.stopId) {
      const stop = await tx.routeStop.findFirst({
        where: { id: data.stopId, routeId: data.routeId, tenantId, isDeleted: false },
      });
      if (!stop) throw new Error("Selected stop does not belong to this tenant and route");
    }
    const fee = data.monthlyFee === undefined || data.monthlyFee === "" ? route.monthlyFee || 0 : parseFloat(data.monthlyFee) || 0;

    const assignment = await tx.transportAssignment.create({
      data: {
        studentId: data.studentId,
        studentName: data.studentName || "",
        classInfo: data.classInfo || "",
        assignmentType: data.assignmentType || "BOTH",
        monthlyFee: fee,
        startDate: data.startDate ? new Date(data.startDate) : new Date(),
        endDate: data.endDate ? new Date(data.endDate) : null,
        status: "ACTIVE",
        academicYearId,
        tenant: { connect: { id: tenantId } },
        route: { connect: { id: data.routeId } },
        vehicle: { connect: { id: data.vehicleId } },
        ...(data.stopId ? { stop: { connect: { id: data.stopId } } } : {}),
      } as any,
      include: { route: true, stop: true, vehicle: true },
    });
    const feeSync = await syncFee(tenantId, academicYearId, assignment, true, tx);
    if (!feeSync.success) throw new Error(feeSync.message || "Transport fee synchronization failed; assignment was rolled back");
    return { ...assignment, feeSync };
  });
};

export const getAllAssignments = async (tenantId: string, academicYearId: string, query: any) => {
  ensureContext(academicYearId);
  const page = query.page || 1;
  const limit = query.limit || 10;
  const where: any = { tenantId, isDeleted: false, AND: [yearWhere(academicYearId)] };
  if (query.search) {
    where.AND.push({
      OR: [
        { studentName: { contains: query.search, mode: "insensitive" } },
        { classInfo: { contains: query.search, mode: "insensitive" } },
      ],
    });
  }
  if (query.routeId) where.routeId = query.routeId;
  if (query.vehicleId) where.vehicleId = query.vehicleId;
  if (query.status) where.status = query.status;
  if (query.classInfo) where.classInfo = { contains: query.classInfo, mode: "insensitive" };

  const [assignments, total] = await Promise.all([
    prisma.transportAssignment.findMany({
      where,
      skip: (page - 1) * limit,
      take: limit,
      orderBy: { createdAt: "desc" },
      include: { route: true, stop: true, vehicle: true },
    }),
    prisma.transportAssignment.count({ where }),
  ]);

  return { assignments, pagination: { page, limit, total, totalPages: Math.ceil(total / limit) } };
};

export const getAssignmentById = async (tenantId: string, academicYearId: string, id: string) => {
  ensureContext(academicYearId);
  return prisma.transportAssignment.findFirst({
    where: { id, tenantId, isDeleted: false, ...yearWhere(academicYearId) } as any,
    include: { route: true, stop: true, vehicle: true },
  });
};

export const updateAssignment = async (tenantId: string, academicYearId: string, id: string, data: any) => {
  ensureContext(academicYearId);
  return prisma.$transaction(async (tx: any) => {
    const assignment = await tx.transportAssignment.findFirst({
      where: { id, tenantId, isDeleted: false, academicYearId },
      include: { route: true, stop: true, vehicle: true },
    });
    if (!assignment) return null;
    const updateData: any = {};
    if (data.studentName !== undefined) updateData.studentName = data.studentName;
    if (data.classInfo !== undefined) updateData.classInfo = data.classInfo;
    if (data.routeId) {
      const route = await tx.route.findFirst({ where: { id: data.routeId, tenantId, isDeleted: false } });
      if (!route) throw new Error("Route not found");
      updateData.routeId = data.routeId;
    }
    if (data.vehicleId) {
      const vehicle = await tx.vehicle.findFirst({ where: { id: data.vehicleId, tenantId, isDeleted: false } });
      if (!vehicle) throw new Error("Vehicle not found");
      updateData.vehicleId = data.vehicleId;
    }
    if (data.stopId !== undefined) updateData.stopId = data.stopId || null;
    const nextRouteId = updateData.routeId || assignment.routeId;
    const nextStopId = data.stopId !== undefined ? (data.stopId || null) : assignment.stopId;
    if (nextStopId && (data.stopId !== undefined || data.routeId)) {
      const stop = await tx.routeStop.findFirst({
        where: { id: nextStopId, routeId: nextRouteId, tenantId, isDeleted: false },
      });
      if (!stop) throw new Error("Selected stop does not belong to this tenant and route");
    }
    if (data.assignmentType) updateData.assignmentType = data.assignmentType;
    if (data.monthlyFee !== undefined && data.monthlyFee !== "") updateData.monthlyFee = parseFloat(data.monthlyFee) || 0;
    if (data.startDate) updateData.startDate = new Date(data.startDate);
    if (data.endDate !== undefined) updateData.endDate = data.endDate ? new Date(data.endDate) : null;
    if (data.status) updateData.status = data.status;

    const nextStatus = updateData.status || assignment.status;
    if (assignment.status !== "ACTIVE" && nextStatus === "ACTIVE") {
      const duplicate = await tx.transportAssignment.findFirst({
        where: { tenantId, studentId: assignment.studentId, academicYearId, isDeleted: false, status: "ACTIVE", id: { not: id } },
        select: { id: true },
      });
      if (duplicate) throw new Error("Student already has an active transport assignment in this academic year");
      await claimAllocationGuard(tx, tenantId, assignment.studentId, academicYearId, "TRANSPORT");
    }

    const updated = await tx.transportAssignment.update({
      where: { id },
      data: updateData,
      include: { route: true, stop: true, vehicle: true },
    });
    if (assignment.status === "ACTIVE" && nextStatus !== "ACTIVE") {
      await releaseAllocationGuard(tx, tenantId, assignment.studentId, academicYearId, "TRANSPORT");
    }
    const feeSync = await syncFee(tenantId, academicYearId, updated, true, tx);
    if (!feeSync.success) throw new Error(feeSync.message || "Transport fee synchronization failed; assignment update was rolled back");
    return { ...updated, feeSync };
  });
};

// Transport band: aaj tak ki fee rahegi, aage ke unpaid mahino se transport hat jayega
export const unassignStudent = async (tenantId: string, academicYearId: string, id: string) => {
  ensureContext(academicYearId);
  return prisma.$transaction(async (tx: any) => {
    const assignment = await tx.transportAssignment.findFirst({
      where: { id, tenantId, isDeleted: false, academicYearId },
      include: { route: true, stop: true, vehicle: true },
    });
    if (!assignment) return null;
    const result = await tx.transportAssignment.update({
      where: { id },
      data: { status: "INACTIVE", endDate: new Date() },
      include: { route: true, stop: true, vehicle: true },
    });
    const feeSync = await syncFee(tenantId, academicYearId, { ...result, status: "ACTIVE" }, false, tx);
    if (!feeSync.success) throw new Error(feeSync.message || "Transport fee synchronization failed; unassignment was rolled back");
    await releaseAllocationGuard(tx, tenantId, assignment.studentId, academicYearId, "TRANSPORT");
    return { ...result, feeSync };
  });
};

// Purane / galat records ko dobara fee se milana
export const resyncAssignmentFee = async (tenantId: string, academicYearId: string, id: string) => {
  ensureContext(academicYearId);
  return prisma.$transaction(async (tx: any) => {
    const a = await tx.transportAssignment.findFirst({
      where: { id, tenantId, isDeleted: false, academicYearId },
      include: { route: true, stop: true, vehicle: true },
    });
    if (!a) return null;
    const feeSync = await syncFee(
      tenantId,
      academicYearId,
      a.status === "ACTIVE" ? a : { ...a, status: "ACTIVE", endDate: a.endDate || a.updatedAt },
      true,
      tx
    );
    if (!feeSync.success) throw new Error(feeSync.message || "Transport fee resynchronization failed");
    return feeSync;
  });
};

export const getAssignmentFeeStatus = async (tenantId: string, academicYearId: string, id: string) => {
  ensureContext(academicYearId);
  const a = await getAssignmentById(tenantId, academicYearId, id);
  if (!a) return null;
  const { getTransportFeeStatus } = require("../fees/feeIntegration.service");
  return getTransportFeeStatus(a.studentId, tenantId, (a as any).academicYearId || academicYearId);
};

export const markAttendance = async (tenantId: string, academicYearId: string, data: any) => {
  ensureContext(academicYearId);
  const records = data.records as Array<{ assignmentId: string; status: string; type: string; remarks?: string }>;
  const results = [];
  const date = new Date(data.date);
  date.setHours(0, 0, 0, 0);

  for (const record of records) {
    const assignment = await prisma.transportAssignment.findFirst({
      where: { id: record.assignmentId, tenantId, academicYearId, isDeleted: false },
    });
    if (!assignment) throw new Error("Transport assignment does not belong to the selected academic year");

    const existing = await prisma.transportAttendance.findFirst({
      where: { assignmentId: record.assignmentId, date, type: record.type as any, tenantId, isDeleted: false },
    });
    if (existing) {
      results.push(await prisma.transportAttendance.update({
        where: { id: existing.id },
        data: { status: record.status as any, remarks: record.remarks || null, markedBy: data.markedBy },
      }));
    } else {
      results.push(await prisma.transportAttendance.create({
        data: { assignmentId: record.assignmentId, date, status: record.status as any, type: record.type as any, remarks: record.remarks || null, markedBy: data.markedBy, tenantId },
      }));
    }
  }
  return results;
};

export const getAttendanceByDate = async (tenantId: string, academicYearId: string, query: any) => {
  ensureContext(academicYearId);
  const date = new Date(query.date);
  date.setHours(0, 0, 0, 0);
  const nextDay = new Date(date);
  nextDay.setDate(nextDay.getDate() + 1);
  const where: any = { tenantId, isDeleted: false, date: { gte: date, lt: nextDay } };
  if (query.type) where.type = query.type;

  const assignmentWhere: any = { tenantId, academicYearId, isDeleted: false, status: "ACTIVE" };
  if (query.routeId) assignmentWhere.routeId = query.routeId;
  const assignmentIds = await prisma.transportAssignment.findMany({ where: assignmentWhere, select: { id: true } });
  where.assignmentId = { in: assignmentIds.map((a) => a.id) };

  return prisma.transportAttendance.findMany({
    where,
    include: { assignment: { include: { route: true, stop: true, vehicle: true } } },
    orderBy: { date: "desc" },
  });
};

export const getDashboardStats = async (tenantId: string, academicYearId: string) => {
  ensureContext(academicYearId);
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const tomorrow = new Date(today);
  tomorrow.setDate(tomorrow.getDate() + 1);

  const activeAssignmentWhere = { tenantId, academicYearId, isDeleted: false, status: "ACTIVE" } as any;
  const [totalVehicles, activeRoutes, totalAssignments, assignmentIds, recentAssignments, vehiclesByStatus] = await Promise.all([
    prisma.vehicle.count({ where: { tenantId, isDeleted: false } }),
    prisma.route.count({ where: { tenantId, isDeleted: false, status: "ACTIVE" } }),
    prisma.transportAssignment.count({ where: activeAssignmentWhere }),
    prisma.transportAssignment.findMany({ where: activeAssignmentWhere, select: { id: true } }),
    prisma.transportAssignment.findMany({ where: { tenantId, academicYearId, isDeleted: false }, orderBy: { createdAt: "desc" }, take: 5, include: { route: true, stop: true, vehicle: true } }),
    prisma.vehicle.groupBy({ by: ["status"], where: { tenantId, isDeleted: false }, _count: { id: true } }),
  ]);
  const ids = assignmentIds.map((a) => a.id);
  const [todayAttendance, totalStudentsToday] = await Promise.all([
    prisma.transportAttendance.count({ where: { tenantId, isDeleted: false, date: { gte: today, lt: tomorrow }, status: "PRESENT", assignmentId: { in: ids } } }),
    prisma.transportAttendance.count({ where: { tenantId, isDeleted: false, date: { gte: today, lt: tomorrow }, assignmentId: { in: ids } } }),
  ]);
  return {
    totalVehicles,
    activeRoutes,
    totalAssignments,
    attendancePercentage: totalStudentsToday > 0 ? Math.round((todayAttendance / totalStudentsToday) * 100) : 0,
    recentAssignments,
    vehiclesByStatus: vehiclesByStatus.map((v) => ({ status: v.status, count: v._count.id })),
  };
};
