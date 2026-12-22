// ══════════════════════════════════════════════════════════════════════════════
// STUDENT SEARCH SERVICE — Advanced Search & Saved Filters
// ══════════════════════════════════════════════════════════════════════════════

import prisma from "../../utils/prisma";
import { StudentAdvancedSearch, SavedFilterInput } from "./student.types";
import { DEFAULT_PAGE_SIZE, MAX_PAGE_SIZE } from "./student.constants";

// ============================================
// ADVANCED SEARCH (Multi-field)
// ============================================
export const advancedSearch = async (tenantId: string, filters: StudentAdvancedSearch) => {
  const {
    admissionNo,
    rollNo,
    name,
    fatherName,
    motherName,
    mobile,
    aadhaar,
    classId,
    sectionId,
    academicYearId,
    houseId,
    category,
    religion,
    transport,
    hostel,
    status,
    gender,
    bloodGroup,
    admissionDateFrom,
    admissionDateTo,
    dobFrom,
    dobTo,
    page = 1,
    limit = DEFAULT_PAGE_SIZE,
    sortBy = "createdAt",
    sortDir = "desc",
  } = filters;

  const pageSize = Math.min(limit, MAX_PAGE_SIZE);

  // Build the where clause dynamically
  const where: Record<string, unknown> = {
    tenantId,
    isDeleted: false,
  };

  // Direct field filters
  if (admissionNo) {
    where.admissionNo = { contains: admissionNo, mode: "insensitive" };
  }

  if (rollNo) {
    where.rollNumber = { contains: rollNo, mode: "insensitive" };
  }

  if (name) {
    where.OR = [
      { firstName: { contains: name, mode: "insensitive" } },
      { lastName: { contains: name, mode: "insensitive" } },
      { fullName: { contains: name, mode: "insensitive" } },
    ];
  }

  if (fatherName) {
    where.fatherName = { contains: fatherName, mode: "insensitive" };
  }

  if (motherName) {
    where.motherName = { contains: motherName, mode: "insensitive" };
  }

  if (mobile) {
    const mobileOR = [
      { phone: { contains: mobile } },
      { fatherPhone: { contains: mobile } },
      { motherPhone: { contains: mobile } },
      { guardianPhone: { contains: mobile } },
    ];
    if (where.OR) {
      where.AND = [...((where.AND as unknown[]) || []), { OR: where.OR }, { OR: mobileOR }];
      delete where.OR;
    } else {
      where.OR = mobileOR;
    }
  }

  if (aadhaar) {
    where.aadharNo = { contains: aadhaar };
  }

  if (status) {
    where.status = status;
  }

  if (gender) {
    // DB stores normalized enum: MALE / FEMALE / OTHER
    const g = gender.toUpperCase();
    if (g === "MALE" || g === "M") where.gender = "MALE";
    else if (g === "FEMALE" || g === "F") where.gender = "FEMALE";
    else where.gender = "OTHER";
  }

  if (bloodGroup) {
    where.bloodGroup = bloodGroup;
  }

  if (category) {
    where.category = category;
  }

  if (religion) {
    where.religion = { contains: religion, mode: "insensitive" };
  }

  if (houseId) {
    where.houseId = houseId;
  }

  // Date range filters
  if (admissionDateFrom || admissionDateTo) {
    const dateFilter: Record<string, Date> = {};
    if (admissionDateFrom) dateFilter.gte = new Date(admissionDateFrom);
    if (admissionDateTo) dateFilter.lte = new Date(admissionDateTo);
    where.admissionDate = dateFilter;
  }

  if (dobFrom || dobTo) {
    const dobFilter: Record<string, Date> = {};
    if (dobFrom) dobFilter.gte = new Date(dobFrom);
    if (dobTo) dobFilter.lte = new Date(dobTo);
    where.dob = dobFilter;
  }

  // Enrollment-based filters (class, section, academic year)
  const enrollmentFilter: Record<string, string> = {};
  if (classId) enrollmentFilter.classId = classId;
  if (sectionId) enrollmentFilter.sectionId = sectionId;
  if (academicYearId) enrollmentFilter.academicYearId = academicYearId;

  if (Object.keys(enrollmentFilter).length > 0) {
    where.enrollments = {
      some: {
        ...enrollmentFilter,
        status: "active",
        isDeleted: false,
      },
    };
  }

  // Transport filter
  if (transport === true) {
    const transportStudentIds = await getTransportStudentIds(tenantId);
    where.id = { in: transportStudentIds };
  }

  // Hostel filter
  if (hostel === true) {
    const hostelStudentIds = await getHostelStudentIds(tenantId);
    const existingIdFilter = where.id as { in?: string[] } | undefined;
    if (existingIdFilter?.in) {
      // Intersection of transport and hostel students
      where.id = { in: existingIdFilter.in.filter((id) => hostelStudentIds.includes(id)) };
    } else {
      where.id = { in: hostelStudentIds };
    }
  }

  // Build sort — only allow safe sort fields
  const allowedSortFields = ["firstName", "lastName", "admissionNo", "rollNumber", "createdAt", "admissionDate", "dob", "status"] as const;
  type SortField = typeof allowedSortFields[number];
  const safeSortBy: SortField = (allowedSortFields as readonly string[]).includes(sortBy) ? sortBy as SortField : "createdAt";
  const safeDir = sortDir === "asc" ? "asc" : "desc";
  const orderBy: Record<string, string> = { [safeSortBy]: safeDir };

  // Execute query
  const [students, total] = await Promise.all([
    prisma.student.findMany({
      where,
      include: {
        enrollments: {
          where: {
            status: "active",
            isDeleted: false,
            ...(academicYearId ? { academicYearId } : {}),
          },
          include: {
            class: { select: { id: true, name: true } },
            section: { select: { id: true, name: true } },
            academicYear: { select: { id: true, name: true } },
          },
          orderBy: { createdAt: "desc" },
          take: 1,
        },
      },
      orderBy,
      skip: (page - 1) * pageSize,
      take: pageSize,
    }),
    prisma.student.count({ where }),
  ]);

  return {
    students,
    total,
    page,
    limit: pageSize,
    totalPages: Math.ceil(total / pageSize),
    appliedFilters: Object.keys(filters).filter(
      (k) => filters[k as keyof StudentAdvancedSearch] !== undefined && k !== "page" && k !== "limit"
    ).length,
  };
};

