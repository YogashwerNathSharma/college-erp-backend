import React, { useEffect, useState } from "react";
import axios from "axios";
import toast from "react-hot-toast";
import { Link, useNavigate } from "react-router-dom";
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  PieChart,
  Pie,
  Cell,
} from "recharts";
import {
  Calendar,
  CalendarDays,
  Plus,
  Pencil,
  Trash2,
  X,
  MapPin,
  Users,
  IndianRupee,
  Tag,
  Printer,
  Download,
  RefreshCw,
  Search,
  Palmtree,
} from "lucide-react";
import { money, fmtDate, escapeHtml, MODES, exportRowsToExcel, printFinanceDocument, safeApiError } from "../finance/financeFormat";

const EVENT_TYPES = ["ACADEMIC", "CULTURAL", "SPORTS", "HOLIDAY", "EXAM", "MEETING", "OTHER"];
const STATUS_BADGE: Record<string, string> = {
  UPCOMING: "bg-blue-50 text-blue-700 border-blue-200",
  ONGOING: "bg-emerald-50 text-emerald-700 border-emerald-200",
  COMPLETED: "bg-slate-100 text-slate-600 border-slate-200",
  CANCELLED: "bg-rose-50 text-rose-700 border-rose-200",
};
const CHART_COLORS = ["#4f46e5", "#10b981", "#f59e0b", "#ef4444", "#06b6d4", "#8b5cf6", "#ec4899"];

const emptyForm = () => ({
  title: "",
  description: "",
  type: "ACADEMIC",
  startDate: new Date().toISOString().slice(0, 10),
  endDate: new Date().toISOString().slice(0, 10),
  startTime: "",
  endTime: "",
  venue: "",
  organizer: "",
  isPublic: true,
  budget: "",
  actualCost: "",
  notes: "",
  color: "#4f46e5",
  categoryId: "",
  status: "UPCOMING",
  postToFinance: false,
  paymentMode: "CASH",
});

