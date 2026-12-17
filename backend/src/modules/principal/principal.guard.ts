// Tenant isolation guard for the Principal portal (separate file so it can be unit-tested with a fake db).
export const makeTenantGuard = (db: { academicYear: { findFirst: (a: any) => Promise<any> } }) =>
  async (req: any, res: any, next: any) => {
    try {
      const tid = String(req.tenantId || req.user?.tenantId || "");
      if (!tid) return res.status(403).json({ success: false, message: "Tenant not resolved" });
      if (req.user?.tenantId && String(req.user.tenantId) !== tid) return res.status(403).json({ success: false, message: "Cross-tenant access denied" });
      const ay = String(req.academicYearId || req.query?.academicYearId || req.headers?.["x-academic-year-id"] || "");
      if (ay) {
        const ok = await db.academicYear.findFirst({ where: { id: ay, tenantId: tid }, select: { id: true } });
        if (!ok) return res.status(403).json({ success: false, message: "Invalid academic year for this school" });
      }
      return next();
    } catch { return res.status(400).json({ success: false, message: "Invalid request" }); }
  };
