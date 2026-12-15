import prisma from "../../config/prisma";
import { calculatePayroll } from "./helpers/payroll.helper";
import { calculateLeaveBalance } from "./helpers/leave.helper";
import { getAttendanceSummary } from "./helpers/staffAttendance.helper";

const getAcademicYearRange = async (tenantId: string, academicYearId: string) => {
  if (!academicYearId) throw new Error("Academic year context is required");
  const academicYear = await prisma.academicYear.findFirst({
    where: { id: academicYearId, tenantId, isDeleted: false },
    select: { id: true, startDate: true, endDate: true },
  });
  if (!academicYear) throw new Error("Selected academic year does not belong to this institution");
  if (academicYear.startDate > academicYear.endDate) throw new Error("Academic year date range is invalid");
  return academicYear;
};

const getPayrollMonthScope = (startDate: Date, endDate: Date) => {
  const months: Array<{ month: number; year: number }> = [];
  const cursor = new Date(startDate.getFullYear(), startDate.getMonth(), 1);
  const last = new Date(endDate.getFullYear(), endDate.getMonth(), 1);
  while (cursor <= last) {
    const monthStart = new Date(cursor.getFullYear(), cursor.getMonth(), 1);
    const monthEnd = new Date(cursor.getFullYear(), cursor.getMonth() + 1, 0, 23, 59, 59, 999);
    if (monthEnd >= startDate && monthStart <= endDate) months.push({ month: cursor.getMonth() + 1, year: cursor.getFullYear() });
    cursor.setMonth(cursor.getMonth() + 1);
  }
  return months;
};

const payrollScopeWhere = (months: Array<{ month: number; year: number }>) => ({
  OR: months.map(({ month, year }) => ({ month, year })),
});

const assertPayrollMonthInYear = (month: number, year: number, startDate: Date, endDate: Date) => {
  if (!Number.isInteger(month) || month < 1 || month > 12 || !Number.isInteger(year)) throw new Error("A valid payroll month and year are required");
  const monthStart = new Date(year, month - 1, 1);
  const monthEnd = new Date(year, month, 0, 23, 59, 59, 999);
  if (monthEnd < startDate || monthStart > endDate) throw new Error("Selected payroll month is outside the active academic year");
};


// ============================================
// STAFF MANAGEMENT
// ============================================

export const createStaff = async (data: any, tenantId: string) => {
  const existing = await prisma.staff.findFirst({
    where: { tenantId, employeeId: data.employeeId, isDeleted: false },
  });
  if (existing) throw new Error("Employee ID already exists");

  return prisma.staff.create({
    data: { ...data, tenantId, joiningDate: new Date(data.joiningDate) },
  });
};

export const getAllStaff = async (tenantId: string, filters?: {
  department?: string;
  designation?: string;
  search?: string;
  page?: number;
  limit?: number;
}) => {
  const page = filters?.page || 1;
  const limit = filters?.limit || 50;
  const skip = (page - 1) * limit;

  const where: any = { tenantId, isDeleted: false };
  if (filters?.department) where.department = filters.department;
  if (filters?.designation) where.designation = filters.designation;
  if (filters?.search) {
    where.OR = [
      { firstName: { contains: filters.search, mode: "insensitive" } },
      { lastName: { contains: filters.search, mode: "insensitive" } },
      { employeeId: { contains: filters.search, mode: "insensitive" } },
    ];
  }

  const [staff, total] = await Promise.all([
    prisma.staff.findMany({ where, orderBy: { firstName: "asc" }, skip, take: limit }),
    prisma.staff.count({ where }),
  ]);

  return { staff, total, page, limit, totalPages: Math.ceil(total / limit) };
};

export const getStaffById = async (id: string, tenantId: string) => {
  return prisma.staff.findFirst({
    where: { id, tenantId, isDeleted: false },
    include: { payrolls: { orderBy: { createdAt: "desc" }, take: 5 } },
  });
};

export const updateStaff = async (id: string, data: any, tenantId: string) => {
  return prisma.staff.update({
    where: { id, tenantId },
    data,
  });
};

export const deleteStaff = async (id: string, tenantId: string) => {
  return prisma.staff.update({
    where: { id, tenantId },
    data: { isDeleted: true },
  });
};

// ============================================
// PAYROLL
// ============================================

export const generatePayroll = async (data: any, tenantId: string, academicYearId: string) => {
  const { staffId, month, year } = data;
  const academicYear = await getAcademicYearRange(tenantId, academicYearId);
  assertPayrollMonthInYear(Number(month), Number(year), academicYear.startDate, academicYear.endDate);
  const staff = await prisma.staff.findFirst({ where: { id: staffId, tenantId, isDeleted: false } });
  if (!staff) throw new Error("Staff not found");
  const existing = await prisma.payroll.findFirst({ where: { staffId, month: Number(month), year: Number(year), tenantId } });
  if (existing) throw new Error("Payroll already generated for this month");
  const payrollData = calculatePayroll(staff, Number(month), Number(year));
  // Persist only fields defined by the Payroll Prisma model.
  const allowances = payrollData.hra + payrollData.da + payrollData.ta + payrollData.otherAllowances;
  return prisma.payroll.create({
    data: {
      staffId,
      month: Number(month),
      year: Number(year),
      tenantId,
      basicSalary: payrollData.basicSalary,
      allowances,
      deductions: payrollData.totalDeductions,
      netSalary: payrollData.netSalary,
      status: "GENERATED",
    },
  });
};

