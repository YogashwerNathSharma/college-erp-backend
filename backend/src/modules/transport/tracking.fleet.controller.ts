import { Response } from "express";
import prisma from "../../utils/prisma";

/**
 * LIVE FLEET — latest known GPS position of every vehicle of the logged-in school.
 *   GET /api/transport/tracking/fleet      (transport staff / leadership)
 *   GET /api/transport/tracking/vehicles   (drivers: pick the vehicle they are driving)
 * tenantId comes from the token only. Two queries total (no per-vehicle queries).
 */
const ONLINE_MS = 2 * 60_000;   // updated within 2 min  -> online
const STALE_MS = 10 * 60_000;   // within 10 min         -> delayed signal
const WINDOW_MS = 24 * 3600_000;

export const getFleet = async (req: any, res: Response) => {
  try {
    const tenantId = req.user?.tenantId;
    if (!tenantId) return res.status(400).json({ success: false, message: "Tenant not found" });
    const vehicles = await prisma.vehicle.findMany({
      where: { tenantId, isDeleted: false },
      select: { id: true, vehicleNo: true, driverName: true, driverPhone: true, capacity: true },
      orderBy: { vehicleNo: "asc" },
      take: 500,
    });
    const ids = vehicles.map((v: any) => v.id);
    const rows = ids.length
      ? await prisma.vehicleLocation.findMany({
          where: { tenantId, vehicleId: { in: ids }, timestamp: { gte: new Date(Date.now() - WINDOW_MS) } },
          orderBy: { timestamp: "desc" },
          take: 5000,
          select: { vehicleId: true, latitude: true, longitude: true, speed: true, heading: true, timestamp: true },
        })
      : [];
    const latest = new Map<string, any>();
    for (const r of rows as any[]) if (!latest.has(r.vehicleId)) latest.set(r.vehicleId, r);
    const now = Date.now();
    const data = vehicles.map((v: any) => {
      const l = latest.get(v.id);
      const age = l ? now - new Date(l.timestamp).getTime() : null;
      return {
        id: v.id, vehicleNo: v.vehicleNo, driverName: v.driverName, driverPhone: v.driverPhone, capacity: v.capacity,
        status: age === null ? "no-signal" : age <= ONLINE_MS ? "online" : age <= STALE_MS ? "delayed" : "offline",
        latitude: l?.latitude ?? null, longitude: l?.longitude ?? null,
        speed: l?.speed != null ? Math.round(l.speed) : null, heading: l?.heading ?? null,
        lastUpdate: l?.timestamp ?? null,
      };
    });
    return res.json({ success: true, data, generatedAt: new Date().toISOString() });
  } catch (e: any) {
    console.error("FLEET ERROR:", e);
    return res.status(500).json({ success: false, message: "Could not load live positions" });
  }
};

export const getTrackableVehicles = async (req: any, res: Response) => {
  try {
    const tenantId = req.user?.tenantId;
    if (!tenantId) return res.status(400).json({ success: false, message: "Tenant not found" });
    const data = await prisma.vehicle.findMany({ where: { tenantId, isDeleted: false }, select: { id: true, vehicleNo: true }, orderBy: { vehicleNo: "asc" }, take: 500 });
    return res.json({ success: true, data });
  } catch (e: any) {
    return res.status(500).json({ success: false, message: "Could not load vehicles" });
  }
};
