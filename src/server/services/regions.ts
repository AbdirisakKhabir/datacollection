import { randomBytes } from "node:crypto";
import type { Prisma } from "@/generated/prisma/client";
import type { CurrentUser } from "../authorize";
import { db } from "../db";
import { ConflictError, NotFoundError, ValidationError } from "../errors";
import { msg } from "../messages";
import { getSetting, updateSettingRaw } from "../settings";
import { storage } from "../storage";
import { logActivity } from "./activity-log";

/**
 * Regions and districts (spec §3). Regions are used everywhere; districts
 * (type DISTRICT, parentId = their region) only by field assignments and
 * the field map. Inactive places can't be chosen for new things but stay on
 * old data. Codes can't change once something uses them.
 */

export const REGION_ORDER: Prisma.RegionOrderByWithRelationInput[] = [{ sortOrder: "asc" }, { name: "asc" }];

/** Active regions for dropdowns, in the admin's order. */
export function listRegions() {
  return db.region.findMany({
    where: { isActive: true, type: "REGION" },
    select: { id: true, name: true, code: true },
    orderBy: REGION_ORDER,
  });
}

/** Active districts (for field assignments), optionally of one region. */
export function listDistricts(regionId?: string) {
  return db.region.findMany({
    where: { isActive: true, type: "DISTRICT", ...(regionId ? { parentId: regionId } : {}) },
    select: { id: true, name: true, code: true, parentId: true },
    orderBy: REGION_ORDER,
  });
}

/** Everything for /api/regions with filters. */
export function findRegions(opts: { includeInactive?: boolean; type?: "REGION" | "DISTRICT" }) {
  return db.region.findMany({
    where: { ...(opts.includeInactive ? {} : { isActive: true }), ...(opts.type ? { type: opts.type } : {}) },
    select: { id: true, name: true, code: true, type: true, parentId: true, isActive: true, sortOrder: true },
    orderBy: REGION_ORDER,
  });
}

const usageSelect = {
  _count: {
    select: {
      users: true,
      surveys: true,
      quotas: true,
      shareLinks: true,
      responses: true,
      fieldAssignments: true,
      districtAssignments: true,
      children: true,
    },
  },
} satisfies Prisma.RegionSelect;

type Counts = Prisma.RegionGetPayload<{ select: typeof usageSelect }>["_count"];

function usage(c: Counts) {
  return {
    users: c.users,
    surveys: c.surveys + c.quotas + c.shareLinks,
    responses: c.responses,
    assignments: c.fieldAssignments + c.districtAssignments,
    districts: c.children,
  };
}

const inUse = (u: ReturnType<typeof usage>) => u.users + u.surveys + u.responses + u.assignments + u.districts > 0;

/** Regions with their districts and how much uses each (admin page). */
export async function regionTree() {
  const rows = await db.region.findMany({
    select: { id: true, name: true, code: true, type: true, parentId: true, isActive: true, sortOrder: true, updatedAt: true, ...usageSelect },
    orderBy: REGION_ORDER,
  });
  const items = rows.map(({ _count, ...r }) => ({ ...r, usage: usage(_count), inUse: inUse(usage(_count)) }));
  const regions = items.filter((r) => r.type === "REGION");
  return regions.map((r) => ({ ...r, districts: items.filter((d) => d.type === "DISTRICT" && d.parentId === r.id) }));
}

export type RegionTree = Awaited<ReturnType<typeof regionTree>>;

export interface RegionInput {
  name: string;
  code: string;
  type: "REGION" | "DISTRICT";
  parentId?: string | null;
}

async function find(id: string) {
  const r = await db.region.findUnique({ where: { id }, select: { id: true, name: true, code: true, type: true, parentId: true, isActive: true, sortOrder: true, parent: { select: { name: true } }, ...usageSelect } });
  if (!r) throw new NotFoundError(msg("api.regionNotFound"));
  return r;
}

async function checkCode(code: string, exceptId?: string) {
  const other = await db.region.findUnique({ where: { code }, select: { id: true } });
  if (other && other.id !== exceptId) throw new ValidationError({ code: [msg("api.regionCodeTaken")] });
}

