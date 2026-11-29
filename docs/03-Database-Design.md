# 03 — Database Design (Cloud Firestore)
**Project:** School Management Portal · **Version:** 1.0
Collection names, IDs and field names here are the single source of truth for all other documents.

---

## 1. Design principles (why this isn't a SQL design)
1. **Design for the screens, not for normalization.** Firestore charges per document read and cannot JOIN. Each screen should need a handful of reads, so we **copy small display fields** (e.g. student name on an enrollment) onto the documents screens list.
2. **Top-level collections + deterministic IDs.** IDs are built from meaningful keys (e.g. `2026-27_p-14`). This prevents duplicates (two writes to the same ID overwrite, not duplicate), avoids lookups before writes and lets rules check IDs.
3. **Privacy decides document shape.** Rules cannot hide *fields*, only whole documents. So data that mixes many students (a class attendance sheet, a class marks sheet) is readable only by staff, and **each student gets their own copy** (`studentAttendance`, `publishedResults`) written by the server.
4. **Append-only for money and history.** Invoices/payments are never edited or deleted; corrections are new entries.
5. **Snapshots protect history.** Invoices copy the fee amounts and discount at generation time; promotions create *new* enrollments instead of changing old ones.
6. **Server-owned collections.** Anything marked *(server)* below is written only by Vercel API routes; rules deny client writes.

## 2. Collection map
| Collection | Purpose | Doc ID | Written by |
|---|---|---|---|
| `users` | Login profile and role mirror | `uid` | server |
| `settings` | School profile, grading, counters | fixed: `school`, `grading`, `counters` | admin (counters: server) |
| `sessions` | Academic sessions | `2026-27` | admin |
| `classes` | Class levels (permanent) | slug `grade-5` | admin |
| `sections` | Class sections per session | `{sessionId}_{classId}_{a}` | admin |
| `subjects` | Subject catalogue | slug `mathematics` | admin |
| `sectionSubjects` | Subject + teacher per section | `{sectionId}_{subjectId}` | admin |
| `students` | Permanent student record | normalized admission no. `p-14` | server |
| `studentDocuments` | Metadata of uploaded files | auto | server |
| `teachers` | Teacher/staff record | normalized employee ID `t-007` | server |
| `enrollments` | Student in a session/section | `{sessionId}_{studentId}` | server |
| `attendance` | Section-day sheet (staff only) | `{sectionId}_{YYYY-MM-DD}` | server |
| `studentAttendance` | Per-student month copy | `{sessionId}_{studentId}_{YYYY-MM}` | server |
| `feeTypes` | Charge catalogue | slug `annual-fund` | admin |
| `feeStructures` | Fees per class per session | `{sessionId}_{classId}` | admin |
| `feeProfiles` | Student discounts per session | `{sessionId}_{studentId}` | server |
| `invoices` | Fee vouchers | `{sessionId}_{studentId}_{YYYY-MM}` or `…_misc-{n}` | server |
| `payments` | Payment/reversal ledger | auto | server |
| `exams` | Exam definitions | `{sessionId}_{slug}` | admin |
| `marks` | Marks sheet per exam/section/subject (staff only) | `{examId}_{sectionId}_{subjectId}` | teacher |
| `publishedResults` | Per-student result after publish | `{examId}_{studentId}` | server |
| `announcements` | Notice board | auto | admin |
| `auditLogs` | Action history | auto | server |

`{sectionId}` already contains the session, e.g. `2026-27_grade-5_a`.

## 3. Collections in detail

### `users` — who can sign in
| Field | Type | Notes |
|---|---|---|
| `role` | string | `superadmin` / `admin` / `teacher` / `student` (display mirror only) |
| `entityId` | string | `studentId` or `teacherId` |
| `displayName` | string | |
| `loginEmail` | string | `p-14@cambridge-school.com` |
| `active` | boolean | |
| `mustChange` | boolean | mirror of claim |
| `createdAt`, `createdBy` | timestamp, uid | |
Rules: self or admin read; no client writes.

### `settings`
- `school`: `{name, address, phone, logoKey, currency:"PKR", dueDay:10, currentSessionId}`
- `grading`: `{bands:[{min:90,grade:"A*"},{min:80,grade:"A"},{min:70,grade:"B"},{min:60,grade:"C"},{min:50,grade:"D"},{min:40,grade:"E"},{min:0,grade:"U"}]}`
- `counters`: `{receipt:0, voucher:0}` — incremented only inside server transactions.

