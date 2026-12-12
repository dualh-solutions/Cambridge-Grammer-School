# UI-Design.md — Cambridge School Management Portal

> **Audience:** the coding agent (Google Antigravity) implementing the redesign.
> **Goal:** move the portal from a flat, utilitarian MVP to a modern, polished, professional school portal in the school's **dark blue** brand.
> **Hard rule:** this is a **visual-only** redesign. Do **not** change backend APIs, Vercel API routes, Firestore schemas/queries, routes, form field names, TanStack Query hooks, validation logic, or business logic. Presentation (JSX structure, class names, new presentational components) is what changes.

---

## 0. How to use this file

1. Work in the order of **Section 11 (Implementation Plan)**. Finish and verify each phase before the next.
2. Keep every existing prop API on `src/components/ui/*`. Restyle in place; add new optional props/variants rather than renaming or removing anything.
3. Keep every existing token name in `tailwind.config.js` (`primary`, `primary-soft`, `surface`, `surface-page`, `ink`, `ink-muted`, `border`, `status-*`). Extend them (Section 2) so existing class names such as `bg-primary-soft`, `text-ink-muted`, `border-border`, `text-status-danger` keep working.
4. Do not add features. Anything that implies new data (notification bell, trends with no source data, search that hits a new endpoint) is **out of scope**. Where this file says "trend", show it **only if the value is already computed on the page**; otherwise show a plain secondary line.
5. If a Lucide icon name in this file does not exist in the installed version, pick the nearest equivalent. Do not hand-draw a replacement unless nothing fits.

---

## 1. Brand direction

**Personality:** trustworthy, calm, academic, and warm — a Cambridge-curriculum school, not a startup dashboard. Deep navy carries authority; a restrained gold accent adds a quiet "crest" feeling; generous whitespace and clear numbers keep it usable for busy admins, teachers on phones, and parents.

**Design principles**

- **Navy is the frame, white is the work surface.** Navy appears in the sidebar/top bars, the student hero banner, the login brand panel, and primary buttons. Content areas stay light and airy.
- **One memorable moment per role.** Admin → the dark sidebar with the gold active marker. Teacher → the large tap-friendly attendance buttons. Student/Parent → the navy hero banner with the child's name. Everything else stays quiet.
- **Gold is a highlight, not a color scheme.** Use it only for: active-nav indicator, avatar ring, current-step marker, the selected bottom-tab indicator. Never for large fills or body text.
- **Numbers are first-class.** PKR amounts, marks, percentages, and counts use tabular numerals and sit right-aligned in tables.
- **Hierarchy through different treatments, not repetition.** Page → section card → nested sunken panel. Not identical bordered boxes everywhere.
- **Plain language.** Sentence case everywhere. Buttons say what happens ("Save changes", "Collect payment"). Do not rewrite existing user-facing strings unless they are clearly unclear; do not use ALL-CAPS labels or tracked-out eyebrows.
- **Light theme only.** No dark mode in this pass.

> **Brand color note:** the hex values below are a carefully-tuned navy scale, not sampled from the school logo. If the logo's navy differs, change only `primary.700/800/900/950` (and the two gradient stops in Section 2). Everything else derives from those.

---

## 2. Design tokens — `tailwind.config.js`

Replace the `theme.extend` block with the following (merge with any existing `content`, `plugins`, etc.).

```js
/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        // Brand navy scale. DEFAULT is the main action/brand color.
        primary: {
          DEFAULT: '#183A82', // 700
          soft: '#EEF3FC', // kept for backward compatibility (== 50)
          50: '#EEF3FC',
          100: '#DCE6F8',
          200: '#B9CDF0',
          300: '#8DAAE3',
          400: '#5A82D0',
          500: '#3A62B8',
          600: '#254B9C',
          700: '#183A82',
          800: '#112C66',
          900: '#0B1F4B', // sidebar / top bars
          950: '#071536', // login panel, deepest surfaces
        },
        // Gold accent. Highlights only.
        accent: {
          50: '#FFF8E6',
          100: '#FDEBB8',
          200: '#F9DA85',
          300: '#F5C85A',
          400: '#F2B93B',
          500: '#E3A21A',
          600: '#C2850B',
          700: '#9A6508',
        },
        surface: {
          DEFAULT: '#FFFFFF',
          page: '#F4F6FA', // app background (slightly blue-tinted)
          sunken: '#EEF1F6', // nested panels, table headers, segmented controls
        },
        ink: {
          DEFAULT: '#0E1A33',
          muted: '#55627A', // secondary text (>= 4.5:1 on white)
          subtle: '#77829A', // placeholders, disabled, decorative only
        },
        border: {
          DEFAULT: '#E3E8F0',
          strong: '#CBD3E1', // input borders, secondary button borders
        },
        status: {
          success: { DEFAULT: '#15803D', soft: '#ECFDF3', line: '#B7E4C7' },
          warning: { DEFAULT: '#B45309', soft: '#FFF6E5', line: '#F5D9A6' },
          danger: { DEFAULT: '#B42318', soft: '#FEF0EE', line: '#F6C5BE' },
          info: { DEFAULT: '#0369A1', soft: '#E8F4FB', line: '#B5D9EE' },
        },
      },
      borderColor: { DEFAULT: '#E3E8F0' }, // so a bare `border` uses our border color
      fontFamily: {
        sans: [
          '"Manrope Variable"',
          'Manrope',
          'system-ui',
          '-apple-system',
          'Segoe UI',
          'Roboto',
          'sans-serif',
        ],
        display: ['"Newsreader Variable"', 'Newsreader', 'Georgia', 'Cambria', 'serif'],
      },
      fontSize: {
        // [size, { lineHeight, letterSpacing, fontWeight }]
        caption: ['12px', { lineHeight: '16px' }],
        small: ['13px', { lineHeight: '18px' }],
        body: ['14px', { lineHeight: '22px' }],
        lead: ['16px', { lineHeight: '24px' }],
        h3: ['15px', { lineHeight: '22px', fontWeight: '700' }],
        h2: ['18px', { lineHeight: '26px', fontWeight: '700' }],
        h1: ['28px', { lineHeight: '34px', letterSpacing: '-0.01em', fontWeight: '600' }],
        stat: ['30px', { lineHeight: '36px', letterSpacing: '-0.02em', fontWeight: '700' }],
      },
      borderRadius: {
        sm: '6px', // chips, small badges, checkboxes
        DEFAULT: '8px',
        md: '10px', // buttons, inputs, selects
        lg: '14px', // cards, tables
        xl: '20px', // modals, login card, hero banners
        '2xl': '28px',
      },
      boxShadow: {
        xs: '0 1px 2px rgba(11,31,75,0.06)',
        card: '0 1px 2px rgba(11,31,75,0.05), 0 4px 12px -2px rgba(11,31,75,0.06)',
        lift: '0 2px 4px rgba(11,31,75,0.06), 0 10px 24px -6px rgba(11,31,75,0.14)',
        pop: '0 12px 32px -8px rgba(11,31,75,0.22), 0 2px 6px rgba(11,31,75,0.08)',
      },
      backgroundImage: {
        'brand-gradient': 'linear-gradient(135deg,#112C66 0%,#183A82 55%,#254B9C 100%)',
        'sidebar-gradient': 'linear-gradient(180deg,#0B1F4B 0%,#071536 100%)',
      },
      keyframes: {
        shimmer: {
          '0%': { backgroundPosition: '200% 0' },
          '100%': { backgroundPosition: '-200% 0' },
        },
        'fade-in': { from: { opacity: '0' }, to: { opacity: '1' } },
        'modal-in': {
          from: { opacity: '0', transform: 'translateY(8px) scale(0.98)' },
          to: { opacity: '1', transform: 'translateY(0) scale(1)' },
        },
        'sheet-in': { from: { transform: 'translateY(100%)' }, to: { transform: 'translateY(0)' } },
        'toast-in': {
          from: { opacity: '0', transform: 'translateY(-8px)' },
          to: { opacity: '1', transform: 'translateY(0)' },
        },
      },
      animation: {
        shimmer: 'shimmer 1.6s linear infinite',
        'fade-in': 'fade-in 150ms ease-out both',
        'modal-in': 'modal-in 180ms cubic-bezier(0.16,1,0.3,1) both',
        'sheet-in': 'sheet-in 220ms cubic-bezier(0.16,1,0.3,1) both',
        'toast-in': 'toast-in 180ms ease-out both',
      },
    },
  },
  plugins: [],
};
```

