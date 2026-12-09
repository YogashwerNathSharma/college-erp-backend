# "Back dabate hi sab dobara chunna padta hai" — Module-wise Audit

Date: 9 Dec 2026 · Frontend ke 134 pages scan kiye (`frontend/src/pages`). Abhi kuch badla nahi gaya, ye sirf list hai.

## Problem ke 3 type
| Type | Kya hota hai | Fix |
|---|---|---|
| **A — List → Detail → Back** | List par class/section/search chuna, kisi item ko khola, Back aaye to filter khaali | Filter URL mein (`?classId=..&sectionId=..`), scroll position yaad |
| **B — Ek student ek baar** | Ek student ka kaam kiya, doosre ke liye phir se search/select | Page par ◀ Prev · Student dropdown · Next ▶ |
| **C — Working filter** | Class/section/date chuni, refresh ya doosre page se aane par reset | Filter URL mein |

## Safe rules (har page par)
1. Sirf frontend. Backend, API, database, permission kuch nahi badlega.
2. Filter **URL** mein rahega (browser storage nahi), isliye alag user ka filter nahi dikhega. `replace` mode, isliye Back button nahi bharega.
3. URL ki class/section us academic year mein na mile to chupchaap khaali filter.
4. Jahan data likha jaata hai (marks, attendance, fees), wahan Next/Prev se pehle **unsaved warning**.
5. Print/PDF mein Next/Prev bar nahi dikhega.
6. **Forms (Create/Edit, Admission, Promotion) ko chhua nahi jaayega.**
7. Ek page = ek commit. Gadbad ho to sirf wahi commit wapas.

---

## Priority list (module-wise)

### 1. Exams 🔴 (sabse zyada repeat)
| # | Page | Type | Kya karna | Risk |
|---|---|---|---|---|
| 1.1 | `exams/Results.tsx` | A | Section filter URL mein; Skills/Report Card se wapas aane par wahi section | Low |
| 1.2 | `exams/ReportCard.tsx` | B | Next/Prev student (usi exam + section ke andar) | Low (sirf dekhna) |
| 1.3 | `exams/LifeSkillsEntry.tsx` | B | Next/Prev pehle se hai; section filter URL mein yaad karna | Low |
| 1.4 | `exams/ExamList.tsx` | A | Class + Year filter URL mein (10 jagah se detail khulti hai) | Low |
| 1.5 | `exams/MarksEntry.tsx` | C | Section URL mein; section/page badalne se pehle **unsaved marks warning** | **Medium** |
| 1.6 | `exams/LifeSkillsBulkEntry.tsx` | C | Section filter URL mein + unsaved warning | Medium |
| 1.7 | `exams/AdmitCardPage.tsx` | B/C | Exam + Class URL mein | Low |
| 1.8 | `exams/ExamDashboard.tsx`, `ExamSchedule.tsx`, `GradeSettings.tsx`, `QuestionPaper.tsx`, `InvigilatorAssignment.tsx`, `SeatingArrangement.tsx` | C | Selected exam URL mein | Low |
| — | `ReportCardSelect.tsx`, `ExamReports.tsx`, `ExamSchedulePrint.tsx` | — | **Pehle se theek** (URL use karte hain) | — |
| — | `CreateEditExam.tsx`, `ReportCardSetup.tsx`, `SeatingArrangementPage.tsx` | — | Form/setup — **mat chhuo** | — |

