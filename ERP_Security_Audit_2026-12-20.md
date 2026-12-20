# College ERP — Security Audit 2026-12-20 (Dec 13 ka follow-up)

**Date:** 20 December 2026 (Sunday)
**Scope:** `backend` + `frontend` + `shared` + `student-portal` + `yn-udp` (poora `college-erp-clean` repo)
**Method:** Read-only code review (koi build/npm/tsc nahi chalaya, koi file edit nahi ki). Static grep + manual code read, Dec 13 ke do docs (`ERP_Security_Fix_Plan_2026-12-13.md`, `Security_Fix_Progress_2026-12-13.md`) padhke unke against verify kiya.

---

## 1. Summary table — 13 Dec se kya badla

| Area | 13 Dec status | 20 Dec status | Note |
|---|---|---|---|
| C3 weak JWT fallback | `superAdmin.service.ts` me `\|\| "supersecret"` | **Hataya gaya — backend/src me ab kahin bhi JWT_SECRET fallback nahi** | लेकिन **yn-udp** service me wahi bug naya mila (neeche dekho) |
| C2 deactivated user check | Nahi tha | **auth.middleware.ts + auth.refresh.ts dono me isActive/isDeleted/status + tenant.isActive check hai, 45s cache, fail-closed** | Verified, achhe se bana hai |
| C1 tenant isolation | 290 id-only update/delete, 92 files | Library module + students ke 5 function fix ho gaye; **baaki codebase me ab bhi ~109 id-only update/delete suspects, 55+ files** me (heuristic grep se) | Partial — core claim sahi hai, par poora C1 abhi door hai |
| H5 CORS | Har `*.onrender.com` allow | `CORS_STRICT` flag bana, par **default off hai** — jab tak Render par `CORS_STRICT=true` + `CORS_ORIGIN` set na ho, wildcard wahi chalu rehta hai | Mechanism sahi, deploy-time config abhi baaki |
| M1 `.bak` cleanup | 213 `.bak` files, git me tracked | **0 `.bak*` files** disk par ab backend/frontend me, `.gitignore` me pattern add | Verified fixed (disk-level; git history alag cheez hai) |
| M6 env validation | Koi check nahi | `server.ts` me `checkEnv()` — DATABASE_URL, JWT_SECRET length, Cloudinary/Razorpay partial-config, CORS, REDIS — **sab sirf warn karte hain, server ko kabhi nahi rokte** | Partial — plan ne "stop app if missing" bola tha, yahan sirf warning hai |
| New — yn-udp auth bypass | Scope me nahi tha (13 Dec audit sirf backend/frontend) | **CRITICAL**: Authorization header na ho to bhi sirf `tenantId` query/body se request allow ho jaati hai, bina kisi token ke | Naya, is audit me mila |
| New — Admin@123 hardcoded | Chat me zikr tha, code confirm nahi hua tha | **Confirmed**: `tenant.controller.ts`, `superAdmin.service.ts` me har naye tenant/clone ka admin password hardcoded `"Admin@123"`, API response me plaintext return hota hai | Naya confirm hua |
| New — rate limit per-user | Plan me "per IP" likha tha (H3) | **Ab per-user hai** (`rateLimit.ts` — JWT se userId nikal ke bucket banata hai), login alag se per-IP+email | Achha — bina mention kiye H3 bhi fix ho gaya lagta hai |
| New — report routes role gap | Mention nahi tha | Student reports (`/api/students/reports/*`) aur library/teacher reports me koi role-based restriction nahi — sirf login hona kaafi hai | Naya High |

---

## 2. Dec 13 Plan — verified status (Critical + High + Medium)