### `sessions`
`{name:"2026-27", startDate:"2026-08-01", endDate:"2027-07-31", status:"active"|"archived", isCurrent:true}`
**Managing sessions:** only one `isCurrent`. Starting a new session creates new sections/enrollments; old data is never edited, so history stays intact.

### `classes`
`{name:"Grade 5", order:8, hasElectives:false}` — permanent level (Playgroup, Nursery, Prep, Grade 1–10; configurable).

### `sections` (per session)
`{sessionId, classId, name:"A", displayName:"Grade 5-A", classTeacherId:"t-007", capacity:30}`

### `subjects` and `sectionSubjects`
- `subjects`: `{name:"Mathematics", code:"MATH", isElective:false}`
- `sectionSubjects`: `{sessionId, sectionId, classId, subjectId, subjectName, teacherId, isElective}`
Elective subjects are listed here; **which student takes which elective** lives on the enrollment.

### `students` — permanent record
```json
{
  "admissionNo": "P-14", "uid": "Fb…", "loginEmail": "p-14@cambridge-school.com",
  "fullName": "Ayesha Khan", "gender": "F", "dob": "2018-03-12",
  "guardianName": "Imran Khan", "guardianPhone": "03xx-xxxxxxx", "address": "…",
  "familyId": "fam-khan-imran", "photoKey": "students/p-14/photo.jpg",
  "admissionDate": "2024-08-05", "status": "active",
  "currentSessionId": "2026-27", "currentSectionId": "2026-27_grade-5_a", "currentClassId": "grade-5"
}
```
- `status`: `active` | `withdrawn` | `graduated`.
- `current*` fields are denormalized from the latest enrollment for fast lists.
- Duplicate protection: doc ID = normalized admission number; creation fails if it exists.

### `studentDocuments`
`{studentId, type:"birth-certificate"|"previous-result"|"other", name, r2Key, contentType, size, uploadedBy, uploadedAt}` — admin-only read, plus the owner student.

### `teachers`
`{employeeId:"T-007", uid, loginEmail, fullName, phone, qualification, joiningDate, status:"active", sectionIds:["2026-27_grade-5_a", …], classTeacherOf:"2026-27_grade-5_a"|null}`
`sectionIds` (all sections the teacher teaches or is class teacher of, current session) is maintained by the server and is what Security Rules use to decide which sections a teacher may read.

### `enrollments`
```json
{
  "sessionId": "2026-27", "studentId": "p-14", "admissionNo": "P-14", "studentName": "Ayesha Khan",
  "classId": "grade-5", "sectionId": "2026-27_grade-5_a", "sectionName": "Grade 5-A",
  "rollNo": 14, "electiveSubjectIds": [], "status": "active"
}
```
- **One per student per session** (ID guarantees it). `status`: `active` | `promoted` | `withdrawn` | `held-back`.
- **Assigning students to classes:** set `classId`/`sectionId`; changing section later is an update to this doc (+ the `current*` copy).
- **Roll number is session-specific** and can change; it never appears in the login.

### `attendance` — staff-only sheet
```json
{
  "sessionId": "2026-27", "sectionId": "2026-27_grade-5_a", "date": "2026-10-12",
  "markedBy": "t-007", "submittedAt": "<ts>",
  "records": { "p-14": "P", "p-15": "A", "p-16": "L" },
  "counts": { "P": 27, "A": 2, "L": 1, "LV": 0 }, "corrected": false
}
```
Statuses `P` present, `A` absent, `L` late, `LV` leave. Max ~40 entries → tiny documents.

### `studentAttendance` — the student's own monthly copy
`{studentId, sessionId, month:"2026-10", days:{"12":"P","13":"A"}, present:18, absent:2, late:1, leave:0, workingDays:21}`
Written together with `attendance` in one batch by `/api/attendance/submit`.

### `feeTypes` and `feeStructures`
- `feeTypes`: `{name:"Annual Fund", frequency:"monthly"|"yearly"|"one-time", defaultAmount:3000, active:true}`
- `feeStructures`: `{sessionId, classId, tuitionMonthly:4500, items:[{feeTypeId:"annual-fund", name:"Annual Fund", amount:3000, frequency:"yearly", billMonth:"2026-08"}]}`
Tuition is the same for every student of a class **[confirmed]**.

