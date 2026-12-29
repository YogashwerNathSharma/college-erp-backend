import { useEffect, useMemo, useState } from "react";
import axios from "axios";
import { Link } from "react-router-dom";
import {
  FiX,
} from "react-icons/fi";
import {
  FaUserGraduate, FaKey, FaBullhorn, FaFileSignature, FaBookOpen, FaRupeeSign,
  FaClipboardCheck, FaPenFancy, FaAward, FaBookReader, FaCalendarAlt,
  FaUmbrellaBeach, FaMoneyCheckAlt, FaBell, FaUserTie, FaChartLine,
} from "react-icons/fa";
import { getFullUrl } from "../../utils/url";
import { useTeacherSection } from "../../context/TeacherSectionContext";
import { useInstitutionTerminology } from "../../hooks/useInstitutionTerminology";

// Icon-only menu: gradient icon badge per item (no card box)
const MENU_ICONS: Record<string, { Icon: any; grad: string }> = {
  "/teacher/my-students": { Icon: FaUserGraduate, grad: "from-sky-400 to-blue-600" },
  "/teacher/student-logins": { Icon: FaKey, grad: "from-amber-300 to-yellow-500" },
  "/teacher/complaints": { Icon: FaBullhorn, grad: "from-rose-400 to-red-600" },
  "/teacher/applications": { Icon: FaFileSignature, grad: "from-cyan-400 to-teal-600" },
  "/teacher/chapter-tests": { Icon: FaBookOpen, grad: "from-emerald-400 to-green-600" },
  "/teacher/fees": { Icon: FaRupeeSign, grad: "from-lime-400 to-green-600" },
  "/teacher/attendance": { Icon: FaClipboardCheck, grad: "from-green-400 to-emerald-600" },
  "/teacher/marks": { Icon: FaPenFancy, grad: "from-violet-400 to-purple-600" },
  "/teacher/skills": { Icon: FaAward, grad: "from-pink-400 to-fuchsia-600" },
  "/teacher/homework": { Icon: FaBookReader, grad: "from-orange-300 to-amber-600" },
  "/teacher/my-class/progress": { Icon: FaChartLine, grad: "from-fuchsia-400 to-purple-700" },
  "/teacher/timetable": { Icon: FaCalendarAlt, grad: "from-indigo-400 to-blue-700" },
  "/teacher/leave": { Icon: FaUmbrellaBeach, grad: "from-red-300 to-rose-500" },
  "/teacher/salary": { Icon: FaMoneyCheckAlt, grad: "from-teal-400 to-cyan-600" },
  "/teacher/notices": { Icon: FaBell, grad: "from-orange-400 to-red-500" },
  "/teacher/profile": { Icon: FaUserTie, grad: "from-indigo-400 to-violet-600" },
};

//////////////////////////////////////////////////////
// Teacher dashboard
// - Class teacher banner (only if this teacher is a class teacher)
// - Today's Present / Absent / Yesterday's absent in one row (clickable tiles, open a list)
// - Menu cards in ERP style: tinted card, big 3D-style emoji icon, label below.
// Backend: GET /api/section/my-class, GET /api/attendance/class
//////////////////////////////////////////////////////

