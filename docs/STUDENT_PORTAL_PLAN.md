# Student Portal — Mobile-Friendly Feature Plan

> Banaya gaya: 2026-12-06 | Model: Teacher Portal jaisa (`frontend/src/pages/teacher-portal/TeacherMobileHome.tsx` + role-based routes) | Target: Student ke liye mobile-first portal, sirf zaroori cheezein dikhani hain, extra kuch nahi.

---

## 0. Goal (ek line me)

Teacher Portal jaisa hi ek clean, mobile-friendly **Student Portal** banana — jisme student ko sirf woh dikhe jo use chahiye: profile, report card, fees, complaints (teacher ↔ parent), applications (leave jaisa, class-teacher approve/reject kare), aur chapter-test details (teacher upload kare, student+parent dekhein).

---

## 1. Current Status — Kya Already Hai (verified by code, 2026-12-06)

### 1.1 Backend — already working (`/api/student-portal/*`)
| Route | Status |
| --- | --- |
| `GET /me` (profile) | ✅ Hai |
| `GET /dashboard` | ✅ Hai |
| `GET /timetable` | ✅ Hai |
| `GET /attendance/summary`, `/attendance/detail` | ✅ Hai |
| `GET /fees/summary`, `/fees/details` | ✅ Hai (kitna jama, kitna baaki — dono) |
| `GET /exams` | ✅ Hai |
| `GET /marks` | ✅ Hai (report-card ke liye base data) |
| `GET /subjects` | ✅ Hai |
| `GET /library` | ✅ Hai |

### 1.2 Frontend — already working
- `pages/students/StudentDashboard.tsx` — poora **desktop sidebar layout** hai (profile, subjects, timetable, attendance, exams, marks, fees, library sab tabs me). **Mobile-friendly NAHI hai** — sidebar + wide layout, Teacher Portal jaisa card-grid nahi.
- Teacher Portal ka reference: `pages/teacher-portal/TeacherMobileHome.tsx` — single-screen, 2-column icon-card grid, permission-based card visibility (`anyOf` keys), header me "Welcome {name}" + Logout, class-teacher banner jab applicable ho. **Yahi pattern student portal ke liye copy karna hai.**

### 1.3 Bilkul naya banana hai (database me kahin nahi hai — verified, 0 matches)
| Feature | Kya chahiye |
| --- | --- |
| **Complaint system** (parent→teacher AND teacher→parent, dono taraf) | Naya Prisma model + 2 API endpoints (raise + view) + donon portal (student/parent-side aur teacher-side) me UI |
| **Student Application** (leave jaisa — student/parent bheje, class teacher approve/reject kare) | Naya Prisma model (Teacher ka apna `Leave` model hai, par student ke liye nahi) + submit API + teacher-side approve/reject screen + student-side status view |
| **Chapter Test** (teacher upload kare marks/detail, student+parent dekhein) | Naya Prisma model (`Exam`/`MarksEntry` chapter-test ke liye use nahi ho sakte — woh poore Exam cycle ke liye hain, chapter test chhota/ad-hoc hai) + teacher upload UI + student/parent view |

### 1.4 Already hai par wire/polish chahiye
- **Report Card view (student side)** — marks API hai, par ek dedicated "my report card" UI student portal me nahi hai abhi (sirf raw marks tabs hain).
- Fees UI already hai, bas mobile-card style me dikhana hai.

---

## 2. Scope — Kya Dikhana Hai (aur kya NAHI)

Student Portal (mobile) me **sirf yeh cards/sections** honge:

1. **My Profile** — basic info, class/section, roll no., parents' naam/phone (read-only)
2. **Report Card** — exam-wise marks, grade, percentage, rank (jo already backend me resolve hota hai)
3. **Fees** — total fee, kitna jama hua, kitna baaki hai (summary + installment-wise breakdown)
4. **Complaints**
   - Parent → Teacher: parent/student koi complaint file kare, class teacher ko dikhe
   - Teacher → Parent: class teacher koi complaint/note bheje, student portal pe parent ko dikhe
