import React, { useEffect, useMemo, useState } from "react";
import axios from "axios";
import toast from "react-hot-toast";
import { Link } from "react-router-dom";
import {
  ChevronLeft,
  ChevronRight,
  Plus,
  X,
  Trash2,
  Printer,
  CalendarDays,
  Palmtree,
  GraduationCap,
} from "lucide-react";
import { escapeHtml, fmtDate, printFinanceDocument, safeApiError } from "../finance/financeFormat";

const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const MONTH_NAMES = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
];

const AcademicCalendarPage: React.FC = () => {
  const now = new Date();
  const [cursor, setCursor] = useState({ year: now.getFullYear(), month: now.getMonth() });
  const [data, setData] = useState<{ events: any[]; holidays: any[]; exams: any[] }>({ events: [], holidays: [], exams: [] });
  const [loading, setLoading] = useState(true);
  const [selectedDay, setSelectedDay] = useState<number | null>(now.getDate());

  const [showHolidayModal, setShowHolidayModal] = useState(false);
  const [hForm, setHForm] = useState({
    name: "",
    date: now.toISOString().slice(0, 10),
    type: "PUBLIC",
    isOptional: false,
    description: "",
  });

  const monthKey = `${cursor.year}-${String(cursor.month + 1).padStart(2, "0")}`;

  const load = async (mk = monthKey) => {
    try {
      setLoading(true);
      const res = await axios.get("/api/events/calendar", { params: { month: mk } });
      const d = res.data.data || {};
      setData({ events: d.events || [], holidays: d.holidays || [], exams: d.exams || [] });
    } catch (err: any) {
      toast.error(safeApiError(err, "Failed to load academic calendar"));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load(monthKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [monthKey]);

  const moveMonth = (delta: number) => {
    setSelectedDay(null);
    setCursor((prev) => {
      const d = new Date(prev.year, prev.month + delta, 1);
      return { year: d.getFullYear(), month: d.getMonth() };
    });
  };

  const daysInMonth = new Date(cursor.year, cursor.month + 1, 0).getDate();
  const firstDayOffset = new Date(cursor.year, cursor.month, 1).getDay();

  // Map each day -> { events, holidays, exams }
  const dayMap = useMemo(() => {
    const map: Record<number, { events: any[]; holidays: any[]; exams: any[] }> = {};
    for (let d = 1; d <= daysInMonth; d++) map[d] = { events: [], holidays: [], exams: [] };

    const addRange = (list: any[], bucket: "events" | "exams", startKey: string, endKey: string) => {
      for (const item of list) {
        if (!item[startKey]) continue;
        const s = new Date(item[startKey]);
        const e = item[endKey] ? new Date(item[endKey]) : s;
        s.setHours(0, 0, 0, 0);
        e.setHours(23, 59, 59, 999);
        for (let d = 1; d <= daysInMonth; d++) {
          const cur = new Date(cursor.year, cursor.month, d, 12, 0, 0);
          if (cur >= s && cur <= e) map[d][bucket].push(item);
        }
      }
    };

    addRange(data.events, "events", "startDate", "endDate");
    addRange(data.exams, "exams", "startDate", "endDate");

    for (const h of data.holidays) {
      const hd = new Date(h.date);
      if (hd.getFullYear() === cursor.year && hd.getMonth() === cursor.month) {
        const d = hd.getDate();
        if (map[d]) map[d].holidays.push(h);
      }
    }
    return map;
  }, [data, cursor.year, cursor.month, daysInMonth]);

  const handleAddHoliday = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!hForm.name.trim() || !hForm.date) return toast.error("Name and date are required");
    try {
      await axios.post("/api/events/holidays", hForm);
      toast.success("Holiday added");
      setShowHolidayModal(false);
      setHForm({ ...hForm, name: "", description: "" });
      load(monthKey);
    } catch (err: any) {
      toast.error(safeApiError(err, "Failed to add holiday"));
    }
  };

  const handleDeleteHoliday = async (id: string) => {
    if (!window.confirm("Remove this holiday?")) return;
    try {
      await axios.delete(`/api/events/holidays/${id}`);
      toast.success("Holiday removed");
      load(monthKey);
    } catch (err: any) {
      toast.error(safeApiError(err, "Failed to remove holiday"));
    }
  };

  const handlePrint = async () => {
    const esc = escapeHtml;
    const rows: string[] = [];
    for (const h of data.holidays) rows.push(`<tr><td>${esc(fmtDate(h.date))}</td><td>Holiday</td><td>${esc(h.name)}</td><td>${esc(h.type)}</td></tr>`);
    for (const e of data.events) rows.push(`<tr><td>${esc(fmtDate(e.startDate))} – ${esc(fmtDate(e.endDate))}</td><td>Event</td><td>${esc(e.title)}</td><td>${esc(e.venue || e.type)}</td></tr>`);
    for (const ex of data.exams) rows.push(`<tr><td>${esc(fmtDate(ex.startDate))} – ${esc(fmtDate(ex.endDate || ex.startDate))}</td><td>Exam</td><td>${esc(ex.name)}</td><td>${esc(ex.type || "Exam")}</td></tr>`);

    const html = rows.length
      ? `<table><thead><tr><th>Date</th><th>Kind</th><th>Title</th><th>Details</th></tr></thead><tbody>${rows.join("")}</tbody></table>`
      : `<p style="text-align:center;color:#64748b;padding:20px;">No events, holidays, or exams scheduled for this month.</p>`;
    await printFinanceDocument(`Academic Calendar — ${MONTH_NAMES[cursor.month]} ${cursor.year}`, html);
  };

  const sel = selectedDay ? dayMap[selectedDay] : null;
  const isToday = (d: number) => d === now.getDate() && cursor.month === now.getMonth() && cursor.year === now.getFullYear();

  return (
    <div className="p-4 md:p-6 space-y-5 max-w-[1550px] mx-auto">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Academic Calendar</h1>
          <p className="text-sm text-slate-500">Unified monthly schedule combining Events, Holidays & Exams from across the ERP.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link to="/events" className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 bg-white text-sm font-medium text-slate-700 hover:bg-slate-50">
            <CalendarDays size={15} /> All Events
          </Link>
          <button onClick={handlePrint} className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 bg-white text-sm font-medium text-slate-700 hover:bg-slate-50">
            <Printer size={15} /> Print
          </button>
          <button onClick={() => setShowHolidayModal(true)} className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-amber-600 text-white text-sm font-semibold hover:bg-amber-700">
            <Plus size={16} /> Add Holiday
          </button>
        </div>
      </div>

      {/* Month Controls + Legend */}
      <div className="bg-white rounded-2xl border border-slate-200 p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <button onClick={() => moveMonth(-1)} className="p-2 rounded-lg border border-slate-200 hover:bg-slate-50"><ChevronLeft size={18} /></button>
          <h2 className="text-lg font-bold text-slate-900 min-w-[170px] text-center">{MONTH_NAMES[cursor.month]} {cursor.year}</h2>
          <button onClick={() => moveMonth(1)} className="p-2 rounded-lg border border-slate-200 hover:bg-slate-50"><ChevronRight size={18} /></button>
          <button onClick={() => { setCursor({ year: now.getFullYear(), month: now.getMonth() }); setSelectedDay(now.getDate()); }} className="ml-2 px-3 py-1.5 rounded-lg bg-slate-100 text-xs font-semibold text-slate-700 hover:bg-slate-200">
            Today
          </button>
        </div>
        <div className="flex flex-wrap gap-4 text-xs font-semibold text-slate-600">
          <span className="inline-flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-full bg-indigo-600" /> Events ({data.events.length})</span>
          <span className="inline-flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-full bg-amber-500" /> Holidays ({data.holidays.length})</span>
          <span className="inline-flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-full bg-rose-500" /> Exams ({data.exams.length})</span>
        </div>
      </div>

      {/* Calendar Grid + Day Drawer */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4">
        <div className="xl:col-span-9 bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-sm">
          <div className="grid grid-cols-7 bg-slate-50 border-b border-slate-200">
            {DAYS.map((d) => (
              <div key={d} className={`py-2.5 text-center text-xs font-bold uppercase ${d === "Sun" ? "text-rose-600" : "text-slate-600"}`}>{d}</div>
            ))}
          </div>
          {loading ? (
            <div className="py-24 text-center text-slate-400">Loading calendar…</div>
          ) : (
            <div className="grid grid-cols-7 divide-x divide-y divide-slate-100">
              {Array.from({ length: firstDayOffset }).map((_, i) => (
                <div key={`pad-${i}`} className="min-h-[96px] bg-slate-50/40" />
              ))}
              {Array.from({ length: daysInMonth }).map((_, idx) => {
                const d = idx + 1;
                const cell = dayMap[d];
                const hasHoliday = cell.holidays.length > 0;
                return (
                  <button
                    key={d}
                    onClick={() => setSelectedDay(d)}
                    className={`min-h-[96px] p-2 text-left flex flex-col gap-1 transition hover:bg-indigo-50/40 ${
                      selectedDay === d ? "ring-2 ring-inset ring-indigo-500 bg-indigo-50/30" : hasHoliday ? "bg-amber-50/40" : "bg-white"
                    }`}
                  >
                    <span className={`inline-flex w-6 h-6 items-center justify-center rounded-full text-xs font-bold ${
                      isToday(d) ? "bg-indigo-600 text-white" : hasHoliday ? "text-amber-700" : "text-slate-700"
                    }`}>{d}</span>
                    {cell.holidays.slice(0, 1).map((h: any) => (
                      <div key={h.id} className="w-full truncate px-1.5 py-0.5 rounded text-[10px] font-semibold bg-amber-100 text-amber-800">{h.name}</div>
                    ))}
                    {cell.exams.slice(0, 1).map((ex: any) => (
                      <div key={ex.id} className="w-full truncate px-1.5 py-0.5 rounded text-[10px] font-semibold bg-rose-100 text-rose-800">{ex.name}</div>
                    ))}
                    {cell.events.slice(0, 2).map((ev: any) => (
                      <div key={ev.id} className="w-full truncate px-1.5 py-0.5 rounded text-[10px] font-semibold text-white" style={{ background: ev.color || "#4f46e5" }}>{ev.title}</div>
                    ))}
                    {cell.holidays.length + cell.exams.length + cell.events.length > 4 && (
                      <span className="text-[10px] text-slate-400">+{cell.holidays.length + cell.exams.length + cell.events.length - 4} more</span>
                    )}
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Selected Day Details */}
        <div className="xl:col-span-3 bg-white rounded-2xl border border-slate-200 p-5 shadow-sm space-y-4">
          <div>
            <h3 className="text-base font-bold text-slate-900">
              {selectedDay ? `${selectedDay} ${MONTH_NAMES[cursor.month]} ${cursor.year}` : "Select a day"}
            </h3>
            <p className="text-xs text-slate-500">Scheduled events, holidays & exams</p>
          </div>
          {!sel ? (
            <p className="text-xs text-slate-400">Click any date on the calendar.</p>
          ) : sel.events.length + sel.holidays.length + sel.exams.length === 0 ? (
            <p className="text-xs text-slate-400 py-6 text-center">No items scheduled for this date.</p>
          ) : (
            <div className="space-y-3">
              {sel.holidays.map((h: any) => (
                <div key={h.id} className="p-3 rounded-xl bg-amber-50 border border-amber-200 flex items-start justify-between gap-2">
                  <div>
                    <div className="text-xs font-bold text-amber-800 flex items-center gap-1"><Palmtree size={13} /> Holiday</div>
                    <div className="text-sm font-semibold text-slate-900 mt-0.5">{h.name}</div>
                    {h.description && <div className="text-xs text-slate-600 mt-0.5">{h.description}</div>}
                  </div>
                  <button onClick={() => handleDeleteHoliday(h.id)} className="text-rose-500 hover:text-rose-700"><Trash2 size={14} /></button>
                </div>
              ))}
              {sel.exams.map((ex: any) => (
                <div key={ex.id} className="p-3 rounded-xl bg-rose-50 border border-rose-200">
                  <div className="text-xs font-bold text-rose-700 flex items-center gap-1"><GraduationCap size={13} /> Exam</div>
                  <div className="text-sm font-semibold text-slate-900 mt-0.5">{ex.name}</div>
                  <div className="text-xs text-slate-500 mt-0.5">{ex.type || "Scheduled Exam"}</div>
                </div>
              ))}
              {sel.events.map((ev: any) => (
                <div key={ev.id} className="p-3 rounded-xl bg-indigo-50 border border-indigo-200">
                  <div className="text-xs font-bold text-indigo-700 flex items-center gap-1"><CalendarDays size={13} /> {ev.type}</div>
                  <div className="text-sm font-semibold text-slate-900 mt-0.5">{ev.title}</div>
                  {ev.venue && <div className="text-xs text-slate-600 mt-0.5">Venue: {ev.venue}</div>}
                  {(ev.startTime || ev.endTime) && <div className="text-xs text-slate-500">{ev.startTime || ""} {ev.endTime ? `– ${ev.endTime}` : ""}</div>}
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Add Holiday Modal */}
      {showHolidayModal && (
        <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-2xl w-full max-w-md p-6 shadow-xl">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-lg font-bold text-slate-900">Add Holiday</h2>
              <button onClick={() => setShowHolidayModal(false)} className="text-slate-400 hover:text-slate-700"><X size={18} /></button>
            </div>
            <form onSubmit={handleAddHoliday} className="space-y-3">
              <input value={hForm.name} onChange={(e) => setHForm({ ...hForm, name: e.target.value })} placeholder="Holiday Name *" className="w-full border border-slate-200 rounded-lg px-3 py-2 text-sm" required />
              <div className="grid grid-cols-2 gap-3">
                <input type="date" value={hForm.date} onChange={(e) => setHForm({ ...hForm, date: e.target.value })} className="border border-slate-200 rounded-lg px-3 py-2 text-sm" required />
                <select value={hForm.type} onChange={(e) => setHForm({ ...hForm, type: e.target.value })} className="border border-slate-200 rounded-lg px-3 py-2 text-sm">
                  {["PUBLIC", "SCHOOL", "FESTIVAL", "VACATION", "OTHER"].map((t) => <option key={t} value={t}>{t}</option>)}
                </select>
              </div>
              <label className="flex items-center gap-2 text-xs text-slate-700">
                <input type="checkbox" checked={hForm.isOptional} onChange={(e) => setHForm({ ...hForm, isOptional: e.target.checked })} /> Optional / Restricted Holiday
              </label>
              <textarea value={hForm.description} onChange={(e) => setHForm({ ...hForm, description: e.target.value })} placeholder="Description (optional)" className="w-full border border-slate-200 rounded-lg px-3 py-2 text-sm" rows={2} />
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setShowHolidayModal(false)} className="px-4 py-2 text-sm rounded-lg border border-slate-200">Cancel</button>
                <button type="submit" className="px-4 py-2 text-sm rounded-lg bg-amber-600 text-white font-semibold">Save Holiday</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

export default AcademicCalendarPage;
