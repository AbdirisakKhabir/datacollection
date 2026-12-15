# Go-live runbook

How to install, deploy, back up, restore and launch the Telesom Data Collection
Tool (spec Phase 6 §9). The default plan is **one Ubuntu server** in Telesom's
data centre running Docker; if IT prefers another platform, the same Docker
image is used and only the files in `deploy/` change.

## 1. Environments

| Environment | Purpose | Data |
|---|---|---|
| Development | Developers' machines | Demo seed |
| Staging | UAT by Marketing; same setup as production | Demo seed + test surveys |
| Production | Real use | No demo data; real regions; first Super Admin from the env file |

The seed refuses demo data when `NODE_ENV=production` or `APP_ENV=production`.

## 2. First installation (staging, then production)

On the server (Ubuntu 24.04, Docker and the compose plugin, Nginx, gpg, rclone):

```sh
sudo mkdir -p /opt/data-collection && sudo chown $USER /opt/data-collection
git clone <repository> /opt/data-collection && cd /opt/data-collection
cp deploy/.env.production.example deploy/.env.production   # fill in every value
chmod 600 deploy/.env.production
docker compose -f deploy/docker-compose.prod.yml --env-file deploy/.env.production build
docker compose -f deploy/docker-compose.prod.yml --env-file deploy/.env.production up -d mysql redis redis-http
docker compose -f deploy/docker-compose.prod.yml --env-file deploy/.env.production run --rm migrate   # migrations + seed
docker compose -f deploy/docker-compose.prod.yml --env-file deploy/.env.production up -d app
curl -fsS http://127.0.0.1:3000/api/health      # {"status":"ok",...}
sudo cp deploy/nginx/data-collection.conf /etc/nginx/sites-available/ && sudo ln -s ../sites-available/data-collection.conf /etc/nginx/sites-enabled/
sudo nginx -t && sudo systemctl reload nginx
sudo timedatectl set-timezone Africa/Mogadishu
sudo crontab deploy/crontab
```

Then sign in as the first Super Admin, change the password and check **Administration › System**.

Uptime: IT's monitoring checks `https://<address>/api/health` every minute and
alerts the IT on-call and the system admin. Errors: set `SENTRY_DSN` (and
`NEXT_PUBLIC_SENTRY_DSN`) to the Sentry or GlitchTip project.

## 3. Deploying a new version

Outside working hours. Never run `prisma migrate dev` against production.

1. Note the running image tag (for rollback): `docker image ls telesom/data-collection`.
2. `git pull` and set `APP_VERSION` in `deploy/.env.production`.
3. Build: `docker compose … build`.
4. Back up first: `deploy/scripts/backup.sh`.
5. Migrate: `docker compose … run --rm migrate`.
6. Restart: `docker compose … up -d app`.
7. Check `curl -fsS https://<address>/api/health`.
8. Smoke test: sign in, open the dashboard, open a survey's results, open `/collect`.

**Rollback**: set `APP_VERSION` back to the previous tag and `up -d app`.
Migrations are written to work with the previous version for one release (new
columns first, removals one release later), so the old image runs on the new
database.

## 4. Backups

`deploy/scripts/backup.sh` runs every night at 02:15 (after the 02:00 clean-up):

- `mysqldump --single-transaction` of the database, gzipped and encrypted with
  gpg for IT's backup key (`BACKUP_GPG_RECIPIENT`).
- A copy of the report files and the region map, encrypted.
- Copied off the server with rclone (`BACKUP_REMOTE`).
- Keeps 14 daily and 8 weekly backups.
- Writes a status file the System page shows.

Settings go in `deploy/backup.env`:

```sh
BACKUP_DIR=/var/backups/data-collection
BACKUP_GPG_RECIPIENT=it-backup@telesom.net
BACKUP_REMOTE=telesom-backup:data-collection
```

## 5. Restore test (before go-live, then every month)

On **staging**, restore the latest production backup and check that the app
starts and the numbers match:

```sh
deploy/scripts/restore.sh /var/backups/data-collection/daily/db_<date>.sql.gz.gpg \
                          /var/backups/data-collection/daily/files_<date>.tar.gz.gpg
```

Compare the number of responses on the System page and a survey's results with
production. Write the result below.

| Date | Backup used | Restored on | Result | By |
|---|---|---|---|---|
| | | | | |

## 6. Launch checklists

### Day before

- [ ] Final backup of staging test results kept
- [ ] Production `deploy/.env.production` checked (secrets long, random, different from staging; `APP_ENV=production`; `SEED_DEMO=false`)
- [ ] HTTPS certificate valid; DNS points to the server
- [ ] Monitoring on `/api/health` and alerts set up; error tracking set up
- [ ] Admin accounts created
- [ ] Regions correct (Administration › Regions), region map uploaded if available
- [ ] Settings reviewed (email works: Send test email; retention periods confirmed)
- [ ] Backups run and copied off the server; restore test passed
- [ ] User guides shared; field agents trained

### Launch day

- [ ] Deploy (section 3) and check `/api/health`
- [ ] Smoke test: sign in, publish a test survey, answer it on a phone, check it under Responses, then delete the test survey/response
- [ ] Field app: install on one phone, do one interview, sync
- [ ] System page all green
- [ ] Announce to users

### First week

- [ ] Check the System page every day (jobs, email, backups)
- [ ] Check that backups ran and were copied off the server
- [ ] Check Data Quality and the field map every day during the pilot
- [ ] Collect feedback; fix urgent issues

## 7. Guide screenshots

The user guides in `docs/guides/` (shown under Help) are ready for
screenshots from staging. Capture them with Playwright against staging:

```sh
SHOT_DIR=public/help npx playwright test tests/e2e/phase6.spec.ts tests/e2e/field-app.spec.ts
```

then add them to the guides as `![Settings page](/help/<file>.png)`. Take the
admin and supervisor screenshots in English and the field agent ones in Somali.

## 8. Pilot

One real survey (web + field) in **one region** for **2 weeks**, with 2–3
agents, before the full launch. Check the System page and data quality daily.
Region, survey, dates and agents: to be confirmed with Marketing.
