import ExcelJS from "exceljs";
import { describe, expect, it } from "vitest";
import * as listRoute from "@/app/api/responses/route";
import * as oneRoute from "@/app/api/responses/[id]/route";
import { GET as summary } from "@/app/api/responses/summary/route";
import { GET as exportRoute } from "@/app/api/responses/export/route";
import { GET as dqList } from "@/app/api/data-quality/route";
import { GET as dqSummary } from "@/app/api/data-quality/summary/route";
import { POST as bulkReview } from "@/app/api/data-quality/review/route";
import { POST as review } from "@/app/api/responses/[id]/review/route";
import { db } from "@/server/db";
import { startResponse, submitPage, type PageStep } from "@/server/services/response-recorder";
import { actAs, call, downloadOf, lastLog, makeUser } from "../helpers";
import { liveSurvey } from "../live-survey";

const values = { q_network: "opt_good", q_services: ["opt_zaad", "opt_data"], q_comment: "Aad u fiican", q_age: 30, q_rating: 4, q_nps: 9, q_again: "yes" };

async function respond(surveyId: string, extra: { phone?: string; regionId?: string; poor?: boolean } = {}) {
  const step = (await startResponse({
    surveyId,
    channel: "WEB",
    respondent: { phone: extra.phone, regionId: extra.regionId },
    device: { deviceId: `d${Math.random().toString(36).slice(2, 12)}` },
  })) as PageStep;
  const v = extra.poor ? { q_network: "opt_poor", q_rating: 1, q_nps: 2, q_again: "no" } : values;
  const keys = step.definition.questions.map((q) => q.key);
  await submitPage(step.responseId, step.startKey, Object.fromEntries(keys.map((k) => [k, v[k as keyof typeof v]])));
  return step.responseId;
}