// ============================================
// QUICK SEARCH (Top Navbar UnifiedSearch)
// Works across name, fatherName, admissionNo/SR No, phone & email
// Strictly tenantId scoped; prefers active academicYear enrollment
// ============================================
export const quickSearchStudents = async (
  tenantId: string,
  query: string,
  academicYearId?: string,
  limit = 10
) => {
  const q = String(query || "").trim();
  if (q.length < 2) return [];

  const safeLimit = Math.min(Math.max(1, Number(limit) || 10), 25);

  const students = await prisma.student.findMany({
    where: {
      tenantId,
      isDeleted: false,
      OR: [
        { firstName: { contains: q, mode: "insensitive" } },
        { lastName: { contains: q, mode: "insensitive" } },
        { fullName: { contains: q, mode: "insensitive" } },
        { admissionNo: { contains: q, mode: "insensitive" } },
        { fatherName: { contains: q, mode: "insensitive" } },
        { phone: { contains: q } },
        { fatherPhone: { contains: q } },
        { email: { contains: q, mode: "insensitive" } },
      ],
    },
    select: {
      id: true,
      firstName: true,
      lastName: true,
      fullName: true,
      admissionNo: true,
      fatherName: true,
      phone: true,
      fatherPhone: true,
      enrollments: {
        where: { isDeleted: false },
        select: {
          id: true,
          academicYearId: true,
          status: true,
          class: { select: { name: true } },
          section: { select: { name: true } },
        },
        orderBy: { createdAt: "desc" },
        take: 5,
      },
    },
    orderBy: [{ firstName: "asc" }, { lastName: "asc" }],
    take: safeLimit,
  });

  return students.map((s) => {
    const enr =
      (academicYearId && s.enrollments.find((e) => e.academicYearId === academicYearId && e.status === "active")) ||
      s.enrollments.find((e) => e.status === "active") ||
      s.enrollments[0] ||
      null;

    return {
      enrollmentId: enr?.id || "",
      studentId: s.id,
      name: s.fullName || `${s.firstName || ""} ${s.lastName || ""}`.trim() || "Unknown",
      admissionNo: s.admissionNo || "",
      fatherName: s.fatherName || "",
      phone: s.phone || s.fatherPhone || "",
      className: enr?.class?.name || "",
      sectionName: enr?.section?.name || "",
    };
  });
};

