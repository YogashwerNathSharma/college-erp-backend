# Exam Module – Audit Status (updated 8 Dec 2026, 10:30 PM IST)

Status key: ✅ done in code (NOT yet run/tested) · ⏳ pending · ❓ needs your decision

> Nothing below has been built or run yet. "Done" means the code is changed. Test before trusting it.

---

## 0. Do this once before testing

| # | Step | Why |
|---|---|---|
| 0.1 | `cd backend` → `npx prisma generate` → `npx prisma db push` → restart backend | New `Student.houseId` field + 8 new indexes |
| 0.2 | `npm run build` in **backend** and **frontend** | Confirms nothing is broken. Paste any error |
| 0.3 | **Regenerate Results** for every exam | Absent rule, grade scale, % fix, section-wise rank, no-marks students apply only to new results |
| 0.4 | Check **Grade Settings** of exam `6ac64b826b10f7b77972d8eb` | Bands look like marks-out-of-60, not 0–100 % |
| 0.5 | Save marks once + Generate Results once | Transaction check (A3) |
| 0.6 | Assign houses: **Masters → House Master → Assign House to Students** | House shows "NA" until assigned |

---

## 1. Done in this session

### Correctness
| Item | What changed | Files |
|---|---|---|
| Term labels | Class Teacher Evaluation shows **Term-1 / Term-2** | report-card-print-data.service.ts + 4 frontend files |
| Fix 1 | Dead broken save code removed | teacher-portal/MarksEntryPage.tsx |
| Fix 2 | Saving one section no longer deletes other sections' marks; delete+insert in one transaction | exam.service.ts |
| Fix 3 | Server checks marks (0 ≤ marks ≤ max, right subject/student/school) | marks-validation.service.ts (new), marks-student.service.ts |
| Fix 5 | Every student/class/section lookup checks tenant | exam.service.ts, seating.service.ts, bulk-admit-cards.service.ts |
| Fix 6 | Manual formula uses a safe calculator (no code injection) | exam.service.ts |
| Fix 7 | ABSENT = FAIL, LEAVE/MEDICAL not counted; AB / L / ML shown | exam.service.ts, ReportCard.tsx, BulkReportCard.tsx |
| Fix 8 | Results + report card use same grade scale | exam.service.ts |
| Fix 9 | Deleted-subject marks no longer inflate % | exam.service.ts |
| Fix 10 | "Marks changed – regenerate results" warning | exam.service/controller, Results.tsx, ReportCard.tsx |
| Fix 11 + new | One rank rule, ties 1,1,3, **section-wise** everywhere | exam.service.ts |
| Fix 12 | One Half Yearly rule (FA before SA1 + SA1) | exam.service.ts |
| Fix 13 | One absence no longer drops a whole subject | exam.service.ts |
| Fix 14 | One source for max/passing marks + division | exam-subject-config.service.ts (new) |
| Fix 15 | Same subject order everywhere (sortOrder, oldest first) | exam.service.ts |
| Fix 16 | Subject with marks but not in Add Subjects appears on report card | exam-subject-config.service.ts |
| Fix 17 | Life Skills template = last exam on the card | exam.service.ts |
| Fix 18 | Generate Results in one transaction, no row pile-up | exam.service.ts |
| Fix 19 | Students with no marks appear in Results (FAIL, last) | exam.service.ts |
| Fix 21 | Bulk admit cards by examId + same academic year | bulk-admit-cards.service.ts, AdmitCardPage.tsx, ExamReports.tsx |
| Fix 22 | Old PDF report card works and matches main report card | reports/report-card-pdf.service.ts, ReportCardPDFPage.tsx |
| Grades | Marks Entry grade gap + overall grade match report card | MarksEntry.tsx (logic only, UI unchanged) |
| A1 | Consolidated card Pass/Fail by subject rule (not % ≥ 33) | exam.service.ts + 2 consolidated pages |
| A4 | Division from backend; each exam column shows its own division | same |
| A2 | Admit Card page Load/Generate/Delete only same academic year; Delete lists classes | AdmitCardPage.tsx |
| A5 | Consolidated card uses shared subject helper | exam.service.ts |
| A6 | Consolidated card shows L / ML | exam.service.ts + 2 consolidated pages |
| A7 | Aggregated card built from consolidated data (one code path) | exam.service.ts |
| A8 | Inactive subjects not on report card when Add Subjects is empty | exam-subject-config.service.ts |
| A10 | Single consolidated card shows real error | exam.service.ts |
| House | `Student.houseId`, house on consolidated cards, assign screen inside House Master | schema.prisma, student-house.routes.ts (new), AssignHousePage.tsx (new), MasterModule.tsx |