| # | Item | Status | Evidence |
|---|---|---|---|
| C1 | Tenant isolation | **PARTIALLY FIXED** | `library.service.ts` me naya helper `assertOwned()` (line ~162): `updateMany({ where: { id, tenantId }, data })` — `updateBook`, `deleteBook`, `updateMember`, `deleteMember`, `deleteCategory` sab isse guard hain. Lekin wahi file ke andar `issueBook`/`returnBook` transaction me `tx.book.update({ where: { id: bookId } })` aur `tx.libraryMember.update({ where: { id: memberId } })` bina `tenantId` ke hain (pehle `findFirst({..tenantId})` se verify hota hai, isliye low-risk, but defense-in-depth gap hai). Broader grep (387 update/delete call-sites) me **~109 jagah ab bhi sirf `id` filter hai, tenantId nahi**, 55+ files me — jaise `backend/src/modules/fees/feeCollection.service.ts:2133` (`prisma.studentFeeItem.delete({ where: { id: it.id } })`), `backend/src/modules/teacher/teacher.assignment.service.ts:78/117/142` (`where: { id: rel.id }`), `backend/src/modules/students/student-communication.service.ts:60/119/177` (`where: { id: log.id }`), `backend/src/modules/workflow/workflow.controller.ts:143`, `backend/src/modules/scheduler/scheduler.controller.ts`, `backend/src/modules/report-builder/report-builder.controller.ts`. Kai cases me `id` ek pehle-se-tenant-scoped record se aata hai (isliye exploit karna utna aasaan nahi), lekin pattern same hai jo C1 ne flag kiya tha — 290 se ~109 tak kami aayi, poora fix nahi. |
| C2 | Deactivated user check | **VERIFIED FIXED** | `backend/src/middleware/auth.middleware.ts` (`isUserBlocked()`, line 11-29): `prisma.user.findUnique` se `isActive, isDeleted, status`, plus tenant `isActive/isDeleted` bhi check; 45s cache, fail-closed (DB error par 503). `backend/src/modules/auth/auth.refresh.ts` (line 29-44): refresh flow me bhi same check, tenant-off bhi dekha jaata hai. Dono jagah achhi tarah implement hua. |
| C3 | Weak JWT fallback | **VERIFIED FIXED (backend core)** | `ripgrep 'JWT_SECRET\s*\|\|'` poore `backend/src` me sirf `server.ts:19-21` ke warning code me milta hai (`process.env.JWT_SECRET \|\| ""` jo sirf check ke liye hai, token sign/verify me nahi use hota). `auth.middleware.ts`, `jwt.ts`, `superAdmin.service.ts` — kahin bhi `"supersecret"` fallback nahi bacha. **Lekin `yn-udp/server/src/middleware/auth.ts:4`: `const JWT_SECRET = process.env.JWT_SECRET \|\| "yn-udp-secret-key";`** — same class ka bug, naye service me, jo 13 Dec audit ke scope (sirf backend/frontend) me nahi tha. |
| C4 | No automated tests | **NOT FIXED** | `backend/tests/` me sirf manual "tester" scripts (`student-tester`, `exam-tester`, `workflow-tester` — HTTP walkthrough scripts), Jest/Vitest/Supertest ka koi setup nahi mila; `package.json` me koi `test` script CI build se pehle nahi chalta. |
| H1 | npm audit / vulnerable packages | **NOT VERIFIED (no registry access)** | `npm audit` command yahan nahi chal sakta. `xlsx` dono `backend/package.json` aur `frontend/package.json` me npm registry se nahi, seedha CDN URL se aata hai (`https://cdn.sheetjs.com/xlsx-0.20.3/...`) — supply-chain risk (koi lockfile hash-pin / registry provenance nahi). Manually `npm audit` chalakar dekhna zaroori hai. |
| H2 | Redis cache/rate-limit store | **NOT FIXED** | `server.ts`/`rateLimit.ts` me koi `REDIS_URL` use nahi; `server.ts` ka warning khud kehta hai "REDIS_URL is not set - caches and rate limits live in server memory (H2)". |
| H3 | Rate limit per-user, not per-IP | **VERIFIED FIXED (undocumented)** | `backend/src/middleware/rateLimit.ts`: `userOrIpKey()` JWT verify karke `user:<userId>` bucket banata hai; sirf anonymous/invalid-token requests IP par girte hain. Login/forgot/reset ke liye `authLimiter` alag se IP+email par 10/15min, sirf failed attempts count. Progress file me iska zikr nahi tha, par code me ban chuka hai. |
| H4 | Unlimited `findMany` (no `take`) | **NOT VERIFIED AT SCALE** | Spot-checked library/fees/students services — pagination (`skip`/`take`) kai jagah hai (`getAllBooks`, `getAllMembers` me `limit`/`skip`), par poore 916 `findMany` ka audit is baar nahi kiya gaya — scope bahut bada hai, manual re-check zaroori. |
| H5 | CORS too open | **PARTIALLY FIXED** | `security.middleware.ts`: `CORS_STRICT` env flag bana — jab `true` ho tabhi `*.onrender.com` wildcard band hota hai (`const strict = ... && !!process.env.CORS_ORIGIN; const isRenderOrigin = !strict && /^https:\/\/([a-z0-9-]+)\.onrender\.com$/i.test(origin)`). **Default behaviour (jab tak env var set na ho) abhi bhi purana hai** — koi bhi `*.onrender.com` subdomain allow. |
| H6 | Puppeteer memory | **N/A** | Progress file khud kehta hai "H6 (Puppeteer backend me hai hi nahi)" — package.json me `puppeteer-core` dependency hai par usage grep me PDF-generation call-site nahi mila is pass me; re-check later if a module uses it. |
| H7 | Token in localStorage / CSP | **PARTIALLY FIXED** | `security.middleware.ts` me Helmet CSP strict hai (`defaultSrc: 'self'`, `scriptSrc: 'self','strict-dynamic'`, `frameSrc: 'none'`) — achha. Token ab bhi `frontend` me localStorage me store hota dikha (httpOnly cookie migration abhi nahi hui — frontend grep me localStorage token-store pattern mila, cookie-based refresh nahi dikha). |
| M1 | `.bak` files removed | **VERIFIED FIXED** | `fdfind -e bak` backend+frontend me **0 results**. `.gitignore` dono me `*.bak`, `*.bak-*`, `*.bak[0-9]*` add. (Git history/remote abhi bhi purane commits me ho sakte hain — `git log` yahan nahi chala.) |
| M6 | Env var validation at startup | **PARTIALLY FIXED** | `server.ts` ka `checkEnv()` DATABASE_URL, JWT_SECRET (missing + <32 chars + well-known-weak-value), CLOUDINARY_*, RAZORPAY_* (partial-config), CORS_ORIGIN/CORS_STRICT, REDIS_URL — sab check karta hai, **par comment khud kehta hai "WARNING ONLY — it never stops the server"**. Plan ne bola tha missing/short JWT_SECRET par app band ho jaye — wo nahi hota. |

