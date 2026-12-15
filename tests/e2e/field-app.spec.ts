import { expect, test, type APIRequestContext, type BrowserContext, type Page } from "@playwright/test";
import { sampleSurvey } from "../unit/survey-engine/fixtures";
import { E2E_PASSWORD, loginAndWait, ROLE_USERS } from "./fixtures";

const shots = process.env.SHOT_DIR;
const shot = async (page: Page, name: string) => {
  if (shots) await page.screenshot({ path: `${shots}/p5-${name}.png`, fullPage: true });
};
const HARGEISA = { latitude: 9.5624, longitude: 44.065 };
const FAR = { latitude: 9.5624 + 5000 / 111_195, longitude: 44.065 }; // ~5 km north

/** A live survey with consent text, and an assignment for the e2e Field Agent (area 2 km round Hargeisa). */
async function setup(request: APIRequestContext) {
  const title = `E2E field ${Date.now()}`;
  const created = await request.post("/api/surveys", { data: { title, categoryId: "cat_network_quality", channels: ["FIELD", "WEB"] } });
  const surveyId = (await created.json()).data.id as string;
  const draft = (await (await request.get(`/api/surveys/${surveyId}/draft`)).json()).data;
  const def = sampleSurvey();
  def.texts.en.consent = "Do you agree to take part?";
  await request.put(`/api/surveys/${surveyId}/draft`, { data: { revision: draft.revision, texts: def.texts, questions: def.questions } });
  const s = (await (await request.get(`/api/surveys/${surveyId}`)).json()).data;
  await request.patch(`/api/surveys/${surveyId}/settings`, {
    data: { channels: s.channels, startAt: null, endAt: null, regionTarget: "ALL", regionIds: [], quotas: [], responseLimit: null, minCompletionSeconds: null, allowMultipleAnswers: true },
  });
  expect((await request.post(`/api/surveys/${surveyId}/publish`, { data: {} })).status()).toBe(200);
  const regions = (await (await request.get("/api/regions")).json()).data as { id: string; code: string }[];
  const agents = (await (await request.get("/api/field-assignments/candidates")).json()).data as { id: string; email: string }[];
  const agent = agents.find((a) => a.email === ROLE_USERS["Field Agent"])!;
  const today = new Date(Date.now() + 3 * 3_600_000).toISOString().slice(0, 10);
  const later = new Date(Date.now() + 7 * 86_400_000).toISOString().slice(0, 10);
  const res = await request.post("/api/field-assignments", {
    data: { surveyId, agentIds: [agent.id], target: 10, regionId: regions.find((r) => r.code === "MJ")!.id, areaName: "Waaheen market", areaLat: HARGEISA.latitude, areaLng: HARGEISA.longitude, areaRadiusM: 2000, startDate: today, endDate: later, gpsMode: "REQUIRED" },
  });
  expect(res.status()).toBe(201);
  return { title, surveyId, assignmentId: (await res.json()).data.ids[0] as string };
}

async function phone(browser: import("@playwright/test").Browser): Promise<BrowserContext> {
  return browser.newContext({
    viewport: { width: 360, height: 780 },
    isMobile: true,
    hasTouch: true,
    geolocation: { ...HARGEISA, accuracy: 12 },
    permissions: ["geolocation"],
    userAgent: "Mozilla/5.0 (Linux; Android 13; SM-A145F) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0 Mobile Safari/537.36",
  });
}

async function pin(page: Page, digits = "1234") {
  for (const d of digits) await page.getByRole("button", { name: d, exact: true }).click();
  await page.getByRole("button", { name: "OK" }).click();
}