### 2. Students 🔴
| # | Page | Type | Kya karna | Risk |
|---|---|---|---|---|
| 2.1 | `students/StudentsPage.tsx` | A | Class, section, search, page URL mein (8 jagah se detail khulti hai) | Low |
| 2.2 | `students/StudentProfilePage.tsx` | A+B | Year/class/section URL mein; Next/Prev student | Low |
| 2.3 | `students/StudentIdCard.tsx` | B/C | Class/section URL mein; Next/Prev student | Low |
| 2.4 | `students/AdmissionApproval.tsx`, `admission/AdmissionList.tsx` | A | Status/class/page filter URL mein | Low |
| 2.5 | `students/PrintStudents.tsx`, `StudentPrintEngine.tsx`, `StudentReportsPage.tsx`, `BulkCommunication.tsx`, `AssignHousePage.tsx` | C | Class/section URL mein | Low |
| 2.6 | `students/DuplicateManager.tsx`, `StudentSiblings.tsx` | A | Search yaad rakhna | Low |
| — | `StudentAuditLog`, `StudentCertificates`, `StudentCommunication`, `StudentTransfer` | — | Pehle se theek | — |
| — | `AdmissionForm`, `QuickAdmissionForm`, `NewAdmission`, `PromotionPage`, `OldStudentEntry`, `BulkAdmission` | — | Form/data likhne wale — **mat chhuo** | — |

### 3. Fees 🔴
| # | Page | Type | Kya karna | Risk |
|---|---|---|---|---|
| 3.1 | `fees/FeeCollectionPage.tsx` | B | Class/section yaad; collection ke baad **Next student** button | **Medium** (payment page) |
| 3.2 | `fees/StudentLedgerPage.tsx` | B | Search yaad + Next/Prev student | Low |
| 3.3 | `fees/DueFeesPage.tsx` | A | Search + khuli class yaad | Low |
| 3.4 | `fees/FeeReceiptsPage.tsx`, `FeeReportsPage.tsx` | C | Date/class/report filter URL mein | Low |
| 3.5 | `fees/FeeStructurePage.tsx`, `FeeReminderPage.tsx`, `FeeHeadPage.tsx`, `FeeDashboardPage.tsx` | C | Year/class filter URL mein | Low |
| — | `AssignFeeStructurePage.tsx` | — | Bulk assign — **mat chhuo** | — |

### 4. Attendance 🟠
| # | Page | Type | Kya karna | Risk |
|---|---|---|---|---|
| 4.1 | `AttendancePage/AttendancePage.tsx` | C | Year/class/section yaad + unsaved warning | Medium |
| 4.2 | `teacher-portal/MarkAttendancePage.tsx` | C | Class/date yaad + unsaved warning | Medium |
| 4.3 | `AttendancePage/AttendanceDashboard.tsx` | C | Year yaad | Low |
| — | `AttendanceReportPage.tsx` | — | Pehle se theek | — |

### 5. Teacher Portal 🟠
| # | Page | Type | Kya karna | Risk |
|---|---|---|---|---|
| 5.1 | `teacher-portal/MyStudentsPage.tsx` | A | Class + search yaad | Low |
| 5.2 | `teacher-portal/ClassTeacherSkills.tsx`, `TeacherSkillsPage.tsx` | B | Next/Prev student | Low |
| 5.3 | `teacher-portal/MarksEntryPage.tsx`, `HomeworkPage.tsx`, `TeacherChapterTestPage.tsx` | C | Class/exam yaad | Low |
| 5.4 | `teachers/TeacherPortal.tsx` (purana) | C | Class/date yaad | Low |

### 6. Teachers / HR 🟡
| # | Page | Type | Kya karna | Risk |
|---|---|---|---|---|
| 6.1 | `teachers/Teachers.tsx` → `TeacherProfile.tsx` | A | Search + page URL mein | Low |
| 6.2 | `teachers/TeacherSalary.tsx`, `TeacherAttendance.tsx`, `TeacherPerformance.tsx`, `TeacherTimetable.tsx` | B/C | Teacher/month yaad + Next/Prev teacher | Low |
| 6.3 | `teachers/TeacherReports.tsx`, `TeacherIdCard.tsx` | C | Filter yaad | Low |
| 6.4 | `hr/StaffList.tsx`, `StaffAttendance.tsx`, `Payroll.tsx` | A/C | Search/department/month yaad | Low |
| — | `AddEditTeacher.tsx`, `AssignSubjectToTeacher.tsx` | — | Form — **mat chhuo** | — |

