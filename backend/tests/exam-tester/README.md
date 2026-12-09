# Exam module tester

Finds problems in the exam module and tells you **what is wrong, in which file and line, and how to fix it**.
It uses no extra npm packages, only Node 18+.

## Run

```
cd backend
npm run test:exam            # code scan + live API test
npm run test:exam:static     # only code scan (backend need not be running)
npm run test:exam:write      # + write tests on writeExamId (use a TEST exam)
npm run test:exam:screens    # + opens every exam page in Chrome, screenshot + console/API errors
```

Options (after `--`): `--min=WARN` hides INFO · `--only=PERFORMANCE,DUPLICATE` shows only those categories · `--no-color`.
Example: `npm run test:exam -- --min=WARN --only=BROKEN,CORRECTNESS`

The full report is saved to `tests/exam-tester/reports/latest.md` (sorted into fix phases) and `latest.json`.
The exit code is 1 when any ERROR is found.

## Setup for the live API test (one time)

1. Copy `config.example.json` to `config.local.json` in this folder (git ignores it).
2. Fill `email` and `password` of an **ADMIN** user.
3. Start the backend: `npm run dev`.
4. Optional:
   - `examId`: exam to test (default: first exam with results)
   - `studentEmail` / `parentEmail`: checks that they are blocked from exam APIs
   - `teacherEmail` + `teacherForeignExamId`: checks that a teacher can't open another class's marks
   - `writeExamId`: only used with `--write`. It saves 99999 marks (must be refused) and runs Generate Results.

The default run is **read-only**: it only calls GET endpoints.

## What it checks

**Code scan (every exam file)**
- BROKEN: merge markers, page calling an API that doesn't exist / wrong method, controller reading `req.params.x` the route doesn't have, routes hidden behind `/:id`, duplicate routes, missing `await`
- SECURITY: Prisma query without `tenantId`, write route without role/permission check
- CORRECTNESS: `@ts-nocheck`, `forEach(async)`, query missing `isDeleted: false`, hard-coded ids
- PERFORMANCE: DB query inside a loop (N+1), `array.find(x => x.id === ...)` inside a loop (O(n²)), API calls in a loop, `useEffect` without deps, `localStorage` JSON parsed during render, student query without `select`
- DUPLICATE: same helper in several files, identical functions, copy-pasted blocks (file:line on both sides)
- UNUSED: files nobody imports, unused exports/imports/state, endpoints no page calls, controllers with no route, pages with no `<Route>`, old exam scripts

**Live API test**
- Every GET endpoint, filled with real ids (exam, student, schedule, class, year): status, time, size
- NaN / undefined / marks above max / % outside 0-100 in any response
- Results: % = total/max, PASS with failed subjects, FAIL with a division, section-wise ranks (1,1,3), duplicate students
- Report card: total = sum of subjects, duplicate subjects, "Unknown" subjects, PASS while a subject is FAIL
- Same numbers on **Results = single report card = bulk report card**, and **consolidated single = bulk**
- No login gives 401; student/parent/teacher are blocked
- Per page (every exam route in App.tsx): which APIs it calls, from which line, and whether each worked

Every API problem shows its code path: `exam.routes.ts:217 -> controller:231 -> service:1188`.

## Use your own logged-in Chrome (no password needed)

1. Close Chrome fully, then start it from cmd:
   `"C:\Program Files\Google\Chrome\Application\chrome.exe" --remote-debugging-port=9222 --user-data-dir=C:\chrome-erp-test`
2. Open the ERP in that Chrome and log in as ADMIN (only needed the first time; this profile remembers it).
3. `npm i -D playwright` (one time, no browser download needed)
4. `npm run test:exam:browser`

Or skip Chrome entirely: in the ERP tab press F12 → Console → `copy(localStorage.token)`, then
`npm run test:exam -- --token=PASTE_HERE`.

## Screenshots

One time, in `backend`:
```
npm i -D playwright
npx playwright install chromium
```
Keep the backend **and** frontend running (`npm run dev` in both), and set `frontendUrl` in `config.local.json` (default `http://localhost:5173`).
Screenshots go to `reports/screenshots/<page>.png`. Each page is marked OK / SLOW / BROKEN, and the reason (crash, console error, failed API with code path, blank page, sent back to login) is shown with its file. Add `-- --headed` to watch the browser.

## Adding files

Edit the lists in `lib/scope.cjs`.
