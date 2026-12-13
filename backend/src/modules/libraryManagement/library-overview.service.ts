import prisma from "../../utils/prisma";
import * as libraryService from "./library.service";

//////////////////////////////////////////////////////
// LIBRARY DASHBOARD — everything the one-page Library screen needs.
// No hard-coded / random numbers: every value is counted from the database.
//
//   GET  /api/library/overview            → dashboard numbers + lists
//   GET  /api/library/issue-list          → Issue / Return tab (status filter + search)
//   GET  /api/library/people?q=           → find student / teacher / member to issue a book
//   POST /api/library/quick-issue         → issue to a student / teacher (member auto-created)
//   POST /api/library/fine/:issueId/paid  → mark late / lost fine as paid
//////////////////////////////////////////////////////

const IST = 5.5 * 3600000;
const DAY = 86400000;
const r2 = (n: number) => Math.round((Number(n) || 0) * 100) / 100;

const istDayStart = (d = new Date()) => {
  const i = new Date(d.getTime() + IST);
  return new Date(Date.UTC(i.getUTCFullYear(), i.getUTCMonth(), i.getUTCDate()) - IST);
};
const lateDays = (due: Date, today: Date) => Math.max(0, Math.ceil((today.getTime() - new Date(due).getTime()) / DAY));

