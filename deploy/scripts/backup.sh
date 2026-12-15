#!/usr/bin/env bash
# Nightly backup (spec Phase 6 §9.4). Run by deploy/crontab at 02:15.
#
#  1. mysqldump --single-transaction of the database, gzip, encrypt with gpg
#     (public key held by IT: BACKUP_GPG_RECIPIENT).
#  2. A copy of the report files and the region map (the app-storage volume), encrypted.
#  3. Copied off the server with rclone (BACKUP_REMOTE, e.g. "telesom-backup:dct" or an S3 bucket).
#  4. Keeps 14 daily and 8 weekly backups (Sunday's copy is also kept as weekly).
#  5. Writes backup-status.json into the app's storage so the System page shows it.
#
# Settings (environment or deploy/backup.env):
#   BACKUP_DIR=/var/backups/data-collection   BACKUP_GPG_RECIPIENT=it-backup@telesom.net
#   BACKUP_REMOTE=telesom-backup:data-collection   (empty = local only, and the status says so)
set -euo pipefail

DIR="$(cd "$(dirname "$0")/.." && pwd)"
[ -f "$DIR/backup.env" ] && . "$DIR/backup.env"
ENV_FILE="${ENV_FILE:-$DIR/.env.production}"
COMPOSE="docker compose -f $DIR/docker-compose.prod.yml --env-file $ENV_FILE"
BACKUP_DIR="${BACKUP_DIR:-/var/backups/data-collection}"
RECIPIENT="${BACKUP_GPG_RECIPIENT:?Set BACKUP_GPG_RECIPIENT to the backup key of IT}"
REMOTE="${BACKUP_REMOTE:-}"
STAMP="$(date +%Y-%m-%d_%H%M)"
DAILY="$BACKUP_DIR/daily"
WEEKLY="$BACKUP_DIR/weekly"
mkdir -p "$DAILY" "$WEEKLY"

env_value() { grep -E "^$1=" "$ENV_FILE" | head -n1 | cut -d= -f2- | tr -d '"'; }
DB="$(env_value MYSQL_DATABASE)"
STORAGE_VOLUME="data-collection_app-storage"

write_status() {
  # $1 = success|failed, $2 = size in bytes, $3 = message
  local now
  now="$(date -u +%Y-%m-%dT%H:%M:%SZ)"
  # Phase 7 §8.3: the latest activity log hash goes into the status file too (an outside copy of the chain head).
  printf '{"date":"%s","size":%s,"result":"%s","message":"%s","chainSeq":%s,"chainHash":"%s"}\n' "$now" "$2" "$1" "$3" "${CHAIN_SEQ:-0}" "${CHAIN_HASH:-}" \
    | docker run --rm -i -v "$STORAGE_VOLUME:/data" alpine:3 sh -c 'cat > /data/backup-status.json'
}
trap 'write_status failed 0 "backup.sh failed at line $LINENO"' ERR

DB_FILE="$DAILY/db_$STAMP.sql.gz.gpg"
FILES_FILE="$DAILY/files_$STAMP.tar.gz.gpg"

# The latest activity log hash (read-only backup user, over TLS).
CHAIN="$($COMPOSE exec -T mysql sh -c "mysql --ssl-mode=REQUIRED -N -u dct_backup -p\"\$DCT_BACKUP_PASSWORD\" -e 'SELECT lastSeq, IFNULL(hash, \"\") FROM log_chain_head WHERE id = 1' \"$DB\"" 2>/dev/null || true)"
CHAIN_SEQ="$(echo "$CHAIN" | awk '{print $1}')"
CHAIN_HASH="$(echo "$CHAIN" | awk '{print $2}')"
echo "[$(date)] Activity log chain head: row ${CHAIN_SEQ:-?} ${CHAIN_HASH:-}"

echo "[$(date)] Dumping database $DB"
# Phase 7 §11.3: the read-only backup user, not root.
$COMPOSE exec -T mysql sh -c "exec mysqldump --ssl-mode=REQUIRED --single-transaction --quick --routines --triggers --no-tablespaces -u dct_backup -p\"\$DCT_BACKUP_PASSWORD\" \"$DB\"" \
  | gzip -9 \
  | gpg --batch --yes --trust-model always --encrypt --recipient "$RECIPIENT" --output "$DB_FILE"

echo "[$(date)] Copying report and map files"
docker run --rm -v "$STORAGE_VOLUME:/data:ro" alpine:3 tar czf - -C /data --exclude=backup-status.json . \
  | gpg --batch --yes --trust-model always --encrypt --recipient "$RECIPIENT" --output "$FILES_FILE"

# Sunday: keep a weekly copy too.
if [ "$(date +%u)" = "7" ]; then
  cp "$DB_FILE" "$FILES_FILE" "$WEEKLY/"
fi

# Retention: 14 daily, 8 weekly (each backup is two files).
ls -1t "$DAILY"/db_*.gpg 2>/dev/null | tail -n +15 | while read -r f; do rm -f -- "$f" "${f/db_/files_}"; done
ls -1t "$DAILY"/files_*.gpg 2>/dev/null | tail -n +15 | while read -r f; do rm -f -- "$f"; done
ls -1t "$WEEKLY"/db_*.gpg 2>/dev/null | tail -n +9 | while read -r f; do rm -f -- "$f"; done
ls -1t "$WEEKLY"/files_*.gpg 2>/dev/null | tail -n +9 | while read -r f; do rm -f -- "$f"; done

MESSAGE="local only"
if [ -n "$REMOTE" ]; then
  echo "[$(date)] Copying off the server to $REMOTE"
  # Phase 7 §5.4: copy only, never change or delete files that are already there
  # (use a bucket with object lock / write-once retention so ransomware can't delete them).
  rclone copy "$BACKUP_DIR" "$REMOTE" --transfers 2 --checksum --immutable
  MESSAGE="copied to $REMOTE"
fi

SIZE=$(( $(stat -c %s "$DB_FILE") + $(stat -c %s "$FILES_FILE") ))
write_status success "$SIZE" "$MESSAGE"
echo "[$(date)] Backup done: $DB_FILE, $FILES_FILE ($SIZE bytes, $MESSAGE)"