// ============================================
// SCAN DUPLICATES (Full tenant DB scan)
// Groups students sharing non-empty Aadhaar, Phone, or Email
// ============================================
const normalizeDupValue = (raw: string | null | undefined, field: "aadhaar" | "phone" | "email" | "admissionNo") => {
  const val = String(raw || "").trim();
  if (!val) return "";
  const lower = val.toLowerCase();
  if (["-", "--", "n/a", "na", "none", "null", "nil", "0", "0000000000", "000000000000"].includes(lower)) return "";
  if (field === "email") return lower;
  if (field === "phone") {
    const digits = val.replace(/\D/g, "");
    if (digits.length < 7) return "";
    return digits.length > 10 ? digits.slice(-10) : digits;
  }
  if (field === "aadhaar") {
    const digits = val.replace(/\D/g, "");
    return digits.length >= 8 ? digits : "";
  }
  return lower;
};

export const scanDuplicateStudents = async (tenantId: string) => {
  const students = await prisma.student.findMany({
    where: { tenantId, isDeleted: false },
    select: {
      id: true,
      firstName: true,
      lastName: true,
      fullName: true,
      admissionNo: true,
      phone: true,
      fatherPhone: true,
      email: true,
      aadharNo: true,
      fatherName: true,
      status: true,
      createdAt: true,
      enrollments: {
        where: { isDeleted: false },
        select: {
          status: true,
          class: { select: { name: true } },
          section: { select: { name: true } },
        },
        orderBy: { createdAt: "desc" },
        take: 1,
      },
    },
    orderBy: { createdAt: "asc" },
  });

  const groups: Array<{ field: string; value: string; students: typeof students }> = [];

  const groupByField = (
    field: "aadhaar" | "phone" | "email",
    label: string,
    extract: (s: (typeof students)[number]) => string | null | undefined
  ) => {
    const map = new Map<string, { display: string; rows: typeof students }>();
    for (const s of students) {
      const raw = extract(s);
      const norm = normalizeDupValue(raw, field);
      if (!norm) continue;
      const bucket = map.get(norm) || { display: String(raw).trim(), rows: [] };
      bucket.rows.push(s);
      map.set(norm, bucket);
    }
    for (const [, bucket] of map.entries()) {
      if (bucket.rows.length > 1) {
        groups.push({
          field: label,
          value: bucket.display,
          students: bucket.rows,
        });
      }
    }
  };

  groupByField("aadhaar", "Aadhaar", (s) => s.aadharNo);
  groupByField("phone", "Phone", (s) => s.phone);
  groupByField("email", "Email", (s) => s.email);

  // Also detect duplicate Admission No if any
  const admMap = new Map<string, { display: string; rows: typeof students }>();
  for (const s of students) {
    const norm = normalizeDupValue(s.admissionNo, "admissionNo");
    if (!norm) continue;
    const bucket = admMap.get(norm) || { display: String(s.admissionNo).trim(), rows: [] };
    bucket.rows.push(s);
    admMap.set(norm, bucket);
  }
  for (const [, bucket] of admMap.entries()) {
    if (bucket.rows.length > 1) {
      groups.push({
        field: "Admission No",
        value: bucket.display,
        students: bucket.rows,
      });
    }
  }

  return groups;
};

