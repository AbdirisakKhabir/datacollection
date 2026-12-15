# Server hardening

For Telesom IT. What the deployment files already do is marked **(done in
`deploy/`)**; the rest is set up on the server. Check every item before go-live
and once a year.

## 1. The server

- [ ] Ubuntu 24.04 LTS, only the packages needed (Docker, Nginx, gpg, rclone, fail2ban, chrony).
- [ ] **SSH**: keys only (`PasswordAuthentication no`), no root login (`PermitRootLogin no`), only IT's admin accounts (`AllowGroups sshadmins`).
- [ ] **Firewall** (ufw or the data-centre firewall): 443 and 80 (redirect) from the internet; 22 only from IT's management network; nothing else. `ufw default deny incoming`.
- [ ] **fail2ban** for sshd and for Nginx (repeated 401/429 from one address).
- [ ] **Automatic security updates**: `unattended-upgrades` for security updates; reboots in the maintenance window.
- [ ] **Time sync**: chrony or systemd-timesyncd (the time zone is Africa/Mogadishu; alerts and logs depend on the clock).
- [ ] **Disk encryption** (LUKS) for the data disk if the hardware or hypervisor supports it.
- [ ] Docker's own logs rotate (done in `deploy/` per container: 10 × 50 MB).

## 2. Nginx (done in `deploy/nginx/data-collection.conf`)

- TLS 1.2 and 1.3 only; HTTP redirects to HTTPS; `server_tokens off`.
- Body size: 1 MB by default, 2 MB for `/api/field/`, 5 MB for the three upload routes, 10 KB for CSP reports.
- Rate limits per address: sign-in 10/minute, API 20/second, public pages 10/second.
- `X-Real-IP` and `X-Forwarded-For` are overwritten (clients can't fake their address).
- `/api/cron/*` only from 127.0.0.1.
- [ ] **Web application firewall** (optional, recommended): ModSecurity v3 with the OWASP Core Rule Set. Start with `SecRuleEngine DetectionOnly` for two weeks, review `/var/log/modsec_audit.log` for false positives (survey answers can contain unusual text), then `SecRuleEngine On`. Uncomment the two `modsecurity` lines in the config.
- [ ] HSTS preload: once the domain is final, add `preload` to the app's HSTS header and submit the domain.

## 3. Docker (done in `deploy/docker-compose.prod.yml`)

- Containers run as non-root (app as uid 1000, Redis as 999; MySQL drops to its own user), with `no-new-privileges`, **all Linux capabilities dropped** (MySQL gets back only the five it needs to switch user), memory, CPU and process limits.
- The app's file system is **read-only** except `/tmp`, the Next.js cache and the storage volume.
- Only the app's port is published, and only on 127.0.0.1 (Nginx is in front). MySQL and Redis are on the internal network only.
- [ ] **Pin images by digest** before go-live: `docker buildx imagetools inspect node:22-bookworm-slim` (and `mysql:8.4`, `redis:7-alpine`, `hiett/serverless-redis-http`), then use `image@sha256:…` in the Dockerfile and Compose file. Dependabot proposes digest updates weekly.
- [ ] Secrets only in `deploy/.env.production` (owner root, `chmod 600`) or the server's secret store; never in the image or the repository. Different secrets for staging and production.

## 4. MySQL

- **Separate users** (done in `deploy/mysql/01-users.sh` and `scripts/db-grants.ts`):
  - `dct_app`: SELECT, INSERT, UPDATE, DELETE on the app tables, but only **SELECT, INSERT on `activity_logs`** (the log can't be changed even by the app). Re-applied after every migration.
  - `dct_migrate`: schema changes, used only by the `migrate` container during deployment.
  - `dct_backup`: read-only, used by `deploy/scripts/backup.sh`.
- **TLS for every connection** (done): `require_secure_transport = ON`; the app connects with `sslaccept=strict` and checks the certificate made by `deploy/mysql/make-certs.sh`. Renew the certificates before they expire (2 years).
- [ ] **Encryption at rest**: MySQL 8.4 needs a keyring component before `default_table_encryption = ON` (in `deploy/mysql/encryption.cnf`) works:
  1. Create `deploy/mysql/keyring/` (owner 999, `chmod 700`).
  2. Put a global manifest `mysqld.my` next to the MySQL binary in a small custom image (`{"components": "file://component_keyring_file"}`) and the component configuration `component_keyring_file.cnf` (`{"path": "/var/lib/mysql-keyring/component_keyring_file", "read_only": false}`), or use the keyring Telesom IT uses (HashiCorp Vault, KMIP).
  3. Restart MySQL, check `SELECT * FROM performance_schema.keyring_component_status;`.
  4. Encrypt existing tables once: `ALTER TABLE <name> ENCRYPTION='Y';` for every table (new tables are encrypted by default).
  5. **Back up the keyring file** with the database backups' gpg key: without it the database can't be opened.
- MySQL isn't reachable from outside the Docker network (no published port).

## 5. Redis (done)

Password-protected (`requirepass`), protected mode on, internal network only, no data on disk (it only holds rate-limit counters).

## 6. Backups (done in `deploy/scripts/backup.sh`)

- Encrypted with gpg for IT's backup key; copied off the server with `rclone copy --immutable` (never overwrites or deletes).
- [ ] Use a bucket with **object lock / write-once retention** (S3 Object Lock in compliance mode, or the storage IT uses) for at least 35 days, so ransomware can't delete backups.
- The status file records the activity log chain head (row and hash) each night.

## 7. Keys

| Key | Where | Who can read it | Rotation |
|---|---|---|---|
| `ENCRYPTION_KEYS` | `.env.production` / secret store | Root on the server; 2 people in IT security | Yearly, and at once if it may have leaked (`scripts/rotate-keys.ts`) |
| `BLIND_INDEX_KEY` | same | same | Only if it leaked (`--blind-index` rebuild) |
| `AUTH_SECRET` | same | same | If it leaked (signs everyone out) |
| Backup gpg key | IT's key store, offline copy | IT backup operators | Check access every 3 months |
| MySQL CA key (`ca-key.pem`) | offline after making the certificates | IT security | With the certificates (2 years) |

Keep an offline, encrypted copy of `ENCRYPTION_KEYS` and `BLIND_INDEX_KEY`: without them, phone numbers and report files can't be read.

## 8. Checks before go-live

- [ ] `curl -sI https://<address>/login` shows `Content-Security-Policy` with a nonce, `Strict-Transport-Security`, `X-Frame-Options: DENY`, `Permissions-Policy`, `Cross-Origin-Opener-Policy`.
- [ ] `nmap` from outside shows only 80 and 443 (and 22 only from IT's network).
- [ ] The app connects to MySQL as `dct_app` over TLS: `SELECT user, ssl_type FROM mysql.user` and `SHOW STATUS LIKE 'Ssl_cipher'` from the app.
- [ ] `UPDATE activity_logs …` as `dct_app` is refused.
- [ ] Security › Overview: the checklist score has no red items except the routine tasks not done yet.