// Each menu card has its own colour family, matching the ERP Masters style
const TONES = {
  blue: {
    card: "bg-blue-50 border-blue-100 dark:bg-blue-950/40 dark:border-blue-900/60",
    text: "text-blue-600 dark:text-blue-400",
  },
  emerald: {
    card: "bg-emerald-50 border-emerald-100 dark:bg-emerald-950/40 dark:border-emerald-900/60",
    text: "text-emerald-600 dark:text-emerald-400",
  },
  violet: {
    card: "bg-violet-50 border-violet-100 dark:bg-violet-950/40 dark:border-violet-900/60",
    text: "text-violet-600 dark:text-violet-400",
  },
  pink: {
    card: "bg-pink-50 border-pink-100 dark:bg-pink-950/40 dark:border-pink-900/60",
    text: "text-pink-600 dark:text-pink-400",
  },
  amber: {
    card: "bg-amber-50 border-amber-100 dark:bg-amber-950/40 dark:border-amber-900/60",
    text: "text-amber-600 dark:text-amber-400",
  },
  cyan: {
    card: "bg-cyan-50 border-cyan-100 dark:bg-cyan-950/40 dark:border-cyan-900/60",
    text: "text-cyan-600 dark:text-cyan-400",
  },
  rose: {
    card: "bg-rose-50 border-rose-100 dark:bg-rose-950/40 dark:border-rose-900/60",
    text: "text-rose-600 dark:text-rose-400",
  },
  teal: {
    card: "bg-teal-50 border-teal-100 dark:bg-teal-950/40 dark:border-teal-900/60",
    text: "text-teal-600 dark:text-teal-400",
  },
  orange: {
    card: "bg-orange-50 border-orange-100 dark:bg-orange-950/40 dark:border-orange-900/60",
    text: "text-orange-600 dark:text-orange-400",
  },
  indigo: {
    card: "bg-indigo-50 border-indigo-100 dark:bg-indigo-950/40 dark:border-indigo-900/60",
    text: "text-indigo-600 dark:text-indigo-400",
  },
  lime: {
    card: "bg-lime-50 border-lime-100 dark:bg-lime-950/40 dark:border-lime-900/60",
    text: "text-lime-600 dark:text-lime-400",
  },
};

// Emoji render as the OS's own 3D illustrated glyphs (Windows/macOS/mobile all
// show these as colourful 3D icons automatically \u2014 no image assets needed).
// Student Fees uses a plain \u20b9 glyph (not an emoji) so it always shows the
// Rupee sign \u2014 there is no dedicated "money bag with Rupee" emoji, and emoji
// money symbols default to Dollar/Yen art.
const CARDS = [
  { label: "My Students", path: "/teacher/my-students", emoji: "\ud83d\udc65", tone: TONES.blue },
  { label: "Student Logins", path: "/teacher/student-logins", emoji: "\ud83d\udd11", tone: TONES.indigo },
  { label: "Complaints", path: "/teacher/complaints", emoji: "\ud83d\udce3", tone: TONES.rose },
  { label: "Student Applications", path: "/teacher/applications", emoji: "\ud83d\udcdd", tone: TONES.cyan },
  { label: "Chapter Test", path: "/teacher/chapter-tests", emoji: "\ud83d\udcda", tone: TONES.teal },
  { label: "Student Fees", path: "/teacher/fees", glyph: "\u20b9", tone: TONES.lime },
  { label: "Mark Attendance", path: "/teacher/attendance", emoji: "\u2705", tone: TONES.emerald },
  { label: "Enter Marks", path: "/teacher/marks", emoji: "\ud83d\udcdd", tone: TONES.violet },
  { label: "Enter Skill", path: "/teacher/skills", emoji: "\ud83c\udfc5", tone: TONES.pink },
  { label: "Homework", path: "/teacher/homework", emoji: "\ud83d\udcda", tone: TONES.amber },
  { label: "Class Insights", path: "/teacher/my-class/progress", emoji: "\ud83d\udcca", tone: TONES.amber },
  { label: "My Timetable", path: "/teacher/timetable", emoji: "\ud83d\uddd3\ufe0f", tone: TONES.cyan },
  { label: "My Leave", path: "/teacher/leave", emoji: "\ud83d\udcc4", tone: TONES.rose },
  { label: "My Salary", path: "/teacher/salary", emoji: "\ud83d\udcb5", tone: TONES.teal },
  { label: "Notices", path: "/teacher/notices", emoji: "\ud83d\udd14", tone: TONES.orange },
  { label: "My Profile", path: "/teacher/profile", emoji: "\ud83d\udc64", tone: TONES.indigo },
];

interface SectionInfo {
  id: string;
  name: string;
  classId: string;
  academicYearId: string;
  label: string;
}

interface TodayCounts {
  submitted: boolean;
  present: number;
  absent: number;
  total: number;
  presentNames: string[];
  absentNames: string[];
}

interface YesterdayAbsent {
  date: Date;
  marked: boolean;
  names: string[];
}

interface ListModalState {
  title: string;
  subtitle?: string;
  items: string[];
  empty: string;
}