### 7. Timetable / Academic 🟡
| # | Page | Kya karna | Risk |
|---|---|---|---|
| 7.1 | `timeTable/TimetablePage.tsx` | Class/section yaad | Low |
| 7.2 | `classes/ClassesPage.tsx`, `Sections/SectionsPage.tsx`, `Subjects/SubjectsPage.tsx` | Year/class/search filter yaad | Low |

### 8. Certificates / Reports 🟡
| # | Page | Kya karna | Risk |
|---|---|---|---|
| 8.1 | `certificates/TCGenerate.tsx`, `CharacterCert.tsx`, `MigrationCert.tsx` | Search result yaad + Next student | Low |
| 8.2 | `reports/CertificateGenerator.tsx`, `ReportsDashboard.tsx` | Class/section/filter yaad | Low |

### 9. Baaki modules 🟢 (kam zaroori)
| Module | Pages | Kya karna |
|---|---|---|
| Communication | `SMSSend`, `WhatsAppSend` | Class/section yaad |
| Hostel | `RoomAllocation`, `HostelFees` | Hostel/search yaad |
| Inventory | `AssetList`, `AssetIssue`, `StockManage` | Search/filter yaad |
| Principal Portal | `PrincipalPortal.tsx` | Tab + class/section/exam yaad |
| Parent Portal | `ParentResultsPage`, `ParentAttendancePage` | Child/exam yaad |
| Settings | `TenantAdminSettings` (User Mgmt), `RolesPermissions` | Search/role filter yaad |
| Workflow / Helpdesk / Audit / Backup / Queue / Scheduler | — | Filter + page yaad |

### Chhua nahi jaayega
Dashboards (sirf charts), Super Admin pages, Form Builder, Subscription, sab Create/Edit forms, Promotion, Bulk Admission.

---

## Order of work
| Step | Kaam | Pages |
|---|---|---|
| 0 | Common helper banana (`useUrlFilters` hook + `StudentNavBar` component). Kisi page ko nahi chhoota | 2 nayi files |
| 1 | Exams | 1.1 → 1.8 |
| 2 | Students | 2.1 → 2.6 |
| 3 | Fees | 3.1 → 3.5 |
| 4 | Attendance | 4.1 → 4.3 |
| 5 | Teacher Portal | 5.1 → 5.4 |
| 6 | Teachers / HR | 6.1 → 6.4 |
| 7 | Timetable / Academic | 7.1 → 7.2 |
| 8 | Certificates / Reports | 8.1 → 8.2 |
| 9 | Baaki modules | — |

Har step ke baad: test → commit → agla step.

## Har page ka test (same 4 check)
1. Filter chuno → koi item kholo → **Back** → filter wahi ho.
2. Page **refresh** karo → filter wahi ho.
3. **Academic year badlo** → filter reset ho, error na aaye.
4. Data likhne wale page par bina save kiye Next/section badlo → **warning aaye**.

---

## Progress (9 Dec 2026)
| Step | Status | Notes |
|---|---|---|
| 0 | ✅ Done | `hooks/useUrlFilters.ts` (useUrlFilters, useDropInvalidFilter, useResetOnAcademicYearChange, useSmartBack, confirmDiscard, useBeforeUnloadWarning) + `components/common/StudentNavBar.tsx` |
| 1 | ✅ Code done — **test + commit pending** | 1.1 Results · 1.2 ReportCard · 1.3 LifeSkillsEntry · 1.4 ExamList · 1.5 MarksEntry · 1.6 LifeSkillsBulkEntry · 1.7 AdmitCard · 1.8 ExamDashboard, ExamSchedule, GradeSettings, QuestionPaper, InvigilatorAssignment, SeatingArrangement |
| 2 | ✅ Code done — **test + commit pending** | 2.1 StudentsPage · 2.2 StudentProfilePage · 2.3 StudentIdCard · 2.4 AdmissionApproval, AdmissionList · 2.5 PrintStudents, StudentPrintEngine, StudentReportsPage, BulkCommunication, AssignHousePage · 2.6 DuplicateManager |
| 3 | ✅ Code done — **test + commit pending** | 3.1 FeeCollection · 3.2 StudentLedger · 3.3 DueFees · 3.4 FeeReceipts, FeeReports · 3.5 FeeStructure, FeeReminder, FeeHead, FeeDashboard |
| 4 | ✅ Code done — **test + commit pending** | 4.1 AttendancePage · 4.2 MarkAttendancePage (teacher) · 4.3 AttendanceDashboard |
| 5 | ✅ Code done — **test + commit pending** | 5.1 MyStudents · 5.2 TeacherSkillsPage + ClassTeacherSkills · 5.3 MarksEntryPage, HomeworkPage, TeacherChapterTestPage · 5.4 TeacherPortal (old) |
| 6 | ✅ Code done — **test + commit pending** | 6.1 Teachers, TeacherProfile · 6.2 TeacherSalary, TeacherAttendance, TeacherPerformance, TeacherTimetable · 6.3 TeacherReports, TeacherIdCard · 6.4 StaffList, StaffAttendance, Payroll |
| 7–9 | ⏳ Pending | |

