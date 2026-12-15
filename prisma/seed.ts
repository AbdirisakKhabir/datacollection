/**
 * Seeds permissions, the five default roles, regions and the first
 * Super Admin. Safe to run again: everything is upserted, and existing
 * role permissions are only touched for the locked Super Admin role.
 *
 *   npx prisma db seed
 */
import { phoneColumns } from "../src/server/security/crypto/field-crypto";
import bcrypt from "bcryptjs";
import { demoAllowed, isProduction, loadTestAllowed } from "./seed-guard";
import { PrismaClient } from "../src/generated/prisma/client";
import { PrismaMariaDb } from "@prisma/adapter-mariadb";
import { MODULES } from "../src/server/access";
import { poolConfigFromUrl } from "../src/server/db-config";
import { DEFAULT_REGIONS, DEFAULT_ROLES, SUPER_ADMIN_ROLE } from "../src/server/default-roles";

try {
  process.loadEnvFile(".env");
} catch {
  /* use the real environment */
}

const db = new PrismaClient({
  adapter: new PrismaMariaDb(poolConfigFromUrl(process.env.DATABASE_URL!)),
});

function required(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`${name} must be set in .env`);
  return value;
}

async function seedPermissions() {
  for (const m of MODULES) {
    for (const action of m.actions) {
      const name = `${m.key}.${action}`;
      await db.permission.upsert({
        where: { name },
        update: { module: m.key, action },
        create: { name, module: m.key, action },
      });
    }
  }
  // Remove permissions that are no longer defined in access.ts.
  const valid = MODULES.flatMap((m) => m.actions.map((a) => `${m.key}.${a}`));
  await db.permission.deleteMany({ where: { name: { notIn: valid } } });
  console.log(`✔ ${valid.length} permissions`);
}

async function seedRoles() {
  const permissions = await db.permission.findMany();
  const idByName = new Map(permissions.map((p) => [p.name, p.id]));

  for (const role of DEFAULT_ROLES) {
    const existing = await db.role.findUnique({ where: { name: role.name } });
    const saved = await db.role.upsert({
      where: { name: role.name },
      update: { isSystem: true, isLocked: role.isLocked },
      create: {
        name: role.name,
        description: role.description,
        isSystem: true,
        isLocked: role.isLocked,
      },
    });
    // Fresh roles get their defaults; Super Admin always gets everything.
    if (!existing || role.isLocked) {
      await db.rolePermission.deleteMany({ where: { roleId: saved.id } });
      await db.rolePermission.createMany({
        data: role.permissions.map((p) => ({
          roleId: saved.id,
          permissionId: idByName.get(p)!,
        })),
      });
    }
  }
  console.log(`✔ ${DEFAULT_ROLES.length} roles`);
}

async function seedRegions() {
  for (const r of DEFAULT_REGIONS) {
    await db.region.upsert({ where: { code: r.code }, update: {}, create: r });
  }
  console.log(`✔ ${DEFAULT_REGIONS.length} regions`);
}

async function seedSuperAdmin() {
  const email = required("SUPER_ADMIN_EMAIL").trim().toLowerCase();
  const role = await db.role.findUniqueOrThrow({ where: { name: SUPER_ADMIN_ROLE } });
  const existing = await db.user.findUnique({ where: { email } });
  if (existing) {
    console.log(`✔ Super Admin ${email} already exists`);
    return existing;
  }
  const user = await db.user.create({
    data: {
      name: required("SUPER_ADMIN_NAME"),
      email,
      passwordHash: await bcrypt.hash(required("SUPER_ADMIN_PASSWORD"), 12),
      roleId: role.id,
      regionScope: "ALL",
      mustChangePassword: true,
    },
  });
  console.log(`✔ Super Admin ${email} created`);
  return user;
}

const FIRST = ["Hodan", "Abdi", "Ayaan", "Mohamed", "Fadumo", "Ahmed", "Khadra", "Yusuf", "Hibo", "Omar", "Sahra", "Ismail", "Nimco", "Abdirahman", "Deeqa"];
const LAST = ["Ali", "Hassan", "Jama", "Warsame", "Farah", "Osman", "Abdi", "Yusuf", "Muse", "Egal"];