### Color usage cheat-sheet

| Role                                                | Token                                                    | Use                                                  |
| --------------------------------------------------- | -------------------------------------------------------- | ---------------------------------------------------- |
| App background                                      | `bg-surface-page`                                        | `<body>` / layout main area                          |
| Card / table / modal                                | `bg-white` (`bg-surface`)                                | Work surfaces                                        |
| Nested panel, table header, segmented-control track | `bg-surface-sunken`                                      | Inside cards                                         |
| Brand bars                                          | `bg-primary-900` / `bg-sidebar-gradient`                 | Sidebar, teacher/student top bar                     |
| Primary action                                      | `bg-primary` → hover `bg-primary-800`                    | Main button per view                                 |
| Selected/soft brand tint                            | `bg-primary-50`, `border-primary-100`                    | Active rows, banners, icon chips                     |
| Focus ring                                          | `ring-primary-500` (+ `ring-primary-100` halo on inputs) | All interactive elements                             |
| Highlight                                           | `accent-400/500`                                         | Active-nav marker, avatar ring, current stepper step |
| Body text                                           | `text-ink`                                               |                                                      |
| Secondary text                                      | `text-ink-muted`                                         |                                                      |
| Placeholder / disabled                              | `text-ink-subtle`                                        | Never for essential information                      |

**Attendance status colors** (always paired with a letter/label — never color alone):
`P` Present → `status-success` · `A` Absent → `status-danger` · `L` Late → `status-warning` · `LV` Leave → `status-info`.

---

## 3. Typography, spacing, elevation

### 3.1 Fonts (CSP-safe: self-hosted via npm, bundled by Vite)

`vercel.json` allows `font-src 'self' data:`, so **do not** use Google Fonts links. Install fontsource packages; Vite emits the `.woff2` files under `/assets` (served from `'self'`).

```bash
npm i @fontsource-variable/manrope @fontsource-variable/newsreader lucide-react
```

In `src/main.tsx` (top of file, before `index.css`):

```ts
import '@fontsource-variable/manrope'; // UI + body + numbers
import '@fontsource-variable/newsreader'; // display serif, sparingly
import './index.css';
```

Remove any `<link>` to external font hosts from `index.html`.

**Pairing and roles**

- **Manrope** (sans, variable) — all UI, body, tables, forms, numbers. Geometric but friendly; clear digits.
- **Newsreader** (serif, variable) — **display only**: page titles (`h1`), login heading, student hero name, 403/404 headings, report-card screen headings. This gives the "Cambridge" academic character. Do **not** use it for buttons, tables, labels, or body.

If after install the digits in Manrope are not visibly tabular (aligned columns), also add `font-feature-settings: "tnum" 1, "lnum" 1;` to the `.tabular` utility in Section 3.4. If still unsatisfying, fall back to `font-family: ui-sans-serif, system-ui` for numeric cells only.

### 3.2 Type scale

| Token (class)            | Size/Line                                         | Weight  | Font       | Use                                  |
| ------------------------ | ------------------------------------------------- | ------- | ---------- | ------------------------------------ |
| `text-h1 font-display`   | 28/34 (24/30 on mobile via `text-2xl sm:text-h1`) | 600     | Newsreader | Page titles                          |
| `text-h2`                | 18/26                                             | 700     | Manrope    | Section / card titles, modal titles  |
| `text-h3`                | 15/22                                             | 700     | Manrope    | Sub-section titles, list item titles |
| `text-lead`              | 16/24                                             | 500     | Manrope    | Intro copy, hero secondary text      |
| `text-body`              | 14/22                                             | 400/500 | Manrope    | Default body, table cells, inputs    |
| `text-small`             | 13/18                                             | 500     | Manrope    | Labels, helper text, secondary info  |
| `text-caption`           | 12/16                                             | 500/600 | Manrope    | Badges, table headers, footnotes     |
| `text-stat tabular-nums` | 30/36                                             | 700     | Manrope    | KPI values                           |

**Rules**

- Table column headers and form labels are **sentence case**, `text-caption font-semibold text-ink-muted` (headers) / `text-small font-semibold text-ink` (labels). No uppercase, no letter-spacing tricks.
- Line length of paragraphs/notices ≤ ~70 characters (`max-w-prose`).
- All money, marks, percentages, counts, dates in tables: `tabular-nums`.
- PKR display: small prefix + tabular amount. Keep the existing formatter; only wrap presentation:

```tsx
// src/components/ui/Money.tsx  (presentational only; uses the app's existing formatter)
export function Money({ value, className = '' }: { value: number; className?: string }) {
  return (
    <span className={`tabular-nums ${className}`}>
      <span className="mr-1 text-[0.7em] font-semibold text-ink-muted">PKR</span>
      {formatPKR(value) /* existing helper; if it already adds "PKR", render its output as-is */}
    </span>
  );
}
```

### 3.3 Spacing & layout rhythm

- Base unit 4px. Page padding: `px-4 sm:px-6 lg:px-8`. Vertical page padding `py-6 lg:py-8`.
- Gap between page sections: `space-y-6` (desktop) / `space-y-5` (mobile). Gap inside card grids: `gap-4` (`sm:gap-5`).
- Card padding: `p-4 sm:p-5`. Card header: `px-4 sm:px-5 py-4`. Dense tables: cell `px-4 py-3`.
- Content max widths: Admin `max-w-[1280px]`, Teacher `max-w-6xl`, Student `max-w-4xl`. Forms-only pages (Change password, Settings forms) `max-w-2xl`.

### 3.4 Elevation & containers

| Level       | Classes                                                | Where                                                        |
| ----------- | ------------------------------------------------------ | ------------------------------------------------------------ |
| 0 – page    | `bg-surface-page`                                      | Background                                                   |
| 1 – card    | `rounded-lg border border-border bg-white shadow-card` | Cards, tables                                                |
| 2 – lifted  | `shadow-lift`                                          | Hovered **clickable** cards only (exam cards, quick actions) |
| 3 – overlay | `rounded-xl bg-white shadow-pop`                       | Modals, dropdown menus, toasts                               |
| Nested      | `rounded-md bg-surface-sunken` (no border/shadow)      | Panels inside cards                                          |
| Hero        | `rounded-xl bg-brand-gradient text-white shadow-lift`  | Student banner only                                          |

Radius hierarchy: controls `rounded-md` (10), cards/tables `rounded-lg` (14), modals/hero/login `rounded-xl` (20), chips/badges `rounded-full`/`rounded-sm`.

### 3.5 Base CSS — `src/index.css`

Keep the existing Tailwind directives and the entire existing `@media print` section untouched. Add:

```css
@layer base {
  html {
    -webkit-text-size-adjust: 100%;
  }
  body {
    @apply bg-surface-page font-sans text-body text-ink antialiased;
    font-synthesis: none;
  }
  h1 {
    @apply font-display;
  }
  ::selection {
    background: #dce6f8;
    color: #071536;
  }
  :focus-visible {
    outline: none;
  } /* each component supplies its own visible ring */
  .tabular {
    font-variant-numeric: tabular-nums lining-nums;
    font-feature-settings:
      'tnum' 1,
      'lnum' 1;
  }
  /* Thin, calm scrollbars for table wrappers */
  .scroll-thin {
    scrollbar-width: thin;
    scrollbar-color: #cbd3e1 transparent;
  }
  .scroll-thin::-webkit-scrollbar {
    height: 8px;
    width: 8px;
  }
  .scroll-thin::-webkit-scrollbar-thumb {
    background: #cbd3e1;
    border-radius: 9999px;
  }
}

@media (prefers-reduced-motion: reduce) {
  *,
  *::before,
  *::after {
    animation-duration: 0.01ms !important;
    animation-iteration-count: 1 !important;
    transition-duration: 0.01ms !important;
  }
}
```

---

## 4. Icons — `lucide-react`

Import icons individually (tree-shaken, bundled, CSP-safe): `import { CalendarCheck } from 'lucide-react'`.
Default props: `size={18}` in nav/buttons, `size={20}` in stat-card chips, `strokeWidth={1.75}`, `aria-hidden` (add `aria-label` only on icon-only buttons).

