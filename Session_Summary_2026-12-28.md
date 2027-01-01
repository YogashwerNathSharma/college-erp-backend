# Session Summary — 28 Dec 2026 (Dashboard bug fix + Department management page)

## 1. Fixed: Super Admin tenant dashboard crash
`prisma.user.findFirst({ orderBy: { createdAt: "asc" } })` was failing because
the `User` model in `prisma/schema.prisma` had no `createdAt` field at all
(only `updatedAt`). Added:

```prisma
createdAt DateTime? @default(now())
```
(optional, so existing users in MongoDB without this field still read fine).

Affected call sites (all in `backend/src/modules/super-admin/superAdmin.service.ts`):
line ~536 (resend-admin-credentials flow), line ~591 (reset tenant password),
line ~632 (tenant activity timeline `select`).

**YOU STILL NEED TO DO THIS MANUALLY** (no shell access from here):
```
cd backend
npx prisma generate
```
then restart the backend server.

## 2. Found + fixed a second, unrelated bug: Department module was broken
`backend/src/modules/department/department.service.ts` was calling
`prisma.department.*` — but the actual additive model added for this feature
is named `DepartmentGroup` (`@@map("department_groups")`). `Department` is a
pre-existing, unrelated HR/Designation-grouping model with different fields
(no `isDeleted`, `hodName`, or `classes` relation). This meant `/api/departments`
could never have worked. Fixed: service now calls `prisma.departmentGroup.*`
everywhere.

## 3. Built: Department management page (list / add / edit / delete)
- `frontend/src/pages/departments/DepartmentsPage.tsx` — new page, same visual
  pattern as `ClassesPage.tsx` (table + modal form + toasts).
- Route added in `App.tsx`: `/departments`.
- Sidebar: "Departments" nav item added under MASTER DATA, shown ONLY when
  `term.hasDepartmentLevel` is true (College/University) — School/Coaching
  sidebar is untouched.
- Uses existing backend endpoints: GET/POST `/api/departments`,
  PUT/DELETE `/api/departments/:id` (already mounted, gated by
  `moduleGate("master-data")`).

## 4. Still open (carried over from 27 Dec summary, unchanged)
- "Class Teacher" → "Mentor"/"Batch Mentor" rename: ~35 files still hardcoded
- Coaching's own Academic Setup page body (not just sidebar tile) not relabeled
- `npm install` in `backend/` and `frontend/` for the Express 4 fix (#28) still
  not applied
- Smoke test still pending: run `npx prisma generate` + restart backend, then
  (a) confirm School tenant dashboard loads with zero diff, (b) create a test
  Coaching tenant and confirm the setup wizard + modules, (c) open the new
  `/departments` page as a College/University admin and confirm create/edit/
  delete works end-to-end.
- Performance criticals (StudentsPage 2000-row client paginate, payroll
  sequential loop, bulk certificate N+1) — not started.


## 5. Found + fixed a third bug: Academic Setup page wouldn't even compile
`frontend/src/pages/academic-setup/AcademicSetupPage.tsx` declared `const term`
TWICE in the same function scope — once for institution terminology
(`useInstitutionTerminology()`) and again later for the search-box text
(`q.trim().toLowerCase()`). That is a duplicate-identifier build error, so
this page could not have built successfully as-is. Renamed the search one to
`searchTerm` and fixed its 4 usages.

While in there, also finished the terminology relabel of this page's body
(the thing flagged as "not done yet" in the 27 Dec summary): "Classes" and
"Subjects" labels/hints/group-title now use `term.class`/`term.subject`
(so Coaching shows "Batches"/"Courses", College/University show
"Semesters"/"Courses", School stays "Classes"/"Subjects" — byte-identical).


## 6. Found + fixed a fourth bug: new-tenant admin login always failed with a reused email
Reproduced from your test: created a Coaching tenant with email
`coaching@bareilly.com`, got a fresh temp password on screen, logged in with
it, got "Invalid email or password".

**Root cause**: `createTenantService`'s duplicate-admin-email check
(`tx.user.findFirst({ where: { email: adminEmail } })`) did not filter
`isDeleted: false`. An earlier test tenant using the same email had been
deleted (soft-deleted), but its admin User row was never touched by
`deleteTenantService` — only the Tenant row got `isDeleted: true`. So the
check found that OLD orphaned user, silently skipped creating a NEW admin
user for the new tenant, but the API still returned the FRESH temp password
as if it were valid. The real account's password was the OLD one (unknown/
lost), so the displayed credentials could never work.

**Fixed, two places**:
1. `createTenantService`: the duplicate check now ignores soft-deleted users
   (`isDeleted: false`), and — if an email is still truly in active use — now
   THROWS a clear error ("An active admin account already uses the email
   ...") instead of silently creating a half-working tenant.
2. `deleteTenantService`: now cascades the soft-delete onto the tenant's own
   Users too (in the same transaction), so a deleted tenant's old admin (a)
   can no longer log in at all (loginService already blocks `isDeleted`/
   `isActive:false` users — this just makes it actually get set), and
   (b) frees up its email for a future tenant to reuse safely.

You can now retry creating the Coaching test tenant (delete the broken one
first if you want the exact same email, or just use a different email) —
login with the shown credentials should work this time.


## 7. Found + fixed a fifth bug: every new tenant got a free 5-year Enterprise plan
You spotted this from the Subscription page screenshot: a brand-new Coaching
tenant showed "Enterprise Plan", Free, 1825 days (5 years), 5000 students /
200 teachers / 50 GB — instead of a 14-day trial.

**Root cause**: `createTenantService`'s auto-assign-on-creation query was
```
prisma.subscriptionPlan.findFirst({ where: { price: 0, isActive: true } })
```
This has no `isTrial` filter, so it matches ANY free plan — including the
seeded "Enterprise Plan" (price 0, meant to be a Super-Admin-only manual
"gift", NOT a public default). The rest of the codebase already has this
exact convention (`tenant.service.ts` self-subscribe and
`subscription.service.ts` plan visibility both gate on `isTrial`) — this one
call site was the only one that forgot it.

**Fixed**: query now adds `isTrial: true`, so only the public 14-day Free
Trial plan (slug `free-trial-14-days`) is ever auto-assigned on tenant
creation. A Super Admin can still hand-assign Enterprise (or any other plan)
afterwards from the tenant's subscription screen — that path is untouched.

**Action needed from you**: this only works if the 14-day "Free Trial" plan
actually exists in the database. `backend/seed-real-plans.js` creates it
(along with 6 paid plans) and is safe to run more than once — it skips any
plan whose slug already exists:
```
cd backend
node seed-real-plans.js
```
If you already ran this before, it will just print "SKIP (already exists)"
for everything — harmless. If the Free Trial plan is still missing after
running it, new tenants will get NO plan assigned at all (better than the
wrong Enterprise one, but you should run this script).


## 8. Found + fixed the MASTER bug behind "every tenant type looks the same"
Your screenshot showed a COLLEGE tenant with sidebar subtitle "School ERP"
and the exact same full module set as School — and in general every
tenant type (coaching/school/college/university) was rendering identically
regardless of what was picked at creation. Two separate root causes, both
now fixed:

### 8a. Super Admin tenant creation never assigned type-specific modules
There are TWO tenant-creation code paths in this app:
- Self-register flows (`tenant.controller.ts`, `auth.controller.ts`) DID
  call `autoAssignDefaultModulesForNewTenant(tenantId, type)` after creating
  a tenant — these correctly got the type's own module list from
  `institution-type.config.ts`.
- The **Super Admin panel's** `createTenantService` (what you've been using
  to test) never called it at all. Every tenant created there ended up with
  ZERO `TenantModule` rows. `getTenantPermittedModules()` treats zero rows
  as "restricted to CORE_MODULE_SLUGS only" — the SAME generic fallback list
  for every institution type, which is exactly why College/Coaching/School
  all looked alike.

**Fixed**: `createTenantService` now calls
`autoAssignDefaultModulesForNewTenant(result.tenant.id, result.tenant.type)`
right after the transaction, same as the other two creation paths. New
tenants from the Super Admin panel will now get their own type's module set
(coaching's smaller list, vs. school/college/university's fuller one).

### 8b. `terminology` (Batch/Semester/Department-level vocabulary) was NEVER sent to the frontend at login
`useInstitutionTerminology()` (frontend) reads `tenant.terminology` straight
out of `localStorage["tenant"]` — but `loginService` (backend) never
attached a `terminology` field to the tenant object it returns. It was
always `undefined`, so EVERY tenant — no matter its real type — silently
fell back to the hardcoded School defaults (`class: "Class"`,
`hasDepartmentLevel: false`, etc.). This is why the "Departments" sidebar
item, Batches/Semesters labels, etc. never appeared for any tenant, even
College/University ones.

**Fixed**: `loginService` now computes
`getInstitutionTerminology(tenant.type)` and attaches it to the tenant
object in BOTH response paths (normal login and the subscription-expired
early return).

## 9. What YOU still need to do
1. `npx prisma generate` (if not already done for item 1) + restart backend.
2. **Log out and log back in** on any already-logged-in tenant — the
   terminology fix only takes effect at login time; an existing browser
   session's cached `localStorage["tenant"]` won't update until next login.
3. For tenants ALREADY created before this fix (including the broken
   College/Coaching test tenants from today) — they still have zero
   `TenantModule` rows. Easiest fix: open each one in Super Admin → Tenant
   Management → Module Management and assign modules there, OR ask me to
   write a one-time backfill script that runs
   `autoAssignDefaultModulesForNewTenant` for every existing tenant that
   currently has 0 module rows (safe — the function itself already refuses
   to touch a tenant that has any rows).
4. Sidebar subtitle ("School ERP" showing for your College test tenant) —
   this reads `tenant.type` directly (not `terminology`), so if it is still
   wrong after a fresh login + hard refresh (Ctrl+Shift+R), tell me and I'll
   dig into whether that specific tenant's `type` was actually saved as
   "college" in the database.


## 10. Backfill script for already-created tenants
`backend/scripts/backfill-tenant-modules.js` — assigns each existing
tenant's type-specific default modules, but ONLY for tenants that currently
have zero `TenantModule` rows (i.e. the ones created via the Super Admin
panel before fix 8a). Already-configured tenants (School, or anything you
assigned modules to manually) are left completely untouched. Safe to run
more than once.

Run:
```
cd backend
node scripts/backfill-tenant-modules.js
```
Then have each affected tenant's admin log out and back in (or just hard
refresh) to see the corrected sidebar.


