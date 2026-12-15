# OWASP ASVS 4.0.3 Level 2: mapping

Target of Phase 7: **ASVS 4.0 Level 2**. One row per requirement that applies
to this system (requirements about features the system doesn't have, such as
GraphQL, WebSockets, SOAP or file execution, are left out). **Status**: Done,
Partly (with a plan) or N/A. **Where**: file or setting. **Test**: the test
that checks it (`tests/…`), or *manual* for server and process checks done
with IT (server-hardening.md, security-routine.md).

Test files: `unit/security` = tests/unit/security.test.ts, `unit/field-crypto`,
`api/security` = tests/api/security.test.ts, `api/matrix` =
tests/api/authorization-matrix.test.ts, `api/idor`, `e2e/phase7` =
tests/e2e/phase7.spec.ts.

## V1 Architecture, design and threat modelling

| # | Requirement (short) | Status | Where | Test |
|---|---|---|---|---|
| 1.1.1 | Secure development lifecycle | Done | `.github/workflows/security.yml`, pull requests on a protected `main` | CI |
| 1.1.2 | Threat modelling for design changes | Partly | Each phase spec has a security section; plan: a one-page threat model per new phase, reviewed by IT security | manual |
| 1.1.3 | Security constraints in user stories | Done | Phase specs (permissions, step-up, logging per feature) | — |
| 1.1.4 | Trust boundaries documented | Done | README "Architecture"; data-classification.md; the four API kinds in route-registry.ts | — |
| 1.1.5 | High-level architecture documented | Done | README, docs/guides/go-live-runbook.md | — |
| 1.1.6 | Centralised security controls | Done | `src/server/authorize.ts`, `http.ts route()`, `security/*` | api/matrix |
| 1.1.7 | Secure coding checklist available | Done | AGENTS.md, .semgrep/project.yml | CI |
| 1.2.1 | Components run with least privilege | Done | Docker non-root, caps dropped; MySQL `dct_app` user | api/security (dct_app) |
| 1.2.2 | Authenticated communication between components | Done | MySQL TLS + passwords; Redis password; HTTP adapter token | manual |
| 1.2.3 | Single, vetted authentication mechanism | Done | Auth.js credentials + `services/auth.ts verifyLogin` (web and field) | api/auth |
| 1.2.4 | All authentication paths equally strong | Done | Field login uses the same `verifyLogin` (lock-out, IP limit) | api/field |
| 1.4.1 | Access control enforced server-side at a trusted point | Done | `requirePermission` in every handler; `route-registry.ts` | api/matrix |
| 1.4.4 | Single access control mechanism | Done | `authorize.ts` + region scope helpers | api/matrix, api/idor |
| 1.4.5 | Attribute/feature-based access control | Done | `access.ts` module.action permissions, region scope | api/idor |
| 1.5.1 | Input/output requirements defined | Done | Zod schemas `src/lib/validation/*` | unit/security (strict) |
| 1.5.2 | No untrusted deserialisation | Done | JSON only, parsed with Zod; no object deserialisation | — |
| 1.5.3 | Input validation server-side | Done | `parseBody` (strict), `parseQuery` | api/security |
| 1.5.4 | Output encoding near the interpreter | Done | React escaping; `lib/markdown.ts` escapes first; CSV formula guard | unit/security |
| 1.6.1 | Explicit key management policy | Done | server-hardening.md §7, `crypto/keys.ts` | unit/security |
| 1.6.2 | Consumers of crypto protect key material | Done | Keys only in env; key ring never logged | api/security (logs) |
| 1.6.3 | Keys and passwords replaceable | Done | `scripts/rotate-keys.ts`, `--blind-index` | unit/security |
| 1.6.4 | Symmetric keys not client-side secrets | Done | The server device key is given only after an online login and not stored on the phone | unit/field-crypto |
| 1.7.1 | Common logging format | Done | pino JSON `src/server/logger.ts` | — |
| 1.7.2 | Logs sent to a central system | Partly | `SIEM_SYSLOG_URL` for alerts; plan: ship container logs to Telesom's SIEM when IT confirms it | manual |
| 1.8.1 | Sensitive data identified and classified | Done | docs/security/data-classification.md | — |
| 1.8.2 | Protection levels per class | Done | same | — |
| 1.9.1 | Encrypted communication between components | Done | TLS to MySQL (`sslaccept=strict`), HTTPS to users | manual |
| 1.9.2 | Components verify each other's certificates | Done | MySQL CA checked by the app | manual |
| 1.11.1 | Business logic documented | Done | Phase specs, user guides | — |
| 1.11.2 | Business logic flows race-safe | Done | Counts in transactions (`adjustCounts`), single-use links via conditional updates, the log chain lock | api/security (exports), api/response-recorder |
| 1.12.2 | User uploads served safely | Done | Stored outside public/, served by Route Handlers with nosniff and a restrictive CSP | unit/security (uploads) |
| 1.14.1 | Segregation of components by trust | Done | Docker internal network; only Nginx public | manual |
| 1.14.2 | Signed/verified build artefacts | Partly | SBOM per build; plan: sign images (cosign) once the registry supports it | CI |
| 1.14.3 | Build pipeline warns on vulnerable components | Done | npm audit + trivy in CI | CI |
| 1.14.4 | Build pipeline has deployment automation | Done | Docker build, `deploy-migrate.sh` | — |
| 1.14.5 | Sandboxing of risky operations | Done | PDF rendering in headless Chromium with JS off for HTML-to-PDF | — |
| 1.14.6 | No unsupported client-side technology | Done | No Flash/Java; one PWA | — |

