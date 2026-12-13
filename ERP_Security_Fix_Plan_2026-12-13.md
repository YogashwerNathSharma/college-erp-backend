# College ERP — Security & Production Fix Plan

**Date:** 13 December 2026 (Sunday)
**Project:** `I:\development\college-erp-clean` (backend + frontend)
**Based on:** Code audit of 13 Dec 2026 (read-only, no load test run)
**Status of each item:** ☐ To do  ☑ Done — tick as you finish

> Work strictly in order: finish all **Critical**, then **High**, then **Medium**, then **Low**.
> After every item: build (`npx tsc --noEmit` in backend and frontend), click-test the module, commit, deploy.

---

## Audit summary (13 Dec 2026)

| Area | Finding |
|---|---|
| Size | 457 backend + 366 frontend TS files, ~2.7 lakh lines, 1119 API routes, 276 DB models (MongoDB) |
| Tests | **0** automated tests |
| Tenant isolation | **290** update/delete calls by `id` only (no `tenantId`) in 92 files; no automatic tenant filter in Prisma |
| Auth | Token checked, but user's active status **not** checked on each request; access 3h, refresh 30d |
| Secrets | `JWT_SECRET || "supersecret"` fallback in `superAdmin.service.ts` |
| Packages | `npm audit`: 36 vulnerabilities (2 critical, 20 high, 14 moderate) |
| Cache | No `REDIS_URL` → cache + 9 in-memory caches live in server RAM |
| Rate limit | 5000 req / 15 min **per IP** (whole school shares one IP) |
| Queries | 704 of 916 `findMany` have no `take` limit |
| Code quality | 213 `.bak` files, `as any` ×909, `: any` ×3503, 144 `console.log` |
| Good | helmet, CORS whitelist, compression, login rate limit, bcrypt, zod, winston, lazy-loaded pages, 387 DB indexes |

**Verdict:** OK for one school after Critical items. **Not yet production-ready** as multi-school SaaS.

---

## 🔴 CRITICAL — fix before going live

### C1. Tenant isolation (one school can change another school's data)  ☐
- **Problem:** 290 places update/delete a record using only `id`. A user of School A who knows an ID of School B can change it.
- **Fix (best):** Add a Prisma client extension in `backend/src/utils/prisma.ts` that automatically adds `tenantId` from `requestContext` to every `findMany / findFirst / update / updateMany / delete / count` on tenant models.
- **Fix (quick, per file):** Change `update({ where: { id } })` to first `findFirst({ where: { id, tenantId } })` → throw "Not found" → then update. Or use `updateMany({ where: { id, tenantId } })` and check `count`.
- **Start with:** fees, students, exam, transport, library (`updateMember`, `updateBook`), import-export, super-admin.
- **Test:** Login as School A, call a School B record ID with Postman → must return 404.

### C2. Deactivated / blocked user can still use the app  ☐
- **Problem:** `auth.middleware.ts` only verifies the JWT. A deactivated teacher keeps working up to 3h (access) / 30 days (refresh).
- **Fix:** In `authMiddleware`, load the user (`isActive`, `status`, `isDeleted`) — cache 30–60 s per user — and return 401 if not active. Also reject refresh-token use for inactive users.
- **Test:** Deactivate a teacher → next request from that teacher must fail.

### C3. Weak fallback secret  ☐
- **Problem:** `superAdmin.service.ts`: `process.env.JWT_SECRET || "supersecret"`.
- **Fix:** Remove the fallback. At server start (`server.ts`), stop the app if `JWT_SECRET` (and refresh secret) is missing or shorter than 32 characters.
- **Also:** Rotate `JWT_SECRET` on Render to a new long random value (all users will log in again once).

### C4. No tests at all  ☐
- **Fix:** Add a small smoke-test suite (Jest/Vitest + Supertest) — for each main module: login → list → create → update → delete, and one "other tenant ID → 404" test.
- **Minimum modules:** Auth, Students, Admission Approval, Teachers, Fees, Transport, Library, Exam.
- **Run tests in the Render build** (`npm test` before `tsc`).

---

## 🟠 HIGH

### H1. Vulnerable packages  ☐
- Run `npm audit` in backend and frontend. Run `npm audit fix` (not `--force`). Update the 2 critical + 20 high packages one by one, build and test after each.

### H2. Redis for cache and rate limit  ☐
- Add Render Redis (or Upstash), set `REDIS_URL`.
- Move the 9 in-memory `Map` caches (dashboards, overview) to `cacheAside()`.
- Use a Redis store for `express-rate-limit`, so limits work with more than one server.

### H3. Rate limit per user, not per IP  ☐
- Problem: 5000 req / 15 min per IP; the whole school is behind one WiFi IP.
- Fix: use `keyGenerator` = `userId` when logged in, IP only for login / public routes.

### H4. Unlimited queries  ☐
- 704 `findMany` without `take`. Add pagination (`take`, `skip`) to every list API; max 100–200 per page. Use `count` + `select` (only needed fields) for dashboards.