---

## 3. New Critical findings

### NC1. yn-udp service: no-auth bypass + shared weak JWT fallback
**File:** `yn-udp/server/src/middleware/auth.ts` (lines 1-37)
```ts
const JWT_SECRET = process.env.JWT_SECRET || "yn-udp-secret-key";
...
if (!authHeader || !authHeader.startsWith("Bearer ")) {
  // For development, allow requests without auth but require tenantId in query/body
  const tenantId = req.query.tenantId || req.body?.tenantId;
  if (tenantId) {
    req.tenantId = tenantId as string;
    return next();
  }
  return res.status(401).json({ success: false, message: "No token provided" });
}
```
- Koi bhi caller, **bina kisi Authorization header ke**, sirf `?tenantId=<kisi bhi school ki id>` bhej kar is microservice ke har route (templates list/get/create/update/delete/render — Certificate, ID Card, Report Card designer) tak pahunch sakta hai, kisi aur school ka data padh/badal/delete kar sakta hai. Comment "for development" kehta hai, par ye production code path hai aur README (`yn-udp/README.md` line 167) confirm karta hai JWT_SECRET "Shared JWT secret with ERP" hai.
- Jab Authorization header aata hai, verify ek hardcoded fallback secret `"yn-udp-secret-key"` se hota hai agar env var set nahi hai — same class ka bug jo C3 me backend me fix kiya gaya tha, yahan reh gaya.
- Progress file me likha hai "yn-udp ko mat chhedna" — isi wajah se ye 13 Dec ke audit scope se bahar reh gaya tha, lekin task ke scope me ye folder included hai, isliye flag kiya.
- **Impact:** Critical — full cross-tenant read/write/delete on certificate & ID-card templates without any credentials.
- **Fix:** No-auth fallback path hatao (har request par valid Bearer token mandatory karo), `JWT_SECRET` fallback hatao aur server start par zaroori env check lagao (jaise main backend me hai).

