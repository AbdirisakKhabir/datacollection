#!/bin/sh
# One release's database steps, in order (the "migrate" container runs this):
#   1. migrations up to Phase 7's security tables (plain phone columns still there)
#   2. encrypt existing phone numbers (scripts/encrypt-existing-phones.ts)
#   3. the remaining migrations (drops the plain phone columns; its guard stops it if any number isn't encrypted)
#   4. the idempotent seed (also seals old activity log rows into the hash chain)
#   5. the app user's table rights (activity_logs: SELECT, INSERT only)
# Safe to run again: every step only does what is still missing.
set -eu
BEFORE_DROP="20261124090000_drop_plain_phones"
TMP="$(mktemp -d)"
trap 'rm -rf "$TMP"' EXIT
for d in prisma/migrations/*/; do
  name="$(basename "$d")"
  if [ "$name" \< "$BEFORE_DROP" ]; then cp -R "$d" "$TMP/$name"; fi
done
cp prisma/migrations/migration_lock.toml "$TMP/"
PRISMA_MIGRATIONS_PATH="$TMP" npx prisma migrate deploy
npx tsx scripts/encrypt-existing-phones.ts
npx prisma migrate deploy
npx tsx prisma/seed.ts
npx tsx scripts/verify-log-chain.ts --seal --no-verify
npx tsx scripts/db-grants.ts
