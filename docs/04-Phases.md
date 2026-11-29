# 04 — Development Phases and Implementation Roadmap
**Project:** School Management Portal · **Version:** 1.0

## How to use this roadmap
1. Build **one phase at a time**. Do not start the next phase until the current phase's *completion criteria* pass.
2. At the end of each phase: run tests, deploy to a Vercel **preview**, tag the commit (`phase-3-done`).
3. Never ask the AI agent to "improve everything". Give it one task, name the files it may touch, and tell it not to modify other features.
4. Timing is relative; with an AI-assisted solo builder expect roughly 1–2 weeks per phase, longer for Phases 5 and 6.

**Regression guard (applies to every phase):** keep the Firebase Emulator rule tests and the API unit tests in the repo; run them before each merge. If a previous phase's test fails, fix that first.

---

## Phase 0 — Foundations and environments
**Objectives:** Empty but deployable project with all services connected.
**Features:** none visible; a "Hello" page and a `/api/health` route.
**Tasks**
- Clean up the existing Vite + React Router repo; add TypeScript, Tailwind, ESLint, Prettier, Vitest.
- Create two Firebase projects (**dev**, **prod**); enable Email/Password Auth and Firestore (Spark).
- Create two Cloudflare R2 buckets (dev, prod); create API tokens; set bucket CORS to your domains.
- Create Vercel project linked to GitHub; add `vercel.json` (SPA rewrite for non-`/api` paths; security headers).
- Add env variables (see TRD §6); add Vercel domains to Firebase Auth authorized domains.
- Install Firebase Emulator Suite for local Auth + Firestore.
**Dependencies:** accounts on Firebase, Cloudflare, Vercel, GitHub.
**Deliverables:** deployed preview; `/api/health` returns `ok`; README with setup steps.
**Testing:** health route works on preview; refreshing a deep link doesn't 404; no secret appears in the browser bundle (search the built JS).
**Done when:** you can deploy on push and the API can read a test Firestore doc and put/get a test R2 object.

## Phase 1 — Authentication, roles, app shell
**Objectives:** Secure login with trusted roles and the three layouts.
**Features:** login/logout, forced password change, role-based layouts (Admin/Teacher/Student), session handling; recovery Super Admin seeded.
**Tasks**
- `api/_lib`: `admin.ts`, `auth.ts` (verify token, check role), `audit.ts`, `ids.ts` (normalize IDs).
- Seed script creating the first admin and recovery super admin.
- Routes: `/api/users/create-student|create-teacher|reset-password|set-active|clear-must-change` (create endpoints can be stubbed until Phase 3).
- Frontend: Login page, Change Password page, `RoleGuard`, layouts with sidebar (desktop) and drawer/bottom nav (mobile), shared UI components.
- First version of Firestore Rules (users, setup collections, default deny).
**Required config:** custom claims; authorized domains; emulator for rules tests.
**Deliverables:** working login for all four roles; empty dashboards.
**Testing:** wrong password rejected; a user with `mustChange` cannot read anything else until password changed; student token cannot call admin routes (403); client cannot write `users`; changing a role in browser memory has no effect.
**Done when:** the rule and API tests above pass in CI/locally.

## Phase 2 — School setup (academic structure)
**Objectives:** Admin can model the school.
**Features:** sessions, classes, sections (with class teacher field), subjects, section-subject assignments, school profile, grading bands, fee types.
**Tasks:** CRUD pages and forms for each; "set current session"; seed Playgroup–Grade 10 classes; settings page; logo upload deferred to Phase 3 (needs files).
**Deliverables:** a fully configured sample school (sections, subjects).
**Testing:** only one current session; deleting a class that has sections is blocked; non-admin cannot write setup data.
**Done when:** a sample school with ≥ 30 sections can be created and edited without errors.

## Phase 3 — Teachers, students, enrollment, files
**Objectives:** People and enrollment records, including photos and CSV import.
**Features:** teacher CRUD + account creation; student CRUD + account creation; enrollment with roll number and electives; withdraw; photo/document upload via R2; CSV import; credentials printout (one-time passwords); `familyId` grouping.
**Tasks**
- Routes: `create-student`, `create-teacher`, `students/update`, `students/enroll`, `students/withdraw`, `import/students`, `files/*`, `/api/backup/export` skeleton.
- Importer: parse CSV in the browser, validate, show preview and errors, send batches of 25.
- Photo resize in browser; signed-URL flow.
- Maintain `teachers.sectionIds` whenever section assignments change.
- Rules for students/enrollments/teachers/studentDocuments.
**Dependencies:** Phase 2; real admission-number format from the school (confirm before import).
**Deliverables:** import of sample 100 students; printable credential sheet.
**Testing:** duplicate admission number rejected; student A cannot read student B or their photo; teacher sees only own sections' enrollments; withdrawn student cannot sign in; import with a bad row imports the rest and reports the failure; a 5 MB image is rejected.
**Done when:** a complete class can be created, logged into by students, and viewed securely.

