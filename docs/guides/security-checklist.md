# Security checklist before go-live

Spec Phase 6 §7.3. Status as of 23 November 2026 (development machine; the
staging items are for IT to complete on the staging server).

| # | Item | Status | Notes |
|---|---|---|---|
| 1 | `npm audit --omit=dev` shows no high or critical issues | **Open — decision needed** | Critical: 0. High: 6, from two causes (below). The non-breaking fixes (`brace-expansion`, `minimatch`) were applied. |
| 2 | Security headers and Content Security Policy on dashboard, public page and field app | Done | Checked with `curl -I` against a production build: CSP, `X-Frame-Options`, `X-Content-Type-Options`, `Referrer-Policy`, `Permissions-Policy` (geolocation only for `/collect`), HSTS. The public page's `frame-ancestors` follows Settings › Public survey page. Re-check on staging with `curl -I https://<staging>/login`, `/s/<token>`, `/collect`. |
| 3 | Every Route Handler calls `requirePermission` or is on the public list | Done | `tests/unit/route-scan.test.ts` fails on any handler that does neither. Public list: `/api/public/*` (survey link token), `/api/auth/*` (Auth.js), `/api/health` (no data), `/api/branding/logo`. `/api/field/*` uses device tokens (`fieldRoute`), `/api/cron/*` uses `CRON_SECRET` (`cronRoute`). |
| 4 | Rate limits work in production (Redis configured) | Staging | `deploy/docker-compose.prod.yml` runs Redis with its HTTP adapter; the app uses it through `UPSTASH_REDIS_REST_URL`. Check on staging: 6 wrong sign-ins in a minute return “Too many attempts”. `RATE_LIMIT_MULTIPLIER` must be 1 (it is ignored when `APP_ENV=production`). |
| 5 | No secrets in the repository; long random secrets, different in staging and production | Staging | `.env` and `deploy/.env.production` are git-ignored. Generate each of `AUTH_SECRET`, `CRON_SECRET`, `IP_HASH_SALT`, `SETTINGS_ENCRYPTION_KEY`, `REDIS_HTTP_TOKEN` with `openssl rand -base64 32`. Production refuses to start secret settings without `SETTINGS_ENCRYPTION_KEY`. |
| 6 | Cron endpoints reachable only from the server itself | Done (config) | Nginx allows `/api/cron/*` from 127.0.0.1 only (`deploy/nginx/data-collection.conf`), and every endpoint checks `CRON_SECRET` (401 without it, checked). |
| 7 | OWASP ZAP baseline scan of staging shows no high-risk findings | Staging | `docker run -t ghcr.io/zaproxy/zaproxy:stable zap-baseline.py -t https://<staging>` and attach the report. |
| 8 | Telesom IT security review or penetration test | Open | Before launch. |

## Found and fixed during this check

- **Client IP could be faked.** The app took the first `X-Forwarded-For` value,
  which a client can set, so rate limits could be dodged and the activity log
  could show a false IP. Now the app prefers `X-Real-IP`, and Nginx overwrites
  both headers with the real address.
- **Sign-in redirect loop in the Docker (standalone) build.** The locale rewrite
  came back through the proxy as a new request and was sent to the login page
  again. The proxy now lets locale-prefixed paths through (every page and API
  checks the session itself). Checked against the standalone build: sign-in,
  dashboard, surveys and field app load.
- **PDF reports in the Docker build** would have failed: the standalone bundle
  left out `playwright-core`'s data files. They are now included.
- The default consent text from Settings is now also required by the server,
  not only shown on the page.

## Open: `npm audit` (needs a decision)

| Package | Severity | Why | Fix | Risk today |
|---|---|---|---|---|
| `nodemailer` 8 (direct, also inside `next-auth`) | High | Advisory about the message-level `raw` option bypassing file/URL access limits | Upgrade to nodemailer 10 (major). `next-auth` 5 beta also pulls nodemailer for its email provider, which this app doesn't use. | Low: the app never passes `raw`, attachments are buffers the server made, and recipients are checked against allowed domains. Recommended: upgrade nodemailer to 10 and test report emails. |
| `effect` (inside `@prisma/config`, used by the `prisma` CLI) | High | ReDoS in a schema regex | npm suggests Prisma 6 (a downgrade, not acceptable). Wait for a Prisma 7 patch. | Very low: only the Prisma CLI uses it at migration time, never the running app or user input. |
| `uuid` (inside `exceljs`) | Moderate | Missing bounds check when a buffer is passed | Waits for exceljs | None: exceljs doesn't pass a buffer. |
