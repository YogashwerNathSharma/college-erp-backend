import prisma from "../../utils/prisma";

/**
 * Student performance (entered by the CLASS TEACHER, read by the Founder).
 * Subjects come from the class's own subjects (Subject model: classId + academicYearId) — never hard-coded.
 * Stored in SystemSetting (tenant + module + key "<yearId>:<sectionId>"). Separate from report-card data.
 */
export const PERF_MODULE = "student-performance";
export const SKILLS = ["Reading", "Writing", "Handwriting"];
export const DISCIPLINE = ["Behaviour", "Punctuality", "Homework", "Cleanliness"];
export const LEVELS = ["Weak", "Average", "Good", "Excellent"];
export const DISC_LEVELS = ["Needs improvement", "Satisfactory", "Good", "Excellent"];
export const OVERALL = ["Weak", "Average", "Smart"];

export const parseJson = (v?: string | null) => { try { return v ? JSON.parse(v) : null; } catch { return null; } };

export const classSubjects = async (tenantId: string, classId: string, yearId: string): Promise<{ id: string; name: string }[]> => {
  const rows: any[] = await prisma.subject.findMany({ where: { tenantId, classId, academicYearId: yearId, isActive: true } as any, select: { id: true, name: true } } as any);
  return rows.map((r) => ({ id: r.id, name: r.name })).sort((a, b) => a.name.localeCompare(b.name));
};

export const loadPerf = async (tenantId: string, yearId: string, sectionId: string) => {
  const row = await prisma.systemSetting.findFirst({ where: { tenantId, module: PERF_MODULE, key: `${yearId}:${sectionId}` }, select: { value: true } });
  const d = parseJson(row?.value);
  return d && typeof d === "object" && d.students && typeof d.students === "object" ? d : { students: {} };
};

export const compareValues = (prev: any, cur: any, subjName: Map<string, string>) => {
  if (!prev || !cur) return null;
  const changes: { field: string; from: string; to: string; better: boolean }[] = [];
  let net = 0, compared = 0;
  const cmp = (label: string, list: string[], a?: string, b?: string) => {
    if (!a || !b) return;
    const ia = list.indexOf(a), ib = list.indexOf(b);
    if (ia < 0 || ib < 0) return;
    compared++; net += ib - ia;
    if (ia !== ib) changes.push({ field: label, from: a, to: b, better: ib > ia });
  };
  cmp("Overall", OVERALL, prev.overall, cur.overall);
  for (const id of Object.keys(cur.subjects || {})) cmp(subjName.get(id) || "Subject", LEVELS, prev.subjects?.[id], cur.subjects[id]);
  for (const k of SKILLS) cmp(k, LEVELS, prev.skills?.[k], cur.skills?.[k]);
  for (const k of DISCIPLINE) cmp(k, DISC_LEVELS, prev.discipline?.[k], cur.discipline?.[k]);
  if (!compared) return null;
  return { trend: net > 0 ? "improved" : net < 0 ? "declined" : "same", changes };
};

export const changeOf = (entry: any, subjName: Map<string, string>) => {
  const hist: any[] = Array.isArray(entry?.history) ? entry.history : [];
  return hist.length ? compareValues(hist[hist.length - 1]?.values, entry.values, subjName) : null;
};

export const summarize = (doc: any, students: { id: string; name: string }[], subjects: { id: string; name: string }[]) => {
  const subjName = new Map<string, string>(subjects.map((s) => [s.id, s.name]));
  const weakBy: { label: string; kind: string; count: number; students: string[] }[] = [];
  const add = (label: string, kind: string, pred: (v: any) => boolean) => {
    const who = students.filter((s) => pred(doc.students[s.id]?.values)).map((s) => s.name);
    if (who.length) weakBy.push({ label, kind, count: who.length, students: who.slice(0, 40) });
  };
  add("Overall", "overall", (v) => v?.overall === "Weak");
  subjects.forEach((sb) => add(sb.name, "subject", (v) => v?.subjects?.[sb.id] === "Weak"));
  SKILLS.forEach((k) => add(k, "skill", (v) => v?.skills?.[k] === "Weak"));
  const disciplineConcerns = students.map((s) => {
    const d = doc.students[s.id]?.values?.discipline || {};
    return { name: s.name, fields: DISCIPLINE.filter((k) => d[k] === "Needs improvement") };
  }).filter((x) => x.fields.length);
  const overall = { weak: 0, average: 0, smart: 0, notEntered: 0 };
  let entered = 0, improved = 0, declined = 0, same = 0;
  const perStudent: Record<string, any> = {};
  for (const s of students) {
    const e = doc.students[s.id];
    if (!e?.values) { overall.notEntered++; continue; }
    entered++;
    const o = e.values.overall;
    if (o === "Weak") overall.weak++; else if (o === "Average") overall.average++; else if (o === "Smart") overall.smart++; else overall.notEntered++;
    const ch = changeOf(e, subjName);
    if (ch) { perStudent[s.id] = ch; if (ch.trend === "improved") improved++; else if (ch.trend === "declined") declined++; else same++; }
  }
  return { entered, weakBy, disciplineConcerns, overall, improved, declined, same, perStudent };
};
