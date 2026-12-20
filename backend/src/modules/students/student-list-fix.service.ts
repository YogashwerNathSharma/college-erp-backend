// SIMPLE STUDENT LIST WITH ACADEMIC YEAR + CLASS/SECTION SUPPORT
import prisma from "../../utils/prisma";

// Fast-path count cache for `?limit=1` count-only probes (e.g. AttendanceReportPage)
const countOnlyCache = new Map<string, { data: any; expiry: number }>();
const countOnlyInflight = new Map<string, Promise<any>>();
const COUNT_CACHE_MS = 30_000;

export const getStudentsSimple = async (
  tenantId: string,
  limit: number = 50,
  page: number = 1,
  academicYearId?: string,
  classId?: string,
  sectionId?: string,
  scopedSectionIds?: string[],
  extra?: { statuses?: string[]; search?: string; dateFrom?: string; dateTo?: string }
) => {
  try {
    // Fast-path: `?limit=1&page=1` with no extra filters is a count probe.
    // Avoids loading 1,489 enrollments, 5 lookup tables, and giant $in arrays twice!
    if (
      page === 1 &&
      limit === 1 &&
      !classId &&
      !sectionId &&
      !scopedSectionIds &&
      !extra?.statuses?.length &&
      !extra?.search &&
      !extra?.dateFrom &&
      !extra?.dateTo
    ) {
      const ck = `${tenantId}|${academicYearId || "all"}`;
      const hit = countOnlyCache.get(ck);
      if (hit && hit.expiry > Date.now()) return hit.data;

      let p = countOnlyInflight.get(ck);
      if (!p) {
        p = (async () => {
          const enrWhere: any = {
            tenantId,
            isDeleted: false,
            status: { in: ["active", "pending", "verified"] },
            ...(academicYearId ? { academicYearId } : {}),
          };
          const [total, sampleStudent] = await Promise.all([
            prisma.enrollment.count({ where: enrWhere }),
            prisma.student.findFirst({
              where: { tenantId, isDeleted: false, status: { in: ["active", "pending", "verified"] } },
              select: { id: true, firstName: true, lastName: true, fullName: true, admissionNo: true },
              orderBy: { firstName: "asc" },
            }),
          ]);
          const data = {
            students: sampleStudent ? [sampleStudent] : [],
            total,
            page: 1,
            limit: 1,
            totalPages: total,
          };
          countOnlyCache.set(ck, { data, expiry: Date.now() + COUNT_CACHE_MS });
          if (countOnlyCache.size > 500) countOnlyCache.clear();
          return data;
        })().finally(() => countOnlyInflight.delete(ck));
        countOnlyInflight.set(ck, p);
      }
      return p;
    }

    const skip = (page - 1) * limit;

    const studentWhere: any = {
      tenantId,
      isDeleted: false,
      status: { in: extra?.statuses?.length ? extra.statuses : ["active", "pending", "verified"] },
    };
    if (extra?.search) {
      const q = String(extra.search).trim();
      const tokens = q.split(/\s+/).filter(Boolean);
      const tokenFilter = (t: string) => ({
        OR: [
          { firstName: { contains: t, mode: "insensitive" } },
          { lastName: { contains: t, mode: "insensitive" } },
          { admissionNo: { contains: t, mode: "insensitive" } },
          { fatherName: { contains: t, mode: "insensitive" } },
          { fatherPhone: { contains: t, mode: "insensitive" } },
        ],
      });
      studentWhere.AND = tokens.map(tokenFilter);
    }
    if (extra?.dateFrom || extra?.dateTo) {
      studentWhere.admissionDate = {};
      if (extra.dateFrom) studentWhere.admissionDate.gte = new Date(extra.dateFrom);
      if (extra.dateTo) studentWhere.admissionDate.lte = new Date(new Date(extra.dateTo).getTime() + 86399999);
    }
    // Rejected students have inactive enrollments — do not hide them by enrollment status
    const anyEnrollment = !!extra?.statuses?.some((x) => x === "rejected" || x === "inactive");

    // Build flat enrollment filter (avoids MongoDB/Prisma slow relational `some` + 4-level nested joins).
    const enrollmentFilter: any = {
      tenantId,
      ...(anyEnrollment ? {} : { status: { in: ["active", "pending", "verified"] } }),
      isDeleted: false,
    };
    let hasEnrollmentFilter = false;

    if (academicYearId) {
      enrollmentFilter.academicYearId = academicYearId;
      hasEnrollmentFilter = true;
    }
    if (classId) {
      enrollmentFilter.classId = classId;
      hasEnrollmentFilter = true;
    }
    if (sectionId) {
      enrollmentFilter.sectionId = sectionId;
      hasEnrollmentFilter = true;
    }
    // Teacher scope: only students enrolled in the given section(s)
    if (scopedSectionIds) {
      enrollmentFilter.sectionId = { in: scopedSectionIds };
      hasEnrollmentFilter = true;
    }

    // Fetch enrollments + tiny lookup tables in parallel (single flat round-trip).
    const [enrollmentRows, classes, sections, academicYears, categories, religions] = await Promise.all([
      prisma.enrollment.findMany({
        where: enrollmentFilter,
        select: { id: true, studentId: true, rollNumber: true, classId: true, sectionId: true, academicYearId: true, createdAt: true },
        orderBy: { createdAt: "desc" },
      }),
      prisma.class.findMany({ where: { tenantId }, select: { id: true, name: true } }),
      prisma.section.findMany({ where: { tenantId }, select: { id: true, name: true } }),
      prisma.academicYear.findMany({ where: { tenantId }, select: { id: true, name: true } }),
      prisma.category.findMany({ where: { tenantId }, select: { id: true, name: true } }),
      prisma.religion.findMany({ where: { tenantId }, select: { id: true, name: true } }),
    ]);

    // Keep latest enrollment per studentId in memory (<1ms)
    const latestEnrollmentByStudent = new Map<string, any>();
    for (const enr of enrollmentRows) {
      if (!latestEnrollmentByStudent.has(enr.studentId)) {
        latestEnrollmentByStudent.set(enr.studentId, enr);
      }
    }

    if (hasEnrollmentFilter) {
      const enrolledIds = [...latestEnrollmentByStudent.keys()];
      if (enrolledIds.length === 0) {
        return { students: [], total: 0, page, limit, totalPages: 0 };
      }
      studentWhere.id = { in: enrolledIds };
    }

    const [students, total] = await Promise.all([
      prisma.student.findMany({
        where: studentWhere,
        select: {
          id: true,
          firstName: true,
          lastName: true,
          fullName: true,
          admissionNo: true,
          srNo: true,
          rollNumber: true,
          gender: true,
          dob: true,
          categoryId: true,
          religionId: true,
          status: true,
          phone: true,
          email: true,
          fatherName: true,
          fatherPhone: true,
          motherName: true,
          photoUrl: true,
          bloodGroup: true,
          admissionDate: true,
          createdAt: true,
        },
        orderBy: { firstName: "asc" },
        skip,
        take: limit,
      }),
      // When fetching all matching rows on page 1 (e.g. limit=2000 for 1489 students), skip redundant count() query.
      page === 1 && limit >= 1000 ? Promise.resolve(-1) : prisma.student.count({ where: studentWhere }),
    ]);

    const classMap = new Map(classes.map((c: any) => [c.id, { id: c.id, name: c.name }]));
    const sectionMap = new Map(sections.map((s: any) => [s.id, { id: s.id, name: s.name }]));
    const yearMap = new Map(academicYears.map((y: any) => [y.id, { id: y.id, name: y.name }]));
    const categoryMap = new Map(categories.map((c: any) => [c.id, c.name]));
    const religionMap = new Map(religions.map((r: any) => [r.id, r.name]));

    const studentsResolved = students.map((s: any) => {
      const enr = latestEnrollmentByStudent.get(s.id);
      return {
        ...s,
        enrollments: enr
          ? [
              {
                id: enr.id,
                rollNumber: enr.rollNumber,
                class: enr.classId ? classMap.get(enr.classId) || null : null,
                section: enr.sectionId ? sectionMap.get(enr.sectionId) || null : null,
                academicYear: enr.academicYearId ? yearMap.get(enr.academicYearId) || null : null,
              },
            ]
          : [],
        category: s.categoryId ? categoryMap.get(s.categoryId) || null : null,
        religion: s.religionId ? religionMap.get(s.religionId) || null : null,
      };
    });

    const finalTotal = total >= 0 ? total : (studentsResolved.length < limit ? studentsResolved.length : await prisma.student.count({ where: studentWhere }));

    return {
      students: studentsResolved,
      total: finalTotal,
      page,
      limit,
      totalPages: Math.ceil(finalTotal / limit),
    };
  } catch (error: any) {
    console.error("❌ getStudentsSimple error:", error.message);
    throw error;
  }
};