/** First login, PIN, setup; waits until the service worker controls the app and cached it. */
async function firstLogin(page: Page) {
  await page.goto("/collect");
  await page.getByLabel("Iimayl").fill(ROLE_USERS["Field Agent"]);
  await page.getByLabel("Furaha sirta").fill(E2E_PASSWORD);
  await page.getByRole("button", { name: "Gal" }).click();
  await expect(page.getByRole("heading", { name: "Set your PIN" })).toBeVisible({ timeout: 30_000 });
  await pin(page);
  await pin(page);
  await page.getByRole("button", { name: "Start", exact: true }).click();
  await expect(page.getByRole("heading", { name: "My assignments" })).toBeVisible();
  // Service worker installed and the shell cached.
  await page.evaluate(() => navigator.serviceWorker.ready.then(() => undefined));
  await page.waitForFunction(async () => (await caches.keys()).some((k) => k.includes("field-static")), undefined, { timeout: 30_000 });
  await page.waitForTimeout(1500);
}

/** Answers the 7 sample questions, waiting for each screen (they share the "Answer" placeholder). */
async function answerAll(page: Page) {
  const at = (n: number) => expect(page.getByText(`Question ${n}`, { exact: true })).toBeVisible();
  const next = () => page.getByRole("button", { name: "Next", exact: true }).click();
  await at(1);
  await page.getByRole("radio", { name: "Good" }).click();
  await next();
  await at(2);
  await page.getByRole("checkbox", { name: "ZAAD" }).click();
  await next();
  await at(3);
  await next(); // optional comment
  await at(4);
  await page.getByPlaceholder("Answer").fill("30");
  await next();
  await at(5);
  await page.getByRole("button", { name: "4", exact: true }).click();
  await next();
  await at(6);
  await page.getByRole("radio", { name: "9", exact: true }).click();
  await next();
  await at(7);
  await page.getByRole("radio", { name: "Yes" }).click();
  await next();
  await expect(page.getByRole("heading", { name: "Check the answers" })).toBeVisible();
}

/** One interview through all questions (English UI and survey texts). */
async function interview(page: Page, title: string, refuse = false) {
  await page.getByRole("button", { name: new RegExp(title) }).first().click();
  await page.getByRole("button", { name: "Start interview" }).click();
  if (refuse) {
    await page.getByRole("button", { name: "The respondent doesn't agree" }).click();
    await expect(page.getByText("Saved as refused")).toBeVisible();
    return;
  }
  await page.getByRole("button", { name: /The respondent agrees/ }).click();
  await answerAll(page);
  await expect(page.getByRole("heading", { name: "Check the answers" })).toBeVisible();
  await page.getByRole("button", { name: "Save interview" }).click();
  await expect(page.getByText("Interview saved")).toBeVisible({ timeout: 40_000 });
}