### `feeProfiles` — discounts per student per session
`{sessionId, studentId, familyId, discounts:[{id:"d1", kind:"sibling", mode:"percent", value:10, appliesTo:"tuition", reason:"2nd child"}]}`
`kind`: `sibling` | `staff-child` | `custom`. `mode`: `percent` | `fixed` (PKR).

### `invoices` — one fee voucher per student per month
```json
{
  "sessionId": "2026-27", "studentId": "p-14", "studentName": "Ayesha Khan", "sectionName": "Grade 5-A",
  "month": "2026-10", "type": "monthly", "voucherNo": "V-000482", "dueDate": "2026-10-10",
  "lines": [
    { "kind": "tuition",  "label": "Tuition Oct 2026", "amount": 4500 },
    { "kind": "discount", "label": "Sibling 10%",      "amount": -450 },
    { "kind": "fine",     "label": "Late fee",         "amount": 200, "waived": false }
  ],
  "total": 4250, "paidTotal": 3000, "balance": 1250, "status": "partial", "createdAt": "<ts>"
}
```
- `kind`: `tuition` | `charge` | `discount` | `fine` | `adjustment`. `status`: `unpaid` | `partial` | `paid` | `void`.
- A waived fine stays on the voucher with `waived:true` (excluded from `total`) so history shows it.
- **Previous dues** are *not* stored as a line (that would double count). The printed voucher shows the sum of `balance` of older unpaid invoices computed at print time.
- `paidTotal`/`balance` are denormalized and changed **only** inside the payment transaction.

### `payments` — append-only ledger
```json
{
  "invoiceId": "2026-27_p-14_2026-10", "studentId": "p-14", "sessionId": "2026-27",
  "type": "payment", "amount": 3000, "method": "cash", "receiptNo": "R-000931",
  "receivedAt": "<ts>", "receivedBy": "adminUid", "note": "", "reversalOf": null
}
```
A mistake is fixed by a `type:"reversal"` entry (negative `amount`, `reversalOf` = original, mandatory `note`).
**Accurate balances:** `balance = total − Σ(payments + reversals)`. The server transaction (1) reads the invoice, (2) validates `amount ≤ balance`, (3) writes the payment, (4) updates `paidTotal`, `balance`, `status`. A report can always recompute from the ledger to detect drift.

### `exams`
`{sessionId, name:"Term 1", slug:"term-1", classIds:["grade-5","grade-6"], startDate, endDate, defaultMaxMarks:100, status:"draft"|"marking"|"locked"|"published"}`
Flow: draft → marking (teachers can enter) → locked (admin reviewed) → published (visible to students). Unpublish returns to `locked`.

### `marks` — staff-only sheet per exam/section/subject
```json
{
  "examId": "2026-27_term-1", "sectionId": "2026-27_grade-5_a", "subjectId": "mathematics", "sessionId": "2026-27",
  "maxMarks": 100, "enteredBy": "t-003", "status": "draft"|"submitted",
  "records": { "p-14": { "marks": 87 }, "p-15": { "absent": true } }
}
```
Electives: only students whose enrollment lists the subject appear on the sheet.

### `publishedResults` — student's own copy, created on publish
```json
{
  "examId": "2026-27_term-1", "studentId": "p-14", "sessionId": "2026-27", "examName": "Term 1",
  "sectionName": "Grade 5-A",
  "subjects": [ { "subjectId":"mathematics","name":"Mathematics","max":100,"obtained":87,"grade":"A" } ],
  "maxTotal": 600, "obtainedTotal": 498, "percentage": 83, "grade": "A", "position": 3, "publishedAt": "<ts>"
}
```
Grades/percentages/positions are computed server-side from `grading` at publish time and frozen.

### `announcements`
`{title, body, audienceKeys:["all"] | ["teachers"] | ["students"] | ["class:grade-5","class:grade-6"], pinned:false, expiresAt, createdBy, createdAt}`
`audienceKeys` makes queries and rules simple (`array-contains-any`).

### `auditLogs`
`{at, actorUid, actorRole, action:"payment.record", entityType:"invoice", entityId:"…", summary:"Rs 3000 cash on V-000482", meta:{…small}}`
Never stores passwords, tokens or full personal records.