## V2 Authentication

| # | Requirement | Status | Where | Test |
|---|---|---|---|---|
| 2.1.1 | Passwords ≥ 12 characters | Partly | 12 for Admins/Super Admins, 10 for others (spec §3.2, a setting); plan: raise to 12 for all after the pilot if Marketing agrees | api/security |
| 2.1.2 | Passwords up to 128 characters | Done | `MAX_PASSWORD_LENGTH` | unit/security |
| 2.1.3 | No truncation | Done | bcrypt is given the full password (≤ 72 bytes used by bcrypt; strength checked on all of it) | — |
| 2.1.4 | Any printable Unicode allowed | Done | No character rules | — |
| 2.1.5 | Users can change their password | Done | /change-password | api/auth |
| 2.1.6 | Change needs the current password | Done | `me.ts changePassword` | api/auth |
| 2.1.7 | Breached/common passwords refused | Done | zxcvbn common list, offline | unit/security |
| 2.1.8 | Strength meter | Done | `components/common/password-strength.tsx` | — |
| 2.1.9 | No composition rules | Done | `passwordRule` length only | — |
| 2.1.10 | No periodic rotation | Done | No expiry | — |
| 2.1.11 | Paste and password managers allowed | Done | No paste blocking; `autocomplete` attributes | — |
| 2.1.12 | Show password option | Done | `PasswordInput` | — |
| 2.2.1 | Anti-automation (lock-out, rate limits) | Done | Per-account lock-out, per-IP block, Redis rate limits, Nginx limits | api/security, api/auth |
| 2.2.2 | Weak authenticators limited | Done | No SMS/email codes | — |
| 2.2.3 | Notifications after authentication changes | Done | Password reset, new device notifications | api/security (new device) |
| 2.3.1 | Initial passwords random, must be changed | Done | `generatePassword` (14 chars), `mustChangePassword` | api/users |
| 2.4.1 | Passwords stored with a slow hash | Done | bcrypt cost 12 | — |
| 2.4.2 | Salted | Done | bcrypt | — |
| 2.5.1 | Recovery doesn't reveal the password | Done | Admin reset gives a new temporary password | api/users |
| 2.5.2 | No secret questions | Done | — | — |
| 2.5.4 | No default/shared accounts | Done | Seed creates one named Super Admin; demo data refused in production | unit/seed-guard |
| 2.5.6 | Recovery uses a secure mechanism | Done | Admin reset ends all sessions | api/users |
| 2.7.x | Out-of-band authenticators | N/A | Not used | — |
| 2.9.x | Cryptographic authenticators | N/A | Passkeys are a later phase | — |
| 2.10.1 | No hard-coded service credentials | Done | All in env | gitleaks |
| 2.10.2 | Service accounts with least privilege | Done | `dct_app`, `dct_backup`, `dct_migrate` | api/security |
| 2.10.4 | Secrets in a secret store | Partly | Root-only env file; plan: move to IT's secret store when available | manual |

