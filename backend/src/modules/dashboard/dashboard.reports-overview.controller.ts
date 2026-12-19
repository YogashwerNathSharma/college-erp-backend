import { Request, Response } from "express";
import prisma from "../../utils/prisma";
import { buildHealth } from "./dashboard.health.controller";

/**
 * REPORTS OVERVIEW  —  GET /api/dashboard/reports-overview
 *
 * Feeds the single, shared Reports page that BOTH Admin and Founder use (no duplicate
 * pages — same endpoint, same component). Reuses `buildHealth()` (Money/Academics/Staff/
 * Pending-work — already tenant+year isolated, already cached) and adds a few cheap,
 * count-only queries for the modules health doesn't cover (Transport/Library/Assets/Audit).
 *
 * Every number is real — nothing here is invented. If a module simply has no records yet,
 * it reports 0, not a guess.
 *
 * Security: tenantId from the token only; academicYearId from resolveAcademicYear only
 * (never trusts the raw query string). Role gate matches dashboard/health.
 */

const ALLOWED_ROLES = new Set(["ADMIN", "TENANT_ADMIN", "PRINCIPAL", "FOUNDER"]);
const IST = 5.5 * 60 * 60 * 1000;
const DAY = 86400000;
const istMidnight = (offsetDays = 0) => {
  const d = new Date(Date.now() + IST);
  d.setUTCHours(0, 0, 0, 0);
  return new Date(d.getTime() - IST + offsetDays * DAY);
};

const safe = async <T,>(label: string, p: Promise<T>, fallback: T, warnings: string[]): Promise<T> => {
  try {
    return await p;
  } catch (e: any) {
    console.warn(`REPORTS OVERVIEW [${label}] failed:`, e?.message?.split("\n").slice(-1)[0] || e);
    warnings.push(label);
    return fallback;
  }
};

const CACHE_MS = 60_000;
const cache = new Map<string, { at: number; body: any }>();
const inflight = new Map<string, Promise<any>>();

export const getReportsOverview = async (req: Request, res: Response) => {
  const user: any = req.user || {};
  const tenantId: string | undefined = user.tenantId;
  if (!tenantId) return res.status(400).json({ success: false, message: "Tenant not found" });
  if (!ALLOWED_ROLES.has(String(user.role || "").toUpperCase())) {
    return res.status(403).json({ success: false, message: "Not allowed" });
  }
  const academicYearId: string | undefined = (req as any).academicYearId || undefined;
  const key = `${tenantId}|${academicYearId || "-"}`;
  const fresh = req.query.fresh === "1";

  const hit = cache.get(key);
  if (!fresh && hit && Date.now() - hit.at < CACHE_MS) return res.json(hit.body);

  try {
    let p = inflight.get(key);
    if (!p) {
      p = buildOverview(tenantId, academicYearId).finally(() => inflight.delete(key));
      inflight.set(key, p);
    }
    const body = await p;
    cache.set(key, { at: Date.now(), body });
    if (cache.size > 300) cache.delete(cache.keys().next().value as string);
    return res.json(body);
  } catch (err: any) {
    console.error("REPORTS OVERVIEW ERROR:", err);
    return res.status(500).json({ success: false, message: "Could not load reports overview" });
  }
};