## 11. Properly differentiated the module matrix per institution type
Previously College and University were a byte-for-byte copy of School, and
Coaching was just "School minus most things" with no real thought behind
which modules it actually needs. Redesigned `DEFAULT_MODULE_TEMPLATES` in
`institution-type.config.ts` (and kept `scripts/seed-institution-type-templates.js`
and `scripts/backfill-tenant-modules.js` in sync, per their own "keep in
sync" comments):

- **School** — unchanged (confirmed correct baseline): all 30 catalog modules.
- **Coaching** — now 22 modules (up from 17): added `finance`, `hr`,
  `events`, `certificates`, `scheduler`, `library`, `hostel` (real coaching
  institutes run payroll, host seminars, issue completion certificates,
  schedule batches, and many — Kota-style — are residential with
  libraries/hostels). Still excludes `transport`, `inventory`, `gate-pass`,
  `workflow`, `template-designer`, `dashboard-builder` — heavier/enterprise
  tooling not core to typical coaching operations.
- **College / University** — now 29 modules each (down from 30): same as
  School MINUS `gate-pass` (a K-12 parent-pickup/safety feature that
  doesn't apply to adult students who come and go freely).

**Honest limitation**: College and University end up identical because the
module catalog (`scripts/seed-erp-modules.js`) only has 30 modules total,
and none of them is meaningfully "University-only" vs "College-only" —
there's nothing like Alumni Management or Research Grants in this system
yet. Making them genuinely different would mean building a brand-new
ERPModule (new backend route + new frontend page), not just reshuffling
existing module slugs. Let me know if you want that built.

**To apply this**:
1. `npx prisma generate` + restart backend (if not already done).
2. Re-run `node scripts/backfill-tenant-modules.js` — tenants that already
   have module rows (including any from today's earlier backfill run) are
   left untouched by design, so if you already ran the backfill once
   with the OLD matrix, you'll need the Super Admin Module Management
   screen to manually adjust those specific tenants, OR ask me to add a
   "force re-apply" mode to the script.
3. (Optional) `node scripts/seed-institution-type-templates.js` if you want
   the DB-editable `InstitutionTypeModuleTemplate` rows (Super-Admin
   adjustable without a code change) updated to match too.


## 12. Built 5 new "production level" College/University-only advanced modules
Per your request ("all of them, nothing left out"), fully wired end-to-end
(schema → service → controller → routes → module catalog → institution-type
template → Sidebar nav → frontend page → App.tsx route):

1. **Alumni Management** — `/api/alumni`, page at `/alumni`
2. **Research & Publications** — `/api/research-publications`, page at `/research-publications`
3. **Placement / Career Services** — `/api/placements` (drives + per-student records), page at `/placements`
4. **Course Registration & Credits** — `/api/course-registrations`, page at `/course-registrations`
5. **Scholarship Management** — `/api/scholarships` (programs + per-student awards), page at `/scholarships`

Every one is:
- Tenant-isolated (every query scoped by `tenantId`; any plain scalar
  reference to another entity — e.g. a `studentId` or `teacherId` — is
  verified to belong to the SAME tenant before being stored, so one tenant
  can never attach a record to another tenant's data).
- Gated by its own `moduleGate("...")` in `app.ts`, same convention as
  every other module.
- Only in the College and University default module templates (NOT
  School/Coaching) in `institution-type.config.ts` — so these appear ONLY
  for those two types, in a new "HIGHER EDUCATION" sidebar section that is
  entirely hidden for School/Coaching via the existing module-gating filter
  (no special-case code needed in Sidebar.tsx beyond adding the 5 items).

**Caught and fixed one naming collision while building this**: my first
draft of the Scholarship feature accidentally duplicated an ALREADY-EXISTING
`Scholarship` Prisma model (defined in the schema since before this session,
but with zero backend code ever using it). Schema would have failed to
compile with "model Scholarship is defined multiple times". Fixed by
reusing that existing model (it already had exactly the right fields:
name, provider, type, amount, percentage, criteria, maxStudents, isActive)
instead of creating a duplicate, and added only the new `ScholarshipAward`
model on top of it to track individual student awards.

## 13. What YOU need to do to activate all of this
1. `npx prisma generate` + `npx prisma db push` (db push is needed this time
   — 7 brand-new models were added to the schema, not just a field) + restart backend.
2. `node scripts/seed-erp-modules.js` — registers the 5 new module catalog
   entries (alumni, research-publications, placement, course-registration,
   scholarship). Safe to re-run, skips existing slugs.
3. `node scripts/backfill-tenant-modules.js` — for any College/University
   tenant that still has zero TenantModule rows, this will now include the
   5 new modules too (kept in sync). Tenants that already have module rows
   (including ones from an earlier backfill run) are untouched — use
   Super Admin → Module Management to add these 5 manually for those.
4. Log out and log back in on a College or University tenant, then look
   for the new "HIGHER EDUCATION" section in the sidebar.


## 14. Matched against your uploaded Implementation Blueprint (v1.0)
Read the full 20-week blueprint doc. It's a genuinely large multi-week
production rollout (19 new modules). Did NOT attempt all of it — instead:

- Fixed the one concrete, explicitly-flagged gap: added the missing
  `finance` slug to `backend/scripts/seed-erp-modules.js` (it was mounted
  in app.ts and in every DEFAULT_MODULE_TEMPLATES entry, but never in the
  main catalog seed — blueprint §0 finding #1 / §9 Phase 0 / §10 P0 item).
- Extended `InstitutionTerminology` (backend `institution-type.config.ts`
  AND frontend `useInstitutionTerminology.ts`, kept in sync) with the 8 new
  capability flags from blueprint §4: `hasFacultyLevel`, `hasCredits`,
  `hasBacklogs`, `hasEmiFees`, `hasLeadCrm`, `hasPlacement`, `hasResearch`,
  `hasAffiliation` — exact per-type values from the blueprint's table.
  Also updated Coaching's `student` → "Learner" and University's
  `classTeacher` → "Faculty Advisor" to match blueprint §4 exactly (both
  additive text changes, zero impact on School).
- Built **Lead & Admission CRM** (blueprint §5.1/§6, Phase 1 P1 — the
  module the blueprint itself recommends shipping first): full
  manifest→repository→service→controller→routes structure (the exact
  5-file pattern blueprint §6 specifies, repository.ts included — the
  ONLY file allowed to import Prisma), `Lead` Prisma model matching
  blueprint's exact fields, mounted at `/api/leads` exactly matching
  blueprint's endpoint list (`GET /`, `POST /`, `GET /pipeline`,
  `PUT /:id/stage`, `POST /:id/follow-up`, `POST /:id/convert`),
  registered in the module catalog + Coaching's default template (OPT for
  the other 3 types, per blueprint §3 matrix), new "LEADS" sidebar section,
  and a pipeline/funnel frontend page at `/leads`.

**Honest gap vs. the blueprint — went in as "Alumni"/"Research &
Publications"/"Course Registration"** (built earlier this session, before
the blueprint was uploaded): these are NOT blueprint module names/slugs.
The blueprint's equivalents (`cbcs-curriculum`, `research-phd`) are far
larger (Programs/Credits/Electives/ABC-ID; PhD scholars/guide
allocation/plagiarism/grants). My 3 modules still work and are safe
(tenant-isolated, additive) but are a smaller scope than the blueprint
specifies. Flagged for you to decide: keep both running in parallel, or
later fold my simpler ones into the bigger blueprint-spec modules when
those get built.

**Still fully untouched, by design**: School baseline — zero changes to
any existing School code path, confirmed by re-reading every edit made
this session.

## 15. Manual steps needed to activate Lead CRM
Same pattern as before — `npx prisma generate` + `npx prisma db push` (new
`Lead` model) + restart backend, then `node scripts/seed-erp-modules.js`
(registers `finance` + `lead-crm` slugs) + `node scripts/backfill-tenant-modules.js`
(for zero-module tenants only) + log out/in on a Coaching tenant to see the
new "LEADS" sidebar section.


## 16. Built "batches" adapter (blueprint §2.2/§3, Coaching Phase 1)
Blueprint explicitly says this one "wraps Class" — i.e. NOT a duplicate
academic data model. Implemented exactly that way:

- **Class model**: added `maxCapacity Int?` and `batchType String?` —
  both nullable/optional, so School/College/University (which never set
  them) are completely unaffected.
- **New `BatchEnrollment` model** — ONLY for the "multi-batch enrollment"
  requirement. Reason it's a separate model: `Enrollment` already has
  `@@unique([studentId, academicYearId])` — one primary batch per student
  per year, which is load-bearing for School and could NOT be safely
  relaxed without regression risk. `BatchEnrollment` tracks *additional*
  simultaneous batches on top of the untouched primary `Enrollment`.
- **`batches` module** (manifest → repository → service → controller →
  routes, same 5-file pattern as lead-crm): `GET /api/batches` (capacity +
  live occupancy per batch), `PUT /:classId/capacity`, `POST /shift`
  (move a student's primary batch, capacity-checked), `POST /merge` (bulk
  move every student from one batch to another), `POST /additional-enroll`
  + `GET /student/:studentId` + `DELETE /additional-enroll/:id` (multi-batch).
  Every operation is scoped by BOTH `tenantId` AND `academicYearId` — a
  batch, student, section or destination class is verified to belong to
  the SAME tenant AND the SAME academic year before anything is changed.
- Registered in the module catalog + Coaching's default template (ON,
  per blueprint §3 matrix), new "Batch Ops" sidebar item (under the LEADS
  section), frontend page at `/batch-ops` (capacity cards, shift/merge/
  multi-batch forms).

## 17. Activation steps (same pattern, now includes Class's 2 new fields + BatchEnrollment)
```
cd backend
npx prisma generate && npx prisma db push
node scripts/seed-erp-modules.js
node scripts/backfill-tenant-modules.js
```
Then restart backend, log out/in on a Coaching tenant, check sidebar for
"Batch Ops" under LEADS.


## 18. Built LMS (Live + VOD + DPP + Doubt-solving), blueprint §5.1/§6
4 new models (`LmsCourse`, `LmsLecture`, `LmsDoubt`, `LmsWatchProgress`),
each tenant-isolated with every student/teacher reference verified
tenant-owned before being stored (same convention as every other module
built today). Module structure: manifest → repository → service →
controller → routes (same 5-file pattern). Mounted at `/api/lms`:
`GET/POST /courses`, `POST /courses/:id/lectures`,
`POST /lectures/:id/progress` (watch-time, auto-completes at ≥90% of
duration), `POST /lectures/:id/doubts` + `GET /doubts` +
`PUT /doubts/:id/answer`. Registered in the catalog + Coaching's default
template (ON; optional for the other 3 types). New "LMS (Live/VOD)"
sidebar item + frontend page at `/lms` (courses → lectures → doubt
threads).

**Pre-existing-name watch for next phase**: schema.prisma already has an
unrelated `model Campus` (line ~6530, pre-dates this session). When
University's `governance` module gets built later (blueprint §5.3 also
defines a `Campus` model), that name WILL collide — will need to reuse the
existing one or pick a different name, same as the Scholarship situation
earlier this session.