## V3 Session management

| # | Requirement | Status | Where | Test |
|---|---|---|---|---|
| 3.1.1 | No session tokens in URLs | Done | Cookie only; download links use their own signed, single-use token | api/security |
| 3.2.1 | New token at authentication | Done | New `UserSession` per login | api/security |
| 3.2.2 | ≥ 64 bits of entropy | Done | Encrypted Auth.js JWT + cuid session id | — |
| 3.2.3 | Tokens in secure cookies | Done | HttpOnly, SameSite=Lax, `__Host-` + Secure in production | manual |
| 3.3.1 | Logout invalidates the session | Done | `logLogout` revokes the row | api/security |
| 3.3.2 | Idle and absolute timeouts | Done | 8 h idle, 12 h absolute (settings) | api/security |
| 3.3.3 | Option to end other sessions after a password change | Done | Password change ends all sessions; "Sign out all other sessions" | api/security, e2e/phase7 |
| 3.3.4 | Users can see and end active sessions | Done | /account/sessions | e2e/phase7 |
| 3.4.1–3.4.5 | Cookie attributes (Secure, HttpOnly, SameSite, __Host-, path) | Done | `auth.config.ts` | manual |
| 3.5.x | Token-based sessions | Done | Field device tokens: hashed, 30 days, renewed per sync, revocable | api/field |
| 3.7.1 | Re-authentication before sensitive actions | Done | Step-up (`security/step-up.ts`) | api/security, e2e/phase7 |

## V4 Access control

| # | Requirement | Status | Where | Test |
|---|---|---|---|---|
| 4.1.1 | Enforced on a trusted server | Done | Route Handlers; client checks are hints | api/matrix |
| 4.1.2 | Attributes can't be changed by users | Done | Permissions read from the database per request | api/roles |
| 4.1.3 | Least privilege | Done | Default roles; Admin gets Security › View only | api/matrix |
| 4.1.5 | Fails securely | Done | Unknown → 401/403/404; errors without details | api/security |
| 4.2.1 | IDOR protection | Done | Region scope, owner checks, agent scope | api/idor |
| 4.2.2 | CSRF protection | Done | Origin check in `route()`, SameSite cookies | api/security, unit/security |
| 4.3.1 | Admin interfaces need 2FA | Not yet | Authenticator-app 2FA removed; SMS codes planned | — |
| 4.3.2 | No directory browsing / metadata exposure | Done | Next.js; no `.git` or source maps served (production build) | manual (ZAP) |
| 4.3.3 | Extra authorisation for high-value actions | Done | Step-up; optional second person (exports with phones, admin roles, publishing) | api/security |

## V5 Validation, sanitisation and encoding

| # | Requirement | Status | Where | Test |
|---|---|---|---|---|
| 5.1.1 | HTTP parameter pollution | Done | `parseQuery` takes one value per key | — |
| 5.1.2 | Mass assignment protection | Done | Strict Zod bodies (unknown fields → 422) | api/security |
| 5.1.3 | Positive validation of all input | Done | Zod schemas, ids checked before database calls | api/security |
| 5.1.4 | Structured data validated | Done | Dates, enums, lengths, list sizes | unit/security |
| 5.1.5 | URL redirects to allow-listed destinations | Done | Only relative `callbackUrl` | — |
| 5.2.1 | Untrusted HTML sanitised | Done | No user HTML; markdown escaped; SVG via DOMPurify | unit/security |
| 5.2.4 | No eval | Done | Semgrep rule `no-eval` | CI |
| 5.2.5 | Template injection | Done | No server templates with user input | — |
| 5.2.6 | SSRF | Done | Server only fetches configured URLs (Turnstile, SIEM, S3) | — |
| 5.2.7 | SVG scriptable content sanitised | Done | `security/uploads.ts cleanSvg`, served with `script-src 'none'` | unit/security |
| 5.3.1 | Context-aware output encoding | Done | React, CSV formula guard, JSON | unit/security |
| 5.3.3 | XSS protection | Done | React escaping + nonce CSP | unit/security (CSP), ZAP |
| 5.3.4 | Parameterised SQL | Done | Prisma; `$queryRaw` tagged templates; Semgrep forbids the Unsafe variants | CI |
| 5.3.6 | JSON injection | Done | `NextResponse.json` | — |
| 5.3.7 | LDAP/XPath injection | N/A | — | — |
| 5.3.8 | OS command injection | N/A | No shell calls with user input | — |
| 5.3.9 | Local file inclusion | Done | Storage keys checked (`safeKey`) | — |
| 5.5.x | Deserialisation | Done | JSON only | — |