| Area                              | Icon                                                  |
| --------------------------------- | ----------------------------------------------------- |
| Dashboard                         | `LayoutDashboard`                                     |
| Students                          | `GraduationCap`                                       |
| Teachers                          | `UsersRound`                                          |
| Classes & sessions                | `School`                                              |
| Attendance                        | `CalendarCheck`                                       |
| Fees                              | `Wallet`                                              |
| Exams / Marks                     | `NotebookPen`                                         |
| Notices                           | `Megaphone`                                           |
| Reports                           | `ChartColumn` (or `BarChart3`)                        |
| Audit log                         | `ScrollText`                                          |
| Backup                            | `DatabaseBackup`                                      |
| Promotion                         | `ArrowUpFromLine` (or `TrendingUp`)                   |
| Settings                          | `Settings`                                            |
| Results (student)                 | `Award`                                               |
| Home (teacher/student)            | `House` (or `Home`)                                   |
| Menu / close                      | `Menu`, `X`                                           |
| User menu                         | `ChevronDown`, `KeyRound` (change password), `LogOut` |
| Search / filter                   | `Search`, `SlidersHorizontal`                         |
| Add / edit / delete               | `Plus`, `Pencil`, `Trash2`                            |
| Print / export / import           | `Printer`, `Download`, `Upload`                       |
| Success / warning / danger / info | `CircleCheck`, `TriangleAlert`, `CircleX`, `Info`     |
| Empty inbox                       | `Inbox`                                               |
| Pinned notice                     | `Pin`                                                 |
| Password show/hide                | `Eye`, `EyeOff`                                       |
| Locked / deactivated              | `Lock`                                                |
| Session                           | `CalendarRange`                                       |
| Fees due / collected              | `Banknote` / `HandCoins`                              |
| Loading                           | `LoaderCircle` + `animate-spin`                       |

Icon chips (used in StatCard, EmptyState, ConfirmDialog): `grid h-10 w-10 place-items-center rounded-md` + tint pair — brand `bg-primary-50 text-primary`, success `bg-status-success-soft text-status-success`, warning, danger, info likewise.

---

## 5. Core component specs (`src/components/ui/`)

Restyle existing components in place; keep their props. New components are listed at the end of this section. All interactive elements need: visible focus ring, `disabled` styling, min **40px** height on desktop and **44px** hit area on touch layouts (teacher/student).

### 5.1 Button

Base: `inline-flex items-center justify-center gap-2 rounded-md font-semibold whitespace-nowrap transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-500 focus-visible:ring-offset-2 disabled:pointer-events-none disabled:opacity-50`

| Variant                          | Classes                                                                                                         |
| -------------------------------- | --------------------------------------------------------------------------------------------------------------- |
| `primary`                        | `bg-primary text-white shadow-xs hover:bg-primary-800 active:bg-primary-900`                                    |
| `secondary`                      | `bg-white text-ink border border-border-strong shadow-xs hover:bg-surface-sunken active:bg-primary-50`          |
| `ghost`                          | `text-primary hover:bg-primary-50 active:bg-primary-100`                                                        |
| `danger`                         | `bg-status-danger text-white shadow-xs hover:bg-[#912017] active:bg-[#7A1A13] focus-visible:ring-status-danger` |
| `danger-outline` (new, optional) | `bg-white text-status-danger border border-status-danger/40 hover:bg-status-danger-soft`                        |

Sizes: `sm` `h-8 px-3 text-small` · `md` `h-10 px-4 text-body` · `lg` `h-11 px-5 text-lead`. Use `lg` for primary actions on teacher/student mobile layouts and the login button (`w-full`).
Loading state: replace the leading icon with `<LoaderCircle className="animate-spin" size={16} />`, keep width stable, set `aria-busy`.
Icon-only button: `h-9 w-9 rounded-md` ghost + required `aria-label`.

### 5.2 Input, Textarea, Select, Label

Label: `mb-1.5 block text-small font-semibold text-ink`. Helper text: `mt-1.5 text-small text-ink-muted`. Required marker: red `*` only if the form already marks required fields.

Input / Textarea:

```
h-10 w-full rounded-md border border-border-strong bg-white px-3 text-body text-ink shadow-xs
placeholder:text-ink-subtle transition
hover:border-ink-subtle
focus:border-primary-500 focus:outline-none focus:ring-4 focus:ring-primary-100
disabled:cursor-not-allowed disabled:bg-surface-sunken disabled:text-ink-subtle
```

Textarea: same, `min-h-[96px] py-2.5`, `resize-y`.
Error state: `border-status-danger focus:border-status-danger focus:ring-status-danger-soft` + message `mt-1.5 flex items-center gap-1.5 text-small text-status-danger` with a `CircleX size={14}`; set `aria-invalid` and `aria-describedby` (keep existing React Hook Form wiring).
With leading icon (search, email): wrapper `relative`, icon `pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-ink-subtle`, input `pl-9`.
Password field: trailing `Eye/EyeOff` ghost icon button inside the input (`pr-10`). Presentation only.

**Select** (keep native `<select>` — best on mobile, no behavior change):
`appearance-none` + same classes as Input + `pr-9` + background chevron via wrapper:

```tsx
<div className="relative">
  <select className="…input classes… appearance-none pr-9" {...rest} />
  <ChevronDown
    size={16}
    className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-ink-muted"
  />
</div>
```

Compact variant for toolbars: `h-9 text-small`.

Checkbox/radio: `h-4 w-4 rounded-sm border-border-strong text-primary focus:ring-2 focus:ring-primary-500`.

**Switch** (new, for "Absent" toggle and similar existing booleans): `h-6 w-11 rounded-full bg-border-strong transition aria-checked:bg-primary`, knob `h-5 w-5 rounded-full bg-white shadow-xs translate-x-0.5 aria-checked:translate-x-[22px]`. Use `role="switch"` + `aria-checked`; bind to the existing state.

### 5.3 Badge

`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-caption font-semibold ring-1 ring-inset`

| Tone    | Classes                                                               |
| ------- | --------------------------------------------------------------------- |
| success | `bg-status-success-soft text-status-success ring-status-success-line` |
| warning | `bg-status-warning-soft text-status-warning ring-status-warning-line` |
| danger  | `bg-status-danger-soft text-status-danger ring-status-danger-line`    |
| info    | `bg-status-info-soft text-status-info ring-status-info-line`          |
| brand   | `bg-primary-50 text-primary-700 ring-primary-100`                     |
| neutral | `bg-surface-sunken text-ink-muted ring-border`                        |

Optional leading dot: `<span className="h-1.5 w-1.5 rounded-full bg-current" />`.

**Status → tone mapping (use consistently app-wide)**

| Status                      | Tone                              |
| --------------------------- | --------------------------------- |
| Voucher: paid               | success · partial                 | warning · unpaid/pending | neutral · overdue/defaulter | danger  |
| Exam: draft                 | neutral · marking                 | info · locked            | warning · published         | success |
| Student/teacher: active     | success · inactive/deactivated    | neutral/danger           |
| Session: current/active     | brand · past                      | neutral                  |
| Notice: pinned              | brand (with `Pin` icon) · expired | neutral                  |
| Marks complete / incomplete | success / warning                 |

### 5.4 Card, StatCard, PageHeader

**Card** (new `Card`, `CardHeader`, `CardBody`, `CardFooter` — or class recipes if components are overkill):

- `rounded-lg border border-border bg-white shadow-card`
- Header: `flex items-center justify-between gap-3 border-b border-border px-4 py-4 sm:px-5` — title `text-h2`, optional description `text-small text-ink-muted`, actions right.
- Footer: `border-t border-border bg-surface-sunken/60 px-4 py-3 sm:px-5 rounded-b-lg`.
- Variants: `flat` (no shadow, for nested), `interactive` (`transition hover:-translate-y-0.5 hover:shadow-lift focus-within:ring-2 focus-within:ring-primary-500` — only if the whole card is clickable), `tinted` (`bg-primary-50 border-primary-100 shadow-none`), `danger-zone` (`border-status-danger-line bg-status-danger-soft/40`).

**PageHeader** (new, used at the top of every authenticated page):

```tsx
<div className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
  <div>
    <h1 className="font-display text-2xl font-semibold text-ink sm:text-h1">{title}</h1>
    {description && <p className="mt-1 max-w-prose text-body text-ink-muted">{description}</p>}
  </div>
  {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
</div>
```

