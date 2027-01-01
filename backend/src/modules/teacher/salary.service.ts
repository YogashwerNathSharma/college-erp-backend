

import prisma from "../../utils/prisma";
import { getPagination, buildPaginationMeta } from "../../utils/pagination";

//////////////////////////////////////////////////////
// CREATE SALARY RECORD
//////////////////////////////////////////////////////
export const createSalary = async (data: any, tenantId: string) => {
  // Validate teacher
  const teacher = await prisma.teacher.findFirst({
    where: { id: data.teacherId, tenantId, isDeleted: false, ...(data.academicYearId ? { academicYearId: data.academicYearId } : {}) },
  });

  if (!teacher) {
    throw new Error("Teacher not found");
  }

  // Check duplicate for same month/year
  const existing = await prisma.teacherSalary.findFirst({
    where: {
      teacherId: data.teacherId,
      month: data.month,
      year: data.year,
      tenantId,
      isDeleted: false,
      ...(data.academicYearId ? { academicYearId: data.academicYearId } : {}),
    },
  });

  if (existing) {
    throw new Error("Salary already exists for this month");
  }

  // Calculate totals
  const allowances = data.allowances || [];
  const deductions = data.deductions || [];

  const totalAllowances = allowances.reduce(
    (sum: number, item: any) => sum + (item.amount || 0),
    0
  );
  const totalDeductions = deductions.reduce(
    (sum: number, item: any) => sum + (item.amount || 0),
    0
  );
  const netSalary = data.basicSalary + totalAllowances - totalDeductions;

  const salary = await prisma.teacherSalary.create({
    data: {
      teacherId: data.teacherId,
      month: data.month,
      year: data.year,
      basicSalary: data.basicSalary,
      allowances,
      deductions,
      totalAllowances,
      totalDeductions,
      netSalary,
      tenantId,
      academicYearId: data.academicYearId,
    },
  });

  return salary;
};

//////////////////////////////////////////////////////
// GET SALARIES (with month/year filter)
//////////////////////////////////////////////////////
export const getSalaries = async (query: any, tenantId: string) => {
  const { skip, limit, page } = getPagination(query);

  const whereClause: any = {
    tenantId,
    isDeleted: false,
  };

  if (query.academicYearId) whereClause.academicYearId = query.academicYearId;
  if (query.teacherId) whereClause.teacherId = query.teacherId;
  if (query.month) whereClause.month = parseInt(query.month);
  if (query.year) whereClause.year = parseInt(query.year);
  if (query.status) whereClause.status = query.status;

  const [salaries, total] = await Promise.all([
    prisma.teacherSalary.findMany({
      where: whereClause,
      include: {
        teacher: { select: { id: true, name: true, email: true, phone: true } },
      },
      orderBy: { createdAt: "desc" },
      skip,
      take: limit,
    }),
    prisma.teacherSalary.count({ where: whereClause }),
  ]);

  return {
    data: salaries,
    meta: buildPaginationMeta(total, page, limit),
  };
};

//////////////////////////////////////////////////////
// GET PAYSLIP
//////////////////////////////////////////////////////
export const getPayslip = async (
  teacherId: string,
  month: number,
  year: number,
  tenantId: string,
  academicYearId?: string
) => {
  const salary = await prisma.teacherSalary.findFirst({
    where: {
      teacherId,
      month,
      year,
      tenantId,
      isDeleted: false,
      ...(academicYearId ? { academicYearId } : {}),
    },
    include: {
      teacher: { select: { id: true, name: true, email: true, phone: true } },
    },
  });

  if (!salary) {
    throw new Error("Salary record not found");
  }

  return salary;
};

//////////////////////////////////////////////////////
// UPDATE SALARY
//////////////////////////////////////////////////////
export const updateSalary = async (id: string, data: any, tenantId: string, academicYearId?: string) => {
  const existing = await prisma.teacherSalary.findFirst({
    where: { id, tenantId, isDeleted: false, ...(academicYearId ? { academicYearId } : {}) },
  });

  if (!existing) {
    throw new Error("Salary record not found");
  }

  const allowances = data.allowances || existing.allowances;
  const deductions = data.deductions || existing.deductions;
  const basicSalary = data.basicSalary || existing.basicSalary;

  const totalAllowances = (allowances as any[]).reduce(
    (sum: number, item: any) => sum + (item.amount || 0),
    0
  );
  const totalDeductions = (deductions as any[]).reduce(
    (sum: number, item: any) => sum + (item.amount || 0),
    0
  );
  const netSalary = basicSalary + totalAllowances - totalDeductions;

  const updated = await prisma.teacherSalary.update({
    where: { id, tenantId },
    data: {
      basicSalary,
      allowances,
      deductions,
      totalAllowances,
      totalDeductions,
      netSalary,
      status: data.status || existing.status,
      paidAt: data.status === "PAID" ? new Date() : existing.paidAt,
    },
  });

  return updated;
};

//////////////////////////////////////////////////////
// BANK TRANSFER (NEFT/RTGS) FORMAT — for crediting
// teacher salaries directly into their bank accounts.
// Returns one row per teacher who has a salary record
// for the given month/year and has bank details on file.
//////////////////////////////////////////////////////
export const getBankTransferFormat = async (
  month: number,
  year: number,
  tenantId: string,
  academicYearId?: string
) => {
  const salaries = await prisma.teacherSalary.findMany({
    where: {
      month,
      year,
      tenantId,
      isDeleted: false,
      ...(academicYearId ? { academicYearId } : {}),
    },
    include: {
      teacher: {
        select: {
          name: true,
          employeeId: true,
          address: true,
          bankAccountNumber: true,
          bankIFSC: true,
          bankName: true,
        },
      },
    },
    orderBy: { teacher: { name: "asc" } },
  });

  const monthAbbr = ["JAN", "FEB", "MAR", "APR", "MAY", "JUN", "JUL", "AUG", "SEP", "OCT", "NOV", "DEC"][month - 1] || "";

  const rows = salaries.map((s) => ({
    teacherName: s.teacher?.name || "",
    employeeId: s.teacher?.employeeId || "",
    amount: s.netSalary,
    tranParticulars: `${monthAbbr}.SALARY`,
    ifscCode: s.teacher?.bankIFSC || "",
    beneficiaryAccount: s.teacher?.bankAccountNumber || "",
    beneficiaryName: s.teacher?.name || "",
    address: s.teacher?.address || "",
    bankName: s.teacher?.bankName || "",
    missingBankDetails: !s.teacher?.bankAccountNumber || !s.teacher?.bankIFSC,
  }));

  return {
    month,
    year,
    monthAbbr,
    rows,
    totalAmount: rows.reduce((sum, r) => sum + (r.amount || 0), 0),
    incompleteCount: rows.filter((r) => r.missingBankDetails).length,
  };
};

