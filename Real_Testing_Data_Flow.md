# Real Testing Ke Liye Data Insert Flow (3-4 din)

Super Admin aur platform data (plans, modules, super admin user) NAHI hatana. Baaki sab hata sakte ho.

## Step 0: Clean karne se pehle
1. Atlas me snapshot lo (Cluster -> Backup -> Take Snapshot).
2. Razorpay: test ke liye `rzp_test_` key lagao, `rzp_live_` nahi.
3. SMS / WhatsApp / Email: test data me asli phone aur email mat daalo.
4. Cleanup script pehle dry-run (sirf ginti), phir delete.

## Insert ka sahi order (upar wala pehle, neeche wala baad me)

| # | Kya daalna hai | Kyun is order me |
|---|---|---|
| 1 | School / Tenant, Admin login, Subscription, Modules | Baaki sab isi se judta hai |
| 2 | School settings, logo, signature, grading | Print, report card, ID card isi par depend |
| 3 | Academic Year (current ko "current" mark karo) | Class, student, fees sab year se bandhe hain |
| 4 | Masters: Department, Designation, Leave Type, Fee Heads, Category, House | Teacher aur fees banate waqt dropdown me chahiye |
| 5 | Classes, phir Sections | Section class ke andar aata hai |
| 6 | Subjects (har class ke liye) | Subject class + year se bandha hai |
| 7 | Fee Structure (har class ka) | Student ko fee isi se assign hoti hai |
| 8 | Teachers (login ban jata hai), phir Subject / Class assign, Class Teacher | Teacher ke bina timetable nahi banta |
| 9 | Timetable | Teacher, subject, class teeno chahiye |
| 10 | Students + Enrollment (class, section, roll no.) | Pehle 5-10 students se test, phir bulk import |
| 11 | Student login / Parent login | Student ban jane ke baad |
| 12 | Transport (route, stop, vehicle) phir assignment | Fee sync tab hota hai |
| 13 | Library (category, books, members), Hostel | Optional modules |
| 14 | Exams -> Exam subjects -> Marks | Subjects aur students pehle se hone chahiye |

## Real users ko problem na ho, isliye
- **Pehle 5-10 students aur 2 teachers** daal kar poora flow chalao: admission -> fee collect -> attendance -> marks -> report card -> print. Phir bulk import.
- **Bulk import** pehle chhoti file (10 rows) se test karo.
- **Ek hi baar me sab users ko login mat do.** Pehle admin + 2 teacher, phir baaki.
- **Passwords:** pehla login (isFirstLogin) wala password change flow ek baar khud test karo.
- **Fees:** test payment ek rupaye se, Razorpay test key ke saath.
- **Print:** receipt, ID card aur report card ek-ek print karke dekho.
- **Mobile:** admin aur teacher ka login phone par bhi chalao.

## Real testing shuru karne se pehle (checklist)
- [ ] `npx tsc --noEmit` backend aur frontend dono saaf
- [ ] Render par `JWT_SECRET` naya (32+ chars)
- [ ] `CORS_ORIGIN` = exact frontend URL, phir `CORS_STRICT=true`
- [ ] Purana backend suspend karke dekha
- [ ] Atlas backup ON
- [ ] Render paid plan ya UptimeRobot (free plan sleep karta hai)
- [ ] Super admin login chalta hai (cleanup ke baad turant check)
