# 01 — Product Requirements Document (PRD)
**Project:** School Management Portal (Cambridge school, Playgroup–Grade 10)
**Version:** 1.0 · **Status:** Draft for approval

Legend: **[C]** = confirmed by you · **[R]** = my recommendation · **[A]** = assumption (please correct) · **[O]** = optional / later

---

## 1. Overview
A web portal that replaces paper registers and spreadsheets for daily school operations: student and teacher records, class attendance, fee vouchers and payments, exams and result publishing, and a notice board. Three panels: **Admin**, **Teacher**, **Student** (the student login is shared with the parent because pupils are young). **[C]**

## 2. Problem statement
Attendance, fees and results are recorded on paper or in spreadsheets. This causes slow fee follow-up, arithmetic mistakes in balances, no audit trail, hard-to-find history, and delays in producing report cards. Parents have no self-service view of attendance, fees or results.

## 3. Objectives
1. One reliable record per student across years (admission → graduation).
2. Teachers mark attendance and enter marks in minutes, from any device.
3. Fee balances that are always correct, with printable vouchers and receipts.
4. Results that parents see only after admin publishes them.
5. Near-zero recurring software cost; secure by design. **[C]**

## 4. Target users and personas
| Role | Who | Count | Key needs |
|---|---|---|---|
| **Admin** | The single school administrator **[C]** | 1 | Full daily control: people, classes, fees, exams, notices |
| **Super Admin (recovery)** | School owner, recovery-only account **[C]** | 1 | Regain control if admin is lost; rarely used |
| **Teacher** | Class teachers and subject teachers | 10–20 | Mark attendance (class teacher only), enter marks, view own classes |
| **Student / Parent** | One login per student, used by family **[C]** | 500–700 | View attendance, fees, results, notices |

**Personas**
- *Admin (Mr. Raza):* non-technical, works on a desktop/laptop at the office, needs speed and fewer clicks.
- *Teacher (Ms. Sana):* uses a phone between lessons, class teacher of Grade 5-A.
- *Parent (Mrs. Khan):* uses her child's login on a phone, checks fees and results, limited technical skill.

## 5. Scope
### In scope (v1)
Authentication and account management · school setup (sessions, classes, sections, subjects) · students and teachers · enrollment with electives · daily attendance · fees (structure, vouchers, discounts, fines, payments, receipts, defaulters) · exams, marks, grading, publishing, report cards · in-app notice board · dashboards and basic reports · audit log · backup export · file uploads (photos, documents).

### Out of scope (v1)
Online payments (JazzCash/Easypaisa/card) **[C: manual first]** · SMS/WhatsApp/email automation **[C]** · timetable **[C: later]** · separate Parent and Accountant roles **[C]** · multi-branch / multi-school · payroll, library, transport, inventory · native mobile apps · Urdu / right-to-left UI **[C: English only]**.

## 6. Assumptions and dependencies
- **[A]** One campus. **[A]** Academic session runs **August–July**. **[A]** Class list: Playgroup, Nursery, Prep, Grade 1–10 (configurable). **[A]** Sections A/B… configurable per class. **[A]** Fee due date default is the 10th of each month (configurable). **[A]** Cambridge-style letter grades (A*–U) with configurable bands.
- **Dependency:** the school owner supplies student and teacher data and **permanent admission numbers** later; until then we build with sample data.
- **Dependency:** domain for login emails is a placeholder (`cambridge-school.com`) until a real domain is bought; accounts are identifiers, not real inboxes.
- **Dependency:** Firebase (Auth, Firestore), Vercel (hosting + API routes), Cloudflare R2 (files).

## 7. Functional requirements

### A. Authentication and accounts
| ID | Requirement |
|---|---|
| FR-AUTH-01 | Login with email + password. Student email = `<admissionNo>@<school domain>` **[C]** |
| FR-AUTH-02 | Only Admin creates accounts and hands out initial credentials **[C]**; no self-registration |
| FR-AUTH-03 | First login forces a password change before anything else is accessible |
| FR-AUTH-04 | Admin resets passwords (no email reset, since addresses are not real inboxes) **[C]** |
| FR-AUTH-05 | Admin can deactivate/reactivate any account; deactivated users cannot sign in |
| FR-AUTH-06 | Roles are assigned server-side only; the frontend never decides a role |
| FR-AUTH-07 | A recovery Super Admin account exists and is held by the school owner **[C]** |

