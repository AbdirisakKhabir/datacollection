# AGENTS.md — TailAdmin Pro

Next.js 16 (App Router) · React 19 · strict TypeScript · Tailwind CSS v4 · next-intl v4 · Base UI · react-hook-form + zod · TanStack Table · ApexCharts · FullCalendar · Swiper · flatpickr

- Scripts: `npm run dev`, `npm run build`, `npm run start`, `npm run lint` (`eslint .`). Format with Prettier (`prettier-plugin-tailwindcss` sorts classes). Node >= 20.9.
- Path alias `@/*` → `src/*`. Use it for cross-folder imports; relative imports within a feature folder.
- Don't install new packages without asking the user. Check `package.json` first. Most needs are already covered.

## Data Collection Tool (Phase 1: user management)

The TailAdmin demo pages were removed. The app is now the Telesom Data Collection Tool; see `README.md`.

- **Server layer** in `src/server/`: `access.ts` (all `module.action` permissions), `authorize.ts` (`getCurrentUser`, `requirePermission`, `can`), `services/*` (all business rules), `http.ts` (`route()` wrapper giving the JSON error shape), `page-guard.ts` (`guardPage()` for pages).
- **Every Route Handler** starts with `requirePermission(...)` inside `route(...)`. **Every dashboard page** calls `guardPage("<module>.view")` and returns `<Forbidden />` on null. Client checks (`useCan`, `<Can>` from `@/lib/can`) are hints only.
- **DB**: Prisma 7 + MySQL via `@prisma/adapter-mariadb`; the client is generated into `src/generated/prisma` (import from `@/generated/prisma/client`). Never select `passwordHash` outside login; use `safeUserSelect`.
- **Activity log**: write with `logActivity(input, { tx, actor })` inside the same transaction as the change. Append-only.
- **Validation**: shared Zod schemas in `src/lib/validation/*`; messages are keys under `validation.*` in `en.json` (translate on the client with `useFieldError()`).
- **Server text** (API errors, log descriptions) comes from `en.json` via `msg()` in `src/server/messages.ts`.
- Only the `en` locale exists today (`src/messages/en.json`); Somali comes later.
- Tests: `npm test` (Vitest, `TEST_DATABASE_URL`), `npm run test:e2e` (Playwright, port 3100, test DB).

## Phase 2: Survey Management