## Phase 4 — Attendance
**Objectives:** Class teachers mark daily attendance; students see history.
**Features:** attendance sheet (default all present), submit once, admin correction, student monthly view, section/month report.
**Tasks:** `/api/attendance/submit` and `/correct`; rules for `attendance` and `studentAttendance`; mobile-first marking UI; monthly summary calculations; basic reports.
**Testing:** non-class-teacher gets 403; second submit for same day gets `CONFLICT`; correction requires reason and writes audit; student cannot read `attendance`; percentages correct on sample data; submit works on a phone-width screen.
**Done when:** one simulated school week is recorded and the numbers match by hand.

## Phase 5 — Fees
**Objectives:** Correct manual fee handling with vouchers and receipts.
**Features:** fee structures, discounts (`feeProfiles`), monthly voucher generation, extra charges and fines (waivable), payment recording (partial allowed), reversals, receipts, voucher printing, defaulter and collection reports, student fee view.
**Tasks:** routes `fees/*`; transaction for payments with counters; deterministic invoice IDs; print layouts; previous-dues calculation; reports with pagination.
**Testing (most important of all phases):** voucher generation run twice creates no duplicates; discount math (percent and fixed) correct; payments 3,000 + 2,000 on 5,000 → paid; overpayment rejected; reversal restores balance; two simultaneous payments don't corrupt the balance (concurrency test); ledger recomputation equals stored balance; student sees only own invoices.
**Done when:** a month of sample fees for 100 students reconciles to the rupee.

## Phase 6 — Exams and results
**Objectives:** Marks entry, grading, controlled publishing, report cards.
**Features:** exam creation (draft→marking→locked→published), teacher marks sheets (elective-aware), absent handling, admin review, grade bands, positions, publish/unpublish, report card print, student result view.
**Tasks:** routes `exams/publish|unpublish`; rules for `marks` and `publishedResults`; marks sheet UI with keyboard-friendly entry; result calculation module (unit-tested).
**Testing:** teacher can't enter marks for unassigned subject; can't edit when exam not in `marking`; marks > max rejected; elective students only on their sheet; student can't read results before publish; after unpublish they disappear; grade boundaries (e.g. 89.5 vs 90) behave as configured; ties in position handled consistently.
**Done when:** a full sample exam goes from creation to published report cards.

## Phase 7 — Notices, dashboards, reports
**Objectives:** Communication and overviews.
**Features:** notice board with audiences, role dashboards (see 05-UI-UX), report pages with CSV export, audit log viewer.
**Tasks:** announcements CRUD + rules; dashboard cards using stored counters; report queries with indexes; audit viewer with filters.
**Testing:** class-targeted notices visible only to that class; expired notices hidden; dashboards load within the target time on a throttled mobile profile; audit shows entries for sensitive actions from earlier phases.
**Done when:** each role's dashboard shows correct, role-appropriate data.

## Phase 8 — Promotion, backup/restore, hardening, go-live
**Objectives:** Safe end-of-year operations and production readiness.
**Features:** bulk promotion with exceptions; Export Backup; restore tool (dry-run first); usage monitoring page/checklist; final security review.
**Tasks**
- `/api/promotion/run` in chunks, new session enrollments, graduating Grade 10.
- Backup export UI (collection-by-collection with progress); restore into **dev** project first.
- Run the full rules test suite; review headers/CSP; dependency audit; check no secrets in repo/bundle.
- Production Firebase/R2/Vercel setup; real domain, HTTPS, Auth authorized domains.
- User acceptance testing with the admin and 2–3 teachers; training notes.
**Testing:** promotion dry run matches expectations; backup file restores correctly in dev; quota usage measured after a simulated heavy day; full regression of Phases 1–7.
**Done when:** UAT signed off, backup/restore proven, real data imported, accounts handed out.

---

## Phase dependency overview
```mermaid
flowchart LR
  P0["P0 Foundations"] --> P1["P1 Auth + roles"] --> P2["P2 School setup"] --> P3["P3 People + files"]
  P3 --> P4["P4 Attendance"]
  P3 --> P5["P5 Fees"]
  P3 --> P6["P6 Exams"]
  P4 --> P7["P7 Notices + dashboards"]
  P5 --> P7
  P6 --> P7
  P7 --> P8["P8 Promotion, backup, go-live"]
```
Phases 4, 5 and 6 are independent of each other once Phase 3 is done; if you must choose an order, do **Attendance → Fees → Exams** (daily use first, highest-stakes money logic second, seasonal exams last).

## Deferred (not in this roadmap)
Timetable · online payments · SMS/WhatsApp/push notifications · Urdu UI · parent-specific accounts · multi-branch.