5. **Applications** (leave/permission jaisa) — student/parent apply kare, class teacher approve/reject kare, status wapas dikhe
6. **Chapter Test** — teacher jo bhi chapter-test ka result/detail upload kare, wahi yahan dikhe

**Extra kuch nahi** — attendance %, timetable, library, subjects list waise bhi already backend me hain lekin agar user ne explicitly mention nahi kiya to **in-scope list ko chhota rakhna hai** jaisa instruction tha: "jo cheeze dikhne chahiye wo show ho extra kuch nahi".

> ⚠️ Confirm karna: Attendance %, Timetable, Subjects, Library — yeh 4 already backend me ready hain. User ne inko explicitly mention nahi kiya naye request me. Dikhayein ya hide karein — yeh decide karna hai implementation se pehle.

---

## 3. New Data Models Needed (Prisma)

### 3.1 `Complaint`
```prisma
model Complaint {
  id          String   @id @default(auto()) @map("_id") @db.ObjectId
  tenantId    String   @db.ObjectId
  studentId   String   @db.ObjectId        // kis student ke against/related
  raisedBy    String                        // "PARENT" | "TEACHER"
  raisedById  String   @db.ObjectId         // parent userId ya teacher Id
  classTeacherId String? @db.ObjectId       // jisko route hua (resolve from student's section)
  title       String
  description String
  status      String   @default("OPEN")    // OPEN | IN_PROGRESS | RESOLVED | CLOSED
  response    String?                       // doosri party ka reply (optional)
  academicYearId String @db.ObjectId
  isDeleted   Boolean  @default(false)
  createdAt   DateTime @default(now())
  updatedAt   DateTime @updatedAt
}
```

### 3.2 `StudentApplication`
```prisma
model StudentApplication {
  id            String   @id @default(auto()) @map("_id") @db.ObjectId
  tenantId      String   @db.ObjectId
  studentId     String   @db.ObjectId
  classTeacherId String  @db.ObjectId       // resolve from student's section's classTeacherId
  type          String                      // "LEAVE" | "OTHER" (extendable)
  reason        String
  fromDate      DateTime?
  toDate        DateTime?
  attachmentUrl String?
  status        String   @default("PENDING") // PENDING | APPROVED | REJECTED
  reviewedBy    String?  @db.ObjectId
  reviewNote    String?
  academicYearId String  @db.ObjectId
  isDeleted     Boolean  @default(false)
  createdAt     DateTime @default(now())
  updatedAt     DateTime @updatedAt
}
```

### 3.3 `ChapterTest`
```prisma
model ChapterTest {
  id          String   @id @default(auto()) @map("_id") @db.ObjectId
  tenantId    String   @db.ObjectId
  studentId   String   @db.ObjectId
  subjectId   String   @db.ObjectId
  classId     String   @db.ObjectId
  chapterName String
  testDate    DateTime
  marksObtained Float
  maxMarks    Float
  remarks     String?
  uploadedBy  String   @db.ObjectId         // teacherId
  academicYearId String @db.ObjectId
  isDeleted   Boolean  @default(false)
  createdAt   DateTime @default(now())
  updatedAt   DateTime @updatedAt
}
```

> Note: Exact field names/relations schema review ke time refine honge — yeh starting draft hai.

---

## 4. Backend API Plan

| Module | Endpoint | Method | Kaun use kare |
| --- | --- | --- | --- |
| Complaint | `/api/student-portal/complaints` | GET, POST | Student/Parent — apni list dekhe, nayi file kare |
| Complaint | `/api/teacher/complaints` | GET, POST, PUT `:id` | Teacher — apne students ki complaints dekhe, reply/resolve kare, khud complaint bheje |
| Application | `/api/student-portal/applications` | GET, POST | Student/Parent — apply kare, status dekhe |
| Application | `/api/teacher/applications` | GET, PUT `:id/approve`, PUT `:id/reject` | Class teacher — pending applications dekhe, approve/reject kare |
| Chapter Test | `/api/teacher/chapter-tests` | POST, PUT, DELETE | Teacher — upload/edit/delete kare |
| Chapter Test | `/api/student-portal/chapter-tests` | GET | Student/Parent — apne chapter-test results dekhe |
| Report Card | `/api/student-portal/report-card` | GET | Student — already resolve-able data se dedicated clean response banana |