test("offline: 3 interviews (one refused) with no internet, then sent once; an interrupted upload; outside the area", async ({ page, browser }) => {
  test.setTimeout(300_000);
  await loginAndWait(page, ROLE_USERS["Super Admin"]);
  const s = await setup(page.request);

  const ctx = await phone(browser);
  const app = await ctx.newPage();
  await firstLogin(app);
  await expect(app.getByRole("button", { name: new RegExp(s.title) })).toBeVisible();
  await shot(app, "home");

  // No internet from here: reload, PIN, three interviews.
  await ctx.setOffline(true);
  await app.reload();
  await expect(app.getByRole("heading", { name: "Enter your PIN" })).toBeVisible({ timeout: 20_000 });
  await pin(app);
  await expect(app.getByText("Offline", { exact: true }).first()).toBeVisible();
  await interview(app, s.title);
  await shot(app, "done");
  await app.getByRole("button", { name: "Back to assignment" }).click();
  await app.getByRole("button", { name: "Assignments" }).click();
  await interview(app, s.title);
  await app.getByRole("button", { name: "Back to assignment" }).click();
  await app.getByRole("button", { name: "Assignments" }).click();
  await interview(app, s.title, true);
  await expect(app.getByTestId("sync-status")).toContainText("3");
  await app.close();

  // Back online: everything is sent automatically.
  await ctx.setOffline(false);
  const again = await ctx.newPage();
  await again.goto("/collect");
  await pin(again);
  await expect(again.getByTestId("sync-status")).toContainText("All sent", { timeout: 60_000 });
  await shot(again, "all-sent");

  // The connection dropped after the server saved them: the phone never heard back,
  // so it sends the same interviews again. The server must keep each one once.
  await again.evaluate(
    () =>
      new Promise<void>((resolve, reject) => {
        const req = indexedDB.open("telesom-field");
        req.onsuccess = () => {
          const tx = req.result.transaction("interviews", "readwrite");
          const store = tx.objectStore("interviews");
          store.openCursor().onsuccess = (e) => {
            const cursor = (e.target as IDBRequest<IDBCursorWithValue>).result;
            if (!cursor) return;
            cursor.update({ ...cursor.value, syncState: "QUEUED", sentAt: undefined });
            cursor.continue();
          };
          tx.oncomplete = () => resolve();
          tx.onerror = () => reject(tx.error);
        };
      }),
  );
  await again.getByRole("button", { name: "Sync", exact: true }).click();
  await again.getByRole("button", { name: "Sync now" }).click();
  await expect(again.getByTestId("waiting-count")).toHaveText("0", { timeout: 60_000 });
  await expect(again.getByTestId("sync-status")).toContainText("All sent");

  const detail = (await (await page.request.get(`/api/field-assignments/${s.assignmentId}`)).json()).data;
  expect(detail.completedCount).toBe(2);
  expect(detail.stats).toMatchObject({ completed: 2, refused: 1 });
  expect(detail.interviews).toHaveLength(3); // saved exactly once each
  expect(detail.interviews.every((i: { lat: number | null }) => i.lat !== null)).toBe(true); // GPS at the start, also for the refusal

  // Outside the assignment area: warning, then the OUTSIDE_AREA flag.
  await ctx.setGeolocation({ ...FAR, accuracy: 12 });
  await again.getByRole("button", { name: "Assignments" }).click();
  await again.getByRole("button", { name: new RegExp(s.title) }).first().click();
  await again.getByRole("button", { name: "Start interview" }).click();
  await expect(again.getByText(/outside the assignment area/)).toBeVisible({ timeout: 40_000 });
  await shot(again, "outside");
  await again.getByRole("button", { name: "Continue", exact: true }).click();
  await again.getByRole("button", { name: /The respondent agrees/ }).click();
  await answerAll(again);
  await again.getByRole("button", { name: "Save interview" }).click();
  await expect(again.getByText("Interview saved")).toBeVisible({ timeout: 40_000 });
  await expect(again.getByTestId("sync-status")).toContainText("All sent", { timeout: 60_000 });
  const map = (await (await page.request.get(`/api/field-assignments/map?assignmentId=${s.assignmentId}`)).json()).data;
  const far = map.points.find((p: { lat: number }) => Math.abs(p.lat - FAR.latitude) < 0.001);
  expect(far).toBeTruthy();
  const detail2 = (await (await page.request.get(`/api/responses/${far.id}`)).json()).data;
  expect(detail2.flags.map((f: { code: string }) => f.code)).toContain("OUTSIDE_AREA");

  // Dashboard pages show the work.
  await page.goto(`/field-assignments/${s.assignmentId}`);
  await expect(page.getByText("Waaheen market").first()).toBeVisible();
  await shot(page, "dashboard-assignment");
  await ctx.close();
});