export const getPayrollList = async (tenantId: string, academicYearId: string, filters?: {
  month?: number; year?: number; staffId?: string; status?: string;
}) => {
  const academicYear = await getAcademicYearRange(tenantId, academicYearId);
  const months = getPayrollMonthScope(academicYear.startDate, academicYear.endDate);
  const where: any = { tenantId, ...payrollScopeWhere(months) };
  if (filters?.month) where.month = filters.month;
  if (filters?.year) where.year = filters.year;
  if (filters?.staffId) where.staffId = filters.staffId;
  if (filters?.status) where.status = filters.status;
  return prisma.payroll.findMany({
    where,
    include: { staff: { select: { firstName: true, lastName: true, employeeId: true, departmentId: true } } },
    orderBy: { createdAt: "desc" },
  });
};

export const getPayslip = async (id: string, tenantId: string, academicYearId: string) => {
  const academicYear = await getAcademicYearRange(tenantId, academicYearId);
  const months = getPayrollMonthScope(academicYear.startDate, academicYear.endDate);
  return prisma.payroll.findFirst({ where: { id, tenantId, ...payrollScopeWhere(months) }, include: { staff: true } });
};

export const markPayrollPaid = async (ids: string[], tenantId: string, academicYearId: string) => {
  const academicYear = await getAcademicYearRange(tenantId, academicYearId);
  const months = getPayrollMonthScope(academicYear.startDate, academicYear.endDate);
  const r = await prisma.payroll.updateMany({
    where: { id: { in: ids }, tenantId, ...payrollScopeWhere(months) },
    data: { status: "PAID", paidAt: new Date() },
  });
  return { updated: r.count };
};

export const processPayroll = async (id: string, tenantId: string, academicYearId: string) => {
  const academicYear = await getAcademicYearRange(tenantId, academicYearId);
  const months = getPayrollMonthScope(academicYear.startDate, academicYear.endDate);
  const scope = payrollScopeWhere(months);
  const r = await prisma.payroll.updateMany({ where: { id, tenantId, ...scope }, data: { status: "PAID", paidAt: new Date() } });
  if (!r.count) throw new Error("Payroll record not found in the selected academic year");
  return prisma.payroll.findFirst({ where: { id, tenantId, ...scope } });
};

// ============================================
// LEAVE MANAGEMENT
// ============================================

export const applyLeave = async (data: any, tenantId: string, userId: string, academicYearId: string) => {
  if (!academicYearId) throw new Error("Academic year context is required");
  const staff = await prisma.staff.findFirst({
    where: { id: data.staffId, tenantId, isDeleted: false },
    select: { id: true },
  });
  if (!staff) throw new Error("Staff member not found in this institution");
  const startDate = new Date(data.startDate);
  const endDate = new Date(data.endDate);

  if (endDate < startDate) throw new Error("End date cannot be before start date");

  // Calculate number of days
  const diffTime = Math.abs(endDate.getTime() - startDate.getTime());
  const numberOfDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24)) + 1;

  // HR and teacher leaves share the `Leave` table (staffId set here, teacherId for teachers)
  return prisma.leave.create({
    data: {
      staffId: data.staffId,
      tenantId,
      academicYearId,
      leaveType: data.leaveType,
      startDate,
      endDate,
      days: numberOfDays,
      reason: data.reason,
      status: "PENDING",
    },
  });
};

export const getLeaveRequests = async (tenantId: string, academicYearId: string, filters?: {
  staffId?: string;
  status?: string;
  startDate?: string;
  endDate?: string;
}) => {
  if (!academicYearId) throw new Error("Academic year context is required");
  const where: any = { tenantId, academicYearId, isDeleted: false, staffId: { not: null } };
  if (filters?.staffId) where.staffId = filters.staffId;
  if (filters?.status) where.status = filters.status;
  if (filters?.startDate || filters?.endDate) {
    where.startDate = {};
    if (filters.startDate) where.startDate.gte = new Date(filters.startDate);
    if (filters.endDate) where.startDate.lte = new Date(filters.endDate);
  }

  const rows = await prisma.leave.findMany({
    where,
    include: { staff: { select: { firstName: true, lastName: true, employeeId: true } } },
    orderBy: { createdAt: "desc" },
  });
  return rows.map((l: any) => ({ ...l, numberOfDays: l.days }));
};

export const approveLeave = async (id: string, tenantId: string, academicYearId: string, approvedBy: string, remarks?: string) => {
  const r = await prisma.leave.updateMany({
    where: { id, tenantId, academicYearId, staffId: { not: null } },
    data: { status: "APPROVED", approvedBy, remarks, approvedAt: new Date() },
  });
  if (!r.count) throw new Error("Leave request not found");
  return prisma.leave.findFirst({ where: { id, tenantId, academicYearId } });
};

