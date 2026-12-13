# Security Fix Progress — 13 Dec 2026

Ye file `ERP_Security_Fix_Plan_2026-12-13.md` ke kaam ka hisaab hai. Koi bhi build/tsc/test mere taraf se nahi chala — deploy se pehle neeche ki checklist chalao.

## Pehle ye chalao (backend folder me)

```powershell
cd I:\development\college-erp-clean\backend
npx tsc --noEmit
cd ..\frontend
npx tsc --noEmit
```

## Kya badla (undo file ke saath)

| Item | File | Undo file |
|---|---|---|
| Teacher Reports wiring | backend `modules/teacher/report.service.ts`, `report.controller.ts`, `report.routes.ts`, `app.ts`; frontend `pages/teachers/TeacherReports.tsx` | `*.bak-reportwiring` |
| C3 kamzor secret hataya | `modules/super-admin/superAdmin.service.ts` | `.bak-secfix` |
| C2 deactivated user (access token) | `middleware/auth.middleware.ts` | `.bak-secfix` |
| C2 deactivated user (refresh token) | `modules/auth/auth.refresh.ts` | `.bak-secfix` |
| C1 Library tenant check (5 functions) | `modules/libraryManagement/library.service.ts` | `.bak-secfix` |
| C1 Students delete tenant check (5) | `modules/students/student-operations.routes.ts`, `student-operations.controller.ts`, `student-extended.routes.ts` | `.bak-secfix` |
| H5 Strict CORS (opt-in switch) | `middleware/security.middleware.ts` | `.bak-secfix` |
| M1 .gitignore | `backend/.gitignore`, `frontend/.gitignore` | — |
| M6 Env warnings | `server.ts` | `.bak-secfix` |
| Teacher pages ka path (leave, salary, performance, document, settings) | `app.ts` (naye mounts `/api/teacher-leave` etc.) | `app.ts.bak-secfix2` |
| Leave types dropdown (`GET /api/teacher-leave/types`) | `modules/teacher/leave.routes.ts` | `.bak-secfix2` |
| Portal se leave apply (teacher login se pehchan, leaveTypeId -> naam) | `modules/teacher/leave.controller.ts` | `.bak-secfix2` |

## Jo check karke safe mila (kuch nahi badla)

- C1: Fees, Transport, Exam, Import-export, Super-admin, HR, masters, queue, audit, auth.
- H3: rate limit pehle se per-user hai.
- H6: backend me Puppeteer use hi nahi hota.

## Test checklist

1. Admin, teacher, student, parent se login karo — sab chalna chahiye.
2. Ek teacher ko deactivate karo → uski agli request fail, page refresh par login page.
3. School A se login, School B ki library book / member / student vaccination id par PUT/DELETE → "not found" aana chahiye.
4. Apne school ka book edit, member edit, vaccination delete → pehle jaisa chalna chahiye.
5. Teacher Reports page kholo → cards me asli count, har report me data, Print aur Excel chalte hon.
6. Render logs me server start par `[env]` warnings dekho.

## Aapko khud karna hai

- Render par `JWT_SECRET` ko naye lambe random value (32+ chars) se badlo (sab users dobara login karenge).
- Render par `CORS_ORIGIN` = exact frontend URL, phir `CORS_STRICT=true`. CORS error aaye to `CORS_STRICT` hata do.
- Git se purani `.bak` files hatao: `git ls-files | Select-String "\.bak"` → `git rm --cached`.
- `.bak-secfix` / `.bak-reportwiring` files tab tak mat hatao jab tak sab test na ho jaye.

## Baaki plan

C4 tests, H1 npm audit, H2 Redis, H4 pagination, H7 token/CSP, M2 paid plan, M3 logging, M4 backups, M5 load test, L1–L5.

## Baaki dikhi hui problems

- Teacher Communication page `/api/communication` ko call karta hai, jahan naya alag Communication module laga hai. Purane teacher routes wahan nahi lagaye (naya module tut sakta tha). Pehle tay karo ki ye page use me hai ya nahi.
- Portal me leave approve/reject ka button sirf ADMIN role ke liye hai (backend `allowRoles("ADMIN")`).

## Extra test checklist (naye badlav)

7. Teacher Leave, Teacher Salary, Teacher Performance, Teacher Documents, Teacher Settings pages kholo - data dikhna chahiye.
8. Teacher login se Portal -> Apply Leave: dropdown me leave types dikhein, apply ho jaye. Pehle Masters me Leave Type banao.
9. Admin se Leave Management se leave banana pehle jaisa chale.
