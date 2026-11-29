# 05 — UI/UX Design
**Project:** School Management Portal · **Version:** 1.0
Goal: a clean, professional dashboard that non-technical staff and parents can use on a phone or a desktop. No decorative animation.

---

## 1. Design principles
1. **Task first.** Each screen answers one question ("Who is absent today?", "How much is due?").
2. **Phone first for teachers and parents; desktop first for admin.** All screens still work on all sizes.
3. **Few clicks for daily jobs.** Attendance in two taps per exception; fee payment from the student's page.
4. **Always show state.** Every list and form has loading, empty, error and success states.
5. **Protect from mistakes.** Confirm destructive actions; show what will happen; allow undo where possible.
6. **Consistency.** One set of components, spacing and wording across all panels.

## 2. Visual language (Tailwind tokens)
| Token | Value | Use |
|---|---|---|
| Primary | `#1D4ED8` (blue-700) | Buttons, links, active nav |
| Primary soft | `#EFF6FF` | Selected rows, badges |
| Neutral text | `#0F172A` / `#475569` | Headings / secondary |
| Border / surface | `#E2E8F0` / `#FFFFFF`, page `#F8FAFC` | Cards, tables |
| Success | `#15803D` | Present, Paid |
| Warning | `#B45309` | Late, Partial |
| Danger | `#B91C1C` | Absent, Overdue, destructive |
| Info | `#0369A1` | Leave, notices |

- **Typography:** Inter (system fallback). Page title 24/32 semibold, section title 18/28 semibold, body 14–16/24, table text 14. Numbers (money) use tabular figures and `Rs 4,500` format (no decimals).
- **Spacing:** 4-px scale; page padding 16 (mobile) / 24 (desktop); card padding 16–24; radius 8; subtle 1-px borders instead of heavy shadows.
- **Status is never colour-only:** badges also carry text ("Absent") and icons for accessibility.
- **Motion:** only 150 ms fades for modals/toasts; respect `prefers-reduced-motion`.

## 3. Layout and navigation
- **Desktop (≥ 1024 px):** fixed left sidebar (240 px) with logo, grouped menu, user menu at bottom; top bar with page title, current session, search.
- **Tablet (640–1023 px):** collapsible sidebar (icon rail).
- **Mobile (< 640 px):** top bar + **bottom tab bar** (4–5 key destinations) for Teacher and Student; Admin uses a drawer menu. Tables become **stacked cards**.
- Breadcrumbs on admin detail pages; a visible "Back" on mobile.

### Menus by role
| Admin | Teacher | Student/Parent |
|---|---|---|
| Dashboard · Students · Teachers · Classes & Sessions · Attendance · Fees · Exams & Results · Notices · Reports · Settings · Audit Log · Backup | Dashboard · My Classes · Attendance · Marks · Notices | Home · Attendance · Fees · Results · Notices · Profile |

## 4. Screens by role

### 4.1 Common
Login · Change password (forced on first login) · Profile · 403/404 pages · "Account deactivated" message.

### 4.2 Admin
| Screen | Key elements |
|---|---|
| **Dashboard** | Cards: students (active), today's attendance % by class, fees collected this month, outstanding total, exams in progress; recent notices; quick actions (Add student, Generate vouchers, Record payment) |
| **Students list** | Search by name/admission no., filters (class, section, status), paginated table, "Import CSV" |
| **Student detail** | Tabs: Profile · Enrollment · Attendance · Fees · Results · Documents · Account (reset password, deactivate) |
| **Import wizard** | 1 Upload → 2 Map columns → 3 Preview with errors → 4 Import progress → 5 Credentials printout |
| **Teachers** | List, detail with assignments, account actions |
| **Classes & Sessions** | Session switcher; sections table with class teacher; subject assignments |
| **Attendance (admin)** | Pick date/section; view sheet; "Correct" with reason; monthly summary |
| **Fees** | Tabs: Structures · Vouchers (generate/print) · Collect payment · Defaulters · Reports |
| **Collect payment** | Search student → shows open vouchers and previous dues → amount, method → confirm → receipt print |
| **Exams & Results** | Exam list with status chips; marks completion tracker per section; Lock; Publish/Unpublish; report cards print |
| **Notices** | Compose with audience picker; pinned/expiry |
| **Reports** | Enrollment, attendance, fee collection, outstanding, results; CSV export |
| **Settings** | School profile/logo, grading bands, fee types, current session |
| **Audit Log** | Filter by date/action/actor |
| **Backup** | Export button with progress; last export date; restore (guarded) |

### 4.3 Teacher
| Screen | Key elements |
|---|---|
| **Dashboard** | "Today's attendance" prompt (if class teacher and not yet marked), my sections, pending marks sheets, latest notices |
| **My Classes** | Sections taught, rosters (name, roll no., photo) |
| **Attendance** | Date (today default), roster with large P/A/L/LV segmented buttons, "Mark all present" default, counts, Submit with confirmation |
| **Marks** | Pick exam → section → subject; spreadsheet-like entry (Tab/Enter moves down), absent checkbox, validation vs max marks, Save draft / Submit |