export async function createRegion(actor: CurrentUser, input: RegionInput) {
  await checkCode(input.code);
  let parent: { id: string; name: string } | null = null;
  if (input.type === "DISTRICT") {
    parent = await db.region.findFirst({ where: { id: input.parentId ?? "", type: "REGION" }, select: { id: true, name: true } });
    if (!parent) throw new ValidationError({ parentId: [msg("api.regionParentRequired")] });
  }
  const last = await db.region.aggregate({ where: { type: input.type, parentId: parent?.id ?? null }, _max: { sortOrder: true } });
  return db.$transaction(async (tx) => {
    const r = await tx.region.create({
      data: { name: input.name, code: input.code, type: input.type, parentId: parent?.id ?? null, sortOrder: (last._max.sortOrder ?? 0) + 1 },
    });
    await logActivity(
      {
        action: "created",
        module: "regions",
        subject: { type: "Region", id: r.id, label: r.name },
        description: parent ? msg("activity.regions.district_created", { name: r.name, region: parent.name }) : msg("activity.regions.created", { name: r.name }),
        changes: { name: { old: null, new: r.name }, code: { old: null, new: r.code } },
      },
      { tx, actor },
    );
    return r;
  });
}

export async function updateRegion(actor: CurrentUser, id: string, input: { name?: string; code?: string; isActive?: boolean }) {
  const r = await find(id);
  const u = usage(r._count);
  if (input.code && input.code !== r.code) {
    // Exports and the map use the code: it stays once anything uses the place.
    if (inUse(u)) throw new ValidationError({ code: [msg("api.regionCodeLocked")] });
    await checkCode(input.code, id);
  }
  const data: Prisma.RegionUpdateInput = {};
  if (input.name !== undefined && input.name !== r.name) data.name = input.name;
  if (input.code !== undefined && input.code !== r.code) data.code = input.code;
  if (input.isActive !== undefined && input.isActive !== r.isActive) data.isActive = input.isActive;
  if (!Object.keys(data).length) return r;

  return db.$transaction(async (tx) => {
    const updated = await tx.region.update({ where: { id }, data });
    const kind = msg(r.type === "DISTRICT" ? "regions.kind.district" : "regions.kind.region");
    if (data.isActive !== undefined) {
      await logActivity(
        {
          action: "status_changed",
          module: "regions",
          subject: { type: "Region", id, label: updated.name },
          description: msg(updated.isActive ? "activity.regions.activated" : "activity.regions.deactivated", { kind, name: updated.name }),
          changes: { isActive: { old: r.isActive, new: updated.isActive } },
        },
        { tx, actor },
      );
    }
    if (data.name !== undefined || data.code !== undefined) {
      await logActivity(
        {
          action: "updated",
          module: "regions",
          subject: { type: "Region", id, label: updated.name },
          description: msg("activity.regions.updated", { kind, name: updated.name }),
          changes: {
            ...(data.name !== undefined ? { name: { old: r.name, new: updated.name } } : {}),
            ...(data.code !== undefined ? { code: { old: r.code, new: updated.code } } : {}),
          },
        },
        { tx, actor },
      );
    }
    return updated;
  });
}

/** New order of the given regions (or of one region's districts). */
export async function reorderRegions(actor: CurrentUser, ids: string[]) {
  const rows = await db.region.findMany({ where: { id: { in: ids } }, select: { id: true, type: true, parentId: true } });
  if (rows.length !== new Set(ids).size) throw new ValidationError({ ids: [msg("api.regionNotFound")] });
  const sameLevel = rows.every((r) => r.type === rows[0].type && r.parentId === rows[0].parentId);
  if (!sameLevel) throw new ValidationError({ ids: [msg("api.regionReorderLevel")] });
  await db.$transaction(async (tx) => {
    for (const [i, id] of ids.entries()) await tx.region.update({ where: { id }, data: { sortOrder: i + 1 } });
    await logActivity({ action: "reordered", module: "regions", subject: null, description: msg(rows[0].type === "DISTRICT" ? "activity.regions.reordered_districts" : "activity.regions.reordered") }, { tx, actor });
  });
}

export async function deleteRegion(actor: CurrentUser, id: string) {
  const r = await find(id);
  const u = usage(r._count);
  if (inUse(u)) {
    const parts = [
      u.users && msg("regions.usage.users", { count: u.users.toLocaleString("en") }),
      u.surveys && msg("regions.usage.surveys", { count: u.surveys.toLocaleString("en") }),
      u.responses && msg("regions.usage.responses", { count: u.responses.toLocaleString("en") }),
      u.assignments && msg("regions.usage.assignments", { count: u.assignments.toLocaleString("en") }),
      u.districts && msg("regions.usage.districts", { count: u.districts.toLocaleString("en") }),
    ].filter(Boolean) as string[];
    const list = parts.length > 1 ? `${parts.slice(0, -1).join(", ")} and ${parts.at(-1)}` : parts[0];
    throw new ConflictError(msg("api.regionInUse", { name: r.name, usage: list }));
  }
  await db.$transaction(async (tx) => {
    await tx.region.delete({ where: { id } });
    await logActivity(
      {
        action: "deleted",
        module: "regions",
        subject: { type: "Region", id, label: r.name },
        description: r.parent ? msg("activity.regions.district_deleted", { name: r.name, region: r.parent.name }) : msg("activity.regions.deleted", { name: r.name }),
      },
      { tx, actor },
    );
  });
}