async function seedDemo(adminId: string) {
  if (isProduction()) return;
  const roles = await db.role.findMany({ where: { isLocked: false } });
  const regions = await db.region.findMany();
  const passwordHash = await bcrypt.hash("Demo12345", 12);
  const statuses = ["ACTIVE", "ACTIVE", "ACTIVE", "ACTIVE", "INACTIVE"] as const;

  let created = 0;
  for (let i = 0; i < 30; i++) {
    const name = `${FIRST[i % FIRST.length]} ${LAST[(i * 7) % LAST.length]}`;
    const email = `${name.toLowerCase().replace(/\s+/g, ".")}${i + 1}@example.com`;
    if (await db.user.findUnique({ where: { email } })) continue;
    const role = roles[i % roles.length];
    const scoped = role.name === "Field Agent" || role.name === "Survey Manager";
    const picked = scoped ? [regions[i % regions.length], regions[(i + 2) % regions.length]] : [];
    const daysAgo = (i * 3) % 40;
    await db.user.create({
      data: {
        name,
        email,
        ...phoneColumns(`+25263${String(4000000 + i * 1371).padStart(7, "0")}`),
        passwordHash,
        status: statuses[i % statuses.length],
        language: i % 3 === 0 ? "SO" : "EN",
        roleId: role.id,
        regionScope: scoped ? "SELECTED" : "ALL",
        mustChangePassword: false,
        createdById: adminId,
        createdAt: new Date(Date.now() - (daysAgo + 5) * 86_400_000),
        lastLoginAt: i % 4 === 0 ? null : new Date(Date.now() - daysAgo * 3_600_000),
        regions: { create: picked.map((r) => ({ regionId: r.id })) },
      },
    });
    created++;
  }

  const admin = await db.user.findUniqueOrThrow({ where: { id: adminId } });
  if ((await db.activityLog.count()) === 0) {
    const users = await db.user.findMany({ take: 12, where: { id: { not: adminId } } });
    const rows = users.flatMap((u, i) => [
      {
        userId: admin.id,
        userName: admin.name,
        action: "created",
        module: "users",
        subjectType: "User",
        subjectId: u.id,
        subjectLabel: u.name,
        description: `Created user ${u.name}`,
        ipAddress: "127.0.0.1",
        createdAt: new Date(Date.now() - (i + 2) * 86_400_000),
      },
      {
        userId: u.id,
        userName: u.name,
        action: "login",
        module: "auth",
        subjectType: "User",
        subjectId: u.id,
        subjectLabel: u.name,
        description: "Logged in",
        ipAddress: `10.0.0.${i + 10}`,
        createdAt: new Date(Date.now() - (i + 1) * 3_600_000),
      },
    ]);
    await db.activityLog.createMany({ data: rows });
  }
  console.log(`✔ ${created} demo users`);
}

/** The built-in survey categories (the migration creates them too). */
const CATEGORIES = [
  { id: "cat_customer_satisfaction", name: "Customer Satisfaction", description: "How happy customers are with Telesom services." },
  { id: "cat_network_quality", name: "Network Quality", description: "Coverage, call quality and internet speed." },
  { id: "cat_product_feedback", name: "Product Feedback", description: "Opinions on products such as ZAAD and data bundles." },
  { id: "cat_market_research", name: "Market Research", description: "Market, competitor and customer needs studies." },
  { id: "cat_other", name: "Other", description: null },
];

async function seedCategories() {
  for (const [i, c] of CATEGORIES.entries()) {
    const exists = await db.surveyCategory.findFirst({ where: { OR: [{ id: c.id }, { name: c.name }] } });
    if (!exists) await db.surveyCategory.create({ data: { ...c, sortOrder: i + 1 } });
  }
  console.log(`✔ ${CATEGORIES.length} survey categories`);
}