Reuse each page's existing title text; do not invent new page titles.

**StatCard** (new; used on all dashboards and report summaries)

```
Card p-5
┌───────────────────────────────┐
│ [icon chip]                    │
│ Active students   ← text-small text-ink-muted font-medium
│ 548               ← text-stat tabular-nums text-ink
│ of 560 enrolled   ← text-small text-ink-muted
│ ▓▓▓▓▓▓▓▓░░  (optional ProgressBar)
└───────────────────────────────┘
```

- Icon chip top-left (Section 4), tone by meaning: students/attendance → brand/success, fees → brand, outstanding → warning/danger, exams → info.
- Optional trend chip (only with real data): `text-caption font-semibold` — up success with `TrendingUp`, down danger with `TrendingDown`.
- Skeleton variant required (Section 5.9).

**ProgressBar** (new): track `h-2 rounded-full bg-surface-sunken`, fill `rounded-full bg-primary` (or tone color) with `transition-[width] duration-700 ease-out`. Use `role="progressbar"` + `aria-valuenow`. Attendance fill color by value: ≥90 success, 75–89 warning, <75 danger (presentation only, thresholds are visual).

### 5.5 Table primitives (`DataTable`)

Do **not** add a table library. Provide lightweight presentational wrappers (`Table`, `THead`, `TBody`, `TR`, `TH`, `TD`) or class recipes:

```tsx
<div className="overflow-hidden rounded-lg border border-border bg-white shadow-card">
  <div className="scroll-thin max-h-[70vh] overflow-auto">
    {' '}
    {/* max-h only for long tables */}
    <table className="min-w-full border-separate border-spacing-0 text-body">
      <thead className="sticky top-0 z-10 bg-surface-sunken">
        <tr>
          <th className="whitespace-nowrap border-b border-border px-4 py-3 text-left text-caption font-semibold text-ink-muted">
            Name
          </th>
          <th className="… text-right">Amount</th> {/* numeric columns right-aligned */}
        </tr>
      </thead>
      <tbody>
        <tr className="transition-colors hover:bg-primary-50/50">
          <td className="border-b border-border px-4 py-3">…</td>
          <td className="border-b border-border px-4 py-3 text-right tabular-nums">…</td>
        </tr>
      </tbody>
    </table>
  </div>
</div>
```

Details:

- Last row: no bottom border (`last:*:border-b-0` or class on last `tr`).
- Selected/active row: `bg-primary-50`. Warning row (e.g. absent mark): `bg-status-warning-soft/40`.
- Primary cell (student name): `font-semibold text-ink` with an `Avatar` (initials, 32px) to the left; secondary line `text-small text-ink-muted` (admission no., class).
- Row actions: right-aligned ghost icon buttons (`Pencil`, `Printer`, `Trash2`) with tooltips via `title` + `aria-label`.
- **Toolbar above every list table:** `flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between mb-4` → left: search input (leading `Search` icon) + compact selects; right: result count (`text-small text-ink-muted tabular-nums`) and actions.
- **Mobile:** tables stay horizontally scrollable with `min-w-[640px]`; on `StudentsPage`, `AdminFeesPage` vouchers, and `TeachersPage` optionally render a stacked card list at `md:hidden` (name, key facts, status badge, actions) and hide the table at `max-md:hidden`. Same data, same handlers.
- Loading → `TableSkeleton`; empty → `EmptyState` inside the card (not a bare text row).

### 5.6 Tabs

**Underline tabs** (page-level: Fees, Classes & Sessions, Student detail, Settings):

```
Container: flex gap-1 overflow-x-auto border-b border-border scroll-thin   (role="tablist")
Tab:       relative whitespace-nowrap px-3.5 py-2.5 text-body font-semibold text-ink-muted transition-colors hover:text-ink
           focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-500 rounded-t-md
Active:    text-primary  + after:absolute after:inset-x-2 after:-bottom-px after:h-0.5 after:rounded-full after:bg-primary
Optional count badge: ml-2 rounded-full bg-surface-sunken px-1.5 text-caption tabular-nums
```

**Segmented control** (new, for small switches: Reports type, calendar month view, Collect/Receipts sub-modes):
`inline-flex rounded-md bg-surface-sunken p-1` · item `rounded-sm px-3 py-1.5 text-small font-semibold text-ink-muted` · active `bg-white text-primary shadow-xs`.

Keep existing tab state/URL logic; only change markup/classes. Keep `role="tab"`, `aria-selected`, arrow-key behavior if present.

### 5.7 Modal & ConfirmDialog

- Overlay: `fixed inset-0 z-50 bg-primary-950/50 backdrop-blur-[2px] animate-fade-in print:backdrop-blur-none print:bg-transparent`
- Panel (desktop): `mx-auto my-auto w-full max-w-lg rounded-xl bg-white shadow-pop animate-modal-in`. Sizes: `max-w-md` (confirm), `max-w-lg` (forms), `max-w-2xl` (correct attendance), `max-w-3xl` (voucher/receipt/report-card preview).
- Panel (mobile `<sm`): bottom sheet — `items-end` on the overlay flex, panel `rounded-b-none rounded-t-xl max-h-[92dvh] overflow-y-auto animate-sheet-in`, drag-handle bar `mx-auto mt-2 h-1 w-10 rounded-full bg-border-strong` (decorative).
- Header: `flex items-start justify-between gap-4 px-5 py-4 border-b border-border` — title `text-h2`, close = icon ghost button (`X`).
- Body: `px-5 py-5`, scrolls if needed. Footer: `flex flex-col-reverse gap-2 sm:flex-row sm:justify-end border-t border-border bg-surface-sunken/60 px-5 py-4 rounded-b-xl` (Cancel = secondary, confirm = primary/danger).
- **ConfirmDialog:** `max-w-md`, top icon chip (56px circle, danger → `TriangleAlert`, neutral → `Info`), centered title + `text-body text-ink-muted` message, full-width stacked buttons on mobile.
- Preserve existing focus-trap, Esc-to-close, scroll-lock, and portal behavior.
- **Print-preview modals (voucher/receipt/report card):** restyle only the modal chrome (header with title, `Printer` primary button, `Close`). The document itself stays inside a paper-white area: `rounded-md border border-border bg-white p-4 sm:p-6 shadow-xs print:border-0 print:p-0 print:shadow-none`. **Do not apply brand colors, gradients, or the display font inside `#fee-print-area` / `#report-card-print-area`.**

### 5.8 Toast

- Container: desktop `fixed right-4 top-4 z-[60] flex w-[360px] flex-col gap-2`; mobile `fixed inset-x-3 top-3 z-[60]` (top, so it never hides behind the bottom tab bar).
- Toast: `flex items-start gap-3 rounded-lg border border-border bg-white p-3.5 pl-4 shadow-pop animate-toast-in relative overflow-hidden` + 4px left bar `absolute inset-y-0 left-0 w-1` in tone color.
- Content: tone icon (`CircleCheck`/`CircleX`/`TriangleAlert`/`Info`, 18px, tone color) + title `text-small font-semibold text-ink` + optional body `text-small text-ink-muted` + close `X` ghost.
- `role="status"` (success/info) or `role="alert"` (error). Keep existing auto-dismiss timing and API.

### 5.9 EmptyState, ErrorState, Skeleton

**EmptyState** — centered, `py-12 px-6`: 56px icon circle `bg-primary-50 text-primary` → title `text-h3` → one-line explanation `text-small text-ink-muted max-w-sm` → optional primary/secondary button. Copy must invite action ("No vouchers yet. Generate vouchers for a month to see them here."), not just "No data".
**ErrorState** — same layout with `bg-status-danger-soft text-status-danger` icon, plain explanation of what failed, and a **Try again** secondary button wired to the existing `refetch`. No apologies, no jargon.

**Skeleton** — block: `rounded-md bg-gradient-to-r from-surface-sunken via-border to-surface-sunken bg-[length:200%_100%] animate-shimmer`. Provide presets: `StatCardSkeleton`, `TableSkeleton rows={6}`, `ListItemSkeleton`, `CalendarSkeleton`. Skeletons must match final layout dimensions to avoid layout shift. Reduced-motion handled globally (Section 3.5).