### H5. CORS too open  ☐
- Currently any `*.onrender.com` site is allowed. Allow only your exact frontend URL(s) from `CORS_ORIGIN`.

### H6. Puppeteer (PDF) memory  ☐
- Run PDF jobs in a queue with concurrency 1–2, close the browser after each job, or move to a separate worker service. Check Render plan RAM.

### H7. Token in localStorage  ☐
- Plan to move to httpOnly secure cookie for refresh token. Until then add a strict Content-Security-Policy (helmet) to reduce XSS risk.

---

## 🟡 MEDIUM

### M1. Remove `.bak` files from Git  ☐  *(see "How to remove .bak files" below)*

### M2. Server sleep on Render free plan  ☐
- Use a paid plan (no sleep) for production; add `/health` monitoring (UptimeRobot).

### M3. Logging  ☐
- Replace 144 `console.log` with `logger` (winston). Never log passwords, tokens or full request bodies.

### M4. Backups  ☐
- Confirm MongoDB Atlas automated backups are ON; test one restore. Check `backup.service.ts` cron runs on the live server.

### M5. Load test  ☐
- Use k6 or autocannon on a **staging** copy (not live data): 50 → 100 → 200 users, main APIs (login, students list, fee collection, dashboards). Record response time (p95) and errors.

### M6. Enforce environment variables  ☐
- Validate all required env vars (DATABASE_URL, JWT_SECRET, CLOUDINARY_*, RAZORPAY_*) at startup with zod.

---

## 🟢 LOW

### L1. Type safety  ☐ — reduce `as any` (909) / `: any` (3503), start with fees and exam services.
### L2. Very large files  ☐ — split `exam.service.ts` (165 KB), `FeeCollectionPage.tsx`, ID card pages.
### L3. One language  ☐ — convert remaining Hinglish messages to English.
### L4. Remove unused routes / old code  ☐ — e.g. old teacher dashboard service, duplicate dashboard endpoints.
### L5. Documentation  ☐ — README: setup, env vars, deploy steps, module list.

---

## How to remove `.bak` files that are already in Git

Files that are already committed stay in Git until you remove them in a **new commit**. Run these in **PowerShell** in the project folder `I:\development\college-erp-clean`:

**Step 1 — stop Git tracking them in future** — add to `.gitignore` (root, or both `backend/.gitignore` and `frontend/.gitignore`):

```
*.bak
*.bak-*
*.bak[0-9]*
```

**Step 2 — see which `.bak` files Git is tracking:**

```powershell
git ls-files | Select-String "\.bak"
```

**Step 3a — remove from Git AND delete from disk** (if you don't need them):

```powershell
git ls-files | Select-String "\.bak" | ForEach-Object { git rm "$_" }
```

**Step 3b — OR remove from Git but keep the copies on your computer:**

```powershell
git ls-files | Select-String "\.bak" | ForEach-Object { git rm --cached "$_" }
```

**Step 4 — commit and push:**

```powershell
git add .gitignore
git commit -m "Remove .bak backup files from repository"
git push
```

After this, `.bak` files disappear from GitHub and from the next Render deploy.

**Old history:** they still exist in old commits. That is fine — `.bak` files contain only code, not passwords. Rewrite history (`git filter-repo`) **only** if a `.bak` or `.env` file ever contained a real secret — and if so, also **change that secret** (JWT, DB password, Cloudinary, Razorpay keys), because rewriting history does not undo a leak.

> Tip: before deleting, make sure the current version of each file works. The `.bak` copies are your only quick undo for today's changes.

---

## Order of work (checklist)

| # | Item | Priority | Done |
|---|---|---|---|
| 1 | C1 Tenant isolation | Critical | ☐ |
| 2 | C2 Check active user on every request | Critical | ☐ |
| 3 | C3 Remove `"supersecret"`, rotate JWT secret | Critical | ☐ |
| 4 | C4 Smoke tests | Critical | ☐ |
| 5 | H1 npm audit / package updates | High | ☐ |
| 6 | H2 Redis cache + rate-limit store | High | ☐ |
| 7 | H3 Rate limit per user | High | ☐ |
| 8 | H4 Pagination on list APIs | High | ☐ |
| 9 | H5 Strict CORS | High | ☐ |
| 10 | H6 Puppeteer limits | High | ☐ |
| 11 | H7 Token storage + CSP | High | ☐ |
| 12 | M1 Remove `.bak` from Git | Medium | ☐ |
| 13 | M2 Paid plan + uptime monitor | Medium | ☐ |
| 14 | M3 Logging cleanup | Medium | ☐ |
| 15 | M4 Backups + restore test | Medium | ☐ |
| 16 | M5 Load test on staging | Medium | ☐ |
| 17 | M6 Env validation | Medium | ☐ |
| 18 | L1–L5 Code quality | Low | ☐ |
