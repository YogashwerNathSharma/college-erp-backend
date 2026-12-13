import prisma from "../../utils/prisma";

//////////////////////////////////////////////////////
// TEACHER REPORTS — every report here is built only from data the ERP
// really stores (Teacher, Department, Designation, Section.classTeacherId,
// TeacherSubject, TeacherClass, Timetable, Leave, TeacherSalary,
// TeacherPerformance). Reports with no backing data were removed.
//////////////////////////////////////////////////////

const genderLabel = (g?: string | null) =>
  g === "MALE" ? "Male" : g === "FEMALE" ? "Female" : g === "OTHER" ? "Other" : "";

const lookupMaps = async (tenantId: string) => {
  const [depts, desigs] = await Promise.all([
    prisma.department.findMany({ where: { tenantId }, select: { id: true, name: true } }),
    prisma.designation.findMany({ where: { tenantId }, select: { id: true, name: true } }),
  ]);
  return {
    dept: new Map(depts.map((d) => [d.id, d.name])),
    desig: new Map(desigs.map((d) => [d.id, d.name])),
  };
};

//////////////////////////////////////////////////////
// TEACHER LIST (active + inactive) with names resolved
//////////////////////////////////////////////////////
export const getTeacherListReport = async (tenantId: string, academicYearId?: string) => {
  const [teachers, maps] = await Promise.all([
    prisma.teacher.findMany({
      where: { tenantId, isDeleted: false },
      include: {
        subjects: {
          where: { isDeleted: false },
          include: { subject: { select: { name: true } }, class: { select: { name: true } } },
        },
        classes: {
          where: { isDeleted: false },
          include: { class: { select: { name: true } } },
        },
      },
      orderBy: { name: "asc" },
    }),
    lookupMaps(tenantId),
  ]);

  const ids = teachers.map((t) => t.id);
  const ctSections = ids.length
    ? await prisma.section.findMany({
        where: { tenantId, classTeacherId: { in: ids }, ...(academicYearId ? { academicYearId } : {}) },
        select: { name: true, classTeacherId: true, class: { select: { name: true } } },
      })
    : [];
  const ctMap = new Map<string, string[]>();
  for (const s of ctSections) {
    if (!s.classTeacherId) continue;
    const arr = ctMap.get(s.classTeacherId) || [];
    arr.push([s.class?.name, s.name].filter(Boolean).join(" - "));
    ctMap.set(s.classTeacherId, arr);
  }

  return teachers.map((t) => ({
    id: t.id,
    employeeId: t.employeeId || "",
    name: t.name || `${t.firstName || ""} ${t.lastName || ""}`.trim(),
    email: t.email || "",
    phone: t.phone || "",
    gender: genderLabel(t.gender as any),
    dob: t.dob || null,
    department: (t.departmentId && maps.dept.get(t.departmentId)) || "",
    designation: (t.designationId && maps.desig.get(t.designationId)) || "",
    // Old records have no isActive field = active
    status: t.isActive === false ? "inactive" : "active",
    deactivatedAt: t.deactivatedAt || null,
    subjects: Array.from(new Set(t.subjects.map((s) => s.subject?.name).filter(Boolean))).join(", "),
    // Assigned classes = class list + classes of subject assignments + class-teacher sections
    classes: Array.from(new Set([
      ...t.classes.map((c) => c.class?.name),
      ...t.subjects.map((s: any) => s.class?.name),
      ...(ctSections.filter((x) => x.classTeacherId === t.id).map((x) => x.class?.name)),
    ].filter(Boolean))).join(", "),
    classTeacherOf: (ctMap.get(t.id) || []).join(", "),
    createdAt: t.createdAt,
  }));
};

//////////////////////////////////////////////////////
// LEAVE REPORT (teacher leaves only, date-overlap filter)
//////////////////////////////////////////////////////
export const getLeaveReport = async (
  tenantId: string,
  opts: { fromDate?: string; toDate?: string; status?: string; teacherId?: string } = {}
) => {
  const where: any = { tenantId, isDeleted: false, teacherId: { not: null } };
  if (opts.teacherId) where.teacherId = opts.teacherId;
  if (opts.status && ["PENDING", "APPROVED", "REJECTED", "CANCELLED"].includes(opts.status)) {
    where.status = opts.status;
  }
  // A leave belongs to the period if it overlaps it
  if (opts.fromDate) where.endDate = { gte: new Date(opts.fromDate) };
  if (opts.toDate) {
    const to = new Date(opts.toDate);
    to.setHours(23, 59, 59, 999);
    where.startDate = { lte: to };
  }

  const leaves = await prisma.leave.findMany({
    where,
    include: { teacher: { select: { id: true, name: true, employeeId: true } } },
    orderBy: { startDate: "desc" },
  });

  return leaves
    .filter((l) => l.teacher)
    .map((l) => {
      const days =
        l.days ??
        Math.max(1, Math.round((new Date(l.endDate).getTime() - new Date(l.startDate).getTime()) / 86400000) + 1);
      return {
        id: l.id,
        teacherId: l.teacher!.id,
        teacherName: l.teacher!.name,
        employeeId: l.teacher!.employeeId || "",
        leaveType: l.leaveType || "",
        startDate: l.startDate,
        endDate: l.endDate,
        days,
        status: l.status,
        reason: l.reason || "",
        remarks: l.remarks || "",
        appliedOn: l.createdAt,
      };
    });
};

