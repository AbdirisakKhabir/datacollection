import { expect, test, type APIRequestContext, type Page } from "@playwright/test";
import { sampleSurvey } from "../unit/survey-engine/fixtures";
import { E2E_PASSWORD, loginAndWait, ROLE_USERS } from "./fixtures";

const shots = process.env.SHOT_DIR;
const shot = async (page: Page, name: string) => {
  if (shots) await page.screenshot({ path: `${shots}/${name}.png`, fullPage: true });
};

/** A published web survey on three pages; returns its id and public URL. */
async function publishedSurvey(request: APIRequestContext, settings: Record<string, unknown> = {}) {
  const created = await request.post("/api/surveys", {
    data: { title: `E2E web ${Date.now()}`, categoryId: "cat_network_quality", channels: ["WEB"] },
  });
  const id = (await created.json()).data.id as string;
  const draft = (await (await request.get(`/api/surveys/${id}/draft`)).json()).data;
  const def = sampleSurvey();
  def.questions[3].newPage = true; // q_age
  def.questions[5].newPage = true; // q_nps
  await request.put(`/api/surveys/${id}/draft`, { data: { revision: draft.revision, texts: def.texts, questions: def.questions } });
  if (Object.keys(settings).length) {
    const s = (await (await request.get(`/api/surveys/${id}`)).json()).data;
    const res = await request.patch(`/api/surveys/${id}/settings`, {
      data: {
        channels: s.channels, startAt: null, endAt: null,
        regionTarget: "ALL", regionIds: [], quotas: [], responseLimit: null, minCompletionSeconds: null, allowMultipleAnswers: false,
        ...settings,
      },
    });
    expect(res.status()).toBe(200);
  }
  expect((await request.post(`/api/surveys/${id}/publish`, { data: {} })).status()).toBe(200);
  const links = (await (await request.get(`/api/surveys/${id}/share-links`)).json()).data;
  return { id, url: links[0].url as string };
}

