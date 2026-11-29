# 06 — System and User Flows
**Project:** School Management Portal · **Version:** 1.0
Diagrams use Mermaid (render in GitHub, VS Code with a Mermaid extension, or mermaid.live).

---

## 1. Login and forced password change
```mermaid
sequenceDiagram
  actor U as User
  participant B as Browser
  participant FA as Firebase Auth
  participant API as Vercel API
  U->>B: Enter admission no. email and password
  B->>FA: signInWithEmailAndPassword
  FA-->>B: ID token with role, entityId, mustChange
  alt mustChange is true
    B-->>U: Show Change Password only
    U->>B: New password
    B->>FA: updatePassword
    B->>API: POST clear-must-change with ID token
    API->>FA: Verify token is recent then set claim mustChange false
    API-->>B: ok
    B->>FA: Refresh ID token
  end
  B-->>U: Open dashboard for role
```

## 2. Permission verification (every API call)
```mermaid
flowchart TD
  A["Request arrives with Bearer ID token"] --> B{"Token valid?"}
  B -- No --> X1["401 UNAUTHENTICATED"]
  B -- Yes --> C{"mustChange is false?"}
  C -- No --> X2["403 FORBIDDEN"]
  C -- Yes --> D{"Role allowed for this route?"}
  D -- No --> X3["403 FORBIDDEN"]
  D -- Yes --> E{"Ownership check: teacher is class teacher, student owns record"}
  E -- No --> X4["403 FORBIDDEN"]
  E -- Yes --> F["Validate body with zod"]
  F -- Invalid --> X5["400 VALIDATION"]
  F -- Valid --> G["Run logic with firebase-admin"]
  G --> H["Write audit log"]
  H --> I["Return ok"]
```
**Direct Firestore reads** follow the same idea inside Security Rules: check signed-in, `mustChange` false, role, then compare `entityId` or `teachers.sectionIds`.

## 3. Account creation (Admin creates a student)
```mermaid
sequenceDiagram
  actor A as Admin
  participant B as Browser
  participant API as Vercel API
  participant FA as Firebase Auth
  participant FS as Firestore
  A->>B: Fill student form with admission no.
  B->>API: POST create-student
  API->>API: Verify admin and validate and normalize admission no.
  API->>FS: Check students doc does not exist
  API->>FA: createUser with login email and random password
  API->>FA: setCustomUserClaims role student, entityId, mustChange true
  API->>FS: Batch write users, students, enrollment, feeProfile
  API->>FS: Write audit log
  API-->>B: ok with one-time password
  B-->>A: Show credentials to print
```
**Bulk import:** the browser parses the CSV, validates rows, then sends batches of 25 to `/api/import/students`; each batch returns per-row success or error; duplicates fail only their own row.

## 4. Password reset (Admin only)
```mermaid
flowchart LR
  A["Admin opens student Account tab"] --> B["Click Reset password and confirm"]
  B --> C["API verifies admin"]
  C --> D["Auth sets new random password"]
  D --> E["Claim mustChange true and tokens revoked"]
  E --> F["Audit log"]
  F --> G["Show one-time password to Admin"]
```

## 5. File upload to Cloudflare R2 (student photo)
```mermaid
sequenceDiagram
  actor A as Admin
  participant B as Browser
  participant API as Vercel API
  participant R2 as Cloudflare R2
  participant FS as Firestore
  A->>B: Choose photo
  B->>B: Resize to about 400 px and check size
  B->>API: POST upload-url with studentId, type, size
  API->>API: Verify admin and whitelist type and size
  API-->>B: Signed PUT URL valid 5 minutes
  B->>R2: PUT file directly
  R2-->>B: 200
  B->>API: POST confirm
  API->>FS: Save photoKey on student and audit
```

## 6. File download (private)
```mermaid
sequenceDiagram
  participant B as Browser
  participant API as Vercel API
  participant R2 as Cloudflare R2
  B->>API: POST download-url with key
  API->>API: Allow only admin or owner student
  API-->>B: Signed GET URL valid a few minutes
  B->>R2: GET file
  R2-->>B: Image or PDF
```

## 7. Attendance recording
```mermaid
sequenceDiagram
  actor T as Class teacher
  participant B as Browser
  participant FS as Firestore
  participant API as Vercel API
  T->>B: Open Attendance
  B->>FS: Read enrollments for my section
  B-->>T: Roster defaulting to all present
  T->>B: Mark exceptions and Submit
  B->>API: POST attendance/submit with sectionId, date, records
  API->>FS: Verify caller is sections.classTeacherId
  API->>FS: Check attendance doc for that day does not exist
  API->>FS: Batch write attendance and studentAttendance monthly docs
  API->>FS: Audit log
  API-->>B: ok
  Note over API,FS: Later changes only via admin correct with reason
```