### 5.10 New small presentational components

`Avatar` (initials; sizes 28/32/40/64; `rounded-full bg-primary-100 text-primary-800 font-semibold`; header avatars get `ring-2 ring-accent-300 ring-offset-2 ring-offset-primary-900` when on navy) · `PageHeader` · `StatCard` · `ProgressBar` · `Money` · `SegmentedControl` · `Switch` · `Card` · `Table*` · `Tabs` (if not already a component) · `UserMenu` · `NavItem` · `BrandMark` (logo from existing school settings source with initials-tile fallback).

---

## 6. Navigation & layouts

All layout chrome must carry `print:hidden` so existing print rules keep working. Do not wrap `#fee-print-area` / `#report-card-print-area` (or modals containing them) in an element with `transform`, `filter`, `backdrop-filter`, or `overflow-hidden` that could clip print output.

### 6.1 `AdminLayout`

```
┌────────────┬───────────────────────────────────────────────┐
│ ▍ Brand     │ ☰ (mobile)            [Session 2025–26] (◉ A)▾│  ← sticky header 64px
│            ├───────────────────────────────────────────────┤
│ Overview   │  Page title (Newsreader)             [actions] │
│  Dashboard │  description                                   │
│ People     │  ┌─card─┐ ┌─card─┐ ┌─card─┐ ┌─card─┐           │
│  Students  │  └──────┘ └──────┘ └──────┘ └──────┘           │
│  Teachers  │                                                │
│ Academics  │                                                │
│  …         │                                                │
│ ────────── │                                                │
│ Sign out   │                                                │
└────────────┴───────────────────────────────────────────────┘
```

**Sidebar** — `fixed inset-y-0 left-0 z-40 hidden w-64 flex-col bg-sidebar-gradient text-primary-100 lg:flex` (content area gets `lg:pl-64`).

- **Brand block** (`h-16 px-5 flex items-center gap-3 border-b border-white/10`): school logo (36px rounded-md, white tile) or initials tile; school name `text-body font-bold text-white truncate`; caption "Admin portal" `text-caption text-primary-300`. Use the existing school-profile query already available to the layout; if none, use the static school name currently in the layout.
- **Nav groups** (`px-3 py-4 space-y-5 overflow-y-auto scroll-thin flex-1`). Group titles `px-3 mb-1.5 text-caption font-semibold text-primary-300/80` (sentence case, not uppercase).

| Group             | Items (existing routes only)                                                                                               |
| ----------------- | -------------------------------------------------------------------------------------------------------------------------- |
| Overview          | Dashboard `/admin`                                                                                                         |
| People            | Students `/admin/students` · Teachers `/admin/teachers`                                                                    |
| Academics         | Classes & sessions `/admin/classes` · Attendance `/admin/attendance` · Exams `/admin/exams` · Promotion `/admin/promotion` |
| Finance           | Fees `/admin/fees`                                                                                                         |
| Communication     | Notices `/admin/notices`                                                                                                   |
| Insights & system | Reports `/admin/reports` · Audit log `/admin/audit` · Backup `/admin/backup` · Settings `/admin/settings`                  |

- **NavItem:** `group relative flex items-center gap-3 rounded-md px-3 py-2 text-body font-medium text-primary-100 transition-colors hover:bg-white/10 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-400`. Icon `text-primary-300 group-hover:text-white`.
  **Active:** `bg-white/10 text-white` + gold marker `before:absolute before:left-0 before:inset-y-2 before:w-[3px] before:rounded-r-full before:bg-accent-400` + icon `text-accent-300`. Use React Router `NavLink` `isActive`. Keep `end` on the dashboard link.
- **Footer** (`border-t border-white/10 p-3`): user mini-card (Avatar + name + role caption) and a `Sign out` ghost-on-navy button (`text-primary-200 hover:bg-white/10`). The same sign-out handler as today.

**Sticky header** — `sticky top-0 z-30 flex h-16 items-center gap-3 border-b border-border bg-white/85 px-4 backdrop-blur sm:px-6 lg:px-8 print:hidden`

- Left: mobile menu button (`Menu`, `lg:hidden`), on mobile also the brand mark. On desktop, left side is intentionally empty (page title lives in `PageHeader`) — or optionally a breadcrumb "Admin / {Section}" in `text-small text-ink-muted`.
- Right: **Session badge** (`CalendarRange` + "Session 2025–26", brand tone Badge; value from the existing active-session query/hook already used elsewhere; hide gracefully if none) and **UserMenu**: trigger = Avatar (gold ring) + name (`hidden sm:block text-small font-semibold`) + `ChevronDown`. Dropdown `absolute right-0 mt-2 w-56 rounded-lg border border-border bg-white p-1 shadow-pop animate-fade-in` with: user name + role header, **Change password** (existing `/change-password` route, `KeyRound`), **Sign out** (`LogOut`, danger text). Plain React; closes on outside click / Esc / route change. No new dependency.

**Mobile drawer** (existing behavior): same sidebar content in `fixed inset-y-0 left-0 z-50 w-72`, overlay `bg-primary-950/50 backdrop-blur-[2px]`, `animate-fade-in`, closes on route change.

**Main:** `<main className="mx-auto w-full max-w-[1280px] px-4 py-6 sm:px-6 lg:px-8 lg:py-8">`.

### 6.2 `TeacherLayout`

- **Desktop (`md+`) top bar:** `sticky top-0 z-30 h-16 bg-primary-900 text-white shadow-lift print:hidden`. Left: BrandMark + school name. Center-left: nav pills — Dashboard, Attendance, Marks, Notices: `rounded-md px-3.5 py-2 text-body font-semibold text-primary-100 hover:bg-white/10`; active `bg-white/12 text-white` + `after:` 2px gold underline (`after:absolute after:inset-x-3 after:-bottom-[9px] after:h-0.5 after:rounded-full after:bg-accent-400`). Right: UserMenu (same as admin, on-navy styling: name `text-white`, caret `text-primary-200`).
- **Mobile top bar:** `h-14`, same navy, brand left, Avatar → opens existing drawer (links + change password + sign out).
- **Mobile bottom tab bar** (`md:hidden`, 4 tabs): `fixed inset-x-0 bottom-0 z-40 border-t border-border bg-white/95 backdrop-blur pb-[env(safe-area-inset-bottom)] print:hidden`. Each tab: `flex flex-1 flex-col items-center gap-1 py-2 text-caption font-semibold text-ink-muted`; icon 22px. **Active:** text `text-primary` and the icon sits in a `rounded-full bg-primary-50 px-4 py-1` pill with a 2px gold top bar (`absolute top-0 h-0.5 w-8 rounded-b-full bg-accent-500`). Min tap height 56px.
- Main: `mx-auto max-w-6xl px-4 py-5 pb-28 md:px-6 md:py-8 md:pb-10`.

### 6.3 `StudentLayout`

- **Header** (all sizes): `bg-brand-gradient text-white print:hidden`; mobile `h-14`, desktop `h-16`. Left BrandMark + school name; right Avatar → menu (Change password, Sign out). On `md+` the 5 nav links sit inline in the header (same pill style as Teacher top bar); on mobile they are in the bottom bar.
- **Bottom tab bar** (`md:hidden`, 5 tabs: Home, Attendance, Fees, Results, Notices) — same spec as teacher bar; labels 11px; keep ≥ 44px hit area.
- **Container:** `mx-auto w-full max-w-4xl px-4 py-5 pb-28 md:px-6 md:py-8 md:pb-10`. Mobile-first: single column; from `md` allow two-column grids for summary cards.
- Typography slightly larger for parent readability: summary values `text-[26px]`, body stays 14–15px.

---

## 7. Shared patterns

**Filter bars** (Attendance, Fees, Reports, Audit): a single `Card` with `flat` padding `p-4`, `grid gap-3 sm:grid-cols-2 lg:grid-cols-4 items-end` containing labeled Selects/Inputs and a trailing primary "Apply"/"Load" button only if the page already has one.

**Section cards with actions** — title left, buttons right; on mobile stack.

**Page states** — every data view handles: loading (Skeleton), error (ErrorState with refetch), empty (EmptyState), success. Use the existing query `isLoading/isError/data` flags; no new fetch logic.

