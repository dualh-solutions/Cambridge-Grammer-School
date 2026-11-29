# 02 — Technical Requirements Document (TRD)
**Project:** School Management Portal · **Version:** 1.0
Written for a beginner: each section explains *what* and *why*.

---

## 1. Technology stack (final)
| Layer | Choice | Why |
|---|---|---|
| Frontend | React 18 + **Vite** + **TypeScript** + Tailwind CSS + React Router | Matches your existing repo; TypeScript catches AI-generated mistakes early |
| Auth | **Firebase Authentication** (email/password) | Free, secure, handles passwords for you |
| Database | **Cloud Firestore** (Spark/free plan) | Main database, as you required |
| Trusted server code | **Vercel API routes** (`/api/*`, Node.js + `firebase-admin`) | Replaces Cloud Functions (which need Firebase's paid plan) |
| File storage | **Cloudflare R2** (S3-compatible) | Free tier, zero download fees, private files with signed URLs |
| Hosting | **Vercel** (frontend + API routes) | Your choice; one deploy for both |
| Not used | Firebase Storage, Firebase Hosting, Cloud Functions, App Check (v1), PHP, MySQL, Supabase | Avoids paid plans / extra moving parts |

Key libraries: `firebase` (browser SDK), `firebase-admin` (server only), `@aws-sdk/client-s3` + `@aws-sdk/s3-request-presigner` (R2), `zod` (validation), `react-hook-form`, `@tanstack/react-query` (caching → fewer Firestore reads), `papaparse` (CSV), `date-fns`.

## 2. System architecture

```mermaid
flowchart LR
  B["Browser - React SPA"] -->|"Login"| FA["Firebase Auth"]
  B -->|"Reads and simple writes - protected by Security Rules"| FS["Firestore"]
  B -->|"Sensitive actions + ID token"| API["Vercel API routes"]
  API -->|"firebase-admin"| FA
  API -->|"firebase-admin"| FS
  API -->|"Signed URLs"| R2["Cloudflare R2"]
  B -->|"Upload or download with signed URL"| R2
```

**Two paths, one rule:**
1. **Direct path** — browser ↔ Firestore. Safe for reads and low-risk writes because **Security Rules** check who you are.
2. **Trusted path** — browser → Vercel API route → Firestore/R2. Used whenever the action must be *verified, audited, calculated or privileged* (create accounts, money, attendance, publishing, files). The browser can never write to those collections directly.

## 3. Frontend architecture
```
src/
  app/            # router, providers, layout shells (AdminLayout, TeacherLayout, StudentLayout)
  features/       # one folder per module: auth, students, teachers, academics,
                  # attendance, fees, exams, notices, reports, settings, backup
    <feature>/{pages,components,hooks,api,schemas,types}
  components/ui/  # Button, Input, Select, Table, Modal, Badge, Toast, EmptyState, Skeleton
  lib/            # firebase.ts, apiClient.ts, format.ts (PKR, dates), print.ts
  types/          # shared types matching 03-Database
api/              # Vercel API routes (server only)
  _lib/           # admin.ts (firebase-admin init), auth.ts (verify + role), r2.ts, audit.ts, ids.ts
```
- **Routing:** `/admin/*`, `/teacher/*`, `/student/*`. A `RoleGuard` hides pages, but this is **convenience only** — real protection is Rules + API checks.
- **State:** TanStack Query for server data; React state/context for UI; no Redux.
- **Data access rule:** components never call Firebase directly; they call functions in `features/*/api`. This lets us change the backend without rewriting screens.
- **Printing:** voucher, receipt and report card are print-styled React pages (`window.print()`), so no PDF server is needed.

## 4. Authentication and role verification

### 4.1 Accounts
- Student login email: `normalize(admissionNo)@<LOGIN_EMAIL_DOMAIN>` (e.g. `p-14@cambridge-school.com`). Teachers: `normalize(employeeId)@<domain>`.
- Normalize = trim, lowercase, spaces → `-`, `/` → `-`, allow only `a–z 0–9 - _ .`.
- These addresses are **identifiers, not inboxes**. Password reset is by Admin only.

### 4.2 Roles = Firebase custom claims (set only by server)
Each user's ID token carries: `role` (`superadmin` | `admin` | `teacher` | `student`), `entityId` (their `studentId` or `teacherId`), `mustChange` (boolean).
- Claims are written only by `/api/users/*` using `firebase-admin`. A user cannot change them.
- Firestore Rules read `request.auth.token.*`. API routes read the **verified** token via `verifyIdToken`.
- The `users/{uid}` document mirrors the role for display/admin lists, but **authorization never trusts it or anything the frontend sends**.
- After a role/claim change the server revokes refresh tokens so old tokens expire quickly.

### 4.3 Forced password change
1. Admin creates account with a random password → claim `mustChange: true`.
2. Rules deny everything (except reading own `users` doc) while `mustChange` is true; the UI shows only "Change password".
3. User changes password with Firebase `updatePassword` (requires a fresh login), then calls `POST /api/users/clear-must-change`. The route checks the token is recently authenticated, flips the claim to false, and the app refreshes its token.

### 4.4 Parent access
There is no separate parent account. The family uses the **student's login**, so "a parent can only see their child" holds because the account **is** the child: every rule compares `entityId` to the record's `studentId`.

## 5. Vercel API routes (trusted server code)
Every route: `POST`, JSON, header `Authorization: Bearer <Firebase ID token>`. Steps: (1) verify token, (2) check role + `mustChange` false, (3) validate body with `zod`, (4) run logic using `firebase-admin`, (5) write audit log, (6) return JSON.

| Route | Who | Purpose |
|---|---|---|
| `/api/users/create-student` | admin | Create Auth user + `students` + `users`; return one-time password |
| `/api/users/create-teacher` | admin | Same for teachers |
| `/api/import/students` | admin | Import ≤ 25 rows per request (client sends batches); returns per-row result |
| `/api/users/reset-password` | admin | New random password, set `mustChange` |
| `/api/users/set-active` | admin | Enable/disable Auth user + status |
| `/api/users/clear-must-change` | any signed-in | Clear forced-change claim (see §4.3) |
| `/api/students/update` | admin | Edit student; sync denormalized copies |
| `/api/students/enroll` | admin | Create/update enrollment (section, roll no., electives) |
| `/api/students/withdraw` | admin | Withdraw + disable login |
| `/api/promotion/run` | admin | Bulk promote to next session (batches) |
| `/api/attendance/submit` | teacher (class teacher) | Write section-day doc + per-student monthly docs |
| `/api/attendance/correct` | admin | Correct a submitted day with reason |
| `/api/fees/generate-invoices` | admin | Create monthly invoices (idempotent) |
| `/api/fees/add-line` | admin | Add charge/fine/discount line to an invoice |
| `/api/fees/waive-line` | admin | Waive a fine (reason) |
| `/api/fees/record-payment` | admin | Transaction: add payment, update invoice balance, assign receipt no. |
| `/api/fees/reverse-payment` | admin | Append reversal entry (reason) |
| `/api/exams/publish` · `/unpublish` | admin | Compute results → `publishedResults` |
| `/api/files/upload-url` | admin | Signed R2 PUT URL (type/size checked) |
| `/api/files/download-url` | admin, owner student | Signed R2 GET URL (short-lived) |
| `/api/files/delete` | admin | Delete object + metadata |
| `/api/backup/export` | admin, superadmin | Paged export of one collection per call |

**Vercel-specific rules (to avoid deployment errors)**
- Vite app at repo root, API routes in `/api` as TypeScript files exporting a default handler. Add `vercel.json` with a rewrite so `/admin/...` etc. return `index.html` but `/api/*` is untouched.
- **Keep each route fast** (target < 10 s; free-plan functions have time limits). Anything big is **chunked by the client** (imports 25 users/request, vouchers 100 students/request, backup one collection page per request).
- Server secrets use plain env names (no `VITE_` prefix). Only Firebase's public web config uses `VITE_`.
- `firebase-admin` init must be done once per module and handle the private key's newlines (`replace(/\\n/g, "\n")`) or use a base64 service-account variable.
- Add your Vercel domains (production + preview) to Firebase Auth → *Authorized domains*.
- Set the Vercel function region near users where possible, and R2 CORS to allow only your domain.

## 6. Environment variables
| Name | Where | Secret? |
|---|---|---|
| `VITE_FIREBASE_API_KEY`, `VITE_FIREBASE_AUTH_DOMAIN`, `VITE_FIREBASE_PROJECT_ID`, `VITE_FIREBASE_APP_ID` | Browser | No (public config) |
| `FIREBASE_SERVICE_ACCOUNT_B64` | Server only | **Yes** |
| `R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, `R2_BUCKET` | Server only | **Yes** |
| `LOGIN_EMAIL_DOMAIN` | Server (and `VITE_` copy for display) | No |
| `ALLOWED_ORIGIN` | Server | No |
Separate Firebase projects and R2 buckets for **development** and **production**; never share the production service account locally.

## 7. Files (Cloudflare R2)
- Bucket is **private**. Object keys: `students/{studentId}/photo.jpg`, `students/{studentId}/docs/{docId}-{name}`, `school/logo.png`.
- Upload flow: browser asks API → API validates (admin, content type in `image/jpeg|png|webp|application/pdf`, size ≤ 500 KB photos / 5 MB documents) → returns a 5-minute signed PUT URL → browser uploads directly to R2 → browser confirms; metadata saved in Firestore.
- Photos are resized to ~400 px in the browser before upload (keeps 700 photos far under the free 10 GB).
- Download flow: browser asks API → API checks admin or owner student → returns a short-lived signed GET URL.
- Metadata lives in `students.photoKey` and `studentDocuments`.

## 8. Security architecture
**Layers:** (1) Firebase Auth, (2) role claims, (3) Firestore Rules, (4) API-route checks, (5) private R2 with signed URLs, (6) audit log.
- **Least privilege:** students read only their own records; teachers only their sections; admin everything; nobody but the server writes money/attendance/results/audit data.
- **No privileged credentials in the frontend.**
- **Privilege escalation:** `users` and claims are write-protected from clients; rules ignore any `role` field in client data.
- **Student privacy:** shared documents that mix many students (`attendance`, `marks`) are readable only by admin/teachers; students read per-student copies (`studentAttendance`, `publishedResults`).
- **Rate abuse / bots:** Firebase Auth has built-in throttling; App Check is deferred (optional later, free with reCAPTCHA).
- **Headers:** set `Content-Security-Policy`, `X-Frame-Options`, `Referrer-Policy` in `vercel.json`.
- **Uploads:** type/size whitelist, random object names, never serve from a public URL.

### 8.1 Firestore Rules strategy (sketch — final rules tested in Phase 1)
```
rules_version = '2';
service cloud.firestore {
  match /databases/{db}/documents {
    function ok()        { return request.auth != null && request.auth.token.get('mustChange', false) == false; }
    function role()      { return request.auth.token.get('role', ''); }
    function isAdmin()   { return ok() && (role() == 'admin' || role() == 'superadmin'); }
    function isTeacher() { return ok() && role() == 'teacher'; }
    function isStudent() { return ok() && role() == 'student'; }
    function myId()      { return request.auth.token.get('entityId', ''); }
    function mySections(){ return get(/databases/$(db)/documents/teachers/$(myId())).data.sectionIds; }

    match /users/{uid}      { allow read: if request.auth != null && (request.auth.uid == uid || isAdmin()); allow write: if false; }
    match /students/{id}    { allow read: if isAdmin() || isTeacher() || (isStudent() && myId() == id); allow write: if false; }
    match /enrollments/{id} { allow read: if isAdmin()
                                || (isStudent() && resource.data.studentId == myId())
                                || (isTeacher() && resource.data.sectionId in mySections());
                              allow write: if false; }
    match /studentAttendance/{id} { allow read: if isAdmin() || (isStudent() && resource.data.studentId == myId()); allow write: if false; }
    match /attendance/{id}  { allow read: if isAdmin() || (isTeacher() && resource.data.sectionId in mySections()); allow write: if false; }
    match /invoices/{id}    { allow read: if isAdmin() || (isStudent() && resource.data.studentId == myId()); allow write: if false; }
    match /payments/{id}    { allow read: if isAdmin() || (isStudent() && resource.data.studentId == myId()); allow write: if false; }
    match /publishedResults/{id} { allow read: if isAdmin() || (isStudent() && resource.data.studentId == myId()); allow write: if false; }
    match /marks/{id}       { allow read: if isAdmin() || (isTeacher() && resource.data.sectionId in mySections());
                              allow create, update: if isTeacher() && request.resource.data.sectionId in mySections()
                                  && get(/databases/$(db)/documents/exams/$(request.resource.data.examId)).data.status == 'marking';
                              allow delete: if false; }
    match /auditLogs/{id}   { allow read: if isAdmin(); allow write: if false; }
    // setup data: signed-in read, admin write
    match /{coll}/{id} {
      allow read: if coll in ['settings','sessions','classes','sections','subjects','sectionSubjects','feeTypes','feeStructures','exams'] && ok();
      allow write: if coll in ['settings','sessions','classes','sections','subjects','sectionSubjects','feeTypes','feeStructures','exams','announcements'] && isAdmin();
    }
    // announcements, feeProfiles, teachers, studentDocuments: see 03-Database (per-collection rules)
  }
}
```
Rules are **tested with the Firebase Emulator** before every deploy (a negative test per collection: "student B cannot read student A").

## 9. Data validation
- **Client:** `zod` + `react-hook-form` for friendly errors.
- **Server (authoritative):** every API route re-validates with the same `zod` schemas (shared in `/shared`).
- **Rules:** shape checks for the few direct writes (types, required fields, allowed status values).
- Amounts are **integers in PKR** (no decimals) to avoid rounding errors.
- Dates stored as ISO strings (`YYYY-MM-DD`) for day-level data, Firestore timestamps for events.

## 10. Error handling
- API returns `{ ok: false, code, message }` with proper HTTP status; browser shows a toast with the message and logs the code.
- Standard codes: `UNAUTHENTICATED`, `FORBIDDEN`, `VALIDATION`, `CONFLICT` (duplicate), `NOT_FOUND`, `RATE_LIMITED`, `SERVER`.
- Every screen has loading, empty and error states; retry button on network errors.
- Money and attendance routes are **idempotent** (deterministic IDs / idempotency keys) so a double-click or retry cannot double-post.
- Server errors are logged to the Vercel function logs (no personal data in logs).

## 11. Performance and scalability
- Use deterministic document IDs to avoid read-before-write lookups.
- Paginate tables (25–50 rows); never load all 700 students at once on dashboards.
- Cache with TanStack Query (stale time 1–5 min for setup data).
- Denormalize read-heavy display fields (student name and section on enrollments, invoices) — see 03-Database.
- Dashboard counters are stored (e.g. today's attendance counts on the section-day doc) rather than recomputed.
- Realistic scale: 700 students, ~25–40 sections, ~600 attendance writes per school day, a few thousand invoices per year — comfortably inside free quotas if queries are indexed and paginated.

## 12. Cost and limits (verify current numbers before launch)
| Service | Free allowance (as I understand it — check pricing pages) | School-size risk | If exceeded |
|---|---|---|---|
| Firebase Spark: Firestore | ~1 GiB stored, ~50k reads/day, ~20k writes/day | Low if paginated; bulk invoice generation and backup exports are the heaviest operations | Requests fail until the daily reset |
| Firebase Auth (email/password) | No cost | None | — |
| Cloudflare R2 | 10 GB storage, 1M writes + 10M reads per month, free egress | Very low (photos ≈ tens of MB) | Billed per use; may require a card on file |
| Vercel Hobby | Free, with usage limits | Low | Features pause until the next cycle |
| Domain | Not free (~$10–15/yr) | Optional at launch | — |

**Important:** Vercel's Hobby plan is restricted to non-commercial use in its terms. You chose to proceed on it; if Vercel enforces this, the fallback is Vercel Pro (~$20/month) or moving the same code to another host. Nothing in this architecture locks you to Vercel.
**Postpone:** online payments, SMS/WhatsApp, push notifications, scheduled jobs, timetable.

## 13. Backup and recovery
- **Export Backup (admin panel):** the browser calls `/api/backup/export` once per collection page and assembles one downloadable JSON/ZIP (also CSV for key tables). Photos/documents are exported as a list of R2 keys; the R2 bucket can be copied separately.
- Frequency: monthly and before each session ends/promotion. Store copies off the school computer.
- **Not included:** Firebase Auth passwords. After a total loss, accounts are re-created from student/teacher records and new credentials issued.
- **Restore tool:** separate, admin-only, writes in batches, dry-run first; built and tested in the last phase. A restore is never run casually.
- Free-plan Firestore has no built-in scheduled backups, so this manual export is the safety net; test a restore into a development project before go-live.

## 14. Deployment architecture
```mermaid
flowchart TB
  GH["GitHub repo - dualh-solutions/SDL-portal"] --> V["Vercel project"]
  V --> PROD["Production: portal domain"]
  V --> PREV["Preview deployments per branch"]
  PROD --> FBP["Firebase project - production"]
  PROD --> R2P["R2 bucket - production"]
  PREV --> FBD["Firebase project - development"]
  PREV --> R2D["R2 bucket - development"]
```
Steps are in the deployment guide produced later; Phase 0 in **04-Phases.md** sets all of this up.

## 15. Technical risks and future upgrades
| Risk | Mitigation / upgrade |
|---|---|
| Hobby-plan terms | Move to Vercel Pro or another host |
| Spark daily quota hit during bulk jobs | Chunked jobs, run off-peak; upgrade to Blaze with a budget cap if needed |
| Function time limits on large jobs | Chunking, idempotent retries |
| Firebase free-plan changes | Isolated data-access layer makes migration feasible |
| Losing admin credentials | Recovery Super Admin |
| Future needs (parent portal, timetable, online payments, SMS) | Data model already separates students, enrollments, invoices, payments |