// ============================================
// MANUAL CHECK DUPLICATES (returns full list for DuplicateManager UI)
// ============================================
export const manualCheckDuplicates = async (
  tenantId: string,
  params: { aadharNo?: string; phone?: string; email?: string; admissionNo?: string }
) => {
  const orConditions: any[] = [];
  if (params.aadharNo?.trim()) {
    orConditions.push({ aadharNo: { contains: params.aadharNo.trim() } });
  }
  if (params.phone?.trim()) {
    const p = params.phone.trim();
    orConditions.push(
      { phone: { contains: p } },
      { fatherPhone: { contains: p } },
      { motherPhone: { contains: p } }
    );
  }
  if (params.email?.trim()) {
    orConditions.push({ email: { contains: params.email.trim(), mode: "insensitive" } });
  }
  if (params.admissionNo?.trim()) {
    orConditions.push({ admissionNo: { contains: params.admissionNo.trim(), mode: "insensitive" } });
  }
  if (orConditions.length === 0) return [];

  return prisma.student.findMany({
    where: {
      tenantId,
      isDeleted: false,
      OR: orConditions,
    },
    select: {
      id: true,
      firstName: true,
      lastName: true,
      fullName: true,
      admissionNo: true,
      phone: true,
      email: true,
      aadharNo: true,
      fatherName: true,
      status: true,
      createdAt: true,
      enrollments: {
        where: { isDeleted: false },
        select: {
          status: true,
          class: { select: { name: true } },
          section: { select: { name: true } },
        },
        orderBy: { createdAt: "desc" },
        take: 1,
      },
    },
    orderBy: { createdAt: "desc" },
    take: 50,
  });
};

// ============================================
// CHECK DUPLICATE (pre-admission check)
// ============================================
export const checkDuplicate = async (
  tenantId: string,
  params: { aadharNo?: string; phone?: string; email?: string; admissionNo?: string }
) => {
  const { aadharNo, phone, email, admissionNo } = params;
  const duplicates: Array<{ field: string; student: unknown }> = [];

  if (aadharNo) {
    const found = await prisma.student.findFirst({
      where: { tenantId, aadharNo, isDeleted: false },
      select: { id: true, fullName: true, admissionNo: true, status: true },
    });
    if (found) duplicates.push({ field: "aadharNo", student: found });
  }

  if (phone) {
    const found = await prisma.student.findFirst({
      where: { tenantId, phone, isDeleted: false },
      select: { id: true, fullName: true, admissionNo: true, status: true },
    });
    if (found) duplicates.push({ field: "phone", student: found });
  }

  if (email) {
    const found = await prisma.student.findFirst({
      where: { tenantId, email, isDeleted: false },
      select: { id: true, fullName: true, admissionNo: true, status: true },
    });
    if (found) duplicates.push({ field: "email", student: found });
  }

  if (admissionNo) {
    const found = await prisma.student.findFirst({
      where: { tenantId, admissionNo },
      select: { id: true, fullName: true, admissionNo: true, status: true },
    });
    if (found) duplicates.push({ field: "admissionNo", student: found });
  }

  return {
    hasDuplicates: duplicates.length > 0,
    duplicates,
  };
};

// ============================================
// SAVED FILTERS
// ============================================
export const getSavedFilters = async (tenantId: string, userId: string) => {
  return prisma.studentSavedFilter.findMany({
    where: {
      tenantId,
      isDeleted: false,
      OR: [{ userId }, { isShared: true }],
    },
    orderBy: [{ isDefault: "desc" }, { sortOrder: "asc" }, { createdAt: "desc" }],
  });
};

export const createSavedFilter = async (
  tenantId: string,
  userId: string,
  input: SavedFilterInput
) => {
  // If this is set as default, unset other defaults
  if (input.isDefault) {
    await prisma.studentSavedFilter.updateMany({
      where: { tenantId, userId, isDefault: true },
      data: { isDefault: false },
    });
  }

  return prisma.studentSavedFilter.create({
    data: {
      tenantId,
      userId,
      name: input.name,
      description: input.description || null,
      filters: input.filters,
      isDefault: input.isDefault || false,
      isShared: input.isShared || false,
    },
  });
};