## 4. Relationships
```mermaid
erDiagram
  sessions ||--o{ sections : has
  classes ||--o{ sections : has
  sections ||--o{ sectionSubjects : offers
  subjects ||--o{ sectionSubjects : used_in
  teachers ||--o{ sectionSubjects : teaches
  students ||--o{ enrollments : "one per session"
  sections ||--o{ enrollments : contains
  sections ||--o{ attendance : "one per day"
  students ||--o{ studentAttendance : monthly
  students ||--o{ invoices : billed
  invoices ||--o{ payments : paid_by
  exams ||--o{ marks : has
  exams ||--o{ publishedResults : produces
  students ||--o{ publishedResults : owns
  students ||--o| feeProfiles : "per session"
```

## 5. Answers to the required design questions
- **Student–parent relationship:** there is no parent account. The family uses the student's login, so access = `entityId == studentId`. Guardian details are plain fields on `students`.
- **Several children per family:** each child has an account; `familyId` links siblings for sibling discounts and a combined fee view for Admin.
- **Class/section assignment:** via `enrollments` (history-preserving), mirrored on `students.current*`.
- **Academic sessions:** `sessions` + session-scoped `sections`, `sectionSubjects`, `enrollments`, `feeStructures`, `feeProfiles`, `exams`.
- **Preventing duplicates:** deterministic IDs (admission number, `{session}_{student}`, `{section}_{date}`, invoice per month) + server `create` that fails if the doc exists.
- **Historical records:** nothing is deleted on promotion/withdrawal; new session = new enrollment; invoices/payments/results are frozen snapshots.
- **Fee accuracy:** integer PKR, transactional balance updates, reversal entries, recomputable ledger.
- **Avoiding unnecessary duplication:** copy only small display fields (names, section, counts) and only into documents that are listed on screens.
- **Efficient queries:** every list below has a matching index and `limit`.

## 6. Required queries and indexes
| Screen | Query | Index |
|---|---|---|
| Section roster | `enrollments where sectionId == X` | single-field |
| Student list (admin) | `students where status == "active" orderBy fullName limit 50` | composite `status, fullName` |
| Student's invoices | `invoices where studentId == X orderBy month desc limit 12` | composite `studentId, month` |
| Student's payments | `payments where studentId == X orderBy receivedAt desc` | composite `studentId, receivedAt` |
| Invoices for a month | `invoices where sessionId == S and month == M` | composite `sessionId, month` |
| Defaulters | `invoices where sessionId == S and status in ["unpaid","partial"]` | composite `sessionId, status, month` |
| Attendance for a day | `attendance where sectionId == X and date == D` (or direct get by ID) | none (get by ID) |
| Student attendance | get `studentAttendance` by ID for each month | none |
| Student results | `publishedResults where studentId == X` | single-field |
| Notices | `announcements where audienceKeys array-contains-any [...] orderBy createdAt desc limit 20` | composite `audienceKeys, createdAt` |
| Audit | `auditLogs orderBy at desc limit 50` (+ optional `action ==`) | composite `action, at` |

## 7. Security notes per collection group
- **Server-written + student-readable:** `students`, `enrollments`, `studentAttendance`, `invoices`, `payments`, `publishedResults` → rules compare `studentId`/doc ID to `request.auth.token.entityId`.
- **Staff-only shared sheets:** `attendance`, `marks` → admin or a teacher whose `teachers.sectionIds` includes the section; teachers may write `marks` only while `exams.status == "marking"`.
- **Admin-only:** `auditLogs`, `studentDocuments` (+ owner student read), `feeProfiles` (read by owner student allowed; write server).
- **Setup data:** signed-in read, admin write.
- **Everything else defaults to deny.**

## 8. Example write sequences
- **Create student:** API creates Auth user → sets claims → batch-writes `users`, `students`, `enrollments` (if section given), `feeProfiles` (empty) → audit.
- **Submit attendance:** API checks caller is `sections.classTeacherId`, date allowed, doc not already present → batch: `attendance` + N × `studentAttendance` (merge) → audit.
- **Publish exam:** API requires `status == "locked"` → reads all `marks` for the exam → computes → batch-writes `publishedResults` in chunks → sets `exams.status = "published"` → audit.

## 9. Quota awareness (see TRD §12)
Typical daily load: ~35 writes per section-day for attendance across ~30 sections ≈ 1,000 writes; one monthly voucher run ≈ 700 writes; a student dashboard ≈ 10–20 reads. These stay well below the free daily limits, but **bulk jobs (promotion, backup export, voucher generation) should be run in chunks, off-peak.**
