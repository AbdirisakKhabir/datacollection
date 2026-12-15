import { expect, test, type APIRequestContext, type Page } from "@playwright/test";
import { sampleSurvey } from "../unit/survey-engine/fixtures";
import { loginAndWait, ROLE_USERS } from "./fixtures";

const shots = process.env.SHOT_DIR;
const shot = async (page: Page, name: string) => {
  if (shots) await page.screenshot({ path: `${shots}/p4-${name}.png`, fullPage: true });
};

/** A published survey with a few answered responses (through the public API). */
async function surveyWithResponses(request: APIRequestContext) {
  const created = await request.post("/api/surveys", {
    data: { title: `E2E results ${Date.now()}`, categoryId: "cat_network_quality", channels: ["WEB"] },
  });
  const id = (await created.json()).data.id as string;
  const draft = (await (await request.get(`/api/surveys/${id}/draft`)).json()).data;
  const def = sampleSurvey();
  await request.put(`/api/surveys/${id}/draft`, { data: { revision: draft.revision, texts: def.texts, questions: def.questions } });
  const s = (await (await request.get(`/api/surveys/${id}`)).json()).data;
  await request.patch(`/api/surveys/${id}/settings`, {
    data: {
      channels: s.channels, startAt: null, endAt: null,
      regionTarget: "ALL", regionIds: [], quotas: [], responseLimit: null, minCompletionSeconds: null, allowMultipleAnswers: true, askRegion: "OPTIONAL",
    },
  });
  expect((await request.post(`/api/surveys/${id}/publish`, { data: {} })).status()).toBe(200);
  const token = (await (await request.get(`/api/surveys/${id}/share-links`)).json()).data[0].token as string;
  const regions = (await (await request.get("/api/regions")).json()).data as { id: string; code: string }[];
  const picks = [
    ["MJ", "opt_good", 9],
    ["MJ", "opt_good", 10],
    ["TG", "opt_poor", 3],
    ["MJ", "opt_ok", 7],
  ] as const;
  for (const [code, network, nps] of picks) {
    const start = await request.post(`/api/public/s/${token}/start`, { data: { regionId: regions.find((r) => r.code === code)!.id } });
    const step = (await start.json()).data;
    const res = await request.post(`/api/public/s/${token}/answer`, {
      data: { startKey: step.startKey, values: { q_network: network, q_services: ["opt_zaad"], q_comment: "Internetka waa gaabis", q_age: 30, q_rating: 4, q_nps: nps, q_again: "yes" } },
    });
    expect((await res.json()).data.type).toBe("end");
  }
  return id;
}

test("dashboard: a Viewer sees live numbers and result links; a Field Agent sees the dashboard without them", async ({ page, browser }) => {
  // Viewer (not Survey Manager): the login limit is 5 a minute per email and other specs use that one.
  await loginAndWait(page, ROLE_USERS.Viewer);
  await expect(page.getByRole("heading", { name: "Survey results" })).toBeVisible();
  await expect(page.getByText("Completed responses").first()).toBeVisible();
  await expect(page.getByRole("heading", { name: "Live surveys" })).toBeVisible();
  await expect(page.locator('a[href*="/results"]').first()).toBeVisible();
  await shot(page, "dashboard");

  const ctx = await browser.newContext();
  const agent = await ctx.newPage();
  await loginAndWait(agent, ROLE_USERS["Field Agent"]);
  await expect(agent.getByRole("heading", { name: "Survey results" })).toBeVisible();
  await expect(agent.getByRole("heading", { name: "Live surveys" })).toBeVisible();
  await expect(agent.locator('a[href*="/results"]')).toHaveCount(0);
  await expect(agent.getByRole("link", { name: "Reports" })).toHaveCount(0);
  await ctx.close();
});