### B. Students
| ID | Requirement |
|---|---|
| FR-STU-01 | Register a student (admission no., name, gender, date of birth, guardian name/phone, address, admission date) |
| FR-STU-02 | Admission number is permanent and unique; duplicates are rejected |
| FR-STU-03 | Photo and documents upload (stored in R2), visible to Admin and the student only |
| FR-STU-04 | Bulk import from CSV/Excel with preview and per-row error report |
| FR-STU-05 | Optional `familyId` groups siblings for discounts and combined fee view (no shared login) **[R]** |
| FR-STU-06 | Statuses: active, withdrawn, graduated; withdrawal disables login but keeps history |
| FR-STU-07 | End-of-session promotion (bulk, with exceptions for held-back students) |

### C. Teachers
| ID | Requirement |
|---|---|
| FR-TCH-01 | Teacher profile (employee ID, name, phone, qualification, joining date, status) |
| FR-TCH-02 | Assign class-teacher role per section; assign subjects per section |
| FR-TCH-03 | Teacher account created by Admin |

### D. Academic structure
| ID | Requirement |
|---|---|
| FR-ACD-01 | Academic sessions (e.g. 2026-27), one marked current |
| FR-ACD-02 | Classes and sections per session; class teacher per section |
| FR-ACD-03 | Subjects; subjects flagged elective where applicable |
| FR-ACD-04 | Enrollment per student per session with section, roll number and **chosen electives** **[C]** |

### E. Attendance
| ID | Requirement |
|---|---|
| FR-ATT-01 | Attendance is marked **once per day by the class teacher** **[C]** |
| FR-ATT-02 | Statuses: Present, Absent, Late, Leave |
| FR-ATT-03 | Default "all present"; teacher toggles exceptions; submit once |
| FR-ATT-04 | Only Admin can correct a submitted day (reason required, audited) |
| FR-ATT-05 | Student sees own attendance history and monthly percentage |
| FR-ATT-06 | Admin/teacher monthly class summary and absentee list |

### F. Fees (manual recording first) **[C]**
| ID | Requirement |
|---|---|
| FR-FEE-01 | One tuition fee per class per session; extra charges as separate fee types (admission, annual, books, etc.) **[C]** |
| FR-FEE-02 | Per-student discounts (sibling, staff-child, custom) as percent or fixed, with a reason **[C]** |
| FR-FEE-03 | Generate monthly vouchers for a class/section/all; safe to re-run (no duplicates) |
| FR-FEE-04 | Add one-off charges and **fines** to a student; fines can be waived with a reason **[C]** |
| FR-FEE-05 | Record payments (cash/bank), including partial payments; receipt number auto-assigned |
| FR-FEE-06 | Payments are never edited or deleted; mistakes are corrected by a reversal entry with a reason |
| FR-FEE-07 | Previous unpaid balances appear on the current voucher |
| FR-FEE-08 | Printable fee voucher and payment receipt from the browser **[C]** |
| FR-FEE-09 | Defaulter and collection reports; student sees own vouchers, payments and balance |
| FR-FEE-10 | Currency: PKR |

### G. Exams and results
| ID | Requirement |
|---|---|
| FR-EXM-01 | Admin creates exams (3–4 per year) **[C]** for chosen classes |
| FR-EXM-02 | Teachers enter marks per subject for their assigned sections **[C]** |
| FR-EXM-03 | Absent students recorded separately from zero marks |
| FR-EXM-04 | Grades by configurable bands; total, percentage, class position |
| FR-EXM-05 | Marks are invisible to students until Admin **publishes** the exam **[C]**; Admin can unpublish |
| FR-EXM-06 | Printable report card; result history per student |

### H. Notice board
| ID | Requirement |
|---|---|
| FR-NTC-01 | Admin posts notices to everyone, teachers only, students only, or specific classes **[C]** |
| FR-NTC-02 | Pinned and expiring notices; no SMS/WhatsApp/push in v1 **[C]** |

### I. Reports, settings, audit, backup
| ID | Requirement |
|---|---|
| FR-RPT-01 | Enrollment, attendance, fee collection, outstanding fees, results summaries (export CSV) |
| FR-SET-01 | School profile/logo, grading bands, fee types, current session |
| FR-AUD-01 | Audit log of: account actions, student/teacher changes, fee and payment actions, attendance corrections, publish/unpublish, promotions, backups |
| FR-BAK-01 | Admin "Export Backup" button downloads all data as files **[C]**; restore is a separate, controlled tool **[C: re-upload when needed]** |