**Forms** — two-column grid at `lg` (`grid gap-4 sm:grid-cols-2`), labels above inputs, helper/error text below, action row right-aligned at the bottom with `border-t border-border pt-4`, sticky on mobile when the form is long (`sticky bottom-0 bg-white/95 backdrop-blur`).

**Copy** — sentence case; empty-state and error copy as described in Section 5.9; confirmation buttons repeat the action name ("Delete student", not "OK").

---

## 8. Screen blueprints

### 8.1 Auth & common pages

**`/login`** — split-screen on `lg+`, stacked on mobile.

```
lg+:
┌──────────────────────────┬──────────────────────────┐
│  NAVY PANEL (bg-primary-950 + brand-gradient)        │   white/surface-page panel
│  [logo] School name                                  │
│                                                      │      ┌──────────────────┐
│  "Everything your school needs,                      │      │ Welcome back      │
│   in one place."  (Newsreader 40/44 white)           │      │ Sign in to …      │
│  Fees, attendance, results and notices —             │      │ [Email        ]   │
│  for staff, students and parents.                    │      │ [Password   👁]   │
│                                                      │      │ [   Sign in   ]   │
│  decorative inline-SVG arcs (opacity 10%)            │      └──────────────────┘
└──────────────────────────┴──────────────────────────┘
mobile: 40vh-ish navy top band with logo + school name, form card overlaps it (-mt-8, rounded-xl, shadow-pop)
```

- Left panel `hidden lg:flex lg:w-[46%] flex-col justify-between bg-brand-gradient p-12 text-white`; decorative pattern = **inline SVG component** (concentric arcs/grid) — no external images, and don't use CSS `url(data:…)` backgrounds unless `img-src` in `vercel.json` already allows `data:`.
- Form card: `w-full max-w-[400px] rounded-xl border border-border bg-white p-8 shadow-lift`; heading `font-display text-3xl font-semibold`; helper `text-body text-ink-muted`. Fields: existing email + password (with show/hide), primary `lg` full-width button with loading spinner, inline error banner (`rounded-md border border-status-danger-line bg-status-danger-soft p-3 text-small text-status-danger` + `CircleX`).
- Footer small text: `text-caption text-ink-muted` — "Forgot your password? Contact the school office." (only if it matches the existing process: admin resets passwords).

**`/change-password`** — centered `max-w-md` card over `bg-surface-page`, `Lock`/`KeyRound` icon chip on top, `font-display` heading, short reason text ("You need to set a new password before continuing."), three password fields with show/hide, a **live rule checklist** below the new-password field that reflects **only the existing validation rules** (each line: `CircleCheck` success when met, muted circle otherwise). Primary button full width.

**`/403`, `/404`, `/deactivated`** — full-page centered `max-w-md`: 64px icon chip (`ShieldAlert` / `SearchX` / `Lock`), `font-display text-3xl` heading, one-sentence explanation, and one primary button ("Back to dashboard" / "Sign out"). `/deactivated`: "Your account is inactive. Please contact the school office." Background `bg-surface-page`.

### 8.2 Admin

**Dashboard `/admin`**

```
PageHeader: "Good morning, {firstName}"  (uses existing user name; fall back to "Dashboard")   date caption
┌ Active students ┐┌ Today's attendance ┐┌ Fees ─────────────┐┌ Exams in progress ┐
│ 548             ││ 92.4%              ││ PKR 1.2M collected ││ 2                 │
│ of 560 enrolled ││ ▓▓▓▓▓▓▓▓▓░         ││ ▓▓▓▓▓▓░░░ 64%      ││ 1 marking, 1 locked│
└─────────────────┘└────────────────────┘│ PKR 680k outstanding└───────────────────┘
┌ Quick actions (1/3) ┐ ┌ Active notices (2/3) ────────────────────────────────┐
│ [icon] Add student   │ │ 📌 Pinned: Mid-term schedule   [All classes] Exp 12 Dec│
│ [icon] Collect pay.  │ │    Notice title …                                      │
│ [icon] Correct att.  │ │    First lines of the body …                           │
│ [icon] New notice    │ └────────────────────────────────────────────────────────┘
```

- KPI grid `grid gap-4 sm:grid-cols-2 xl:grid-cols-4`. Use StatCard with icon chips (`GraduationCap` brand, `CalendarCheck` success, `Wallet` brand, `NotebookPen` info). Fees card shows **collected** as the big number, a ProgressBar of collected vs. total billed (derive from the already-fetched collected + outstanding), and outstanding as the secondary line (warning color). Attendance card bar colored by threshold (5.4).
- Bottom row `grid gap-6 lg:grid-cols-3`: Quick actions = Card with a 2-col grid of tile links (`rounded-md border border-border p-3 hover:border-primary-200 hover:bg-primary-50`, icon chip + label) using the **existing quick-action targets**; Active notices = Card `lg:col-span-2` list; pinned notice gets `Pin` icon + `border-l-2 border-accent-400 pl-3`; audience as neutral Badge; expiry caption.
- One-time entrance: progress bars animate width on mount (700 ms). No other entrance animations.

**Students `/admin/students`** — PageHeader actions: secondary "Import students" (`Upload`, opens existing `StudentImportWizard`), primary "Add student" (`Plus`). Toolbar (search + class/section/status selects + count) → DataTable with Avatar+name+admission no., class-section (brand Badge), guardian contact, status Badge, row actions. Mobile: stacked cards. `StudentImportWizard`: modal `max-w-3xl`, horizontal **stepper** (steps are a true sequence: Upload → Review → Import) with numbered circles — completed = navy check, current = navy with `ring-4 ring-primary-100`, upcoming = outlined grey; validation errors listed in a `danger-soft` panel with row numbers; summary counts as small StatCards.

**Student detail `/admin/students/:id`** — top profile Card: Avatar 64, name `font-display text-2xl`, badges (class-section, status), key facts in a 2–4 col definition grid (`text-small text-ink-muted` label above `text-body font-semibold` value). Underline Tabs: Profile · Enrollment · Documents · Account. Profile = 2-col form/read grid inside Card. Documents = file list rows with file-type icon chip, name, size, date, Download/Delete ghost buttons, dashed upload dropzone (`rounded-lg border-2 border-dashed border-border-strong bg-surface-sunken/50 p-6 text-center hover:border-primary-300 hover:bg-primary-50/50`). Account = credential/reset-password panel; destructive actions inside a `danger-zone` card.

**Teachers `/admin/teachers`** — same pattern as Students (toolbar + table/cards), assigned sections shown as small neutral badges.

**Classes & sessions `/admin/classes`** — underline Tabs (Sections & assignments · Sessions · Classes · Subjects). Sessions: Card list with current session highlighted (`border-primary-200 bg-primary-50/50` + brand "Current" Badge). Sections & assignments: table with teacher select inline. Classes/Subjects: compact tables with inline add row in a `surface-sunken` toolbar.

**Attendance `/admin/attendance`** — filter bar (Session / Section / Date). Sheet table: roll no., student, status as **read-only colored Badge** (P/A/L/LV with full word on `sm+`), remarks. Summary strip above the table (4 small stat chips: Present/Absent/Late/Leave counts, tone colors). "Correct attendance" modal (`max-w-2xl`): student header, **segmented 4-button status picker** (same control as teacher page, Section 8.3), reason textarea, footer Cancel / Save correction.

**Fees `/admin/fees`** — underline Tabs: Vouchers · Collect payment · Fee structures · Discounts · Defaulters & reports.

- _Vouchers:_ toolbar (month/class/status filters, search) + table (voucher no., student, month, `Money` amount, paid, balance in `text-status-danger` if > 0, status Badge, actions: View/Print).
- _Collect payment — split view (Blueprint 8.2.1)_

```
lg: grid-cols-5 gap-6 items-start
┌ left (col-span-3) ──────────────────────┐ ┌ right (col-span-2, sticky top-24) ───────┐
│ Find student                             │ │ Payment                                   │
│ [search/select student]                  │ │ ┌ sunken summary ───────────────────────┐ │
│ ── Student card (avatar, class, adm no) ──│ │ │ Selected vouchers       PKR 12,500    │ │
│ Outstanding vouchers (selectable rows,   │ │ │ Discount                PKR  1,000    │ │
│   checkbox + month + due + balance)      │ │ │ Total to collect   ← text-2xl bold    │ │
│ History (last payments)                  │ │ └───────────────────────────────────────┘ │
└──────────────────────────────────────────┘ │ Amount received [PKR   ]  Method [select]│
                                             │ Reference / note                          │
                                             │ [ Collect payment ]  (primary, lg, full)  │
                                             └──────────────────────────────────────────┘
mobile: single column; the right column becomes a sticky bottom summary bar with the total + "Collect payment" button.
```

