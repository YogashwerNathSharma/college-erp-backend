// reportCardTemplate.ts — shared logic for designer (custom) report card templates.
// Used by ReportCard.tsx (single) and BulkReportCard.tsx (bulk print) so both
// fill and lay out the template the same way. Before, this code was copied in
// both files.

export interface TemplateSubject {
  subjectName?: string;
  maxMarks?: number | string | null;
  obtainedMarks?: number | string | null;
  grade?: string | null;
  status?: string | null;
}

const SUBJECT_KEYS = ["{{subject_name}}", "{{max_marks}}", "{{marks_obtained}}", "{{obtained_marks}}"];

// Does this element belong to the repeating "one row per subject" part?
export const hasSubjectPlaceholder = (el: any): boolean => {
  const t = (el && el.text) || "";
  return SUBJECT_KEYS.some((k) => t.includes(k));
};

// Fill {{subject_name}}, {{max_marks}}, {{marks_obtained}} ... for one subject row.
export const fillSubjectPlaceholders = (text: string, subj: TemplateSubject): string => {
  const obtained = subj.obtainedMarks !== null && subj.obtainedMarks !== undefined ? String(subj.obtainedMarks) : "AB";
  return text
    .replace(/\{\{subject_name\}\}/g, subj.subjectName || "")
    .replace(/\{\{max_marks\}\}/g, String(subj.maxMarks || ""))
    .replace(/\{\{marks_obtained\}\}/g, obtained)
    .replace(/\{\{obtained_marks\}\}/g, obtained)
    .replace(/\{\{subject_grade\}\}/g, subj.grade || "")
    .replace(/\{\{subject_status\}\}/g, subj.status || "");
};

// Fill the general {{key}} placeholders from a map (unknown keys stay as they are).
export const fillGeneralPlaceholders = (text: string, map: Record<string, string | undefined>): string =>
  text.replace(/\{\{(\w+)\}\}/g, (match, key) => (map[key] !== undefined ? String(map[key]) : match));

// The template has ONE subject row. Repeat it for every subject and push
// everything below it down by (subjects - 1) rows. Each repeated element gets
// `_subjectIndex` so the renderer knows which subject to fill in.
export const expandTemplateElements = (elements: any[], subjectCount: number): any[] => {
  const others: any[] = [];
  const subjectRow: any[] = [];
  let baseY = 0;
  let rowHeight = 30;
  for (const el of elements || []) {
    if (hasSubjectPlaceholder(el)) {
      if (subjectRow.length === 0) {
        baseY = el.y;
        rowHeight = el.height || 30;
      }
      subjectRow.push(el);
    } else {
      others.push(el);
    }
  }
  const extraRows = Math.max(0, subjectCount - 1);
  const out: any[] = others.map((el) =>
    subjectRow.length > 0 && el.y > baseY ? { ...el, y: el.y + extraRows * rowHeight } : el
  );
  if (subjectRow.length > 0) {
    for (let s = 0; s < subjectCount; s++) {
      for (const el of subjectRow) out.push({ ...el, id: `${el.id}_s${s}`, y: baseY + s * rowHeight, _subjectIndex: s });
    }
  }
  return out;
};
