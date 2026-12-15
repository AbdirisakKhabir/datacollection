# Incident response plan

For Telesom IT security, the system admin and the Marketing Manager. Keep a
printed copy with the on-call phone list.

## 1. Contacts

| Role | Name | Phone | Email |
|---|---|---|---|
| IT security (lead) | _to fill in_ | | |
| System admin (Data Collection) | _to fill in_ | | |
| Marketing Manager (system owner) | _to fill in_ | | |
| Telesom management | _to fill in_ | | |
| Data protection / legal | _to fill in_ | | |

The same addresses go into **Settings › Security+ › Security contacts** so they
receive High and Critical alerts at once.

## 2. Severity and response times

| Severity | Examples | Start within | Tell |
|---|---|---|---|
| **Critical** | Database breach, activity log chain broken, admin account taken over, encryption key leaked | 1 hour, any time | IT security, system admin, Marketing Manager, management |
| **High** | Password spraying, mass deletion, a blocked phone still connecting, privilege given unexpectedly | 4 hours (working day) | IT security, system admin |
| **Medium** | Large export, security setting changed, public survey flooding | Next working day | System admin |
| **Low** | Admin signing in at night | Weekly review | — |

## 3. Steps

1. **Detect.** Alerts arrive by email (High/Critical) and in the Security Center (Administration › Security › Alerts). Other signals: the System page, the error tracker, users reporting something odd.
2. **Contain.** Use the emergency switches (Security › Emergency; needs your password; every switch asks for a reason):

   | Situation | Use |
   |---|---|
   | Someone is changing or deleting data | **Read-only mode** |
   | The public survey is flooded or abused | **Pause all public survey links** |
   | Field phones are sending bad data, or a phone is compromised | **Stop field sync**, then block the device (Field Work › Devices) |
   | Data may be leaving through exports | **Disable exports** |
   | Accounts may be compromised | **Sign out all users**, then **Force password change for all users** |
   | Many phones may be lost or compromised | **Block all field devices** |

3. **Investigate.** Where to look:
   - Security Center › Alerts (details, IP addresses, related user)
   - Administration › Activity Log (filter by user, module, IP); verify the chain: `npx tsx scripts/verify-log-chain.ts`
   - Security Center › Sessions (who is signed in, from where)
   - Server logs: `docker compose -f deploy/docker-compose.prod.yml logs app --since 24h` (JSON, one line per request, with request ids)
   - The error tracker (Sentry/GlitchTip), Nginx access logs, ModSecurity audit log
4. **Fix.** Close the hole (patch, settings, permissions), remove the attacker's access (end sessions, deactivate accounts, block devices).
5. **Recover.** If data was changed or lost, restore from backup on staging first and compare (docs/guides/go-live-runbook.md §5). Rotate keys if a key may have leaked (§4.6). Reset passwords of affected users. Switch the emergency controls off one by one.
6. **Review.** Within a week: what happened, why, what changes. Fill in the incident record (§6) and mark the playbook practice in Security › Overview › Security routine.

## 4. Playbooks

### 4.1 A stolen admin password
1. Security › Sessions: end the admin's sessions. Users › the admin › Deactivate (or reset the password, which ends all sessions).
2. Activity log: everything that account did since the suspected time (filter by user). Undo changes; check roles and permissions (Security › Access › Changes).
3. If the account had *Responses › Export*: check exports in the log and treat them as a leaked export (4.3).

### 4.2 A lost field phone
1. Field Work › Devices › the phone › **Block**. The phone deletes everything at its next connection; the server deletes the phone's key, so its interviews can't be opened with a new login.
2. Interviews on the phone are encrypted and need the PIN; tell the agent not to share the PIN.
3. Give the agent a new phone; they log in again. Interviews that were never sent from the lost phone are lost.

### 4.3 A leaked export file
1. Every export has a watermark (who and when) and an activity log entry with the filters and row count. Find who exported it.
2. **Disable exports** if more may follow. End that user's sessions.
3. If customer personal data (phone numbers) was in the file, follow §5.

### 4.4 A suspected database breach
1. **Read-only mode**, then **Sign out all users**. Take the database off the network if needed (`docker compose stop app`).
2. Keep evidence: copy the server logs, MySQL logs and a database dump (encrypted) before changing anything.
3. Phone numbers are encrypted; the attacker also needs `ENCRYPTION_KEYS`. If the server itself was compromised, assume the keys leaked: rotate them (4.6).
4. Rotate every secret in `.env.production` (database passwords, `AUTH_SECRET` — signs everyone out — `CRON_SECRET`, Redis passwords).

### 4.5 The public survey is flooded
1. **Pause all public survey links**, or pause the one survey (Surveys › the survey › Pause).
2. Turn on the bot check for the survey (Settings › Web), lower the Nginx limits if needed.
3. Review flagged responses on Data Quality and reject the junk.

### 4.6 An encryption key leaked
1. Generate a new key: `openssl rand -base64 32`. Put it first: `ENCRYPTION_KEYS="k3:<new>,k2:<old>"`; restart the app.
2. `npx tsx scripts/rotate-keys.ts` (inside the migrate container); wait for "Everything is on k3".
3. Remove the old key from `ENCRYPTION_KEYS`; restart. Mark "Key rotation" done in the security routine.
4. If `BLIND_INDEX_KEY` leaked: set a new one, then `npx tsx scripts/rotate-keys.ts --blind-index`.

## 5. Informing people

- **Management**: Critical incidents at once; High incidents in the daily report.
- **Customers**: if customer personal data (phone numbers, answers linked to a phone number) was exposed, follow Telesom's data protection policy and the law. Legal decides whom to tell and how; IT provides the list of affected numbers from the privacy search (Administration › Privacy).
- Never tell anyone outside the incident team details of an open incident.

## 6. Incident record template

```
Incident id:            INC-YYYY-NNN
Reported by / at:
Severity:               Critical / High / Medium / Low
Summary (one sentence):
Timeline (UTC+3):       detected …, contained …, fixed …, recovered …, closed …
What happened:
Data affected:          classes (see data-classification.md), number of records, customers affected?
Emergency switches used (and when switched off):
Root cause:
Fix:
Who was informed (and when):
Follow-up actions (owner, due date):
Lessons learned:
```
