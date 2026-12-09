import { ArrowLeft, ArrowRight } from "lucide-react";
import { confirmDiscard } from "../../hooks/useUrlFilters";

//////////////////////////////////////////////////////
// ◀ Prev · Student dropdown · Next ▶
// "Ek student ek baar" fix (docs/REPEAT_PROCESS_AUDIT.md, Type B).
//
//  • Moves through the list the page already has (same exam/section/class).
//  • isDirty=true → asks before moving (unsaved marks/attendance/fees).
//  • Hidden in Print/PDF (no-print + print:hidden).
//////////////////////////////////////////////////////

export interface NavStudent {
  id: string;
  name: string;
  /** Optional extra shown in the dropdown: roll no / admission no */
  hint?: string;
}

interface Props {
  students: NavStudent[];
  currentId?: string | null;
  onChange: (studentId: string) => void;
  isDirty?: boolean;
  /** "Student" by default — e.g. "Teacher" for HR pages */
  label?: string;
  className?: string;
}

export default function StudentNavBar({
  students,
  currentId,
  onChange,
  isDirty = false,
  label = "Student",
  className = "",
}: Props) {
  if (!students || students.length === 0) return null;

  const index = currentId ? students.findIndex((s) => s.id === currentId) : -1;
  const prev = index > 0 ? students[index - 1] : null;
  const next = index !== -1 && index < students.length - 1 ? students[index + 1] : null;

  const go = (id: string) => {
    if (!id || id === currentId) return;
    if (!confirmDiscard(isDirty)) return;
    onChange(id);
  };

  return (
    <div
      data-print="hide"
      className={`no-print print:hidden flex flex-wrap items-center justify-between gap-2 px-3 py-2 bg-indigo-50 border border-indigo-100 rounded-xl ${className}`}
    >
      <button
        type="button"
        onClick={() => prev && go(prev.id)}
        disabled={!prev}
        className="inline-flex items-center gap-1.5 text-sm font-medium text-indigo-700 disabled:text-gray-400 disabled:cursor-not-allowed"
        title={prev ? `Previous ${label}: ${prev.name}` : `Previous ${label}`}
      >
        <ArrowLeft className="w-4 h-4" />
        <span className="max-w-[140px] truncate">{prev ? prev.name : `Prev ${label}`}</span>
      </button>

      <div className="flex items-center gap-2 min-w-0">
        <select
          value={index !== -1 ? students[index].id : ""}
          onChange={(e) => go(e.target.value)}
          className="border border-gray-300 rounded-lg px-2 py-1.5 text-sm bg-white text-gray-900 max-w-[240px]"
        >
          {index === -1 && <option value="">-- Select {label} --</option>}
          {students.map((s, i) => (
            <option key={s.id} value={s.id}>
              {i + 1}. {s.name}
              {s.hint ? ` (${s.hint})` : ""}
            </option>
          ))}
        </select>
        {index !== -1 && (
          <span className="text-xs text-gray-500 whitespace-nowrap">
            {index + 1} / {students.length}
          </span>
        )}
      </div>

      <button
        type="button"
        onClick={() => next && go(next.id)}
        disabled={!next}
        className="inline-flex items-center gap-1.5 text-sm font-medium text-indigo-700 disabled:text-gray-400 disabled:cursor-not-allowed"
        title={next ? `Next ${label}: ${next.name}` : `Next ${label}`}
      >
        <span className="max-w-[140px] truncate">{next ? next.name : `Next ${label}`}</span>
        <ArrowRight className="w-4 h-4" />
      </button>
    </div>
  );
}