### NC2. Hardcoded default admin password `Admin@123` / `123456`, plaintext API response me
**Files & lines:**
- `backend/src/modules/tenant/tenant.controller.ts:99` — `const rawPwd = "Admin@123";` ... response me `admin: { email, defaultPassword: rawPwd }` plaintext return hota hai.
- `backend/src/modules/super-admin/superAdmin.service.ts:496` — tenant clone karte waqt bhi `const defaultPassword = "Admin@123";`.
- `backend/src/modules/super-admin/superAdmin.service.ts:173` aur `backend/src/modules/auth/auth.controller.ts:149` — `const initialPassword = "123456"` / `const defaultPassword = "123456"` (teacher/staff credential reset flow lagta hai).
- **Impact:** Har naya tenant/admin/staff ek well-known, har jagah same default password se banta hai; agar admin login ke baad password change na kare (jo chat note confirm karta hai ki abhi tak nahi hua), to koi bhi (jisko email pattern pata hai — `name.toLowerCase().replace(/\s/g,"") + "@admin.com"`, bhi predictable hai) us account me login kar sakta hai.
- **Fix:** Random strong password generate karo per-tenant/per-user, email se bhejo (link ya temp password), force-reset-on-first-login flag lagao, response me plaintext password mat bhejo.

---

## 4. New High findings

### NH1. `/api/queue/*` — authentication hai, role-check nahi
**File:** `backend/src/modules/queue/queue.routes.ts` — sirf `authMiddleware` + `resolveTenant`, koi `allowRoles(...)` nahi. Koi bhi logged-in user (STUDENT/PARENT/TEACHER bhi) `/api/queue/retry-all`, `/api/queue/process`, `/api/queue/cleanup`, `/api/queue/config` (PUT) jaise job/infra-control endpoints call kar sakta hai.
- **Fix:** `allowRoles("ADMIN","SUPER_ADMIN")` lagao mutate/control routes par.

### NH2. Student/report endpoints — har tenant-user ko poore school ka sensitive data
**File:** `backend/src/modules/students/student-reports.routes.ts` — `router.use(authMiddleware, resolveTenant, resolveAcademicYear)` ke baad `/admission`, `/medical`, `/scholarship`, `/promotion`, `/transfer`, `/hostel`, `/transport`, `/document`, `/birthday`, `/inactive` sab GET routes par **koi `allowRoles` nahi** (sirf `/custom` POST par `allowRoles("ADMIN")` hai). `app.ts` me `/api/students` ke liye sirf FOUNDER (write-block) aur TRANSPORT/DRIVER/HOSTEL_WARDEN (write-block) ke special case hain — STUDENT/PARENT role explicitly block nahi hota GET se. Agar student/parent login role `STUDENT`/`PARENT` leta hai, to wo apne bachche ka nahi, **poore school ka** medical/scholarship/promotion report dekh sakta hai.
- **Fix:** Har report route par `allowRoles("ADMIN","TENANT_ADMIN","PRINCIPAL")` (ya jo bhi leadership roles hain) lagao; STUDENT/PARENT ko in se explicitly block karo jaise certificates route me kiya gaya hai (`app.ts` me `/api/students/certificates` ka JWT-role-check pattern yahan replicate karo).

### NH3. frontend `dangerouslySetInnerHTML` — generated certificate content
**File:** `frontend/src/pages/reports/CertificateGenerator.tsx:779` — `dangerouslySetInnerHTML={{ __html: renderCertificateContent() }}`. Agar `renderCertificateContent()` kahin bhi student-entered free text (student name, address, remarks) ko bina escape kiye HTML me daalta hai, to stored/rendered XSS possible hai (ek student jiska naam `<img src=x onerror=...>` jaisa field ho).
- **Fix:** `renderCertificateContent()` ka output check karo — agar user-controlled fields hain to DOMPurify jaisi sanitization lagao, ya template string ko text node se render karo.