### Security
| Item | What changed |
|---|---|
| Fix 4 | All exam routes need permission; students/parents blocked; duplicate auth removed |
| A9 | Teacher sees/saves only own class/subject; class-teacher-only → own section (exam-teacher-scope.middleware.ts, new) |

### Speed
| Item | What changed |
|---|---|
| Indexes | 8 new indexes (MarksEntry ×2, ExamSubject, ResultSummary, Exam, Subject, AdmitCard, ExamSchedule) |
| Dashboard | Toppers: 2 queries total instead of 2 per class |
| Marks Entry load | Map lookups, only 4 student fields |
| Marks Entry typing | Per-student summary cached |
| Consolidated / bulk print | Map lookups (11 places), parallel queries, POST for student list |
| Report card (single/bulk/PDF) | 11 queries in one parallel round, Map lookups |
| Results page | No extra `/marks` call; sections come with `/results` |
| Schedule Print | All schedules fetched in parallel |
| Uploads | Photos/logos cached 1 day |
| Bulk print | Waits for images before print dialog |
| Bulk Create Exam | ~290 → ~14 DB calls; subject match same year + not deleted |
| Seating | One delete + one bulk insert; enrollments in one query |

### Cleanup
| Item | What changed |
|---|---|
| Fix 20 | Duplicate formula run, duplicate sort, duplicate `select` removed |
| Fix 23 | 6 dangerous/obsolete `ensure-*` scripts deleted; their changes kept in source |
| Fix 24 | Single report card + single consolidated reuse bulk code (~600 lines removed) |
| A13 | Inline route handlers moved to exam-misc.controller.ts (new) |
| A14 | schema.backup.prisma deleted (in git history) |
| A16 | BulkReportCard per-student fallback removed |

### UI
Exam list icons in one row under each exam (mobile + desktop) · bulk card fits mobile screen · school name full size in print.

---

## 2. Still pending

| ID | What | Who / next step |
|---|---|---|
| A3 | Transactions (Fix 2, 3, 18) may fail if MongoDB isn't a replica set | ⏳ You test step 0.5. If "replica set"/"Transaction" error → I switch to safe non-transaction writes |
| A12 | Remove `@ts-nocheck` from exam.service.ts, seating.service.ts, bulk-admit-cards.service.ts | ⏳ Delete the line, run `npx tsc --noEmit -p .`, paste errors |
| A11 | Can Principal generate results? (now Admin only) | ❓ Your decision |
| A15 | Photo thumbnails for bulk print | ❓ Needs `npm install sharp` in backend |
| A17 | Marks Entry row as separate component (typing speed for very big classes) | ❓ Skipped – you asked not to change Marks Entry |
| – | Exam list (`GET /api/exam`) shows all exam names to teachers; seating/invigilator lists not teacher-scoped | Low risk (no marks data). Optional |
| – | Fix 25 strict types (same as A12) | ⏳ |

---

## 3. Test checklist (after step 0)

- [ ] Marks Entry: save, wrong mark (999) refused, other section's marks untouched
- [ ] Results: regenerate → absent student FAIL, section-wise rank, no `/marks` call in Network tab
- [ ] Single report card = bulk report card = PDF (same numbers, AB/L/ML)
- [ ] Consolidated single = bulk = ReportCard "Annual" (total, %, grade, rank, Pass/Fail, division)
- [ ] House shows after assigning in House Master
- [ ] Teacher login: own section works, other class URL → 403
- [ ] Admit Card Delete ALL lists only this year's classes (click Cancel)
- [ ] Bulk Create Exam for 2–3 classes; Seating "whole exam"
- [ ] Print preview: one page per student, school name size OK