## V6 Stored cryptography

| # | Requirement | Status | Where | Test |
|---|---|---|---|---|
| 6.1.1 | Regulated personal data encrypted at rest | Done | Phone numbers (AES-256-GCM), field interviews on phones, report files; MySQL tablespace encryption | unit/security, unit/field-crypto, api/security |
| 6.1.3 | Financial data | N/A | — | — |
| 6.2.1 | Crypto modules fail securely | Done | GCM auth tag; decrypt throws | unit/security |
| 6.2.2 | Industry-proven algorithms | Done | AES-256-GCM, HMAC-SHA-256, PBKDF2-SHA-256 (310k), bcrypt | — |
| 6.2.3 | Approved modes, IV handling | Done | Random 96-bit IV per value | unit/security |
| 6.2.5 | No insecure algorithms | Done | No MD5/SHA-1 for security | Semgrep |
| 6.2.6 | Nonces not reused | Done | Random IV each time | — |
| 6.3.1 | Secure random numbers | Done | `crypto.randomBytes`, WebCrypto | — |
| 6.4.1 | Key management solution | Partly | Key ring in env; plan: a KMS/HSM later (spec §19) | — |
| 6.4.2 | Keys not exposed | Done | Never logged; keys only on the server | api/security (logs) |

## V7 Error handling and logging

| # | Requirement | Status | Where | Test |
|---|---|---|---|---|
| 7.1.1 | No credentials or session tokens logged | Done | pino redaction, `stripSecrets` | api/security (logs) |
| 7.1.2 | No other sensitive data logged | Done | Masked phones in descriptions; no answers | api/security (logs) |
| 7.1.3 | Security events logged | Done | Activity log: logins, failures, step-up, sessions, exports, permissions, emergency | api/activity-log |
| 7.1.4 | Enough detail to investigate | Done | User, IP, user agent, time, changes | — |
| 7.2.1 | Authentication decisions logged | Done | login, login_failed, account_locked | api/auth |
| 7.2.2 | Access control failures logged | Partly | 403s are in request logs (status, route, user); plan: count them in a detector if IT wants alerts | — |
| 7.3.1 | Log injection prevented | Done | JSON logs | — |
| 7.3.3 | Logs protected from tampering | Done | Hash chain, `dct_app` can't UPDATE/DELETE, nightly check | api/security, unit/security |
| 7.3.4 | Time sources synchronised | Done | NTP on the server | manual |
| 7.4.1 | Generic error message with an id | Done | "Error id: 7F3K2" | api/security |
| 7.4.2 | Exception handling across the code | Done | `route()` wrapper | — |
| 7.4.3 | Last-resort handler | Done | Sentry instrumentation, `route()` | — |

## V8 Data protection

| # | Requirement | Status | Where | Test |
|---|---|---|---|---|
| 8.1.1 | Sensitive data not cached by intermediaries | Done | `Cache-Control: no-store` on API data | manual (ZAP) |
| 8.1.2 | Server-side caches cleared | Done | Results cache per survey; no personal data cached | — |
| 8.1.6 | Backups protected | Done | gpg, off-server, immutable copies | manual |
| 8.2.1 | Anti-caching headers for sensitive pages | Done | Dynamic pages, no-store APIs | — |
| 8.2.2 | Browser storage holds no sensitive data | Done | Dashboard: no; field app: encrypted interviews | unit/field-crypto, e2e/phase7 |
| 8.2.3 | Client data cleared after session | Done | Field app wipes on block/sign-out; key cleared on lock | e2e/field-app |
| 8.3.1 | Sensitive data in body/headers, not URL | Done | Phone searches use the hash; download tokens single use | — |
| 8.3.2 | Users can remove/export their data | Done | Privacy search and erase (respondents) | api/notifications (privacy) |
| 8.3.3 | Clear language about data use | Done | Consent text, privacy note on the public page | — |
| 8.3.4 | Sensitive data identified | Done | data-classification.md | — |
| 8.3.5 | Access to sensitive data audited | Done | Exports logged with filters and rows | api/security |
| 8.3.6 | Sensitive data overwritten when no longer needed | Done | Retention clean-up nightly | api/notifications |
| 8.3.7 | Encryption of sensitive data | Done | V6 | — |
| 8.3.8 | Retention classification | Done | Settings › Data retention | api/settings |