## 8. Non-functional requirements
| Area | Requirement |
|---|---|
| Security | Server-verified roles; Firestore Security Rules; no secrets in browser; students see only their own data; HTTPS only |
| Privacy | Student photos/documents never public; short-lived signed URLs |
| Performance | Lists load in under 2 s on a mid-range phone on 4G; paginated tables |
| Availability | Best effort on free tiers; no 24/7 guarantee |
| Usability | Works on phone, tablet, desktop; usable by non-technical staff; clear empty/loading/error states |
| Maintainability | TypeScript, consistent folder structure, tests for rules and fee maths |
| Cost | Stay inside free quotas; document every limit that could stop service |
| Data integrity | Fee balances computed server-side in transactions; deterministic IDs prevent duplicates |

## 9. Business rules
1. Admission number is unique and never reused.
2. A student has at most one enrollment per session.
3. Attendance may be marked only by the section's class teacher, only for today or the admin-allowed date range, and only once; later changes need Admin.
4. Teachers can enter marks only for sections/subjects assigned to them, and only while the exam is not locked.
5. Students can read results only from published exams.
6. Payments and invoices are append-only; balance = invoice total − sum of valid payments.
7. A discount is a snapshot on the invoice at generation time; later changes do not alter old invoices.
8. A withdrawn student's login is disabled, and records are kept.
9. Every sensitive admin action writes an audit entry.
10. Grade bands default: A* ≥ 90, A ≥ 80, B ≥ 70, C ≥ 60, D ≥ 50, E ≥ 40, U < 40 (editable).

## 10. User stories (examples)
- As **Admin**, I import 600 students from a spreadsheet so I don't type them one by one.
- As **Admin**, I generate October vouchers for Grade 3 and print them.
- As **Admin**, I record a partial payment and print a receipt.
- As **Admin**, I publish Term 1 results so parents can see them.
- As a **class teacher**, I mark attendance for my section in under two minutes.
- As a **subject teacher**, I enter Maths marks for Grade 8-B and submit them.
- As a **parent**, I log in with my child's account and see this month's fee balance.
- As a **parent**, I see results only after the school publishes them.

## 11. User journeys (summary)
Detailed diagrams are in **06-Flows.md**.
1. *Onboarding:* Admin creates student → credentials printed → family logs in → forced password change → dashboard.
2. *Monthly fees:* Admin generates vouchers → prints → family pays at school → Admin records payment → receipt printed → balance updates.
3. *Exam cycle:* Admin creates exam → teachers enter marks → Admin reviews → publishes → students view/print report card.

## 12. Acceptance criteria (samples)
- **AUTH:** A student cannot open any page before changing the initial password; a deactivated account cannot sign in.
- **ATT:** A teacher who is not the section's class teacher cannot submit attendance for it (server rejects).
- **FEE:** Generating vouchers twice for the same month creates no duplicates; recording payments of 3,000 then 2,000 on a 5,000 invoice yields status *paid* and balance 0; a reversal restores the balance.
- **RES:** Before publish, a student reading `publishedResults` for that exam gets "permission denied".
- **PRIVACY:** Student A cannot read Student B's invoices, attendance, results or files.
- **IMPORT:** A CSV with a duplicate admission number reports that row as failed and imports the rest.

## 13. Success metrics
- 100% of daily attendance recorded digitally within 1 month of go-live.
- Fee balance disputes drop (target: near zero arithmetic errors).
- Admin generates a month's vouchers in under 10 minutes.
- 80% of families have logged in within the first term.
- Monthly cost stays within free quotas.

## 14. Risks (summary; see TRD for detail)
| Risk | Mitigation |
|---|---|
| Vercel Hobby is "non-commercial" per Vercel's terms; this is a client project | Accepted by you for now; upgrade path to Vercel Pro (~$20/mo) or move hosting without code changes |
| Free-tier quota exhausted (Firestore daily reads/writes) | Efficient queries, pagination, usage monitoring (see TRD §12) |
| Single admin = single point of failure | Recovery Super Admin account **[C]** |
| Lost data | Regular Export Backup; restore tool tested before go-live |
| Weak initial passwords handed to families | Generated random passwords, forced change at first login |
