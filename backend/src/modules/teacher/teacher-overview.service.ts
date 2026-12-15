import prisma from "../../utils/prisma";

//////////////////////////////////////////////////////
// TEACHER DASHBOARD (admin) — one call, everything the screen shows
// GET /api/teacher/admin-overview
//
// Counts only ACTIVE teachers of the selected session — the same list "All Teachers" shows.
//////////////////////////////////////////////////////

const IST = 5.5 * 3600000;
const DAYS = ["SUN", "MON", "TUE", "WED", "THU", "FRI", "SAT"];
const LIMIT = 60;

const safe = async <T>(p: Promise<T> | undefined, fallback: T): Promise<T> => {
  try { return (await p) ?? fallback; } catch { return fallback; }
};

export const getTeacherAdminOverview = async (tenantId: string, academicYearId: string) => {
  if (!academicYearId) throw new Error("Academic year is required for teacher overview");
  const now = new Date();
  const nowI = new Date(now.getTime() + IST);
  // IST day + month boundaries (as real UTC instants)
  const dayStart = new Date(Date.UTC(nowI.getUTCFullYear(), nowI.getUTCMonth(), nowI.getUTCDate()) - IST);
  const dayEnd = new Date(dayStart.getTime() + 86400000 - 1);
  const monthStart = new Date(Date.UTC(nowI.getUTCFullYear(), nowI.getUTCMonth(), 1) - IST);
  const today = DAYS[nowI.getUTCDay()];
  const month = nowI.getUTCMonth() + 1;
  const year = nowI.getUTCFullYear();

  const teachers = await prisma.teacher.findMany({
    // Same list as "All Teachers": selected session + active only
    where: { tenantId, isDeleted: false, ...(academicYearId ? { academicYearId } : {}), OR: [{ isActive: true }, { isActive: { isSet: false } }] } as any,
    select: {
      id: true, name: true, firstName: true, lastName: true, gender: true, dob: true, phone: true,
      email: true, photoUrl: true, employeeId: true, departmentId: true, designationId: true, createdAt: true,
    },
    orderBy: { createdAt: "desc" },
  });
  const ids = teachers.map((t) => t.id);

  const [departments, designations, subjRows, classRows, todayLeaves, pendingLeaves, periods, salaries] = await Promise.all([
    safe(prisma.department.findMany({ where: { tenantId }, select: { id: true, name: true, isActive: true } }), [] as any[]),
    safe((prisma as any).designation?.findMany?.({ where: { tenantId }, select: { id: true, name: true } }), [] as any[]),
    ids.length ? safe(prisma.teacherSubject.findMany({ where: { teacherId: { in: ids }, isDeleted: false, subject: { academicYearId } }, select: { teacherId: true } }), [] as any[]) : [],
    ids.length ? safe(prisma.teacherClass.findMany({ where: { teacherId: { in: ids }, isDeleted: false, class: { academicYearId } }, select: { teacherId: true } }), [] as any[]) : [],
    ids.length ? safe(prisma.leave.findMany({
      where: { tenantId, academicYearId, isDeleted: false, status: "APPROVED", teacherId: { in: ids }, startDate: { lte: dayEnd }, endDate: { gte: dayStart } },
      select: { id: true, teacherId: true, leaveType: true, startDate: true, endDate: true },
      orderBy: { endDate: "asc" },
    }), [] as any[]) : [],
    ids.length ? safe(prisma.leave.findMany({
      where: { tenantId, academicYearId, isDeleted: false, status: "PENDING", teacherId: { in: ids } },
      select: { id: true, teacherId: true, leaveType: true, startDate: true, endDate: true, days: true, reason: true, createdAt: true },
      orderBy: { startDate: "asc" },
      take: 50,
    }), [] as any[]) : [],
    ids.length ? safe(prisma.timetable.findMany({
      where: { tenantId, isDeleted: false, day: today as any, teacherId: { in: ids }, class: { academicYearId } },
      select: { teacherId: true },
    }), [] as any[]) : [],
    ids.length ? safe(prisma.teacherSalary.findMany({
      where: { tenantId, academicYearId, isDeleted: false, month, year, teacherId: { in: ids } },
      select: { teacherId: true, status: true, netSalary: true },
    }), [] as any[]) : [],
  ]);

  const deptName = new Map<string, string>(departments.map((d: any) => [String(d.id), d.name]));
  const desigName = new Map<string, string>((designations || []).map((d: any) => [String(d.id), d.name]));
  const subjCount = new Map<string, number>();
  for (const r of subjRows as any[]) subjCount.set(String(r.teacherId), (subjCount.get(String(r.teacherId)) || 0) + 1);
  const classCount = new Map<string, number>();
  for (const r of classRows as any[]) classCount.set(String(r.teacherId), (classCount.get(String(r.teacherId)) || 0) + 1);
  const periodCount = new Map<string, number>();
  for (const r of periods as any[]) periodCount.set(String(r.teacherId), (periodCount.get(String(r.teacherId)) || 0) + 1);

  const nameOf = (t: any) => {
    const n = (t?.name || "").trim();
    if (n) return n;
    return `${(t?.firstName || "").trim()} ${(t?.lastName || "").trim()}`.trim() || "—";
  };
  const byId = new Map<string, any>(teachers.map((t) => [String(t.id), t]));
  const card = (t: any) => ({
    id: t.id,
    name: nameOf(t),
    employeeId: t.employeeId || "",
    department: t.departmentId ? deptName.get(String(t.departmentId)) || "—" : "—",
    designation: t.designationId ? desigName.get(String(t.designationId)) || "" : "",
    phone: t.phone || "",
    photoUrl: t.photoUrl || "",
  });

  // ── counts ──
  let male = 0, female = 0, other = 0, newThisMonth = 0;
  const deptCount = new Map<string, number>();
  const issues: Record<string, any[]> = { subject: [], phone: [], photo: [], department: [] };
  const birthdays: any[] = [];
  for (const t of teachers) {
    const g = String(t.gender || "").toUpperCase();
    if (g === "MALE") male++; else if (g === "FEMALE") female++; else other++;
    if (new Date(t.createdAt) >= monthStart) newThisMonth++;
    const dn = t.departmentId ? deptName.get(String(t.departmentId)) || "Not set" : "Not set";
    deptCount.set(dn, (deptCount.get(dn) || 0) + 1);

    const c = card(t);
    if (!subjCount.get(String(t.id))) issues.subject.push(c);
    if (String(t.phone || "").replace(/\D/g, "").length < 10) issues.phone.push(c);
    if (!t.photoUrl) issues.photo.push(c);
    if (!t.departmentId) issues.department.push(c);

    if (t.dob) {
      const d = new Date(new Date(t.dob).getTime() + IST);
      if (d.getUTCDate() === nowI.getUTCDate() && d.getUTCMonth() === nowI.getUTCMonth()) birthdays.push(c);
    }
  }

  const onLeaveMap = new Map<string, any>();
  for (const l of todayLeaves as any[]) if (!onLeaveMap.has(String(l.teacherId))) onLeaveMap.set(String(l.teacherId), l);
  const onLeaveToday = [...onLeaveMap.values()].map((l) => ({
    ...card(byId.get(String(l.teacherId))), leaveId: l.id, leaveType: l.leaveType, fromDate: l.startDate, toDate: l.endDate,
  }));
  const pending = (pendingLeaves as any[]).filter((l) => byId.has(String(l.teacherId))).map((l) => ({
    ...card(byId.get(String(l.teacherId))), leaveId: l.id, leaveType: l.leaveType, fromDate: l.startDate, toDate: l.endDate,
    days: l.days || Math.max(1, Math.round((new Date(l.endDate).getTime() - new Date(l.startDate).getTime()) / 86400000) + 1),
    reason: l.reason || "",
  }));

  // Today's timetable: who teaches today, and who is on leave but has classes (needs a substitute)
  const teachingToday = periodCount.size;
  const periodsToday = (periods as any[]).length;
  const needSubstitute = [...onLeaveMap.keys()].filter((id) => (periodCount.get(id) || 0) > 0)
    .map((id) => ({ ...card(byId.get(id)), periods: periodCount.get(id) || 0 }));

  // Salary this month
  let salaryPaid = 0, salaryPending = 0, salaryPendingAmount = 0;
  const salaryDone = new Set<string>();
  for (const s of salaries as any[]) {
    salaryDone.add(String(s.teacherId));
    if (s.status === "PAID") salaryPaid++;
    else { salaryPending++; salaryPendingAmount += Number(s.netSalary || 0); }
  }
  const salaryNotGenerated = Math.max(0, teachers.length - salaryDone.size);

  const departmentDistribution = [...deptCount.entries()]
    .map(([name, count]) => ({ name, count }))
    .sort((a, b) => (a.name === "Not set" ? 1 : 0) - (b.name === "Not set" ? 1 : 0) || b.count - a.count);

  const total = teachers.length;
  return {
    generatedAt: now.toISOString(),
    today,
    counts: {
      total,
      presentToday: Math.max(0, total - onLeaveMap.size),
      onLeaveToday: onLeaveMap.size,
      pendingLeaves: pending.length,
      newThisMonth,
      male, female, other,
      departments: departments.filter((d: any) => d.isActive !== false).length,
      teachingToday, periodsToday, needSubstitute: needSubstitute.length,
      withoutSubject: issues.subject.length,
      salaryPaid, salaryPending, salaryPendingAmount, salaryNotGenerated,
      birthdays: birthdays.length,
    },
    onLeaveToday,
    pendingLeaves: pending.slice(0, 30),
    needSubstitute,
    departmentDistribution,
    issues: Object.fromEntries(Object.entries(issues).map(([k, v]) => [k, { count: v.length, list: v.slice(0, LIMIT) }])),
    recent: teachers.slice(0, 12).map((t) => ({
      ...card(t), joinedAt: t.createdAt, subjects: subjCount.get(String(t.id)) || 0, classes: classCount.get(String(t.id)) || 0,
    })),
    birthdays: birthdays.slice(0, 20),
  };
};
