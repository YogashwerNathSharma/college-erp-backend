import { Response } from "express";
import prisma from "../../utils/prisma";
import { academicYearFilter } from "../../middleware/academicYear.middleware";
import { invalidateFinanceCache } from "../finance/financeReports.service";

// ══════════════════════════════════════════════════════════════
// EVENT & ACADEMIC CALENDAR CONTROLLER (TENANT + AY SAFE)
// ══════════════════════════════════════════════════════════════

const isValidObjectId = (id?: string) => !!id && /^[a-fA-F0-9]{24}$/.test(id);
const EMPTY_ID = "000000000000000000000000";
const VALID_MODES = new Set(["CASH", "ONLINE", "UPI", "CHEQUE", "BANK_TRANSFER", "DD", "CARD", "WALLET"]);

const getTenantId = (req: any): string => req.tenantId || req.user?.tenantId;
const getAyId = (req: any): string | undefined => academicYearFilter(req).academicYearId || req.academicYearId;
const isStudentOrParent = (req: any) => ["STUDENT", "PARENT"].includes(String(req.user?.role || "").toUpperCase());

const postEventExpenseToFinance = async (params: {
  tenantId: string;
  academicYearId?: string;
  userId?: string;
  title: string;
  amount: number;
  date: Date;
  mode?: string;
  party?: string;
  notes?: string;
}) => {
  if (!params.amount || params.amount <= 0) return null;
  if (!params.academicYearId || params.academicYearId === EMPTY_ID || !isValidObjectId(params.academicYearId)) {
    throw new Error("Active academic year is required to post event cost to Finance.");
  }
  let head = await prisma.financeHead.findFirst({
    where: { tenantId: params.tenantId, type: "EXPENSE", name: { equals: "Events & Celebrations", mode: "insensitive" }, isDeleted: false },
  });
  if (!head) {
    head = await prisma.financeHead.create({
      data: {
        tenantId: params.tenantId,
        name: "Events & Celebrations",
        type: "EXPENSE",
        category: "Events",
        description: "Auto-created by Events module integration",
        createdBy: params.userId || undefined,
      },
    });
  }
  const settings = await prisma.financeSettings.findFirst({ where: { tenantId: params.tenantId } });
  const prefix = settings?.expenseVoucherPrefix || "EXP";
  const existing = await prisma.expenseEntry.findMany({
    where: { tenantId: params.tenantId, voucherNo: { startsWith: `${prefix}-` } },
    select: { voucherNo: true },
  });
  let maxSeq = 0;
  for (const r of existing as any[]) {
    const n = parseInt(String(r.voucherNo || "").slice(prefix.length + 1), 10);
    if (Number.isFinite(n) && n > maxSeq) maxSeq = n;
  }
  const modeRaw = String(params.mode || "CASH").toUpperCase();
  const entry = await prisma.expenseEntry.create({
    data: {
      tenantId: params.tenantId,
      academicYearId: params.academicYearId,
      voucherNo: `${prefix}-${String(maxSeq + 1).padStart(5, "0")}`,
      headId: head.id,
      date: params.date,
      amount: params.amount,
      mode: (VALID_MODES.has(modeRaw) ? modeRaw : "CASH") as any,
      paidTo: params.party || undefined,
      description: `Event Expense: ${params.title}${params.notes ? ` — ${params.notes}` : ""}`,
      createdBy: params.userId || undefined,
    },
  });
  invalidateFinanceCache(params.tenantId);
  return entry;
};

/**
 * GET /api/events/dashboard
 * Single batched fetch (no sequential loop, no { not: null } on MongoDB)
 */