Keep all existing form fields, validation, and submit handler; this is a re-layout. Receipt modal opens after success as today.

- _Fee structures / Discounts:_ tables with inline edit modals; discount type as Badge.
- _Defaulters & reports:_ 3 StatCards (Total outstanding, Defaulters count, Collection rate with ProgressBar) above a DataTable; Export CSV = secondary button with `Download`.
- Voucher/Receipt modals: Section 5.7 print-preview rule.

**Exams `/admin/exams`** — grid of exam Cards (`grid gap-4 md:grid-cols-2 xl:grid-cols-3`, `interactive` variant): name, term/session caption, lifecycle **stepper** (Draft → Marking → Locked → Published — a true sequence; compact horizontal dots with labels: done = navy filled check, current = navy with gold ring `ring-2 ring-accent-400 ring-offset-2`, future = `border-border-strong`), status Badge, and the existing lifecycle action as a primary/secondary button ("Lock marks", "Publish results"). Destructive/irreversible transitions go through ConfirmDialog. **Completion tracker:** per-subject rows with subject, teacher, `x / y marked` (tabular), ProgressBar, Complete/Incomplete Badge. **Published results:** table with search + "View report card" (opens print modal).

**Notices `/admin/notices`** — `lg:grid-cols-3`: Compose Card (col-span-1 on `lg`, sticky): title, body textarea, audience select (existing options), pin Switch, expiry date, primary "Publish notice". Right (col-span-2): list of notice Cards — pinned first with `Pin` and gold left border, audience Badge, created/expiry captions, ghost edit/delete icon buttons.

**Reports `/admin/reports`** — SegmentedControl across Enrollment · Attendance · Fee collection · Exam results (existing report types), filter bar Card, a StatCard row of the report's headline numbers (only values already computed), DataTable, and a secondary **Export CSV** button in the PageHeader actions.

**Audit log `/admin/audit`** — filter bar (date range, user, action type) + table: timestamp (`tabular-nums text-ink-muted`), actor (Avatar + name), action (neutral Badge), target/summary; expandable row details via the existing mechanism, styled as a `surface-sunken` panel with `font-mono text-caption`. Pagination controls: secondary `sm` buttons with `ChevronLeft/Right` and page text.

**Backup `/admin/backup`** — three stacked Cards each with an icon chip header: _Export backup_ (primary "Download JSON backup"), _Restore_ (steps in order: choose file → dry run → confirm; the **Dry run** result appears in an `info-soft` panel with counts; the **Restore** button is `danger` and requires the existing ConfirmDialog; wrap the section in `danger-zone` styling), _Hardening checklist_ (list rows with `CircleCheck`/empty circle, label + helper text).

**Promotion `/admin/promotion`** — summary StatCards (to promote, to hold back, graduating — only if derivable from current state), table with Avatar+student, current class badge, **target class Select**, and a row-level action Select as it exists today; changed rows tinted `bg-primary-50`; a sticky bottom action bar (`sticky bottom-4 rounded-lg border border-border bg-white/95 p-3 shadow-pop backdrop-blur flex items-center justify-between`) with counts and the primary "Run promotion" button (existing confirm flow).

**Settings `/admin/settings`** — Tabs or left sub-nav (`lg:grid-cols-[220px_1fr]`): _School profile_ (logo uploader = 96px rounded-xl preview + "Change logo" secondary button; name/address/contact form), _Grading bands_ (table with min/max/grade/remark inputs aligned, add-row button), _Fee types_ (list rows with name + Badge for recurring/one-time + edit/delete). Section save bars use the Forms pattern in Section 7.

### 8.3 Teacher

**Dashboard `/teacher`** — greeting PageHeader; **Daily attendance prompt** (class teachers) = `tinted` Card with `CalendarCheck` chip: "Mark today's attendance for 7-B" + primary button; once done, success tone with counts. "Exams open for marking" = list rows (exam, subject, progress `x/y` + ProgressBar, "Enter marks" button). Notices list.

**Attendance `/teacher/attendance` (mobile-first)** — sticky summary header under the top bar: date (`font-display`), section, live counters as four chips (P/A/L/LV counts, tone colors), "Mark all present" ghost button.

```
┌─────────────────────────────────────────┐
│ 01  Ayesha Khan                          │
│     [ P ][ A ][ L ][ LV ]                │  ← 4 segmented buttons, each min 44×44px
├─────────────────────────────────────────┤
```

- Student row card: `flex items-center justify-between gap-3 px-4 py-3 border-b border-border bg-white` (roll no. `tabular-nums text-ink-muted w-8`, name `font-semibold`).
- Segmented buttons: container `inline-flex gap-1.5`; each `h-11 min-w-11 rounded-md border border-border-strong bg-white px-3 text-body font-bold text-ink-muted transition active:scale-95`. **Selected:** `P` → `bg-status-success text-white border-status-success`; `A` → `bg-status-danger …`; `L` → `bg-status-warning …`; `LV` → `bg-status-info …`. Always show the letter; add `aria-pressed`.
- Sticky save bar: `sticky bottom-[calc(4rem+env(safe-area-inset-bottom))] md:bottom-4` (above the tab bar) containing "x of y marked" + primary `lg` "Save attendance". Keep the existing submit/lock logic and any "already submitted" read-only state (show as info panel + disabled buttons).
- Desktop (`md+`): rows become a two-column grid of cards or a single wide table; same buttons.

**Marks `/teacher/marks`** — top Card with Exam + Subject selects and a progress summary (`x / y entered` + ProgressBar). Table:

```
 # | Student           | Marks (out of 50) | Absent | Status
 1 | Ayesha Khan       | [  42  ]          | ( )    | Entered ✓
 2 | Bilal Ahmed       | [  ──  ] disabled | (●)    | Absent
```

- Sticky header + sticky first two columns on small screens (`sticky left-0 bg-white`). Marks input: `h-10 w-24 text-center tabular-nums` (use `inputMode="decimal"`); over-max → danger border + inline message; focused row `bg-primary-50`. Absent Switch disables the input (existing logic) and tints the row `bg-status-warning-soft/40`.
- Optional nicety (UI-only, no logic change): `enterKeyHint="next"` on inputs.
- Sticky save bar identical to attendance; locked/published exams show a `warning` info panel and read-only cells (`bg-surface-sunken text-ink-muted`).

**Notices `/teacher/notices`** — read-only list using the shared Notice Card (same as student), pinned first.

### 8.4 Student / Parent

**Dashboard `/student`**

```
┌ HERO (brand-gradient, rounded-xl) ───────────────────────────────┐
│ Assalam o Alaikum, / Welcome,                                       │
│ Ayesha Khan            (Newsreader 28 white)                        │
│ [Class 7 – B] [Adm. No. P-14] [Session 2025–26]  (chips bg-white/12)│
└────────────────────────────────────────────────────────────────────┘
┌ Fees due ────────────┐ ┌ Attendance this month ─┐
│ PKR 8,500   (warning) │ │ 94%   ▓▓▓▓▓▓▓▓▓░       │
│ 1 voucher • due 10 Dec│ │ 19 present • 1 absent  │
│ [ View fees ]         │ │ [ View attendance ]    │
└───────────────────────┘ └────────────────────────┘
┌ Results published (success tinted banner, Award icon) ──[ View results ]┐
┌ Notices (list) ───────────────────────────────────────────────────────┐
```

- Hero is the single "bold" element for this role: decorative inline-SVG rings at `opacity-10` on the right, `p-6 sm:p-8`. Use existing greeting text if there is one; do not hard-code Islamic greetings unless the app already uses them.
- Fees card: if balance > 0 → `warning` tone, else `success` "All paid". Attendance card: percentage large, ProgressBar colored by threshold.
- Results banner only when published results exist (existing condition).

**Attendance `/student/attendance`** — month navigator (`ChevronLeft` · "November 2026" `text-h2` · `ChevronRight`), summary cards (`grid grid-cols-2 sm:grid-cols-5 gap-3`: Present, Absent, Late, Leave, Attendance %), then the calendar:

