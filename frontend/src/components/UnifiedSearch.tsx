import { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import axios from "axios";
import { Search, X, LayoutGrid, GraduationCap, CornerDownLeft, Loader2 } from "lucide-react";
import { getFullUrl } from "../utils/url";
import { getMenuIndex, type MenuEntry } from "../utils/menuIndex";
import { useAcademicYear } from "../context/AcademicYearContext";

//////////////////////////////////////////////////////
// ONE GLOBAL SEARCH for the whole ERP (top navbar)
//  • Modules / pages  → from the sidebar menu (only what this user can open)
//  • Students         → name, or SR No (digits)   → quick actions (Collect Fee, Ledger, Profile, TC, WhatsApp)
// Ctrl+K (or /) focuses it from anywhere.
//////////////////////////////////////////////////////

interface Hit { enrollmentId: string; studentId?: string; name: string; admissionNo: string; fatherName: string; phone: string; className: string; sectionName: string }
type Row = { kind: "module"; m: MenuEntry } | { kind: "student"; h: Hit };

const waLink = (phone: string, text: string) => {
  const p = (phone || "").replace(/\D/g, "");
  return `https://wa.me/${p.length === 10 ? "91" + p : p}?text=${encodeURIComponent(text)}`;
};
const norm = (v: string) => v.toLowerCase().replace(/[^a-z0-9]/g, "");

export default function UnifiedSearch({ autoFocus = false, onDone }: { autoFocus?: boolean; onDone?: () => void }) {
  const navigate = useNavigate();
  const { selectedAcademicYearId } = useAcademicYear() as any;
  const boxRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const [q, setQ] = useState("");
  const [open, setOpen] = useState(false);
  const [hits, setHits] = useState<Hit[]>([]);
  const [searching, setSearching] = useState(false);
  const [active, setActive] = useState(0);
  const [picked, setPicked] = useState<Hit | null>(null);

  const term = q.trim();
  const isNumber = /^\d+$/.test(term);

  // ── Modules (local, instant) ──
  const modules = useMemo<MenuEntry[]>(() => {
    if (term.length < 1 || isNumber) return [];
    const t = norm(term);
    const seen = new Set<string>();
    return getMenuIndex()
      .map((m) => {
        const n = norm(m.name), p = norm(m.parent || "");
        const score = n.startsWith(t) ? 3 : n.includes(t) ? 2 : (p + n).includes(t) ? 1 : 0;
        return { m, score };
      })
      .filter((x) => x.score > 0 && !seen.has(x.m.path) && seen.add(x.m.path))
      .sort((a, b) => b.score - a.score)
      .slice(0, 6)
      .map((x) => x.m);
  }, [term, isNumber]);

  // ── Students (server, debounced — works for all staff, name / SR No / phone / email) ──
  useEffect(() => {
    if (term.length < 2) { setHits([]); setSearching(false); return; }
    setSearching(true);
    const t = setTimeout(async () => {
      try {
        const res = await axios.get(getFullUrl("/api/students/search/quick"), {
          params: {
            q: term,
            limit: 10,
            academicYearId: selectedAcademicYearId || undefined,
          },
        });
        setHits(res.data?.results || []);
      } catch { setHits([]); }
      finally { setSearching(false); }
    }, 250);
    return () => clearTimeout(t);
  }, [term, selectedAcademicYearId]);

  const rows: Row[] = useMemo(() => [
    ...modules.map((m) => ({ kind: "module" as const, m })),
    ...hits.map((h) => ({ kind: "student" as const, h })),
  ], [modules, hits]);
  useEffect(() => { setActive(0); }, [rows.length, term]);

  // ── Ctrl+K / "/" focus, outside click closes ──
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName;
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") { e.preventDefault(); inputRef.current?.focus(); setOpen(true); }
      else if (e.key === "/" && tag !== "INPUT" && tag !== "TEXTAREA" && tag !== "SELECT") { e.preventDefault(); inputRef.current?.focus(); setOpen(true); }
    };
    const onClick = (e: MouseEvent) => { if (boxRef.current && !boxRef.current.contains(e.target as Node)) setOpen(false); };
    window.addEventListener("keydown", onKey);
    document.addEventListener("mousedown", onClick);
    return () => { window.removeEventListener("keydown", onKey); document.removeEventListener("mousedown", onClick); };
  }, []);
  useEffect(() => { if (autoFocus) setTimeout(() => inputRef.current?.focus(), 50); }, [autoFocus]);

  const finish = () => { setQ(""); setHits([]); setPicked(null); setOpen(false); inputRef.current?.blur(); onDone?.(); };
  const go = (path: string) => { navigate(path); finish(); };
  const choose = (r: Row) => {
    if (r.kind === "module") go(r.m.path);
    else { setPicked(r.h); setQ(""); setHits([]); setOpen(true); }
  };

  const showPanel = open && (picked || term.length >= 1);
  const btn = "px-2.5 py-1.5 rounded-md text-xs font-semibold border border-gray-300 dark:border-slate-600 bg-white dark:bg-slate-800 text-gray-800 dark:text-gray-100 hover:bg-gray-50 dark:hover:bg-slate-700";

  return (
    <div ref={boxRef} className="relative w-full">
      <div className="relative">
        <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-orange-500" />
        <input
          ref={inputRef}
          value={q}
          onChange={(e) => { setQ(e.target.value); setOpen(true); if (e.target.value) setPicked(null); }}
          onFocus={() => setOpen(true)}
          onKeyDown={(e) => {
            if (e.key === "ArrowDown") { e.preventDefault(); setActive((i) => Math.min(i + 1, rows.length - 1)); }
            if (e.key === "ArrowUp") { e.preventDefault(); setActive((i) => Math.max(i - 1, 0)); }
            if (e.key === "Enter" && rows[active]) { e.preventDefault(); choose(rows[active]); }
            if (e.key === "Escape") finish();
          }}
          placeholder="Search student (name / SR No) or any module…"
          aria-label="Global search"
          className="w-full h-10 pl-9 pr-20 rounded-lg border-2 border-orange-400/70 focus:border-orange-500 bg-white dark:bg-slate-900 text-sm text-gray-900 dark:text-white placeholder-gray-400 dark:placeholder-gray-500 outline-none"
        />
        {q ? (
          <button onClick={() => { setQ(""); setHits([]); inputRef.current?.focus(); }} className="absolute right-2 top-1/2 -translate-y-1/2 p-1 rounded text-gray-400 hover:text-gray-700 dark:hover:text-white" aria-label="Clear"><X className="w-4 h-4" /></button>
        ) : (
          <kbd className="hidden lg:block absolute right-2.5 top-1/2 -translate-y-1/2 text-[10px] font-semibold text-gray-500 dark:text-gray-400 border border-gray-300 dark:border-slate-600 rounded px-1.5">Ctrl K</kbd>
        )}
      </div>

      {showPanel && (
        <div className="absolute left-0 right-0 top-12 z-50 bg-white dark:bg-slate-800 border border-gray-200 dark:border-slate-600 rounded-xl shadow-2xl overflow-hidden">
          {/* Picked student → quick actions */}
          {picked && !term && (
            <div className="p-3">
              <div className="flex items-center gap-2 mb-2.5">
                <span className="w-9 h-9 flex-none rounded-full bg-blue-600 text-white text-xs font-bold flex items-center justify-center">{picked.name.slice(0, 2).toUpperCase()}</span>
                <div className="min-w-0 flex-1">
                  <p className="font-bold text-gray-900 dark:text-white truncate">{picked.name}</p>
                  <p className="text-xs text-gray-600 dark:text-gray-300 truncate">SR {picked.admissionNo} • {picked.className} {picked.sectionName} • Father: {picked.fatherName}</p>
                </div>
                <button onClick={() => setPicked(null)} className="p-1 text-gray-400 hover:text-gray-700 dark:hover:text-white" aria-label="Close"><X className="w-4 h-4" /></button>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {picked.enrollmentId && <button onClick={() => go(`/fees/collection?enr=${picked.enrollmentId}`)} className="px-3 py-1.5 rounded-md text-xs font-bold bg-orange-600 hover:bg-orange-700 text-white">Collect Fee</button>}
                {picked.enrollmentId && <button onClick={() => go(`/fees/ledger?enr=${picked.enrollmentId}`)} className={btn}>Fee History</button>}
                {picked.studentId && <button onClick={() => go(`/students/${picked.studentId}/profile`)} className={btn}>Profile</button>}
                {picked.studentId && <button onClick={() => go(`/certificates/tc?studentId=${picked.studentId}`)} className={btn}>TC / Certificate</button>}
                {picked.phone && <a href={waLink(picked.phone, `Dear Parent of ${picked.name}, `)} target="_blank" rel="noreferrer" onClick={finish} className="px-3 py-1.5 rounded-md text-xs font-semibold bg-green-600 hover:bg-green-700 text-white">WhatsApp Parent</a>}
              </div>
            </div>
          )}

          {term.length >= 1 && (
            <div className="max-h-[60vh] overflow-auto py-1">
              {modules.length > 0 && <p className="px-3 pt-2 pb-1 text-[10px] font-bold uppercase tracking-wider text-gray-500 dark:text-gray-400">Modules</p>}
              {rows.map((r, i) => (
                <div key={r.kind === "module" ? "m" + r.m.path : "s" + r.h.enrollmentId}>
                  {r.kind === "student" && i === modules.length && <p className="px-3 pt-2 pb-1 text-[10px] font-bold uppercase tracking-wider text-gray-500 dark:text-gray-400">Students</p>}
                  <button onMouseEnter={() => setActive(i)} onClick={() => choose(r)}
                    className={`w-full flex items-center gap-2.5 text-left px-3 py-2 ${i === active ? "bg-orange-50 dark:bg-slate-700" : ""}`}>
                    {r.kind === "module" ? (
                      <>
                        <LayoutGrid className="w-4 h-4 flex-none text-indigo-500" />
                        <span className="text-sm font-semibold text-gray-900 dark:text-white truncate">{r.m.name}</span>
                        {r.m.parent && <span className="text-xs text-gray-500 dark:text-gray-400 truncate">in {r.m.parent}</span>}
                      </>
                    ) : (
                      <>
                        <GraduationCap className="w-4 h-4 flex-none text-blue-500" />
                        <span className="min-w-0 flex-1">
                          <span className="text-sm font-semibold text-gray-900 dark:text-white">{r.h.name}</span>
                          <span className="block text-xs text-gray-500 dark:text-gray-400 truncate">SR {r.h.admissionNo} • {r.h.className} {r.h.sectionName} • Father: {r.h.fatherName}</span>
                        </span>
                      </>
                    )}
                    {i === active && <CornerDownLeft className="w-3.5 h-3.5 flex-none ml-auto text-gray-400" />}
                  </button>
                </div>
              ))}
              {searching && <div className="px-3 py-2 text-sm text-gray-500 dark:text-gray-400 flex items-center gap-2"><Loader2 className="w-4 h-4 animate-spin" /> Students dhoondh rahe hain…</div>}
              {!searching && rows.length === 0 && (
                <div className="px-3 py-3 text-sm text-gray-500 dark:text-gray-400">
                  {term.length < 2 && !modules.length ? "Kam se kam 2 akshar likhiye" : "Kuch nahi mila"}
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
