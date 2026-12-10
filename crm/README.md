# Lumi Hospital CRM

Staff-facing hospital management app for Lumi Hospital: patients (UHID `LH-YYYY-NNNNNN`), appointments and queue,
EMR / consultations, prescriptions, billing and refunds, inventory, finance, CRM follow-ups, and the public booking API
used by the website. Next.js (App Router) + Prisma 7 + Postgres, shadcn/ui.

## One source of truth: the website
Departments, doctors (with OPD days/times), health packages, FAQs and hospital details live in the website's
`../web/src/data/site.js`. `npm run sync:site` exports them to `prisma/lumi-data.json`; `npm run db:seed` loads them
(specialities and packages become bookable **services**, doctors become **staff + weekly availability**).
Edit the website data, re-run `db:seed`, done. Existing staff passwords are kept.

## Run locally
```bash
npm install
cp .env.example .env            # fill DATABASE_URL (see below)
npm run db:local                # embedded Postgres on :5432 (own terminal) - dev only
npx prisma db push              # create tables
npm run db:seed                 # seed from website data; prints initial staff passwords ONCE
npm run dev                     # http://localhost:3000
```
Production uses a **new Supabase project for Lumi** (never another clinic's database).

## Public booking API (used by the website)
`GET /api/public/services` · `GET /api/public/doctors` · `GET /api/public/availability?doctorId&date` · `POST /api/public/appointments`
CORS: set `PUBLIC_SITE_ORIGIN` (comma-separated site origins). Server timezone is pinned to `Asia/Kolkata` (`src/instrumentation.ts`).

## Roles
ADMIN, DOCTOR, RECEPTIONIST, BILLING (see `requireRole()` in `src/actions/*`). Doctor accounts are `<doctor-id>@lumihospital.in`.

## Deploy (Vercel)
Second Vercel project with **Root Directory = `crm`**. Env: `DATABASE_URL`, `DIRECT_URL`, `PUBLIC_SITE_ORIGIN`, Supabase keys.
For migrations/db push use the direct (non-pooled) URL. The seed needs `../web/src/data/site.js`, so run it from the repo root checkout (locally), not on Vercel.

## Hospital data, barcodes and lab reports
```bash
npx prisma db push                           # adds the new tables
npm run db:seed:lumi                         # staff roster, pharmacy price list, lab test menu, hospital charges
LUMI_CONFIRM_RESET=yes npm run db:reset-data # DELETES all patient/billing/stock records (back up first); then run db:seed:lumi again
npm run db:seed:demo                         # optional: 1-2 sample records per section (local database only)
```
- `db:seed:lumi -- --real-doctors-only` deactivates the placeholder website doctors. Website online booking matches doctors by slug, so update the website roster at the same time.
- UHID barcodes are Code 128. Tube/wristband labels are 50 x 25 mm (`/api/labels/<patientId>`); `/scan` opens a patient from a USB scanner.
- Lab report formats and reference ranges live in `src/lib/lab/templates.ts`.
- Every section has View / Print / Download (letterhead PDF) and "Choose file" attachments (4 MB, stored in the database).
