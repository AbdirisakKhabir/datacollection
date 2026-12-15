# Telesom Data Collection Tool

Admin dashboard for the Telesom Marketing Department's data collection work.
- **Phase 1, User Management:** users, roles with a permission matrix, and an
  activity log. Every other module uses it for login and access control.
- **Phase 2, Survey Management:** create, design, translate, schedule, preview
  and publish surveys, with skip logic, versions and a shared survey engine.
- **Phase 3, Web Surveys and Responses:** the public survey page (`/s/<token>`),
  share links with QR codes and posters, response recording with quotas and
  limits, data quality checks and review, and the responses pages with export.
- **Phase 4, Dashboard and Reports:** live dashboard, survey results (charts per
  question, NPS/CSAT, cross-tabs, comparisons, text answers), branded PDF and
  Excel reports with comments, and scheduled reports by email.

Spec: `TLS-MKT-SP-DCT-V1.1` (Phase 1: AD-01, AD-01.1, DS-01; Phase 2: SB-01,
SB-02, LS-01, SR-01, LL-01.1, AD-02; Phase 3: web surveys and responses;
Phase 4: dashboard, analytics and reporting).

## Stack

One Next.js app holds the pages, the REST API and the business logic.

| Layer | Choice |
|---|---|
| Framework | Next.js 16 (App Router), React 19, TypeScript (strict) |
| API | Route Handlers under `src/app/api/` |
| Business logic | Services in `src/server/services/` |
| Database | MySQL 8 (`utf8mb4_unicode_ci`) through Prisma 7 and the MariaDB driver adapter |
| Auth | Auth.js v5 (Credentials, JWT cookie), bcrypt cost 12 |
| UI | Tailwind CSS v4 and the Base UI components in `src/components/ui` (TailAdmin) |
| Data and forms | TanStack Query, TanStack Table v9, React Hook Form with Zod |
| Text | next-intl, with all labels in `src/messages/en.json` |
| Tests | Vitest (services and API), Playwright (end to end) |

## Requirements

- Node.js 20.12 or newer (developed on Node 24)
- MySQL 8.0 or newer. MAMP works too: add `?socket=/Applications/MAMP/tmp/mysql/mysql.sock` to the URL.

## Setup

1. **Create the databases.** The second one is for the tests.

   ```sql
   CREATE DATABASE datacollection      CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
   CREATE DATABASE datacollection_test CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
   ```