Extra fixes found in Step 1:
- Back buttons were hard-coded (`navigate("/exams")`) → now `useSmartBack` (real browser Back, fallback path if opened directly).
- LifeSkillsEntry Next/Prev used to push history (Back walked through every student) → now `replace`.
- QuestionPaper / Invigilators / Seating were opened with `/:id` from ExamList but ignored it → now pre-select that exam.
- MarksEntry / LifeSkillsBulk: switching section does NOT lose data (save covers whole class), so the unsaved warning is on Back / refresh / tab close.

Extra fixes found in Step 2:
- StudentsPage: page number used to reset to 1 on every load → only resets when a filter actually changes. Page, sort, view (table/card) also kept.
- StudentProfilePage: always jumped to the first class/section → now restores from URL; Next/Prev over the same class+section (both from list and from dropdown mode).
- StudentIdCard: Students list "ID Card" link sent `?studentId=` but page ignored it → now opens that student; Next/Prev added.
- AssignHousePage: unsaved-house warning on section change / refresh (uses its own `houseSection` key so the host page's URL is not disturbed).
- DuplicateManager: Back from a student re-runs the last scan/check automatically.
- StudentSiblings: skipped — its search is inside the Add-Sibling form modal (rule 6).
- Hook fix: choosing "All" on a filter whose default is not empty (e.g. status default "active") now stays "All" instead of snapping back.

Extra notes for Step 3:
- FeeCollection: payment logic NOT changed. Only class/section + open student (`?enr=`) in URL and a Prev/Next bar (shown after "Search by class"). Dashboard's `?student=` link still works.
- StudentLedger / FeeReports: class change used to wipe the section on page load → only on a real change now.
- AssignFeeStructurePage not touched (rule: bulk assign).

Extra notes for Step 4:
- AttendancePage: after refresh/Back the register reloads automatically (same class/section/date). Changing year/class/section/date with unsaved marks asks first; Cancel keeps everything.
- MarkAttendancePage: class is the teacher's own section (auto) — only date kept in URL + unsaved warning.

Extra notes for Step 5:
- ClassTeacherSkills (shared by teacher "Enter Skill" + admin LifeSkillsEntry): now tracks unsaved changes (`onDirtyChange` prop) → Prev/Next on both pages warns; refresh/tab close warns.
- TeacherSkillsPage: student kept in URL + Prev/Next bar (before: pick student from dropdown every time).
- Teacher MyStudents / MarksEntry: class is the teacher's own section (auto) — only search / exam kept.
- Old TeacherPortal: open tab + each tab's filters kept with prefixed URL keys (attClass, mkExam, srQ …) so tabs don't clash.

Extra notes for Step 6:
- Teacher Salary / Attendance / Performance / Timetable: teacher (+ month/year/date) in URL and ◀ Prev Teacher / Next ▶ bar.
- TeacherTimetable: unsaved cell changes → warning before switching teacher (dropdown or Next/Prev) and on refresh.
- TeacherProfile Back → returns to Teachers list with same search/page.