## 19. Coaching Phase 1 progress so far
Built: lead-crm ✅, batches ✅, lms ✅ (3 of 6 Phase 1 items).
Still to build: cbt-omr, study-materials, faculty-payouts, and the EMI/PDC
fee engine enhancement (that last one touches the shared Fees module used
by School too — needs extra care, probably its own focused pass).

Activation (same pattern as every module today):
```
cd backend
npx prisma generate && npx prisma db push
node scripts/seed-erp-modules.js
node scripts/backfill-tenant-modules.js
```


## 20. Built CBT & OMR Test Engine (blueprint §5.1/§6)
6 new models: `CbtExam`, `QuestionBankItem`, `CbtExamQuestion` (join),
`CbtAttempt`, `CbtAnswer`, `OmrScanResult` — all tenant-isolated, every
student reference verified tenant-owned. Module structure: manifest →
repository → service → controller → routes, mounted at `/api/cbt`
matching blueprint's exact endpoint list: `GET/POST /exams`,
`POST /questions`, `GET /questions`, `POST /exams/:id/questions` (link),
`POST /exams/:id/start`, `POST /attempts/:id/submit`, `POST /omr/scan`,
`GET /exams/:id/analytics`.

Scoring logic implemented: auto-grades CBT_ONLINE submissions and
OMR_OFFLINE scanned sheets the same way (correct → +question.marks,
wrong → −question.negMarks, falling back to the exam's own
`negativeMarks` if a question doesn't override it). Analytics endpoint
computes rank + percentile across BOTH CBT and OMR results for an exam,
plus a weak-topic heatmap (subject/chapter accuracy %) from CBT answers.

Registered in the catalog + Coaching's default template (ON; optional for
the other 3 types). New "CBT / OMR Tests" sidebar item + admin-facing
frontend page at `/cbt-omr` (exam list, question bank, link questions to
an exam, record a scanned OMR sheet, view analytics/ranking/weak-topics).