export const rejectLeave = async (id: string, tenantId: string, academicYearId: string, rejectedBy: string, remarks?: string) => {
  const r = await prisma.leave.updateMany({
    where: { id, tenantId, academicYearId, staffId: { not: null } },
    data: { status: "REJECTED", approvedBy: rejectedBy, remarks, approvedAt: new Date() },
  });
  if (!r.count) throw new Error("Leave request not found");
  return prisma.leave.findFirst({ where: { id, tenantId, academicYearId } });
};

export const getLeaveBalance = async (staffId: string, tenantId: string, academicYearId: string) => {
  await getAcademicYearRange(tenantId, academicYearId);
  const staff = await prisma.staff.findFirst({ where: { id: staffId, tenantId, isDeleted: false } });
  if (!staff) throw new Error("Staff not found");
  return calculateLeaveBalance(staffId, tenantId, academicYearId);
};

// ============================================
// STAFF ATTENDANCE
// ============================================

export const markStaffAttendance = async (data: any, tenantId: string, academicYearId: string) => {
  const academicYear = await getAcademicYearRange(tenantId, academicYearId);
  const { staffMembers, date } = data;
  if (!Array.isArray(staffMembers) || !staffMembers.length) throw new Error("At least one staff member is required");
  const attendanceDate = new Date(date);
  if (Number.isNaN(attendanceDate.getTime())) throw new Error("A valid attendance date is required");
  attendanceDate.setHours(0, 0, 0, 0);
  if (attendanceDate.getTime() < new Date(academicYear.startDate).setHours(0, 0, 0, 0) ||
      attendanceDate.getTime() > new Date(academicYear.endDate).setHours(23, 59, 59, 999)) {
    throw new Error("Attendance date is outside the selected academic year");
  }

  const records = [];
  for (const member of staffMembers) {
    const staff = await prisma.staff.findFirst({
      where: { id: member.staffId, tenantId, isDeleted: false },
      select: { id: true },
    });
    if (!staff) throw new Error("A selected staff member does not belong to this institution");

    const existing = await prisma.staffAttendance.findFirst({
      where: { staffId: staff.id, date: attendanceDate, tenantId },
    });

    if (existing) {
      const updated = await prisma.staffAttendance.update({
        where: { id: existing.id },
        data: { status: member.status, checkInTime: member.checkInTime, checkOutTime: member.checkOutTime },
      });
      records.push(updated);
    } else {
      const created = await prisma.staffAttendance.create({
        data: {
          staffId: staff.id,
          tenantId,
          date: attendanceDate,
          status: member.status,
          checkInTime: member.checkInTime || null,
          checkOutTime: member.checkOutTime || null,
        },
      });
      records.push(created);
    }
  }

  return { message: "Attendance marked successfully", count: records.length };
};

export const getStaffAttendance = async (tenantId: string, academicYearId: string, filters?: {
  staffId?: string; date?: string; month?: number; year?: number;
}) => {
  const academicYear = await getAcademicYearRange(tenantId, academicYearId);
  const where: any = {
    tenantId,
    date: { gte: academicYear.startDate, lte: academicYear.endDate },
  };
  if (filters?.staffId) where.staffId = filters.staffId;
  if (filters?.date) {
    const d = new Date(filters.date);
    if (Number.isNaN(d.getTime())) throw new Error("A valid attendance date is required");
    d.setHours(0, 0, 0, 0);
    if (d.getTime() < new Date(academicYear.startDate).setHours(0, 0, 0, 0) ||
        d.getTime() > new Date(academicYear.endDate).setHours(23, 59, 59, 999)) return [];
    const next = new Date(d); next.setDate(next.getDate() + 1);
    where.date = { gte: d, lt: next };
  } else if (filters?.month && filters?.year) {
    const monthStart = new Date(filters.year, filters.month - 1, 1);
    const monthEnd = new Date(filters.year, filters.month, 0, 23, 59, 59, 999);
    const start = monthStart > academicYear.startDate ? monthStart : academicYear.startDate;
    const end = monthEnd < academicYear.endDate ? monthEnd : academicYear.endDate;
    if (start > end) return [];
    where.date = { gte: start, lte: end };
  }
  return prisma.staffAttendance.findMany({
    where,
    include: { staff: { select: { firstName: true, lastName: true, employeeId: true, departmentId: true } } },
    orderBy: { date: "desc" },
  });
};

export const getStaffAttendanceReport = async (tenantId: string, academicYearId: string, month: number, year: number) => {
  const academicYear = await getAcademicYearRange(tenantId, academicYearId);
  if (!Number.isInteger(month) || month < 1 || month > 12 || !Number.isInteger(year)) throw new Error("A valid attendance month and year are required");
  const monthStart = new Date(year, month - 1, 1);
  const monthEnd = new Date(year, month, 0, 23, 59, 59, 999);
  const start = monthStart > academicYear.startDate ? monthStart : academicYear.startDate;
  const end = monthEnd < academicYear.endDate ? monthEnd : academicYear.endDate;
  if (start > end) return [];
  return getAttendanceSummary(tenantId, month, year, start, end);
};
