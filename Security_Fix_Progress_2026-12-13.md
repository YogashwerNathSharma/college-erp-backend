# Security Fix Progress — 13 Dec 2026 (updated 9:54 PM)

Ye file `ERP_Security_Fix_Plan_2026-12-13.md` ke kaam ka hisaab hai. **Koi bhi `tsc` / build mere taraf se nahi chala.** Deploy se pehle neeche ki checklist chalao.

## 1. Pehle ye chalao
```powershell
cd I:\development\college-erp-clean\backend
npx tsc --noEmit
cd ..\frontend
npx tsc --noEmit
```
Error aaye to us file ka text paste karo, pehle wahi theek hoga. Phir backend (`npm run dev`, port 5001) aur frontend (port 5174) chalakar neeche ka test karo.

## 2. Kya badla (har file ka undo backup disk par hai, Git me nahi jata)

### Security (plan ke items)
| Item | File | Undo |
|---|---|---|
| C3 `"supersecret"` hataya | `backend/src/modules/super-admin/superAdmin.service.ts` | `.bak-secfix` |
| C2 deactivated user (access token) | `backend/src/middleware/auth.middleware.ts` | `.bak-secfix` |
| C2 deactivated user (refresh token) | `backend/src/modules/auth/auth.refresh.ts` | `.bak-secfix` |
| C1 Library tenant check (5 functions) | `backend/src/modules/libraryManagement/library.service.ts` | `.bak-secfix` |
| C1 Students delete tenant check (5) | `students/student-operations.routes.ts`, `student-operations.controller.ts`, `student-extended.routes.ts` | `.bak-secfix` |
| H5 CORS switch (`CORS_STRICT`) | `backend/src/middleware/security.middleware.ts` | `.bak-secfix` |
| M1 `.gitignore` (`*.bak*`) | `backend/.gitignore`, `frontend/.gitignore` | — |
| M6 env warnings at start | `backend/src/server.ts` | `.bak-secfix` |

### Teacher module
| Kya | File | Undo |
|---|---|---|
| Teacher Reports (naya page + sahi wiring) | `frontend/pages/teachers/TeacherReports.tsx`, backend `modules/teacher/report.*`, `app.ts` | `.bak-reportwiring` |
| Teacher Leave/Salary/Performance/Document/Settings ke paths | `backend/src/app.ts` | `.bak-secfix2` |
| Leave types dropdown | `modules/teacher/leave.routes.ts` | `.bak-secfix2` |
| Portal se leave apply | `modules/teacher/leave.controller.ts` | `.bak-secfix2` |

### Subject
| Kya | File | Undo |
|---|---|---|
| Recycle Bin me "Delete Permanently" (sirf jo kahin use na ho) | `backend/modules/subject/subject.{service,controller,routes}.ts`, `frontend/pages/Subjects/SubjectRecycleBinPage.tsx` | `.bak-recycle` |

### Student module
| Kya | File | Undo |
|---|---|---|
| **Naya router**: Medical, Achievements, Disciplinary, Timeline, Identification, Custom fields, Academic Record, Bulk Old Entry, Bulk Export | `backend/modules/students/student-extra.routes.ts` (naya) | `.bak-export`, `.bak-medical` |
| Un routes ka mount | `backend/src/app.ts` | `.bak-secfix3` |
| Certificates routes mount (students/parents blocked) | `backend/src/app.ts` | `.bak-secfix4` |
| `/api/students/reports/...` mount (Promotion history) | `backend/src/app.ts` | `.bak-secfix5` |
| Admission Dashboard/List/Detail (sirf GET) | `backend/modules/admission/admission-view.routes.ts` (naya), `app.ts` | `.bak-secfix6` |
| Assign House dropdown 500 | `students/student-house.routes.ts` | `.bak-tester` |
| Promotion report 500 | `students/student-reports.controller.ts` | `.bak-tester2` |
| `/students/bulk-admission` page crash (adhoori import line) | `frontend/src/App.tsx` | `.bak-tester2` |
| Audit Log page crash | `frontend/pages/students/StudentAuditLog.tsx` | `.bak-tester2` |

### Tester (naya, ERP code nahi chhuta)
`backend/tests/student-tester/` + 3 scripts `test:student`, `test:student:static`, `test:student:pages` (`package.json`, undo `.bak-studenttester`). Config `config.local.json` Git me nahi jati.

## 3. Test checklist
1. Admin, teacher, student, parent se login.
2. Teacher deactivate karo, agli request fail ho.
3. School A se School B ki library book / student vaccination id par PUT/DELETE: "not found".
4. Teacher Reports page: cards me asli count, Print aur Excel.
5. Teacher Leave / Salary / Performance / Documents / Settings pages me data.
6. Teacher Portal se Apply Leave (leave types dropdown me aaye).
7. Subject Recycle Bin: jo subject use me hai uska Delete Permanently refuse ho, faltu wala hat jaye.
8. Student ke Medical, Achievements, Disciplinary, Timeline pages: ek entry jodo, dobara kholo.
9. Academic Record, Audit Log, Promotion → History, Assign House, Bulk Admission pages khulein.
10. Old Student Entry me 2 test students (live data hai, baad me hata dena).
11. Bulk Export: CSV / Excel / PDF teeno; teacher login se 403.
12. Certificates: Bonafide banao, history me dikhe; student login se 403.
13. Student list, dashboard, stats pehle jaisa khule.

## 4. Aapko khud karna hai
- Render par `JWT_SECRET` naya (32+ chars), `CORS_ORIGIN` = exact frontend URL, phir `CORS_STRICT=true`.
- Purani `.bak` files Git se hatao: `git ls-files | Select-String "\.bak"` → `git rm --cached`.
- In 2 bekaar files ka naam badlo (koi import nahi karta):
  `student-extended.routes.ts` → `.bak-unused`, `real-excel-import.routes.ts` → `.bak-unused`.
- `.bak-*` undo files tab tak mat hatao jab tak sab test na ho jaye.
- **Admin password `Admin@123` chat me likha gaya tha. Real users se pehle badlo.**
- Local backend live Atlas se juda hai: testing me koi record delete mat karo.

## 5. Abhi baaki / jaan-boojhkar chhoda
- Section ka Recycle Bin (delete → bin → permanent delete) abhi nahi bana.
- Admission Dashboard/List/Detail pages menu me nahi hain; unke naye routes use nahi hote. Chaho to hata do. Dashboard fail hone par nakli demo numbers dikhata hai.
- Teacher Communication page `/api/communication` ke naye module se mismatch, check nahi kiya.
- Bulk Export me City/State/Pincode/Guardian Email hamesha khali (DB me field nahi).
- Tester ke galat alarm: print "halka text" (dark theme), `ERR_ABORTED`, `/templates` (yn-udp service).
- Plan me baaki: C4 tests, H1 npm audit, H2 Redis, H4 pagination, H6 (Puppeteer backend me hai hi nahi), H7, M2 paid plan, M3 logging, M4 backups, M5 load test, L1–L5.
- Student data analysis (1488 students: duplicate, missing DOB/phone) ka nateeja abhi dekha nahi.
- Agle modules ke tester: Fees, Teacher, Exam.

## 6. Render
Purana backend `college-erp-backend` suspend karke dekho (pehle naye frontend ka API URL aur Razorpay webhook check). `yn-udp` ko mat chhedna.