test("results: filter by region, table view, cross-tab; then build a report with a comment, download the PDF, schedule it and run it now", async ({ page }) => {
  test.setTimeout(240_000);
  await loginAndWait(page, ROLE_USERS["Super Admin"]);
  const id = await surveyWithResponses(page.request);

  await page.goto(`/surveys/${id}/results`);
  await expect(page.getByText("Showing 4 responses")).toBeVisible();
  await page.getByRole("combobox", { name: "Region" }).click();
  await page.getByRole("option", { name: "Maroodijeex" }).click();
  await expect(page.getByText("Showing 3 responses")).toBeVisible();
  await expect(page).toHaveURL(/regionIds=/);

  await page.getByRole("tab", { name: "Questions" }).click();
  await expect(page.getByRole("heading", { name: /How do you rate the network/ })).toBeVisible();
  await page.getByRole("button", { name: "Show table" }).first().click();
  await expect(page.getByRole("cell", { name: "Good" })).toBeVisible();
  await shot(page, "questions");

  await page.getByRole("tab", { name: "Cross-tab" }).click();
  await expect(page.getByRole("heading", { name: /× Region/ })).toBeVisible();
  await expect(page.getByRole("cell", { name: "Total" }).first()).toBeVisible();
  await shot(page, "crosstab");

  // Report builder.
  await page.goto(`/reports/new?surveyId=${id}`);
  await page.getByLabel("Report title").fill("E2E Network Report – November 2026");
  await page.getByRole("button", { name: "Comment" }).nth(1).click(); // Summary section
  await page.getByLabel(/Comment for Summary/).fill("**Good** results.\n- More 4G in Sool");
  await expect(page.locator("[data-report-ready]")).toContainText("More 4G in Sool");
  await page.getByRole("button", { name: "Save" }).click();
  await expect(page).toHaveURL(/\/reports\/[a-z0-9]+$/);
  await shot(page, "builder");

  const download = page.waitForEvent("download", { timeout: 120_000 });
  await page.getByRole("button", { name: "Download PDF" }).click();
  await expect(page.getByText("Preparing your PDF…")).toBeVisible();
  const file = await download;
  expect(file.suggestedFilename()).toBe("E2E Network Report – November 2026.pdf");
  const path = await file.path();
  const { readFileSync } = await import("node:fs");
  const pdf = readFileSync(path!);
  expect(pdf.subarray(0, 5).toString()).toBe("%PDF-");
  expect(pdf.length).toBeGreaterThan(20_000);

  // Weekly schedule, run now, file in history.
  await page.getByRole("button", { name: "Schedule" }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByPlaceholder("Search users").fill("E2E Viewer");
  await dialog.getByRole("checkbox", { name: "E2E Viewer" }).click();
  await expect(dialog.getByText("1 selected")).toBeVisible();
  await dialog.getByRole("checkbox", { name: "Excel" }).click();
  await expect(dialog.getByRole("checkbox", { name: "Excel" })).toBeChecked();
  await dialog.getByRole("button", { name: "Save" }).click();
  await expect(page.getByText("Report scheduled")).toBeVisible();

  await page.goto("/reports?tab=schedules");
  await page.getByRole("button", { name: /Actions for E2E Network Report/ }).first().click();
  await page.getByRole("menuitem", { name: "Run now" }).click();
  await expect(page.getByText("Report generated. See Report history.")).toBeVisible({ timeout: 120_000 });
  await page.getByRole("tab", { name: "Report history" }).click();
  await expect(page.getByRole("row", { name: /E2E Network Report.*Schedule.*Ready/ }).first()).toBeVisible();
  await shot(page, "history");
});

test("Reports dropdown: primary analysis with filters and tables; survey report with a date range, charts and tables", async ({ page }) => {
  test.setTimeout(120_000);
  await loginAndWait(page, ROLE_USERS.Admin);
  const id = await surveyWithResponses(page.request);
  const title = (await (await page.request.get(`/api/surveys/${id}`)).json()).data.title as string;

  // The sidebar entry is a dropdown with the three reports.
  await page.getByRole("button", { name: "Reports" }).click();
  await expect(page.getByRole("link", { name: "Saved reports" })).toBeVisible();
  await page.getByRole("link", { name: "Primary analysis" }).click();
  await expect(page.getByRole("heading", { name: "Primary analysis report" })).toBeVisible();
  await expect(page.getByRole("paragraph").filter({ hasText: /^Collected$/ })).toBeVisible();
  await page.getByRole("combobox", { name: "Survey" }).click();
  await page.getByRole("option", { name: new RegExp(title) }).click();
  await expect(page).toHaveURL(/surveyId=/);
  const regions = page.getByRole("table").filter({ has: page.getByRole("columnheader", { name: "Region" }) });
  await expect(regions.getByRole("row", { name: "Maroodijeex 3 75%" })).toBeVisible();
  await expect(regions.getByRole("row", { name: "Togdheer 1 25%" })).toBeVisible();
  await shot(page, "primary-analysis");

  await page.getByRole("link", { name: "Survey report" }).click();
  await expect(page.getByRole("heading", { name: "Survey report" })).toBeVisible();
  await page.getByRole("combobox", { name: "Survey" }).click();
  await page.getByRole("option", { name: new RegExp(title) }).click();
  await page.getByRole("combobox", { name: "Date range" }).click();
  await page.getByRole("option", { name: "Last 7 days" }).click();
  await expect(page).toHaveURL(/range=last7/);
  await expect(page.getByText("Period: Last 7 days")).toBeVisible();
  await expect(page.getByRole("heading", { name: /How do you rate the network/ })).toBeVisible();
  await expect(page.getByRole("cell", { name: "Good" }).first()).toBeVisible();
  await shot(page, "survey-report");

  await page.getByRole("link", { name: "Response report" }).click();
  await expect(page.getByRole("heading", { name: "Response report" })).toBeVisible();
  await page.getByRole("combobox", { name: "Survey" }).click();
  await page.getByRole("option", { name: new RegExp(title) }).click();
  await expect(page).toHaveURL(/surveyId=/);
  await expect(page.getByRole("button", { name: "Export Excel" })).toBeVisible();
  const status = page.getByRole("table").filter({ has: page.getByRole("columnheader", { name: "Status" }) }).first();
  await expect(status.getByRole("row", { name: "Completed 4 4 100%" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "By time of day" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Latest responses" })).toBeVisible();
  // Google Forms–style summary: a card per question with "N responses", a pie and "Copy chart".
  const card = page.locator("article").filter({ has: page.getByRole("heading", { name: "How do you rate the network?" }) });
  await expect(card.getByText("4 responses")).toBeVisible();
  await expect(card.getByRole("button", { name: "Copy chart" })).toBeVisible();
  await expect(card.locator(".recharts-pie")).toBeVisible();
  await card.screenshot({ path: `${shots ?? "test-results"}/p4-response-summary-card.png` });
  await shot(page, "response-report");
  await page.getByRole("link", { name: "Open these responses in Responses" }).click();
  await expect(page).toHaveURL(/\/responses\?.*surveyId=/);
});
