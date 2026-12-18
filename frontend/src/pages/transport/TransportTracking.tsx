import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import axios from "axios";
import { Bus, MapPin, Navigation, Phone, RefreshCw, Wifi, WifiOff, Radio } from "lucide-react";
import { getFullUrl } from "../../utils/url";

/**
 * LIVE VEHICLE TRACKING (real data).
 *  - Transport staff: live position of every vehicle of their school (GET /api/transport/tracking/fleet, refreshed every 10 s).
 *  - Drivers (and transport staff, for testing): "Share my location" sends this phone's GPS to the selected vehicle.
 * Tenant isolation is enforced by the server (tenantId comes from the login token).
 */
type Vehicle = {
  id: string; vehicleNo: string; driverName: string; driverPhone: string; capacity: number;
  status: "online" | "delayed" | "offline" | "no-signal";
  latitude: number | null; longitude: number | null; speed: number | null; heading: number | null; lastUpdate: string | null;
};
const STATUS: Record<string, { label: string; cls: string }> = {
  online: { label: "Live", cls: "bg-green-100 text-green-700 dark:bg-green-500/20 dark:text-green-300" },
  delayed: { label: "Weak signal", cls: "bg-amber-100 text-amber-700 dark:bg-amber-500/20 dark:text-amber-300" },
  offline: { label: "Offline", cls: "bg-gray-100 text-gray-600 dark:bg-slate-700 dark:text-gray-300" },
  "no-signal": { label: "No GPS yet", cls: "bg-gray-100 text-gray-500 dark:bg-slate-700 dark:text-gray-400" },
};
const ago = (iso: string | null) => {
  if (!iso) return "—";
  const s = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 1000));
  if (s < 60) return `${s}s ago`;
  if (s < 3600) return `${Math.floor(s / 60)} min ago`;
  if (s < 86400) return `${Math.floor(s / 3600)} h ago`;
  return `${Math.floor(s / 86400)} d ago`;
};
const panel = "bg-white dark:bg-slate-800 rounded-lg border border-gray-200 dark:border-slate-700 shadow-sm min-w-0";
const authHeaders = () => ({ Authorization: `Bearer ${localStorage.getItem("token")}` });