## V9 Communication

| # | Requirement | Status | Where | Test |
|---|---|---|---|---|
| 9.1.1 | TLS for all client connections | Done | Nginx HTTPS, HSTS, `upgrade-insecure-requests` | manual |
| 9.1.2 | Strong cipher suites | Done | TLS 1.2/1.3 only | manual (ZAP, SSL Labs) |
| 9.1.3 | Old TLS disabled | Done | same | manual |
| 9.2.1 | Server connections use trusted certificates | Done | MySQL CA checked; SMTP STARTTLS/SSL | manual |
| 9.2.2 | TLS to all backends | Done | MySQL; Redis is on the internal network with a password (plan: Redis TLS if IT requires it) | manual |
| 9.2.4 | Certificate revocation | Partly | Plan: OCSP stapling in Nginx once the certificate is final | manual |

## V10 Malicious code

| # | Requirement | Status | Where | Test |
|---|---|---|---|---|
| 10.2.1 | No unauthorised phone-home | Done | Only the error tracker and Turnstile, both optional | — |
| 10.3.1 | Updates over secure channels | Done | Field app updates via the service worker over HTTPS | — |
| 10.3.2 | Integrity of third-party code | Done | Lockfile, `npm ci`, SBOM; SRI if a script is ever loaded from another domain (none today) | CI |

## V11 Business logic

| # | Requirement | Status | Where | Test |
|---|---|---|---|---|
| 11.1.1 | Steps in order | Done | Survey engine replays paths on the server | api/field |
| 11.1.2 | Realistic human timing | Done | TOO_FAST quality check, rate limits | unit/quality |
| 11.1.3 | Business limits | Done | Quotas, response limits, export limits | api/security |
| 11.1.4 | Anti-automation | Done | Turnstile, per-IP limits, PUBLIC_ABUSE detector | unit/security |
| 11.1.5 | Business logic limits per user | Done | Export and delete detectors | unit/security |
| 11.1.6 | No race conditions | Done | Transactions, conditional updates | — |
| 11.1.7 | Monitoring of unusual events | Done | Detectors and alerts | unit/security |
| 11.1.8 | Configurable alerts | Done | Settings › Security+ | api/settings |

## V12 Files and resources

| # | Requirement | Status | Where | Test |
|---|---|---|---|---|
| 12.1.1 | Large files refused | Done | Per-kind limits, Nginx body sizes | unit/security |
| 12.1.2 | Compressed files checked | Done | xlsx macros refused | unit/security |
| 12.1.3 | Per-user quotas | Partly | Upload routes are admin-only and rate limited; plan: per-user storage quota if uploads open to more users | — |
| 12.2.1 | Type checked from content | Done | `file-type` | unit/security |
| 12.3.1 | Filenames from users not used for paths | Done | Random storage keys | — |
| 12.3.2–12.3.6 | Path traversal, LFI, RFI, SSRF | Done | `safeKey`, no remote includes | — |
| 12.4.1 | Uploads stored outside the web root | Done | `storage/` or S3 | — |
| 12.4.2 | Antivirus scanning of uploads | Partly | Only images, GeoJSON and xlsx from admins, all parsed; plan: ClamAV sidecar if IT requires it | — |
| 12.5.1 | Only allowed file types served | Done | Route Handlers set the type | — |
| 12.5.2 | Uploaded files never executed | Done | `nosniff`, CSP `sandbox` | unit/security |
| 12.6.1 | SSRF allow list | Done | No user-supplied URLs fetched | — |

## V13 API and web services

