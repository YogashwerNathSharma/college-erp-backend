import prisma from "../../utils/prisma";

//////////////////////////////////////////////////////
// TRANSPORT DASHBOARD — one call, everything the Overview screen shows
// GET /api/transport/overview   (tenant + selected session)
//
// Transport fee lives inside the student's fee installments as an item named
// "Transport Fee (Route)". Paid / pending transport is the transport item's
// share of each installment (installment paid % × transport amount).
//////////////////////////////////////////////////////

const IST = 5.5 * 3600000;
const DAY = 86400000;
const LIMIT = 80;
const r2 = (n: number) => Math.round((Number(n) || 0) * 100) / 100;
const safe = async <T>(p: Promise<T>, fallback: T): Promise<T> => { try { return await p; } catch { return fallback; } };

export const getTransportOverview = async (tenantId: string, academicYearId?: string) => {
  const now = new Date();
  const nowI = new Date(now.getTime() + IST);
  const dayStart = new Date(Date.UTC(nowI.getUTCFullYear(), nowI.getUTCMonth(), nowI.getUTCDate()) - IST);
  const dayEnd = new Date(dayStart.getTime() + DAY - 1);
  const monthStart = new Date(Date.UTC(nowI.getUTCFullYear(), nowI.getUTCMonth(), 1) - IST);
  const monthEnd = new Date(Date.UTC(nowI.getUTCFullYear(), nowI.getUTCMonth() + 1, 1) - IST - 1);

  // Same session rule as the transport module: this session + old records without a session
  const yearWhere: any = academicYearId
    ? { OR: [{ academicYearId }, { academicYearId: null }, { academicYearId: { isSet: false } }] }
    : {};

  const [vehicles, routes, assignments] = await Promise.all([
    prisma.vehicle.findMany({
      where: { tenantId, isDeleted: false },
      select: { id: true, vehicleNo: true, type: true, capacity: true, driverName: true, driverPhone: true, status: true, insuranceExpiry: true, fitnessExpiry: true, permitExpiry: true },
      orderBy: { vehicleNo: "asc" },
    }),
    prisma.route.findMany({
      where: { tenantId, isDeleted: false },
      select: { id: true, name: true, code: true, startLocation: true, endLocation: true, monthlyFee: true, status: true, stops: { where: { isDeleted: false }, select: { id: true } } },
      orderBy: { name: "asc" },
    }),
    prisma.transportAssignment.findMany({
      where: { tenantId, isDeleted: false, status: "ACTIVE", ...yearWhere } as any,
      select: { id: true, studentId: true, studentName: true, classInfo: true, routeId: true, vehicleId: true, stopId: true, monthlyFee: true, startDate: true, createdAt: true },
      orderBy: { createdAt: "desc" },
    }),
  ]);

  const routeName = new Map<string, string>(routes.map((r) => [String(r.id), r.name]));
  const vehicleNo = new Map<string, string>(vehicles.map((v) => [String(v.id), v.vehicleNo]));
  const studentIds = [...new Set(assignments.map((a) => String(a.studentId)))];

  // ── students + their session enrollment + fee installments ──
  const [students, enrollments] = await Promise.all([
    studentIds.length
      ? safe(prisma.student.findMany({ where: { tenantId, id: { in: studentIds } }, select: { id: true, admissionNo: true, fatherPhone: true, phone: true } }), [] as any[])
      : Promise.resolve([] as any[]),
    studentIds.length
      ? safe(prisma.enrollment.findMany({
          where: { tenantId, isDeleted: false, studentId: { in: studentIds }, ...(academicYearId ? { academicYearId } : { status: "active" }) },
          select: { id: true, studentId: true },
          orderBy: { createdAt: "desc" },
        }), [] as any[])
      : Promise.resolve([] as any[]),
  ]);
  const stu = new Map<string, any>(students.map((s: any) => [String(s.id), s]));
  const enrOf = new Map<string, string>();
  for (const e of enrollments as any[]) if (!enrOf.has(String(e.studentId))) enrOf.set(String(e.studentId), String(e.id));
  const enrIds = [...new Set(enrOf.values())];
  const fees = enrIds.length
    ? await safe(prisma.studentFee.findMany({
        where: { tenantId, isDeleted: false, enrollmentId: { in: enrIds } },
        select: { enrollmentId: true, dueDate: true, netAmount: true, paidAmount: true, status: true, items: { select: { name: true, amount: true, concession: true } } },
      }) as Promise<any[]>, [] as any[])
    : [];
  const feesByEnr = new Map<string, any[]>();
  for (const f of fees) {
    const k = String(f.enrollmentId);
    if (!feesByEnr.has(k)) feesByEnr.set(k, []);
    feesByEnr.get(k)!.push(f);
  }

  let billed = 0, collected = 0, dueTillToday = 0, monthExpected = 0, monthCollected = 0;
  const dueList: any[] = [];
  const notLinked: any[] = [];
  const perRoute = new Map<string, { students: number; monthly: number; pending: number; vehicles: Set<string> }>();
  const perVehicle = new Map<string, number>();

  for (const a of assignments) {
    const sid = String(a.studentId);
    const s = stu.get(sid);
    const row = {
      assignmentId: a.id,
      studentId: sid,
      name: a.studentName || "—",
      className: a.classInfo || "",
      admissionNo: s?.admissionNo || "",
      phone: s?.fatherPhone || s?.phone || "",
      route: routeName.get(String(a.routeId)) || "—",
      routeId: a.routeId,
      vehicle: vehicleNo.get(String(a.vehicleId)) || "—",
      monthlyFee: a.monthlyFee || 0,
    };

    const rk = String(a.routeId);
    if (!perRoute.has(rk)) perRoute.set(rk, { students: 0, monthly: 0, pending: 0, vehicles: new Set() });
    const pr = perRoute.get(rk)!;
    pr.students++; pr.monthly += a.monthlyFee || 0; pr.vehicles.add(String(a.vehicleId));
    perVehicle.set(String(a.vehicleId), (perVehicle.get(String(a.vehicleId)) || 0) + 1);

    const enr = enrOf.get(sid);
    const list = enr ? feesByEnr.get(enr) || [] : [];
    let sBilled = 0, sPending = 0, sMonths = 0;
    for (const f of list) {
      const t = (f.items || []).filter((i: any) => /^transport fee/i.test(i.name || "")).reduce((x: number, i: any) => x + (i.amount || 0) - (i.concession || 0), 0);
      if (t <= 0) continue;
      const paidRatio = f.status === "PAID" ? 1 : f.netAmount > 0 ? Math.min(1, Math.max(0, (f.paidAmount || 0) / f.netAmount)) : 0;
      const paid = t * paidRatio;
      sBilled += t;
      collected += paid;
      const due = new Date(f.dueDate);
      if (due >= monthStart && due <= monthEnd) { monthExpected += t; monthCollected += paid; }
      if (due <= dayEnd && t - paid > 0.5) { sPending += t - paid; sMonths++; }
    }
    billed += sBilled;
    if (a.monthlyFee > 0 && sBilled === 0) notLinked.push({ ...row, reason: enr ? "Fee not assigned / transport not added in fee" : "No enrollment in this session" });
    if (sPending > 0.5) {
      dueTillToday += sPending; pr.pending += sPending;
      dueList.push({ ...row, pending: r2(sPending), months: sMonths });
    }
  }
  dueList.sort((x, y) => y.pending - x.pending);

  // ── vehicles: seats + documents ──
  const docOf = (d: any) => (d ? Math.floor((new Date(d).getTime() - dayStart.getTime()) / DAY) : null);
  let expiredDocs = 0, soonDocs = 0, overfull = 0, seatsTotal = 0;
  const vehicleRows = vehicles.map((v) => {
    const used = perVehicle.get(String(v.id)) || 0;
    seatsTotal += v.capacity || 0;
    if (v.capacity && used > v.capacity) overfull++;
    const docs = ([["Insurance", v.insuranceExpiry], ["Fitness", v.fitnessExpiry], ["Permit", v.permitExpiry]] as [string, any][])
      .map(([k, d]) => ({ name: k, date: d, left: docOf(d) }))
      .filter((x) => x.left !== null && (x.left as number) <= 30)
      .sort((x, y) => (x.left as number) - (y.left as number));
    for (const d of docs) { if ((d.left as number) < 0) expiredDocs++; else soonDocs++; }
    return { id: v.id, vehicleNo: v.vehicleNo, type: v.type, capacity: v.capacity || 0, used, driverName: v.driverName, driverPhone: v.driverPhone, status: v.status, docs };
  });

  // ── today's transport attendance ──
  const ids = assignments.map((a) => a.id);
  const att = ids.length
    ? await safe(prisma.transportAttendance.findMany({ where: { tenantId, isDeleted: false, assignmentId: { in: ids }, date: { gte: dayStart, lte: dayEnd } }, select: { assignmentId: true, status: true } }), [] as any[])
    : [];
  const marked = new Set(att.map((x: any) => String(x.assignmentId)));
  const present = new Set(att.filter((x: any) => x.status === "PRESENT" || x.status === "LATE").map((x: any) => String(x.assignmentId)));

  const routeRows = routes.map((r) => {
    const p = perRoute.get(String(r.id));
    const seats = p ? [...p.vehicles].reduce((s, vid) => s + (vehicles.find((v) => String(v.id) === vid)?.capacity || 0), 0) : 0;
    return {
      id: r.id, name: r.name, code: r.code, from: r.startLocation, to: r.endLocation, status: r.status,
      stops: r.stops?.length || 0, fee: r.monthlyFee || 0,
      students: p?.students || 0, monthly: r2(p?.monthly || 0), pending: r2(p?.pending || 0), vehicles: p?.vehicles.size || 0, seats,
    };
  }).sort((a, b) => b.students - a.students || a.name.localeCompare(b.name));

  return {
    generatedAt: now.toISOString(),
    counts: {
      students: assignments.length,
      routes: routes.filter((r) => r.status === "ACTIVE").length,
      routesTotal: routes.length,
      stops: routes.reduce((s, r) => s + (r.stops?.length || 0), 0),
      vehicles: vehicles.length,
      vehiclesActive: vehicles.filter((v) => v.status === "ACTIVE").length,
      seatsTotal, seatsUsed: assignments.length, overfull,
      monthlyFee: r2(assignments.reduce((s, a) => s + (a.monthlyFee || 0), 0)),
      billed: r2(billed), collected: r2(collected), dueTillToday: r2(dueTillToday), dueStudents: dueList.length,
      monthExpected: r2(monthExpected), monthCollected: r2(monthCollected),
      notLinked: notLinked.length,
      expiredDocs, soonDocs,
      attendanceMarked: marked.size, attendancePresent: present.size,
    },
    due: dueList.slice(0, LIMIT),
    notLinked: notLinked.slice(0, LIMIT),
    routes: routeRows,
    vehicles: vehicleRows,
    recent: assignments.slice(0, 10).map((a) => ({
      assignmentId: a.id, name: a.studentName, className: a.classInfo, route: routeName.get(String(a.routeId)) || "—",
      vehicle: vehicleNo.get(String(a.vehicleId)) || "—", monthlyFee: a.monthlyFee || 0, startDate: a.startDate,
    })),
  };
};