//////////////////////////////////////////////////////
// SALARY REPORT
//////////////////////////////////////////////////////
export const getSalaryReport = async (tenantId: string, month?: number, year?: number) => {
  const where: any = { tenantId, isDeleted: false };
  if (month) where.month = month;
  if (year) where.year = year;

  const rows = await prisma.teacherSalary.findMany({
    where,
    include: { teacher: { select: { id: true, name: true, employeeId: true } } },
    orderBy: [{ year: "desc" }, { month: "desc" }],
  });

  const salaries = rows.map((s) => ({
    id: s.id,
    teacherId: s.teacherId,
    teacherName: s.teacher?.name || "",
    employeeId: s.teacher?.employeeId || "",
    month: s.month,
    year: s.year,
    basicSalary: s.basicSalary || 0,
    totalAllowances: s.totalAllowances || 0,
    totalDeductions: s.totalDeductions || 0,
    netSalary: s.netSalary || 0,
    status: s.status,
    paidAt: s.paidAt,
  }));

  const sum = (k: "basicSalary" | "totalAllowances" | "totalDeductions" | "netSalary") =>
    salaries.reduce((a, s) => a + (s[k] || 0), 0);

  return {
    salaries,
    summary: {
      totalTeachers: salaries.length,
      totalBasic: sum("basicSalary"),
      totalAllowances: sum("totalAllowances"),
      totalDeductions: sum("totalDeductions"),
      totalNet: sum("netSalary"),
    },
  };
};

//////////////////////////////////////////////////////
// PERFORMANCE REPORT
//////////////////////////////////////////////////////
export const getPerformanceReport = async (tenantId: string, academicYearId?: string) => {
  const where: any = { tenantId, isDeleted: false };
  if (academicYearId) where.academicYearId = academicYearId;

  const rows = await prisma.teacherPerformance.findMany({
    where,
    include: {
      teacher: { select: { id: true, name: true, employeeId: true } },
      academicYear: { select: { name: true } },
    },
    orderBy: { overallRating: "desc" },
  });

  return rows.map((p) => ({
    id: p.id,
    teacherName: p.teacher?.name || "",
    employeeId: p.teacher?.employeeId || "",
    academicYear: p.academicYear?.name || "",
    overallRating: p.overallRating,
    remarks: p.remarks || "",
    evaluatedOn: p.updatedAt || p.createdAt,
  }));
};

//////////////////////////////////////////////////////
// SUBJECT ASSIGNMENT REPORT
//////////////////////////////////////////////////////
export const getSubjectAssignmentReport = async (tenantId: string) => {
  const rows = await prisma.teacherSubject.findMany({
    where: { isDeleted: false, teacher: { tenantId, isDeleted: false } },
    include: {
      teacher: { select: { id: true, name: true, employeeId: true } },
      subject: { select: { name: true, isDeleted: true, class: { select: { name: true } } } },
      class: { select: { name: true } },
    },
  });

  return rows
    .filter((a) => a.teacher && a.subject && !a.subject.isDeleted)
    .map((a) => ({
      teacherName: a.teacher.name,
      employeeId: a.teacher.employeeId || "",
      subjectName: a.subject.name,
      className: a.class?.name || a.subject.class?.name || "",
    }))
    .sort((x, y) => x.teacherName.localeCompare(y.teacherName));
};

//////////////////////////////////////////////////////
// WORKLOAD (periods per week from the timetable)
//////////////////////////////////////////////////////
export const getWorkloadReport = async (tenantId: string) => {
  const [teachers, timetables] = await Promise.all([
    prisma.teacher.findMany({
      where: { tenantId, isDeleted: false },
      select: { id: true, name: true, employeeId: true, isActive: true },
      orderBy: { name: "asc" },
    }),
    prisma.timetable.findMany({
      where: { tenantId, isDeleted: false },
      select: {
        teacherId: true,
        day: true,
        subject: { select: { name: true } },
        class: { select: { name: true } },
        section: { select: { name: true } },
      },
    }),
  ]);

  const map: Record<string, { periods: number; days: Set<string>; subjects: Set<string>; classes: Set<string> }> = {};
  for (const tt of timetables) {
    if (!map[tt.teacherId]) map[tt.teacherId] = { periods: 0, days: new Set(), subjects: new Set(), classes: new Set() };
    const m = map[tt.teacherId];
    m.periods++;
    m.days.add(String(tt.day));
    if (tt.subject?.name) m.subjects.add(tt.subject.name);
    if (tt.class?.name) m.classes.add(`${tt.class.name}${tt.section?.name ? " " + tt.section.name : ""}`);
  }

  return teachers
    .filter((t) => t.isActive !== false)
    .map((t) => {
      const m = map[t.id];
      return {
        teacherName: t.name,
        employeeId: t.employeeId || "",
        periodsPerWeek: m?.periods || 0,
        workingDays: m?.days.size || 0,
        subjects: m ? Array.from(m.subjects).join(", ") : "",
        classes: m ? Array.from(m.classes).join(", ") : "",
      };
    })
    .sort((a, b) => b.periodsPerWeek - a.periodsPerWeek);
};
