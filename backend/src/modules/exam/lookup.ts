// lookup.ts — fast "find by id" for lists loaded once from the database.
//
// `list.find(x => x.id === id)` inside a loop scans the whole list every time
// (80 students x 80 students = 6,400 checks; a whole-school admit card print
// was ~2 million). These helpers build a Map ONCE per list + key and reuse it,
// so each lookup is instant. Same result as .find / .filter:
//   findBy(list, "id", v)      === list.find(x => x.id === v)      (first match)
//   filterBy(list, "examId", v) ≈ list.filter(x => x.examId === v) (new array)
// The index is tied to the array object, so a re-assigned list gets a fresh
// index. Do not use on a list you push/splice into after the first lookup.

const firstIndex = new WeakMap<object, Map<string, Map<unknown, unknown>>>();
const groupIndex = new WeakMap<object, Map<string, Map<unknown, unknown[]>>>();

export function findBy<T = any>(list: T[] | null | undefined, key: string, value: unknown): T | undefined {
  if (!Array.isArray(list) || value === undefined || value === null) return undefined;
  let perList = firstIndex.get(list);
  if (!perList) { perList = new Map(); firstIndex.set(list, perList); }
  let m = perList.get(key);
  if (!m) {
    m = new Map();
    for (const item of list as any[]) {
      const k = item?.[key];
      if (k !== undefined && k !== null && !m.has(k)) m.set(k, item);
    }
    perList.set(key, m);
  }
  return m.get(value) as T | undefined;
}

export function filterBy<T = any>(list: T[] | null | undefined, key: string, value: unknown): T[] {
  if (!Array.isArray(list) || value === undefined || value === null) return [];
  let perList = groupIndex.get(list);
  if (!perList) { perList = new Map(); groupIndex.set(list, perList); }
  let m = perList.get(key);
  if (!m) {
    m = new Map();
    for (const item of list as any[]) {
      const k = item?.[key];
      if (k === undefined || k === null) continue;
      const bucket = m.get(k);
      if (bucket) bucket.push(item); else m.set(k, [item]);
    }
    perList.set(key, m);
  }
  return ((m.get(value) as T[] | undefined) || []).slice();
}

// Debug logs only when EXAM_DEBUG=1 (they ran on every request before).
export const debugLog = (...args: any[]) => { if (process.env.EXAM_DEBUG) console.log(...args); };
