---
title: For IT: keys, deployment and checks
description: Encryption keys, rotation, deployment steps and security checks.
audience: it
---

# For IT: keys, deployment and checks

## Encryption

- `ENCRYPTION_KEYS="k2:<base64>,k1:<base64>"`: the first key encrypts new data (phone numbers, secret settings, phone device keys, report files); older keys only read old data.
- `BLIND_INDEX_KEY`: makes searchable hashes of phone numbers.
- Generate keys with `openssl rand -base64 32`. Staging and production refuse to start without them.

## Rotate a key

1. Put the new key first and restart.
2. `npx tsx scripts/rotate-keys.ts` (resumable) until it reports everything is on the new key.
3. Remove the old key; restart. Mark "Key rotation" done in the security routine.

## Deploy

The `migrate` container runs `scripts/deploy-migrate.sh`: migrations, phone encryption between them, the seed, sealing old activity log rows into the hash chain, and the app database user's rights (`activity_logs`: SELECT and INSERT only).

## Checks

- `npx tsx scripts/verify-log-chain.ts`: verifies the activity log chain.
- CI (`.github/workflows/security.yml`): gitleaks, npm audit, semgrep, lint, types, tests (incl. the authorization matrix), trivy, SBOM.
- Weekly ZAP baseline scan of staging (`zap-weekly.yml`).

See `docs/security/` for the ASVS Level 2 mapping, server hardening, incident response, the routine and the policies.