async function seedDemoSurveys(adminId: string) {
  if (process.env.NODE_ENV === "production") return;
  if ((await db.survey.count()) > 0) {
    console.log("• surveys already exist, demo surveys skipped");
    return;
  }
  // Imported here so .env is loaded before the shared modules run.
  const { writeVersionContent } = await import("../src/server/services/survey-tree");
  const { networkSurvey, zaadSurvey, bundleSurvey } = await import("./demo-surveys");
  const regions = await db.region.findMany();
  const regionId = (code: string) => regions.find((r) => r.code === code)!.id;
  const year = new Date().getUTCFullYear();
  const day = 86_400_000;

  const demos = [
    {
      title: "Q4 Network Satisfaction – Hargeisa",
      categoryId: "cat_network_quality",
      status: "LIVE" as const,
      channels: ["SMS", "USSD", "WEB"] as const,
      regions: ["MJ"],
      content: networkSurvey,
      startAt: new Date(Date.now() - 3 * day),
      endAt: new Date(Date.now() + 27 * day),
    },
    {
      title: "ZAAD Customer Experience",
      categoryId: "cat_customer_satisfaction",
      status: "DRAFT" as const,
      channels: ["SMS", "WEB"] as const,
      regions: [],
      content: zaadSurvey,
      startAt: null,
      endAt: null,
    },
    {
      title: "Data Bundle Feedback – Q3",
      categoryId: "cat_product_feedback",
      status: "CLOSED" as const,
      channels: ["USSD", "WEB"] as const,
      regions: [],
      content: bundleSurvey,
      startAt: new Date(Date.now() - 60 * day),
      endAt: new Date(Date.now() - 30 * day),
    },
  ];

  for (const [i, demo] of demos.entries()) {
    const published = demo.status !== "DRAFT";
    await db.$transaction(
      async (tx) => {
        const survey = await tx.survey.create({
          data: {
            code: `SRV-${year}-${String(i + 1).padStart(4, "0")}`,
            title: demo.title,
            categoryId: demo.categoryId,
            status: demo.status,
            defaultLanguage: "so",
            regionTarget: demo.regions.length ? "SELECTED" : "ALL",
            startAt: demo.startAt,
            endAt: demo.endAt,
            wasEverPublished: published,
            createdById: adminId,
            languages: { create: [{ language: "so" }, { language: "en" }] },
            channels: { create: demo.channels.map((channel) => ({ channel })) },
            regions: { create: demo.regions.map((code) => ({ regionId: regionId(code) })) },
          },
        });
        const version = await tx.surveyVersion.create({
          data: {
            surveyId: survey.id,
            versionNo: 1,
            status: published ? "PUBLISHED" : "DRAFT",
            publishedAt: published ? demo.startAt : null,
            publishedById: published ? adminId : null,
          },
        });
        await writeVersionContent(tx as never, version.id, demo.content, ["so", "en"]);
        if (published) await tx.survey.update({ where: { id: survey.id }, data: { currentVersionId: version.id } });
      },
      { timeout: 60_000 },
    );
  }
  console.log(`✔ ${demos.length} demo surveys`);
}

/** Every published survey has its main share link (Phase 3). */
async function seedDefaultLinks() {
  const { ensureDefaultLink } = await import("../src/server/services/share-links");
  const surveys = await db.survey.findMany({ where: { wasEverPublished: true, shareLinks: { none: { source: "DEFAULT" } } }, select: { id: true, createdById: true } });
  for (const s of surveys) await ensureDefaultLink(s.id, s.createdById);
  if (surveys.length) console.log(`✔ ${surveys.length} default share links`);
}

async function main() {
  await seedPermissions();
  await seedRoles();
  await seedRegions();
  await seedCategories();
  const admin = await seedSuperAdmin();
  if ((process.env.SEED_DEMO === "true" || process.env.SEED_LOAD_TEST === "true") && isProduction()) {
    console.log("• Demo and load-test data are never loaded in production (NODE_ENV / APP_ENV = production)");
  }
  if (demoAllowed()) await seedDemo(admin.id);
  // Phase 7 §8.3: rows written before the activity log chain existed (and the
  // demo rows above) get their hashes, before anything else writes to the log.
  const { sealLegacyRows } = await import("../src/server/security/log-chain");
  const sealed = await sealLegacyRows(db as never);
  if (sealed.sealed) console.log(`✔ ${sealed.sealed} activity log rows sealed into the hash chain`);
  if (demoAllowed()) await seedDemoSurveys(admin.id);
  await seedDefaultLinks();
  if (loadTestAllowed()) {
    const { seedLoadTest } = await import("./load-test");
    await seedLoadTest(db, admin.id);
  }
  if (demoAllowed()) {
    const { seedDemoResponses } = await import("./demo-responses");
    await seedDemoResponses(db, admin.id);
    const { seedDemoField } = await import("./demo-field");
    await seedDemoField(db, admin.id);
  }
}

main()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(async () => {
    await db.$disconnect();
    // The share-link and response services use the app's own client: close it too.
    const app = await import("../src/server/db");
    await app.db.$disconnect();
  });