export default function TransportTracking() {
  const role = useMemo(() => { try { return String(JSON.parse(localStorage.getItem("user") || "{}")?.role || "").toUpperCase(); } catch { return ""; } }, []);
  const canView = ["ADMIN", "SUPER_ADMIN", "TRANSPORT_MANAGER", "PRINCIPAL", "FOUNDER"].includes(role);
  const canShare = ["DRIVER", "TRANSPORT_MANAGER", "ADMIN"].includes(role);

  const [fleet, setFleet] = useState<Vehicle[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [selected, setSelected] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!canView) { setLoading(false); return; }
    try {
      const r = await axios.get(getFullUrl("/api/transport/tracking/fleet"), { headers: authHeaders(), timeout: 20000 });
      setFleet(r.data?.data || []); setError("");
    } catch (e: any) { setError(e?.response?.data?.message || "Could not load live positions"); }
    finally { setLoading(false); }
  }, [canView]);
  useEffect(() => {
    load();
    const t = setInterval(() => { if (document.visibilityState === "visible") load(); }, 10000);
    return () => clearInterval(t);
  }, [load]);

  const sel = fleet.find((v) => v.id === selected) || fleet.find((v) => v.latitude !== null) || null;
  const mapSrc = sel && sel.latitude !== null && sel.longitude !== null
    ? `https://www.openstreetmap.org/export/embed.html?bbox=${sel.longitude - 0.01}%2C${sel.latitude - 0.007}%2C${sel.longitude + 0.01}%2C${sel.latitude + 0.007}&layer=mapnik&marker=${sel.latitude}%2C${sel.longitude}`
    : "";

  // ── Share my location (driver phone) ──
  const [myVehicles, setMyVehicles] = useState<{ id: string; vehicleNo: string }[]>([]);
  const [shareVehicle, setShareVehicle] = useState("");
  const [sharing, setSharing] = useState(false);
  const [shareMsg, setShareMsg] = useState("");
  const watchId = useRef<number | null>(null);
  const lastSent = useRef(0);
  useEffect(() => {
    if (!canShare) return;
    axios.get(getFullUrl("/api/transport/tracking/vehicles"), { headers: authHeaders() }).then((r) => setMyVehicles(r.data?.data || [])).catch(() => {});
  }, [canShare]);
  const stop = useCallback(() => {
    if (watchId.current !== null) navigator.geolocation.clearWatch(watchId.current);
    watchId.current = null; setSharing(false);
  }, []);
  useEffect(() => stop, [stop]);
  const start = () => {
    if (!shareVehicle) { setShareMsg("Select the vehicle first."); return; }
    if (!navigator.geolocation) { setShareMsg("This device does not support GPS."); return; }
    setShareMsg("Waiting for GPS…"); setSharing(true);
    watchId.current = navigator.geolocation.watchPosition(
      async (pos) => {
        const now = Date.now();
        if (now - lastSent.current < 10000) return; // at most one update per 10 s
        lastSent.current = now;
        try {
          await axios.post(getFullUrl("/api/transport/tracking/location"), {
            vehicleId: shareVehicle, latitude: pos.coords.latitude, longitude: pos.coords.longitude,
            speed: Math.max(0, Math.round((pos.coords.speed || 0) * 3.6)),
            ...(pos.coords.heading != null && !Number.isNaN(pos.coords.heading) ? { heading: Math.round(pos.coords.heading) } : {}),
            ...(pos.coords.accuracy != null ? { accuracy: Math.round(pos.coords.accuracy) } : {}),
          }, { headers: authHeaders() });
          setShareMsg(`Sharing live location • last sent ${new Date().toLocaleTimeString()}`);
        } catch (e: any) { setShareMsg(e?.response?.data?.message || "Could not send location"); }
      },
      (err) => { setShareMsg(err.code === 1 ? "Location permission denied. Allow location in the browser." : "Could not read GPS."); stop(); },
      { enableHighAccuracy: true, maximumAge: 5000, timeout: 20000 }
    );
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-2">
        <h1 className="text-lg font-bold text-gray-900 dark:text-white flex items-center gap-2"><Navigation size={18} /> Live Tracking</h1>
        {canView && <button onClick={load} className="flex items-center gap-1 px-2.5 py-1.5 text-sm rounded-lg border border-gray-200 dark:border-slate-600 text-gray-700 dark:text-gray-200 hover:bg-gray-100 dark:hover:bg-slate-700"><RefreshCw size={14} /> Refresh</button>}
      </div>

      {canShare && (
        <div className={`${panel} p-3 space-y-2`}>
          <p className="font-semibold text-sm text-gray-900 dark:text-white flex items-center gap-2"><Radio size={15} /> Share this phone's GPS</p>
          <div className="flex flex-wrap items-center gap-2">
            <select value={shareVehicle} onChange={(e) => setShareVehicle(e.target.value)} disabled={sharing} className="flex-1 min-w-[180px] rounded-lg border border-gray-300 dark:border-slate-600 bg-white dark:bg-slate-800 px-3 py-2 text-sm text-gray-900 dark:text-white">
              <option value="">Select vehicle…</option>
              {myVehicles.map((v) => <option key={v.id} value={v.id}>{v.vehicleNo}</option>)}
            </select>
            {!sharing
              ? <button onClick={start} className="px-4 py-2 rounded-lg bg-green-600 hover:bg-green-700 text-white text-sm font-semibold">Start sharing</button>
              : <button onClick={() => { stop(); setShareMsg("Stopped."); }} className="px-4 py-2 rounded-lg bg-red-600 hover:bg-red-700 text-white text-sm font-semibold">Stop</button>}
          </div>
          {shareMsg && <p className="text-xs text-gray-600 dark:text-gray-300">{shareMsg}</p>}
          <p className="text-xs text-gray-500 dark:text-gray-400">Keep this page open and the screen on while driving. GPS needs HTTPS (or localhost).</p>
        </div>
      )}

      {!canView ? (
        !canShare && <p className="text-sm text-gray-500">You do not have access to live positions.</p>
      ) : loading ? <p className="text-sm text-gray-500">Loading…</p> : error ? <p className="text-sm text-red-600">{error}</p> : fleet.length === 0 ? (
        <p className="text-sm text-gray-500">No vehicles added yet.</p>
      ) : (
        <div className="grid lg:grid-cols-5 gap-4">
          <div className={`${panel} lg:col-span-3 overflow-hidden`}>
            {mapSrc ? (
              <>
                <iframe key={mapSrc} title="Vehicle position" src={mapSrc} className="w-full h-72 sm:h-96 border-0" loading="lazy" />
                <div className="p-2 text-xs text-gray-600 dark:text-gray-300 flex flex-wrap items-center justify-between gap-2">
                  <span><b>{sel!.vehicleNo}</b> • {ago(sel!.lastUpdate)}{sel!.speed !== null ? ` • ${sel!.speed} km/h` : ""}</span>
                  <a className="text-blue-600 dark:text-blue-400 hover:underline" target="_blank" rel="noreferrer" href={`https://www.google.com/maps?q=${sel!.latitude},${sel!.longitude}`}>Open in Google Maps</a>
                </div>
              </>
            ) : <div className="h-72 flex flex-col items-center justify-center gap-2 text-sm text-gray-500"><MapPin /> No vehicle has sent a GPS position yet.</div>}
          </div>

          <div className={`${panel} lg:col-span-2 divide-y divide-gray-100 dark:divide-slate-700 max-h-[28rem] overflow-y-auto`}>
            {fleet.map((v) => {
              const st = STATUS[v.status];
              return (
                <button key={v.id} type="button" onClick={() => setSelected(v.id)} className={`w-full text-left p-3 flex items-start gap-3 hover:bg-gray-50 dark:hover:bg-slate-700/50 ${sel?.id === v.id ? "bg-indigo-50 dark:bg-slate-700" : ""}`}>
                  <Bus size={18} className="mt-0.5 text-amber-600 flex-none" />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <p className="font-semibold text-sm text-gray-900 dark:text-white truncate">{v.vehicleNo}</p>
                      <span className={`px-2 py-0.5 rounded-full text-[11px] font-semibold flex items-center gap-1 ${st.cls}`}>{v.status === "online" ? <Wifi size={11} /> : <WifiOff size={11} />}{st.label}</span>
                    </div>
                    <p className="text-xs text-gray-500 dark:text-gray-400 truncate">{v.driverName}{v.speed !== null ? ` • ${v.speed} km/h` : ""} • {ago(v.lastUpdate)}</p>
                    {v.driverPhone && <a href={`tel:${v.driverPhone}`} onClick={(e) => e.stopPropagation()} className="text-xs text-blue-600 dark:text-blue-400 inline-flex items-center gap-1"><Phone size={11} /> {v.driverPhone}</a>}
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