describe("responses API", () => {
  it("lists with filters and search; masks phones for people who can't export", async () => {
    const surveyId = await liveSurvey({ settings: { allowMultipleAnswers: true } });
    const a = await respond(surveyId, { phone: "+252634000123" });
    await respond(surveyId, { poor: true });
    const res = await call(listRoute.GET, { url: `/api/responses?surveyId=${surveyId}` });
    expect(res.status).toBe(200);
    expect(res.body.meta.total).toBe(2);
    const row = res.body.data.find((r: { id: string }) => r.id === a);
    expect(row).toMatchObject({ status: "COMPLETED", phone: "+252634000123", ref: expect.stringMatching(/^R-\d{6}$/) });

    const byRef = await call(listRoute.GET, { url: `/api/responses?surveyId=${surveyId}&search=${row.ref}` });
    expect(byRef.body.data.map((r: { id: string }) => r.id)).toEqual([a]);
    // Phones are encrypted: a full number in any format, or the last 4 digits.
    const byPhone = await call(listRoute.GET, { url: `/api/responses?surveyId=${surveyId}&search=${encodeURIComponent("063 4000 123")}` });
    expect(byPhone.body.meta.total).toBe(1);
    const byLast4 = await call(listRoute.GET, { url: `/api/responses?surveyId=${surveyId}&search=0123` });
    expect(byLast4.body.data.map((r: { id: string }) => r.id)).toContain(a);

    await actAs(await makeUser("Viewer"));
    const masked = await call(listRoute.GET, { url: `/api/responses?surveyId=${surveyId}&search=0634000123` });
    expect(masked.body.data[0].phone).toBe("+252 63 ••• 0123");
  });

  it("shows a response with its answers as text", async () => {
    const surveyId = await liveSurvey();
    const id = await respond(surveyId);
    const res = await call(oneRoute.GET, { params: { id } });
    expect(res.status).toBe(200);
    const services = res.body.data.answers.find((a: { key: string }) => a.key === "q_services");
    expect(services.status).toBe("ANSWERED");
    expect(typeof services.display).toBe("string");
    expect(res.body.data.answers.find((a: { key: string }) => a.key === "q_rating").display).toBe("4 / 5");
  });

  it("marking as test and deleting take the response out of the counts", async () => {
    const surveyId = await liveSurvey({ settings: { allowMultipleAnswers: true } });
    const a = await respond(surveyId);
    const b = await respond(surveyId);
    const count = async () => (await db.survey.findUniqueOrThrow({ where: { id: surveyId } })).completedCount;
    expect(await count()).toBe(2);

    const t = await call(oneRoute.PATCH, { method: "PATCH", params: { id: a }, body: { isTest: true, notes: "Staff test" } });
    expect(t.body.data).toMatchObject({ isTest: true, notes: "Staff test" });
    expect(await count()).toBe(1);
    expect((await lastLog({ subjectId: a }))?.action).toBe("marked_test");

    await actAs(await makeUser("Admin")); // Survey Managers can't delete responses
    expect((await call(oneRoute.DELETE, { method: "DELETE", params: { id: b } })).status).toBe(204);
    expect(await count()).toBe(0);
    expect((await call(oneRoute.GET, { params: { id: b } })).status).toBe(404);
    expect((await call(listRoute.GET, { url: `/api/responses?surveyId=${surveyId}` })).body.meta.total).toBe(0);
    expect((await call(listRoute.GET, { url: `/api/responses?surveyId=${surveyId}&includeTest=1` })).body.meta.total).toBe(1);
  });

  it("summary counts started, completed and per day", async () => {
    const surveyId = await liveSurvey({ settings: { allowMultipleAnswers: true } });
    await respond(surveyId);
    await startResponse({ surveyId, channel: "WEB", respondent: {} });
    const res = await call(summary, { url: `/api/responses/summary?surveyId=${surveyId}` });
    expect(res.body.data).toMatchObject({ started: 2, completed: 1, inProgress: 1, completionRate: 50 });
    expect(res.body.data.perDay).toHaveLength(30);
    expect(res.body.data.perDay.at(-1).count).toBe(1);
  });

  it("exports Excel with only the answers: one sheet, the questions as a highlighted header row", async () => {
    const surveyId = await liveSurvey({ settings: { allowMultipleAnswers: true } });
    await respond(surveyId, { phone: "+252634000123" });
    await respond(surveyId, { poor: true });
    const link = await call(exportRoute, { url: `/api/responses/export?surveyId=${surveyId}&format=xlsx&labels=values` }); // Excel shows the answers as written even when values are asked for
    expect(link.status).toBe(200);
    expect(link.headers.get("x-total-count")).toBe("2");
    const res = await downloadOf(link);
    expect(res.status).toBe(200);
    // The link works once (Phase 7 §9.2).
    await expect(downloadOf(link)).resolves.toMatchObject({ status: 404 });
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load(res.buffer as unknown as ExcelJS.Buffer);
    expect(wb.worksheets.map((w) => w.name)).toEqual(["Form responses 1"]);
    expect(wb.subject).toMatch(/^Exported by /); // the watermark stays in the file properties
    const sheet = wb.getWorksheet("Form responses 1")!;
    const header = (sheet.getRow(1).values as string[]).slice(1);
    expect(header).toEqual([
      "Timestamp",
      "How do you rate the network?",
      "Which services do you use?",
      "Any comment?",
      "Your age?",
      "Rate the service",
      "Would you recommend us?",
      "Would you use it again?",
    ]);
    const fill = sheet.getRow(1).getCell(1).fill as ExcelJS.FillPattern;
    expect(fill.fgColor?.argb).toBe("FF1D428A");
    expect(sheet.getRow(1).getCell(1).font?.bold).toBe(true);
    expect(sheet.rowCount).toBe(3);
    // Like a Google Forms response sheet: when they answered (local time, dd/mm/yyyy hh:mm:ss), then the answers.
    expect(sheet.getRow(2).getCell(1).value).toBeInstanceOf(Date);
    expect(sheet.getColumn(1).numFmt ?? sheet.getRow(2).getCell(1).numFmt).toBe("dd/mm/yyyy hh:mm:ss");
    expect((sheet.getRow(2).values as unknown[]).slice(2)).toEqual(["Good", "ZAAD; Data", "Aad u fiican", 30, 4, 9, "Yes"]);
    expect((sheet.getRow(3).getCell(2).fill as ExcelJS.FillPattern).fgColor?.argb).toBe("FFEEF3FB"); // banded rows
    // The second respondent's poor answer skips to the rating: questions not shown stay empty.
    expect((sheet.getRow(3).values as unknown[]).slice(2)).toEqual(["Poor", undefined, undefined, undefined, 1, 2, "No"]);
    expect((await lastLog({ module: "responses", action: "exported" }))?.description).toMatch(/Exported 2 responses/);

    const csv = await downloadOf(await call(exportRoute, { url: `/api/responses/export?surveyId=${surveyId}&format=csv&labels=en` }));
    const bytes = new Uint8Array(csv.buffer);
    expect([...bytes.slice(0, 3)]).toEqual([0xef, 0xbb, 0xbf]); // UTF-8 BOM for Excel
    const text = new TextDecoder().decode(bytes);
    expect(text.split("\n")[0]).toMatch(/^\uFEFF?# Exported by /); // watermark line
    expect(text.split("\n")[1]).toContain("q_network");

    const noSurvey = await call(exportRoute, { url: "/api/responses/export" });
    expect(noSurvey.status).toBe(422);
  });

  it("data quality: rejecting lowers the quota, approving puts it back; bulk max 100", async () => {
    const region = await db.region.findFirstOrThrow({ where: { code: "MJ" } });
    const surveyId = await liveSurvey({
      settings: { allowMultipleAnswers: true, minCompletionSeconds: 600, regionTarget: "SELECTED", regionIds: [region.id], quotas: [{ regionId: region.id, target: 10 }] },
    });
    const id = await respond(surveyId, { regionId: region.id });
    const quota = async () => (await db.surveyQuota.findFirstOrThrow({ where: { surveyId } })).achieved;
    expect(await quota()).toBe(1);

    const flagged = await call(dqList, { url: `/api/data-quality?surveyId=${surveyId}` });
    expect(flagged.body).toMatchObject({ meta: { total: 1 } });
    expect(flagged.body.data.map((r: { id: string }) => r.id)).toEqual([id]);
    const s = await call(dqSummary, { url: `/api/data-quality/summary?surveyId=${surveyId}` });
    expect(s.body.data).toMatchObject({ flagged: 1, byFlag: [{ code: "TOO_FAST", count: 1 }] });

    const rejected = await call(review, { method: "POST", params: { id }, body: { decision: "reject", reason: "Too fast" } });
    expect(rejected.body.data).toMatchObject({ qualityStatus: "REJECTED", rejectReason: "Too fast" });
    expect(await quota()).toBe(0);
    expect((await lastLog({ subjectId: id }))?.description).toMatch(/Rejected response .*: Too fast/);

    await call(bulkReview, { method: "POST", body: { ids: [id], decision: "approve" } });
    expect(await quota()).toBe(1);
    expect((await db.response.findUniqueOrThrow({ where: { id } })).qualityStatus).toBe("APPROVED");

    const tooMany = await call(bulkReview, { method: "POST", body: { ids: Array.from({ length: 101 }, (_, i) => `x${i}`), decision: "approve" } });
    expect(tooMany.status).toBe(422);

    await actAs(await makeUser("Viewer"));
    expect((await call(review, { method: "POST", params: { id }, body: { decision: "reject" } })).status).toBe(403);
  });
});
