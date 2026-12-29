# Institution Type Matrix — Coaching / School / College / University

> Phase T0 (Multi-Tenant Multi-SaaS plan — see `College ERP Roadmap.md` Section 7).
> Maqsad: `tenant.type` ke 4 values ke liye — kaunse modules default ON hon, aur
> kaunsi terminology dikhe — ye decide karna, **code likhne se pehle**.
> School row = **aaj jo chal raha hai, wahi** (baseline, koi change nahi).

---

## 1. Module Matrix (28 ERP modules, `backend/scripts/seed-erp-modules.js` se)

Legend: ✅ default ON · ➖ optional (Super Admin manually ON kar sake) · ❌ default OFF (hide via existing module-gating)

| Category | Module (slug) | School (baseline) | Coaching | College | University |
|---|---|:---:|:---:|:---:|:---:|
| Core | dashboard | ✅ | ✅ | ✅ | ✅ |
| Core | settings | ✅ | ✅ | ✅ | ✅ |
| Core | master-data | ✅ | ✅ | ✅ | ✅ |
| Core | notifications | ✅ | ✅ | ✅ | ✅ |
| Academic | students | ✅ | ✅ | ✅ | ✅ |
| Academic | teachers | ✅ | ✅ (Faculty label) | ✅ | ✅ |
| Academic | attendance | ✅ | ✅ | ✅ | ✅ |
| Academic | exams | ✅ | ✅ (Tests label) | ✅ | ✅ |
| Academic | timetable | ✅ | ✅ (Batch schedule) | ✅ | ✅ |
| Finance | fees | ✅ | ✅ | ✅ | ✅ |
| Operations | transport | ✅ | ❌ | ✅ | ✅ |
| Operations | library | ✅ | ➖ | ✅ | ✅ |
| Operations | hostel | ✅ | ❌ | ✅ | ✅ |
| Operations | inventory | ✅ | ➖ | ✅ | ✅ |
| Operations | gate-pass | ✅ | ➖ | ✅ | ✅ |
| HR | hr | ✅ | ➖ (small faculty count) | ✅ | ✅ |
| Communication | communication | ✅ | ✅ | ✅ | ✅ |
| Communication | events | ✅ | ➖ | ✅ | ✅ |
| Documents | certificates | ✅ | ➖ (completion cert only) | ✅ | ✅ |
| Documents | file-manager | ✅ | ✅ | ✅ | ✅ |
| Documents | id-cards | ✅ | ✅ | ✅ | ✅ |
| Tools | workflow | ✅ | ➖ | ✅ | ✅ |
| Tools | form-builder | ✅ | ✅ (admission/enquiry forms) | ✅ | ✅ |
| Tools | report-builder | ✅ | ✅ | ✅ | ✅ |
| Tools | import-export | ✅ | ✅ | ✅ | ✅ |
| Tools | scheduler | ✅ | ➖ | ✅ | ✅ |
| Design | template-designer | ✅ | ➖ | ✅ | ✅ |
| Design | dashboard-builder | ✅ | ➖ | ✅ | ✅ |
| Support | helpdesk | ✅ | ✅ | ✅ | ✅ |

**Note:** College aur University ka module-set practically School jaisa hi hai
(dono full residential/academic institutions hain) — farq sirf **terminology**
aur **academic-structure depth** mein hai (neeche Section 2), module list mein nahi.
Coaching sabse halka hai — koi hostel/transport/class-promotion nahi.

---

## 2. Terminology Mapping (Academic Structure)

| Concept (School word, DB field) | School | Coaching | College | University |
|---|---|---|---|---|
| Class | Class | Batch | Semester / Year | Semester / Year |
| Section | Section | — (not used) | Division / Branch | Division / Branch |
| Subject | Subject | Course/Topic | Course | Course |
| Student | Student | Learner / Student | Student | Student |
| Admission | Admission | Enrollment | Admission | Admission |
| Academic Year | Academic Year | Session / Batch-Cycle | Academic Year | Academic Year |
| Class Teacher | Class Teacher | Batch Mentor | — / Mentor | — / Mentor |
| Promotion (next class) | Yes (auto-promote) | No (batches don't "promote") | Yes (semester progression) | Yes (semester progression) |
| Extra for the type | — | — | Department (optional, 1 level) | Department / Faculty (1-2 levels) |

**Implementation note (Phase T3):** `Class` + `Section` Prisma models ko
badalna NAHI hai. Inhi tables ke upar ek "label adapter" lagana hai jo
`tenant.type` dekh ke UI mein sahi naam dikhaye. University ko ek extra
`Department`/`Faculty` grouping chahiye hoga — wo naya, optional, additive
table hoga (School/Coaching/College isko ignore kar sakte hain).

---

## 3. School Baseline (freeze — iske against hi diff measure karna)

- **Modules:** upar table ka "School" column — sab 28 modules ✅ (Super Admin
  manually jo bhi tenant ko assign karega, usi se override hota hai — ye sirf
  *default suggestion* hai jab `type=school` ho).
- **Terminology:** Class / Section / Subject / Student / Admission / Academic
  Year / Class Teacher — jo aaj code mein hardcoded hai, wahi.
- **Setup flow:** aaj koi dedicated wizard nahi hai — Super Admin
  `CreateTenant.tsx` se tenant banata hai (`type=school`), phir
  `tenant-modules` se modules assign karta hai. **Ye exact path kabhi nahi
  badalna.**

---

## 4. Agla kadam (T1)

1. Prisma model `InstitutionTypeModuleTemplate` (`type`, `moduleSlugs[]`) — 4
   rows seed karo, is matrix ke ✅ columns se (➖ wale shamil nahi, baad mein
   Super Admin manually ON kar sakta hai).
2. Tenant-creation path: agar koi manual module list na di jaaye, to
   `tenant.type` ke template se auto-assign — **sirf naye tenant par**, purane
   kisi tenant (School included) ko kabhi retroactively touch mat karo.
3. `getInstitutionTerminology(type)` helper — Section 2 ki table ko hi JSON
   config bana do, frontend ko tenant-config API ke through bhejo.

*(Full phase-wise roadmap: `College ERP Roadmap.md` → Section 7)*