export const getEventDashboard = async (req: any, res: Response) => {
  try {
    const tenantId = getTenantId(req);
    const publicOnly = isStudentOrParent(req) ? { isPublic: true } : {};

    const now = new Date();
    const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);
    const endOfMonth = new Date(now.getFullYear(), now.getMonth() + 1, 0, 23, 59, 59, 999);
    const sixMonthsAgo = new Date(now.getFullYear(), now.getMonth() - 5, 1);

    const [allEvents, categories, holidayCount] = await Promise.all([
      prisma.event.findMany({
        where: { tenantId, ...publicOnly },
        include: { category: true },
        orderBy: { startDate: "desc" },
      }),
      prisma.eventCategory.findMany({ where: { tenantId }, orderBy: { name: "asc" } }),
      prisma.holiday.count({
        where: { tenantId, isActive: true, date: { gte: startOfMonth, lte: endOfMonth } },
      }),
    ]);

    const upcomingEvents = allEvents.filter((e: any) => e.status === "UPCOMING" && new Date(e.startDate) >= now).length;
    const thisMonthList = allEvents.filter((e: any) => {
      const d = new Date(e.startDate);
      return d >= startOfMonth && d <= endOfMonth;
    });
    const totalParticipants = allEvents
      .filter((e: any) => e.status === "UPCOMING" || e.status === "ONGOING")
      .reduce((sum: number, e: any) => sum + (e.participants?.length || 0), 0);

    // Filter nulls in JS (MongoDB Prisma best practice)
    const budgetSpent = thisMonthList.reduce((sum: number, e: any) => sum + (Number(e.actualCost) || 0), 0);
    const totalBudget = thisMonthList.reduce((sum: number, e: any) => sum + (Number(e.budget) || 0), 0);

    const upcomingList = allEvents
      .filter((e: any) => new Date(e.startDate) >= now)
      .sort((a: any, b: any) => new Date(a.startDate).getTime() - new Date(b.startDate).getTime())
      .slice(0, 12);

    const calendarEvents = [...thisMonthList].sort(
      (a: any, b: any) => new Date(a.startDate).getTime() - new Date(b.startDate).getTime()
    );

    const typeMap: Record<string, number> = {};
    for (const e of allEvents as any[]) {
      typeMap[e.type || "OTHER"] = (typeMap[e.type || "OTHER"] || 0) + 1;
    }
    const typeDistribution = Object.entries(typeMap).map(([name, value]) => ({ name, value }));

    // 6-month trend computed in memory (0 extra DB round-trips!)
    const monthlyTrend: { month: string; events: number }[] = [];
    for (let i = 5; i >= 0; i--) {
      const ms = new Date(now.getFullYear(), now.getMonth() - i, 1);
      const me = new Date(now.getFullYear(), now.getMonth() - i + 1, 0, 23, 59, 59, 999);
      const count = allEvents.filter((e: any) => {
        const d = new Date(e.startDate);
        return d >= sixMonthsAgo && d >= ms && d <= me;
      }).length;
      monthlyTrend.push({ month: ms.toLocaleDateString("en-IN", { month: "short" }), events: count });
    }

    res.json({
      success: true,
      data: {
        stats: {
          totalEvents: allEvents.length,
          upcomingEvents,
          thisMonthEvents: thisMonthList.length,
          holidayCount,
          totalParticipants,
          budgetSpent,
          totalBudget,
        },
        upcomingList,
        allEvents: allEvents.slice(0, 100),
        calendarEvents,
        categories,
        typeDistribution,
        monthlyTrend,
      },
    });
  } catch (error: any) {
    console.error("Event Dashboard Error:", error);
    res.status(500).json({ success: false, message: error.message });
  }
};

/**
 * GET /api/events/calendar?month=YYYY-MM
 * Unified Academic Calendar combining Events + Holidays + Exams (strict tenant + AY isolation!)
 */
export const getAcademicCalendar = async (req: any, res: Response) => {
  try {
    const tenantId = getTenantId(req);
    const ayId = getAyId(req);
    const publicOnly = isStudentOrParent(req) ? { isPublic: true } : {};

    const now = new Date();
    const rawMonth = String(req.query.month || "");
    let year = now.getFullYear();
    let monthIdx = now.getMonth();
    if (/^\d{4}-\d{2}$/.test(rawMonth)) {
      const [y, m] = rawMonth.split("-").map(Number);
      if (y >= 2000 && y <= 2100 && m >= 1 && m <= 12) {
        year = y;
        monthIdx = m - 1;
      }
    }

    const start = new Date(year, monthIdx, 1, 0, 0, 0, 0);
    const end = new Date(year, monthIdx + 1, 0, 23, 59, 59, 999);

    const examWhere: any = {
      tenantId,
      isDeleted: false,
      ...(ayId && ayId !== EMPTY_ID ? { academicYearId: ayId } : {}),
    };

    const [events, holidays, exams] = await Promise.all([
      prisma.event.findMany({
        where: {
          tenantId,
          ...publicOnly,
          startDate: { lte: end },
          endDate: { gte: start },
        },
        include: { category: true },
        orderBy: { startDate: "asc" },
      }),
      prisma.holiday.findMany({
        where: { tenantId, isActive: true, date: { gte: start, lte: end } },
        orderBy: { date: "asc" },
      }),
      prisma.exam.findMany({
        where: examWhere,
        select: { id: true, name: true, type: true, startDate: true, endDate: true, isPublished: true },
        orderBy: { startDate: "asc" },
      }),
    ]);

    const monthExams = (exams as any[]).filter((ex) => {
      if (!ex.startDate) return false;
      const es = new Date(ex.startDate);
      const ee = ex.endDate ? new Date(ex.endDate) : es;
      return es <= end && ee >= start;
    });

    res.json({
      success: true,
      data: {
        month: `${year}-${String(monthIdx + 1).padStart(2, "0")}`,
        year,
        monthIndex: monthIdx,
        events,
        holidays,
        exams: monthExams,
      },
    });
  } catch (error: any) {
    console.error("Academic Calendar Error:", error);
    res.status(500).json({ success: false, message: error.message });
  }
};

