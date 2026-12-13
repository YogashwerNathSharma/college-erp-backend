import { useCallback, useEffect, useMemo, useRef } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";

//////////////////////////////////////////////////////
// 🔗 URL FILTERS — "Back dabate hi sab dobara chunna padta hai" fix
// (see docs/REPEAT_PROCESS_AUDIT.md)
//
// Rules this file guarantees:
//  • Filters live in the URL (?classId=..&sectionId=..), NOT in browser
//    storage — so another user on the same PC never sees your filter.
//  • URL is updated in `replace` mode — changing a filter does not add
//    history entries, so the Back button is not "filled up".
//  • Default values are kept OUT of the URL (clean links).
//  • Other params already in the URL (e.g. ?studentId=) are preserved.
//  • Frontend only — nothing here touches backend / API / permissions.
//////////////////////////////////////////////////////

export type FilterValues = Record<string, string>;

/**
 * Keep a page's working filters in the URL.
 *
 * const [filters, setFilter, setFilters, resetFilters] =
 *   useUrlFilters({ classId: "", sectionId: "", search: "", page: "1" });
 *
 * filters.classId             -> current value (default if absent)
 * setFilter("classId", id)    -> update one key (replace mode)
 * setFilters({ a, b })        -> update many keys at once
 * resetFilters(["sectionId"]) -> back to defaults (all keys if none given)
 */
export function useUrlFilters<T extends FilterValues>(defaults: T) {
  const [searchParams, setSearchParams] = useSearchParams();
  // `defaults` is usually an inline literal — keep the first render's copy.
  const defaultsRef = useRef(defaults);
  const keys = Object.keys(defaultsRef.current) as (keyof T & string)[];

  const filters = useMemo(() => {
    const out = { ...defaultsRef.current } as T;
    for (const k of keys) {
      const v = searchParams.get(k);
      if (v !== null) (out as FilterValues)[k] = v;
    }
    return out;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchParams]);

  // Several updates in the same click (e.g. change exam → clear schedule)
  // must build on each other, not on the stale params of this render.
  const pendingRef = useRef<URLSearchParams | null>(null);
  useEffect(() => {
    pendingRef.current = null;
  }, [searchParams]);

  const setFilters = useCallback(
    (patch: Partial<T>, opts?: { push?: boolean }) => {
      const next = new URLSearchParams(pendingRef.current ?? searchParams);
      for (const [k, raw] of Object.entries(patch)) {
        const v = raw == null ? "" : String(raw);
        const def = (defaultsRef.current as FilterValues)[k] ?? "";
        // Default → drop from URL. Empty value on a key whose default is NOT
        // empty (e.g. status "All" vs default "active") is kept as `?status=`
        // so it does not snap back to the default.
        if (v === def) next.delete(k);
        else next.set(k, v);
      }
      pendingRef.current = next;
      setSearchParams(next, { replace: !opts?.push });
    },
    [searchParams, setSearchParams]
  );

  const setFilter = useCallback(
    (key: keyof T & string, value: string) => {
      setFilters({ [key]: value } as unknown as Partial<T>);
    },
    [setFilters]
  );

  const resetFilters = useCallback(
    (only?: (keyof T & string)[]) => {
      const list = only && only.length ? only : keys;
      const patch: FilterValues = {};
      for (const k of list) patch[k] = (defaultsRef.current as FilterValues)[k] ?? "";
      setFilters(patch as Partial<T>);
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [setFilters]
  );

  return [filters, setFilter, setFilters, resetFilters] as const;
}

/**
 * Rule 3: if the class/section in the URL does not exist in the loaded
 * options (e.g. it belongs to another academic year), clear it SILENTLY.
 *
 * useDropInvalidFilter(filters.sectionId, sections.map(s => s.id),
 *   () => setFilter("sectionId", ""), { ready: !loading, keep: ["all"] });
 */
export function useDropInvalidFilter(
  value: string,
  validIds: string[],
  clear: () => void,
  opts: { ready?: boolean; keep?: string[] } = {}
) {
  const { ready = true, keep = [] } = opts;
  const idsKey = validIds.join("|");
  useEffect(() => {
    if (!ready || !value || keep.includes(value)) return;
    if (!validIds.includes(value)) clear();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, value, idsKey]);
}

/**
 * Rule 3 (year switch): when the user changes the global academic year
 * from the top bar, reset the given filters (class/section/student …).
 */
export function useResetOnAcademicYearChange(reset: () => void) {
  const ref = useRef(reset);
  ref.current = reset;
  useEffect(() => {
    const h = () => ref.current();
    window.addEventListener("academicYearChanged", h);
    return () => window.removeEventListener("academicYearChanged", h);
  }, []);
}

/**
 * Back button that RETURNS to the previous page with its filters intact
 * (browser history) instead of jumping to a hard-coded path that has lost
 * the filter. Falls back to `fallback` when the page was opened directly
 * (new tab / bookmark) and there is nothing in-app to go back to.
 */
export function useSmartBack(fallback: string) {
  const navigate = useNavigate();
  return useCallback(() => {
    const idx = (window.history.state as { idx?: number } | null)?.idx;
    if (typeof idx === "number" && idx > 0) navigate(-1);
    else navigate(fallback);
  }, [navigate, fallback]);
}

export const UNSAVED_MESSAGE =
  "Kuch changes save nahi hue hain. Bina save kiye aage badhein? (Changes chale jayenge)";

/**
 * Rule 4: where data is being written (marks, attendance, fees) ask before
 * moving on with unsaved changes. Returns true if it is OK to continue.
 */
export function confirmDiscard(isDirty: boolean, message = UNSAVED_MESSAGE): boolean {
  if (!isDirty) return true;
  return window.confirm(message);
}

/**
 * Rule 4 (refresh / tab close): browser's own "Leave site?" prompt while
 * there are unsaved changes.
 */
export function useBeforeUnloadWarning(isDirty: boolean) {
  useEffect(() => {
    if (!isDirty) return;
    const h = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = "";
    };
    window.addEventListener("beforeunload", h);
    return () => window.removeEventListener("beforeunload", h);
  }, [isDirty]);
}