export const updateSavedFilter = async (
  id: string,
  tenantId: string,
  userId: string,
  input: Partial<SavedFilterInput>
) => {
  const filter = await prisma.studentSavedFilter.findFirst({
    where: { id, tenantId, userId },
  });

  if (!filter) throw new Error("Filter not found or access denied");

  if (input.isDefault) {
    await prisma.studentSavedFilter.updateMany({
      where: { tenantId, userId, isDefault: true, id: { not: id } },
      data: { isDefault: false },
    });
  }

  return prisma.studentSavedFilter.update({
    where: { id, tenantId },
    data: {
      ...(input.name && { name: input.name }),
      ...(input.description !== undefined && { description: input.description }),
      ...(input.filters && { filters: input.filters }),
      ...(input.isDefault !== undefined && { isDefault: input.isDefault }),
      ...(input.isShared !== undefined && { isShared: input.isShared }),
    },
  });
};

export const deleteSavedFilter = async (id: string, tenantId: string, userId: string) => {
  const filter = await prisma.studentSavedFilter.findFirst({
    where: { id, tenantId, userId, isDeleted: false },
  });

  if (!filter) throw new Error("Filter not found or access denied");

  // Soft delete -> Recycle Bin
  await prisma.studentSavedFilter.update({
    where: { id, tenantId },
    data: { isDeleted: true, deletedAt: new Date() },
  });
  return { success: true, message: "Filter moved to Recycle Bin" };
};

// Recycle Bin: deleted saved filters for this user
export const getDeletedSavedFilters = async (tenantId: string, userId: string) => {
  return prisma.studentSavedFilter.findMany({
    where: { tenantId, userId, isDeleted: true },
    orderBy: { deletedAt: "desc" },
  });
};

// Toggle/set default saved filter
export const toggleDefaultSavedFilter = async (id: string, tenantId: string, userId: string) => {
  const filter = await prisma.studentSavedFilter.findFirst({
    where: { id, tenantId, userId, isDeleted: false },
  });
  if (!filter) throw new Error("Filter not found or access denied");

  const nextDefault = !filter.isDefault;
  if (nextDefault) {
    await prisma.studentSavedFilter.updateMany({
      where: { tenantId, userId, isDefault: true, id: { not: id } },
      data: { isDefault: false },
    });
  }
  return prisma.studentSavedFilter.update({
    where: { id, tenantId },
    data: { isDefault: nextDefault },
  });
};

// Restore a saved filter from Recycle Bin
export const restoreSavedFilter = async (id: string, tenantId: string, userId: string) => {
  const filter = await prisma.studentSavedFilter.findFirst({
    where: { id, tenantId, userId, isDeleted: true },
  });
  if (!filter) throw new Error("Deleted filter not found");

  await prisma.studentSavedFilter.update({
    where: { id, tenantId },
    data: { isDeleted: false, deletedAt: null },
  });
  return { success: true, message: "Filter restored" };
};

// ============================================
// HELPER: Get transport student IDs
// ============================================
async function getTransportStudentIds(tenantId: string): Promise<string[]> {
  try {
    const assignments = await prisma.transportAssignment.findMany({
      where: { tenantId, status: "ACTIVE" },
      select: { studentId: true },
    });
    return assignments.map((a) => a.studentId).filter((id): id is string => Boolean(id));
  } catch {
    return [];
  }
}

// ============================================
// HELPER: Get hostel student IDs
// ============================================
async function getHostelStudentIds(tenantId: string): Promise<string[]> {
  try {
    const allocations = await prisma.hostelAllocation.findMany({
      where: { tenantId, status: "ACTIVE", isActive: true },
      select: { studentId: true },
    });
    return allocations.map((a) => a.studentId).filter((id): id is string => Boolean(id));
  } catch {
    return [];
  }
}