| # | Requirement | Status | Where | Test |
|---|---|---|---|---|
| 13.1.1 | Same encoding/parsers across components | Done | JSON + Zod everywhere | — |
| 13.1.3 | No sensitive data in URLs | Done | Tokens in headers/cookies | — |
| 13.1.4 | Authorisation per resource | Done | Route registry + matrix | api/matrix |
| 13.1.5 | Content types checked | Done | JSON parse errors → 422 | — |
| 13.2.1 | Methods restricted | Done | Only exported methods answer (others 405) | api/matrix |
| 13.2.2 | JSON schema validation | Done | Strict Zod | api/security |
| 13.2.3 | CSRF protection for cookie-based APIs | Done | Origin check | api/security |
| 13.2.5 | Content-Type checked | Done | Next.js + JSON parse | — |
| 13.2.6 | Headers and payloads protected | Done | HTTPS, signed links | — |
| 13.4.x | GraphQL | N/A | — | — |

## V14 Configuration

| # | Requirement | Status | Where | Test |
|---|---|---|---|---|
| 14.1.1 | Repeatable, automated builds | Done | Dockerfile, CI | CI |
| 14.1.2 | Compiler/hardening flags | N/A | Node.js | — |
| 14.1.3 | Server configuration hardened | Done | server-hardening.md, Nginx, Compose | manual |
| 14.1.4 | Automated redeploy | Done | Compose + `deploy-migrate.sh` | — |
| 14.1.5 | Integrity of security configuration | Done | Settings changes logged; SECURITY_SETTING_CHANGED alert | unit/security |
| 14.2.1 | Components up to date | Done | Dependabot, npm audit, trivy | CI |
| 14.2.2 | Unneeded features removed | Done | Demo pages removed; `poweredByHeader: false` | — |
| 14.2.3 | SRI for external assets | Done | No external scripts except optional Turnstile (loaded by the vendor's own script) | — |
| 14.2.4 | Components from trusted sources | Done | npm registry, lockfile | — |
| 14.2.5 | Software bill of materials | Done | CycloneDX per build | CI |
| 14.2.6 | Third-party components sandboxed | Done | Chromium for PDFs, JS off for HTML PDFs | — |
| 14.3.2 | Debug modes off in production | Done | `NODE_ENV=production`, no source maps served | manual |
| 14.3.3 | No version leakage | Done | `server_tokens off`, no X-Powered-By | manual (ZAP) |
| 14.4.1 | Content-Type with charset | Done | Next.js | — |
| 14.4.2 | Content-Disposition on downloads | Done | `attachmentHeader` | api/security |
| 14.4.3 | Content Security Policy | Done | Nonce CSP (`security/csp.ts`); field app: own scripts only (static offline shell, see below) | unit/security |
| 14.4.4 | X-Content-Type-Options: nosniff | Done | All responses | manual |
| 14.4.5 | HSTS | Done | 1 year, includeSubDomains | manual |
| 14.4.6 | Referrer-Policy | Done | strict-origin-when-cross-origin | manual |
| 14.4.7 | Framing restricted | Done | frame-ancestors / X-Frame-Options; public page from Settings | unit/security |
| 14.5.1 | Only needed HTTP methods | Done | Route exports | api/matrix |
| 14.5.2 | Origin header not used for auth decisions alone | Done | Origin only adds CSRF protection on top of sessions | — |
| 14.5.3 | CORS allow list | Done | No CORS headers on the dashboard API | manual |

## Items marked Partly: plans

| # | Plan | Owner | When |
|---|---|---|---|
| 1.1.2 | One-page threat model per phase, reviewed by IT security | Developer + IT security | From Phase 8 |
| 1.7.2 | Ship container logs to the SIEM | IT | When IT confirms the SIEM (spec §20) |
| 1.14.2 | Sign Docker images (cosign) | Developer | When the registry is chosen |
| 2.1.1 | 12-character minimum for everyone | Marketing + IT | After the pilot |
| 4.3.1 | Two-step login with SMS codes for admins | Developer | Next release |
| 2.10.4, 6.4.1 | Keys in IT's secret store / KMS | IT | When available |
| 7.2.2 | Alert on repeated 403s from one user | Developer | If IT wants it |
| 9.2.4 | OCSP stapling | IT | With the final certificate |
| 12.1.3, 12.4.2 | Per-user upload quota; antivirus for uploads | Developer + IT | If uploads open to more users |
| 14.4.3 (field app) | The field app page is a static offline shell (served by the service worker without the network), so it can't carry a per-request nonce; its CSP allows only its own scripts (no other sites, no eval). Plan: hash-based CSP for the shell when Next.js supports it for static pages | Developer | Next.js upgrade |