/**
 * GET /api/events
 */
export const getAllEvents = async (req: any, res: Response) => {
  try {
    const tenantId = getTenantId(req);
    const { status, type, search, page = "1", limit = "50", from, to } = req.query;

    const pageNum = Math.max(1, parseInt(page as string, 10) || 1);
    const take = Math.min(200, Math.max(1, parseInt(limit as string, 10) || 50));
    const skip = (pageNum - 1) * take;

    const where: any = { tenantId, ...(isStudentOrParent(req) ? { isPublic: true } : {}) };
    if (status && status !== "ALL") where.status = status;
    if (type && type !== "ALL") where.type = type;
    if (search) {
      where.OR = [
        { title: { contains: search as string, mode: "insensitive" } },
        { description: { contains: search as string, mode: "insensitive" } },
        { venue: { contains: search as string, mode: "insensitive" } },
        { organizer: { contains: search as string, mode: "insensitive" } },
      ];
    }
    if (from || to) {
      where.startDate = {};
      if (from) where.startDate.gte = new Date(from as string);
      if (to) {
        const end = new Date(to as string);
        end.setHours(23, 59, 59, 999);
        where.startDate.lte = end;
      }
    }

    const [events, total] = await Promise.all([
      prisma.event.findMany({ where, orderBy: { startDate: "desc" }, skip, take, include: { category: true } }),
      prisma.event.count({ where }),
    ]);

    res.json({
      success: true,
      data: events,
      pagination: { total, page: pageNum, limit: take, totalPages: Math.ceil(total / take) || 1 },
    });
  } catch (error: any) {
    console.error("Get Events Error:", error);
    res.status(500).json({ success: false, message: error.message });
  }
};

/**
 * GET /api/events/:id
 */
export const getEventById = async (req: any, res: Response) => {
  try {
    const tenantId = getTenantId(req);
    const id = req.params.id as string;
    if (!isValidObjectId(id)) return res.status(400).json({ success: false, message: "Invalid event ID" });

    const event = await prisma.event.findFirst({
      where: { id, tenantId, ...(isStudentOrParent(req) ? { isPublic: true } : {}) },
      include: { category: true },
    });
    if (!event) return res.status(404).json({ success: false, message: "Event not found" });
    res.json({ success: true, data: event });
  } catch (error: any) {
    res.status(500).json({ success: false, message: error.message });
  }
};

/**
 * POST /api/events
 */