2. **Configure.** Copy `.env.example` to `.env` and fill it in (see [Environment variables](#environment-variables)).
   Generate `AUTH_SECRET` with `npx auth secret`.

3. **Install, migrate and seed.**

   ```bash
   npm install          # also runs `prisma generate`
   npm run db:migrate   # applies prisma/migrations
   npm run db:seed      # permissions, 5 roles, 6 regions, the first Super Admin (+ demo data)
   ```

   The seed is safe to run again. It never overwrites permissions you changed
   on the four editable system roles.

4. **Run** `npm run dev` and open http://localhost:3000.

### Default login

| | |
|---|---|
| Email | value of `SUPER_ADMIN_EMAIL` (default `admin@example.com`) |
| Password | value of `SUPER_ADMIN_PASSWORD` (default `ChangeMe123`) |

You'll be asked to change the password at first login.

With `SEED_DEMO=true`, about 30 demo users are created across all roles and
regions, all with the password **`Demo12345`**. Find their emails on the Users
page. Demo data is never created when `NODE_ENV=production`.

## Environment variables

| Variable | Purpose |
|---|---|
| `DATABASE_URL` | MySQL connection, e.g. `mysql://user:pass@localhost:3306/datacollection` |
| `TEST_DATABASE_URL` | Separate database for Vitest and Playwright. Must differ from `DATABASE_URL`. |
| `AUTH_SECRET` | Signs the session cookie |
| `AUTH_URL` | Public URL of the app, e.g. `http://localhost:3000` |
| `AUTH_TRUST_HOST` | `true` when running behind a proxy or on localhost |
| `SUPER_ADMIN_NAME`, `SUPER_ADMIN_EMAIL`, `SUPER_ADMIN_PASSWORD` | First Super Admin created by the seed |
| `SEED_DEMO` | `true` to add demo users, surveys and about 300 responses (ignored in production) |
| `UPSTASH_REDIS_REST_URL`, `UPSTASH_REDIS_REST_TOKEN` | Redis rate limiting in production. When empty, an in-memory limiter is used. |
| `CRON_SECRET` | Bearer token for `POST /api/cron/survey-status` (see [Scheduler](#survey-scheduler-cron)). |
| `PUBLIC_SURVEY_URL` | Base URL printed in share links and QR codes, e.g. `https://survey.telesom.com`. Defaults to `AUTH_URL`. |
| `IP_HASH_SALT` | Secret salt: respondent IPs are stored only as SHA-256 hashes. |
| `PUBLIC_EMBED_ORIGINS` | Sites allowed to embed `/s/...` in an iframe (space-separated). Empty = none. |
| `TURNSTILE_SITE_KEY`, `TURNSTILE_SECRET_KEY` | Cloudflare Turnstile for the survey "Bot check" option. Without keys the check is skipped. |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASSWORD`, `SMTP_FROM` | Email for scheduled reports. Without `SMTP_HOST`, schedules still run and files are kept in Report history. |
| `REPORT_EMAIL_DOMAINS` | Domains Admins may send reports to outside the user list, e.g. `telesom.net`. |
| `REPORT_RETENTION_DAYS` | How long generated report files are kept (default 90). |
| `STORAGE_DRIVER` | `local` (files under `storage/reports/`, never public) or `s3` with `S3_ENDPOINT`, `S3_BUCKET`, `S3_ACCESS_KEY`, `S3_SECRET_KEY` (any S3-compatible service; `S3_REGION` optional). |
| `REPORT_RENDER_URL` | URL the server's Chromium uses to open the print page for PDFs. Defaults to `AUTH_URL`; set it when the public URL isn't reachable from the server itself (e.g. `http://127.0.0.1:3000`). |
| `SEED_LOAD_TEST` | `true` adds one survey with 100,000 responses (speed check; never in production). |

## Scripts

| Command | What it does |
|---|---|
| `npm run dev` / `build` / `start` | Next.js |
| `npm run lint` | ESLint |
| `npm run typecheck` | `tsc --noEmit` |
| `npm test` | Vitest unit and API tests against `TEST_DATABASE_URL` |
| `npm run test:e2e` | Playwright. Builds the app into `.next-e2e`, starts it on port 3100 against the test database, and runs `tests/e2e`. Run `npx playwright install chromium` once first. |
| `npm run db:migrate` | `prisma migrate dev` |
| `npm run db:deploy` | `prisma migrate deploy` (production) |
| `npm run db:seed` | Seed script |

The tests never touch `DATABASE_URL`. They apply migrations to the test
database with `migrate deploy`, run the seed, and create uniquely named records,
so the test database doesn't need to be empty. To start it fresh, drop and
recreate `datacollection_test` yourself.

## Reports setup (Phase 4)

1. **Chromium for PDFs.** On the server run `npx playwright install chromium --with-deps`
   once (and after upgrading `playwright-core`). The PDF is printed from
   `/print/reports/<id>`, opened with a one-time signed token (2 minutes).
2. **Email.** Fill the `SMTP_*` variables. Scheduled reports attach the files when
   they're under 10 MB, otherwise they link to Report history.
3. **Storage.** `STORAGE_DRIVER=local` keeps files in `storage/reports/` (back it up,
   keep it out of `public/`), or use `s3`. Downloads always go through
   `/api/report-runs/<id>/download`, which checks permissions.
4. **Cron.** Call the reports job **every 5 minutes**:

   ```bash
   */5 * * * * curl -fsS -X POST -H "Authorization: Bearer $CRON_SECRET" https://YOUR-HOST/api/cron/reports > /dev/null
   ```

   It runs due schedules (once, even if two calls overlap), retries failed runs
   after 5 and 30 minutes, stops schedules whose survey closed or end date passed,
   and deletes files older than `REPORT_RETENTION_DAYS`.
5. **Existing data.** After upgrading from Phase 3, run `npx tsx scripts/backfill-analytics.ts`
   once. It fills the new `answers.surveyId` and `answer_selections` used by the
   results queries, and is safe to run again.
6. **MySQL memory.** Results scan every answer of a survey. Give MySQL an
   `innodb_buffer_pool_size` of at least 1 GB in production (MAMP's default is 128 MB).

## Survey scheduler (cron)

Scheduled surveys go live at their start time and close at their end time
through one endpoint. Call it **every minute**:

```bash
# crontab -e
* * * * * curl -fsS -X POST -H "Authorization: Bearer $CRON_SECRET" https://YOUR-HOST/api/cron/survey-status > /dev/null
```

It moves `SCHEDULED` surveys whose start has passed to `LIVE`, and `LIVE` or
`PAUSED` surveys whose end has passed to `CLOSED`. It also marks unfinished
responses `ABANDONED` after the survey's "abandon after" hours (respondents can
still resume them). It is safe to run twice at
the same time; each change is written to the activity log as "System". On a
hosting platform, use its scheduler with the same header.

## Where things are

```
prisma/
  schema.prisma, migrations/, seed.ts
src/
  app/[locale]/(admin)/              dashboard shell (signed-in pages)
    page.tsx                         dashboard
    admin/users/…                    list, new, [id], [id]/edit
    admin/roles/…                    list, [id] (permission matrix)
    admin/activity-log/page.tsx
  app/[locale]/(full-width-pages)/(auth)/  login, change-password
  app/api/…                          REST Route Handlers
  server/
    access.ts                        modules and actions (one source of truth)
    authorize.ts                     getCurrentUser, requireUser, requirePermission, can
    auth.ts, auth.config.ts          Auth.js
    services/                        users, roles, activity-log, auth, me, …
    http.ts                          route wrapper: consistent JSON errors
    page-guard.ts                    guardPage() for Server Components
  lib/
    validation/                      Zod schemas shared by client and server
    permission-matrix.ts             pure checkbox logic (unit-tested)
    can.tsx                          PermissionsProvider, useCan(), <Can>
  components/admin/                  users, roles, activity-log UI
  components/surveys/                survey list, overview, settings, versions, preview, publish
  components/survey-builder/         the builder (zustand store, canvas, properties, logic map)
  components/surveys/share/          share page: main link, QR, invitation text, tracked links
  components/responses/              responses list, summary/chart, response detail
  components/data-quality/           review queue with side panel and bulk actions
  components/public-survey/          the respondent's page (/s/<token>)
  app/s/[token]/                     public survey page (own root layout)
  app/api/public/s/[token]/          public survey API
  server/services/response-recorder.ts   the only place answers are saved
  server/public-survey.ts            cookies, IP hash, rate limits, Turnstile, test mode
  server/quality/                    quality checks
  server/analytics/                  results, dashboard, cross-tab, compare, text, scores (Phase 4)
  server/services/reports.ts, report-*.ts  saved reports, runs, PDF/Excel, schedules
  server/storage/                    report file storage (local / S3)
  components/results/                survey Results tab (filters, five tabs)
  components/reports/                reports library, builder, schedule dialog, report document
  components/charts/                 Recharts wrappers in the brand palette
  app/print/reports/[id]/            PDF print page (own root layout, token, no session)
  server/survey-engine/              pure TypeScript: nextQuestion, renderQuestion, parseReply, validateSurvey
  server/languages.ts                language codes (old data, report labels)
  proxy.ts                           login redirect + next-intl (Next 16 name for middleware)
tests/
  unit/, api/                        Vitest
  e2e/                               Playwright
```

## How access control works

- **Permissions** are `module.action` strings such as `surveys.create`, all defined in
  `src/server/access.ts`. To add a module, add one line there and run the seed.
  The API, the matrix and the seed all pick it up.
- **Every Route Handler** starts with `requirePermission(...)`. **Every page** calls
  `guardPage("<module>.view")` and shows the 403 page when it fails. The UI
  helpers `useCan()` and `<Can>` only hide controls; the server makes the decision.
- **Sessions:** the JWT holds only `userId` and `sessionVersion`. Each request reloads
  the user, role and permissions from the database and rejects the session if
  the user is deleted, inactive or locked, or if `sessionVersion` changed.
  Deactivating a user, changing their role or resetting their password bumps
  `sessionVersion`, which ends their sessions at once.
- **Business rules** live in the services. These include the last active Super
  Admin, no changes to your own account, Super Admin assignment and roles that
  still have users.
- **Activity log** entries are written with `logActivity()`, inside the same
  transaction as the change. The log is append-only, and password, hash and
  token fields are stripped automatically.

## Survey engine

`src/server/survey-engine/` decides how a survey behaves: which question comes
next (display conditions, then logic rules, then the default order), exactly
what a respondent sees on Web, SMS and USSD, how an SMS/USSD reply becomes an
answer, and what blocks publishing. It has no database or React code, so the
builder, the preview and later the SMS/USSD gateway and field app all behave
the same way. Channel limits (160/70 SMS, 182 USSD, 8 options per USSD page)
are in `limits.ts`; fixed Somali/English channel wording is in
`channel-text.ts` (the Somali wording still needs Marketing's confirmation).

Published versions never change. "Edit survey" copies the current version into
a new draft; publishing it supersedes the old one. Questions and options are
linked by **key**, so answers can be compared across versions.

## Web surveys and responses (Phase 3)

- **Public page** `src/app/s/[token]/` has its own root layout (no dashboard
  shell, no next-intl, no session) and is excluded from `proxy.ts`. Respondent
  texts are in `src/messages/public.{so,en}.json`. It uses its own CSP
  (Turnstile allowed, `frame-ancestors` from `PUBLIC_EMBED_ORIGINS`).
- **Public API** `src/app/api/public/s/[token]/…`: `GET` (start-screen info,
  counts one visit per device per day), `start`, `resume`, `answer` (one page),
  `back`, `files`. The browser never sends a response id: an HTTP-only
  `dct_resume_<token>` cookie identifies the response (7 days), `dct_device`
  the device (1 year). Limits: 60 requests/min per IP hash, 10 starts/hour per
  IP hash per survey. `?test=1` makes a test response for signed-in users with
  `surveys.view`; tests count nothing.
- **Recording** goes through `src/server/services/response-recorder.ts` only.
  The server checks that the page sent is the one expected (409 otherwise) and
  validates every answer with the survey engine. Completing a response locks
  the survey and quota rows, so the last quota place goes to exactly one
  respondent; reaching the response limit closes the survey (logged as System).
- **Counts** (`survey.completedCount`, `survey_quotas.achieved`,
  `share_links.completes`) include only completed, non-test, non-rejected,
  non-deleted responses. `quotas.ts` keeps them in step when a response is
  marked as a test, deleted, rejected or approved.
- **Quality checks** (`src/server/quality/`) run after completion: too fast,
  duplicate phone/device, many from one network, straight-lining, random text.
  Flagged responses wait on **Data Quality** for approval or rejection.
- **Export** (`/api/responses/export`) streams one survey as Excel (with a
  Questions sheet) or CSV (UTF-8 with BOM), up to 100,000 rows. Columns: one per
  question, `q__option` 0/1 columns for multiple choice, `q__other` for "Other"
  text; `(skipped)` for skipped and empty for "not shown".

## Dashboard and reports (Phase 4)

- **Which responses count** is defined once in `src/server/analytics/countable.ts`:
  completed, not rejected, not a test, not deleted, and inside the user's region
  scope (scoped users never see responses without a region). Flagged responses
  count; "Exclude flagged" removes them. "Include partial answers" adds unfinished
  responses to question charts only, never to KPIs or scores.
- **Analytics** (`src/server/analytics/`): `filters.ts` turns the shared filter
  (`lib/validation/analytics.ts`) into parameterised SQL; `aggregate.ts` (per
  question, summary), `crosstab.ts`, `compare.ts`, `text.ts`, `scores.ts` (pure
  NPS/CSAT/average), `findings.ts` (key finding sentences), `dashboard.ts`.
  Answers from every version are grouped by question and option key.
- **Speed:** results read answers and `answer_selections` from covering indexes,
  starting from the counted responses. Results are cached in memory: 60 s for live
  surveys, 1 hour for closed ones, and cleared when a response is approved,
  rejected, deleted or marked as a test. On the development MAMP MySQL (128 MB
  buffer pool), a survey with 100,000 responses loads in about 2.7 s uncached and
  0.2 s cached.
- **Reports:** saved in `saved_reports` (filters + ordered sections + comments);
  files in `report_runs` via `server/storage`; schedules in `report_schedules`
  (times in Africa/Mogadishu, stored in UTC). Scheduled reports use the owner's
  region scope.

## Reports menu

*Reports* in the sidebar opens four pages (all need `reports.view`; Excel export needs `reports.export`):

- **Saved reports**: the report builder and schedules (Phase 4).
- **Primary analysis**: everything collected in a period across all surveys in your region scope. Filters: date range, survey, category, region, channel, field agent, quality. KPIs, then a chart and a table for each breakdown (over time, by survey, region, channel, status, quality and field agent). Export to Excel.
- **Response report**: every response matching the same filters as the Responses page (any status, by start date). KPIs, then a chart and a table for each breakdown: started and completed per day, by survey, status, quality, channel, region, customer type, device, time to complete, time of day, day of week and quality flags, plus the latest 20 responses (with a link to the filtered Responses list). Export Excel/CSV once a survey is chosen.
- **Survey report**: one survey over a date range. KPIs, NPS/CSAT, key findings, charts and tables over time, by region and by source, quotas, and a chart plus table for every question. Print or export to Excel.

## Field app (Phase 5)

Field agents collect face-to-face interviews with a phone app that works with
no internet. It is a PWA at **`/collect`**, part of this Next.js app.

### Install it on a phone

1. The phone must reach the server over **HTTPS** (service workers, install and
   GPS only work on HTTPS or `localhost`). On a LAN, use a tunnel such as
   `cloudflared tunnel --url http://localhost:3000` or `ngrok http 3000` and open
   the `https://…/collect` address it prints.
2. Open `https://<server>/collect` in Chrome (Android) and sign in with the
   agent's email and password. The agent's role needs `responses.create`.
3. Set a 4-digit PIN, allow location, and tap **Install** (or Chrome menu ›
   *Add to Home screen*). The app then opens from the home screen like any app.
4. The first sync downloads the agent's assignments and surveys. After that the
   phone works offline; interviews are sent automatically when there is
   internet (on opening, when the connection returns, every 10 minutes, and in
   the background where Chrome supports Background Sync).

The service worker is only registered in production (`npm run build && npm start`);
`next dev` serves the app without offline support.

### Test offline

1. `npm run build && npm start`, open `/collect`, sign in, set the PIN and let
   it sync once.
2. In Chrome DevTools › Application › Service workers, tick **Offline** (or turn
   on aeroplane mode on the phone).
3. Reload: the app still opens. Do a few interviews; the top bar shows how many
   are waiting.
4. Go back online: they are sent within seconds and appear under **Field Work**
   and **Responses** (channel *Field*). Sending the same interview twice never
   creates a second response (`clientResponseId` is unique).

### How it works

- **Phone side** (`src/field/`, screens in `src/components/field-app/`): Dexie
  (IndexedDB) stores assignments, survey versions, regions, quotas and
  interviews; `sync.ts` uploads waiting interviews in batches and downloads
  changes, with a lock so the page and the service worker never sync at the same
  time. The survey engine is the same code as the server's (`src/shared/survey-engine`).
- **Server side**: `services/field-devices.ts` (device tokens: random, only the
  SHA-256 is stored, 30 days, renewed on every upload; sign-out / block),
  `services/field-sync.ts` (download + `processInterview`: duplicates, ownership,
  answer validation, path replay, clock correction, field flags, then
  `recordCompleteResponse`), `services/field-assignments.ts` (assignments, map,
  agents, upload issues). API under `/api/field/*` (device token) and
  `/api/field-assignments`, `/api/field-devices`, `/api/field-upload-issues`
  (dashboard, `field_assignments.*` permissions).
- **Quality checks** for field interviews are in `src/server/quality/field-checks.ts`
  (no GPS, low accuracy, outside the area, moved, same spot, wrong clock, path
  mismatch, after close, late sync); limits in `quality/limits.ts` (`FIELD_LIMITS`).
- **Dashboard:** *Field Work* in the sidebar: assignments (with the area map),
  details, map, agents, devices and upload issues. Responses, Data Quality and
  Results have an *Agent* filter; Results can cross-tab by *Agent*.
- **Lost phone:** Field Work › Devices › **Block**. At its next sync the phone
  deletes everything, including unsent interviews. *Sign out* waits until the
  phone has sent its interviews.
- **Demo data:** with `SEED_DEMO=true`, `npm run db:seed` adds 4 field agents
  (`field.agent1@example.com` … password `Demo12345`), 6 assignments around
  Hargeisa, Burao and Borama, and about 200 field interviews.
- Map tiles come from OpenStreetMap (`tile.openstreetmap.org`, allowed in the CSP).

## Settings, regions and go-live (Phase 6)

- **Settings** (`Administration › Settings`): every setting is listed once in
  `src/server/settings/registry.ts` (key, group, Zod schema, default, secret).
  `getSetting()` reads stored value → `.env` value → default, through a
  60-second cache that every change clears. Secret settings (SMTP password) are
  encrypted with AES-256-GCM (`SETTINGS_ENCRYPTION_KEY`).
  Security and Data retention can only be changed by a Super Admin.
- **Regions and districts** (`Administration › Regions`): tree with usage
  counts, drag to reorder, deactivate instead of delete when in use, GeoJSON
  region map (shown on the dashboard's *Responses by region* card).
- **Somali dashboard**: `src/messages/so.json` has every key of `en.json`.
  Users switch EN | SO in the user menu (saved on their profile).
  `npm run i18n:check` (part of `npm test`) fails on missing keys, different
  placeholders or unused keys. Terms: `docs/guides/glossary.md` (to be confirmed
  by Marketing). API error messages and activity-log texts stay English.
- **Notifications**: bell in the top bar, `/notifications`, per-type in-app and
  email preferences. `notify()` in `services/notifications.ts`; time-based ones
  run hourly from `POST /api/cron/notifications`.
- **Two-step login**: the authenticator-app (TOTP) version was removed
  (migration `20261214100000_remove_two_factor`); SMS codes come later. Sign-in
  and "Confirm it's you" use the password only.
- **Privacy** (`Administration › Privacy`): find and erase a respondent's data by
  phone number; nightly retention clean-up (`POST /api/cron/cleanup`).
- **System** (`Administration › System`) and `GET /api/health` (public, no data).
  Every cron endpoint is wrapped in `trackCron()` (`cron_runs` table).
- **Logs**: pino JSON lines (`LOG_LEVEL`), never passwords, tokens, phones or
  answers. **Errors**: Sentry/GlitchTip when `SENTRY_DSN` is set.
- **Help**: user menu › Help renders the guides in `docs/guides/`.
- **Go-live**: `deploy/` (Dockerfile, compose, Nginx, crontab, backup/restore),
  `load-tests/` (k6), and in `docs/guides/`: the runbook, security checklist,
  UAT checklist, load-test results and the user guides.

Cron jobs (production: `deploy/crontab`):

| Endpoint | When |
|---|---|
| `POST /api/cron/survey-status` | every minute |
| `POST /api/cron/reports` | every 5 minutes |
| `POST /api/cron/notifications` | every hour |
| `POST /api/cron/cleanup` | every night at 02:00 |

New environment variables: `APP_ENV`, `APP_VERSION`, `SETTINGS_ENCRYPTION_KEY`,
`SENTRY_DSN`, `NEXT_PUBLIC_SENTRY_DSN`, `LOG_LEVEL`, `RATE_LIMIT_MULTIPLIER`
(load tests on staging only). See `.env.example` and
`deploy/.env.production.example`.

## Security measures (Phase 7)

- **Sessions** are rows in `user_sessions` (`src/server/security/sessions.ts`); the JWT carries only the session id. 8 h idle, 12 h absolute, 3 per user. *My sessions*: `/account/sessions`.
- **Passwords**: `src/shared/password-strength.ts` (zxcvbn, offline) + `security/passwords.ts` (length by role, history of 5). New-device alerts: `security/login-session.ts`.
- **Step-up**: risky actions call `requireStepUp()` (`security/step-up.ts`); the API answers `403 STEP_UP_REQUIRED` and `lib/api-client.ts` shows the password dialog and retries.
- **Encryption**: key ring `ENCRYPTION_KEYS` (`security/crypto/keys.ts`), phone numbers as `phoneEnc`/`phoneHash`/`phoneLast4`, field interviews encrypted on the phone (`src/field/crypto.ts`), report files encrypted. Rotate with `scripts/rotate-keys.ts`.
- **Requests**: `route()` checks the Origin (CSRF), body size, id format, read-only mode; bodies are strict (unknown fields → 422); 500s carry an error id. Uploads: `security/uploads.ts`. Exports: `security/exports.ts` (watermark, reason, approval, 10-minute single-use links) and `security/spreadsheet-safe.ts`.
- **CSP**: nonce per request in `src/proxy.ts` (`security/csp.ts`); `CSP_REPORT_ONLY` / Settings › Security+ for the first week on staging.
- **Monitoring**: detectors (`security/detectors.ts`, pure) fed by `security/monitor.ts`; alerts `security/alerts.ts`; `/api/cron/security` every 5 min, `?task=nightly`, `?task=summary`. Activity log hash chain `security/log-chain.ts`, checked by `scripts/verify-log-chain.ts`.
- **Security Center** `/admin/security` (permission `security.view/update`): overview, alerts, sessions, access reviews, who-can-do-what, approvals, emergency switches.
- **Route registry** `src/server/route-registry.ts`: every handler and its permission; `tests/api/authorization-matrix.test.ts` calls each one as each role.
- **Deploy**: `scripts/deploy-migrate.sh` (migrations with phone encryption in between, seed, chain seal, `scripts/db-grants.ts`); hardened `deploy/docker-compose.prod.yml`; CI in `.github/workflows/`.
- Documents: `docs/security/` (ASVS L2 mapping, data classification, incident response, routine, server hardening, policies).

## Documentation section

`/docs` is a documentation website inside the app (menu, search with ⌘K, "On this page", previous/next). Pages are Markdown in `docs/manual/<section>/*.md` with a small front matter; the order is in each folder's `_meta.json`. Loader: `src/server/docs.ts`; components: `src/components/docs/`.

## Deliberate differences from the build spec

- **Next.js 16** instead of 15. The auth redirect lives in `src/proxy.ts`, because
  Next 16 renamed `middleware.ts`.
- **Base UI components** (the existing TailAdmin `ui/*` set) instead of shadcn/ui,
  and the existing **blue brand and Outfit font** instead of Telesom green and Roboto.
  This was chosen by the project owner.
- **Saving a role's permissions doesn't log its users out.** Permissions are read
  from the database on every request, so menus change on the user's next page
  load, which is what the spec's end-to-end scenario expects. Bumping
  `sessionVersion` here would sign everyone with that role out. Role changes on a
  single user, deactivation and password resets still bump it.
- **`mustChangePassword` is enforced in the dashboard layout and the API**, not in
  the proxy, because the JWT intentionally carries only `userId` and `sessionVersion`.
- **An Admin can't manage Super Admin accounts.** This is an extra safeguard so a
  non-Super Admin can't reset a Super Admin's password.
- **Logout is recorded** through `POST /api/me/logout`, which the user menu calls
  before Auth.js signs the user out.
- **Phase 2:** survey pages live at `/surveys/...` inside the existing
  `(admin)` shell. `date-fns-tz` is not used: Somaliland time is a fixed UTC+3,
  handled in code. Text questions have no "paragraph" setting yet (the spec's
  schema has no column for it). Saving a draft rewrites its questions by key,
  so question ids change on each save; everything refers to keys.
- **Phase 3:** the public page shows Google Forms-style pages (the survey's page
  breaks) rather than one question per screen, as agreed. The server still
  validates every page. Full phone numbers are shown only to users with
  `responses.export`; others see `+252 63 ••• 4567`.
- **Phase 4:** the dashboard is the existing home page `/` (`/dashboard` redirects
  there), with the coloured Users/Surveys/Respondents/Roles cards kept above the
  new survey numbers. Charts are Recharts (SVG, sharp in PDFs); ApexCharts stays
  where it was used. The region map is not built (no GeoJSON yet). The UI keeps
  the TailAdmin blue and Outfit font; the spec's brand colours are used for chart
  colours and score badges. The print token is one-time within one server
  process (kept in memory).
