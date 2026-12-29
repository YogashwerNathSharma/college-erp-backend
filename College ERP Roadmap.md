
- [x] **(11:16–11:20 PM) "Bade cards ke header mein sidebar jaisa color aa sakta hai?" → "accha laga, thoda halka karo, har design (tile/kpi/panel) mein":**
  - **Feedback ke baad update:** color `--sidebar-gradient` (dark navy body) se `--sidebar-active-bg` (sidebar ka active-menu-item wala **lighter/bright accent**, jo har theme mein pehle se halka hota hai) par switch kiya. Ab **Quick-action tiles par bhi** wahi lighter header-band treatment lagti hai, sirf KPI cards par nahi.
  - Naya **"Sidebar Header Cards"** style — KPI card ki top row (icon+label+link) ab `var(--sidebar-gradient)` (jo bhi sidebar color aapne Theme mein chuna hai, wahi) se rangi hui ek header-band ban jaati hai, text white ho jaata hai contrast ke liye, icon chip ko white ring milta hai. Panel headers bhi isi treatment ke saath.
  - Jo bhi sidebar color chunoge (Settings → Theme), card headers automatically wahi color le lenge — hardcoded nahi hai.

- [x] **(11:10 PM) "Not good, sab kuch Teacher Portal jaisa dikhna chahiye, mobile view jaisa, kam se kam 2 theme":**
  - `TeacherDashboardPage.tsx` padha — asli "stylish" look uska **icon-only menu grid** hai (`MENU_ICONS`/`.tp-icon`: w-16 h-16 rounded-2xl gradient badge, ring-1 ring-white/30, koi card-border nahi, label neeche center mein, hover par lift+scale) — ye Admin ke bordered-card tiles se bilkul alag paradigm hai.
  - **"Teacher Icon Grid"** — exact copy: tile ka border/background/shadow hata diya, andar ka flex column + center force kiya (mobile samet HAR screen size par), icon chip 56px tak bada kiya + ring-effect + hover lift/scale, hint-line hide kar di (sirf label dikhta hai, jaisa Teacher Portal mein hai).
  - **"Teacher Soft Cards"** — Teacher Portal ke StatTile/class-teacher-banner jaisa softer look: zyada rounded corners (rounded-2xl), halka shadow, ring-effect wale icon chips.
  - Dono turant saare migrated dashboards par available hain (Settings → Desktop Style).

- [x] **(11:05 PM) "Style change to ho raha hai, par zyada farak nahi" + "Teacher portal ka style padh ke ek naya theme banao":**
  - Pehle bug fix: "Aurora Glow"/"Analytics Pro" mein `background: white !important` tha jo tiles/KPI ka tone-color hi mita deta tha (purane 20 styles mein bhi yahi hai) — hata diya, ab sirf shadow/border add hota hai, color wahi rehta hai.
  - `TeacherLayout.tsx`/`StaffWorkspaceLayout.tsx` ki `THEMES` list padhi (Teacher Portal file khud chhuaa nahi) — default "Aurora" = indigo #6366f1 → violet #8b5cf6, `index.css` mein `--tp-da`/`--tp-db` CSS vars ke through active-nav-item aur primary buttons par gradient laga hua hai.
  - Naya **"Teacher Aurora"** Desktop Style add kiya — same indigo-violet gradient border-bottom + glow, Settings → Desktop Style ya navbar palette icon se select karo.

- [x] **(10:45 PM) User ne bola "simple hai, attractive nahi" — KPI cards mein icons add kiye:**
  - `TodayDashboard.tsx` (Main Dashboard) ke saare 16 KPI entries (Fee, Overdue, Attendance, Students, Cash, Teachers, Leaves, Admissions, Birthdays, etc.) ko ab ek colorful icon-chip milta hai (jaisa tile buttons mein pehle se tha) — screenshot jaisा look.
  - `DashboardKit.tsx` ke `DashKpiCard` ko bhi optional `icon` prop diya (future mein baaki dashboards isko aasaani se use kar sakein).


## 8. Theme Unification — Admin / Super Admin (Desktop + Mobile)

**Goal (user ne 26 Dec 2026 ko maanga):** Admin aur Super Admin panel (mobile + desktop dono) ke liye EK centralized theme system, jisse single click se poora look (sidebar colors + dashboard card style) ek saath badal jaaye. **Student, Teacher, Principal, Transport Manager portals ko bilkul na chhedo** — unka mobile view jo abhi perfect chal raha hai, waisa hi rahe. Founder: desktop par naya centralized system use kare, mobile par purana hi (abhi tak nahi kiya — neeche dekho).

### 8.1 Audit ka nichod

Code mein **5 alag-alag, ek-dusre se bekhabar theme/style systems** mile:

