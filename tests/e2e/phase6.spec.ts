import { expect, test, type Page } from "@playwright/test";
import { sampleSurvey } from "../unit/survey-engine/fixtures";
import { EXTRA_USERS, login, loginAndWait, ROLE_USERS } from "./fixtures";

const shots = process.env.SHOT_DIR;
const shot = async (page: Page, name: string) => {
  if (shots) await page.screenshot({ path: `${shots}/p6-${name}.png`, fullPage: true });
};

/** next-intl shows "namespace.key" when a message is missing. */
const MISSING = /\b(common|sidebar|dashboard|users|roles|activityLog|surveys|responses|dataQuality|analytics|results|reports|fieldWork|analysisReports|settings|regions|notifications|account|privacy|system|help|meta|access|validation|share|field|quality)\.[A-Za-z0-9_]+(\.[A-Za-z0-9_-]+)*\b/;

const MAIN_PAGES = [
  "/",
  "/surveys",
  "/surveys/categories",
  "/responses",
  "/data-quality",
  "/field-assignments",
  "/field-assignments/agents",
  "/field-assignments/devices",
  "/reports",
  "/reports/primary-analysis",
  "/reports/survey-report",
  "/reports/response-report",
  "/admin/users",
  "/admin/roles",
  "/admin/activity-log",
  "/admin/regions",
  "/admin/settings/general",
  "/admin/settings/quality",
  "/admin/privacy",
  "/admin/system",
  "/notifications",
  "/help",
];

async function publishedSurvey(page: Page) {
  const created = await page.request.post("/api/surveys", {
    data: { title: `E2E phase 6 ${Date.now()}`, categoryId: "cat_network_quality", channels: ["WEB"] },
  });
  const id = (await created.json()).data.id as string;
  const draft = (await (await page.request.get(`/api/surveys/${id}/draft`)).json()).data;
  const def = sampleSurvey();
  await page.request.put(`/api/surveys/${id}/draft`, { data: { revision: draft.revision, texts: def.texts, questions: def.questions } });
  expect((await page.request.post(`/api/surveys/${id}/publish`, { data: {} })).status()).toBe(200);
  return id;
}

test("the dashboard in Somali: every main page has its text and fits at 1366 and 768 px; a report-ready notification opens from the bell", async ({ page }) => {
  test.setTimeout(480_000);
  const missing: string[] = [];
  page.on("console", (m) => {
    if (/MISSING_MESSAGE/.test(m.text())) missing.push(m.text());
  });
  await page.setViewportSize({ width: 1366, height: 900 });
  await login(page, EXTRA_USERS.somali.email);
  // The profile language is Somali: the page switches after sign-in.
  await expect(page.locator("html")).toHaveAttribute("lang", "so", { timeout: 20_000 });
  await expect(page.getByRole("link", { name: "Sahamada" }).first()).toBeVisible();

  // A report file → "report ready" notification in the bell.
  const surveyId = await publishedSurvey(page);
  const report = await page.request.post("/api/reports", {
    data: { title: `Warbixin e2e ${Date.now()}`, surveyId, language: "so", filters: { relativeRange: "surveyToDate" }, sections: [{ id: "c", type: "cover" }, { id: "s", type: "summary" }] },
  });
  const reportId = (await report.json()).data.id as string;
  expect((await page.request.post(`/api/reports/${reportId}/generate`, { data: { format: "XLSX" } })).status()).toBe(202);

  for (const width of [1366, 768]) {
    await page.setViewportSize({ width, height: 900 });
    for (const path of MAIN_PAGES) {
      await page.goto(path);
      await expect(page.locator("main, body").first()).toBeVisible();
      await page.waitForLoadState("networkidle", { timeout: 5000 }).catch(() => undefined);
      const text = await page.locator("body").innerText();
      expect(text.match(MISSING)?.[0] ?? null, `missing text on ${path} at ${width}px`).toBeNull();
      const overflow = await page.evaluate(() => {
        const extra = document.documentElement.scrollWidth - document.documentElement.clientWidth;
        if (extra <= 1) return null;
        // Name the deepest elements that stick out, to find the cause quickly.
        const vw = document.documentElement.clientWidth;
        const out = [...document.querySelectorAll("body *")].filter((el) => el.getBoundingClientRect().right > vw + 1 && ![...el.children].some((c) => c.getBoundingClientRect().right > vw + 1));
        return `${extra}px: ${out.slice(0, 5).map((el) => `${el.tagName.toLowerCase()}.${String(el.className).slice(0, 60)} "${(el.textContent ?? "").trim().slice(0, 30)}"`).join(" | ")}`;
      });
      expect(overflow, `horizontal overflow on ${path} at ${width}px`).toBeNull();
      if (width === 1366 && ["/", "/admin/settings/general", "/admin/regions", "/admin/system"].includes(path)) await shot(page, `so${path.replace(/\//g, "-") || "-home"}`);
    }
  }
  expect(missing).toEqual([]);

  // The bell (in Somali).
  await page.setViewportSize({ width: 1366, height: 900 });
  await page.goto("/");
  await expect(page.getByTestId("notification-count")).toBeVisible({ timeout: 60_000 });
  await page.getByRole("button", { name: /Ogeysiisyada/ }).click();
  await page.getByRole("link", { name: /Warbixin diyaar ah/ }).first().click();
  await expect(page).toHaveURL(/\/reports\?tab=history/);
  await shot(page, "bell");
});

test("a public survey message changed in Settings shows on the public page", async ({ page }) => {
  await loginAndWait(page, ROLE_USERS["Super Admin"]);
  await page.goto("/admin/settings/public");
  const field = page.getByRole("textbox", { name: "Message: link not valid" });
  await field.fill("This link isn't working (e2e test).");
  await page.getByRole("button", { name: "Save" }).click();
  await expect(page.getByText("Settings saved")).toBeVisible();
  await shot(page, "settings-public");

  await page.goto("/s/zzzz9999");
  await expect(page.getByText("This link isn't working (e2e test).")).toBeVisible();

  // Back to the default text.
  await page.goto("/admin/settings/public");
  await page.getByRole("button", { name: "Reset to default" }).first().click();
  await page.getByRole("button", { name: "Save" }).click();
  await expect(page.getByText("Settings saved")).toBeVisible();
});