## 8. Fee cycle
```mermaid
flowchart TD
  S["Admin sets feeStructures and discounts in feeProfiles"] --> G["Generate monthly vouchers for class or section"]
  G --> I["Invoices created with deterministic IDs and snapshot of tuition, discount"]
  I --> P["Print vouchers"]
  P --> Q["Family pays at school"]
  Q --> R["Admin searches student and records payment"]
  R --> T["Server transaction: validate amount, write payment, update paidTotal and balance, assign receipt no."]
  T --> U["Print receipt"]
  T --> V{"Mistake?"}
  V -- Yes --> W["Reversal entry with reason; balance restored"]
  V -- No --> X["Student sees updated balance"]
  I --> Y["Admin adds fine or charge; may waive fine with reason"]
```

### 8.1 Payment recording detail
```mermaid
sequenceDiagram
  actor A as Admin
  participant B as Browser
  participant API as Vercel API
  participant FS as Firestore
  A->>B: Enter amount and method
  B->>API: POST record-payment with invoiceId, amount, idempotency key
  API->>API: Verify admin and validate
  API->>FS: Start transaction
  FS-->>API: Read invoice and counters
  API->>API: Check amount is at most balance and key not used
  API->>FS: Write payment with next receiptNo
  API->>FS: Update invoice paidTotal, balance, status
  API->>FS: Commit then write audit log
  API-->>B: Payment and receipt data
  B-->>A: Print receipt
```

## 9. Examination and result flow
```mermaid
stateDiagram-v2
  [*] --> draft: Admin creates exam
  draft --> marking: Admin opens marking
  marking --> locked: Admin reviews and locks
  locked --> marking: Admin reopens
  locked --> published: Admin publishes
  published --> locked: Admin unpublishes
```
```mermaid
sequenceDiagram
  actor T as Subject teacher
  actor A as Admin
  participant FS as Firestore
  participant API as Vercel API
  actor S as Student
  T->>FS: Write marks sheet for assigned section and subject while exam is marking
  T->>FS: Submit sheet
  A->>FS: Check completion tracker and lock exam
  A->>API: POST publish
  API->>FS: Read all marks and grading bands
  API->>API: Compute totals, percentage, grade, position
  API->>FS: Write publishedResults per student in chunks
  API->>FS: Set exam status published and audit
  S->>FS: Read own publishedResults
  FS-->>S: Result visible only now
```

## 10. End-of-session promotion
```mermaid
flowchart TD
  A["Admin creates new session and sections"] --> B["Open Promotion tool"]
  B --> C["Dry run: show each student's next class and section"]
  C --> D["Admin marks exceptions: held back, left school"]
  D --> E["Run in chunks"]
  E --> F["Old enrollments set to promoted"]
  E --> G["New enrollments created for new session"]
  E --> H["Grade 10 set to graduated and login disabled"]
  F & G & H --> I["Update students.current fields and teachers.sectionIds"]
  I --> J["Audit log"]
```

## 11. Backup export and restore
```mermaid
flowchart LR
  A["Admin clicks Export Backup"] --> B["Browser requests collection 1 page by page"]
  B --> C["API reads pages with admin SDK"]
  C --> D["Browser assembles file and saves to computer"]
  D --> E["Repeat for each collection"]
  E --> F["Download ZIP with manifest, file list for R2 keys"]
  F -.-> G["Restore tool: choose file, dry run, confirm, batch write to Firestore"]
```

## 12. Notice board
```mermaid
flowchart LR
  A["Admin composes notice and picks audience"] --> B["Stored in announcements with audienceKeys"]
  B --> C["Teachers see notices for teachers or all"]
  B --> D["Students see notices for students, all, or their class"]
```

## 13. Primary user journeys (end to end)
**Admin, first week:** configure session, classes, subjects → import teachers → import students → print credentials → give to families → publish first notice.
**Teacher, a typical day:** log in on phone → Dashboard prompt → mark attendance (under 2 minutes) → later enter marks when an exam is open.
**Parent, a typical month:** log in with child's account → see fee balance → pay at school → check receipt and balance next day → read notices → see results after publish.

## 14. Error and edge flows to remember
- **Double-click submit** on payment or attendance: idempotency key / existing-document check returns the original result, not a duplicate.
- **Teacher not assigned:** API and Rules both deny; UI shows "You are not assigned to this section".
- **Quota or network failure:** UI shows retry; chunked jobs resume from the last successful chunk.
- **Student withdrawn:** login disabled; historical records stay for Admin.
