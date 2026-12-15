import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it } from "vitest";
import { POST as start } from "@/app/api/public/s/[token]/start/route";
import { POST as answer } from "@/app/api/public/s/[token]/answer/route";
import { POST as upload } from "@/app/api/public/s/[token]/files/route";
import { GET as download } from "@/app/api/responses/[id]/files/[fileId]/route";
import { GET as getResponse } from "@/app/api/responses/[id]/route";
import { db } from "@/server/db";
import { gridCell } from "@/shared/survey-engine";
import { actAs, call, makeUser, resetRateLimits } from "../helpers";
import { liveSurvey } from "../live-survey";
import { opt, q } from "../unit/survey-engine/fixtures";

const QUESTIONS = [
  q("q_grid", "CHOICE_GRID", "Qiimee", "Rate", {
    options: [opt("col_good", "Fiican", "Good"), opt("col_poor", "Liita", "Poor")],
    rows: [opt("row_speed", "Xawaare", "Speed"), opt("row_price", "Qiime", "Price")],
  }),
  q("q_day", "DATE", "Maalinta", "Day"),
  q("q_scale", "LINEAR_SCALE", "Cabbir", "Scale", { minValue: 0, maxValue: 10 }),
  q("q_photo", "FILE_UPLOAD", "Sawir", "Photo", { maxSelections: 1, isRequired: false }),
];

// A 1×1 PNG.
const PNG = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==", "base64");

function browser() {
  const jar = new Map<string, string>();
  const ip = `10.9.${Math.floor(Math.random() * 250)}.${Math.floor(Math.random() * 250)}`;
  const headers = () => ({ cookie: [...jar].map(([k, v]) => `${k}=${v}`).join("; "), "x-forwarded-for": ip });
  const keep = (res: { headers: Headers }) => {
    for (const c of res.headers.getSetCookie()) {
      const [k, v] = c.split(";")[0].split("=");
      if (v) jar.set(k, v);
    }
  };
  return {
    async json(handler: unknown, token: string, body: unknown) {
      const res = await call(handler, { method: "POST", url: `/api/public/s/${token}`, body, params: { token }, headers: headers() });
      keep(res);
      return res;
    },
    async file(token: string, questionKey: string, bytes: Buffer, name: string) {
      const form = new FormData();
      form.set("questionKey", questionKey);
      form.set("file", new File([new Uint8Array(bytes)], name));
      const req = new NextRequest(new URL(`/api/public/s/${token}/files`, "http://localhost"), { method: "POST", headers: headers(), body: form });
      const res = await upload(req, { params: Promise.resolve({ token }) });
      return { status: res.status, body: await res.json() };
    },
  };
}

describe("new question types (grid, date, linear scale, file upload)", () => {
  beforeEach(() => resetRateLimits());

  it("records a full web response, with selections per grid row and a private file", async () => {
    const surveyId = await liveSurvey({ questions: QUESTIONS });
    const { token } = await db.shareLink.findFirstOrThrow({ where: { surveyId, source: "DEFAULT" } });
    const b = browser();
    const s = await b.json(start, token, {});
    expect(s.status).toBe(200);

    const bad = await b.file(token, "q_photo", Buffer.from("MZ not an image"), "x.exe");
    expect(bad.status).toBe(422);
    const notFileQuestion = await b.file(token, "q_day", PNG, "a.png");
    expect(notFileQuestion.status).toBe(404);
    const up = await b.file(token, "q_photo", PNG, "shop front.png");
    expect(up.status).toBe(201);
    const fileId = up.body.data.id as string;

    const incomplete = await b.json(answer, token, {
      startKey: s.body.data.startKey,
      values: { q_grid: [gridCell("row_speed", "col_good")], q_day: "2026-12-01", q_scale: 7, q_photo: [fileId] },
    });
    expect(incomplete.status).toBe(422);

    const done = await b.json(answer, token, {
      startKey: s.body.data.startKey,
      values: { q_grid: [gridCell("row_speed", "col_good"), gridCell("row_price", "col_poor")], q_day: "2026-12-01", q_scale: 7, q_photo: [fileId] },
    });
    expect(done.status).toBe(200);
    expect(done.body.data.type).toBe("end");

    const responseId = s.body.data.responseId as string;
    const selections = await db.answerSelection.findMany({ where: { responseId, questionKey: "q_grid" }, orderBy: { rowKey: "asc" } });
    expect(selections.map((x) => [x.rowKey, x.optionKey])).toEqual([
      ["row_price", "col_poor"],
      ["row_speed", "col_good"],
    ]);
    const scale = await db.answer.findFirstOrThrow({ where: { responseId, questionKey: "q_scale" } });
    expect(Number(scale.valueNumber)).toBe(7);
    expect(await db.responseFile.findUniqueOrThrow({ where: { id: fileId } })).toMatchObject({ responseId, mimeType: "image/png" });

    await actAs(await makeUser("Survey Manager"));
    const detail = await call(getResponse, { params: { id: responseId } });
    const photo = detail.body.data.answers.find((a: { key: string }) => a.key === "q_photo");
    expect(photo.files).toEqual([expect.objectContaining({ id: fileId, name: "shop front.png" })]);
    const file = await download(new NextRequest(new URL(`/api/responses/${responseId}/files/${fileId}`, "http://localhost")), {
      params: Promise.resolve({ id: responseId, fileId }),
    });
    expect(file.status).toBe(200);
    expect(file.headers.get("x-content-type-options")).toBe("nosniff");
    expect(Buffer.from(await file.arrayBuffer()).equals(PNG)).toBe(true);
  });

  it("another response's file id is refused", async () => {
    const surveyId = await liveSurvey({ questions: QUESTIONS });
    const { token } = await db.shareLink.findFirstOrThrow({ where: { surveyId, source: "DEFAULT" } });
    const a = browser();
    await a.json(start, token, {});
    const theirs = (await a.file(token, "q_photo", PNG, "a.png")).body.data.id as string;

    const b = browser();
    const s = await b.json(start, token, {});
    const res = await b.json(answer, token, {
      startKey: s.body.data.startKey,
      values: { q_grid: [gridCell("row_speed", "col_good"), gridCell("row_price", "col_poor")], q_day: "2026-12-01", q_scale: 7, q_photo: [theirs] },
    });
    expect(res.status).toBe(422);
  });
});
