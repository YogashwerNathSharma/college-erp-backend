import { useCallback, useEffect, useState } from "react";
import axios from "axios";
import { Bell, CheckCheck } from "lucide-react";
import { getFullUrl } from "../../utils/url";

/** Own notifications only (GET /api/notification). No sending, queue or logs for these roles. */
type N = { id: string; title?: string; message?: string; body?: string; isRead: boolean; createdAt: string };
const h = () => ({ Authorization: `Bearer ${localStorage.getItem("token")}` });

export default function MyNotifications() {
  const [items, setItems] = useState<N[]>([]);
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState("");
  const load = useCallback(async () => {
    try {
      const r = await axios.get(getFullUrl("/api/notification"), { headers: h(), params: { limit: 50 } });
      setItems(r.data?.data?.notifications || []); setErr("");
    } catch (e: any) { setErr(e?.response?.data?.message || "Could not load notifications"); }
    finally { setLoading(false); }
  }, []);
  useEffect(() => { load(); }, [load]);
  const read = async (n: N) => {
    if (n.isRead) return;
    setItems((l) => l.map((x) => (x.id === n.id ? { ...x, isRead: true } : x)));
    axios.patch(getFullUrl(`/api/notification/${n.id}/read`), {}, { headers: h() }).catch(() => {});
  };
  const readAll = async () => {
    setItems((l) => l.map((x) => ({ ...x, isRead: true })));
    axios.patch(getFullUrl("/api/notification/read-all"), {}, { headers: h() }).catch(() => {});
  };
  const unread = items.filter((i) => !i.isRead).length;
  return (
    <div className="space-y-3 max-w-2xl">
      <div className="flex items-center justify-between gap-2">
        <h1 className="text-lg font-bold text-gray-900 flex items-center gap-2"><Bell size={18} /> Notifications {unread > 0 && <span className="text-xs px-2 py-0.5 rounded-full bg-red-100 text-red-700">{unread} new</span>}</h1>
        {unread > 0 && <button onClick={readAll} className="flex items-center gap-1 text-sm text-indigo-700 hover:underline"><CheckCheck size={14} /> Mark all read</button>}
      </div>
      {loading ? <p className="text-sm text-gray-500">Loading…</p> : err ? <p className="text-sm text-red-600">{err}</p> : items.length === 0 ? (
        <p className="text-sm text-gray-500">No notifications yet.</p>
      ) : (
        <div className="rounded-xl border border-gray-200 bg-white divide-y divide-gray-100">
          {items.map((n) => (
            <button key={n.id} onClick={() => read(n)} className={`w-full text-left px-3 py-2.5 ${n.isRead ? "" : "bg-indigo-50"}`}>
              <p className={`text-sm ${n.isRead ? "text-gray-700" : "font-semibold text-gray-900"}`}>{n.title || "Notification"}</p>
              {(n.message || n.body) && <p className="text-xs text-gray-600 mt-0.5">{n.message || n.body}</p>}
              <p className="text-[11px] text-gray-400 mt-1">{new Date(n.createdAt).toLocaleString("en-IN")}</p>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