---

## 5. Frontend Plan

### 5.1 Naya Mobile Student Home (Teacher Portal pattern copy)
- File: `frontend/src/pages/students/StudentMobileHome.tsx` (naya)
- Layout: `TeacherMobileHome.tsx` jaisa hi — header (welcome + logout), 2-column icon card grid
- Cards: My Profile, Report Card, Fees, Complaints, Applications, Chapter Test
- Responsive detection: mobile par yeh home dikhe, desktop par existing `StudentDashboard.tsx` sidebar wala hi chale (jaisa Teacher Portal me bhi do alag layouts hain)

### 5.2 Naye Pages (ek-ek card ke liye)
- `StudentComplaintsPage.tsx` — list + "Raise Complaint" form + teacher-se-aayi complaints
- `StudentApplicationsPage.tsx` — list + "New Application" form + status badges
- `StudentChapterTestPage.tsx` — list view (read-only for student)
- `StudentReportCardPage.tsx` — exam-wise marks/grade clean view
- `StudentFeesPage.tsx` (student-side) — summary card + installment breakdown

### 5.3 Teacher-side additions (class teacher ke liye)
- Teacher Portal me naya card: "Student Complaints" (dekho + reply/resolve)
- Teacher Portal me naya card: "Applications" (pending list + approve/reject buttons)
- Teacher Portal me "Chapter Test" upload form (existing `HomeworkPage.tsx` jaisa pattern)

---

## 6. Build Order (Phases) — Risk Kam Rakhne Ke Liye

| Phase | Kya | Estimate |
| --- | --- | --- |
| **Phase 1** | Mobile-friendly home + existing data (profile, report card, fees) wire karna | 2-3 ghante |
| **Phase 2** | Complaint system (model + both-direction API + both-side UI) | 3-4 ghante |
| **Phase 3** | Student Application (leave-jaisa, approve/reject flow) | 2-3 ghante |
| **Phase 4** | Chapter Test (upload + view) | 2-3 ghante |
| **Total** | | **~10-13 ghante** |

Har phase independently test hoga pichle ko todne se pehle.

---

## 7. Open Questions (implementation shuru karne se pehle confirm karna)

1. **Attendance %, Timetable, Subjects, Library** — mobile home me dikhayein ya nahi? (Already backend-ready, par naye request me mention nahi hue.)
2. **Complaint** — kya ek complaint sirf ek class-teacher ko jaaye (student ki current section ke class-teacher), ya admin ko bhi copy jaaye?
3. **Application types** — sirf "Leave" chahiye, ya future me doosre types (jaise "Fee concession request", "Document request") bhi add karne hain abhi se generic banana chahiye?
4. **Chapter Test** — kya yeh Exams module se bilkul alag rakhna hai (jaisa upar socha), ya Exam module ka hi ek "type: CHAPTER_TEST" variant banana better hoga (reuse zyada, lekin existing Exam-flow ke saath coupling badhegi)?
5. **Parent login** — kya Parent ka apna separate login hai jisse woh teacher ki complaint dekhe, ya Student hi login karke parent-wale sections bhi dekhega (same account)?

---

## 8. Git Workflow (reference, jaisa currently follow ho raha hai)

```bash
git status
git add -A
git commit -m "feat(student-portal): mobile home, complaints, applications, chapter-test"
git push origin eslint-flow-guard
git checkout main
git pull origin main
git merge eslint-flow-guard
git push origin main
git checkout eslint-flow-guard
```
