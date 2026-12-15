#!/usr/bin/env bash
# Restore a backup made by backup.sh (spec Phase 6 §9.4).
#
#   deploy/scripts/restore.sh <db_YYYY-MM-DD_HHMM.sql.gz.gpg> [files_YYYY-MM-DD_HHMM.tar.gz.gpg] [target-database]
#
# Needs IT's private gpg key on this machine. Restores into the target
# database (default: MYSQL_DATABASE from the env file) and, when given,
# puts the report and map files back. Use it on STAGING for the monthly
# restore test; on production only during an agreed outage.
set -euo pipefail

DB_BACKUP="${1:?Usage: restore.sh <db backup .sql.gz.gpg> [files backup .tar.gz.gpg] [target database]}"
FILES_BACKUP="${2:-}"
DIR="$(cd "$(dirname "$0")/.." && pwd)"
ENV_FILE="${ENV_FILE:-$DIR/.env.production}"
COMPOSE="docker compose -f $DIR/docker-compose.prod.yml --env-file $ENV_FILE"
env_value() { grep -E "^$1=" "$ENV_FILE" | head -n1 | cut -d= -f2- | tr -d '"'; }
TARGET="${3:-$(env_value MYSQL_DATABASE)}"
APP_ENV_NAME="$(env_value APP_ENV)"

echo "This replaces ALL data in database '$TARGET' on '$APP_ENV_NAME' with $DB_BACKUP."
read -r -p "Type the database name to continue: " CONFIRM
[ "$CONFIRM" = "$TARGET" ] || { echo "Cancelled."; exit 1; }

echo "[$(date)] Stopping the app"
$COMPOSE stop app

echo "[$(date)] Restoring the database into $TARGET"
$COMPOSE exec -T mysql sh -c "exec mysql -u root -p\"\$MYSQL_ROOT_PASSWORD\" -e 'CREATE DATABASE IF NOT EXISTS \`$TARGET\` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci'"
gpg --batch --decrypt "$DB_BACKUP" | gunzip \
  | $COMPOSE exec -T mysql sh -c "exec mysql -u root -p\"\$MYSQL_ROOT_PASSWORD\" \"$TARGET\""

if [ -n "$FILES_BACKUP" ]; then
  echo "[$(date)] Restoring report and map files"
  gpg --batch --decrypt "$FILES_BACKUP" \
    | docker run --rm -i -v data-collection_app-storage:/data alpine:3 sh -c 'tar xzf - -C /data'
fi

echo "[$(date)] Applying any newer migrations and starting the app"
$COMPOSE run --rm migrate
$COMPOSE start app
sleep 10
curl -fsS http://127.0.0.1:3000/api/health && echo
echo "[$(date)] Restore done. Check the numbers on the System page and the dashboard, and write the result in docs/guides/go-live-runbook.md."