- Weekday header row (`text-caption font-semibold text-ink-muted`, same week-start as the existing grid).
- Day cell: `aspect-square rounded-lg border p-1.5 flex flex-col justify-between text-small`. Day number top-left (`tabular-nums`). Status shown as **tint + letter**:
  P `bg-status-success-soft border-status-success-line text-status-success` · A `bg-status-danger-soft …` · L `bg-status-warning-soft …` · LV `bg-status-info-soft …`; the letter (P/A/L/LV, `text-caption font-bold`) bottom-right plus a 6px dot. No record / weekend / holiday: `bg-surface-sunken border-transparent text-ink-subtle`. Today: `ring-2 ring-primary-500 ring-offset-1`.
- Legend row beneath: four small swatches + labels. Calendar wrapped in a Card; `gap-1.5 sm:gap-2`.

**Fees `/student/fees`** — **Balance hero Card** (not navy; use `tinted`/white with a strong left border `border-l-4` in warning/success): "Total balance" label, `Money` at `text-[34px] font-bold`, status Badge, helper text. Vouchers list = cards (month `text-h3`, due date, `Money` amount, paid/balance, status Badge, `Printer` "View voucher" secondary button). Payment history = timeline list: date column + `Money` + method + receipt "View receipt" ghost button, left connector line `border-l border-border`. Voucher/receipt modals follow 5.7 print rule.

**Results `/student/results`** — exam result Cards: exam name `text-h3`, session caption, Published Badge, headline total & percentage (`text-2xl tabular-nums`), grade as a large round chip (`h-12 w-12 rounded-full bg-primary-50 text-primary-700 font-bold`), subject mini-table collapsed by default via the existing mechanism, primary "View report card" (opens print modal; print area unstyled per 5.7). Empty state: "Results will appear here once the school publishes them."

**Notices `/student/notices`** — Notice Card list: pinned first (gold left border + `Pin`), title `text-h3`, date caption, body `text-body text-ink max-w-prose` with line-clamp-3 + "Read more" toggle (UI-only), audience Badge.

---

## 9. Print & CSP safeguards (must not regress)

1. **Do not edit or delete** the existing `@media print` rules for `#fee-print-area` and `#report-card-print-area`, or the print-triggering code.
2. Append this _defensive_ block **at the end** of the existing print rules in `src/index.css` (skip lines the file already covers):

```css
@media print {
  body {
    background: #fff !important;
  }
  #fee-print-area,
  #report-card-print-area {
    color: #000 !important;
  }
  #fee-print-area *,
  #report-card-print-area * {
    box-shadow: none !important;
    text-shadow: none !important;
    background-image: none !important;
    backdrop-filter: none !important;
    animation: none !important;
    transition: none !important;
  }
}
```

3. New chrome (sidebar, headers, tab bars, toasts, sticky save bars, dropdowns, modal overlay blur) uses `print:hidden` / `print:` resets; verify the existing print approach (e.g. `visibility`/`display` toggling) still isolates the print area with the new layout. If the print area lives inside a modal, ensure modal ancestors have no `transform`, `filter`, or `backdrop-filter` **while printing** (the `animate-modal-in` keyframe uses `transform` — add `print:animate-none print:transform-none` to the modal panel).
4. Print documents keep **black-and-white-friendly** styling: no brand colors, gradients, display font, or colored backgrounds inside the print areas.
5. **CSP (`vercel.json`):** no external fonts, scripts, images, or CDN assets. Fonts via fontsource (bundled). Icons via `lucide-react` (inline SVG). Decorative graphics = inline SVG components. `style-src 'unsafe-inline'` allows Tailwind and inline `style` attributes, but avoid injecting external stylesheets. Check `img-src` before using `data:` URLs.

---

## 10. Accessibility & responsive quality bar

- Contrast ≥ 4.5:1 for text (white on `primary-700/800/900` passes; `ink-muted` on white passes; status text on its `*-soft` background passes — verify any new combination). `ink-subtle` is never used for essential text.
- Visible keyboard focus on everything interactive (ring specs above); on navy use `ring-accent-400`.
- Status is never conveyed by color alone (letters in attendance buttons/calendar, text in Badges).
- Touch targets ≥ 44px in Teacher/Student layouts; icon-only buttons have `aria-label`.
- Respect `prefers-reduced-motion` (global rule in 3.5).
- Test widths: **360, 390, 768, 1024, 1440**. No horizontal page scroll (only inside table wrappers). Use `100dvh`/`dvh` for sheets; respect `env(safe-area-inset-bottom)` for bottom bars.
- Motion budget: modal/sheet/toast/dropdown transitions, tab/hover color transitions, skeleton shimmer, and the one-time progress-bar fill. Nothing else animates.

---

## 11. Implementation plan (do in this order; commit after each phase)

| #   | Phase                                                                                                                                                                                                                                 | Done when                                                                                                                            |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------ |
| 1   | **Foundation:** install `lucide-react` + fontsource packages; replace `tailwind.config.js` theme; update `main.tsx` font imports and `index.css` base; remove external font links                                                     | App builds, fonts load from `/assets`, existing pages still render (just re-themed), print still correct                             |
| 2   | **Primitives:** restyle `Button, Input, Badge, Modal, ConfirmDialog, Toast, EmptyState, ErrorState, Skeleton`; add `Select, Textarea, Switch, Card, StatCard, ProgressBar, Avatar, PageHeader, Money, SegmentedControl, Tabs, Table*` | A temporary `/dev/ui` showcase (not committed or behind `import.meta.env.DEV`) shows all states; no prop-API breakage (`tsc` passes) |
| 3   | **Layouts:** `AdminLayout` (sidebar, header, user menu, drawer), `TeacherLayout`, `StudentLayout`                                                                                                                                     | All existing routes reachable; mobile drawers/bottom bars work; chrome hidden in print                                               |
| 4   | **Auth & common pages:** Login, Change password, 403/404/deactivated                                                                                                                                                                  | Matches Section 8.1                                                                                                                  |
| 5   | **Dashboards:** Admin, Teacher, Student                                                                                                                                                                                               | KPI cards, progress bars, hero banner, quick actions                                                                                 |
| 6   | **Workhorse screens:** Teacher attendance, Teacher marks, Admin attendance, Fees (incl. Collect payment split-view), Students + detail + import wizard                                                                                | Section 8 blueprints                                                                                                                 |
| 7   | **Remaining admin screens:** Teachers, Classes & sessions, Exams, Notices, Reports, Audit, Backup, Promotion, Settings                                                                                                                |                                                                                                                                      |
| 8   | **Student screens:** Attendance calendar, Fees, Results, Notices                                                                                                                                                                      |                                                                                                                                      |
| 9   | **Verification:** print Fee Voucher, Payment Receipt, Report Card to PDF and compare against pre-redesign output; `npm run build`; `tsc --noEmit`; lint; keyboard-only pass; 360px pass                                               | All items in the checklist below                                                                                                     |

### Acceptance checklist

- [ ] No changes in `api/`, Firestore rules/schemas, query keys/hooks, route definitions, form field `name`s, validation schemas.
- [ ] Every existing route renders and its existing flows still work (login → forced password change → role redirect; marks entry; attendance save; payment collect; exam lifecycle; publish; backup/restore dry-run).
- [ ] Voucher, receipt and report card print black-and-white and look identical to before (spot-check margins, page breaks, fonts).
- [ ] No external network requests for fonts/icons/images (check DevTools Network & console for CSP errors).
- [ ] Loading, empty, and error states exist for every data view.
- [ ] Tabular numerals on all PKR amounts, marks, percentages, counts.
- [ ] Gold accent appears only in the places listed in Section 1.
- [ ] Lighthouse accessibility ≥ 95 on Login, Admin dashboard, Teacher attendance, Student dashboard.

### Do not

- Do not introduce new dependencies beyond `lucide-react` and the two fontsource packages (no UI kits, no table/date/animation libraries).
- Do not rename components, props, exports, query keys, or route paths.
- Do not add dark mode, notifications, or any feature that needs new data.
- Do not use ALL-CAPS labels, numbered decorative markers, or entrance animations on every card.
- Do not restyle the interior of `#fee-print-area` / `#report-card-print-area` with brand colors.