// "AAYUSH AAYUSH" -> "AAYUSH"; adds roll number in brackets when present
function displayName(rawName: string, rollNumber?: string | number | null): string {
  const parts = (rawName || "").trim().split(/\s+/).filter(Boolean);
  const name =
    parts.length === 2 && parts[0].toLowerCase() === parts[1].toLowerCase() ? parts[0] : parts.join(" ");
  return rollNumber ? `${name} (${rollNumber})` : name;
}

// Compact tile used for the Present / Absent / Yesterday row. Clickable, opens the list.
// Matches the reference design: label on top, a ring-bordered circle with the
// number centered, and a subtitle below \u2014 all stacked and centered.
function StatTile({
  label,
  value,
  sub,
  tone,
  onClick,
}: {
  label: string;
  value: React.ReactNode;
  sub?: string;
  tone: "green" | "red" | "amber";
  onClick?: () => void;
}) {
  // Light + dark variants so the tiles look right in both themes
  const TILE = {
    green: { card: "bg-emerald-50 border-emerald-200 dark:bg-emerald-950/40 dark:border-emerald-900/60", ring: "border-emerald-400 dark:border-emerald-500", label: "text-emerald-700 dark:text-emerald-300", value: "text-emerald-800 dark:text-emerald-200", sub: "text-emerald-700/80 dark:text-emerald-200/70" },
    red: { card: "bg-rose-50 border-rose-200 dark:bg-rose-950/40 dark:border-rose-900/60", ring: "border-rose-400 dark:border-rose-500", label: "text-rose-700 dark:text-rose-300", value: "text-rose-800 dark:text-rose-200", sub: "text-rose-700/80 dark:text-rose-200/70" },
    amber: { card: "bg-amber-50 border-amber-200 dark:bg-amber-950/40 dark:border-amber-900/60", ring: "border-amber-400 dark:border-amber-500", label: "text-amber-700 dark:text-amber-300", value: "text-amber-800 dark:text-amber-200", sub: "text-amber-700/80 dark:text-amber-200/70" },
  }[tone];
  return (
    <button
      type="button"
      onClick={onClick}
      className={`tp-stat w-full flex flex-col items-center justify-center gap-1.5 rounded-xl border p-3 min-w-0 shadow-sm transition hover:shadow-md hover:-translate-y-0.5 ${TILE.card}`}
    >
      <p className={`text-[10px] font-bold uppercase tracking-wide leading-tight text-center break-words ${TILE.label}`}>{label}</p>
      <span className={`w-14 h-14 rounded-full border-[3px] flex items-center justify-center shrink-0 bg-white/60 dark:bg-slate-900/40 ${TILE.ring}`}>
        <span className={`text-xl font-extrabold leading-none ${TILE.value}`}>{value}</span>
      </span>
      {sub && <p className={`text-[10px] leading-snug text-center break-words ${TILE.sub}`}>{sub}</p>}
    </button>
  );
}

// Popup listing students for a tile
function ListModal({ state, onClose }: { state: ListModalState; onClose: () => void }) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4" onClick={onClose}>
      <div
        className="w-full max-w-md rounded-2xl bg-white dark:bg-slate-900 border border-gray-200 dark:border-slate-700 shadow-xl p-5"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3 mb-3">
          <div>
            <h3 className="text-base font-bold text-gray-800 dark:text-white">{state.title}</h3>
            {state.subtitle && <p className="text-xs text-gray-500 dark:text-slate-400">{state.subtitle}</p>}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-gray-500 hover:bg-gray-100 dark:hover:bg-slate-800"
            aria-label="Close"
          >
            <FiX className="w-5 h-5" />
          </button>
        </div>
        {state.items.length === 0 ? (
          <p className="text-sm text-gray-500 dark:text-slate-400 py-6 text-center">{state.empty}</p>
        ) : (
          <ol className="max-h-80 overflow-y-auto divide-y divide-gray-100 dark:divide-slate-800">
            {state.items.map((n, i) => (
              <li key={`${n}-${i}`} className="py-2 text-sm text-gray-800 dark:text-slate-100 flex items-center gap-3">
                <span className="w-6 text-xs text-gray-400 dark:text-slate-500">{i + 1}.</span>
                {n}
              </li>
            ))}
          </ol>
        )}
      </div>
    </div>
  );
}