export const createEvent = async (req: any, res: Response) => {
  try {
    const tenantId = getTenantId(req);
    const {
      title, description, type, startDate, endDate, startTime, endTime,
      venue, organizer, participants, isPublic, budget, actualCost, notes, color, categoryId,
      postToFinance, paymentMode,
    } = req.body;

    if (!title || !startDate || !endDate) {
      return res.status(400).json({ success: false, message: "title, startDate, and endDate are required" });
    }

    const start = new Date(startDate);
    const end = new Date(endDate);
    if (isNaN(start.getTime()) || isNaN(end.getTime())) {
      return res.status(400).json({ success: false, message: "Invalid date format" });
    }
    if (end < start) {
      return res.status(400).json({ success: false, message: "End date cannot be before start date" });
    }

    // Verify categoryId belongs to this tenant if provided
    let safeCategoryId: string | null = null;
    if (categoryId && isValidObjectId(categoryId)) {
      const cat = await prisma.eventCategory.findFirst({ where: { id: categoryId, tenantId } });
      if (cat) safeCategoryId = cat.id;
    }

    const now = new Date();
    let status = "UPCOMING";
    if (start <= now && end >= now) status = "ONGOING";
    if (end < now) status = "COMPLETED";

    const parsedBudget = budget !== undefined && budget !== "" && budget !== null ? Math.max(0, parseFloat(budget) || 0) : null;
    const parsedActualCost = actualCost !== undefined && actualCost !== "" && actualCost !== null ? Math.max(0, parseFloat(actualCost) || 0) : null;

    const event = await prisma.event.create({
      data: {
        tenantId,
        title: String(title).trim(),
        description: description || null,
        type: type || "OTHER",
        startDate: start,
        endDate: end,
        startTime: startTime || null,
        endTime: endTime || null,
        venue: venue || null,
        organizer: organizer || null,
        participants: Array.isArray(participants) ? participants : [],
        isPublic: isPublic ?? true,
        status,
        budget: parsedBudget,
        actualCost: parsedActualCost,
        notes: notes || null,
        color: color || "#4f46e5",
        categoryId: safeCategoryId,
      },
      include: { category: true },
    });

    let financeVoucherNo: string | null = null;
    if (postToFinance && parsedActualCost && parsedActualCost > 0) {
      const exp = await postEventExpenseToFinance({
        tenantId,
        academicYearId: getAyId(req),
        userId: req.user?.userId,
        title: event.title,
        amount: parsedActualCost,
        date: start,
        mode: paymentMode,
        party: organizer || undefined,
        notes: notes || undefined,
      });
      financeVoucherNo = exp?.voucherNo || null;
    }

    res.status(201).json({ success: true, data: { ...event, financeVoucherNo } });
  } catch (error: any) {
    console.error("Create Event Error:", error);
    res.status(500).json({ success: false, message: error.message });
  }
};

/**
 * PUT /api/events/:id — strict field whitelist (prevents tenantId hijack!)
 */
export const updateEvent = async (req: any, res: Response) => {
  try {
    const tenantId = getTenantId(req);
    const id = req.params.id as string;
    if (!isValidObjectId(id)) return res.status(400).json({ success: false, message: "Invalid event ID" });

    const existing = await prisma.event.findFirst({ where: { id, tenantId } });
    if (!existing) return res.status(404).json({ success: false, message: "Event not found" });

    const b = req.body || {};
    const safe: any = {};
    if (b.title !== undefined) safe.title = String(b.title).trim();
    if (b.description !== undefined) safe.description = b.description || null;
    if (b.type !== undefined) safe.type = b.type;
    if (b.status !== undefined && ["UPCOMING", "ONGOING", "COMPLETED", "CANCELLED"].includes(b.status)) safe.status = b.status;
    if (b.startDate !== undefined) safe.startDate = new Date(b.startDate);
    if (b.endDate !== undefined) safe.endDate = new Date(b.endDate);
    if (b.startTime !== undefined) safe.startTime = b.startTime || null;
    if (b.endTime !== undefined) safe.endTime = b.endTime || null;
    if (b.venue !== undefined) safe.venue = b.venue || null;
    if (b.organizer !== undefined) safe.organizer = b.organizer || null;
    if (b.participants !== undefined && Array.isArray(b.participants)) safe.participants = b.participants;
    if (b.isPublic !== undefined) safe.isPublic = Boolean(b.isPublic);
    if (b.budget !== undefined) safe.budget = b.budget === "" || b.budget === null ? null : Math.max(0, parseFloat(b.budget) || 0);
    if (b.actualCost !== undefined) safe.actualCost = b.actualCost === "" || b.actualCost === null ? null : Math.max(0, parseFloat(b.actualCost) || 0);
    if (b.notes !== undefined) safe.notes = b.notes || null;
    if (b.color !== undefined) safe.color = b.color || "#4f46e5";
    if (b.categoryId !== undefined) {
      if (!b.categoryId) safe.categoryId = null;
      else if (isValidObjectId(b.categoryId)) {
        const cat = await prisma.eventCategory.findFirst({ where: { id: b.categoryId, tenantId } });
        if (cat) safe.categoryId = cat.id;
      }
    }

    const event = await prisma.event.update({ where: { id }, data: safe, include: { category: true } });
    res.json({ success: true, data: event });
  } catch (error: any) {
    console.error("Update Event Error:", error);
    res.status(500).json({ success: false, message: error.message });
  }
};

