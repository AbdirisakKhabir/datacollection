#!/bin/sh
# Calls one cron endpoint on this server: cron-call.sh <job>
# (survey-status | reports | notifications | cleanup)
set -eu

JOB="$1"
DIR="$(cd "$(dirname "$0")/.." && pwd)"
ENV_FILE="${ENV_FILE:-$DIR/.env.production}"
SECRET="$(grep -E '^CRON_SECRET=' "$ENV_FILE" | head -n1 | cut -d= -f2- | tr -d '"')"
HOST="$(grep -E '^AUTH_URL=' "$ENV_FILE" | head -n1 | cut -d= -f2- | tr -d '"' | sed -E 's#^https?://##; s#/.*$##')"

# Through Nginx on this machine (127.0.0.1 is the only address allowed for /api/cron/*).
curl -fsS -m 300 -X POST \
  -H "Authorization: Bearer ${SECRET}" \
  --resolve "${HOST}:443:127.0.0.1" \
  "https://${HOST}/api/cron/${JOB}" > /dev/null
