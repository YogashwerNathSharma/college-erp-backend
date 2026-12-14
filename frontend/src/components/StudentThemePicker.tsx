import { useEffect, useState } from "react";
import axios from "axios";
import { getFullUrl } from "../utils/url";
import {
  FaUserGraduate, FaBook, FaCalendarAlt, FaClipboardCheck, FaPenFancy, FaAward, FaRupeeSign,
  FaBookReader, FaBullhorn, FaFileSignature, FaBookOpen, FaChartBar,
} from "react-icons/fa";

// Student Portal themes - same 15 names as the Teacher Portal.
// Saved per user (User.menuTheme) through /api/auth/menu-theme.
export const STUDENT_THEMES = [
  { id: "aurora", name: "Aurora", sw: "linear-gradient(135deg,#6366f1,#8b5cf6)" },
  { id: "sunset", name: "Sunset", sw: "linear-gradient(135deg,#f97316,#ec4899)" },
  { id: "ocean", name: "Ocean", sw: "linear-gradient(135deg,#0ea5e9,#14b8a6)" },
  { id: "forest", name: "Forest", sw: "linear-gradient(135deg,#22c55e,#15803d)" },
  { id: "royal", name: "Royal", sw: "linear-gradient(135deg,#7c3aed,#be185d)" },
  { id: "candy", name: "Candy", sw: "linear-gradient(135deg,#ec4899,#22d3ee)" },
  { id: "mono", name: "Mono", sw: "linear-gradient(135deg,#475569,#0f172a)" },
  { id: "sand", name: "Sand", sw: "linear-gradient(135deg,#d97706,#92400e)" },
  { id: "blossom", name: "Blossom", sw: "linear-gradient(135deg,#e11d48,#9333ea)" },
  { id: "lava", name: "Lava", sw: "linear-gradient(135deg,#dc2626,#f59e0b)" },
  { id: "neon", name: "Neon", sw: "linear-gradient(135deg,#06b6d4,#a855f7)" },
  { id: "glass", name: "Glass", sw: "linear-gradient(135deg,#bfdbfe,#3b82f6)" },
  { id: "retro", name: "Retro", sw: "linear-gradient(135deg,#f43f5e,#facc15)" },
  { id: "galaxy", name: "Galaxy", sw: "linear-gradient(135deg,#1e1b4b,#db2777)" },
  { id: "mint", name: "Mint", sw: "linear-gradient(135deg,#10b981,#38bdf8)" },
];

const KEY = "studentPortalTheme";

export function useStudentTheme(): [string, (id: string) => void] {
  const [theme, setTheme] = useState<string>(() => localStorage.getItem(KEY) || "aurora");

  useEffect(() => {
    const t = localStorage.getItem("token");
    axios
      .get(getFullUrl("/api/auth/menu-theme"), { headers: { Authorization: `Bearer ${t}` } })
      .then((r) => {
        const v = r.data?.data?.theme;
        if (v) {
          setTheme(v);
          localStorage.setItem(KEY, v);
        }
      })
      .catch(() => {});
  }, []);

  const choose = (id: string) => {
    setTheme(id);
    localStorage.setItem(KEY, id);
    const t = localStorage.getItem("token");
    axios
      .put(getFullUrl("/api/auth/menu-theme"), { theme: id }, { headers: { Authorization: `Bearer ${t}` } })
      .catch(() => {});
  };

  return [theme, choose];
}

export default function StudentThemePicker({ theme, onChoose }: { theme: string; onChoose: (id: string) => void }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="relative">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        title="Change theme"
        className="flex items-center gap-1.5 px-2 py-1.5 rounded-lg border border-white/50 hover:bg-white/20"
      >
        <span className="w-5 h-5 rounded-full ring-2 ring-white shadow" style={{ background: STUDENT_THEMES.find((t) => t.id === theme)?.sw }} />
        <span className="hidden sm:inline text-sm font-medium">Theme</span>
      </button>
      {open && (
        <div className="tp-theme-menu absolute right-0 mt-2 w-56 max-h-[70vh] overflow-y-auto rounded-xl border border-gray-200 bg-white shadow-2xl p-2 z-[60]">
          <p className="px-2 py-1 text-xs font-semibold text-slate-500 uppercase">Choose theme</p>
          {STUDENT_THEMES.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => {
                onChoose(t.id);
                setOpen(false);
              }}
              className={`w-full flex items-center gap-3 px-2 py-2 rounded-lg text-left hover:bg-gray-100 ${theme === t.id ? "bg-gray-100" : ""}`}
            >
              <span className="w-8 h-8 rounded-lg shadow-md shrink-0" style={{ background: t.sw }} />
              <span className="flex-1 text-sm font-semibold text-gray-900">{t.name}</span>
              {theme === t.id && <span className="text-green-600 text-sm font-bold">✓</span>}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

// Icon-only menu badge (gradient + 3D look comes from the theme CSS: .tp-icon)
const ICONS: Record<string, { Icon: any; grad: string }> = {
  "Profile": { Icon: FaUserGraduate, grad: "from-sky-400 to-blue-600" },
  "My Profile": { Icon: FaUserGraduate, grad: "from-sky-400 to-blue-600" },
  "Subjects": { Icon: FaBook, grad: "from-indigo-400 to-blue-700" },
  "Timetable": { Icon: FaCalendarAlt, grad: "from-cyan-400 to-teal-600" },
  "Attendance": { Icon: FaClipboardCheck, grad: "from-green-400 to-emerald-600" },
  "Exams": { Icon: FaPenFancy, grad: "from-violet-400 to-purple-600" },
  "Marks & Results": { Icon: FaAward, grad: "from-pink-400 to-fuchsia-600" },
  "Report Card": { Icon: FaChartBar, grad: "from-amber-400 to-orange-600" },
  "Fees": { Icon: FaRupeeSign, grad: "from-lime-400 to-green-600" },
  "Library": { Icon: FaBookReader, grad: "from-orange-300 to-amber-600" },
  "Complaints": { Icon: FaBullhorn, grad: "from-rose-400 to-red-600" },
  "Applications": { Icon: FaFileSignature, grad: "from-teal-400 to-cyan-600" },
  "Chapter Test": { Icon: FaBookOpen, grad: "from-emerald-400 to-green-600" },
};

export function PortalIcon({ label, emoji }: { label: string; emoji?: string }) {
  const m = ICONS[label];
  return (
    <span
      className={`tp-icon w-16 h-16 rounded-2xl bg-gradient-to-br ${m ? m.grad : "from-gray-400 to-gray-600"} flex items-center justify-center ring-1 ring-white/30 transition-transform duration-200 group-hover:-translate-y-1 group-hover:scale-105 group-active:scale-95`}
      role="img"
      aria-label={label}
    >
      {m ? <m.Icon className="text-white text-3xl drop-shadow" /> : <span className="text-3xl">{emoji}</span>}
    </span>
  );
}