export default function TeacherDashboardPage() {
  const term = useInstitutionTerminology();
  const token = localStorage.getItem("token");
  const headers = useMemo(() => ({ Authorization: `Bearer ${token}` }), [token]);
  const user = useMemo(() => {
    try {
      return JSON.parse(localStorage.getItem("user") || "{}");
    } catch {
      return {};
    }
  }, []);

  // Shared across the whole Teacher Portal \u2014 fetched once by TeacherLayout, not per page.
  const { section } = useTeacherSection();
  const [todayCounts, setTodayCounts] = useState<TodayCounts | null>(null);
  const [yesterdayAbsent, setYesterdayAbsent] = useState<YesterdayAbsent | null>(null);
  const [listModal, setListModal] = useState<ListModalState | null>(null);


  // Today's present / absent count + names for the class-teacher section
  useEffect(() => {
    if (!section?.classId || !section?.id) return;
    const t = new Date();
    const today = `${t.getFullYear()}-${String(t.getMonth() + 1).padStart(2, "0")}-${String(t.getDate()).padStart(2, "0")}`;
    axios
      .get(getFullUrl("/api/attendance/class"), {
        headers,
        params: { classId: section.classId, sectionId: section.id, date: today, academicYearId: section.academicYearId },
      })
      .then((res) => {
        // Backend returns the service object directly (no { success, data } wrapper)
        const d = (res.data?.isMarked !== undefined ? res.data : res.data?.data) || {};
        const list: any[] = Array.isArray(d.students) ? d.students : [];
        const presentList = list.filter((s: any) => (s.status || "").toUpperCase() === "PRESENT");
        const absentList = list.filter((s: any) => (s.status || "").toUpperCase() === "ABSENT");
        const present = presentList.length;
        const absent = absentList.length;
        // markedCount 0 => attendance not taken for today yet
        // Submitted if the API says so, or if any student already has a saved status
        const submitted = !!d.isMarked || (d.markedCount ?? 0) > 0 || present + absent > 0;
        setTodayCounts({
          submitted,
          present,
          absent,
          total: list.length,
          presentNames: presentList.map((s: any) => displayName(s.name, s.rollNumber)),
          absentNames: absentList.map((s: any) => displayName(s.name, s.rollNumber)),
        });
      })
      .catch(() => setTodayCounts(null));
  }, [section, headers]);

  // Yesterday's absent students (local IST date, not UTC) for follow-up reminders
  useEffect(() => {
    if (!section?.classId || !section?.id) return;
    const y = new Date();
    y.setDate(y.getDate() - 1);
    const yesterday = `${y.getFullYear()}-${String(y.getMonth() + 1).padStart(2, "0")}-${String(y.getDate()).padStart(2, "0")}`;
    axios
      .get(getFullUrl("/api/attendance/class"), {
        headers,
        params: { classId: section.classId, sectionId: section.id, date: yesterday, academicYearId: section.academicYearId },
      })
      .then((res) => {
        const d = (res.data?.isMarked !== undefined ? res.data : res.data?.data) || {};
        const list: any[] = Array.isArray(d.students) ? d.students : [];
        const names = list
          .filter((s: any) => (s.status || "").toUpperCase() === "ABSENT")
          .map((s: any) => displayName(s.name, s.rollNumber));
        setYesterdayAbsent({ date: y, marked: !!d.isMarked, names });
      })
      .catch(() => setYesterdayAbsent(null));
  }, [section, headers]);

  const openPresent = () => {
    if (!todayCounts) return;
    setListModal({
      title: "Present today",
      subtitle: `${todayCounts.present} students`,
      items: todayCounts.presentNames,
      empty: "No student is present today.",
    });
  };

  const openAbsent = () => {
    if (!todayCounts) return;
    setListModal({
      title: "Absent today",
      subtitle: `${todayCounts.absent} students`,
      items: todayCounts.absentNames,
      empty: "No student is absent today.",
    });
  };

  const openYesterday = () => {
    if (!yesterdayAbsent) return;
    setListModal({
      title: "Yesterday's absent students",
      subtitle: yesterdayAbsent.date.toLocaleDateString("en-IN"),
      items: yesterdayAbsent.names,
      empty: yesterdayAbsent.marked ? "No student was absent yesterday." : "Yesterday's attendance was not taken.",
    });
  };

  // Yesterday tile: same row as Present / Absent
  const yesterdayTile = yesterdayAbsent ? (
    <StatTile
      tone="amber"
      label="Yesterday absent"
      onClick={openYesterday}
      value={yesterdayAbsent.marked ? yesterdayAbsent.names.length : "—"}
      sub={
        !yesterdayAbsent.marked
          ? "Attendance not taken"
          : yesterdayAbsent.names.length === 0
          ? "No one was absent"
          : "Tap to view names"
      }
    />
  ) : null;

  return (
    <div className="space-y-5">
      <div>
        <p className="text-sm text-gray-500">Welcome</p>
        <h2 className="text-xl font-bold text-gray-800">{user?.name || "Teacher"}</h2>
      </div>

      {section && (
        <div className="rounded-2xl bg-white border border-indigo-100 shadow-sm px-4 py-3 flex items-center gap-3">
          <div className="w-10 h-10 rounded-full bg-indigo-100 flex items-center justify-center text-lg">🏫</div>
          <div>
            <p className="text-xs text-gray-500">{term.classTeacher} of</p>
            <p className="text-base font-bold text-indigo-700">{section.label}</p>
          </div>
        </div>
      )}

      {section && todayCounts && todayCounts.submitted && (
        <div className="space-y-2">
          <p className="text-xs font-semibold text-gray-600">Today's attendance is submitted</p>
          <div className="grid grid-cols-3 gap-3">
            <StatTile
              tone="green"
              label="Present"
              onClick={openPresent}
              value={todayCounts.present}
              sub={todayCounts.total ? `${Math.round((todayCounts.present / todayCounts.total) * 100)}% of ${todayCounts.total}` : undefined}
            />
            <StatTile
              tone="red"
              label="Absent"
              onClick={openAbsent}
              value={todayCounts.absent}
              sub={todayCounts.total ? `${Math.round((todayCounts.absent / todayCounts.total) * 100)}% of ${todayCounts.total}` : undefined}
            />
            {yesterdayTile}
          </div>
        </div>
      )}

      {section && todayCounts && !todayCounts.submitted && (
        <>
          <div className="rounded-2xl bg-amber-50 border border-amber-200 p-4 flex items-center justify-between gap-3">
            <div>
              <p className="text-sm font-semibold text-amber-800">Today's attendance is not taken yet</p>
              <p className="text-xs text-amber-700">Present and absent counts will show here after submission.</p>
            </div>
            <Link to="/teacher/attendance" className="shrink-0 rounded-lg bg-amber-500 px-3 py-2 text-sm font-medium text-white">
              Mark
            </Link>
          </div>
          {yesterdayTile && <div className="grid grid-cols-1 gap-3">{yesterdayTile}</div>}
        </>
      )}

      <div className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-5 gap-x-2 gap-y-5 sm:gap-y-6 pt-2">
        {CARDS.map((c) => {
          const m = MENU_ICONS[c.path];
          return (
            <Link
              key={c.path}
              to={c.path}
              className="group flex flex-col items-center justify-start gap-2 transition"
            >
              <span
                className={`tp-icon w-16 h-16 sm:w-[72px] sm:h-[72px] rounded-2xl bg-gradient-to-br ${m ? m.grad : "from-gray-400 to-gray-600"} flex items-center justify-center ring-1 ring-white/30 transition-transform duration-200 group-hover:-translate-y-1 group-hover:scale-105 group-active:scale-95`}
                role="img"
                aria-label={c.label}
              >
                {m ? <m.Icon className="text-white text-3xl sm:text-[34px] drop-shadow" /> : <span className="text-3xl">{c.emoji}</span>}
              </span>
              <span className="text-[13px] font-semibold text-gray-900 dark:text-white text-center leading-tight">{c.label}</span>
            </Link>
          );
        })}
      </div>

      {listModal && <ListModal state={listModal} onClose={() => setListModal(null)} />}
    </div>
  );
}