test("a blocked phone clears its data at the next connection", async ({ page, browser }) => {
  test.setTimeout(180_000);
  await loginAndWait(page, ROLE_USERS.Admin);
  const s = await setup(page.request);
  const ctx = await phone(browser);
  const app = await ctx.newPage();
  await firstLogin(app);
  await expect(app.getByRole("button", { name: new RegExp(s.title) })).toBeVisible();

  const devices = (await (await page.request.get("/api/field-devices")).json()).data as { id: string; status: string; user: { name: string } }[];
  const mine = devices.find((d) => d.user.name === "E2E Field Agent" && d.status === "ACTIVE")!;
  // Phase 7: blocking a device needs a fresh password confirmation.
  expect((await page.request.post(`/api/field-devices/${mine.id}/block`, { data: { reason: "lost phone" } })).status()).toBe(403);
  expect((await page.request.post("/api/auth/step-up", { data: { password: E2E_PASSWORD } })).status()).toBe(200);
  expect((await page.request.post(`/api/field-devices/${mine.id}/block`, { data: { reason: "lost phone" } })).status()).toBe(200);

  await app.getByRole("button", { name: "Sync", exact: true }).click();
  await app.getByRole("button", { name: "Sync now" }).click();
  await expect(app.getByRole("heading", { name: "Log in" })).toBeVisible({ timeout: 30_000 });
  const left = await app.evaluate(async () => {
    return new Promise<number>((resolve) => {
      const req = indexedDB.open("telesom-field");
      req.onsuccess = () => {
        const tx = req.result.transaction("assignments", "readonly");
        const c = tx.objectStore("assignments").count();
        c.onsuccess = () => resolve(c.result);
      };
      req.onerror = () => resolve(-1);
    });
  });
  expect(left).toBe(0);
  await ctx.close();
});

test("interviews on the phone are unreadable without the PIN; a forgotten PIN is recovered with an online login", async ({ page, browser }) => {
  test.setTimeout(300_000);
  await loginAndWait(page, ROLE_USERS["Super Admin"]);
  const s = await setup(page.request);
  const ctx = await phone(browser);
  const app = await ctx.newPage();
  await firstLogin(app);

  // One interview with no internet: it waits on the phone.
  await ctx.setOffline(true);
  await app.reload();
  await pin(app);
  await interview(app, s.title);
  await expect(app.getByTestId("sync-status")).toContainText("1");

  // Phase 7 §5.3: IndexedDB holds no readable answers, phone or GPS; only what the lists need.
  const stored = await app.evaluate(
    () =>
      new Promise<string>((resolve) => {
        const req = indexedDB.open("telesom-field");
        req.onsuccess = () => {
          const all = req.result.transaction("interviews", "readonly").objectStore("interviews").getAll();
          all.onsuccess = () => resolve(JSON.stringify(all.result));
        };
      }),
  );
  expect(stored).toContain('"enc"');
  expect(stored).toContain('"QUEUED"');
  expect(stored).not.toContain("opt_good");
  expect(stored).not.toContain("44.06");
  const meta = await app.evaluate(
    () =>
      new Promise<string>((resolve) => {
        const req = indexedDB.open("telesom-field");
        req.onsuccess = () => {
          const one = req.result.transaction("meta", "readonly").objectStore("meta").get("keys");
          one.onsuccess = () => resolve(JSON.stringify(one.result));
        };
      }),
  );
  expect(meta).toContain('"pin"');
  expect(meta).toContain('"server"');

  // Forgot the PIN: log in online, choose a new PIN; the waiting interview is still sent.
  await app.reload();
  await expect(app.getByRole("heading", { name: "Enter your PIN" })).toBeVisible({ timeout: 20_000 });
  await app.getByRole("button", { name: "Forgot PIN? Log in again" }).click();
  await ctx.setOffline(false);
  await app.getByLabel(/^(Email|Iimayl)$/).fill(ROLE_USERS["Field Agent"]);
  await app.getByLabel(/^(Password|Furaha sirta)$/).fill(E2E_PASSWORD);
  await app.getByRole("button", { name: /^(Log in|Gal)$/ }).click();
  await expect(app.getByRole("heading", { name: "Set your PIN" })).toBeVisible({ timeout: 30_000 });
  await pin(app, "5678");
  await pin(app, "5678");
  await expect(app.getByTestId("sync-status")).toContainText("All sent", { timeout: 60_000 });
  const detail = (await (await page.request.get(`/api/field-assignments/${s.assignmentId}`)).json()).data;
  expect(detail.stats.completed).toBe(1);
  await ctx.close();
});
