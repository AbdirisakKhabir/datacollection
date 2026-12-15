import { customAlphabet } from "nanoid";
import { NextRequest } from "next/server";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import * as regionsRoute from "@/app/api/regions/route";
import * as regionRoute from "@/app/api/regions/[id]/route";
import * as mapRoute from "@/app/api/regions/map/route";
import { POST as reorder } from "@/app/api/regions/reorder/route";
import { db } from "@/server/db";
import { listDistricts, listRegions, regionTree } from "@/server/services/regions";
import { actAs, call, lastLog, makeUser } from "../helpers";

process.env.STORAGE_DIR = `${process.cwd()}/storage/test-reports`;
const code = customAlphabet("ABCDEFGHJKLMNPQRSTUVWXYZ", 6);
const created: string[] = [];

async function add(body: Record<string, unknown>) {
  const res = await call(regionsRoute.POST, { method: "POST", body });
  if (res.status === 201) created.push(res.body.data.id);
  return res;
}

beforeAll(async () => {
  await actAs(await makeUser("Super Admin"));
});

afterAll(async () => {
  // Districts first (they point at their region).
  await db.region.deleteMany({ where: { id: { in: created }, type: "DISTRICT" } });
  await db.userRegion.deleteMany({ where: { regionId: { in: created } } });
  await db.region.deleteMany({ where: { id: { in: created } } });
  await db.setting.deleteMany({ where: { key: "regions.mapFile" } });
});

describe("regions and districts", () => {
  it("adds regions and districts with unique capital-letter codes", async () => {
    const c = code();
    const r = await add({ name: "Test Region", code: c.toLowerCase(), type: "REGION" });
    expect(r.status).toBe(201);
    expect(r.body.data.code).toBe(c);
    expect((await add({ name: "Dup", code: c, type: "REGION" })).status).toBe(422);
    expect((await add({ name: "Bad", code: "a-1", type: "REGION" })).status).toBe(422);
    expect((await add({ name: "No parent", code: code(), type: "DISTRICT" })).status).toBe(422);
    const d = await add({ name: "Gabiley Test", code: code(), type: "DISTRICT", parentId: r.body.data.id });
    expect(d.status).toBe(201);
    expect((await lastLog({ module: "regions", action: "created" }))?.description).toBe('Added district "Gabiley Test" to Test Region');
    expect((await listDistricts(r.body.data.id)).map((x) => x.name)).toEqual(["Gabiley Test"]);
    // Districts never appear in region dropdowns.
    expect((await listRegions()).some((x) => x.id === d.body.data.id)).toBe(false);
  });

  it("a region in use can't be deleted or change its code; deactivated ones leave the dropdowns but keep their data", async () => {
    const r = await add({ name: "Used Region", code: code(), type: "REGION" });
    const id = r.body.data.id;
    const user = await makeUser("Viewer");
    await db.user.update({ where: { id: user.id }, data: { regionScope: "SELECTED", regions: { create: [{ regionId: id }] } } });
    const del = await call(regionRoute.DELETE, { method: "DELETE", params: { id } });
    expect(del.status).toBe(409);
    expect(del.body.message).toBe("Used Region is used by 1 users. Deactivate it instead.");
    expect((await call(regionRoute.PATCH, { method: "PATCH", params: { id }, body: { code: code() } })).status).toBe(422);

    expect((await call(regionRoute.PATCH, { method: "PATCH", params: { id }, body: { isActive: false } })).status).toBe(200);
    expect((await lastLog({ module: "regions", action: "status_changed" }))?.description).toBe('Deactivated region "Used Region"');
    expect((await listRegions()).some((x) => x.id === id)).toBe(false);
    const node = (await regionTree()).find((x) => x.id === id)!;
    expect(node).toMatchObject({ isActive: false, inUse: true });
    expect(node.usage.users).toBe(1);
    // Inactive: not given to anyone new.
    const fresh = await call(regionsRoute.GET, { url: "/api/regions?includeInactive=1" });
    expect(fresh.body.data.some((x: { id: string }) => x.id === id)).toBe(true);
  });

  it("deletes an unused district and reorders districts within a region", async () => {
    const r = await add({ name: "Order Region", code: code(), type: "REGION" });
    const a = await add({ name: "District A", code: code(), type: "DISTRICT", parentId: r.body.data.id });
    const b = await add({ name: "District B", code: code(), type: "DISTRICT", parentId: r.body.data.id });
    expect((await call(reorder, { method: "POST", body: { ids: [b.body.data.id, a.body.data.id] } })).status).toBe(200);
    expect((await listDistricts(r.body.data.id)).map((x) => x.name)).toEqual(["District B", "District A"]);
    expect((await call(reorder, { method: "POST", body: { ids: [r.body.data.id, a.body.data.id] } })).status).toBe(422);
    expect((await call(regionRoute.DELETE, { method: "DELETE", params: { id: a.body.data.id } })).status).toBe(204);
  });

  it("checks an uploaded GeoJSON map against the region codes", async () => {
    const regions = await listRegions();
    const square = (x: number) => ({ type: "Polygon", coordinates: [[[x, 9], [x + 1, 9], [x + 1, 10], [x, 10], [x, 9]]] });
    const geo = {
      type: "FeatureCollection",
      features: [
        ...regions.slice(1).map((r, i) => ({ type: "Feature", properties: { code: r.code.toLowerCase() }, geometry: square(43 + i) })),
        { type: "Feature", properties: { code: "ZZZ" }, geometry: square(50) },
      ],
    };
    const upload = (text: string) => {
      const form = new FormData();
      form.append("file", new File([text], "regions.geojson", { type: "application/geo+json" }));
      return mapRoute.POST(new NextRequest("http://localhost/api/regions/map", { method: "POST", body: form }), { params: Promise.resolve({}) });
    };
    const res = await upload(JSON.stringify(geo));
    expect(res.status).toBe(200);
    const body = (await res.json()).data;
    expect(body.matched).toHaveLength(regions.length - 1);
    expect(body.missing).toEqual([regions[0].name]);
    expect(body.unknownCodes).toEqual(["ZZZ"]);
    expect((await lastLog({ module: "regions", action: "map_uploaded" }))?.description).toBe(`Uploaded the region map (${regions.length - 1} of ${regions.length} regions matched)`);
    const read = await call(mapRoute.GET);
    expect(read.body.data.features).toHaveLength(regions.length);

    expect((await upload("not json")).status).toBe(422);
    expect((await upload(JSON.stringify({ type: "FeatureCollection", features: [{ type: "Feature", properties: {}, geometry: square(1) }] }))).status).toBe(422);
    expect((await call(mapRoute.DELETE, { method: "DELETE" })).status).toBe(204);
    expect((await call(mapRoute.GET)).body.data).toBeNull();
  });

  it("needs the region permissions", async () => {
    await actAs(await makeUser("Viewer"));
    expect((await add({ name: "Nope", code: code(), type: "REGION" })).status).toBe(403);
    expect((await call(regionsRoute.GET)).status).toBe(200);
    await actAs(await makeUser("Super Admin"));
  });
});