/* ------------------------------ region map ------------------------------ */

export const MAP_MAX_BYTES = 5 * 1024 * 1024;

interface GeoFeature {
  type: "Feature";
  properties?: Record<string, unknown> | null;
  geometry: { type: string; coordinates: unknown } | null;
}

/** Checks a GeoJSON file: every feature needs a `code`; returns matched / missing regions. */
export async function checkRegionMap(raw: string) {
  // Phase 7 §6.3: size and depth limits, then a schema check.
  const { parseGeoJson } = await import("../security/uploads");
  const geo = parseGeoJson(raw) as unknown as { type?: string; features?: GeoFeature[] };
  if (!geo.features?.length) throw new ValidationError({ file: [msg("api.mapNotGeoJson")] });
  const okGeometry = (g: GeoFeature["geometry"]) => g && (g.type === "Polygon" || g.type === "MultiPolygon");
  if (!geo.features.every((f) => okGeometry(f.geometry))) throw new ValidationError({ file: [msg("api.mapGeometry")] });
  const codes = geo.features.map((f) => String(f.properties?.code ?? "").trim().toUpperCase());
  if (codes.some((c) => !c)) throw new ValidationError({ file: [msg("api.mapNoCode")] });

  const regions = await db.region.findMany({ where: { type: "REGION" }, select: { code: true, name: true, isActive: true }, orderBy: REGION_ORDER });
  const fileCodes = new Set(codes);
  const known = new Set(regions.map((r) => r.code));
  return {
    geo,
    total: regions.filter((r) => r.isActive).length,
    matched: regions.filter((r) => r.isActive && fileCodes.has(r.code)).map((r) => r.name),
    missing: regions.filter((r) => r.isActive && !fileCodes.has(r.code)).map((r) => r.name),
    unknownCodes: [...fileCodes].filter((c) => !known.has(c)),
  };
}

export async function uploadRegionMap(actor: CurrentUser, raw: string) {
  const check = await checkRegionMap(raw);
  // Normalise the codes so the dashboard matches them directly.
  for (const f of check.geo.features!) f.properties = { ...(f.properties ?? {}), code: String(f.properties?.code).trim().toUpperCase() };
  const key = `maps/regions-${randomBytes(6).toString("hex")}.geojson`;
  const old = await getSetting("regions.mapFile");
  await storage().put(key, Buffer.from(JSON.stringify(check.geo)), "application/geo+json");
  await updateSettingRaw("regions.mapFile", key, actor.id);
  if (old) await storage().delete(old).catch(() => undefined);
  await logActivity(
    { action: "map_uploaded", module: "regions", subject: null, description: msg("activity.regions.map_uploaded", { matched: check.matched.length, total: check.total }) },
    { actor },
  );
  const { geo: _geo, ...result } = check;
  void _geo;
  return result;
}

export async function removeRegionMap(actor: CurrentUser) {
  const old = await getSetting("regions.mapFile");
  if (!old) return;
  await updateSettingRaw("regions.mapFile", null, actor.id);
  await storage().delete(old).catch(() => undefined);
  await logActivity({ action: "map_removed", module: "regions", subject: null, description: msg("activity.regions.map_removed") }, { actor });
}

/** The uploaded region map (GeoJSON), or null. */
export async function regionMap(): Promise<unknown | null> {
  const key = await getSetting("regions.mapFile");
  if (!key) return null;
  const data = await storage().get(key);
  if (!data) return null;
  try {
    return JSON.parse(data.toString("utf8"));
  } catch {
    return null;
  }
}

export async function regionMapStatus() {
  const geo = (await regionMap()) as { features?: GeoFeature[] } | null;
  if (!geo?.features) return null;
  const codes = new Set(geo.features.map((f) => String(f.properties?.code ?? "")));
  const regions = await db.region.findMany({ where: { type: "REGION", isActive: true }, select: { code: true, name: true }, orderBy: REGION_ORDER });
  return { total: regions.length, matched: regions.filter((r) => codes.has(r.code)).map((r) => r.name), missing: regions.filter((r) => !codes.has(r.code)).map((r) => r.name) };
}
