# Data classification

Every piece of data in the Telesom Data Collection Tool belongs to one of five
classes. The class decides how the data is stored, shown, exported and kept.
Marketing and IT approve this list; any new kind of data gets a class before
it is built.

| Class | Examples | Rules |
|---|---|---|
| **Restricted** | Passwords, encryption keys (`ENCRYPTION_KEYS`, `BLIND_INDEX_KEY`), field device tokens, the server device keys of phones, `AUTH_SECRET`, `CRON_SECRET` | Never shown or logged. Passwords and device tokens are stored as hashes only; device keys are encrypted with the key ring. Keys live only in the server's secret store or the root-only `.env.production` (permissions 600), never in the code or the Docker image. |
| **Confidential – personal** | Respondent phone numbers, GPS points of interviews, IP address hashes, staff emails and phone numbers, sign-in IP addresses | Phone numbers are encrypted in the database (AES-256-GCM) with a searchable HMAC hash; GPS and answers are encrypted on field phones. Masked in lists ("+252 63 ••• 0123"); full numbers only for users with *Responses › Export*. Exports need step-up, carry a watermark and are logged; exports with phone numbers can require a second person's approval. Retention: Settings › Data retention (phone numbers of closed surveys are removed). |
| **Confidential – business** | Responses and answers, results, reports, exports | Permission and region scope on every read. Exports logged and watermarked; links work once, for 10 minutes. Report files encrypted in storage. |
| **Internal** | Survey designs, settings, the activity log, security alerts | Signed-in users with the matching permission. Settings changes and every security event are in the tamper-evident activity log. |
| **Public** | The public survey page and its texts, the logo | Anyone with the link. Rate limited; nothing personal is returned. |

## Where each class is handled in the code

- Restricted: `src/server/security/crypto/keys.ts`, `src/server/services/field-devices.ts`, `src/server/security/field-keys.ts`.
- Personal: `src/server/security/crypto/field-crypto.ts` (phones), `src/field/crypto.ts` (phones in the field), `src/server/services/privacy.ts` (find and erase), `src/server/logger.ts` (redaction).
- Business: `src/server/security/exports.ts` (watermark, approval, one-time links), `src/server/services/reports.ts`.
- Logs never contain Restricted or personal data: `tests/api/security.test.ts` › *personal data in logs* checks it.