const EventDashboard: React.FC = () => {
  const navigate = useNavigate();
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [typeFilter, setTypeFilter] = useState("ALL");

  // Event modal
  const [showModal, setShowModal] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState(emptyForm());
  const [saving, setSaving] = useState(false);

  // Category modal
  const [showCatModal, setShowCatModal] = useState(false);
  const [catName, setCatName] = useState("");
  const [catColor, setCatColor] = useState("#4f46e5");

  const load = async () => {
    try {
      setLoading(true);
      const res = await axios.get("/api/events/dashboard");
      setData(res.data.data);
    } catch (err: any) {
      toast.error(safeApiError(err, "Failed to load events dashboard"));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const events: any[] = data?.allEvents || [];
  const filteredEvents = events.filter((e) => {
    if (typeFilter !== "ALL" && e.type !== typeFilter) return false;
    if (search.trim()) {
      const q = search.toLowerCase();
      return (
        String(e.title || "").toLowerCase().includes(q) ||
        String(e.venue || "").toLowerCase().includes(q) ||
        String(e.organizer || "").toLowerCase().includes(q)
      );
    }
    return true;
  });

  const openCreate = () => {
    setEditingId(null);
    setForm(emptyForm());
    setShowModal(true);
  };

  const openEdit = (e: any) => {
    setEditingId(e.id);
    setForm({
      title: e.title || "",
      description: e.description || "",
      type: e.type || "OTHER",
      startDate: e.startDate ? new Date(e.startDate).toISOString().slice(0, 10) : "",
      endDate: e.endDate ? new Date(e.endDate).toISOString().slice(0, 10) : "",
      startTime: e.startTime || "",
      endTime: e.endTime || "",
      venue: e.venue || "",
      organizer: e.organizer || "",
      isPublic: e.isPublic ?? true,
      budget: e.budget != null ? String(e.budget) : "",
      actualCost: e.actualCost != null ? String(e.actualCost) : "",
      notes: e.notes || "",
      color: e.color || "#4f46e5",
      categoryId: e.categoryId || "",
      status: e.status || "UPCOMING",
      postToFinance: false,
      paymentMode: "CASH",
    });
    setShowModal(true);
  };

  const handleSave = async (ev: React.FormEvent) => {
    ev.preventDefault();
    if (!form.title.trim()) return toast.error("Event title is required");
    try {
      setSaving(true);
      if (editingId) {
        await axios.put(`/api/events/${editingId}`, form);
        toast.success("Event updated");
      } else {
        const res = await axios.post("/api/events", form);
        const v = res.data.data?.financeVoucherNo;
        toast.success(v ? `Event created & cost posted to Finance (${v})` : "Event created");
      }
      setShowModal(false);
      load();
    } catch (err: any) {
      toast.error(safeApiError(err, "Failed to save event"));
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id: string) => {
    if (!window.confirm("Delete this event?")) return;
    try {
      await axios.delete(`/api/events/${id}`);
      toast.success("Event deleted");
      load();
    } catch (err: any) {
      toast.error(safeApiError(err, "Failed to delete event"));
    }
  };

  const handleAddCategory = async (ev: React.FormEvent) => {
    ev.preventDefault();
    if (!catName.trim()) return;
    try {
      await axios.post("/api/events/categories", { name: catName.trim(), color: catColor });
      toast.success("Category added");
      setCatName("");
      load();
    } catch (err: any) {
      toast.error(safeApiError(err, "Failed to add category"));
    }
  };

  const handleDeleteCategory = async (id: string) => {
    try {
      await axios.delete(`/api/events/categories/${id}`);
      toast.success("Category deleted");
      load();
    } catch (err: any) {
      toast.error(safeApiError(err, "Failed to delete category"));
    }
  };

  const handlePrint = async () => {
    const esc = escapeHtml;
    const html = `
      <table><thead><tr><th>Title</th><th>Type</th><th>Dates</th><th>Venue</th><th>Organizer</th><th class="text-right">Budget</th><th class="text-right">Actual</th><th>Status</th></tr></thead>
      <tbody>${filteredEvents.map((e) => `<tr><td>${esc(e.title)}</td><td>${esc(e.type)}</td><td>${esc(fmtDate(e.startDate))} – ${esc(fmtDate(e.endDate))}</td><td>${esc(e.venue || "—")}</td><td>${esc(e.organizer || "—")}</td><td class="text-right">${esc(money(e.budget))}</td><td class="text-right">${esc(money(e.actualCost))}</td><td>${esc(e.status)}</td></tr>`).join("")}</tbody></table>`;
    await printFinanceDocument("Events & Activities Report", html, { orientation: "landscape" });
  };

  const stats = data?.stats || {};

  return (
    <div className="p-4 md:p-6 space-y-6 max-w-[1550px] mx-auto">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Events & Activities</h1>
          <p className="text-sm text-slate-500 mt-1">Manage school events, budgets, categories & holidays synced with Academic Calendar and Finance.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button onClick={load} className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 bg-white text-sm font-medium text-slate-700 hover:bg-slate-50">
            <RefreshCw size={15} className={loading ? "animate-spin" : ""} /> Refresh
          </button>
          <button onClick={() => setShowCatModal(true)} className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 bg-white text-sm font-medium text-slate-700 hover:bg-slate-50">
            <Tag size={15} /> Categories
          </button>
          <button onClick={() => navigate("/academic-calendar")} className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-indigo-200 bg-indigo-50 text-sm font-medium text-indigo-700 hover:bg-indigo-100">
            <Calendar size={15} /> Open Calendar
          </button>
          <button onClick={() => exportRowsToExcel(filteredEvents.map((e) => ({ Title: e.title, Type: e.type, Start: fmtDate(e.startDate), End: fmtDate(e.endDate), Venue: e.venue || "", Organizer: e.organizer || "", Budget: e.budget || 0, ActualCost: e.actualCost || 0, Status: e.status })), "events-report.xlsx", "Events")} className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-emerald-200 bg-emerald-50 text-sm font-medium text-emerald-700">
            <Download size={15} /> Excel
          </button>
          <button onClick={handlePrint} className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 bg-white text-sm font-medium text-slate-700">
            <Printer size={15} /> Print
          </button>
          <button onClick={openCreate} className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-indigo-600 text-white text-sm font-semibold hover:bg-indigo-700">
            <Plus size={16} /> Create Event
          </button>
        </div>
      </div>

      {/* KPIs */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">
        <div className="bg-white rounded-2xl border border-slate-200 p-4 flex items-center justify-between">
          <div><div className="text-xs text-slate-500 font-medium">Upcoming Events</div><div className="text-2xl font-bold text-slate-900 mt-1">{stats.upcomingEvents || 0}</div></div>
          <div className="w-10 h-10 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center"><CalendarDays size={20} /></div>
        </div>
        <div className="bg-white rounded-2xl border border-slate-200 p-4 flex items-center justify-between">
          <div><div className="text-xs text-slate-500 font-medium">This Month</div><div className="text-2xl font-bold text-slate-900 mt-1">{stats.thisMonthEvents || 0}</div></div>
          <div className="w-10 h-10 rounded-xl bg-indigo-50 text-indigo-600 flex items-center justify-center"><Calendar size={20} /></div>
        </div>
        <Link to="/academic-calendar" className="bg-white rounded-2xl border border-slate-200 p-4 flex items-center justify-between hover:border-amber-300">
          <div><div className="text-xs text-slate-500 font-medium">Holidays This Month</div><div className="text-2xl font-bold text-amber-700 mt-1">{stats.holidayCount || 0}</div></div>
          <div className="w-10 h-10 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center"><Palmtree size={20} /></div>
        </Link>
        <div className="bg-white rounded-2xl border border-slate-200 p-4 flex items-center justify-between">
          <div><div className="text-xs text-slate-500 font-medium">Participants</div><div className="text-2xl font-bold text-slate-900 mt-1">{stats.totalParticipants || 0}</div></div>
          <div className="w-10 h-10 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center"><Users size={20} /></div>
        </div>
        <div className="bg-white rounded-2xl border border-slate-200 p-4 flex items-center justify-between">
          <div><div className="text-xs text-slate-500 font-medium">Month Cost / Budget</div><div className="text-lg font-bold text-slate-900 mt-1 tabular-nums">{money(stats.budgetSpent)}</div><div className="text-[11px] text-slate-400">Budget: {money(stats.totalBudget)}</div></div>
          <div className="w-10 h-10 rounded-xl bg-rose-50 text-rose-600 flex items-center justify-center"><IndianRupee size={20} /></div>
        </div>
      </div>

      {/* Charts */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <div className="lg:col-span-7 bg-white rounded-2xl border border-slate-200 p-5">
          <h3 className="text-sm font-bold text-slate-900 mb-3">Monthly Event Trend (Last 6 Months)</h3>
          <div className="h-56">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={data?.monthlyTrend || []}>
                <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" />
                <XAxis dataKey="month" tick={{ fontSize: 11, fill: "#64748b" }} />
                <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: "#64748b" }} />
                <Tooltip />
                <Area type="monotone" dataKey="events" name="Events" stroke="#4f46e5" fill="#e0e7ff" strokeWidth={2} />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>
        <div className="lg:col-span-5 bg-white rounded-2xl border border-slate-200 p-5">
          <h3 className="text-sm font-bold text-slate-900 mb-3">Event Type Mix</h3>
          {(data?.typeDistribution?.length || 0) === 0 ? (
            <div className="h-56 flex items-center justify-center text-sm text-slate-400">No events yet</div>
          ) : (
            <div className="h-44">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie data={data.typeDistribution} dataKey="value" nameKey="name" innerRadius={38} outerRadius={68} paddingAngle={2}>
                    {data.typeDistribution.map((_: any, i: number) => <Cell key={i} fill={CHART_COLORS[i % CHART_COLORS.length]} />)}
                  </Pie>
                  <Tooltip />
                </PieChart>
              </ResponsiveContainer>
            </div>
          )}
          <div className="flex flex-wrap gap-3 justify-center mt-2">
            {(data?.typeDistribution || []).map((t: any, i: number) => (
              <span key={t.name} className="inline-flex items-center gap-1.5 text-xs text-slate-600">
                <span className="w-2.5 h-2.5 rounded-full" style={{ background: CHART_COLORS[i % CHART_COLORS.length] }} />
                {t.name}: <b>{t.value}</b>
              </span>
            ))}
          </div>
        </div>
      </div>

      {/* Filters + Table */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
        <div className="p-4 border-b border-slate-100 flex flex-wrap items-center gap-3">
          <div className="relative flex-1 min-w-[200px] max-w-sm">
            <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search events, venue, organizer…" className="w-full pl-9 pr-3 py-2 border border-slate-200 rounded-lg text-sm" />
          </div>
          <select value={typeFilter} onChange={(e) => setTypeFilter(e.target.value)} className="border border-slate-200 rounded-lg px-3 py-2 text-sm">
            <option value="ALL">All Types</option>
            {EVENT_TYPES.map((t) => <option key={t} value={t}>{t}</option>)}
          </select>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-slate-50 text-slate-600 text-xs uppercase">
              <tr>
                <th className="text-left px-4 py-3">Event</th>
                <th className="text-left px-4 py-3">Type</th>
                <th className="text-left px-4 py-3">Date / Time</th>
                <th className="text-left px-4 py-3">Venue</th>
                <th className="text-right px-4 py-3">Budget / Actual</th>
                <th className="text-center px-4 py-3">Status</th>
                <th className="text-right px-4 py-3">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading && !data ? (
                <tr><td colSpan={7} className="text-center py-10 text-slate-400">Loading events…</td></tr>
              ) : filteredEvents.length === 0 ? (
                <tr><td colSpan={7} className="text-center py-10 text-slate-400">No events found. Click "Create Event" to add one.</td></tr>
              ) : (
                filteredEvents.map((e) => (
                  <tr key={e.id} className="hover:bg-slate-50/70">
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-2">
                        <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ background: e.color || "#4f46e5" }} />
                        <div>
                          <div className="font-semibold text-slate-900">{e.title}</div>
                          <div className="text-xs text-slate-400">{e.organizer || (e.isPublic ? "Public" : "Staff Only")}</div>
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-3 text-xs font-medium text-slate-600">{e.type}</td>
                    <td className="px-4 py-3 whitespace-nowrap text-slate-600">
                      <div>{fmtDate(e.startDate)}{e.endDate !== e.startDate ? ` – ${fmtDate(e.endDate)}` : ""}</div>
                      {(e.startTime || e.endTime) && <div className="text-[11px] text-slate-400">{e.startTime || ""} {e.endTime ? `– ${e.endTime}` : ""}</div>}
                    </td>
                    <td className="px-4 py-3 text-slate-600">{e.venue ? <span className="inline-flex items-center gap-1"><MapPin size={12} /> {e.venue}</span> : "—"}</td>
                    <td className="px-4 py-3 text-right tabular-nums text-xs">
                      <div className="font-semibold text-slate-800">{e.actualCost != null ? money(e.actualCost) : "—"}</div>
                      {e.budget != null && <div className="text-slate-400">Budget {money(e.budget)}</div>}
                    </td>
                    <td className="px-4 py-3 text-center">
                      <span className={`px-2 py-0.5 rounded-full text-[11px] font-semibold border ${STATUS_BADGE[e.status] || STATUS_BADGE.UPCOMING}`}>{e.status}</span>
                    </td>
                    <td className="px-4 py-3 text-right whitespace-nowrap space-x-2">
                      <button onClick={() => openEdit(e)} className="text-indigo-600 hover:text-indigo-800"><Pencil size={15} /></button>
                      <button onClick={() => handleDelete(e.id)} className="text-rose-500 hover:text-rose-700"><Trash2 size={15} /></button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Create / Edit Event Modal */}
      {showModal && (
        <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-2xl w-full max-w-xl p-6 shadow-xl max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-lg font-bold text-slate-900">{editingId ? "Edit Event" : "Create Event"}</h2>
              <button onClick={() => setShowModal(false)} className="text-slate-400 hover:text-slate-700"><X size={18} /></button>
            </div>
            <form onSubmit={handleSave} className="space-y-3">
              <input value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} placeholder="Event Title *" className="w-full border border-slate-200 rounded-lg px-3 py-2 text-sm" required />
              <div className="grid grid-cols-2 gap-3">
                <select value={form.type} onChange={(e) => setForm({ ...form, type: e.target.value })} className="border border-slate-200 rounded-lg px-3 py-2 text-sm">
                  {EVENT_TYPES.map((t) => <option key={t} value={t}>{t}</option>)}
                </select>
                <select value={form.categoryId} onChange={(e) => setForm({ ...form, categoryId: e.target.value })} className="border border-slate-200 rounded-lg px-3 py-2 text-sm">
                  <option value="">No Category</option>
                  {(data?.categories || []).map((c: any) => <option key={c.id} value={c.id}>{c.name}</option>)}
                </select>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div><label className="text-[11px] text-slate-500">Start Date *</label><input type="date" value={form.startDate} onChange={(e) => setForm({ ...form, startDate: e.target.value })} className="w-full border border-slate-200 rounded-lg px-3 py-2 text-sm" required /></div>
                <div><label className="text-[11px] text-slate-500">End Date *</label><input type="date" value={form.endDate} onChange={(e) => setForm({ ...form, endDate: e.target.value })} className="w-full border border-slate-200 rounded-lg px-3 py-2 text-sm" required /></div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <input type="time" value={form.startTime} onChange={(e) => setForm({ ...form, startTime: e.target.value })} className="border border-slate-200 rounded-lg px-3 py-2 text-sm" />
                <input type="time" value={form.endTime} onChange={(e) => setForm({ ...form, endTime: e.target.value })} className="border border-slate-200 rounded-lg px-3 py-2 text-sm" />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <input value={form.venue} onChange={(e) => setForm({ ...form, venue: e.target.value })} placeholder="Venue" className="border border-slate-200 rounded-lg px-3 py-2 text-sm" />
                <input value={form.organizer} onChange={(e) => setForm({ ...form, organizer: e.target.value })} placeholder="Organizer" className="border border-slate-200 rounded-lg px-3 py-2 text-sm" />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <input type="number" min="0" step="0.01" value={form.budget} onChange={(e) => setForm({ ...form, budget: e.target.value })} placeholder="Budget (₹)" className="border border-slate-200 rounded-lg px-3 py-2 text-sm" />
                <input type="number" min="0" step="0.01" value={form.actualCost} onChange={(e) => setForm({ ...form, actualCost: e.target.value })} placeholder="Actual Cost (₹)" className="border border-slate-200 rounded-lg px-3 py-2 text-sm" />
              </div>
              <div className="flex items-center justify-between gap-3 text-sm">
                <label className="flex items-center gap-2 text-slate-700"><input type="checkbox" checked={form.isPublic} onChange={(e) => setForm({ ...form, isPublic: e.target.checked })} /> Visible to Students & Parents</label>
                <input type="color" value={form.color} onChange={(e) => setForm({ ...form, color: e.target.value })} className="w-10 h-8 rounded border border-slate-200" />
              </div>
              {editingId && (
                <select value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value })} className="w-full border border-slate-200 rounded-lg px-3 py-2 text-sm">
                  {["UPCOMING", "ONGOING", "COMPLETED", "CANCELLED"].map((s) => <option key={s} value={s}>{s}</option>)}
                </select>
              )}
              <textarea value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} placeholder="Description" className="w-full border border-slate-200 rounded-lg px-3 py-2 text-sm" rows={2} />
              {!editingId && (
                <div className="rounded-xl bg-indigo-50 border border-indigo-200 p-3 flex flex-wrap items-center justify-between gap-2">
                  <label className="flex items-center gap-2 text-xs font-semibold text-indigo-900">
                    <input type="checkbox" checked={form.postToFinance} onChange={(e) => setForm({ ...form, postToFinance: e.target.checked })} />
                    Auto-post Actual Cost to Finance Expense Ledger
                  </label>
                  {form.postToFinance && (
                    <select value={form.paymentMode} onChange={(e) => setForm({ ...form, paymentMode: e.target.value })} className="border border-indigo-200 bg-white rounded-lg px-2 py-1 text-xs">
                      {MODES.map((m) => <option key={m} value={m}>{m}</option>)}
                    </select>
                  )}
                </div>
              )}
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setShowModal(false)} className="px-4 py-2 text-sm rounded-lg border border-slate-200">Cancel</button>
                <button type="submit" disabled={saving} className="px-4 py-2 text-sm rounded-lg bg-indigo-600 text-white font-semibold disabled:opacity-50">{saving ? "Saving…" : editingId ? "Update Event" : "Create Event"}</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Categories Modal */}
      {showCatModal && (
        <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-2xl w-full max-w-md p-6 shadow-xl space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-bold text-slate-900">Event Categories</h2>
              <button onClick={() => setShowCatModal(false)} className="text-slate-400 hover:text-slate-700"><X size={18} /></button>
            </div>
            <form onSubmit={handleAddCategory} className="flex gap-2">
              <input value={catName} onChange={(e) => setCatName(e.target.value)} placeholder="Category name" className="flex-1 border border-slate-200 rounded-lg px-3 py-2 text-sm" required />
              <input type="color" value={catColor} onChange={(e) => setCatColor(e.target.value)} className="w-10 h-9 rounded border border-slate-200" />
              <button type="submit" className="px-3 py-2 rounded-lg bg-indigo-600 text-white text-sm font-semibold">Add</button>
            </form>
            <div className="space-y-2 max-h-60 overflow-y-auto">
              {(data?.categories || []).map((c: any) => (
                <div key={c.id} className="flex items-center justify-between p-2.5 rounded-lg bg-slate-50">
                  <span className="flex items-center gap-2 text-sm font-medium">
                    <span className="w-3 h-3 rounded-full" style={{ background: c.color }} />
                    {c.name}
                  </span>
                  <button onClick={() => handleDeleteCategory(c.id)} className="text-rose-500 hover:text-rose-700"><Trash2 size={14} /></button>
                </div>
              ))}
              {(data?.categories?.length || 0) === 0 && <p className="text-xs text-slate-400 text-center py-4">No categories yet.</p>}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default EventDashboard;