const buildOverview = async (tenantId: string, academicYearId?: string) => {
  const warnings: string[] = [];
  const today = istMidnight(0);
  const tomorrow = istMidnight(1);
  const soon = istMidnight(30); // next 30 days — "expiring soon" window

  const [health, vehicleTotal, vehicleExpiring, bookTotal, bookOverdue, assetTotal, assetGood, auditToday, loginFailedToday] = await Promise.all([
    buildHealth(tenantId, academicYearId),
    safe("vehicleTotal", prisma.vehicle.count({ where: { tenantId, status: "ACTIVE" } as any }), 0, warnings),
    safe(
      "vehicleExpiring",
      prisma.vehicle.count({
        where: {
          tenantId,
          status: "ACTIVE",
          OR: [{ insuranceExpiry: { lt: soon } }, { fitnessExpiry: { lt: soon } }, { permitExpiry: { lt: soon } }],
        } as any,
      }),
      0,
      warnings
    ),
    safe("bookTotal", prisma.book.count({ where: { tenantId, isDeleted: false } as any }), 0, warnings),
    safe("bookOverdue", prisma.bookIssue.count({ where: { tenantId, isDeleted: false, status: "ISSUED", dueDate: { lt: today } } as any }), 0, warnings),
    safe("assetTotal", prisma.asset.count({ where: { tenantId, isDeleted: false, isActive: true } as any }), 0, warnings),
    safe("assetGood", prisma.asset.count({ where: { tenantId, isDeleted: false, isActive: true, condition: { in: ["NEW", "GOOD"] } } as any }), 0, warnings),
    safe("auditToday", prisma.auditLog.count({ where: { tenantId, createdAt: { gte: today, lt: tomorrow } } as any }), 0, warnings),
    safe("loginFailedToday", prisma.loginHistory.count({ where: { tenantId, isSuccessful: false, createdAt: { gte: today, lt: tomorrow } } as any }), 0, warnings),
  ]);

  const h = (health as any).data;
  const pct = (a: number, b: number) => (b > 0 ? Math.round((a / b) * 1000) / 10 : null);

  // Every module below becomes one accordion row on the Reports page. "status" drives the
  // red/amber/green pill — the thresholds are stated in `rules` so nobody has to guess why.
  const modules = [
    {
      key: "money",
      title: "Money",
      icon: "IndianRupee",
      a: h.financial.collected,
      aLabel: "Collected",
      b: h.financial.outstanding,
      bLabel: "Still due",
      status: h.financial.demand > 0 && h.financial.collectionPercent !== null && h.financial.collectionPercent < 40 ? "bad" : h.financial.outstanding > 0 ? "watch" : "good",
      link: "/founder/finance",
      plain: `${h.financial.collectionPercent ?? 0}% of billed fee collected so far; ${Math.round(h.financial.outstanding).toLocaleString("en-IN")} still owed by parents.`,
    },
    {
      key: "academics",
      title: "Academics",
      icon: "GraduationCap",
      a: h.academic.attendance.weekPercent,
      aLabel: "Attendance (7d) %",
      b: h.academic.exams.endedNotPublished,
      bLabel: "Exams unpublished",
      status: h.academic.exams.endedNotPublished > 0 ? "watch" : h.academic.attendance.weekPercent !== null && h.academic.attendance.weekPercent < 75 ? "watch" : "good",
      link: "/founder/class",
      plain: `${h.academic.exams.published} of ${h.academic.exams.total} exams published. ${h.academic.exams.endedNotPublished} have ended but aren't published yet.`,
    },
    {
      key: "staff",
      title: "Staff",
      icon: "Users",
      a: h.staff.presentPercent,
      aLabel: "Present today %",
      b: h.staff.pendingLeaves,
      bLabel: "Pending leaves",
      status: h.staff.total > 0 && h.staff.presentPercent !== null && h.staff.presentPercent < 60 ? "bad" : h.staff.pendingLeaves > 0 ? "watch" : "good",
      link: "/hr/attendance",
      plain: `${h.staff.present} of ${h.staff.total} staff present today. ${h.staff.pendingLeaves} leave request(s) waiting on a decision.`,
    },
    {
      key: "pending",
      title: "Pending work",
      icon: "ClipboardCheck",
      a: h.operations.pendingApprovals,
      aLabel: "Approvals waiting",
      b: h.operations.unmarkedSections,
      bLabel: "Sections not marked",
      status: h.operations.pendingApprovals > 5 ? "bad" : h.operations.pendingApprovals > 0 || h.operations.unmarkedSections > 0 ? "watch" : "good",
      link: "/approvals",
      plain: `${h.operations.pendingApprovals} approval(s) waiting. ${h.operations.unmarkedSections} section(s) haven't marked today's attendance.`,
    },
    {
      key: "transport",
      title: "Transport",
      icon: "Bus",
      a: vehicleTotal,
      aLabel: "Active vehicles",
      b: vehicleExpiring,
      bLabel: "Docs expiring (30d)",
      status: vehicleExpiring > 0 ? "watch" : "good",
      link: "/transport?tab=vehicles",
      plain: `${vehicleTotal} active vehicle(s). ${vehicleExpiring} have insurance/fitness/permit expiring within 30 days.`,
    },
    {
      key: "library",
      title: "Library",
      icon: "BookOpen",
      a: bookTotal,
      aLabel: "Books in stock",
      b: bookOverdue,
      bLabel: "Overdue returns",
      status: bookOverdue > 10 ? "watch" : "good",
      link: "/library?tab=reports",
      plain: `${bookTotal} book title(s) in stock. ${bookOverdue} issued copies are overdue for return.`,
    },
    {
      key: "assets",
      title: "Assets",
      icon: "Package",
      a: assetTotal,
      aLabel: "Total assets",
      b: pct(assetGood, assetTotal),
      bLabel: "Good condition %",
      status: assetTotal === 0 ? "watch" : pct(assetGood, assetTotal)! < 60 ? "watch" : "good",
      link: "/inventory/assets",
      plain: assetTotal === 0 ? "No assets recorded in inventory yet." : `${assetGood} of ${assetTotal} assets are in good/new condition.`,
    },
    {
      key: "audit",
      title: "Audit / Security",
      icon: "Shield",
      a: auditToday,
      aLabel: "Actions today",
      b: loginFailedToday,
      bLabel: "Failed logins today",
      status: loginFailedToday > 5 ? "bad" : loginFailedToday > 0 ? "watch" : "good",
      link: "/audit",
      plain: `${auditToday} action(s) logged today. ${loginFailedToday} failed login attempt(s) today.`,
    },
  ];

  const counts = { bad: modules.filter((m) => m.status === "bad").length, watch: modules.filter((m) => m.status === "watch").length, good: modules.filter((m) => m.status === "good").length };
  const score = Math.round(((counts.good + counts.watch * 0.5) / modules.length) * 100);

  return {
    success: true,
    data: {
      generatedAt: new Date().toISOString(),
      academicYearId: academicYearId || null,
      warnings,
      score,
      counts,
      modules,
      rules:
        "Each module's status: red = a serious threshold is crossed (e.g. staff present <60%, 5+ failed logins), amber = something needs a look, green = normal. Transport/Library/Assets/Audit use simple counts from their own records; Money/Academics/Staff/Pending work reuse the same calculation as the School Health widget.",
    },
  };
};