### 4.4 Student / Parent
| Screen | Key elements |
|---|---|
| **Home** | Child's name, class, photo; this month's fee balance; attendance % this month; latest 3 notices; "Results available" banner when published |
| **Attendance** | Month calendar with coloured dots + summary |
| **Fees** | Current voucher with Print; list of vouchers; payment history with receipts; total balance |
| **Results** | Published exams list → report card view with Print |
| **Notices** | List with unread highlight |

## 5. Wireframes (key screens)

**Teacher — Attendance (mobile)**
```
┌──────────────────────────┐
│ ← Grade 5-A · 12 Oct     │
│ Present 27  Absent 2  Late 1 │
├──────────────────────────┤
│ 1  Ayesha Khan           │
│    [P] [A] [L] [LV]      │
│ 2  Bilal Ahmed           │
│    [P] [A] [L] [LV]      │
│ …                        │
├──────────────────────────┤
│ [ Mark all present ]     │
│ [      Submit      ]     │
└──────────────────────────┘
```

**Admin — Collect payment (desktop)**
```
┌ Sidebar ┬─────────────────────────────────────────────┐
│         │ Collect payment                             │
│         │ [ Search name / admission no.       ]       │
│         │ Ayesha Khan · P-14 · Grade 5-A              │
│         │ ┌ Open vouchers ───────────────┐ ┌ Summary ┐│
│         │ │ Oct 2026  Total 4,250 Bal 1,250│ │Due 1,250││
│         │ │ Sep 2026  Total 4,500 Bal 0 ✓  │ │Prev  0  ││
│         │ └────────────────────────────────┘ └─────────┘│
│         │ Amount [ 1,250 ]  Method (•Cash ○Bank) Note [ ]│
│         │ [ Record payment & print receipt ]            │
└─────────┴─────────────────────────────────────────────┘
```

**Student — Home (mobile)**
```
┌──────────────────────────┐
│ [photo] Ayesha Khan      │
│ Grade 5-A · Roll 14      │
├──────────────────────────┤
│ Fees due        Rs 1,250 │
│ Attendance (Oct)    92%  │
├──────────────────────────┤
│ 🔔 Term 1 results are out │
│ Notices                  │
│  • Winter break dates    │
├──────────────────────────┤
│ Home Attend. Fees Results│
└──────────────────────────┘
```

## 6. Components (build once, reuse)
Button (primary/secondary/danger, loading) · TextField · Select · DatePicker · SegmentedControl (attendance) · DataTable (sort, paginate, responsive card mode) · Badge/StatusChip · Card/StatCard · Modal/ConfirmDialog · Drawer · Tabs · Toast · EmptyState · ErrorState (with retry) · Skeleton · FileUpload (photo with preview/resize) · PrintLayout (voucher, receipt, report card) · SearchBox with debounce · PageHeader with breadcrumb.

## 7. Forms and tables
- Labels above fields, helper text below, errors in text next to the field (not colour only), required marked with "*".
- Inline validation on blur; summary of errors on submit; disable submit while saving.
- Money fields accept digits only and show thousands separators.
- Tables: sticky header, 25–50 rows/page, column visibility on desktop, row actions in a "⋯" menu; on mobile show 2–3 key fields per card.

## 8. States and feedback
| State | Pattern |
|---|---|
| Loading | Skeleton rows/cards (not spinners for lists) |
| Empty | Icon + one sentence + primary action ("No students yet — Import CSV") |
| Error | Plain-language message + Retry; technical code in small text |
| Success | Toast (auto-dismiss 4 s); long-running jobs show progress bar with counts |
| Offline | Banner "You're offline — changes can't be saved" |
| Destructive | Confirm dialog naming the object ("Reverse payment R-000931 of Rs 3,000?") with a required reason where audited |

## 9. Print layouts
- **Fee voucher:** school logo/name, voucher no., student/class, month, line items, discounts, fines, previous dues, total payable, due date, bank/cash instructions; A4 portrait, optionally 2-copy (office/student) on one page.
- **Receipt:** receipt no., date, student, voucher no., amount, method, balance after payment; A5 or half-page.
- **Report card:** school header, student photo/info, exam, subject table (max, obtained, grade), totals, percentage, position, remarks area, signature lines.
- Print CSS hides navigation, uses black-and-white-friendly styling, avoids page breaks inside tables.

## 10. Accessibility
Keyboard reachable controls with visible focus rings · minimum 44×44 px touch targets · contrast ≥ 4.5:1 · form inputs have associated labels · status conveyed by text + icon · tables have header cells · modals trap focus and close with Esc · language set to English.

## 11. Content and tone
Simple English, short sentences. Use school words: "Voucher", "Receipt", "Admission No.", "Section". Currency always `Rs` with commas. Dates `12 Oct 2026`.

## 12. Responsive behaviour summary
| Breakpoint | Change |
|---|---|
| < 640 | Bottom tabs (teacher/student), cards instead of tables, full-width buttons |
| 640–1023 | Icon rail sidebar, two-column forms |
| ≥ 1024 | Full sidebar, multi-column dashboards, data tables |