const issueRow = (x: any, finePerDay: number, now: Date) => {
  const overdue = x.status === "ISSUED" && new Date(x.dueDate) < now;
  const days = overdue ? lateDays(x.dueDate, now) : 0;
  return {
    id: x.id,
    status: overdue ? "OVERDUE" : x.status,
    bookId: x.bookId,
    title: x.book?.title || "—",
    author: x.book?.author || "",
    memberId: x.memberId,
    memberName: x.member?.name || "—",
    membershipId: x.member?.membershipId || "",
    memberType: x.member?.memberType || x.memberType || "",
    className: x.member?.class || "",
    phone: x.member?.phone || "",
    issueDate: x.issueDate,
    dueDate: x.dueDate,
    returnDate: x.returnDate,
    lateDays: days,
    // fine so far (open issue) or final fine (returned / lost)
    fine: x.status === "ISSUED" ? r2(days * finePerDay) : r2(x.fineAmount || 0),
    fineStatus: x.fineStatus || null,
    renewals: (String(x.remarks || "").match(/\[RENEWED:/g) || []).length,
  };
};

const ISSUE_INCLUDE = {
  book: { select: { title: true, author: true } },
  member: { select: { name: true, membershipId: true, memberType: true, class: true, phone: true } },
};

export const getLibraryOverview = async (tenantId: string) => {
  const now = new Date();
  const today = istDayStart(now);
  const tomorrow = new Date(today.getTime() + DAY);
  const nowI = new Date(now.getTime() + IST);
  const sixMonthsAgo = new Date(Date.UTC(nowI.getUTCFullYear(), nowI.getUTCMonth() - 5, 1) - IST);
  const settings = await libraryService.getLibrarySettings(tenantId);

  const [books, categories, members, openIssues, fineRows, recent, issuedToday, returnedToday, lostCount, trendRows] = await Promise.all([
    prisma.book.findMany({ where: { tenantId, isDeleted: false }, select: { id: true, title: true, author: true, totalCopies: true, availableCopies: true, categoryId: true, createdAt: true } }),
    prisma.bookCategory.findMany({ where: { tenantId, isDeleted: false }, select: { id: true, name: true } }),
    prisma.libraryMember.findMany({ where: { tenantId, isDeleted: false }, select: { memberType: true, status: true } }),
    prisma.bookIssue.findMany({ where: { tenantId, isDeleted: false, status: "ISSUED" }, include: ISSUE_INCLUDE, orderBy: { dueDate: "asc" } }),
    prisma.bookIssue.findMany({ where: { tenantId, isDeleted: false, fineAmount: { gt: 0 } }, include: ISSUE_INCLUDE, orderBy: { returnDate: "desc" } }),
    prisma.bookIssue.findMany({ where: { tenantId, isDeleted: false }, include: ISSUE_INCLUDE, orderBy: { updatedAt: "desc" }, take: 15 }),
    prisma.bookIssue.count({ where: { tenantId, isDeleted: false, issueDate: { gte: today, lt: tomorrow } } }),
    prisma.bookIssue.count({ where: { tenantId, isDeleted: false, returnDate: { gte: today, lt: tomorrow }, status: "RETURNED" } }),
    prisma.bookIssue.count({ where: { tenantId, isDeleted: false, status: "LOST" } }),
    prisma.bookIssue.findMany({ where: { tenantId, isDeleted: false, OR: [{ issueDate: { gte: sixMonthsAgo } }, { returnDate: { gte: sixMonthsAgo } }] }, select: { bookId: true, issueDate: true, returnDate: true } }),
  ]);

  const open = openIssues.map((x) => issueRow(x, settings.finePerDay, now));
  const overdue = open.filter((x) => x.status === "OVERDUE").sort((a, b) => b.lateDays - a.lateDays);
  const dueToday = open.filter((x) => x.status === "ISSUED" && new Date(x.dueDate) >= today && new Date(x.dueDate) < tomorrow);

  const finePending = fineRows.filter((x) => x.fineStatus !== "PAID" && x.status !== "ISSUED").map((x) => issueRow(x, settings.finePerDay, now));
  const fineCollected = fineRows.filter((x) => x.fineStatus === "PAID").reduce((s, x) => s + (x.fineAmount || 0), 0);
  const fineRunning = overdue.reduce((s, x) => s + x.fine, 0);

  // category-wise copies
  const catName = new Map<string, string>(categories.map((c) => [String(c.id), c.name] as [string, string]));
  const byCat = new Map<string, { titles: number; copies: number; available: number }>();
  for (const b of books) {
    const n = catName.get(String(b.categoryId)) || "No category";
    const v = byCat.get(n) || { titles: 0, copies: 0, available: 0 };
    v.titles++; v.copies += b.totalCopies || 0; v.available += b.availableCopies || 0;
    byCat.set(n, v);
  }

  // popular books (last 6 months, real issue count)
  const pop = new Map<string, number>();
  for (const r of trendRows) if (r.issueDate >= sixMonthsAgo) pop.set(String(r.bookId), (pop.get(String(r.bookId)) || 0) + 1);
  const bookById = new Map<string, (typeof books)[number]>(books.map((b) => [String(b.id), b] as [string, (typeof books)[number]]));
  const popular = [...pop.entries()].sort((a, b) => b[1] - a[1]).slice(0, 8)
    .map(([id, count]) => ({ id, title: bookById.get(id)?.title || "—", author: bookById.get(id)?.author || "", count, available: bookById.get(id)?.availableCopies ?? 0 }));

  // 6-month issued / returned trend (IST months)
  const trend: { month: string; label: string; issued: number; returned: number }[] = [];
  for (let i = 5; i >= 0; i--) {
    const d = new Date(Date.UTC(nowI.getUTCFullYear(), nowI.getUTCMonth() - i, 1));
    trend.push({ month: d.toISOString().slice(0, 7), label: d.toLocaleDateString("en-IN", { month: "short", timeZone: "UTC" }), issued: 0, returned: 0 });
  }
  const mk = (d: Date) => new Date(new Date(d).getTime() + IST).toISOString().slice(0, 7);
  for (const r of trendRows) {
    const a = trend.find((t) => t.month === mk(r.issueDate)); if (a) a.issued++;
    if (r.returnDate) { const b = trend.find((t) => t.month === mk(r.returnDate as Date)); if (b) b.returned++; }
  }

  const copies = books.reduce((s, b) => s + (b.totalCopies || 0), 0);
  const available = books.reduce((s, b) => s + (b.availableCopies || 0), 0);
  const monthStart = new Date(Date.UTC(nowI.getUTCFullYear(), nowI.getUTCMonth(), 1) - IST);

  return {
    generatedAt: now.toISOString(),
    settings: { issueDurationDays: settings.issueDurationDays, finePerDay: settings.finePerDay, maxBooksPerStudent: settings.maxBooksPerStudent, maxBooksPerTeacher: settings.maxBooksPerTeacher, maxRenewals: settings.maxRenewals, allowRenewal: settings.allowRenewal },
    counts: {
      titles: books.length,
      copies,
      available,
      issuedNow: open.length,
      overdue: overdue.length,
      dueToday: dueToday.length,
      issuedToday,
      returnedToday,
      lost: lostCount,
      outOfStock: books.filter((b) => (b.totalCopies || 0) > 0 && (b.availableCopies || 0) <= 0).length,
      newThisMonth: books.filter((b) => b.createdAt >= monthStart).length,
      categories: categories.length,
      members: members.filter((m) => m.status === "ACTIVE").length,
      studentMembers: members.filter((m) => m.status === "ACTIVE" && m.memberType === "STUDENT").length,
      teacherMembers: members.filter((m) => m.status === "ACTIVE" && m.memberType === "TEACHER").length,
      finePendingAmount: r2(finePending.reduce((s, x) => s + x.fine, 0)),
      finePendingCount: finePending.length,
      fineRunning: r2(fineRunning),
      fineCollected: r2(fineCollected),
    },
    overdue: overdue.slice(0, 80),
    dueToday: dueToday.slice(0, 80),
    finePending: finePending.slice(0, 80),
    recent: recent.map((x) => issueRow(x, settings.finePerDay, now)),
    popular,
    categories: [...byCat.entries()].map(([name, v]) => ({ name, ...v })).sort((a, b) => b.copies - a.copies),
    trend,
  };
};

// Issue / Return tab list
export const getIssueList = async (tenantId: string, q: { status?: string; search?: string; page?: number; limit?: number }) => {
  const settings = await libraryService.getLibrarySettings(tenantId);
  const now = new Date();
  const page = Math.max(1, Number(q.page) || 1);
  const limit = Math.min(200, Math.max(1, Number(q.limit) || 50));
  const st = String(q.status || "open").toLowerCase();
  const where: any = { tenantId, isDeleted: false };
  if (st === "open") where.status = "ISSUED";
  else if (st === "overdue") { where.status = "ISSUED"; where.dueDate = { lt: now }; }
  else if (st === "returned") where.status = "RETURNED";
  else if (st === "lost") where.status = "LOST";
  else if (st === "fine") { where.fineAmount = { gt: 0 }; where.status = { not: "ISSUED" }; where.NOT = { fineStatus: "PAID" }; }
  const s = String(q.search || "").trim();
  if (s) {
    const [bk, mb] = await Promise.all([
      prisma.book.findMany({ where: { tenantId, isDeleted: false, OR: [{ title: { contains: s, mode: "insensitive" } }, { author: { contains: s, mode: "insensitive" } }, { isbn: { contains: s, mode: "insensitive" } }] }, select: { id: true }, take: 300 }),
      prisma.libraryMember.findMany({ where: { tenantId, isDeleted: false, OR: [{ name: { contains: s, mode: "insensitive" } }, { membershipId: { contains: s, mode: "insensitive" } }, { class: { contains: s, mode: "insensitive" } }] }, select: { id: true }, take: 300 }),
    ]);
    where.AND = [{ OR: [{ bookId: { in: bk.map((b) => b.id) } }, { memberId: { in: mb.map((m) => m.id) } }] }];
  }
  const [rows, total] = await Promise.all([
    prisma.bookIssue.findMany({ where, include: ISSUE_INCLUDE, orderBy: st === "open" || st === "overdue" ? { dueDate: "asc" } : { updatedAt: "desc" }, skip: (page - 1) * limit, take: limit }),
    prisma.bookIssue.count({ where }),
  ]);
  return { issues: rows.map((x) => issueRow(x, settings.finePerDay, now)), total, page, totalPages: Math.ceil(total / limit) };
};

// Find a person to issue a book: students of the session, active teachers, other library members
export const searchPeople = async (tenantId: string, academicYearId: string | undefined, query: string) => {
  const q = String(query || "").trim();
  if (q.length < 2) return [];
  const [students, teachers, members] = await Promise.all([
    prisma.student.findMany({
      where: {
        tenantId, isDeleted: false, status: "active",
        OR: [{ firstName: { contains: q, mode: "insensitive" } }, { lastName: { contains: q, mode: "insensitive" } }, { admissionNo: { contains: q, mode: "insensitive" } }],
        ...(academicYearId ? { enrollments: { some: { academicYearId, isDeleted: false, status: "active" } } } : {}),
      },
      select: {
        id: true, firstName: true, lastName: true, admissionNo: true, fatherPhone: true, phone: true,
        enrollments: { where: { isDeleted: false, status: "active", ...(academicYearId ? { academicYearId } : {}) }, select: { class: { select: { name: true } }, section: { select: { name: true } } }, take: 1 },
      },
      take: 15,
    }),
    prisma.teacher.findMany({
      where: {
        tenantId, isDeleted: false, OR: [{ isActive: true }, { isActive: { isSet: false } }] as any,
        AND: [{ OR: [{ name: { contains: q, mode: "insensitive" } }, { employeeId: { contains: q, mode: "insensitive" } }, { phone: { contains: q } }] }],
        ...(academicYearId ? { academicYearId } : {}),
      } as any,
      select: { id: true, name: true, employeeId: true, phone: true, email: true },
      take: 10,
    }),
    prisma.libraryMember.findMany({
      where: { tenantId, isDeleted: false, OR: [{ name: { contains: q, mode: "insensitive" } }, { membershipId: { contains: q, mode: "insensitive" } }] },
      select: { id: true, name: true, membershipId: true, memberType: true, class: true, phone: true, userId: true, currentBooksIssued: true, maxBooksAllowed: true, status: true },
      take: 15,
    }),
  ]);
  const memberByUser = new Map<string, any>();
  for (const m of members) if (m.userId) memberByUser.set(String(m.userId), m);
  // also load members linked to the found students / teachers
  const ids = [...students.map((s) => s.id), ...teachers.map((t) => t.id)].filter((id) => !memberByUser.has(String(id)));
  if (ids.length) {
    const linked = await prisma.libraryMember.findMany({ where: { tenantId, isDeleted: false, userId: { in: ids } }, select: { id: true, name: true, membershipId: true, memberType: true, class: true, phone: true, userId: true, currentBooksIssued: true, maxBooksAllowed: true, status: true } });
    for (const m of linked) memberByUser.set(String(m.userId), m);
  }
  const out: any[] = [];
  const used = new Set<string>();
  for (const s of students) {
    const m = memberByUser.get(String(s.id)); if (m) used.add(String(m.id));
    const e = s.enrollments?.[0];
    out.push({
      key: `S-${s.id}`, personType: "STUDENT", personId: s.id, memberId: m?.id || null,
      name: `${s.firstName || ""} ${s.lastName && s.lastName !== s.firstName ? s.lastName : ""}`.trim(),
      info: [e ? `${e.class?.name || ""}${e.section?.name ? " " + e.section.name : ""}` : "", s.admissionNo ? `SR ${s.admissionNo}` : ""].filter(Boolean).join(" • "),
      issued: m?.currentBooksIssued || 0, max: m?.maxBooksAllowed || null, blocked: m && m.status !== "ACTIVE",
    });
  }
  for (const t of teachers) {
    const m = memberByUser.get(String(t.id)); if (m) used.add(String(m.id));
    out.push({ key: `T-${t.id}`, personType: "TEACHER", personId: t.id, memberId: m?.id || null, name: t.name, info: ["Teacher", t.employeeId].filter(Boolean).join(" • "), issued: m?.currentBooksIssued || 0, max: m?.maxBooksAllowed || null, blocked: m && m.status !== "ACTIVE" });
  }
  for (const m of members) {
    if (used.has(String(m.id)) || (m.userId && out.some((o) => String(o.personId) === String(m.userId)))) continue;
    out.push({ key: `M-${m.id}`, personType: m.memberType, personId: null, memberId: m.id, name: m.name, info: [m.memberType, m.class, m.membershipId].filter(Boolean).join(" • "), issued: m.currentBooksIssued || 0, max: m.maxBooksAllowed, blocked: m.status !== "ACTIVE" });
  }
  return out.slice(0, 30);
};

// Issue to a student / teacher directly — creates the library member the first time
export const quickIssue = async (tenantId: string, academicYearId: string | undefined, body: any, issuedBy: string) => {
  const bookId = String(body?.bookId || "");
  if (!bookId) throw new Error("Select a book");
  let memberId = body?.memberId ? String(body.memberId) : "";
  if (!memberId) {
    const personType = String(body?.personType || "").toUpperCase();
    const personId = String(body?.personId || "");
    if (!personId || !["STUDENT", "TEACHER"].includes(personType)) throw new Error("Select a student or teacher");
    const existing = await prisma.libraryMember.findFirst({ where: { tenantId, isDeleted: false, userId: personId } });
    if (existing) memberId = existing.id;
    else if (personType === "STUDENT") {
      const s = await prisma.student.findFirst({
        where: { id: personId, tenantId, isDeleted: false },
        select: { firstName: true, lastName: true, fatherPhone: true, phone: true, email: true, enrollments: { where: { isDeleted: false, status: "active", ...(academicYearId ? { academicYearId } : {}) }, select: { class: { select: { name: true } }, section: { select: { name: true } } }, take: 1 } },
      });
      if (!s) throw new Error("Student not found");
      const e = s.enrollments?.[0];
      const m = await libraryService.createMember(tenantId, {
        userId: personId, memberType: "STUDENT",
        name: `${s.firstName || ""} ${s.lastName && s.lastName !== s.firstName ? s.lastName : ""}`.trim(),
        phone: s.fatherPhone || s.phone || null, email: s.email || null,
        class: e ? `${e.class?.name || ""}${e.section?.name ? " " + e.section.name : ""}` : null,
      });
      memberId = m.id;
    } else {
      const t = await prisma.teacher.findFirst({ where: { id: personId, tenantId, isDeleted: false }, select: { name: true, phone: true, email: true } });
      if (!t) throw new Error("Teacher not found");
      const m = await libraryService.createMember(tenantId, { userId: personId, memberType: "TEACHER", name: t.name, phone: t.phone || null, email: t.email || null });
      memberId = m.id;
    }
  }
  return libraryService.issueBook(tenantId, { bookId, memberId, issuedBy, remarks: body?.remarks || undefined });
};

export const markFinePaid = async (tenantId: string, issueId: string) => {
  const x = await prisma.bookIssue.findFirst({ where: { id: issueId, tenantId, isDeleted: false } });
  if (!x) throw new Error("Record not found");
  if (!(x.fineAmount > 0)) throw new Error("No fine on this record");
  if (x.status === "ISSUED") throw new Error("Return the book first — fine is final only after return");
  return prisma.bookIssue.update({ where: { id: issueId }, data: { fineStatus: "PAID" } });
};