test("a respondent answers on a phone, leaves, resumes and finishes; staff see and export it", async ({ page, browser }) => {
  test.setTimeout(120_000);
  await loginAndWait(page, ROLE_USERS["Survey Manager"]);
  const { id, url } = await publishedSurvey(page.request, { askRegion: "OPTIONAL" });

  // The share page shows the link and its QR code.
  await page.goto(`/surveys/${id}/share`);
  await expect(page.getByText(url, { exact: true })).toBeVisible();
  await expect(page.getByRole("img", { name: /QR code/ }).first()).toBeVisible();
  await shot(page, "share");

  // A respondent on a phone, not signed in.
  const phone = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  const r = await phone.newPage();
  await r.goto(url);
  await expect(r.getByRole("heading", { level: 1 })).toContainText("E2E web");
  await expect(r.getByRole("button", { name: "Start" })).toBeVisible();
  await shot(r, "public-start");
  await r.getByRole("button", { name: "Start" }).click();

  // Page 1: required checks happen before anything is sent.
  await r.getByRole("button", { name: "Next" }).click();
  await expect(r.getByText("Please answer this question.").first()).toBeVisible();
  await r.getByRole("radio", { name: "Good" }).click();
  await r.getByRole("checkbox", { name: "ZAAD" }).click();
  await shot(r, "public-page1");
  await r.getByRole("button", { name: "Next" }).click();

  // Page 2, then leave.
  await expect(r.getByText("Page 2 of about 3")).toBeVisible();
  await r.getByPlaceholder("Your answer").fill("34");
  await r.close();

  // Coming back: offered to continue where they stopped.
  const again = await phone.newPage();
  await again.goto(url);
  await expect(again.getByText("Welcome back. Continue where you stopped?")).toBeVisible();
  await again.getByRole("button", { name: "Continue" }).click();
  await expect(again.getByText("Page 2 of about 3")).toBeVisible();
  await again.getByPlaceholder("Your answer").fill("34");
  await again.getByRole("button", { name: "4", exact: true }).click();
  await again.getByRole("button", { name: "Next" }).click();
  await expect(again.getByText("Page 3 of about 3")).toBeVisible();
  await again.getByRole("radio", { name: "9", exact: true }).click();
  await again.getByRole("radio", { name: "Yes" }).click();
  await again.getByRole("button", { name: "Submit" }).click();
  await expect(again.getByText("Thank you!")).toBeVisible();
  await shot(again, "public-thanks");

  // Opening the link again on the same phone: already done.
  await again.goto(url);
  await again.getByRole("button", { name: "Start" }).click();
  await expect(again.getByText(/already completed/i)).toBeVisible();
  await phone.close();

  // Staff: the response is listed and exports with one column per question.
  await page.goto(`/surveys/${id}/responses`);
  await expect(page.getByText("1 response")).toBeVisible();
  await expect(page.locator(".apexcharts-canvas")).toBeVisible(); // per-day chart
  await shot(page, "survey-responses");
  // Phase 7: exports need a fresh password confirmation and return a one-time link.
  const origin = { origin: new URL(page.url()).origin };
  expect((await page.request.get(`/api/responses/export?surveyId=${id}&format=csv`)).status()).toBe(403);
  expect((await page.request.post("/api/auth/step-up", { data: { password: E2E_PASSWORD }, headers: origin })).status()).toBe(200);
  const link = await page.request.get(`/api/responses/export?surveyId=${id}&format=csv`);
  expect(link.status()).toBe(200);
  const exported = await page.request.get((await link.json()).data.downloadUrl);
  expect(exported.status()).toBe(200);
  const lines = (await exported.text()).replace(/^﻿/, "").split("\n");
  expect(lines[0]).toMatch(/^# Exported by /);
  const header = lines[1];
  expect(header).toContain("q_network,q_services,q_services__opt_zaad,q_services__opt_data,q_services__opt_voice,q_comment,q_age");

  await page.goto(`/surveys/${id}/settings`);
  await expect(page.getByText("Web survey")).toBeVisible();
  await shot(page, "settings");
});

test("rejecting a flagged response on Data Quality lowers the quota", async ({ page, browser }) => {
  test.setTimeout(120_000);
  // Admin, not Survey Manager: the login limit is per email, and other specs just used that one.
  await loginAndWait(page, ROLE_USERS.Admin);
  const regions = (await (await page.request.get("/api/regions")).json()).data as { id: string; code: string }[];
  const mj = regions.find((x) => x.code === "MJ")!;
  const { id, url } = await publishedSurvey(page.request, {
    askRegion: "REQUIRED",
    minCompletionSeconds: 3600, // everyone is "too fast"
    regionTarget: "SELECTED",
    regionIds: [mj.id],
    quotas: [{ regionId: mj.id, target: 5 }],
  });

  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const r = await ctx.newPage();
  await r.goto(url);
  await r.getByLabel(/Region/).selectOption(mj.id);
  await r.getByRole("button", { name: "Start" }).click();
  await r.getByRole("radio", { name: "Poor" }).click(); // Poor jumps nowhere here: answer all pages
  await r.getByRole("checkbox", { name: "ZAAD" }).click();
  await r.getByRole("button", { name: "Next" }).click();
  await expect(r.getByText("Page 2 of about 3")).toBeVisible();
  await r.getByPlaceholder("Your answer").fill("30");
  await r.getByRole("button", { name: "2", exact: true }).click();
  await r.getByRole("button", { name: "Next" }).click();
  await expect(r.getByText("Page 3 of about 3")).toBeVisible();
  await r.getByRole("radio", { name: "3", exact: true }).click();
  await r.getByRole("radio", { name: "Yes" }).click();
  await r.getByRole("button", { name: "Submit" }).click();
  await expect(r.getByText("Thank you!")).toBeVisible();
  await ctx.close();

  const quota = async () => (await (await page.request.get(`/api/surveys/${id}`)).json()).data.quotas[0].achieved as number;
  expect(await quota()).toBe(1);

  await page.goto(`/data-quality?surveyId=${id}`);
  await page.getByRole("button", { name: /^R-\d{6}/ }).click();
  const panel = page.getByRole("dialog");
  await expect(panel.getByText("Too fast")).toBeVisible();
  await shot(page, "data-quality");
  await panel.getByLabel("Reason").fill("Answered in seconds");
  await panel.getByRole("button", { name: "Reject" }).click();
  await expect(page.getByText(/R-\d{6} rejected/)).toBeVisible();
  expect(await quota()).toBe(0);
});
