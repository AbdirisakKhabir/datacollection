import { createRegionSchema, regionListQuerySchema } from "@/lib/validation/region";
import { requirePermission, requireUser } from "@/server/authorize";
import { json, parseBody, parseQuery, route } from "@/server/http";
import { createRegion, findRegions } from "@/server/services/regions";

/** For dropdowns: active regions (and districts with ?type=DISTRICT). */
export const GET = route(async (req) => {
  await requireUser();
  const q = parseQuery(req, regionListQuerySchema);
  return json({ data: await findRegions({ includeInactive: Boolean(q.includeInactive), type: q.type ?? "REGION" }) });
});

export const POST = route(async (req) => {
  const user = await requirePermission("regions.create");
  const input = await parseBody(req, createRegionSchema);
  return json({ data: await createRegion(user, input) }, { status: 201 });
});
