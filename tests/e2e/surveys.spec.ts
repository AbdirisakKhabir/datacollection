import { expect, test, type APIRequestContext, type Page } from "@playwright/test";
import { sampleSurvey } from "../unit/survey-engine/fixtures";
import { loginAndWait, ROLE_USERS } from "./fixtures";

/** Creates a survey with the sample questions through the API (as the logged-in user). */
async function createSurvey(request: APIRequestContext, title: string, publish = false) {
  const created = await request.post("/api/surveys", {
    data: { title, categoryId: "cat_network_quality", channels: ["WEB", "SMS", "USSD"] },
  });
  expect(created.status()).toBe(201);
  const id = (await created.json()).data.id as string;
  const draft = (await (await request.get(`/api/surveys/${id}/draft`)).json()).data;
  const def = sampleSurvey();
  const saved = await request.put(`/api/surveys/${id}/draft`, { data: { revision: draft.revision, texts: def.texts, questions: def.questions } });
  expect(saved.status()).toBe(200);
  if (publish) expect((await request.post(`/api/surveys/${id}/publish`, { data: {} })).status()).toBe(200);
  return id;
}

async function pick(page: Page, label: string | RegExp, option: string | RegExp) {
  await page.getByRole("combobox", { name: label }).click();
  await page.getByRole("option", { name: option, exact: typeof option === "string" }).click();
}

async function waitSaved(page: Page) {
  await expect(page.getByText(/^Saved /)).toBeVisible({ timeout: 15_000 });
}

test("build a survey with every question type and logic, preview on USSD, publish", async ({ page }) => {
  test.setTimeout(180_000);
  await loginAndWait(page, ROLE_USERS["Survey Manager"]);
  await page.goto("/surveys/new");
  await page.getByLabel("Title").fill(`E2E builder ${Date.now()}`);
  await page.getByRole("checkbox", { name: /^USSD/ }).click();
  await page.getByRole("button", { name: "Create and open builder" }).click();
  await expect(page).toHaveURL(/\/builder$/);

  // Questions are written in the language the survey is asked in (here Somali).
  const types: [string, string, string[]?][] = [
    ["Multiple choice", "Shabakadda?", ["Fiican", "Liita"]],
    ["Checkboxes", "Adeegyada?", ["ZAAD", "Data"]],
    ["Short answer", "Faallo?"],
    ["Number", "Da'da?"],
    ["Rating", "Qiimee?"],
    ["NPS", "Ma kula talin lahayd?"],
    ["Yes / No", "Mar kale?"],
  ];

  // Google Forms–style: add a question, then pick its type on the card.
  for (const [type, so, options] of types) {
    await page.getByRole("button", { name: "Add a question" }).first().click();
    await pick(page, "Question type", type);
    await page.getByLabel("Question text").fill(so);
    for (const [i, label] of (options ?? []).entries()) await page.getByLabel(`Option ${i + 1}`).fill(label);
  }

  // Logic on Q1: if the answer is "Liita" go to Q3.
  await page.locator('[id^="question-"]').first().click();
  await page.getByRole("button", { name: "More options" }).click();
  await page.getByRole("menuitem", { name: "Skip logic" }).click();
  const settings = page.getByRole("dialog", { name: "Question 1 settings" });
  await settings.getByRole("button", { name: "Add rule" }).click();
  await pick(page, /^Value$/, "Liita");
  await page.keyboard.press("Escape");
  await expect(settings).toBeHidden();
  await expect(page.getByText(/If Q1 is Liita → Q3/)).toBeVisible();

  await waitSaved(page);

  // Preview on USSD following the rule.
  await page.getByRole("button", { name: "Preview" }).click();
  const dialog = page.getByRole("dialog", { name: "Preview and test" });
  await dialog.getByRole("tab", { name: "USSD" }).click();
  await expect(dialog.getByText("Shabakadda?")).toBeVisible();
  await dialog.getByLabel("Type a reply").fill("2");
  await dialog.getByRole("button", { name: "Send" }).click();
  await expect(dialog.getByText("Rule 1 matched on Q1 → Q3")).toBeVisible();
  await expect(dialog.getByText("Faallo?")).toBeVisible();
  await page.keyboard.press("Escape");

  // Publish.
  await page.getByRole("button", { name: "Publish", exact: true }).click();
  const publish = page.getByRole("dialog", { name: "Publish survey" });
  await publish.getByRole("button", { name: /^Publish( anyway)?$/ }).click();
  await expect(page.getByText("Survey published as version 1.")).toBeVisible();
  await expect(page.getByText("Live", { exact: true }).first()).toBeVisible();
});

test("edit a live survey, publish version 2 and compare versions", async ({ page }) => {
  test.setTimeout(120_000);
  await loginAndWait(page, ROLE_USERS["Survey Manager"]);
  const id = await createSurvey(page.request, `E2E versions ${Date.now()}`, true);

  await page.goto(`/surveys/${id}/builder`);
  await expect(page.getByText("You're viewing version 1 (published).")).toBeVisible();
  await page.getByRole("button", { name: "Edit survey" }).click();
  await expect(page.getByText(/This survey is live/)).toBeVisible();

  await page.locator("#question-q_network").click();
  await page.getByLabel("Question text").fill("Sidee tahay shabakadda hadda?");
  await waitSaved(page);

  await page.getByRole("button", { name: "Publish", exact: true }).click();
  const publish = page.getByRole("dialog", { name: "Publish survey" });
  await publish.getByLabel(/What changed in this version/).fill("Reworded Q1");
  await publish.getByRole("button", { name: /^Publish( anyway)?$/ }).click();
  await expect(page.getByText("Survey published as version 2.")).toBeVisible();

  await page.goto(`/surveys/${id}/versions`);
  await expect(page.getByRole("table").getByText("Superseded")).toBeVisible();
  await page.getByRole("button", { name: "Compare", exact: true }).click();
  await expect(page.getByText("Changed (1)")).toBeVisible();
  await expect(page.getByText("Sidee tahay shabakadda hadda?")).toBeVisible();
});

test("a Viewer sees the builder read-only and no Publish button", async ({ page, browser }) => {
  const manager = await browser.newPage();
  await loginAndWait(manager, ROLE_USERS["Survey Manager"]);
  const id = await createSurvey(manager.request, `E2E viewer ${Date.now()}`);
  await manager.close();

  await loginAndWait(page, ROLE_USERS.Viewer);
  await page.goto(`/surveys/${id}/builder`);
  await expect(page.getByText("You can view this survey but not change it.")).toBeVisible();
  await expect(page.getByRole("button", { name: "Publish", exact: true })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Add a question" })).toHaveCount(0);
  await page.locator("#question-q_network").click();
  await expect(page.getByLabel("Question text")).toHaveAttribute("readonly", "");
});