- **Survey engine** `src/server/survey-engine/` is pure TS (no DB, no React) and safe to import on the client. All survey behaviour (next question, channel rendering, reply parsing, validation) goes there, not into services or components. Limits live in `limits.ts`.
- **Services**: `surveys.ts` (list, create, settings, region scope via `surveyScopeWhere`, `loadDefinition`), `survey-drafts.ts` (save tree with `revision`, Edit survey), `survey-publishing.ts` (`changeStatus` is the only way to change status; `publish`, cron), `survey-versions.ts`, `survey-translations.ts`, `survey-preview.ts`. DB ↔ engine mapping is in `survey-tree.ts`.
- **Published/superseded versions are read-only.** Never write to them; start a draft instead.
- **Builder** state is one zustand store (`components/survey-builder/store.ts`); edits go through `edit(recipe)` with pure functions from `ops.ts` (undo/redo + autosave depend on it). The UI is Google Forms–style: one column of cards (`canvas/`), the selected card is edited in place (`question-card.tsx`, `answer-editor.tsx`, type change via `changeType`), and logic/display/advanced settings open in a sheet from the card's ⋮ menu (`properties/index.tsx`).
- **Survey categories** are rows in `survey_categories` (service `survey-categories.ts`, page `/surveys/categories`); surveys link by `categoryId`. Never hard-code category lists. Manage = `surveys.update`, delete = `surveys.delete`; a category in use can only be deactivated.
- **One language per survey**: there are no survey languages or translations. Authors write the texts in the language they want; they are stored under `survey.defaultLanguage` (new surveys use `DEFAULT_TEXT_LANGUAGE`, copies keep the source's key). `enabledLanguages()`/`versionLanguages()` return just that key. Fixed respondent texts (`channelText()`, `publicMessages()`, `publicTexts()`) are English only. Old translations in the DB are ignored, not deleted.
- Survey status colours are the `status-*` tokens in `globals.css`.

## Phase 3: Web Surveys and Responses

- **Public page** `src/app/s/[token]/` (own root layout, outside `[locale]`, excluded from `proxy.ts`; texts in `src/messages/public.{so,en}.json` via `publicMessages()`/`pt()`, not next-intl). Public API under `src/app/api/public/s/[token]/`; helpers in `src/server/public-survey.ts`. Never trust a response id from the browser: the resume cookie identifies the response.
- **All answers are saved through `services/response-recorder.ts`** (`startResponse`, `submitPage`, `goBack`, `completeResponse`). Other channels (SMS/USSD/field) must call it too.
- **Counts** change only through `adjustCounts()` in `services/quotas.ts`, using `isCounted()` before/after. Any new status change (test, delete, reject, approve) must do the same in its transaction.
- Share links: `services/share-links.ts` (`ensureDefaultLink` on first publish). Responses: `services/responses.ts`, export `services/response-export.ts`, review `services/data-quality.ts`. Quality checks: `src/server/quality/`.
- Activity modules `distributions`, `responses`, `data_quality`: add new actions to `components/admin/activity-log/constants.ts`, `action-label.tsx` colours and `activityLog.actions` in `en.json`.

## Phase 4: Dashboard and Reports

- **Read-only analytics** in `src/server/analytics/`. Every count uses `countedSql`/`countedWhere` from `countable.ts` (never re-implement "which responses count") and filters from `filters.ts` (`responseSql`, parameterised with `Prisma.sql`, never string-built SQL). Results are grouped by question/option **key** across versions (`questions.ts`).
- Choice answers are counted from `answer_selections`; the recorder fills it and `answers.surveyId`. Any new code that writes answers must do the same (or run `backfillAnalytics`).
- Results go through `services/results.ts` (permission + region scope + `cached()`); clear the cache with `invalidateSurvey()` whenever counting changes.
- Charts: Recharts components in `components/charts/` (brand palette in `palette.ts`, `isAnimationActive={false}` so PDFs are complete). ApexCharts remains for older charts.
- **Reports menu** is a sidebar dropdown: Saved reports (`/reports`), Primary analysis (`/reports/primary-analysis`: cross-survey, `analytics/primary.ts` + `services/analysis-reports.ts`, API `/api/analysis/primary[/export]`) and Survey report (`/reports/survey-report`: one survey + date range, reuses the results summary/questions APIs) and Response report (`/reports/response-report`: `services/response-report.ts`, whose `responseSql` must stay the SQL twin of `responseWhere`; a test checks they match). UI in `components/analysis-reports/`.
- Reports: `services/reports.ts`, `report-data.ts` (one function builds everything a report shows), `report-render.ts` (PDF via playwright-core + `/print/reports/[id]`, Excel via `report-excel.ts`), `report-runs.ts`, `report-schedules.ts` (cron, retries). Activity module `reports`.

## Phase 5: Field App

- **Field PWA** `src/app/collect/` (own root layout, outside `[locale]`, excluded from `proxy.ts`): one client app `components/field-app/`, local data and sync in `src/field/` (Dexie). Texts in `src/messages/field.{so,en}.json` via `translator()`, not next-intl. Service worker `src/app/sw.ts` (Serwist, served at `/serwist/sw.js`, scope `/collect`, production only).
- **Survey engine** now lives in `src/shared/survey-engine/` (`@/server/survey-engine` re-exports it). Phone and server must run the same code.
- **Field uploads** go through `services/field-sync.ts` → `recordCompleteResponse()` in `response-recorder.ts` (one transaction, counts, selections, quality checks). Never trust the phone: validate answers and replay the path. `clientResponseId` makes uploads idempotent.
- **Device auth**: field API routes use `fieldRoute()` (`src/server/field-route.ts`), never sessions. Tokens are stored hashed only.
- **Assignment counts**: `fieldAssignment.completedCount` changes only inside `adjustCounts()`.
- Field quality checks are pure functions in `src/server/quality/field-checks.ts`; limits in `FIELD_LIMITS`.
- Dashboard pages under `app/[locale]/(admin)/field-assignments/`, components in `components/field-work/` (Leaflet map in `field-work/map`, always loaded with `ssr: false`). Activity module `field_assignments`.
- Analytics filter `agentIds` and cross-tab field `agent` use `responses.collectedById`.

## Phase 6: Settings, Regions and Go-Live

- **Settings**: never hard-code a limit, text or rule that has a setting. Add it to `src/server/settings/registry.ts` (key, group, Zod schema, default, `secret`, optional `env` fallback) and read it with `getSetting()` / `getSettings()` from `@/server/settings` (cached 60 s; `updateSettings` clears it and logs old → new). Labels/help in `en.json` + `so.json` under `settings.fields.<key with _>`. Internal values (region map file) use group `internal` and `updateSettingRaw`.
- Browser-side display settings (score colours, date format) reach the client through `<ScoreLimits>` in the admin and print layouts (`@/shared/score-limits`). The field app gets its rules in the download (`settings`) and stores them in Dexie (`src/field/app-settings.ts`).
- **Regions**: districts are `Region` rows with `type: "DISTRICT"`; every region dropdown/list must filter `type: "REGION"` and order by `sortOrder`. Inactive places can't be chosen for new things. Service `services/regions.ts`.
- **i18n**: `so.json` must have every key of `en.json` with the same `{placeholders}`; `npm run i18n:check` runs in `npm test`. Server texts (`msg()`) stay English. Words: `docs/guides/glossary.md`.
- **Notifications**: `notify({ type, userIds | permission + regionIds, title, body, link, dedupeKey })` in `services/notifications.ts`; never throw from it. New types go in `src/lib/notifications.ts` plus `notifications.types/typeHelp/messages` texts.
- **Two-step login**: the authenticator-app (TOTP) version was removed; SMS codes will come later. Login and step-up use the password only. Old `2fa_*` activity actions stay in the activity-log constants for history.
- **Cron**: every `/api/cron/*` route is `cronRoute(name, fn)` from `src/server/cron/track.ts` (CRON_SECRET + `CronRun` row). Add new jobs to `CRON_JOBS` and `deploy/crontab`.
- **Security**: every Route Handler checks permissions or is on the public list in `tests/unit/route-scan.test.ts`. Client IP comes from `clientAddress()` (X-Real-IP set by Nginx). Logs go through `logger` (`src/server/logger.ts`), never `console`, and never contain passwords, tokens, phones or answers.
- **Deploy**: `deploy/` (Docker standalone image with Chromium, compose, Nginx, crontab, backup/restore). The seed refuses demo data when `NODE_ENV`/`APP_ENV` is production (`prisma/seed-guard.ts`).

## Phase 7: Security

- **Sessions** are `UserSession` rows (`src/server/security/sessions.ts`); tests' `actAs()` creates one (with a fresh step-up unless `{ stepUp: false }`).
- **Risky actions** call `requireStepUp(user, action)` (list in `security/step-up.ts`). New ones go there too. Step-up is the password only.
- **Responses Excel export** is a Google Forms–style "Form responses 1" sheet: Timestamp, then question texts as a highlighted header, banded rows (`answerColumns()` in `lib/response-export.ts`, layout in `services/response-export.ts`, also used by the results Excel); the CSV keeps every detail column and question keys.
- **Response report summary** (Google Forms–style cards per question) is `services/response-summary.ts`, counted over the report's own `responseSql`; UI in `analysis-reports/response-report/summary/`, pie `charts/forms-pie.tsx`.
- **Every Route Handler** is listed in `src/server/route-registry.ts`; the authorization matrix test fails otherwise. Handlers use `route()` (CSRF, body size, id checks, read-only mode, error ids).
- **Request bodies are strict** (`parseBody` rejects unknown fields); pass `{ strict: false }` only with a reason (field uploads).
- **Phone numbers**: never a plain column. Write with `phoneColumns()`, search with `phoneHash()`, show with `displayPhone()` (`security/crypto/field-crypto.ts`).
- **Exports** go through `exportGate()` + `deliverExport()` (`security/exports.ts`) and `spreadsheet-safe.ts`; the UI uses `downloadExport()` / `<ExportButton>`.
- **Activity log** rows are hash-chained (`appendLog` in `security/log-chain.ts`); never write `activity_logs` directly.
- **Uploads**: `security/uploads.ts` (type from bytes, SVG cleaning, GeoJSON limits, no macros).
- **Data analysis and insights** `/reports/insights`: statistics are pure functions in `src/server/analytics/insights-stats.ts` (score points, drivers, segments with Welch's test, opportunities, trend, words); loading in `analytics/insights.ts`, served by `getInsights()` (cached) at `/api/surveys/[id]/insights`. Sentences are built on the client from `{ kind, values }` (`insights.highlights.kinds.*`). UI in `components/insights/`.
- **Documentation** `/docs`: Markdown in `docs/manual/` (`src/server/docs.ts`). Update it when a feature changes.

## Question types (Google Forms style)

- 15 types in `QUESTION_TYPES` (`shared/survey-engine/types.ts`); the menu groups are `QUESTION_TYPE_GROUPS`. UI names follow Google: `SINGLE_CHOICE` = "Multiple choice", `MULTIPLE_CHOICE` = "Checkboxes", `TEXT` = "Short answer".
- Grids: rows are `QuestionDef.rows` (`answer_options.isRow`); an answer is `"row:column"` cells (`gridCell`/`splitGridCell`); `answer_selections.rowKey` holds the row. `FILE_UPLOAD` and grids are `SCREEN_ONLY_TYPES` (validation error on SMS/USSD/IVR/WhatsApp).
- Files: `services/response-files.ts` (type from bytes, private storage, `public.fileMaxMb`). Answers hold file ids; the recorder accepts only this response's uploads (`ownFileIds`); field files wait as pending (`deviceId` + `clientResponseId`) until the interview syncs. Download only via `/api/responses/[id]/files/[fileId]`.
- Shared type lists for results: `TEXT_RESULT_TYPES`, `CROSSTAB_ROW_TYPES`, `CROSSTAB_COLUMN_TYPES`, `COMPARE_TYPES` in `lib/analytics-types.ts`; table rows from `lib/result-rows.ts`.

## Repo map

Route groups `(name)/` don't affect URLs. Component folders mirror the route groups. Explore below this level directly.

```
src/
├── app/[locale]/                 # every page lives under [locale]
│   ├── (admin-layout)/           # sidebar + header shell
│   │   ├── (main)/               # dashboards, ai-assistant, e-commerce, forms, tables, task, calendar, pages, empty-state, profile
│   │   ├── (others)/             # charts, maps, ui-elements demos
│   │   └── (support)/            # chat, email, support tickets
│   ├── (full-width-pages)/       # no shell: (auth), (error-pages), coming-soon, success
│   ├── (layouts)/                # alternative shells: layout-one … layout-six
│   ├── [...rest]/                # catch-all → notFound()
│   ├── not-found.tsx
│   └── layout.tsx                # root: NextIntlClientProvider → ThemeProvider → DirectionProvider → TooltipProvider
├── components/
│   ├── ui/                       # primitives (Base UI + cva): button, dialog, sheet, field, input, select, combobox, table, tabs, sidebar…
│   ├── common/                   # component-card, page-breadcrumb, grid-shape, vector-map
│   ├── main/<area>/              # e.g. main/dashboard/analytics/active-user-graph/
│   ├── others/                   # charts, maps, ui-elements
│   ├── support/                  # chat, email, support
│   └── full-width-pages/         # auth, pages
├── layout/
│   ├── app-layout/{header,sidebar}/  # main shell; nav menu is sidebar/data.tsx
│   ├── header/                   # notification-dropdown, theme-toggler, user-dropdown
│   └── layout-one … layout-six/  # {header,sidebar} for the alternative shells
├── context/theme-context.tsx     # ThemeProvider / useTheme (light | dark | auto)
├── hooks/use-mobile.ts           # useIsMobile (< xl)
├── icons/                        # icon components + index.tsx barrel
├── i18n/                         # routing.ts, request.ts, navigation.ts, languages.ts
├── messages/                     # en.json, ar.json, es.json, de.json
├── utils/                        # cn, getInitials (barrel: "@/utils")
└── proxy.ts                      # next-intl middleware
```

- New admin page: add the route under the right group, then add its menu entry in `src/layout/app-layout/sidebar/data.tsx`. Renamed routes get a permanent redirect in `next.config.ts` `redirects()`.

## Components

- **Files and folders are kebab-case** (`card-header.tsx`, `use-mobile.ts`). Components use `export default function`.
- **One widget, one folder**: `index.tsx` composes the parts; split sections into sibling files (`card-header.tsx`, `transaction-row.tsx`) and keep static data/types/helpers in `data.ts`, `types.ts`, `utils.ts`. No monolithic files.
- Define a typed props interface per sub-component. Keep state in the container (`index.tsx`) and keep the parts presentational.
- Build from `@/components/ui/*` primitives before raw HTML or new libraries. They wrap `@base-ui/react` and use `cva` variants. Add a variant there instead of overriding styles at call sites. Merge classes with `cn` from `@/utils`.
- Pages: `PageBreadcrumb` (`@/components/common/page-breadcrumb`) at the top, sections wrapped in `ComponentCard` (`@/components/common/component-card`). Static `export const metadata` per page.
- Modals/drawers: `@/components/ui/dialog` / `sheet`. Tooltips: `@/components/ui/tooltip` (provider is already in the root layout).
- Add `"use client"` for hooks, event handlers, or browser APIs. Server layouts/pages inside `[locale]` call `setRequestLocale(locale)` (all `(layouts)/*` and the ai-assistant/support pages do).
- Global state: `useTheme` (`@/context/theme-context`) and `useSidebar` (`@/components/ui/sidebar`). Don't add new providers without need.
- **Forms**: `react-hook-form` + `zodResolver` with a zod schema, rendered with `ui/field` + `ui/input` (see `full-width-pages/auth/sign-in/form.tsx`).
- **Tables**: `@tanstack/react-table` rendered through `@/components/ui/table` (see `main/tables/data-tables/`).
- **Charts**: new charts use the Recharts wrappers in `@/components/charts`. For ApexCharts, always `const ReactApexChart = dynamic(() => import("react-apexcharts"), { ssr: false })`, never a static import.
- **FullCalendar / Swiper / flatpickr**: imported inside a `"use client"` component (see `main/calendar/`, `others/ui-elements/carousels/`, `main/forms/form-elements/default-inputs/date-picker-input.tsx`). Follow that pattern.
- **Icons**: each icon is `src/icons/<kebab-name>.tsx` exporting `function NameIcon(props: IconProps)`, re-exported from `src/icons/index.tsx`. Import from `@/icons`. Never inline SVG in components. (Multi-color assets like the flags are `.svg` files re-exported via SVGR.)

## i18n (next-intl)

- `Link`, `useRouter`, `usePathname`, `redirect` come from `@/i18n/navigation`, never `next/link` / `next/navigation`. (`notFound` and `useParams` from `next/navigation` are fine.)
- Locales `en`, `ar`, `es`, `de` are configured in `src/i18n/routing.ts` (`localePrefix: "never"`, so URLs carry no locale).
- Client: `useTranslations("ns")`. Server: `getTranslations("ns")` from `next-intl/server`. Nest keys by feature (`ecommerce.metrics.customers`).
- Translated today: dashboards (`main/dashboard/*`), headers, sidebar, dropdowns, not-found. Top-level namespaces: `common`, `sidebar`, `header`, `userDropdown`, `notFound`, plus one per dashboard. Other demo pages are still hardcoded English.
- New user-facing text uses translations. Never leave a hardcoded string in an already-translated area. Add every key to **all four** `src/messages/*.json` files.
- `ar` is RTL (`isRtl(locale)` in `src/i18n/languages.ts`). See the styling rules below.

## Styling (Tailwind v4)

- The theme lives in `src/app/globals.css` under `@theme`. There is no `tailwind.config`, so don't create one. Plugins: `@tailwindcss/forms`, `tw-animate-css`.
- Use tokens only, with no hex or pixel values in `className`:
  - Colors: `brand-50…950`, `gray-*`, `white`, `black`, `current`, `transparent`, plus Tailwind defaults.
  - Type: `font-outfit`, `text-heading-one…six`, `text-title-sm` / `text-title-lg`, plus standard sizes.
  - Shadows: `shadow-theme-xs…xl`, `shadow-focus-ring`, `shadow-tooltip`, `shadow-datepicker`, `shadow-slider-navigation`, `drop-shadow-4xl`.
  - Breakpoints: `2xsm` (375), `xsm` (425), `3xl` (2000) plus defaults. Z-index: `z-1`, `z-9`, `z-99` … `z-999999`.
  - Exception: chart option objects (`ApexOptions.colors`) take hex values copied from `@theme` (e.g. `#465fff` = brand-500).
- **Dark mode is class-based** (`.dark`). Every styled element needs its `dark:` variant.
- **Logical properties only** (RTL). Use `ms/me`, `ps/pe`, `start/end`, `border-s/e`, `rounded-s/e/ss/se/es/ee`, `text-start/end`, never `ml/mr`, `pl/pr`, `left/right`, `border-l/r`, `rounded-l/r`, `text-left/right`.
  - Flip directional glyphs (arrows, chevrons, prev/next) with `rtl:rotate-180` or `rtl:-scale-x-100`.
  - Mirror sliding elements: `-translate-x-full rtl:translate-x-full`. Use `ltr:` / `rtl:` for any other directional override.
- Reuse existing `@utility` classes in `globals.css` (`menu-item-*`, `menu-dropdown-*`, `nav-icon-item-*`, `docs-menu-item-*`, `docs-border-item-*`, `custom-scrollbar`, `no-scrollbar`) before adding new ones.
- Third-party overrides (ApexCharts, flatpickr, Swiper, simplebar, Prism, FullCalendar) go in the "third-party libraries CSS" section at the bottom of `globals.css`, in the existing `@apply` style. Their base CSS is imported in the root `layout.tsx`.

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->
