import { useCallback, useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import axios from "axios";
import {
  Calendar, CalendarDays, School, Layers, BookOpen, PenTool, DoorOpen, Clock, Award, CheckCircle2, AlertCircle,
  ChevronRight, Search, X, GraduationCap, Database, RefreshCw, Settings2,
} from "lucide-react";
import { getFullUrl } from "../../utils/url";
import { useAcademicYear } from "../../context/AcademicYearContext";
import { useInstitutionTerminology } from "../../hooks/useInstitutionTerminology";

//////////////////////////////////////////////////////
// ACADEMIC SETUP — one page for everything academic:
//  • setup checklist with live counts (Year → Classes → Sections → Subjects)
//  • core pages (Rooms, Signature, Time Table, Grade Settings)
//  • academic-related Masters (loaded live from /api/masters/categories)
//////////////////////////////////////////////////////

type Item = { key: string; label: string; desc: string; icon: any; to: string };
type Theme = { head: string; border: string; icon: string; chip: string; badge: string; body: string; hover: string };
const TH: Record<string, Theme> = {
  blue: { head: "bg-blue-100/80 dark:bg-blue-500/15", border: "border-blue-200 dark:border-blue-500/30", icon: "text-blue-600 dark:text-blue-400", chip: "bg-white dark:bg-blue-500/15 shadow-sm", badge: "bg-blue-500 text-white", body: "bg-gradient-to-br from-sky-50 via-blue-50/60 to-white dark:from-blue-500/10 dark:via-slate-900 dark:to-slate-900", hover: "hover:bg-blue-100/70 dark:hover:bg-blue-500/10" },
  violet: { head: "bg-violet-100/80 dark:bg-violet-500/15", border: "border-violet-200 dark:border-violet-500/30", icon: "text-violet-600 dark:text-violet-400", chip: "bg-white dark:bg-violet-500/15 shadow-sm", badge: "bg-violet-500 text-white", body: "bg-gradient-to-br from-violet-50 via-fuchsia-50/60 to-white dark:from-violet-500/10 dark:via-slate-900 dark:to-slate-900", hover: "hover:bg-violet-100/70 dark:hover:bg-violet-500/10" },
  emerald: { head: "bg-emerald-100/80 dark:bg-emerald-500/15", border: "border-emerald-200 dark:border-emerald-500/30", icon: "text-emerald-600 dark:text-emerald-400", chip: "bg-white dark:bg-emerald-500/15 shadow-sm", badge: "bg-emerald-500 text-white", body: "bg-gradient-to-br from-emerald-50 via-teal-50/60 to-white dark:from-emerald-500/10 dark:via-slate-900 dark:to-slate-900", hover: "hover:bg-emerald-100/70 dark:hover:bg-emerald-500/10" },
  amber: { head: "bg-amber-100/80 dark:bg-amber-500/15", border: "border-amber-200 dark:border-amber-500/30", icon: "text-amber-600 dark:text-amber-400", chip: "bg-white dark:bg-amber-500/15 shadow-sm", badge: "bg-amber-500 text-white", body: "bg-gradient-to-br from-amber-50 via-orange-50/60 to-white dark:from-amber-500/10 dark:via-slate-900 dark:to-slate-900", hover: "hover:bg-amber-100/70 dark:hover:bg-amber-500/10" },
};

// Organization masters that belong to the academic calendar / timing
// Desktop (xl) layout — everything in one screen, no empty gaps:
//  col 1: Classes & Subjects + Rooms/Grades (stacked) | col 2-3: Academic Masters (wide) | col 4: Calendar & Timing
const PLACE: Record<string, string> = {
  core: "xl:col-start-1 xl:row-start-1",
  other: "xl:col-start-1 xl:row-start-2",
  "academic-masters": "md:col-span-2 xl:col-start-2 xl:row-start-1 xl:row-span-2",
  calendar: "xl:col-start-4 xl:row-start-1 xl:row-span-2",
};
const ORG_KEYS = ["shift-master", "working-day-master", "holiday-master", "school-timing-master", "house-master"];
const listOf = (r: any): any[] => {
  const d = r?.data?.data ?? r?.data;
  if (Array.isArray(d)) return d;
  for (const k of ["items", "classes", "sections", "subjects", "academicYears", "years", "rows"]) if (Array.isArray(d?.[k])) return d[k];
  return [];
};

export default function AcademicSetupPage() {
  const navigate = useNavigate();
  const term = useInstitutionTerminology();
  const { selectedAcademicYear } = useAcademicYear() as any;
  const [counts, setCounts] = useState<Record<string, number | null>>({ years: null, classes: null, sections: null, subjects: null });
  const [cats, setCats] = useState<any[]>([]);
  const [q, setQ] = useState("");
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    const get = (u: string) => axios.get(getFullUrl(u)).then(listOf).catch(() => null);
    const [y, c, s, sub, mc] = await Promise.all([
      get("/api/academic"), get("/api/class"), get("/api/section"), get("/api/subject"),
      axios.get(getFullUrl("/api/masters/categories")).then((r) => r.data?.data || []).catch(() => []),
    ]);
    setCounts({
      years: y ? y.length : null,
      classes: c ? c.filter((x: any) => !x.isDeleted).length : null,
      sections: s ? s.filter((x: any) => !x.isDeleted && x.isActive !== false).length : null,
      subjects: s && sub ? sub.filter((x: any) => !x.isDeleted).length : sub ? sub.length : null,
    });
    setCats(Array.isArray(mc) ? mc : []);
    setLoading(false);
  }, []);
  useEffect(() => { load(); }, [load]);

  // Step-by-step checklist (in the order a new school should do it)
  const steps = [
    { n: 1, label: "Academic Year", hint: selectedAcademicYear ? `Current: ${selectedAcademicYear.name}` : "Create the session (e.g. 2026-27)", icon: Calendar, to: "/academic-years", count: counts.years },
    { n: 2, label: term.class + "es", hint: term.class === "Class" ? "Nursery, I, II … XII" : `Your first few ${term.class.toLowerCase()}s`, icon: School, to: "/classes", count: counts.classes },
    { n: 3, label: term.section + "s", hint: `A, B, C for each ${term.class.toLowerCase()} + ${term.classTeacher.toLowerCase()}`, icon: Layers, to: "/Sections", count: counts.sections },
    { n: 4, label: term.subject + "s", hint: `${term.subject}s taught in each ${term.class.toLowerCase()}`, icon: BookOpen, to: "/subjects", count: counts.subjects },
  ];
  const doneSteps = steps.filter((s) => (s.count || 0) > 0).length;
  const nextStep = steps.find((s) => s.count === 0);

  // Cards
  const groups = useMemo(() => {
    const academic = cats.find((c) => c.id === "academic");
    const org = cats.find((c) => c.id === "organization");
    const fromMasters = (cat: any, keys?: string[]): Item[] =>
      (cat?.models || [])
        .filter((m: any) => !keys || keys.includes(m.key))
        .map((m: any) => ({ key: m.key, label: m.label.replace(/ Master$/, ""), desc: m.description || "", icon: Database, to: `/masters/${cat.id}/${m.key}` }));
    return [
      { id: "core", title: `${term.class}es & ${term.subject}s`, t: "blue", icon: School, items: [
        { key: "years", label: "Academic Year", desc: "Create / switch the session", icon: Calendar, to: "/academic-years" },
        { key: "classes", label: term.class + "es", desc: `Add ${term.class.toLowerCase()}s and their level`, icon: School, to: "/classes" },
        { key: "sections", label: term.section + "s", desc: `${term.section}s, capacity and ${term.classTeacher.toLowerCase()}`, icon: Layers, to: "/Sections" },
        { key: "subjects", label: term.subject + "s", desc: `${term.subject}s and ${term.class.toLowerCase()} mapping`, icon: BookOpen, to: "/subjects" },
      ] as Item[] },
      { id: "academic-masters", title: "Academic Masters", t: "violet", icon: GraduationCap, items: fromMasters(academic) },
      { id: "calendar", title: "Calendar & Timing", t: "emerald", icon: CalendarDays, items: [
        { key: "timetable", label: "Time Table", desc: "Class-wise period time table", icon: Clock, to: "/timeTable" },
        ...fromMasters(org, ORG_KEYS),
      ] as Item[] },
      { id: "other", title: "Rooms, Grades & Signatures", t: "amber", icon: Settings2, items: [
        { key: "rooms", label: "Rooms", desc: "Classrooms / exam rooms", icon: DoorOpen, to: "/rooms" },
        { key: "grades", label: "Grade Settings", desc: "Grade scale for results", icon: Award, to: "/grade-settings" },
        { key: "signature", label: "Signature Master", desc: "Principal / teacher signatures for print", icon: PenTool, to: "/signature-master" },
      ] as Item[] },
    ];
  }, [cats]);

  const searchTerm = q.trim().toLowerCase();
  const shown = groups
    .map((g) => ({ ...g, items: !searchTerm ? g.items : g.items.filter((i) => `${i.label} ${i.desc}`.toLowerCase().includes(searchTerm)) }))
    .filter((g) => g.items.length > 0);

  return (
    <div className="p-3 sm:p-4 md:p-6 max-w-[1600px] mx-auto space-y-4 text-gray-900 dark:text-gray-100">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-3">
        <div className="min-w-0">
          <h1 className="text-xl md:text-2xl font-bold flex items-center gap-2"><GraduationCap className="text-indigo-500" size={24} />Academic Setup</h1>
          <p className="text-[13px] text-gray-500 dark:text-gray-400 mt-0.5">Everything for the academic structure in one place — session, classes, sections, subjects, timetable and academic masters.</p>
        </div>
        <div className="flex items-center gap-2">
          <label className="h-10 w-full md:w-72 px-3 inline-flex items-center gap-2 rounded-lg border border-gray-300 dark:border-slate-600 bg-white dark:bg-slate-900">
            <Search size={16} className="text-gray-400 flex-none" />
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search (e.g. Holiday, Stream)" className="flex-1 min-w-0 bg-transparent outline-none text-[14px]" />
            {q && <button onClick={() => setQ("")} className="text-gray-400 hover:text-gray-600" aria-label="Clear"><X size={16} /></button>}
          </label>
          <button onClick={load} title="Refresh" className="h-10 w-10 flex-none inline-flex items-center justify-center rounded-lg border border-gray-300 dark:border-slate-600 bg-white dark:bg-slate-900 hover:bg-gray-50 dark:hover:bg-slate-800">
            <RefreshCw size={16} className={loading ? "animate-spin" : ""} />
          </button>
        </div>
      </div>

      {/* Setup checklist with live counts */}
      {!searchTerm && (
        <div className="rounded-xl border border-indigo-200 dark:border-indigo-500/30 bg-gradient-to-br from-indigo-50 to-white dark:from-indigo-500/10 dark:to-slate-900 p-3">
          <div className="flex items-center justify-between gap-2 mb-2">
            <p className="text-[14px] font-bold">Setup progress: {doneSteps}/{steps.length} done</p>
            {nextStep && !loading && (
              <button onClick={() => navigate(nextStep.to)} className="text-[13px] font-bold px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white inline-flex items-center gap-1">Next: {nextStep.label}<ChevronRight size={14} /></button>
            )}
          </div>
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-2">
            {steps.map((s) => {
              const ok = (s.count || 0) > 0;
              return (
                <button key={s.n} onClick={() => navigate(s.to)} className={`text-left rounded-lg border px-3 py-2.5 bg-white dark:bg-slate-900 hover:shadow-md hover:-translate-y-px transition ${ok ? "border-emerald-200 dark:border-emerald-500/30" : s.count === 0 ? "border-amber-300 dark:border-amber-500/40" : "border-gray-200 dark:border-slate-700"}`}>
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 text-[13px] font-semibold text-gray-600 dark:text-gray-300 min-w-0"><s.icon size={15} className="flex-none" /><span className="truncate">{s.n}. {s.label}</span></span>
                    {ok ? <CheckCircle2 size={16} className="text-emerald-500 flex-none" /> : s.count === 0 ? <AlertCircle size={16} className="text-amber-500 flex-none" /> : null}
                  </div>
                  <p className="text-2xl font-bold leading-tight mt-1">{s.count === null ? (loading ? <span className="inline-block w-10 h-6 rounded bg-gray-200 dark:bg-slate-700 animate-pulse" /> : "—") : s.count}</p>
                  <p className="text-[12px] text-gray-500 dark:text-gray-400 truncate" title={s.hint}>{s.count === 0 ? "Not set up yet — click to add" : s.hint}</p>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Cards: every item opens directly */}
      {!shown.length ? (
        <p className="py-10 text-center text-[15px] text-gray-500 dark:text-gray-400">Nothing found for "{q}"</p>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-3 items-start">
          {shown.map((g) => {
            const th = TH[g.t];
            const wide = g.id === "academic-masters" && g.items.length > 5 && !searchTerm;
            return (
              <div key={g.id} className={`rounded-xl border ${th.border} ${th.body} shadow-sm overflow-hidden ${searchTerm ? "" : PLACE[g.id] || ""}`}>
                <div className={`flex items-center justify-between gap-2 px-3 py-2.5 border-b ${th.border} ${th.head}`}>
                  <div className="flex items-center gap-2 min-w-0"><g.icon size={18} className={th.icon} /><h2 className="text-[15px] font-bold truncate">{g.title}</h2></div>
                  <span className={`flex-none text-[12px] font-bold min-w-[22px] h-[22px] px-1.5 rounded-full inline-flex items-center justify-center ${th.badge}`}>{g.items.length}</span>
                </div>
                <div className={`p-1.5 ${wide ? "grid grid-cols-1 sm:grid-cols-2 gap-0.5" : "space-y-0.5"}`}>
                  {g.items.length === 0 && loading && <div className="h-24 rounded-lg bg-gray-100 dark:bg-slate-800 animate-pulse" />}
                  {g.items.map((i) => (
                    <button key={i.key} onClick={() => navigate(i.to)} title={i.desc}
                      className={`w-full flex items-center gap-2.5 px-2 py-1.5 rounded-lg text-left ${th.hover} active:scale-[0.99] transition group`}>
                      <span className={`w-8 h-8 flex-none rounded-lg flex items-center justify-center ${th.chip}`}><i.icon size={15} className={th.icon} /></span>
                      <span className="flex-1 min-w-0">
                        <span className="block text-[14px] font-semibold truncate">{i.label}</span>
                        {i.desc && <span className="block text-[12px] text-gray-500 dark:text-gray-400 truncate">{i.desc}</span>}
                      </span>
                      <ChevronRight size={16} className="flex-none text-gray-300 group-hover:text-indigo-500" />
                    </button>
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
