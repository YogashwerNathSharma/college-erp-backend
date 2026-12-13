# Student module tester

Opens **every student page** (admin pages + student-portal pages) and tells you **what is wrong, where (file:line), and how to fix it**.
It checks three screens: **Desktop**, **Mobile (390px phone)** and **Print (A4)**, clicks the buttons on each page, and analyses the real student data.

It is **read-only**: every save / delete / update a button tries is blocked and answered with a fake "OK", so no data is changed
(safe to run against the live site). Pages are only opened and read.

No new npm package is needed: it uses `puppeteer-core` (already in backend) and your installed Chrome or Edge.

## Run

```
cd backend
npm run test:student            # code scan + live API health + student DATA analysis  (1-2 min, no browser)
npm run test:student:static     # only the code scan (backend need not be running)
npm run test:student:pages      # everything + every page in Chrome: desktop, mobile, print + button clicks (15-30 min)
```

Options (after `--`):
`--desktop-only` skip phone screen - `--no-print` skip print - `--no-clicks` do not click buttons -
`--only=reports,promotion` only pages whose route contains these words - `--limit=5` first 5 pages - `--headed` watch the browser -
`--click-mobile` also click buttons on the phone screen - `--browser` use your own logged-in Chrome (see below).

Example: `npm run test:student:pages -- --only=reports,promotion --headed`

## Setup (one time)

1. Copy `config.example.json` to `config.local.json` in this folder (git ignores it).
2. Fill `email` / `password` of an **ADMIN** user.
   - Test the **live site**: `baseUrl` = your backend URL (e.g. `https://ynsoftware-college-erp-api.onrender.com`), `frontendUrl` = your frontend URL.
   - Test **local**: keep `localhost` values and start both (`npm run dev` in backend and frontend).
3. Optional: `studentEmail` / `studentPassword` - a student login, to also test the `/student-portal/*` pages.
4. Optional: `studentId` (which student to open for `/students/:id/...` pages; default = first active student), `admissionId`.

## Read the result

Open **`reports/latest.html`** in Chrome. It has:
- Summary + a table of every page: Desktop / Mobile / Print status, load time, print page count, buttons clicked, screenshots.
- **Problems page by page** - each with the **file:line to open**, what to do, and a screenshot.
- **Fix list by file** - open a file once and fix everything in it.
- Student **data analysis**: duplicates, missing fields, bad DOB / phone, students without class, dashboard numbers vs list.
- API health of every GET the student pages use, print windows opened by Print buttons, and what each button would have saved (blocked).
- Every student file (lines, has route or not).

`reports/latest.md` is the same list as text - **paste it in the chat to get the fixes written**.
Exit code is 1 when any ERROR is found.

## What is checked

**Code scan (every student file, frontend + backend)**
- Route in App.tsx without a page file, page file nobody uses, backend endpoint no page calls
- Page calls an API that the backend does not have / wrong method (file:line of the call)
- Mobile risks in code: table without scroll wrapper, fixed width > phone, grid-cols without responsive classes
- Print risks: Print button but no print styles
- Merge markers, `@ts-nocheck`, big files, update/delete by id without tenantId (backend)

**Live API + data**
- Every GET endpoint the student pages call: status, time, size, NaN/undefined
- Student data: duplicate admission no, same student twice, duplicate roll no, missing DOB / gender / father / phone, impossible DOB, invalid phone, active students without class, dashboard totals vs list

**Browser - Desktop**
- Page loads, blank / crashed / error-boundary, sent back to login, stuck spinner, broken images
- Console errors, JS crashes, failed / slow API (with the code line that made the call)
- Every safe button / tab on the page is clicked: API error, crash, error toast after the click -> tells you **which button, which file:line**
- Popups that open

**Browser - Mobile (390 x 844)**
- Sideways scrolling (which element sticks out), tables wider than the phone, tap targets under 32px, tiny text, big fixed bars, missing viewport meta
- Popups that do not fit the phone

**Print (A4)**
- Sidebar / menu visible in print, buttons printing, content wider than A4 (cut off), dark background, light text invisible on paper
- Real PDF page count (saved in `reports/pdf/`)
- Real "Print" buttons: clicks them, checks the print window is not empty and fits A4

Buttons named delete / remove / logout / pay / send ... are never clicked.

## Use your own logged-in Chrome (no password in config)

1. Close Chrome fully, then start it from cmd:
   `"C:\Program Files\Google\Chrome\Application\chrome.exe" --remote-debugging-port=9222 --user-data-dir=C:\chrome-erp-test`
2. Open the ERP in that Chrome and log in as ADMIN (first time only).
3. `npm run test:student:pages -- --browser`

(print-window clicking is skipped in this mode.)

## Next modules

This folder is a template. For Teachers / Fees / Attendance etc. copy it and change the route filter in `lib/scope.cjs` and the folders in `lib/static.cjs`.
