import { requirePermission, requireUser } from "@/server/authorize";
import { ValidationError } from "@/server/errors";
import { json, route } from "@/server/http";
import { msg } from "@/server/messages";
import { MAP_MAX_BYTES, regionMap, removeRegionMap, uploadRegionMap } from "@/server/services/regions";

/** The uploaded region map (GeoJSON) for the dashboard, or null. */
export const GET = route(async () => {
  await requireUser();
  return json({ data: await regionMap() });
});

/** Upload a GeoJSON file (max 5 MB); returns which regions matched. */
export const POST = route(async (req) => {
  const user = await requirePermission("regions.update");
  const form = await req.formData().catch(() => null);
  const file = form?.get("file");
  if (!(file instanceof File)) throw new ValidationError({ file: [msg("validation.required")] });
  if (file.size > MAP_MAX_BYTES) throw new ValidationError({ file: [msg("api.mapTooLarge")] });
  return json({ data: await uploadRegionMap(user, await file.text()) });
});

export const DELETE = route(async () => {
  const user = await requirePermission("regions.update");
  await removeRegionMap(user);
  return new Response(null, { status: 204 });
});