### NH4. `H5`/`M6` default-state abhi bhi insecure (deploy-time gap)
Dono mechanism code me ban chuke hain lekin jab tak Render par env vars manually set na ho (`CORS_STRICT=true`, `CORS_ORIGIN=<exact URL>`, `JWT_SECRET` 32+ chars, non-default), production **abhi bhi purane insecure default par chal sakta hai** bina kisi warning ke rukte. Isse "Done" checkbox ✔ hone ke bawjood real risk zinda reh sakta hai.
- **Fix:** Render environment variables turant set karo + confirm karo; `checkEnv()` ko production me hard-fail (`process.exit(1)`) banane par vichar karo kam se kam JWT_SECRET ke liye.

---

## 5. New Medium/Low findings

- **M-new1. Root/shared/student-portal/yn-udp me `.gitignore` nahi hai.** Sirf `backend/.gitignore` aur `frontend/.gitignore` milte hain; poore repo me koi root `.gitignore` nahi (fd search empty). `student-portal`, `yn-udp`, `shared` folders me agar kabhi `.env` bana to by default git tracked ho sakta hai (is waqt wahan `.env` nahi mila, sirf `.env.example`, par safeguard missing hai). `frontend/.gitignore` me bhi `.env` ka explicit entry nahi hai (sirf `*.local` hai), jabki `frontend/.env` file disk par maujood hai (abhi sirf `VITE_API_URL=http://localhost:5001/api` — no secret, par pattern risky hai).
  - **Fix:** Root `.gitignore` banao jisme `.env`, `.env.*` (except `.env.example`) sab subfolders ke liye cover ho.
- **M-new2. Debug `console.log(req.body)` / full payload logs production code me.** `backend/src/modules/tenant/tenant.controller.ts:70` (`console.log("🚀🚀🚀 CREATE FUNCTION CALLED! Body:", req.body)`), `students/student.controller.ts:390` (`console.log(">>> req.body:", JSON.stringify(req.body))`), `settings/settings.controller.ts:272`, `transport/transport.controller.ts:182`, `libraryManagement/library.controller.ts:375` — ye sab winston logger ki jagah raw `console.log` use karte hain aur kabhi-kabhi poora request body (jisme PII ho sakta hai) dump karte hain. M3 (logging cleanup) abhi bhi pending hai jaisa plan me likha tha.
- **M-new3. `xlsx` package CDN se, npm registry se nahi.** `backend/package.json` aur `frontend/package.json` dono me `"xlsx": "https://cdn.sheetjs.com/xlsx-0.20.3/xlsx-0.20.3.tgz"` — supply-chain integrity risk (no npm registry signature, URL badal sakta hai future me).
- **L-new1. `npm audit` abhi tak kisi ne nahi chalaya** (H1 jaisa hi, dobara note karna zaroori hai kyunki ye sabse aasan quick-win hai).
- **L-new2. Student-portal/shared folders ka alag se security review abhi tak nahi hua** — inka code is pass me sirf grep-level check hua (dangerouslySetInnerHTML, hardcoded secrets ke liye), deep review nahi.

---

## 6. Recommended next 5 action items (priority order)

1. **yn-udp auth bypass fix karo turant (NC1)** — no-auth fallback path hatao, JWT_SECRET fallback hatao, env check lagao. Ye sabse bada open risk hai kyunki bina login ke bhi data access hota hai.
2. **Default admin passwords hardcode hatao (NC2)** — random password + forced reset-on-first-login + plaintext response band karo. Jitne bhi tenants is pattern se bane hain unke admin password turant rotate karo.
3. **Report + queue routes par role-check lagao (NH1, NH2)** — `allowRoles` add karke STUDENT/PARENT/TEACHER ko leadership-only reports aur queue-control se block karo.
4. **Render par env vars turant set/confirm karo** — `JWT_SECRET` (32+ random chars, rotate), `CORS_ORIGIN` = exact frontend URL, `CORS_STRICT=true`. Ye sirf ek config change hai, code already ready hai.
5. **C1 tenant isolation ka baaki 55+ files / ~109 call-sites wala kaam continue karo** — fees, teacher-assignment, student-communication, workflow, scheduler, report-builder modules se shuru karo (jahan evidence upar diya hai); phir `npm audit` + C4 smoke tests shuru karo taaki agli baar "fixed" claim ko automatically verify kiya ja sake.

---

*Ye audit read-only tha — koi code, config, ya file modify/delete/move nahi ki gayi. Evidence ke liye upar diye gaye exact file paths aur line numbers dobara check kar sakte ho.*
