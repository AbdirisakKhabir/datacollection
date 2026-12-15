#!/bin/sh
# Phase 7 §11.3: separate MySQL users. Runs once, when the MySQL volume is first
# created (mounted into /docker-entrypoint-initdb.d). Table rights for the app
# user are (re)applied after every migration by deploy/mysql/app-grants.sh.
#   dct_app      the running app: SELECT/INSERT/UPDATE/DELETE, but only SELECT/INSERT on activity_logs
#   dct_migrate  schema changes, only during deployment (the "migrate" container)
#   dct_backup   read-only, for backup.sh
# Every user must connect over TLS (REQUIRE SSL).
set -eu
mysql -uroot -p"$MYSQL_ROOT_PASSWORD" <<SQL
CREATE USER IF NOT EXISTS 'dct_app'@'%' IDENTIFIED BY '${DCT_APP_PASSWORD}' REQUIRE SSL;
CREATE USER IF NOT EXISTS 'dct_migrate'@'%' IDENTIFIED BY '${DCT_MIGRATE_PASSWORD}' REQUIRE SSL;
CREATE USER IF NOT EXISTS 'dct_backup'@'%' IDENTIFIED BY '${DCT_BACKUP_PASSWORD}' REQUIRE SSL;
GRANT ALL PRIVILEGES ON \`${MYSQL_DATABASE}\`.* TO 'dct_migrate'@'%';
GRANT SELECT, SHOW VIEW, LOCK TABLES, EVENT, TRIGGER, PROCESS ON *.* TO 'dct_backup'@'%';
FLUSH PRIVILEGES;
SQL