/**
 * DELETE /api/events/:id
 */
export const deleteEvent = async (req: any, res: Response) => {
  try {
    const tenantId = getTenantId(req);
    const id = req.params.id as string;
    if (!isValidObjectId(id)) return res.status(400).json({ success: false, message: "Invalid event ID" });

    const existing = await prisma.event.findFirst({ where: { id, tenantId } });
    if (!existing) return res.status(404).json({ success: false, message: "Event not found" });

    await prisma.event.delete({ where: { id } });
    res.json({ success: true, message: "Event deleted" });
  } catch (error: any) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// ──────────────────────────────────────────────────────────────
// EVENT CATEGORIES (strict tenantId isolation fixed!)
// ──────────────────────────────────────────────────────────────
export const getEventCategories = async (req: any, res: Response) => {
  try {
    const tenantId = getTenantId(req);
    const categories = await prisma.eventCategory.findMany({ where: { tenantId }, orderBy: { name: "asc" } });
    res.json({ success: true, data: categories });
  } catch (error: any) {
    res.status(500).json({ success: false, message: error.message });
  }
};

export const createEventCategory = async (req: any, res: Response) => {
  try {
    const tenantId = getTenantId(req);
    const { name, color, icon } = req.body;
    if (!name?.trim()) return res.status(400).json({ success: false, message: "name is required" });

    const category = await prisma.eventCategory.create({
      data: { tenantId, name: String(name).trim(), color: color || "#4f46e5", icon: icon || null },
    });
    res.status(201).json({ success: true, data: category });
  } catch (error: any) {
    res.status(500).json({ success: false, message: error.message });
  }
};

export const deleteEventCategory = async (req: any, res: Response) => {
  try {
    const tenantId = getTenantId(req);
    const id = req.params.id as string;
    if (!isValidObjectId(id)) return res.status(400).json({ success: false, message: "Invalid category ID" });

    // Strict tenant check (fixes cross-tenant delete vulnerability!)
    const existing = await prisma.eventCategory.findFirst({ where: { id, tenantId } });
    if (!existing) return res.status(404).json({ success: false, message: "Category not found" });

    await prisma.eventCategory.delete({ where: { id } });
    res.json({ success: true, message: "Category deleted" });
  } catch (error: any) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// ──────────────────────────────────────────────────────────────
// HOLIDAYS CRUD (integrated into Academic Calendar!)
// ──────────────────────────────────────────────────────────────
export const getHolidays = async (req: any, res: Response) => {
  try {
    const tenantId = getTenantId(req);
    const holidays = await prisma.holiday.findMany({ where: { tenantId, isActive: true }, orderBy: { date: "asc" } });
    res.json({ success: true, data: holidays });
  } catch (error: any) {
    res.status(500).json({ success: false, message: error.message });
  }
};

export const createHoliday = async (req: any, res: Response) => {
  try {
    const tenantId = getTenantId(req);
    const { name, date, type, isOptional, description } = req.body;
    if (!name?.trim() || !date) return res.status(400).json({ success: false, message: "name and date are required" });

    const holiday = await prisma.holiday.create({
      data: {
        tenantId,
        name: String(name).trim(),
        date: new Date(date),
        type: type || "PUBLIC",
        isOptional: Boolean(isOptional),
        description: description || null,
        isActive: true,
      },
    });
    res.status(201).json({ success: true, data: holiday });
  } catch (error: any) {
    res.status(500).json({ success: false, message: error.message });
  }
};

export const deleteHoliday = async (req: any, res: Response) => {
  try {
    const tenantId = getTenantId(req);
    const id = req.params.id as string;
    if (!isValidObjectId(id)) return res.status(400).json({ success: false, message: "Invalid holiday ID" });

    const existing = await prisma.holiday.findFirst({ where: { id, tenantId } });
    if (!existing) return res.status(404).json({ success: false, message: "Holiday not found" });

    await prisma.holiday.update({ where: { id }, data: { isActive: false } });
    res.json({ success: true, message: "Holiday deleted" });
  } catch (error: any) {
    res.status(500).json({ success: false, message: error.message });
  }
};