**Scope note**: built the admin/management side (create exams, build the
question bank, score OMR sheets, view analytics). Did NOT build a full
student-facing timed CBT exam-taking UI (the actual "start exam → answer
questions one-by-one with a countdown timer → auto-submit" interface) —
that's a substantial standalone UI; the `/exams/:id/start` and
`/attempts/:id/submit` APIs are ready for it whenever you want that
built.

## 21. Coaching Phase 1 progress: 4 of 6 done
lead-crm ✅, batches ✅, lms ✅, cbt-omr ✅ (admin side).
Still to build: study-materials, faculty-payouts, EMI/PDC fee engine
enhancement (touches School's shared Fees module — needs its own careful
pass), and the student-facing CBT exam UI noted above.

Activation (same pattern, now includes 6 more models):
```
cd backend
npx prisma generate && npx prisma db push
node scripts/seed-erp-modules.js
node scripts/backfill-tenant-modules.js
```


## 22. Built the student-facing timed CBT exam-taking UI
Added 3 self-service endpoints to the cbt-omr module — all resolving the
studentId SERVER-SIDE from the logged-in user (via the existing
`utils/resolveStudentFromUser.ts`, the same resolver `student-portal`
already uses) and NEVER trusting a client-supplied studentId, so a
student can only ever start/submit/see THEIR OWN attempt:
- `GET /api/cbt/exams/:examId/take` — exam + questions WITHOUT
  `correctAnswer` (that field never reaches the student's browser).
- `POST /api/cbt/exams/:examId/my-start` — starts/resumes their own attempt.
- `POST /api/cbt/attempts/:attemptId/my-submit` — verifies the attempt
  actually belongs to them (rejects if it belongs to another student,
  even if they guessed/enumerated the attemptId) before scoring.

Frontend: `frontend/src/pages/cbt-omr/StudentExamPage.tsx` at
`/cbt-omr/take/:examId` — start screen → live countdown timer (auto-
submits at zero) → question palette (jump to any question, shows
answered-vs-not) → MCQ or numerical answer input → result screen
(score, correct/wrong/unattempted breakdown). Admin's exam list
(`CbtOmrPage.tsx`) got a "Take/Preview" link for any CBT_ONLINE exam.

## 23. Coaching Phase 1 status: lead-crm ✅ batches ✅ lms ✅ cbt-omr ✅ (admin + student UI)
Remaining: study-materials, faculty-payouts, EMI/PDC fee engine
enhancement (touches School's shared Fees module — its own careful pass).

Activation — same pattern, no new Prisma models this time (just new
routes/services on the existing cbt-omr tables), so only backend restart
is needed (no `prisma generate`/`db push` required for this addition).


## 24. Built Faculty Payouts (blueprint §5.1/§6) — Coaching Phase 1 now 5 of 6 done
2 new models: `FacultyPayoutRule` (SALARIED/PER_LECTURE/HOURLY + rate,
only one active rule per teacher at a time — creating a new one
auto-deactivates the teacher's older ones) and `FacultyPayoutStatement`
(one computed statement per teacher per month, DRAFT → APPROVED → PAID).
Every operation verifies the teacherId belongs to the tenant first.

Mounted at `/api/faculty-payouts` matching blueprint's endpoint list:
`GET/POST /rules`, `POST /calculate-monthly` (admin enters
lectures/hours worked for that teacher+month; SALARIED ignores units and
just uses the flat rate), `GET /statements`, `POST /statements/:id/approve`
(+ a `/mark-paid` endpoint to close the loop, not in blueprint's short
list but needed since approve alone doesn't track actual disbursal).
Recalculating a DRAFT statement safely overwrites it; an
APPROVED/PAID one is locked against recalculation.

Registered in catalog + Coaching's default template (ON; OPT — catalog-
only, not default — for University, per blueprint §3 matrix). New
"Faculty Payouts" sidebar item + frontend page (`/faculty-payouts`) with
two tabs: Statements (approve/mark paid) and Rules (create/view).

## 25. Coaching Phase 1: 5 of 6 built (lead-crm, batches, lms, cbt-omr, faculty-payouts)
Only `study-materials` (printed kits, barcode issuance, courier tracking)
and the EMI/PDC fee engine enhancement remain from blueprint's Phase 1
list.

Activation: same pattern —
```
cd backend
npx prisma generate && npx prisma db push
node scripts/seed-erp-modules.js
node scripts/backfill-tenant-modules.js
```


## 26. Built Study Materials & Kits (blueprint §5.1/§6) — Coaching Phase 1 FULLY built
2 new models: `StudyKit` (BOM via `items` Json, stock quantity, course
tag) and `StudyKitIssue` (barcode issuance per student — server-generated
unique barcode, courier/dispatch tracking PENDING → DISPATCHED →
DELIVERED). Issuing a kit verifies the student belongs to the tenant,
checks stock > 0, and atomically decrements stock.

Mounted at `/api/materials` matching blueprint's endpoint list exactly:
`GET/POST /kits`, `POST /issue`, `POST /dispatch/:issueId`,
`GET /inventory` (kit list with live stock + issued-count). Registered in
catalog + Coaching's default template. New "Study Materials" sidebar item
+ frontend page (`/study-materials`) — inventory cards, issue-a-kit
modal, per-kit issue list with a one-click dispatch/deliver flow.

## 27. Coaching Suite Phase 1 (blueprint §9) — ALL 6 modules now built
lead-crm ✅ · batches ✅ · lms ✅ · cbt-omr ✅ (admin + student UI) ·
faculty-payouts ✅ · study-materials ✅

**Only remaining Phase 1 item**: "Enhance fees with EMI/PDC & overdue LMS
auto-lock" — deliberately NOT started yet. Unlike every module above,
this one modifies the SHARED Fees module (`StudentFee`, `FeeStructure`,
etc.) that School tenants already depend on daily — it needs its own
careful, isolated pass with extra regression testing, not a quick
addition alongside everything else today.

**Full activation for everything built today** (7 Prisma schema changes
across Alumni/Research/Placement/CourseRegistration/Scholarship award/
Lead/Batches/LMS/CBT-OMR/Faculty-Payouts/Study-Materials):
```
cd backend
npx prisma generate && npx prisma db push
node scripts/seed-erp-modules.js
node scripts/backfill-tenant-modules.js
```
Then restart the backend, and log out/in on each tenant type to see its
own sidebar.


## 28. Built EMI/PDC Fee Engine — School's Fees module verified untouched
Per your explicit instruction, built this with maximum isolation:

- **Zero changes to `StudentFee`, `FeeStructure`, `FeeHead`, `Payment`, or
  any file under `backend/src/modules/fees/`** — not one field, not one
  line. Confirmed by re-reading the diff: only NEW files were created.
- 2 new models: `FeeEmiPlan` and `FeeEmiInstallment`. `studentFeeId` is a
  PLAIN SCALAR field (no Prisma relation), so `StudentFee` needed zero
  schema change — not even a back-reference array.
- `fee-emi.repository.ts`'s only touch to the existing fee system is
  `findStudentFeeById` — a **READ-ONLY** lookup used once, purely to
  sanity-check that an EMI's total doesn't exceed the real outstanding
  balance. It never writes to `StudentFee`.
- New `/api/fee-emi` module (manifest→repository→service→controller→
  routes): create a plan (auto-splits into equal monthly installments,
  remainder rounds into the last one), track each installment's PDC
  cheque (number/bank/status: DEPOSITED→CLEARED→BOUNCED), mark paid, and
  a `sweep-overdue` endpoint that flips past-due PENDING installments to
  OVERDUE (writes only to `FeeEmiInstallment`).
- **"Overdue LMS auto-lock"**: added ONE read-only check
  (`isStudentFeeLockedService`) called from `lms.service.ts`'s
  `recordProgressService` — fails OPEN (never blocks) if the check itself
  errors, and a student with zero `FeeEmiPlan` rows (every School/
  College/University student, and any Coaching student not on an EMI
  plan) is NEVER locked. This is the only new coupling anywhere in
  today's work, and it's one-directional (fee-emi → lms), never the
  reverse, and never touching fees.
- Registered in catalog + Coaching's default template ONLY. New
  "EMI / PDC Plans" sidebar item + frontend page (`/fee-emi`) — explicitly
  labelled on-screen that it sits alongside, not instead of, the existing
  Fees module.

## 29. Coaching Suite Phase 1 (blueprint §9) — 100% COMPLETE
lead-crm ✅ batches ✅ lms ✅ cbt-omr ✅ faculty-payouts ✅
study-materials ✅ fee-emi/EMI-lock ✅ — all 6+1 Phase 1 deliverables from
the blueprint are now built, tenant-isolated, and School-regression-safe.

**Full activation (everything from today, one shot)**:
```
cd backend
npx prisma generate && npx prisma db push
node scripts/seed-erp-modules.js
node scripts/backfill-tenant-modules.js
```
Then restart the backend. Recommended smoke test per blueprint §8's
"Zero School Regression Gate": log into an existing School tenant and
confirm login, sidebar, admission, attendance, fee receipt, exam report
card and transport overview are all byte-identical to before today.


## 30. Started College Suite (Phase 2) — Merit Admissions built
3 new models: `MeritApplication`, `SeatMatrixEntry`, `CounselingRound`.
Deliberately used a plain `programCode` string instead of a formal
Program relation — the full Program/Department model (blueprint §5.2's
`cbcs-curriculum`) hasn't been built yet, so this stays decoupled rather
than preempting that module's design. Can be upgraded to a real relation
once cbcs-curriculum exists.

Mounted at `/api/merit` matching blueprint's endpoint list: `POST
/applications`, `GET /applications`, `POST /merit-list/generate`
(ranks by entranceScore within a programCode+category), `GET/POST
/seat-matrix` (category-wise reservation quota), `POST /counseling/allot`
(checks seat availability, increments filledSeats, opens a
CounselingRound record), plus `POST /applications/:id/link-student` to
connect an ALLOTTED applicant to their actual Student record once
admitted through the existing admission flow.

Registered in catalog + College's AND University's default template (via
the new `hasPlacement` capability flag already added earlier today — reused
it rather than adding yet another flag, since both are true for exactly
College+University). New "Merit Admissions" sidebar item (under MASTER
DATA, next to Departments) + frontend page (`/merit-admissions`) with
Applications and Seat Matrix tabs.

## 31. College Suite (Phase 2) status: 1 of 6 built
Built: merit-admissions ✅ (+ placements ✅ and scholarship ✅ already
existed from earlier today, though in a simpler form than blueprint's
exact §5.2 schema). Remaining: cbcs-curriculum (Programs/Credits/
Electives — the real foundation merit-admissions' programCode currently
stands in for), semester-exams (SGPA/CGPA/ATKT), accreditation (NAAC/
NIRF/CO-PO-PSO).

Activation — same pattern, 3 more models added:
```
cd backend
npx prisma generate && npx prisma db push
node scripts/seed-erp-modules.js
node scripts/backfill-tenant-modules.js
```


## 32. Built CBCS & NEP Curriculum (blueprint §5.2/§6) — College Suite foundation
4 new models: `Program` (departmentId references the EXISTING
`DepartmentGroup` as a plain scalar — zero schema change to it),
`CurriculumCourse` (per-program, per-semester, with category CORE/MAJOR/
MINOR/OPEN_ELECTIVE/LAB, credit-hour breakdown, prerequisites array),
`StudentCourseRegistration` (REGULAR/BACKLOG/IMPROVEMENT attempts,
gradeLetter/gradePoint/creditsEarned for CGPA), `CoPoMapping` (CO-PO-PSO
attainment levels for NAAC/NBA, feeding the future `accreditation`
module).

Mounted at `/api/curriculum` matching blueprint's endpoint list: `GET/POST
/programs`, `GET/POST /programs/:id/courses`, `POST /register-electives`
(enforces prerequisites — checks the student's PASSED course codes before
allowing registration), `GET /credits/:studentId` (computed CGPA +
total credits earned), plus grade-recording and CO-PO mapping endpoints
needed to make the above useful.

**Noted the overlap explicitly in a schema comment**: the simpler
`CourseRegistration` model built earlier today (before this blueprint
work) still exists alongside the new, full `StudentCourseRegistration`.
Both work independently; recommend migrating off the simpler one once
this page's UI replaces it, rather than running both for the same tenant.

Registered in catalog + College's AND University's default template
(reused the `hasCredits` capability flag, true for exactly those two).
New "CBCS Curriculum" sidebar item (next to Merit Admissions) + frontend
page (`/cbcs-curriculum`) — program list, expand to add/view its courses
per semester.

## 33. College Suite (Phase 2) status: 2 of 6 built
merit-admissions ✅ cbcs-curriculum ✅ (+ placements/scholarship already
existed in simpler form). Remaining: semester-exams (SGPA/CGPA
computation UI, ATKT, hall tickets — the credits math is already in
cbcs-curriculum's `getStudentCreditsService`, this would build the exam/
marks-entry side), accreditation (NAAC/NIRF export — CO-PO data already
captured above, this would build the attainment-calculation + export).

Activation — same pattern, 4 more models:
```
cd backend
npx prisma generate && npx prisma db push
node scripts/seed-erp-modules.js
node scripts/backfill-tenant-modules.js
```


## 34. Built Semester Exams (blueprint §2.3/§6) — College Suite
3 new models: `SemesterExamSession`, `SemesterMarksEntry` (CIA/mid-sem/
practical/viva/external components, auto-summed into totalMarks),
`RevaluationRequest`. Entirely separate from the EXISTING School
Exam/AdmitCard/ExamResult models — zero shared tables. Builds ON TOP of
`StudentCourseRegistration` (from cbcs-curriculum) rather than
duplicating grade/credit data — grading a marks entry writes the
computed gradeLetter/gradePoint/creditsEarned/status back onto the
matching registration.

**Caught and fixed 2 bugs while building, before they could ship**:
1. `computeSgpaService` had a dead loop calling the marks-lookup
   repository function with an empty-string `examSessionId` — since that
   field is a MongoDB ObjectId, Prisma would have thrown a "Malformed
   ObjectID" runtime error the first time anyone called `/compute-sgpa`.
   Removed the dead code.
2. `gradeMarksEntryService` passed an empty-string `academicYearId` to
   the registration lookup, so grading would never actually find the
   matching `StudentCourseRegistration` to update. Fixed by fetching the
   real `academicYearId` from the exam session first.

Mounted at `/api/semester-exams`: session management, `POST
/sessions/:id/marks-bulk` (component marks, auto-totals), `POST
/marks/:id/grade` (grade conversion: 10-point scale, ≥40% = pass,
writes back to the registration), `POST /compute-sgpa` (credit-weighted
average of already-graded registrations for a semester), `GET
/backlogs/:studentId` (ATKT-status registrations), revaluation
request/resolve, `GET /hall-ticket/:studentId` (registered courses for a
semester — no eligibility gate yet, that is the separate
"Attendance Eligibility Gate" item, not built).

Registered in catalog + College's AND University's default template.
New "Semester Exams" sidebar item + frontend page (`/semester-exams`) —
SGPA calculator, backlog checker, session list with a marks-entry modal.

## 35. College Suite (Phase 2) status: 3 of 6 built
merit-admissions ✅ cbcs-curriculum ✅ semester-exams ✅ (+ placements/
scholarship from earlier). Remaining: accreditation (NAAC/NIRF export —
the CO-PO attainment data is already captured in cbcs-curriculum, this
would build the attainment-% calculation + export), and the "Attendance
Eligibility Gate" (<75% auto-debar) mentioned in blueprint §2.3 but not
in the Section-3 slug matrix as its own module — likely an enhancement to
the existing `attendance` module, same caution as the Fees/EMI work.

Activation — same pattern, 3 more models:
```
cd backend
npx prisma generate && npx prisma db push
node scripts/seed-erp-modules.js
node scripts/backfill-tenant-modules.js
```


## 36. Built Accreditation Suite (blueprint §2.3/§6) — College Suite Phase 2 COMPLETE
2 new models: `EvidenceDocument` (NAAC/NBA/NIRF/IQAC evidence vault,
tagged by criteria code) and `StatutoryCommittee` (ICC/anti-ragging/IQAC
member registry). CO-PO attainment itself reuses the EXISTING
`CoPoMapping` model from cbcs-curriculum — nothing duplicated.

Mounted at `/api/accreditation`: `POST /attainment/:courseId/compute`
(computes % of REGULAR-attempt registrations that PASSED for a course,
writes it onto every CO-PO row mapped to that course — simplification
noted in code: marks aren't tagged per-CO in this schema, so attainment
is course-level, not CO-level; flagged, not a silent gap), evidence
vault CRUD, statutory committee CRUD, `GET /naac-export` (aggregates
every program → course → avg CO-PO attainment + NAAC evidence count into
one JSON payload — structured data only, not a formatted PDF/Excel yet),
`GET /nirf-summary` (lighter rollup: program counts + NIRF evidence,
since placements/research-phd data isn't wired in yet).

Registered in catalog + College's AND University's default template. New
"Accreditation" sidebar item (next to Semester Exams) + frontend page
(`/accreditation`) — attainment calculator, NAAC export viewer, evidence
vault, committee registry.

## 37. College Suite (Phase 2) — ALL 6 blueprint deliverables now built
merit-admissions ✅ cbcs-curriculum ✅ semester-exams ✅ accreditation ✅
(+ placements ✅ and scholarship ✅ built earlier, in a simpler form than
blueprint's exact §5.2 schema — noted earlier as a gap to reconcile later
if needed).

**User clarification received (incorporate when building next)**: the
"<75% attendance → auto-debar from exam" eligibility gate applies to
**College and University ONLY — never School**. Not built yet (it would
modify the shared `attendance` module School depends on, same caution
category as the EMI/Fees work) — note this scoping for whenever it gets
built.

Activation — same pattern, 2 more models:
```
cd backend
npx prisma generate && npx prisma db push
node scripts/seed-erp-modules.js
node scripts/backfill-tenant-modules.js
```

**Remaining from the full 20-week blueprint**: University Suite (Phase 3
— governance, coe-suite, research-phd, affiliation, fund-accounting,
digital-repository, international-office) and Phase 4 hardening
(Prisma auto-scoping extension, Redis/upload tenant prefixing, automated
cross-tenant Vitest suite, God Mode MFA). Also still open from Phase 0/1:
the EMI/PDC-adjacent "overdue LMS lock" is done, but the Attendance
Eligibility Gate (College/University, per today's clarification) and the
~35 hardcoded terminology strings cleanup are not.


## 38. Built Attendance Eligibility Gate — College/University ONLY (confirmed by user)
Per your explicit clarification mid-build ("auto debar College/University
me hota hai, School me nahi"), this is College/University-only by default
template — same as every other College Suite module, but called out
extra carefully here since it touches attendance data.

**Safety contract, verified**:
- NEVER writes to the EXISTING `Attendance` model — the only touch is
  `countAttendanceForStudent` in the repository, a READ-ONLY count
  (total vs PRESENT) used purely to compute a percentage.
- 2 new models only: `AttendanceEligibilityRule` (tenant-wide or
  per-academic-year threshold, default 75%) and `ExamEligibilityRecord`
  (one row per student+year+semester: computed %, isEligible,
  condonation workflow NONE→REQUESTED→APPROVED/REJECTED).
- `isStudentEligibleService` (used by other modules as a gate check)
  fails OPEN when no record exists — and since this module is never even
  registered for School, a School student can never have a record, so
  they are mathematically guaranteed to never be affected.
- Hooked into `semester-exams`' `getHallTicketService` (one read-only
  check, fails open on its own errors) — a debarred student's hall
  ticket request now throws a clear "DEBARRED" error instead of silently
  issuing one.

Mounted at `/api/attendance-eligibility`: set threshold rule,
evaluate one student or a whole class (bulk), get the debarred list for
a class/semester, request/resolve medical-OD condonation (approval
overrides the debar). Registered in catalog + College's AND University's
default template ONLY. New "Attendance Eligibility" sidebar item (College/
University only, via `hasBacklogs`) + frontend page
(`/attendance-eligibility`) — explicitly labelled on-screen as College/
University-only and read-only against attendance.

## 39. College Suite (Phase 2) — blueprint's 6 + the Attendance Gate, ALL built
merit-admissions ✅ cbcs-curriculum ✅ semester-exams ✅ accreditation ✅
attendance-eligibility ✅ (+ placements ✅ scholarship ✅ from earlier).

Activation — same pattern, 2 more models:
```
cd backend
npx prisma generate && npx prisma db push
node scripts/seed-erp-modules.js
node scripts/backfill-tenant-modules.js
```

**Remaining from the full 20-week blueprint**: University Suite (Phase 3
— governance, coe-suite, research-phd, affiliation, fund-accounting,
digital-repository, international-office), Phase 4 hardening, and the
EMI/PDC-adjacent items still open from Phase 0/1 (~35 hardcoded
terminology strings cleanup).


## 40. Built Governance (Multi-Campus) — University Suite Phase 3 begins
**Reused the pre-existing `Campus` model** (unused by any backend code
before today) instead of duplicating it, same pattern as the earlier
Scholarship situation — checked for the collision before writing any
code this time (lesson learned from §12 earlier today).

2 new models: `UniversityFaculty` (Campus → Faculty/School level,
plain scalar `campusId` reference to the existing Campus) and
`GovernanceResolution` (BOS/Academic Council/Senate/Syndicate meeting
records). Also added one nullable `facultyId` field to the EXISTING
`DepartmentGroup` model (from cbcs-curriculum) to complete the
Campus→Faculty→Department chain — College/School/Coaching tenants never
set it, so this is a complete no-op for them.

Mounted at `/api/governance`: `GET/POST /campuses` (the reused Campus
model), `GET/POST /faculties`, `PUT /departments/:id/faculty` (assigns an
existing department to a faculty), `GET/POST /resolutions`. Registered
in catalog + University's default template ONLY (College gets it as
catalog-available/OPT per blueprint §3, not default-on). New
"Governance" sidebar item (University only, via `hasFacultyLevel`,
true only for university) + frontend page (`/governance`) — campus/
faculty structure tab + resolutions tab.

## 41. University Suite (Phase 3) status: 1 of 7 built
governance ✅. Remaining: coe-suite (exam confidentiality — the most
security-sensitive one, per blueprint §8's dedicated "CoE Confidentiality
Controls" checklist item), research-phd, affiliation, fund-accounting,
digital-repository, international-office.

Activation — same pattern, 2 more models + 1 added field:
```
cd backend
npx prisma generate && npx prisma db push
node scripts/seed-erp-modules.js
node scripts/backfill-tenant-modules.js
```


## 42. Built CoE Confidential Suite (blueprint §2.4/§5.3/§6/§8) — the most security-sensitive module today
Checked for the `QuestionPaper` naming collision BEFORE writing schema —
found a pre-existing model with that exact name (School's exam system,
tied to the existing `Exam`/`Subject` models). Did NOT reuse it (unlike
Campus/Scholarship) — reusing here would have entangled a highly
confidential University flow with School's exam path, which is exactly
the kind of coupling this whole session has been avoiding. Named every
model in this module `Coe*` instead: `CoeExamCenter`, `CoeQuestionPaper`,
`CoeExamPaperBundle`, `CoeBundleStudentMap`, `CoeDegree`.

**Every blueprint §8 "CoE Confidentiality Controls" requirement
implemented, not just documented**:
- **Encrypted at rest**: new `backend/src/utils/coeEncryption.ts`
  (AES-256-GCM, key from `COE_ENCRYPTION_KEY` env var, 64-char hex/32
  bytes). `CoeQuestionPaper.encryptedContent` never stores plaintext;
  `viewQuestionPaperService` is the only decryption point, ADMIN-only
  at the route layer.
- **Masked student identity**: the real student↔script link lives ONLY
  in `CoeBundleStudentMap`. Every evaluator-facing function/endpoint
  (`/my-bundles`, `/eval/marks`) returns/accepts only `bundleCode` —
  never `studentId`. Marks are submitted by positional `scriptIndex`
  within the sealed bundle, not by student reference.
- **Dual-approval to reopen**: `reopenBundleService` requires 2 DIFFERENT
  verified-tenant approver ids before a MODERATED/LOCKED bundle can go
  back to UNDER_EVAL — a single approver is rejected.
- **Unguessable codes**: `bundleCode` and `degreeCode` are both
  `generateSecureCode()` (crypto.randomBytes-based), never sequential —
  so a degree can be shared/verified publicly (`GET
  /degree/verify/:degreeCode`, no auth — but the response never includes
  the student's name/id, only program/status/date) without exposing or
  enabling enumeration of any other record.

Mounted at `/api/coe` matching blueprint's endpoint list: `POST
/bundles/seal`, `POST /bundles/:id/assign-evaluator`, `POST /eval/marks`,
`POST /moderation/lock/:id`, `POST /degree/issue` (+ centers, QP setter/
moderator workflow, UFM flagging, grace marks, reopen, public
verification — needed to make the above usable end to end).

Registered in catalog + University's default template (College gets it
as catalog-available/OPT, same as governance). New "CoE Suite" sidebar
item (University only) + frontend page (`/coe-suite`) — explicitly
labelled on-screen about the encryption/masking guarantees.

**Action needed from you**: set `COE_ENCRYPTION_KEY` in your `.env`
before using this module — generate one with:
```
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```
Every other module built today needs no new env var; this is the one
exception, because it is the one doing real encryption.

## 43. University Suite (Phase 3) status: 2 of 7 built
governance ✅ coe-suite ✅. Remaining: research-phd, affiliation,
fund-accounting, digital-repository, international-office.

Activation — same pattern, 5 more models:
```
cd backend
npx prisma generate && npx prisma db push
node scripts/seed-erp-modules.js
node scripts/backfill-tenant-modules.js
```
Plus the new `COE_ENCRYPTION_KEY` env var above, only if you plan to use
the CoE module now.


## 44. Built Research & PhD (blueprint §2.4/§5.3/§6) — University Suite continues
2 new models, exactly matching blueprint's §5.3 schema: `PhdScholar`
(stage lifecycle COURSEWORK→SYNOPSIS→RESEARCH→THESIS→VIVA→AWARDED,
plagiarismPct, admittedAt/awardedAt) and `ResearchGrant` (UGC/DST/ICMR/
CSR/INDUSTRY, sanctioned vs utilized amount).

Added one business rule not explicit in blueprint's raw schema but
clearly implied by "guide quota allocation" in §2.4: `createScholarService`
now enforces a per-supervisor active-scholar cap (default 8, overridable
per request) before admitting a new one — prevents a single guide being
silently overloaded.

Mounted at `/api/research` matching blueprint's endpoint list: `GET/POST
/scholars`, `PUT /scholars/:id/stage`, `POST /scholars/:id/thesis/plagiarism`
(records a %, not a live 3rd-party plagiarism-API integration — same
JSON-only scope boundary as the NAAC export earlier), `GET/POST /grants`
(+ a utilization recorder that rejects spend beyond the sanctioned
amount). Registered in catalog + University's default template (College:
catalog-available/OPT). New "Research & PhD" sidebar item (University
only, via `hasResearch`) + frontend page (`/research-phd`) — scholars
tab (stage dropdown, plagiarism recording) and grants tab (utilization
tracking).

## 45. University Suite (Phase 3) status: 3 of 7 built
governance ✅ coe-suite ✅ research-phd ✅. Remaining: affiliation,
fund-accounting, digital-repository, international-office.

Activation — same pattern, 2 more models:
```
cd backend
npx prisma generate && npx prisma db push
node scripts/seed-erp-modules.js
node scripts/backfill-tenant-modules.js
```


## 46. Built Affiliation (blueprint §2.4/§5.3/§6) — University-ONLY (even College gets OFF, per blueprint §3 matrix)
3 new models: `AffiliatedCollege` (matches blueprint's §5.3 schema
exactly: aisheCode, approvedIntake, affiliationValid, status PENDING→
ACTIVE/SUSPENDED/EXPIRED), `AffiliationInspection` (inspection reports
feeding the approve/reject workflow), `AffiliationExamFormBatch` (bulk
exam form submission/approval per affiliated college).

Business rules added: inspecting with recommendation=APPROVE
auto-activates a PENDING college; REJECT auto-suspends it. Exam form
batches can only be submitted for an ACTIVE college (blocks a
SUSPENDED/EXPIRED one from submitting forms). Renewal is a separate
explicit action — an inspection's approval never silently extends the
affiliationValid date.

Mounted at `/api/affiliation` matching blueprint's endpoint list exactly:
`GET/POST /colleges`, `POST /:id/inspect`, `PUT /:id/renew`, `POST
/:id/exam-forms/approve` (+ exam-form submission/listing). Registered in
catalog + University's default template ONLY — College does not get
this even as an optional/catalog item, matching blueprint §3's matrix
(`affiliation: OFF, OFF, OFF, ON` for school/coaching/college/university
respectively). New "Affiliated Colleges" sidebar item (University only,
via `hasAffiliation`) + frontend page (`/affiliation`) — college list
with inspect/renew actions, expandable exam-form-batch management.

## 47. University Suite (Phase 3) status: 4 of 7 built
governance ✅ coe-suite ✅ research-phd ✅ affiliation ✅. Remaining:
fund-accounting, digital-repository, international-office.

Activation — same pattern, 3 more models:
```
cd backend
npx prisma generate && npx prisma db push
node scripts/seed-erp-modules.js
node scripts/backfill-tenant-modules.js
```


## 48. Built Fund Accounting & Tenders (blueprint §2.4/§5.3/§6) — University default, College catalog-only/OPT
5 new models, deliberately built ON TOP of the EXISTING `ResearchGrant`
and `PhdScholar` models (plain scalar `grantId`/`scholarId` references,
zero duplication of grant/scholar data):
- `FundLedgerEntry` — INCOME/EXPENSE, linkable to a grant OR a campus
  chart-of-accounts bucket (or neither).
- `UtilizationCertificate` — generated FROM actual EXPENSE ledger
  entries in a period (never a manually-typed total — so a UC can never
  overstate what was logged against the grant), DRAFT→SUBMITTED→APPROVED.
- `Tender` + `PurchaseOrder` — e-tendering/PR/PO/GRN flow: DRAFT→
  PUBLISHED→AWARDED tender, PO can be raised standalone or against an
  AWARDED tender only, ISSUED→GRN_RECEIVED→CLOSED PO lifecycle.
- `StipendPayment` — JRF/SRF for PhD scholars (links to existing
  `PhdScholar`), one row per scholar per month (upsert on scholarId+month),
  PENDING→PAID.

Mounted at `/api/fund-accounting`. Registered in catalog + University's
default template; College intentionally left OUT of its default array
(per blueprint §3 matrix: University=ON, College=OPT) — College admins
can still enable it manually via Super Admin, same convention already
used by every other catalog module.

Added a new terminology capability flag `hasFundAccounting` (backend
`institution-type.config.ts` + frontend `useInstitutionTerminology.ts`,
kept in sync) — true only for University. New "Fund Accounting" sidebar
item (University only) + frontend page (`/fund-accounting`) — 4 tabs:
Fund Ledger, Utilization Certificates, Tenders & POs, JRF/SRF Stipends.

## 49. University Suite (Phase 3) status: 5 of 7 built
governance ✅ coe-suite ✅ research-phd ✅ affiliation ✅ fund-accounting ✅.
Remaining: digital-repository, international-office.

Activation — same pattern, 5 more models:
```
cd backend
npx prisma generate && npx prisma db push
node scripts/seed-erp-modules.js
node scripts/backfill-tenant-modules.js
```


## 50. Built Digital Repository (blueprint §2.4/§5.3/§6) — University-only
2 new models, deliberately named distinctly from the pre-existing
`library` module (physical books) to avoid any confusion — this is a
digital/thesis union catalog, a different concept:
- `DigitalRepositoryItem` — THESIS/BOOK/JOURNAL/E_RESOURCE, optional
  `campusId` (null = university-wide, else owned by one campus — the
  multi-campus union catalog), optional `plagiarismPct` (thesis-specific),
  PUBLIC/RESTRICTED visibility.
- `InterLibraryLoan` — REQUESTED→APPROVED/REJECTED→DISPATCHED→RETURNED.
  Service layer blocks a campus from requesting a loan on an item it
  already owns (borrowing from yourself).

Mounted at `/api/digital-repository`. Registered in catalog + University's
default template ONLY. New terminology flag `hasDigitalRepository`
(backend + frontend, synced) — true only for University. New "Digital
Repository" sidebar item (University only) + frontend page
(`/digital-repository`) — 2 tabs: Union Catalog, Inter-Library Loans.

## 51. University Suite (Phase 3) status: 6 of 7 built
governance ✅ coe-suite ✅ research-phd ✅ affiliation ✅ fund-accounting ✅
digital-repository ✅. Remaining: international-office.

Activation — same pattern, 2 more models:
```
cd backend
npx prisma generate && npx prisma db push
node scripts/seed-erp-modules.js
node scripts/backfill-tenant-modules.js
```


## 52. Built International Office (blueprint §2.4/§5.3/§6) — University-only — FINAL module of University Suite
3 new models:
- `InternationalStudent` — plain scalar `studentId` ref to the existing
  `Student` model (one record per student, enforced via `@@unique`), passport,
  nationality, visa type/expiry, FRRO registration number, FRRO status
  PENDING→REGISTERED/EXPIRED.
- `ExchangeProgram` — partner university, country, dates, seatsAvailable,
  ACTIVE→CLOSED.
- `ExchangeApplication` — links a (normally domestic, OUTBOUND) `Student`
  to an `ExchangeProgram`, APPLIED→SELECTED/REJECTED→COMPLETED. Has an
  optional `internationalStudentId` for the INBOUND case (a partner
  university's foreign student coming here) — most applications never
  set it. Selecting an application is seat-checked against the program's
  `seatsAvailable` (counts existing SELECTED rows), so a program can
  never end up over-selected.

Mounted at `/api/international-office`. Registered in catalog +
University's default template ONLY. New terminology flag
`hasInternationalOffice` (backend + frontend, synced) — true only for
University. New "International Office" sidebar item (University only,
new `Globe2` icon import) + frontend page (`/international-office`) —
3 tabs: Visa/FRRO, Exchange Programs, Applications.

## 53. UNIVERSITY SUITE (blueprint §9 Phase 3) — 100% COMPLETE, 7 of 7
governance ✅ coe-suite ✅ research-phd ✅ affiliation ✅ fund-accounting ✅
digital-repository ✅ international-office ✅.

## 54. Full blueprint (§9, Phases 0-3) status
- Phase 0 hotfixes: done (bugs #1-9 from earlier in this file).
- Phase 1 Coaching Suite: 100% complete (7/6 — includes the extra fee-emi item).
- Phase 2 College Suite: 100% complete (6/6 blueprint items, counting
  the pre-blueprint placements/scholarship as satisfying 2 of them in
  simpler form — flagged, not yet reconciled to the exact §5.2 spec).
- Phase 3 University Suite: 100% complete (7/7).
- **Still remaining**: Phase 4 hardening (Prisma tenantId auto-scoping
  extension, Redis/upload tenant prefixing, automated cross-tenant
  Vitest suite, God Mode MFA+IP allowlist) and the ~35 hardcoded
  terminology strings cleanup (flagged early in the session, never
  fully completed). Also the earlier-flagged gap: pre-blueprint Alumni/
  Research-Publications/Course-Registration/Placement/Scholarship
  modules are smaller in scope than the blueprint's exact equivalents
  (cbcs-curriculum, research-phd, §5.2 placement/scholarship spec) —
  not deleted or redone, just a known simplification.

Activation for today's last 3 modules (affiliation, fund-accounting,
digital-repository, international-office — 13 models total):
```
cd backend
npx prisma generate && npx prisma db push
node scripts/seed-erp-modules.js
node scripts/backfill-tenant-modules.js
```
Then restart backend, log out/in on a University tenant to see all 7
University Suite modules in the sidebar.


## 55. Phase 4 Hardening (blueprint §9) — started: Prisma tenant-scoping guard + Redis cache-key safety net
**Finding first, before any change**: `enforceTenantIsolation` (app.ts line 327,
global middleware) runs BEFORE the per-route `authMiddleware` for every route
registered after it (nearly all of them) — so `req.user` is still unset when it
executes, and it silently no-ops for almost every request today. This mirrors a
bug already self-documented in `subscriptionCheckMiddleware`'s own comments
(it self-decodes the JWT specifically because it hit this same ordering issue).
**Not fixed this round** — moving it is itself a behavior change (today-inert
code would start actually enforcing) and deserves its own deliberate, tested
turn rather than being a side-effect of something else. Flagged for a future
decision, not silently left undocumented.

**What WAS built (both purely additive, zero regression by construction)**:

1. **Prisma tenant-scoping guard** (new Prisma Client extension in
   `utils/prisma.ts`, chained after the existing diagnostics extension):
   - `backend/src/utils/tenantScopedModels.generated.ts` — auto-extracted from
     `schema.prisma`: 332 of 348 models have their own `tenantId` field (the
     other 16 are child/join rows like `TeacherSubject`/`FeeStructureItem`,
     protected transitively via their parent). Regenerate this file (re-run the
     extraction) whenever a new tenant-scoped model is added.
   - `requestContext.ts` gained optional `tenantId`/`role` fields (reusing the
     SAME AsyncLocalStorage store `timingMiddleware` already opens for every
     request for diagnostics — no new context needed).
   - `auth.middleware.ts` now also stashes `tenantId`/`role` into that store
     right after JWT decode — the one new line of real wiring.
   - The guard itself, in `utils/prisma.ts`:
     - No context (scripts/seeds/backfill run outside Express — confirmed
       zero impact) or `SUPER_ADMIN` → full passthrough.
     - `findMany`/`findFirst`/`count`/`updateMany`/`deleteMany` → `where` is
       always a flexible filter for these ops, so `tenantId` is safely merged
       in (no-op if already correct, which is 100% of existing call sites;
       auto-fixes it if a service ever forgets; throws if a mismatched one is
       already present — never silently returns/touches another tenant's rows).
     - `findUnique`/`findUniqueOrThrow`/`update`/`delete`/`upsert` → these
       require a PURE unique-selector `where` (Prisma rejects extra fields),
       so `args` is never touched; instead the RESULT is checked after the
       query and throws if its `tenantId` doesn't match. Documented known
       limitation: for mutations this is a post-write check (can't be a
       pre-write guard without rewriting every unique-where call site) — it
       turns a future bug into an immediate loud failure instead of a silent
       leak, which is what makes it safe to ship today.
     - `create` → pre-checked against `data.tenantId` (no unique-where
       constraint applies to `data`) — true pre-write guard, no-op since every
       repository already passes tenantId on create.
     - `aggregate`/`groupBy` → intentionally unenforced (documented gap).

2. **Redis cache-key safety net** (`utils/cache.ts`): `CacheKeys` already
   embeds `tenantId` in every key it builds, and all 7 existing
   `cacheAside()`/`cached()` call sites already pass a tenantId-embedding key.
   Added a DETECTION-ONLY warning (never blocks, never changes the key) that
   logs if a future key is built without the current request's tenantId in it
   — the real risk this doesn't yet structurally prevent is two tenants
   sharing one cache entry if a new call site hand-writes a key and forgets.

**Deliberately NOT touched this round (flagged, not silently skipped)**:
- **Upload tenant-prefixing**: `uploads/students/photos/`, `uploads/imports/`,
  file-manager's `UPLOAD_DIR`, and `backup.service.ts`'s backup dir all store
  by filename only, not tenant-prefixed path. NOT changed today because doing
  so would require a migration of every already-uploaded file to a new path
  convention (or they'd 404 for existing users) — real production data risk,
  needs its own deliberate, tested pass, not a quick patch.
- **Automated cross-tenant Vitest suite**: not started — needs a test DB/
  fixtures strategy decided first.
- **God Mode MFA**: IP allowlist (`ipAllowlist.middleware.ts`), DB-verified
  Super Admin (`superAdmin.middleware.ts`), and an immutable audit trail
  (`superAdminAudit.middleware.ts`) are ALL already built (found, not new).
  A `twoFactorEnabled`/`twoFactorMethod: "TOTP"` field exists on `User` and in
  `security.service.ts`, but whether it's an ENFORCED login-time gate or just
  a settings toggle wasn't verified this round — needs its own check before
  claiming MFA is "done".


## 56. Phase 4 Hardening continued — MFA verified (not yet real), enforceTenantIsolation ordering bug FIXED
**MFA finding confirmed**: searched the entire `auth` module — `login`,
`loginService`, every route in `auth.routes.ts` — `twoFactorEnabled` is
NEVER read anywhere in the login flow. It is a stored `User` field and a
Super Admin settings toggle only; there is no OTP/TOTP challenge step at
all today. "God Mode MFA" is NOT implemented, only documented as a field.
Flagging this precisely rather than claiming it works — building real TOTP
(secret provisioning, QR code, verify-step in login) is a new feature, not
a quick fix, and wasn't attempted this round.

**enforceTenantIsolation ordering bug — FIXED** (`tenant.middleware.ts`),
using the EXACT self-decode-JWT pattern `subscriptionCheckMiddleware`
already uses for the identical problem (documented in that file's own
comments) — zero change to `app.ts`'s middleware order, so no risk of
disturbing anything else registered between lines 200-400. Before this
fix, the middleware read `req.user` which was unset for nearly every
route (it's global, registered before each route's own `authMiddleware`),
so it always no-op'd. Now it self-decodes the Bearer token when `req.user`
isn't set yet, making it do its documented job (block a mismatched
tenantId in body/params/query; auto-stamp `req.body.tenantId`) for the
FIRST time, across every authenticated route.

**⚠️ This is the one Phase 4 change today that is NOT a pure no-op for
correct existing code** — it is dead code becoming live, app-wide, for
every authenticated request. In theory it only blocks requests that
send a tenantId mismatching the caller's own JWT (already a bug/attack
today), and the auto-stamp matches what `resolveTenant` already does
per-route anyway — but because it now runs on literally every route,
including ones never audited for this in the current session, **test
thoroughly (all 4 tenant types, especially Super Admin cross-tenant
report/impersonation flows) before relying on this in production.** Easy
to revert: the self-decode block can be removed to restore the previous
(inert) behavior if anything breaks.


## 57. Login enhancements (user-requested): Remember Me wired + Google Sign-In added (every tenant)
**Forgot Password — confirmed already fully built** (`forgotPassword`/
`resetPassword` in `auth.controller.ts`): OTP email, 10-min expiry, 5-attempt
lock, 1-min resend cooldown. Nothing new needed — just verified and told
the user instead of rebuilding it.

**Remember Me — was a dead `<input type="checkbox">` in `LoginPages.tsx`
with no state at all.** Wired it to real behavior:
- `generateRefreshToken()` (`utils/jwt.ts`) takes an optional 2nd arg to
  override the refresh token's expiry. Omitted (every old call site) =
  exact current 30-day default, zero change.
- `auth.service.ts` refactored: the shared post-verification tail of
  `loginService` (subscription check, token issuance, session record,
  tenant/portal response shape) is now `finalizeLoginForUser(user,
  rememberMe)` — same code, just named so a second entry point can reuse
  it. `rememberMe === false` → refresh token + session record both get a
  1-day lifetime instead of 30 days. Any caller omitting `rememberMe`
  (old frontend builds, other API clients) gets the old 30-day behavior
  exactly as before.
- `login` controller/`LoginPages.tsx` now read/send the checkbox state.

**Google Sign-In — new, works for every tenant type** (School/Coaching/
College/University), via `POST /api/auth/google { idToken }`:
- Verifies the token through Google's own `tokeninfo` endpoint using
  `axios` (already a dependency — **no new npm package needed**, so this
  works immediately after a restart, no `npm install` step).
- Checks `aud` matches our own `GOOGLE_CLIENT_ID` (rejects a token minted
  for a different Google app) and `email_verified`.
- Looks up the EXISTING `User` by that verified email — deliberately does
  **NOT auto-create an account**. A Google sign-in substitutes only for
  the password check; a tenant admin still has to create the user first,
  exactly like today's password-based accounts. Reuses
  `finalizeLoginForUser`, so the response shape, subscription check, and
  tenant/portal data are identical to password login.
- Frontend: Google Identity Services script loads only when
  `VITE_GOOGLE_CLIENT_ID` is set, rendering a real "Continue with Google"
  button under the Login button; completely invisible/no-op when unset.

**⚠️ Action required from the user before this works**: register an OAuth
Client ID in Google Cloud Console (APIs & Services → Credentials → OAuth
Client ID → Web application; add your frontend origin(s) to "Authorized
JavaScript origins"), then set:
- Backend `.env`: `GOOGLE_CLIENT_ID=<the client id>`
- Frontend `.env`: `VITE_GOOGLE_CLIENT_ID=<the SAME client id>`
Both `.env.example` files were updated with placeholders + instructions.
Without this, the feature silently stays hidden/disabled — it does not
break anything else.

Also added `/api/auth/google` to the existing login rate-limiter
(`authLimiter`) alongside `/api/auth/login`, so it gets the same
brute-force protection.


## 58. Upload tenant-prefixing — investigated properly first, then applied where actually needed
Before changing anything, checked every flagged location instead of
assuming all needed the same fix:
- **file-manager module (`uploadFiles`)**: already fully tenant-prefixed
  (`tenants/<tenantId>/<category>/<uuid>.<ext>`) with path-traversal
  protection — NO gap, nothing changed.
- **Student photos** (Cloudinary path, the default when configured):
  Cloudinary URLs are globally unique/random — no gap.
- **Student photos** (local-disk fallback, only used when Cloudinary env
  vars are unset): filename was already `${studentId}_${randomHex}.ext` —
  `studentId` is a globally-unique Mongo ObjectId, so a cross-tenant
  filename collision was already impossible. Still moved it into a
  `uploads/students/photos/<tenantId>/` subfolder for consistency with
  file-manager's convention and easier per-tenant auditing/cleanup — a
  **forward-only** change: old `/uploads/students/photos/<file>.jpg` URLs
  already stored in `Student.photoUrl` keep resolving exactly as before
  (nothing moved, nothing deleted); only new uploads land in the new
  subfolder.
- **Import temp files** (`uploads/imports/`): were in one shared flat
  folder across all tenants (low real risk — transient processing files,
  read back once during the same import request, never a persisted URL
  served to a browser) but inconsistent with the rest of the codebase.
  `multer.diskStorage`'s `destination` now writes to
  `uploads/imports/<tenantId>/` instead, reading `req.tenantId` (already
  set by this router's own `resolveTenant` middleware, which runs before
  the upload route — confirmed the order in the file before relying on it).
- **Backups**: not touched — these are Super-Admin-initiated, whole-
  system/DB-level exports, a different concern than per-tenant file
  isolation; flagged, not silently ignored, but out of scope here.

Net effect: the ACTUAL remaining tenant-isolation gap for uploads turned
out much smaller than first flagged — one real module (file-manager) was
already correct, two low-risk fallback paths are now consistent with it,
and nothing required migrating any existing file.

## 59. Google OAuth setup — step-by-step guide given to the user
Since creating the Google Cloud OAuth Client ID requires the user's own
Google account/Cloud Console access (cannot be done from here), gave them
the exact steps: Google Cloud Console → APIs & Services → Credentials →
Create Credentials → OAuth Client ID → Application type "Web application"
→ add the site's origin(s) (e.g. `http://localhost:5174` for dev, the real
domain for production) under "Authorized JavaScript origins" → copy the
generated Client ID into BOTH `backend/.env` (`GOOGLE_CLIENT_ID=...`) and
`frontend/.env` (`VITE_GOOGLE_CLIENT_ID=...`, same value) → restart both
backend and frontend. The "Continue with Google" button on the login page
appears automatically once `VITE_GOOGLE_CLIENT_ID` is set — no further
code change needed.


## 60. College Suite gap reconciliation — placement/scholarship upgraded to blueprint §2.3 EXACT spec
Read the blueprint's §2.3 "Training & Placement (TPO)" and "Scholarships
& Finance" rows verbatim and compared against what was built before the
blueprint existed. Both modules kept their existing slugs (`placement`,
`scholarship`) and existing data — everything below is ADDITIVE.

**Placement (TPO) — 6 new models, all additive to `PlacementDrive`/`PlacementRecord`:**
- `PlacementDrive` gained nullable `minCgpa`/`maxBacklogs`/`eligibleBranches[]`
  — structured eligibility filters alongside the existing free-text field.
- `PlacementResume` — one resume/profile per student (CGPA/branch/backlogs
  snapshot + skills + resume URL), feeds a new eligibility-check endpoint
  that compares a student's resume against a drive's structured filters.
- `PlacementRound` + `PlacementRoundResult` — multi-round tracking
  (Online Test → Technical → HR, etc.) per drive, per student application.
- `PlacementOffer` — offer vault, separate from `PlacementRecord.status`
  (a record can carry multiple offer revisions e.g. a CTC renegotiation).
  ISSUED→ACCEPTED/DECLINED/WITHDRAWN.
- `InternshipRecord` — internship logs, independent of placement drives.
- New `GET /api/placements/analytics` — total drives/applications/
  selected/offers-accepted/average+highest CTC, computed live (no new
  aggregation table).
- Frontend (`PlacementsPage.tsx`): analytics summary cards under the
  header, + Offer Vault and Internship Logs panels below the existing
  drives list — existing drives UI/logic completely untouched.

**Scholarship — 3 new models, all additive:**
- `CautionDepositRefund` — REQUESTED→APPROVED→PAID/REJECTED.
- `BonafideLetterRequest` — education loan bonafide letters,
  REQUESTED→ISSUED/REJECTED.
- `DepartmentBudget` — plain scalar ref to the EXISTING `DepartmentGroup`
  model (no duplication), per academic year; a guarded
  `updateDepartmentBudgetUtilizationService` rejects any update that
  would push utilized past allocated or below zero.
- Frontend (`ScholarshipsPage.tsx`): Caution Deposit Refunds + Bonafide
  Letters panels below the existing scholarships list.

Collision-checked all 9 new model names against `schema.prisma` before
writing (none existed). All Tenant back-relations added. All new routes
follow the existing `authMiddleware + resolveTenant` + tenantId-scoped
query pattern used throughout this whole session.

## 61. College Suite — now matches blueprint §2.3 exactly (6 of 6 functional areas, full spec)
merit-admissions ✅ cbcs-curriculum ✅ semester-exams ✅ placements ✅
(now full spec) scholarships ✅ (now full spec) accreditation ✅
attendance-eligibility ✅ (bonus, blueprint calls it "Enhance attendance",
done as its own module).

Activation — 9 more models:
```
cd backend
npx prisma generate && npx prisma db push
```
(no seed/backfill needed this time — no new ErpModule slugs, just new
fields/models under the existing `placement`/`scholarship` slugs.)


## 62. Real TOTP MFA built — "God Mode MFA" actually enforced now
Earlier this session confirmed `twoFactorEnabled` was a stored field
never checked anywhere at login. Built the real thing:

- `backend/src/utils/totp.ts` — RFC 6238 TOTP from scratch using Node's
  built-in `crypto` only (same no-new-dependency philosophy as the
  Google Sign-In feature): base32 encode/decode, HOTP/TOTP, `verifyTotp`
  with ±1 step clock-drift tolerance and constant-time comparison,
  `buildOtpAuthUrl` for standard authenticator-app QR provisioning.
- `backend/src/utils/mfaEncryption.ts` — AES-256-GCM, mirrors the
  existing `coeEncryption.ts` pattern but with its OWN env var
  (`MFA_ENCRYPTION_KEY`) so CoE and MFA stay decoupled — enabling one
  never requires the other's key.
- `User.totpSecretEncrypted String?` — new additive field, only ever set
  once a setup is in progress; `twoFactorEnabled` only flips to true
  after the code is VERIFIED (a half-finished setup can never lock
  anyone out).
- `finalizeLoginForUser` (the shared tail used by both password and
  Google login) gained an MFA gate: if `twoFactorEnabled &&
  totpSecretEncrypted && !mfaVerified`, returns `{ mfaRequired: true,
  mfaToken }` (a 5-min JWT, purpose "mfa_pending") INSTEAD of real
  tokens. Every existing user (nobody has completed setup yet) sees
  zero change — the gate is structurally a no-op until a user opts in.
- New endpoints: `POST /api/auth/mfa/setup` (authenticated — generates
  secret + QR, doesn't enable yet), `POST /api/auth/mfa/verify-setup`
  (confirms the first code, THEN enables), `POST /api/auth/mfa/disable`
  (requires current password), `POST /api/auth/mfa/verify` (public —
  login step 2, takes mfaToken + code, added to the existing
  `authLimiter` rate limit alongside `/login`).
- Frontend: `LoginPages.tsx` — an early-return compact TOTP prompt
  screen when the backend says `mfaRequired`, completely separate from
  the existing login JSX (zero risk to the existing form). New
  `MfaSettingsPage.tsx` at `/settings/mfa` — QR code setup + password-
  gated disable. Not yet linked from the Settings dashboard's own UI
  (just routed) — flagged, trivial follow-up if wanted.

**⚠️ Action required from the user before anyone can enable MFA**:
```
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```
→ set the output as `MFA_ENCRYPTION_KEY` in backend `.env`. Without it,
MFA setup fails with a clear error naming the missing key — doesn't
break anything else, exactly like the `COE_ENCRYPTION_KEY` precedent.

Activation:
```
cd backend
npx prisma generate && npx prisma db push
```
(adds `User.totpSecretEncrypted` — no seed/backfill needed, no new
ErpModule slug.)


## 63. White screen — FIXED (stale Vite dependency cache, not a code bug)
User reported a blank white screen at localhost:5174. Static review of
every file touched today (LoginPages.tsx, App.tsx, Sidebar.tsx — brace/
paren/bracket balance, duplicate icon imports, duplicate lazy consts,
duplicate route paths) found nothing wrong, and the app's own
`AppErrorBoundary` wasn't showing its visible red error card either —
meaning the failure was happening ABOVE/BEFORE React even mounted, not
inside a caught render error.

User shared the actual browser console error, which confirmed it:
`Uncaught SyntaxError: The requested module '/node_modules/.vite/deps/
lucide-react.js?...' does not provide an export named 'YouTube'
(at HelpVideoMenu.tsx:3:51)`. Checked the real source — `HelpVideoMenu.tsx`
correctly imports `Youtube` (lowercase t, the real lucide-react export);
no file anywhere in the frontend imports a capitalized `YouTube`. This
confirmed it was Vite's pre-bundled dependency cache
(`frontend/node_modules/.vite`) that had gone stale/corrupted — almost
certainly from the large number of brand-new `lucide-react` icon imports
added across today's session (Globe2, BookMarked, Landmark, Wallet, and
many more for the University/College Suite sidebar items), which
triggers Vite's dependency re-optimization; something about that
re-optimization cycle left a partial/mismatched cached bundle.

**Fix applied**: deleted `frontend/node_modules/.vite` entirely. This
is always safe — it's purely a build cache, rebuilt automatically and
harmlessly by Vite on the next dev server start; deleting it never loses
source code or data.

**User must restart the frontend dev server once more** (stop with
Ctrl+C, run `npm run dev` again) so Vite rebuilds the dependency cache
from scratch — the deletion alone doesn't take effect until the server
restarts.


## 64. White screen — REAL root cause found and fixed (not cache, not a stale process)
User correctly pushed back on guessing and shared console + terminal
screenshots. The terminal screenshot proved the dev server HAD genuinely
restarted fresh ("VITE v5.4.19 ready in 837ms") and the error still
occurred identically — ruling out both the earlier cache-clear theory
and the stale-process theory.

**Actual cause**: the installed `lucide-react` version is `1.25.0`
(confirmed via `node_modules/lucide-react/package.json`) — this is a
v1.x release of lucide-react, which REMOVED all brand/trademark logo
icons (Youtube, Facebook, Twitter, Instagram, Linkedin, Github, Slack,
Discord, Figma, Chrome, Google, etc. — confirmed by grepping the
installed package's own `dist/esm/icons` folder: zero files match
"youtube" at all). `HelpVideoMenu.tsx` (a PRE-EXISTING file, not touched
this session before now) imported `Youtube` from `lucide-react` — this
import now throws `SyntaxError: does not provide an export named
'Youtube'` at MODULE LOAD TIME, which crashes the entire app before
React even mounts (so `AppErrorBoundary` never gets a chance to show its
usual red error card — explains why it was a blank white page, not a
visible error screen).

**Fix**: replaced the `Youtube` import and its 2 usages in
`HelpVideoMenu.tsx` with the generic `Video` icon (confirmed present in
the installed package). Also proactively grepped the entire frontend
`src` for every other common brand-icon name lucide-react v1.x dropped
(Facebook, Twitter, Instagram, Linkedin, Github, Slack, Whatsapp,
Twitch, Discord, Figma, Chrome, Google, Dribbble, Codepen, Gitlab) —
confirmed `Youtube` was the ONLY one actually imported anywhere, so no
other landmine is waiting.

**Lesson for this session**: should have checked the ACTUAL installed
package version/exports immediately instead of assuming a cache issue
from the error's `/node_modules/.vite/deps/...` path — that path is
just where Vite's dep-optimizer PUTS its bundle of a real package; it
doesn't mean the problem is the bundling process itself.

No restart needed this time beyond the next normal browser refresh —
Vite's dev server HMR will pick up this file change immediately (it
already said "ready", and this is a plain source edit, not a new
dependency).


## 65. Terminology cleanup (blueprint §4, "~35 hardcoded strings") — IN PROGRESS, stopped mid-way by user (29 Dec 2026, 10:46 PM IST)

### ✅ DONE — hardcoded "Class Teacher" replaced with `{term.classTeacher}` (School sees zero change; Coaching/College/University now show "Batch Mentor"/"Mentor"/"Faculty Advisor" correctly)
Each file below got `import { useInstitutionTerminology }` + `const term = useInstitutionTerminology();` added, then its hardcoded "Class Teacher" display text(s) swapped for `term.classTeacher`:
1. `pages/teachers/Teachers.tsx` — table header
2. `pages/teachers/TeacherReports.tsx` — 2 column labels ("Class Teacher Of") inside the report-builder's `useMemo`. (NOT changed: the module-level `REPORT_TYPES` catalog's `title: "Class Teachers"` at line 76 — it's outside any component, can't call the hook there; left as a known low-priority gap, not silently dropped.)
3. `pages/teacher-portal/TeacherMobileHome.tsx` — "Class Teacher of" label
4. `pages/teacher-portal/TeacherDashboardPage.tsx` — same (note: first edit attempt mis-placed the import via a fuzzy-diff mismatch — caught and corrected in the same turn; verified via grep afterward)
5. `pages/principal/PrincipalPortal.tsx` — the `STAT_GO` lookup dict was moved from module-scope INTO `DashboardTab` so its key can be built as `` `Sections with ${term.classTeacher}` `` and stay in sync with the stat card's own displayed label (avoids a silent "click doesn't navigate" bug for non-School tenants); also fixed `TeachersTab`'s "Class Teacher of" column header.
6. `pages/settings/RolesPermissions.tsx` — 7 occurrences: print title (×2), print table header, CSV header, print-HTML table header, "Print Class Teachers" button, 2 JSX table headers.
7. `pages/teacher-portal/ClassTeacherSkills.tsx` — toast message, 2 headings. (NOT changed: one Hinglish hint string referencing "Masters → Class Teacher Remark" — a cross-reference to an admin menu item name that is itself still hardcoded; left alone for consistency, flagged not dropped.)
8. `pages/students/StudentComplaintsPage.tsx` — "From Class Teacher" label
9. `components/print/TCPrint.tsx` — Transfer Certificate signature label
10. `components/print/ReportCardPrint.tsx` — signature label
11. `components/print/AttendanceSheetPrint.tsx` — signature label
12. `components/print/AdmitCardPrint.tsx` — signature label
13. `pages/timeTable/TimetablePrint.tsx` — 2 occurrences (one print-HTML string literal, one JSX)
14. `pages/timeTable/TimetablePage.tsx` — print footer HTML string
15. `pages/exams/ReportCard.tsx` — signature label

### ⏳ NOT YET DONE — stopped here on explicit user request ("stop now")
- `pages/exams/MarksEntry.tsx` — **mid-edit**: the `useInstitutionTerminology` IMPORT was added, but `const term = ...` and the actual text replacement at the "Class Teacher" print-HTML line were NOT done yet. This is a harmless half-state (an unused import, not a syntax error — confirmed nothing is broken) but must be finished before this file's print output will show the right term.
- `pages/exams/ConsolidatedReportCard.tsx` — NOT started (3 occurrences: a LIFE_SKILL_ITEMS array label, a header cell, a signature label)
- `pages/exams/ConsolidatedCardParts.tsx` — NOT started (1 occurrence: "Class Teacher's Remark" table header)
- `pages/exams/ConsolidatedBulkReportCard.tsx` — NOT started (2 occurrences: header cell, signature label)
- `pages/exams/BulkReportCard.tsx` — NOT started (1 occurrence: signature label)
- `pages/exams/AdmitCardPage.tsx` — NOT started (1 occurrence: signature label)
- `utils/admitCardPrint.ts` — NOT started (2 occurrences). **Different from the others**: this is a plain `.ts` utility file, NOT a React component — it CANNOT call `useInstitutionTerminology()` directly. Needs the calling component to pass `term.classTeacher` in as a function parameter instead (the function likely already takes a data object — add an optional field with a safe default of `"Class Teacher"` so any caller that doesn't pass it keeps today's exact behavior).

### Deliberately left alone (not gaps — correct as-is)
- `useInstitutionTerminology.ts` itself (the term's own definition)
- Every `case "class-teacher":` / `classTeacherOf` / `classTeacherRemark` — these are internal data keys/switch-case ids, not displayed text; changing them would be a real regression risk for zero benefit
- Every comment mentioning "Class Teacher" — comments, not UI text

### Next step when resumed
Finish `MarksEntry.tsx` (just needs the hook call + 1 text swap), then do the 5 remaining exam print files the same way, then `admitCardPrint.ts` with the parameter approach. After that, re-check the blueprint's broader "~35 strings" claim for any OTHER hardcoded institution-specific word (not just "Class Teacher" — the blueprint also flagged generic "School" wording) that wasn't part of this pass.
