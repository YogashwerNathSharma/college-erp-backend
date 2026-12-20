// SIMPLE STUDENT LIST WITH ACADEMIC YEAR + CLASS/SECTION SUPPORT
import prisma from "../../utils/prisma";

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
    const skip = (page - 1) * limit;

    const where: any = {
      tenantId,
      isDeleted: false,
      status: { in: extra?.statuses?.length ? extra.statuses : ["active", "pending", "verified"] },
    };
    if (extra?.search) {
      const q = String(extra.search).trim();
      // Support a full-name search like "Aashvi Vashishtha" — firstName and
      // lastName are separate DB fields, so a single-field "contains" on the
      // whole two-word string never matches anything. Split into tokens and
      // require EACH token to match some field, so "Aashvi Vashishtha" needs
      // one field containing "Aashvi" AND one containing "Vashishtha" —
      // which correctly matches first+last name together.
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
      where.AND = tokens.map(tokenFilter);
    }
    if (extra?.dateFrom || extra?.dateTo) {
      where.admissionDate = {};
      if (extra.dateFrom) where.admissionDate.gte = new Date(extra.dateFrom);
      if (extra.dateTo) where.admissionDate.lte = new Date(new Date(extra.dateTo).getTime() + 86399999);
    }
    // Rejected students have inactive enrollments — do not hide them by enrollment status
    const anyEnrollment = !!extra?.statuses?.some((x) => x === "rejected" || x === "inactive");

    // Build enrollment filter if any enrollment-related filter is provided
    const enrollmentFilter: any = {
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

    if (hasEnrollmentFilter) {
      where.enrollments = { some: enrollmentFilter };
    }

    const students = await prisma.student.findMany({
      where,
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
        enrollments: {
          where: {
            ...(anyEnrollment ? {} : { status: { in: ["active", "pending", "verified"] } }),
            isDeleted: false,
            ...(academicYearId ? { academicYearId } : {}),
          },
          select: {
            id: true,
            rollNumber: true,
            class: { select: { id: true, name: true } },
            section: { select: { id: true, name: true } },
            academicYear: { select: { id: true, name: true } },
          },
          orderBy: { createdAt: "desc" },
          take: 1,
        },
      },
      orderBy: { firstName: "asc" },
      skip,
      take: limit,
    });

    const total = await prisma.student.count({ where });

    // Resolve categoryId/religionId (raw lookup FKs) to readable names.
    const categoryIds = [...new Set(students.map((s: any) => s.categoryId).filter(Boolean))];
    const religionIds = [...new Set(students.map((s: any) => s.religionId).filter(Boolean))];
    const [categories, religions] = await Promise.all([
      categoryIds.length ? prisma.category.findMany({ where: { id: { in: categoryIds }, tenantId }, select: { id: true, name: true } }) : [],
      religionIds.length ? prisma.religion.findMany({ where: { id: { in: religionIds }, tenantId }, select: { id: true, name: true } }) : [],
    ]);
    const categoryMap = new Map(categories.map((c: any) => [c.id, c.name]));
    const religionMap = new Map(religions.map((r: any) => [r.id, r.name]));
    const studentsResolved = students.map((s: any) => ({
      ...s,
      category: s.categoryId ? categoryMap.get(s.categoryId) || null : null,
      religion: s.religionId ? religionMap.get(s.religionId) || null : null,
    }));

    return {
      students: studentsResolved,
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit),
    };
  } catch (error: any) {
    console.error("❌ getStudentsSimple error:", error.message);
    throw error;
  }
};
