# Cambridge School Management Portal

Phase 0 foundation built with React 18, Vite, TypeScript, Tailwind CSS, React Router, Firebase (Auth + Firestore), Vercel API routes (`/api/*`), and Cloudflare R2.

Planning documents live in `docs/`.

---

## Folder Structure

- `src/app/` — App router and shell (`App.tsx`)
- `src/features/` — Feature modules (added in Phases 1–8)
- `src/components/ui/` — Shared UI components
- `src/lib/` — Browser helpers (`firebase.ts`)
- `src/types/` — Shared frontend TypeScript types
- `api/` — Vercel serverless API routes (`health.ts`)
- `api/_lib/` — Server-only helpers (`admin.ts`, `r2.ts`, `ids.ts`)
- `shared/` — Code shared between frontend and API routes

---

## 1. Local Setup

1. **Install dependencies:**

   ```bash
   npm install
   ```

2. **Create `.env.local` from `.env.example`:**

   ```bash
   cp .env.example .env.local
   ```

   Fill in the `VITE_FIREBASE_*` values from your **dev** Firebase project (and server-only variables if testing `/api/*` with `vercel dev`). Never commit `.env.local`.

3. **Run the app locally (frontend + `/api/*`):**

   ```bash
   npm run dev
   ```

   Open `http://localhost:5173`. A dev-only middleware in `vite.config.ts` executes `/api/*.ts` routes locally in Node.js so you can build and test both the frontend and API routes before deploying to Vercel. _(You can also use `npx vercel dev` after linking your Vercel project.)_

4. **Run checks (type-check, lint, format check, tests, build):**
   ```bash
   npm run typecheck
   npm run lint
   npm run format:check
   npm test
   npm run build
   ```

---

## 2. Running the Firebase Emulator Suite (Local Auth + Firestore)

The Firebase Emulator Suite lets you run Authentication and Firestore locally on your machine without touching your cloud database.

1. **Prerequisite:** Install **Java (JDK 17 or 21)** on your machine (required by the Firestore emulator).
2. **Enable emulator mode in `.env.local`:**
   ```env
   VITE_USE_FIREBASE_EMULATOR=true
   ```
   _(You can still put your dev `VITE_FIREBASE_*` values or dummy strings for `apiKey`/`projectId` when running purely against the emulator.)_
3. **Start the emulators** (config is in `firebase.json`):
   ```bash
   npx firebase emulators:start
   ```
   - Auth Emulator: `http://127.0.0.1:9099`
   - Firestore Emulator: `http://127.0.0.1:8080`
   - Emulator UI: `http://127.0.0.1:4000`
4. In a second terminal, start the app (`npm run dev` or `npx vercel dev`).

---

## 3. Deploying to Vercel

1. Push this repository to GitHub.
2. Import the GitHub repository into **Vercel** (Framework Preset: **Vite**).
3. Add environment variables in **Vercel → Project → Settings → Environment Variables**:
   - **Preview** environment → use your **dev** Firebase project + **dev** R2 bucket.
   - **Production** environment → use your **prod** Firebase project + **prod** R2 bucket.
   - Generate a random string for `HEALTHCHECK_SECRET` (for example: `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"`).
4. Deploy. `vercel.json` automatically:
   - Rewrites non-`/api/*` paths to `/index.html` so React Router deep links (like `/admin/test`) do not 404 on refresh.
   - Leaves `/api/*` untouched.
   - Applies security headers (`Content-Security-Policy`, `X-Frame-Options`, `Referrer-Policy`, `X-Content-Type-Options`).
5. **After your first deploy:** copy your Vercel Preview and Production domains and add them to **Firebase Console → Authentication → Settings → Authorized domains**.

---

## 4. Verifying `/api/health`

- **Public basic check:**
  `GET https://<your-preview-url>/api/health`
  Returns `200` with `{ "ok": true }`.

- **Protected Firestore + R2 connectivity check:**
  Send header `x-health-secret: <your HEALTHCHECK_SECRET>` to `GET https://<your-preview-url>/api/health?check=services`:
  ```bash
  curl -H "x-health-secret: YOUR_HEALTHCHECK_SECRET" "https://YOUR_PREVIEW_URL/api/health?check=services"
  ```
  - Without the matching header, it returns `401` and exposes no database/storage details.
  - With the matching header, it reads `_health/ping` in Firestore and writes/reads `_health/ping.txt` in R2.

---

## 5. Manual Checklist (Account & Service Setup)

- [ ] **GitHub:** Create repo (e.g. `dualh-solutions/SDL-portal`), configure your git identity (`git config user.name` / `user.email`), and push `main`.
- [ ] **Firebase (`dev` and `prod` projects):**
  - [ ] Create two projects on the Spark (free) plan.
  - [ ] Enable **Authentication → Sign-in method → Email/Password** in both.
  - [ ] Enable **Cloud Firestore** in both (pick a nearby region).
  - [ ] Register a **Web App** in each to get `VITE_FIREBASE_API_KEY`, `VITE_FIREBASE_AUTH_DOMAIN`, `VITE_FIREBASE_PROJECT_ID`, `VITE_FIREBASE_APP_ID`.
  - [ ] In **Project Settings → Service accounts**, generate a private key JSON for `dev` (and later `prod`), Base64-encode it into `FIREBASE_SERVICE_ACCOUNT_B64`, and delete or store the JSON safely outside the repo.
- [ ] **Cloudflare R2 (`dev` and `prod` buckets):**
  - [ ] Create two private buckets (`dev` and `prod`).
  - [ ] Create an R2 API token with **Object Read & Write** permissions to get `R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`.
  - [ ] Configure CORS on each bucket to allow `http://localhost:5173` (dev) and your Vercel domains (`PUT`, `GET`, `HEAD`).
- [ ] **Vercel:**
  - [ ] Link the GitHub repo and configure Preview (`dev`) and Production (`prod`) env vars.
  - [ ] Add Vercel domains to Firebase Auth **Authorized domains**.
  - [ ] Test deep link refresh (`/admin/test`), `/api/health`, and `/api/health?check=services` with your `x-health-secret` header.