| # | System | Storage | Kis par asar |
|---|---|---|---|
| 1 | `ThemeContext` (`erpThemeId`) | localStorage | Admin/Super-Admin/Principal ka shared Sidebar+TopNavbar — sidebar gradient, primary color, dark mode |
| 2 | Desktop Style (`todayDash:styleId`) | localStorage + DB | Sirf Admin Dashboard ke quick-action cards (3D/glossy/etc.) — same shared layout |
| 3 | Super Admin "Theme Management" (`/api/super-admin/themes/*`) | DB (poora ThemeConfig) | **Orphaned lagta hai** — kahin live render hote hue nahi paaya, abhi untouched chhoda |
| 4 | Portal Theme (`teacherPortalTheme`, "aurora" etc.) | localStorage + DB (`/api/auth/menu-theme`) | Teacher / Staff-Workspace (Transport Manager, Driver, Hostel Warden, **Founder bhi isi mein hai abhi**) / Principal-ke-kuch-hisse |
| 5 | Student Theme Picker | Same `/api/auth/menu-theme`, student-specific presets | Sirf Student portal |

**Important finding:** `Sidebar.tsx` + `TopNavbar.tsx` (system #1+#2 ka ghar) already **Admin, Super Admin, AUR Principal** teeno shared karte hain (Principal ka portal config `layout: "admin"` hai) — ye sharing naya nahi hai, pehle se hai. Isliye system #1/#2 ko behtar banane se Principal automatically wahi (already-shared) behavior paata hai jo aaj bhi paata hai — koi NAYI cheez Principal ko touch nahi karti.

**Doosra important finding:** Dash-Style → Sidebar-theme sync pehle se tha (`DASH_STYLE_TO_SIDEBAR_THEME` mapping, navbar palette icon aur Settings→Desktop Style dono mein) — lekin **Sidebar-theme → Dash-Style sync missing tha** (one-way only). Isi wajah se "Settings → Theme" (sidebar) se badalne par dashboard cards sync nahi hote the — yahi asli gap tha "single click poora look" na hone ka.

### 8.2 Jo abhi kiya (26 Dec, 9:25 PM) — zero naya risk, sirf existing shared system ko behtar kiya

- [x] Naya shared file `frontend/src/utils/unifiedAdminTheme.ts` — EK jagah jo dono directions (sidebar↔dash-style) ko exact, consistent tareeke se sync karti hai. Pehle teeno jagah (navbar icon, Settings→Theme, Settings→Desktop Style) apna-apna inline copy rakhte the — ab sab isi EK file ko call karte hain.
- [x] `ThemePage.tsx` (Settings → Theme) — ab sidebar-theme chunne par dashboard card-style bhi saath mein apply hota hai (missing direction fix ho gayi).
- [x] `DesktopStyleMenu.tsx` (navbar palette icon) aur `DesktopStylePage.tsx` (Settings → Desktop Style) — dono ab usi shared helper se chalte hain (duplicate inline logic hata diya), exact same mapping, koi behavior-change nahi, sirf centralize hua.
- **Zero risk:** Teacher/Student/Transport-Manager/Driver/Hostel-Warden/Founder (system #4/#5) ka koi file touch NAHI hua — ye bilkul alag component tree hai (`StaffWorkspaceLayout.tsx`, `TeacherLayout.tsx`, `StudentThemePicker.tsx`), isi file ko import tak nahi karte.

### 8.3 Baaki — Founder desktop-vs-mobile split (ABHI NAHI kiya, alag confirmation chahiye)

Abhi Founder **har device par** `StaffWorkspaceLayout.tsx` (system #4, Transport-Manager jaisa) use karta hai. User ne maanga: Founder **desktop** par naya centralized (Admin-style) layout dekhe, **mobile** par purana hi rahe.

Ye pichle fix se **alag tarah ka, bada badlaav** hai — kyunki abhi kahin bhi "same role, device ke hisaab se alag Layout component" wala logic exist nahi karta. Isko karne ke liye `App.tsx` ki route/Layout-selection mein ek naya device-width check jodna padega (`role===FOUNDER && window.innerWidth>=768 → Sidebar/TopNavbar layout, warna → StaffWorkspaceLayout`). Transport Manager/Driver/Hostel Warden is check se bilkul bahar rahenge (hamesha StaffWorkspaceLayout, koi device check nahi).

**Confirm karke hi karunga** kyunki ye routing-level change hai (naya pattern), taaki Transport Manager jaisa koi doosra role galti se iske dayre mein na aa jaaye.

### 8.4 Module-Dashboard Unification (naya, bada sub-scope — 26 Dec, 9:43 PM)

User ne dikhaya: Fees Dashboard jaisa module-dashboard "Desktop Style" follow hi nahi karta — kyunki uske tiles/KPI-cards ke paas `dash-tile`/`dash-kpi`/`dash-panel` CSS class aur `data-dash-root`/`data-dash-style` wrapper hi nahi tha (sirf Main Dashboard, `TodayDashboard.tsx`, ye lagata tha). Audit mein **~25 aisi module-dashboard pages** mili (Fees, Attendance, Exam, Admission, HR, Hostel, Library, Transport, Finance, Inventory, Communication, Certificates, Events, Gate-Pass, Help Desk, Reports, Scheduler, Audit, Backup, Accountant, Teacher/Student-admin-view...).

- [x] **Shared Design Kit** — naya `frontend/src/components/dashboard-kit/DashboardKit.tsx`: `DashRoot`, `DashPanel`, `DashQuickActionTile`, `DashKpiCard` — Main Dashboard ke exact colors/classes/markup ka reusable version. `TodayDashboard.tsx` khud ko bilkul nahi chheda (apni inline copy rakhta hai — zero risk).
- [x] **Pilot: Fee Dashboard (`FeeDashboardPage.tsx`)** — surgical fix (JSX/logic/data kuch nahi badla, sirf): `dash-panel`/`dash-tile`/`dash-kpi` class names add kiye + root ko naye `DashRoot` se wrap kiya. Ab "Desktop Style" badalne par Fee Dashboard bhi Main Dashboard jaisa hi badalta hai.
- [x] Same pattern-wale 6 dashboards bhi fix ho gaye (26 Dec, 9:51-10:30 PM): ExamDashboard.tsx, LibraryDashboard.tsx, AdminStudentDashboard.tsx, TeacherDashboard.tsx, AttendanceDashboard.tsx, aur TransportOverview.tsx (Transport ke "Overview" tab ka dashboard content; TransportDashboard.tsx khud sirf tabs/CRUD container hai, usse nahi chheda). Sabmein wahi class-name + DashRoot fix, koi logic/data nahi badla.
- [ ] Baaki ~15 dashboards (Accountant, Admission, Audit, Backup, Certificates, Communication, Events, Finance, Gate-Pass, Help Desk, Hostel, HR, Inventory, Reports, Scheduler) ka design bilkul alag/bespoke hai, surgical fix nahi chalega - Design Kit se reconstruct karna hoga, ek-ek karke.

- [x] **2 naye "Desktop Style" add kiye (26 Dec, 10:40 PM)** — user ne ek ChatGPT-generated ERP dashboard screenshot dikhaya (colorful icon-chip KPI cards). Jawab: haan, easily ho sakta hai — kyunki humara "Desktop Style" system pehle se hi `dashboardStyleList.ts` + `dashboardStyles.css` mein naya style add karna documented/trivial banata hai.
  - **"Aurora Glow"** — vibrant white/dark cards, soft colorful glow-shadow, hover par lift.
  - **"Analytics Pro"** — crisp clean white cards, bold icon-chip shadow (screenshot jaisa look).
  - Dono turant **saare 8 already-migrated dashboards** (Main, Fees, Exams, Library, Students, Teachers, Attendance, Transport) par ek-click se available hain — Settings → Desktop Style ya navbar palette icon se.
  - ⚠️ **Partial:** screenshot ke KPI cards mein jo bada colorful icon dikhta hai, wo abhi humare `DashKpiCard` mein nahi hai (sirf `DashQuickActionTile` mein hai) — agle step mein `DashKpiCard` ko optional `icon` prop dena hoga, phir har migrated dashboard ke KPI cards mein icon pass karna hoga (chhota, additive, par 8 files touch karni padengi).
- [ ] **Baaki ~24 dashboards** — same pattern (same 2-3-line surgical diff) ek-ek karke lagana: pehle check karo us page mein already same `tone`/`tileStyle`/`kpiTint`-jaisa structure hai ya nahi (zyada tar hai, kyunki sab Fee-Dashboard jaisे likhe gaye the) — agar hai to sirf class-names + DashRoot add karo; agar structure alag hai to pehle usse is pattern mein dhaalna padega.
- **Done when:** Settings → Desktop Style se koi bhi style chuno, har module-dashboard (na sirf Main Dashboard) turant usi style mein dikhe.

---

**Owner:** Reyansh
**Project:** `I:\development\college-erp-clean`
**Stack:** Node.js · Express · TypeScript · Prisma · React (Vite) · YN-UDP service · Redis
**Banaya gaya:** 20 Nov 2026
**Source:** Aapke 3 blueprint docs (Self-Guiding Playbook, Universal SaaS Architecture, Zero-Trust Security) + aapke asli code ka audit

---

## 0. Vision (ek line mein)

> Ek aisa multi-tenant ERP jahan **main (developer/God) jab bhi koi change maangun, Amazon Q khud bataye kis file ki kis line par kya karna hai** — aur system khud galat flow aur security-chook pakad le. Platform ka sarvochch control (God Mode) sirf mere paas, strong lock ke saath.

**Possible? Haan.** Lekin ek-ek step karke, naye code par discipline laga ke, purane 57 modules ko dheere-dheere migrate karke. "Sab tod ke dobara banao" waala raasta NAHI.

**Golden rule:** ERP ko kabhi "100% unbreakable / unhackable" mat kehna. Security = risk kam karna, eliminate karna nahi.

---

## 1. Abhi kahan hain? (Audit ka nichod)

### ✅ Jo already achha hai
- 57 modules ka bada, serious codebase (auth, audit, permissions, super-admin, subscription, tenant, workflow, payment-gateway).
- Tenant isolation ka base: `backend/src/middleware/tenant.middleware.ts` → `enforceTenantIsolation` client-supplied tenantId mismatch par 403 deta hai.
- Subscription grace-period logic maujood.
- Super-admin ke liye alag module tree (audit-center, iam, monitoring, security).

### ⚠️ Gaps (playbook bolta hai ↔ reality)
| Blueprint kehta hai | Reality (aapka code) |
|---|---|
| Module structure: `.manifest.ts`, `.routes.ts`, `.controller.ts`, `.service.ts`, `.repository.ts`, `.test.ts` | ❌ Koi `.manifest.ts` / `.repository.ts` / `.test.ts` nahi. Services seedhe `prisma` import karke call karte hain |
| tenantId `AsyncLocalStorage` se derive ho | ❌ Nahi. tenantId JWT se, har service mein manually lagta hai |
| Super Admin prefix `/api/v1/platform/*` | ❌ Aapke yahan `/api/super-admin`, aur `/api/...` (no `/v1/`) |
| Fail-closed on security error (SEC-009) | ❌ `auth.middleware.ts` subscription check "fail-open" hai: error par request allow |
| No hard-coded/fallback JWT secret (SEC-007) | ⚠️ `jwt.verify(token, process.env.JWT_SECRET!)` — startup validation nahi |
| God Mode: MFA + IP allowlist (Step 5) | ❌ `superAdmin.middleware.ts` + MFA + IP allowlist abhi nahi |
| `.amazonq/rules`, `PROJECT_MAP.md`, Plop, ESLint Flow-Guard, Vitest+Testcontainers | ❌ Inmein se kuch bhi abhi exist nahi karta |

---

## 2. Strategy: Do golden rules

1. **Naye code par rule, purane par migration** — nayi feature strict structure (manifest + repository + test) mein banao. Purane modules ko priority ke hisaab se ek-ek karke migrate karo (critical/financial pehle).
2. **Security pehle, chamak baad mein** — fail-open/JWT jaise bugs pehle, fir self-guiding automation, fir AWS deploy.

---

## 3. Roadmap — Phases (one task at a time)

### 🔴 PHASE 0 — Freeze & Safety Net (1–2 din)
Maqsad: kuch bhi badalne se pehle backup + rollback point.
- [ ] **P0.1** Git: current state tag karo (`v-pre-hardening`), nayi branch `security-hardening` banao.
- [ ] **P0.2** Database ka full backup lo; restore test karo (restore chalta hai ye confirm karo).
- [ ] **P0.3** `.env.example` banao — saare required secrets list (JWT_SECRET, DB_URL, REDIS_URL, etc.).
- **Done when:** baseline restore ho sakta hai; koi production change nahi hua.

### 🔴 PHASE 1 — Critical Security Fixes (3–5 din)
Maqsad: sabse khatarnaak holes band karo. (Blueprint SEC-007, SEC-009)
- [ ] **P1.1 Fail-closed subscription check** — `backend/src/middleware/auth.middleware.ts` ka `catch` block "allow request" se badal ke block karo (sensitive routes par). Billing/renew routes exception rahein.
- [ ] **P1.2 JWT secret startup validation** — ek `config/env.ts` banao jo startup par required secrets check kare; missing hua to server start hi na ho. `JWT_SECRET!` ki jagah validated config use karo.
- [ ] **P1.3 Token purpose split** — access token vs refresh token ke liye alag secret/purpose (abhi ek hi `JWT_SECRET`).
- [ ] **P1.4 Error responses safe karo** — `error.middleware.ts` mein stack trace / DB details client ko na jaayein (prod mode).
- **Done when:** security error = request blocked; secret missing = startup fail; errors leak nahi karte.

### 🟠 PHASE 2 — Self-Guiding Foundation (1–2 hafte)
Maqsad: Amazon Q ko aapke code ka "naksha" do taaki woh khud bataye kahan change karna hai. (Playbook Step 1–2)
- [ ] **P2.1 `.amazonq/rules/erp-self-guide.md`** — rulebook. ADJUSTED aapke asli structure ke hisaab se: real paths (`backend/src/modules/<name>/`), real prefix (`/api/super-admin`), aur "pehle PROJECT_MAP padho, fir exact file+function batao" rule.
- [ ] **P2.2 `PROJECT_MAP.md` generator** — `backend/scripts/generate-project-map.ts` (ts-morph). Scan karega `backend/src/modules`, har endpoint → method → controller/service file path, Prisma models, aur "is file ko badla to yahan asar" warning list. `npm run map:update` script add karo.
- [ ] **P2.3 Pehli baar map generate** karke commit karo.
- **Done when:** `npm run map:update` chalta hai; Q se poochne par woh real file+function bata deta hai.

### 🟠 PHASE 3 — Module Standard + Scaffolder (1–2 hafte)
Maqsad: naya code hamesha ek hi disciplined shape mein bane. (Playbook Step 3)
- [ ] **P3.1 Reference module** — ek chhota naya module strict pattern mein banao (`.manifest.ts` + `.repository.ts` + `.test.ts`) — baaki ke liye template.
- [ ] **P3.2 Repository layer rule** — service seedhe prisma call na kare; `.repository.ts` ke through jaaye (tenant-scoped).
- [ ] **P3.3 Plop scaffolder** — `backend/plopfile.js` + `npm run add-feature`. Vertical + module name + roles poochega, saari files auto-banaega (tenantId check + cross-tenant negative test ke saath), aur terminal par exact file+line batayega jahan custom logic likhni hai.
- **Done when:** `npm run add-feature` ek complete, secure, tested module skeleton bana deta hai.

### 🟡 PHASE 4 — Flow-Guard + Self-Testing (2–4 hafte)
Maqsad: galat flow likhte hi pakda jaaye, exact file+line ke saath. (Playbook Step 4, Blueprint SEC-012)
- [ ] **P4.1 ESLint Flow-Guard** — `eslint-plugin-boundaries` + custom rules: (a) controller seedhe prisma call kare to error, (b) tenant-owned model par query bina `tenantId` ho to error — dono exact file+line ke saath.
- [ ] **P4.2 Vitest + Testcontainers** (Postgres+Redis) `backend/tests/security/`: cross-tenant read/update/delete → 403/404; YN-UDP bina token → 401; non-SuperAdmin `/api/super-admin/*` → 403; published result bina reopen edit → fail.
- [ ] **P4.3 `npm run check:all`** — Flow-Guard + map:update + saare security/workflow tests, ek saaf summary ke saath.
- **Done when:** galti karte hi terminal laal mein exact file+line batata hai.

### 🟡 PHASE 5 — God Mode Lock (1–2 hafte)
Maqsad: platform ka sarvochch control sirf aapke paas. (Playbook Step 5, Blueprint §6)
- [ ] **P5.1 `superAdmin.middleware.ts`** — `isSuperAdmin === true` DB/Redis session se verify (sirf JWT claim par bharosa nahi).
- [ ] **P5.2 TOTP MFA** — super-admin routes par MFA zaroori (`mfaVerifiedAt` last 30 min).
- [ ] **P5.3 IP allowlist** — `SUPER_ADMIN_ALLOWED_IPS` (Secrets Manager/env); match na ho to fail-closed 403.
- [ ] **P5.4 Immutable audit** — har super-admin action ka before/after diff + IP + correlationId append-only log + alert.
- [ ] **P5.5 Tests** — tenant-admin / forged token → 403 proof.
- **Done when:** galat IP ya bina MFA super-admin route block; har action logged.

### 🟢 PHASE 6 — Tenant Isolation Deepening (2–3 hafte)
Maqsad: ek tenant ka data doosre ko kabhi na dikhe — middleware se aage DB level tak. (Blueprint §5, SEC-015 to SEC-020)
- [ ] **P6.1** Prisma extension / repository pattern se har tenant-owned query mein `tenantId` auto-lage.
- [ ] **P6.2** Parent-child ownership checks (student → child records).
- [ ] **P6.3** Background jobs/queues mein tenantId re-verify.
- [ ] **P6.4** Cache keys, search index, exports, file paths — sab mein tenant scope.
- [ ] **P6.5** Cross-tenant negative tests har critical module par.
- **Done when:** koi bhi cross-tenant attempt test mein fail hota hai.

### 🟢 PHASE 7 — AWS CI/CD + Zero-Downtime Deploy (2–3 hafte)
Maqsad: galat code kabhi production par na jaaye. (Playbook Step 6, Blueprint §14)
- [ ] **P7.1** `.github/workflows/...yml`: gitleaks + `npm audit` + Flow-Guard + `check:all`.
- [ ] **P7.2** Koi bhi security/isolation/workflow test fail → deploy block, exact file/line output.
- [ ] **P7.3** Pass hua to Docker build (backend + yn-udp) → ECR → Blue/Green on ECS Fargate, secrets Secrets Manager se.
- **Done when:** red test = no deploy; green = auto live, no downtime.

---

## 4. Timeline (aap akele, part-time)

| Phase | Kaam | Realistic |
|---|---|---|
| 0 | Freeze & backup | 1–2 din |
| 1 | Critical security fixes | 3–5 din |
| 2 | Self-guiding foundation | 1–2 hafte |
| 3 | Module standard + scaffolder | 1–2 hafte |
| 4 | Flow-Guard + tests | 2–4 hafte |
| 5 | God Mode lock | 1–2 hafte |
| 6 | Tenant isolation deepening | 2–3 hafte |
| 7 | AWS CI/CD deploy | 2–3 hafte |

**Total serious version:** ~3–4 mahine disciplined kaam. Har hafte visible progress.

---

## 5. Aapka daily workflow (Phase 2–4 ke baad)

1. **Pucho:** Q se — "fees module mein installment ka naya niyam jodna hai." → `.amazonq/rules` + `PROJECT_MAP.md` ki wajah se Q khud 2–3 files bata dega.
2. **Scaffold:** nayi feature? `npm run add-feature` → files auto.
3. **Test:** `npm run check:all` → galti hui to laal mein exact file+line.
4. **Deploy:** sab green → Git push → AWS khud bina downtime live.

---

## 6. Abhi ka single next step

👉 **Phase 0 + Phase 1.1 (fail-open subscription fix).** Ye sabse zyada risk kam karta hai, aur chhota hai. Iske baad Phase 2 (self-guiding foundation).

---

## 7. Multi-Tenant Multi-SaaS: Coaching / School / College / University Setup

**Goal:** Jo user login kare uske hisaab se sahi "setup" khule — Coaching user → Coaching setup, School user → School setup (already working, isko bilkul na chhedo), College user → College setup, University user → University setup. Ek hi platform, 4 institution-types, zero regression on School.

### 7.1 Audit ka nichod (26 Dec 2026)

| Cheez | Status |
|---|---|
| `Tenant.type` field (`school` \| `college` \| `university` \| `coaching`) | ✅ Already DB mein hai, `CreateTenant.tsx` (Super Admin) aur `RegisterSchool.tsx` (self-register) dono isko set karte hain. |
| `type` ka use aage kahin | ❌ Sirf label hai. Koi module, route, wizard, ya terminology `tenant.type` padh ke decide NAHI karta. |
| Module gating | ✅ `TenantModule` table + `tenant-modules.service.ts` + module-gate middleware already exist — Super Admin manually har tenant ko modules assign karta hai. Yahi mechanism "School ka setup" ban raha hai abhi (jo bhi modules School tenants ko manually assign hue hain). |
| Setup wizard / onboarding screen | ❌ Koi dedicated `SchoolSetup` / onboarding-wizard component code mein nahi mila. "School setup complete" ka matlab = tenant.type=school + manually assigned modules + Class/Section/Student vocabulary jo har module mein hardcoded hai. |
| Portal config (`portal.service.ts`) | Role-based hai (Admin/Teacher/Parent...), institution-type-based nahi. Labels jagah-jagah "School Admin" jaisे hardcoded hain. |
| Academic structure | Class + Section + Student — ye school-shape hai. College/University ko Course + Semester/Year + Batch chahiye; Coaching ko sirf Batch (no class-promotion) chahiye. Abhi ek hi shape sabke upar force ho rahi hai. |

**Nateeja:** Koi "todne" wali cheez nahi hai — bas ek missing layer hai: *tenant.type → default module template + academic-structure terminology + setup landing page*. Ye layer **naya, additive** code hoga; School ka existing path chuaa tak nahi jayega.

### 7.2 Golden rule (isi roadmap ke Section 2 jaisa)
> School ke liye jo bhi default design/flow abhi chal raha hai, wo **bit-for-bit waisa hi** chalta rahega jab tak tenant khud naya institution-type na chune aur save na kare. Naye type ka pipeline kabhi fail ho to automatically purane/default (core-modules-only) par fallback ho — School flow kabhi break na ho.

### 7.3 Phase-wise plan

#### 🔵 PHASE T0 — Freeze & Mapping (koi code change nahi, 1-2 din)
- [x] **T0.1** School ka current module-set (28 ERP modules) baseline bana diya — document ho gaya, kuch badla nahi.
- [x] **T0.2** Teeno naye types (Coaching/College/University) ke liye module + terminology mapping likh diya.
- **Done:** `docs/INSTITUTION_TYPE_MATRIX.md` ban gaya — 4 columns (School/Coaching/College/University) x modules + terminology. ✅ (26 Dec 2026)

#### 🔵 PHASE T1 — Backend: Institution-Type Templates (additive, non-breaking)
- [x] **T1.1** Naya Prisma model `InstitutionTypeModuleTemplate` add kiya (`backend/prisma/schema.prisma`) — purely additive, koi existing model nahi chheda.
- [x] **T1.2** `autoAssignDefaultModulesForNewTenant()` (`backend/src/modules/modules/tenant-modules.service.ts`) — sirf tab chalta hai jab tenant ke paas ZERO module-assignments hon (brand-new tenant). Dono creation paths mein lagaya: Super-Admin `tenant.controller.ts::create()` aur self-register `auth.controller.ts::registerTenant()`. Kabhi throw nahi karta — fail ho to tenant creation fir bhi success hoti hai.
- [x] **T1.3** `getInstitutionTerminology(type)` helper (`backend/src/modules/tenant/institution-type.config.ts`) — `getTenantProfile` response mein naya `terminology` field add kiya (additive, purane consumers ko asar nahi).
- [x] **T1.4** Seed script `backend/scripts/seed-institution-type-templates.js` — 4 types ke template rows DB mein daalta hai.
- [x] **T1.5** `npx prisma generate` ✅ run ho gaya — Prisma Client v6.19.3 regenerate hua.
- [x] **T1.6** Seed run ho gaya ✅ — school (29 modules), coaching (17), college (29), university (29) template rows ban gaye. (26 Dec 2026, 8:21 PM)
- **Baaki (verification, backend restart ke baad):**
  - [ ] Backend server restart karo (naya Prisma Client load ho).
  - [ ] Super Admin se ek naya `type=coaching` tenant banao → check karo uske modules automatically 17 coaching-modules se assign hue ya nahi (Tenant Modules page par).
  - [ ] Ek PURANA School tenant kholo → uske modules list check karo, kuch bhi nahi badla hona chahiye (zero diff).
- **Done when:** upar dono checks pass ✅ → Phase T1 fully complete, T2 (frontend) shuru karo.
- [x] **T1.7 (26 Dec, 8:33 PM)** Jo tenant `type` ke hisaab se "ye modules milne chahiye" dikhana — `getModulesWithTenantStatus()` ab har module par `recommended: true/false` flag bhejta hai (tenant ke institution-type ke template se, read-only). Super Admin ke **Module Assignment** page (`/super-admin/tenant-modules/:tenantId`) par ab:
  - Har module card par "✨ Recommended for this institution type" badge dikhta hai.
  - Ek **"✨ Select Recommended"** button hai — click karne par sirf us type ke recommended modules pre-check ho jaate hain (client-side), **Save Changes** click karne tak kuch save nahi hota — Admin ka control bana rehta hai.
  - **"Aashvi Coaching" (screenshot wala tenant) abhi bhi 0 modules par hai** (isse zyada purana test-tenant hai, T1.2 fix se pehle ka) — fix karne ke liye: Super Admin → Tenants → Aashvi Coaching → Module Assignment → **"✨ Select Recommended"** → **Save Changes**. Isse uske 17 coaching-modules assign ho jayenge, sidebar mein Students/Fees/Attendance/Exams/Certificates wagarah dikhne lagenge.
  - Koi existing tenant (School included) ismein touch nahi hua — ye button sirf UI mein pre-select karta hai, auto-save kahin nahi hota.

- [x] **T1.8 (26 Dec, 8:39 PM) UI fix** — `TenantModuleAssignment.tsx` pehle se hi hardcoded dark-theme classes (`bg-gray-800`, `text-white`, koi light variant nahi) use kar raha tha. Light mode mein page ka background white tha lekin heading/text `text-white` hone se ghul ja rahe the, aur module-cards hamesha dark dikhte the — isiliye "ganda" aur "text kahin kahin invisible" lag raha tha. Poori file ko App ke standard dual-theme pattern (`bg-white dark:bg-slate-900`, `text-slate-900 dark:text-white`, jaisa `ModuleManagement.tsx` mein hai) ke hisaab se rewrite kar diya — light aur dark dono mode mein ab sahi dikhega. Sirf isi file ka UI badla hai, koi logic/API change nahi.

### 7.5 Safety review (26 Dec, 8:42 PM) — tenant isolation + performance

User ne explicitly poocha tha "tenant isolation break na ho, performance down na ho". Check kiya:

| Cheez | Finding |
|---|---|
| `isTenantModuleAllowed` / `getTenantPermittedModules` / module-gate middleware (ye **har** gated API request par chalte hain — hot path) | ❌ Bilkul nahi chheda. Zero perf regression on hot path. |
| `autoAssignDefaultModulesForNewTenant`, `getRecommendedModulesForTenant` | Sirf tenant-creation (one-time) aur Super-Admin ke Module-Assignment screen (rare, manual) par chalte hain — hot path nahi hai, extra 1-2 DB query acceptable hai. |
| Tenant isolation | Har naya function `tenantId`-scoped hai (`where: { tenantId }`), kahin cross-tenant read/write nahi. `InstitutionTypeModuleTemplate` jaanboojh kar **tenantId-less** hai kyunki ye platform-level config hai (jaisa `ErpModule` catalog) — tenant ka data nahi, isliye isolation break nahi karta. |
| `getTenantProfile` | Sirf ek pure-function call (`getInstitutionTerminology`) add hua, koi DB query nahi — zero perf impact. |

**Nateeja:** sab safe hai. Ab agla additive, zero-risk kadam liya:

- [x] **T2.0 (26 Dec, 8:42 PM)** `useInstitutionTerminology()` naya hook (`frontend/src/hooks/useInstitutionTerminology.ts`) — pehle se fetched `TenantContext` (`/api/tenant/profile`) se terminology padhta hai, **koi naya API call nahi**, School fallback ke saath (agar type missing/purana cache ho to bhi crash na ho). Koi existing component isko abhi use nahi kar raha — jab jis screen ko Class/Section → Batch/Semester dikhana ho, tab wahi file update hogi, baaki sab waisa hi chalega.

#### 🟠 PHASE T2 — Frontend: Type-aware Setup Landing (naye routes, purane se alag)

- [x] **T2.1 (26 Dec, 9:05 PM)** Login redirect ab "setup-aware" hai, lekin **sirf** ADMIN role + non-school type + abhi modules assign NAHI hue (`setupComplete === false`) ke liye:
  - Backend: `auth.service.ts::loginService` mein naya cheap check (`loadLoginSetupComplete`) — sirf ADMIN + non-school tenant ke liye ek indexed `TenantModule.count({where:{tenantId}})` chalta hai (60s cached, jaisa tenant/subscription lookups already the). School aur har doosra role bilkul unaffected — `tenant` object unke liye EXACTLY pehle jaisa hi return hota hai.
  - Frontend: `LoginPages.tsx` mein ek extra condition add hui, existing redirect logic se PEHLE: agar role=ADMIN, type≠school, aur setupComplete===false → `navigate('/setup/<type>')`; warna purana wahi `portal.homeRoute`/`/dashboard` logic chalta hai, bilkul jaisa pehle tha.
  - Naya route `/setup/:type` → `InstitutionSetupLanding.tsx` (naya page, `ProtectedRoute` ke andar, koi sidebar nahi — "Welcome to your Coaching/College/University ERP, setup chal raha hai" message + "Go to my dashboard" button) — sirf ADMIN role dekh sakta hai, koi aur role isse "/" par bounce ho jaata hai.
  - Subscription-expiry redirect ke skip-lists (`App.tsx`) mein `/setup/` add kiya taaki wo logic is naye route ko disturb na kare.
  - **School ka kuch bhi nahi badla** — `type==="school"` ke liye condition hamesha false hoti hai, to wahi purana `/dashboard` flow chalta hai.
- [x] **T2.2 (27 Dec 2026)** `useInstitutionTerminology()` ab actually wired hai: `Sidebar.tsx` (Admission/Enquiry labels + Promotion hidden when `hasPromotion=false`), `NewAdmission.tsx` (Class/Section/Academic Year/Admission labels + validation + submit button), `StudentsPage.tsx` (CSV export headers, print header, sortable column), `AcademicSetupPage.tsx` (Sections tile label/hint). School byte-identical verified (every `term.*` default = School's original hardcoded word). Ek naya, type-agnostic `AcademicSetupWizard.tsx` (purana coaching-only `CoachingSetupWizard.tsx` generalize kiya) — Coaching/College/University teeno ko wahi 2-step self-service wizard (Academic Year + first Class banao) milta hai, terminology-driven labels ke saath. `InstitutionSetupLanding.tsx` ab in teeno type ke liye isi wizard ko render karta hai.
- [x] **T3.0 (27 Dec 2026) — Department/Faculty grouping** (matrix ka `hasDepartmentLevel` column) additive model `Department` (`backend/prisma/schema.prisma`) + optional nullable `Class.departmentId` banaya — School/Coaching ke liye hamesha `null`/empty, koi breaking change nahi. Naya module `backend/src/modules/department/` (service+controller+routes, poora tenantId-scoped, writes ADMIN-only) `/api/departments` par mount hua, `moduleGate(\"master-data\")` ke peeche (jo already sabhi 4 types ko default mila hua hai — koi naya module-assignment nahi chahiye). `AcademicSetupWizard.tsx` me College/University ke liye (`term.hasDepartmentLevel`) ek optional Department field add hui jo naya class banate waqt inline department create kar leti hai.
- **Baaki T2.2/T3:** "Class Teacher" → "Mentor"/"Batch Mentor" abhi sirf Academic Setup page ke 2 hints me hua hai — 35+ doosri files (print templates, teacher-portal pages) me abhi bhi hardcoded hai. Dedicated Department management UI (list/edit/delete departments as a page, not just inline-create) abhi nahi bana — sirf backend API + wizard ka inline-create hissa bana hai. `npx prisma generate` + backend restart iske baad chahiye hoga (Department model naya hai, abhi tak koi iske against nahi chalaya).
- [ ] **T2.3** Feature flag / env toggle (`ENABLE_COACHING_SETUP`, etc.) taaki har type ko alag-alag, safely rollout kar sako.
- **Done when:** School user login karke wahi purana UI dekhta hai; Coaching/College/University user apne-apne naye setup par land karta hai.

#### 🟠 PHASE T3 — Academic Structure Adapter
- [ ] **T3.1** `Class` + `Section` ko ek adapter ke peeche abstract karo (`AcademicUnit`), jiska shape type ke hisaab se badle: School = Class/Section, Coaching = Batch, College/University = Course/Semester/Batch. Admission, Attendance, Exam, Fees modules isi adapter ke through data padhein — School ka data-path/DB-query bit-identical rahega (sirf naming layer upar).
- [ ] **T3.2** Pehle sirf **Admission + Fees** module par adapter lagao (sabse zyada use hote hain), baaki modules Phase T4+ mein.
- **Done when:** College-type tenant "Semester/Course" dikhata hai, School-type "Class/Section" — dono same backend tables use karte hain, koi duplicate schema nahi.

#### 🟢 PHASE T4 — Per-Module Rollout (ek-ek karke, jaise Certificate/YN-UDP pattern)
- [ ] **T4.1** Us pattern ko follow karo jo already certificate/fee-receipt custom-design integration mein use ho raha hai: default behavior hamesha chalta rahe, naya type/design sirf opt-in, aur pipeline fail ho to auto fallback purane default par.
- [ ] **T4.2** Module-by-module: Exam → Library → Transport → HR → Hostel, jo bhi us institution-type ke liye applicable hai, waha hi UI/labels adapt karo. Jahan module applicable hi nahi (e.g. Coaching mein Hostel/Transport generally nahi), wahan sirf module-gating se hide karo (already available mechanism).
- **Done when:** sabhi 4 types ke liye end-to-end flow (setup → admission → fees → exam) kaam karta hai.

#### 🟢 PHASE T5 — Regression + Rollout Safety
- [ ] **T5.1** School tenant par full regression suite (manual + jo bhi tests Phase 4 security roadmap se bane) — zero diff confirm karo.
- [ ] **T5.2** Coaching ko sabse pehle live karo (sabse chhota scope), phir College, phir University (sabse complex — departments/credits).
- [ ] **T5.3** Rollback plan: agar koi naya type ka tenant setup fail ho, wo tenant automatically core-modules-only (restricted mode, jo mechanism already hai) par rahe — kabhi error screen ya broken state nahi.
- **Done when:** har naya type production mein jaa chuka hai aur School tenants ne kuch notice tak nahi kiya.

### 7.4 Abhi ka single next step (is plan ke liye)
👉 **T0.1 + T0.2** — pehle School ka current module-set aur teeno naye types ka matrix likho (`docs/INSTITUTION_TYPE_MATRIX.md`). Isके baad hi T1 (backend template) shuru karna — bina mapping ke code likhna risky hai.

---
*Note: Ye roadmap aapke asli code ke audit par bana hai. Jaise-jaise modules migrate honge, "gaps" table update karte rehna.*
