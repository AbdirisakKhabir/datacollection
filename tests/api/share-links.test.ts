import { describe, expect, it } from "vitest";
import * as listRoute from "@/app/api/surveys/[id]/share-links/route";
import * as linkRoute from "@/app/api/share-links/[id]/route";
import { GET as qr } from "@/app/api/share-links/[id]/qr/route";
import { db } from "@/server/db";
import { actAs, call, lastLog, makeUser } from "../helpers";
import { liveSurvey } from "../live-survey";

describe("share links API", () => {
  it("lists the default link first; creates, edits, switches off and deletes links with activity logs", async () => {
    const surveyId = await liveSurvey();
    const list = await call(listRoute.GET, { params: { id: surveyId } });
    expect(list.status).toBe(200);
    expect(list.body.data).toHaveLength(1);
    expect(list.body.data[0]).toMatchObject({ source: "DEFAULT", name: "Default link", status: "ACTIVE" });
    expect(list.body.data[0].url).toMatch(/\/s\/[A-Za-z0-9]{7}$/);

    const region = await db.region.findFirstOrThrow({ where: { code: "MJ" } });
    const created = await call(listRoute.POST, {
      method: "POST",
      params: { id: surveyId },
      body: { name: "WhatsApp groups", source: "WHATSAPP", presetRegionId: region.id, expiresAt: "" },
    });
    expect(created.status).toBe(201);
    const id = created.body.data.id;
    expect(created.body.data).toMatchObject({ presetRegion: { id: region.id }, expiresAt: null });
    expect((await lastLog({ subjectId: id }))?.module).toBe("distributions");

    const bad = await call(listRoute.POST, { method: "POST", params: { id: surveyId }, body: { name: "x", source: "DEFAULT" } });
    expect(bad.status).toBe(422);

    const off = await call(linkRoute.PATCH, { method: "PATCH", params: { id }, body: { isActive: false } });
    expect(off.body.data.status).toBe("OFF");
    expect((await lastLog({ subjectId: id }))?.description).toMatch(/switched off/i);

    const expired = await call(linkRoute.PATCH, { method: "PATCH", params: { id }, body: { isActive: true, expiresAt: new Date(Date.now() - 1000).toISOString() } });
    expect(expired.body.data.status).toBe("EXPIRED");

    expect((await call(linkRoute.DELETE, { method: "DELETE", params: { id: list.body.data[0].id } })).status).toBe(409);
    expect((await call(linkRoute.DELETE, { method: "DELETE", params: { id } })).status).toBe(204);
    expect(await db.shareLink.findUnique({ where: { id } })).toBeNull();
  });

  it("a link with responses can't be deleted", async () => {
    const surveyId = await liveSurvey();
    const created = await call(listRoute.POST, { method: "POST", params: { id: surveyId }, body: { name: "Facebook", source: "FACEBOOK" } });
    const survey = await db.survey.findUniqueOrThrow({ where: { id: surveyId } });
    await db.response.create({ data: { surveyId, versionId: survey.currentVersionId!, shareLinkId: created.body.data.id, language: "so", path: [] } });
    const res = await call(linkRoute.DELETE, { method: "DELETE", params: { id: created.body.data.id } });
    expect(res.status).toBe(409);
  });

  it("QR codes as PNG and SVG", async () => {
    const surveyId = await liveSurvey();
    const link = await db.shareLink.findFirstOrThrow({ where: { surveyId } });
    const png = await call(qr, { url: `/api/share-links/${link.id}/qr?format=png&size=256&download=1`, params: { id: link.id } });
    expect(png.status).toBe(200);
    expect(png.headers.get("content-type")).toBe("image/png");
    expect(png.headers.get("content-disposition")).toContain(`qr-${link.token}.png`);
    const svg = await call(qr, { url: `/api/share-links/${link.id}/qr?format=svg`, params: { id: link.id } });
    expect(svg.headers.get("content-type")).toBe("image/svg+xml");
    expect(svg.text).toContain("<svg");
  });

  it("needs distributions permissions and region scope", async () => {
    const surveyId = await liveSurvey();
    await actAs(await makeUser("Viewer"));
    const res = await call(listRoute.POST, { method: "POST", params: { id: surveyId }, body: { name: "Nope", source: "OTHER" } });
    expect(res.status).toBe(403);
  });
});
