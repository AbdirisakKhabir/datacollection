# Telesom Data Collection Tool – production image (spec Phase 6 §9.2).
# Build:  docker build -f deploy/Dockerfile -t telesom/data-collection:1.0.0 --build-arg APP_VERSION=1.0.0 .
# The "app" target runs the dashboard, public page and field app; the
# "migrate" target runs `prisma migrate deploy` once per release.

ARG NODE_VERSION=22-bookworm-slim

# ---------- dependencies ----------
FROM node:${NODE_VERSION} AS deps
WORKDIR /app
COPY package.json package-lock.json prisma.config.ts ./
COPY prisma ./prisma
RUN npm ci --no-audit --no-fund

# ---------- build ----------
FROM node:${NODE_VERSION} AS build
WORKDIR /app
ARG APP_VERSION=1.0.0
ARG NEXT_PUBLIC_SENTRY_DSN=""
ARG NEXT_PUBLIC_APP_ENV=production
ENV NEXT_TELEMETRY_DISABLED=1 \
    NEXT_OUTPUT=standalone \
    APP_VERSION=${APP_VERSION} \
    NEXT_PUBLIC_APP_VERSION=${APP_VERSION} \
    NEXT_PUBLIC_SENTRY_DSN=${NEXT_PUBLIC_SENTRY_DSN} \
    NEXT_PUBLIC_APP_ENV=${NEXT_PUBLIC_APP_ENV}
COPY --from=deps /app/node_modules ./node_modules
COPY . .
# The build needs a database URL only to load the Prisma config; it doesn't connect.
RUN DATABASE_URL="mysql://build:build@localhost:3306/build" npx prisma generate && npm run build

# ---------- migrations (one-off: docker compose run --rm migrate) ----------
FROM node:${NODE_VERSION} AS migrate
WORKDIR /app
ENV NODE_ENV=production
COPY --from=deps /app/node_modules ./node_modules
COPY package.json prisma.config.ts tsconfig.json ./
COPY prisma ./prisma
COPY src ./src
COPY scripts ./scripts
USER node
# Migrations (with the Phase 7 phone encryption between two of them), the idempotent seed
# (never demo data in production), the activity log seal and the app user's table rights.
CMD ["sh", "scripts/deploy-migrate.sh"]

# ---------- runtime ----------
FROM node:${NODE_VERSION} AS app
WORKDIR /app
ARG APP_VERSION=1.0.0
ENV NODE_ENV=production \
    NEXT_TELEMETRY_DISABLED=1 \
    APP_VERSION=${APP_VERSION} \
    PORT=3000 \
    HOSTNAME=0.0.0.0 \
    CHROMIUM_PATH=/usr/bin/chromium \
    STORAGE_DIR=/app/storage/reports \
    BACKUP_STATUS_FILE=/app/storage/backup-status.json

# Chromium renders PDF reports (Phase 4); fonts for Somali and English; curl for the health check.
RUN apt-get update \
 && apt-get install -y --no-install-recommends chromium fonts-dejavu-core fonts-noto-core ca-certificates curl tini \
 && apt-get clean \
 && rm -rf /var/lib/apt/lists/*

COPY --from=build --chown=node:node /app/.next/standalone ./
COPY --from=build --chown=node:node /app/.next/static ./.next/static
COPY --from=build --chown=node:node /app/public ./public
RUN mkdir -p /app/storage/reports && chown -R node:node /app/storage

# Never run as root.
USER node
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=5s --start-period=40s --retries=3 \
  CMD curl -fsS http://127.0.0.1:3000/api/health || exit 1
ENTRYPOINT ["/usr/bin/tini", "--"]
CMD ["node", "server.js"]
